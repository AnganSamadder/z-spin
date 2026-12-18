use crate::pieces::Piece;

// Game board dimensions
pub const BOARD_WIDTH: usize = 10;
pub const BOARD_HEIGHT: usize = 40; // Full height including hidden rows
pub const VISIBLE_HEIGHT: usize = 20; // Visible board height
const FULL_ROW: u32 = 0b11_1111_1111; // All 10 bits set

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Board {
    /// Occupancy from top to bottom. Row 0 is hidden and row 39 touches the floor.
    pub rows: [u32; BOARD_HEIGHT],
}

#[derive(Clone, Debug)]
pub struct ClearInfo {
    pub cleared_lines: usize,
}

impl Default for Board {
    fn default() -> Self {
        Self::new()
    }
}

impl Board {
    pub fn new() -> Self {
        Self {
            rows: [0; BOARD_HEIGHT],
        }
    }

    /// The legacy caller supplies visible rows 20..40. A full snapshot also
    /// includes the hidden rows. Both arrive in top-to-bottom order.
    pub fn from_flat_array(board_data: &[i32]) -> Self {
        let mut board = Self::new();
        let first = if board_data.len() == BOARD_HEIGHT * BOARD_WIDTH {
            0
        } else {
            BOARD_HEIGHT - VISIBLE_HEIGHT
        };
        for (row, cells) in board.rows[first..]
            .iter_mut()
            .zip(board_data.chunks(BOARD_WIDTH))
        {
            for (x, &cell) in cells.iter().enumerate() {
                if cell != 0 {
                    *row |= 1 << x;
                }
            }
        }
        board
    }

    pub fn is_full_row(&self, row: usize) -> bool {
        (self.rows[row] & FULL_ROW) == FULL_ROW
    }

    /// An empty cell enclosed on all four sides. Only the top edge is open.
    pub fn is_fully_covered(&self, x: usize, row: usize) -> bool {
        !self.get_cell(x, row)
            && row > 0
            && self.get_cell(x, row - 1)
            && self.get_cell(x, row + 1)
            && (x == 0 || self.get_cell(x - 1, row))
            && self.get_cell(x + 1, row)
    }

    pub fn set_cell(&mut self, x: usize, row: usize, filled: bool) {
        if x < BOARD_WIDTH && row < BOARD_HEIGHT {
            if filled {
                self.rows[row] |= 1 << x;
            } else {
                self.rows[row] &= !(1 << x);
            }
        }
    }

    pub fn get_cell(&self, x: usize, row: usize) -> bool {
        if x < BOARD_WIDTH && row < BOARD_HEIGHT {
            (self.rows[row] & (1 << x)) != 0
        } else {
            true // Out of bounds = collision
        }
    }

    /// A level is zero-based above the floor, unlike a row or piece anchor.
    pub(crate) fn cell_at_level(&self, x: usize, level: usize) -> bool {
        level >= BOARD_HEIGHT || self.get_cell(x, BOARD_HEIGHT - 1 - level)
    }

    /// Mask rows correspond to anchor offsets -1, 0, 1, 2. Only occupied
    /// rows need to fit. Validate the whole mask before writing any part of it.
    fn placement_mask(&self, piece: &Piece) -> Option<[u16; 4]> {
        let mask = piece.get_mask()?;
        for (i, &bits) in mask.iter().enumerate() {
            if bits != 0 {
                let row = piece.y.checked_add(i as i32 - 1)? as usize;
                if self.rows.get(row)? & u32::from(bits) != 0 {
                    return None;
                }
            }
        }
        Some(mask)
    }

    pub fn can_place_piece(&self, piece: &Piece) -> bool {
        self.placement_mask(piece).is_some()
    }

    pub fn lock_piece(&mut self, piece: &Piece) -> bool {
        let Some(mask) = self.placement_mask(piece) else {
            return false;
        };
        for (i, &bits) in mask.iter().enumerate() {
            if bits != 0 {
                let row = (piece.y + (i as i32 - 1)) as usize;
                self.rows[row] |= u32::from(bits);
            }
        }
        true
    }

    pub fn clear_lines(&mut self) -> ClearInfo {
        let mut cleared_lines = 0;
        let mut new_rows = [0u32; BOARD_HEIGHT];
        let mut write_idx = BOARD_HEIGHT - 1;

        // Compact non-full rows from bottom to top
        for read_idx in (0..BOARD_HEIGHT).rev() {
            if !self.is_full_row(read_idx) {
                new_rows[write_idx] = self.rows[read_idx];
                write_idx = write_idx.saturating_sub(1);
            } else {
                cleared_lines += 1;
            }
        }

        self.rows = new_rows;

        ClearInfo { cleared_lines }
    }

    /// The first occupied cell seen from the top fixes a column's height.
    pub fn get_heights(&self) -> [usize; BOARD_WIDTH] {
        let mut heights = [0; BOARD_WIDTH];
        let mut seen = 0;
        for (row, &cells) in self.rows.iter().enumerate() {
            let mut tops = cells & FULL_ROW & !seen;
            while tops != 0 {
                heights[tops.trailing_zeros() as usize] = BOARD_HEIGHT - row;
                tops &= tops - 1;
            }
            seen |= cells;
        }
        heights
    }

    /// Return aggregate height, peak, holes and adjacent height differences.
    pub fn get_evaluation_metrics(&self) -> (f64, f64, f64, f64) {
        let heights = self.get_heights();
        let total = heights.iter().sum::<usize>();
        let peak = heights.iter().max().copied().unwrap_or(0);
        // Every cell below the skyline is either occupied or a hole.
        let filled: usize = self
            .rows
            .iter()
            .map(|row| (row & FULL_ROW).count_ones() as usize)
            .sum();
        let bump: usize = heights
            .windows(2)
            .map(|pair| pair[0].abs_diff(pair[1]))
            .sum();
        (
            total as f64,
            peak as f64,
            (total - filled) as f64,
            bump as f64,
        )
    }

    /// Calculate dependency-aware penalty for wells
    /// Penalizes wells based on which pieces can fill them:
    /// - 2-deep: L/J/I can fill (mild penalty)
    /// - 3-deep: Only I can fill (strong penalty)
    /// - 4+deep: Only I, multiple pieces needed (very strong penalty)
    ///
    /// Also applies wall modifier for wells against board edges (fewer fill options)
    pub fn calculate_dependency_penalty(
        &self,
        exempt_column: Option<usize>, // Optional designated well column (e.g., Some(9) for 9-0)
        depth_2_penalty: f64,         // Penalty for 2-deep wells
        depth_3_penalty: f64,         // Penalty for 3-deep wells (I-only)
        depth_4plus_penalty: f64,     // Penalty for 4+ deep wells
        wall_modifier: f64,           // Multiplier for wells against walls (1.0 = no extra)
    ) -> f64 {
        let heights = self.get_heights();
        let mut total_penalty = 0.0;

        for col in 0..BOARD_WIDTH {
            // Skip the exempt well column if provided
            if let Some(exempt) = exempt_column {
                if col == exempt {
                    continue;
                }
            }

            // Calculate well depth at this column
            // Well depth = min(left_neighbor_height, right_neighbor_height) - this_height
            let this_height = heights[col];

            // Get neighbor heights (treat board edges as infinitely high)
            let left_height = if col == 0 {
                40 // Wall = very high
            } else {
                heights[col - 1]
            };

            let right_height = if col == BOARD_WIDTH - 1 {
                40 // Wall = very high
            } else {
                heights[col + 1]
            };

            // Well depth is how much lower this column is than its shortest neighbor
            let min_neighbor = left_height.min(right_height);
            if this_height >= min_neighbor {
                continue; // Not a well
            }

            let well_depth = min_neighbor - this_height;

            // A side is "restricted" (like a wall) if it's the board edge
            // OR if the piece can't protrude into it (neighbor > well_bottom + 2)
            let left_restricted = col == 0 || left_height > this_height + 2;
            let right_restricted = col == BOARD_WIDTH - 1 || right_height > this_height + 2;

            let is_restricted = left_restricted || right_restricted;
            let wall_mult = if is_restricted { wall_modifier } else { 1.0 };

            // Apply penalty based on depth
            let base_penalty = match well_depth {
                0 | 1 => 0.0,                                       // Shallow wells are fine
                2 => depth_2_penalty,                               // L/J can fill
                3 => depth_3_penalty,                               // I-only dependency
                _ => depth_4plus_penalty * (well_depth - 3) as f64, // Very deep - scales with depth
            };

            total_penalty += base_penalty * wall_mult;
        }

        total_penalty
    }

    /// Print visible rows using the same absolute coordinates as piece anchors.
    pub fn display_board(&self, title: &str, original_board: Option<&Board>) {
        use std::fmt::Write;
        let mut view = String::from(title);
        for row in BOARD_HEIGHT - VISIBLE_HEIGHT..BOARD_HEIGHT {
            write!(view, "\nRow {row:2}: ").unwrap();
            for x in 0..BOARD_WIDTH {
                view.push(if !self.get_cell(x, row) {
                    '·'
                } else if original_board.is_some_and(|board| !board.get_cell(x, row)) {
                    '▓' // Newly occupied since the supplied snapshot, including shifted rows.
                } else {
                    '█'
                });
            }
        }
        crate::console_log_fn(&view);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pieces::PieceType;

    #[test]
    fn visible_and_full_flat_boards_share_the_same_floor() {
        let mut full = [0; 400];
        full[3] = 1;
        full[200] = 1;
        full[399] = 1;
        let visible = Board::from_flat_array(&full[200..]);
        assert_eq!(visible.rows[0], 0);
        assert_eq!(visible.rows[20], 1);
        assert_eq!(visible.rows[39], 512);
        let board = Board::from_flat_array(&full);
        assert_eq!(board.rows[0], 8);
        assert_eq!(board.rows[20..], visible.rows[20..]);
    }

    #[test]
    fn piece_lock_uses_anchor_offsets_and_rejects_partial_or_overlapping_locks() {
        let mut board = Board::new();
        let vertical = Piece::new(PieceType::I, 8, 37).with_rotation(1);
        assert!(board.lock_piece(&vertical));
        assert_eq!(board.rows[36..], [512; 4]);
        let before = board;
        for invalid in [
            Piece::new(PieceType::O, 0, 39),
            Piece::new(PieceType::T, 3, 0),
            Piece::new(PieceType::I, 7, 39),
            Piece::new(PieceType::T, 4, i32::MIN),
            Piece::new(PieceType::O, 3, i32::MAX),
            vertical,
        ] {
            assert!(!board.can_place_piece(&invalid));
            assert!(!board.lock_piece(&invalid));
            assert_eq!(board, before);
        }
    }

    #[test]
    fn floor_and_walls_enclose_holes_but_the_ceiling_is_open() {
        let mut board = Board::new();
        board.rows[0] = 0b01_1111_1111;
        board.rows[1] = 0b10_0000_0000;
        assert!(!board.is_fully_covered(9, 0));

        board.rows[38] = 0b10_0000_0001;
        board.rows[39] = 0b01_1111_1110;
        assert!(board.is_fully_covered(0, 39));
        assert!(board.is_fully_covered(9, 39));
        assert!(!board.is_fully_covered(0, 40));
        board.set_cell(1, 39, false);
        assert!(!board.is_fully_covered(0, 39));
    }

    #[test]
    fn enclosure_requires_an_empty_center_and_four_solid_neighbors() {
        let mut board = Board::new();
        let neighbors = [(5, 4), (4, 5), (6, 5), (5, 6)];
        for (x, row) in neighbors {
            board.set_cell(x, row, true);
        }
        assert!(board.is_fully_covered(5, 5));
        for (x, row) in neighbors {
            board.set_cell(x, row, false);
            assert!(!board.is_fully_covered(5, 5));
            board.set_cell(x, row, true);
        }
        board.set_cell(5, 5, true);
        assert!(!board.is_fully_covered(5, 5));
    }
}
