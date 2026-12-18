use crate::board::{Board, BOARD_HEIGHT, BOARD_WIDTH, VISIBLE_HEIGHT};
use crate::console_log;
use crate::evaluation::Strategy;
use crate::pieces::PieceType;
use crate::search::SearchEngine;

struct Recovery {
    last_board: Board,
    decisions_left: u8,
    safe_streak: u8,
}

pub struct TetrisEngine {
    search_engine: SearchEngine,
    current_move_sequence: Vec<String>,
    sequence_index: usize,
    arr: u32,
    das: u32,
    sdf: u32,
    dcd: u32,
    debug: bool,
    recovery: Option<Recovery>,
}

// Keep the positional argument order of the published WASM bindings.
#[allow(clippy::too_many_arguments)]
impl TetrisEngine {
    pub fn new() -> Self {
        Self {
            search_engine: SearchEngine::new(),
            current_move_sequence: Vec::new(),
            sequence_index: 0,
            arr: 16,
            das: 133,
            sdf: u32::MAX,
            dcd: 0,
            debug: false,
            recovery: None,
        }
    }

    pub fn configure_movement(&mut self, arr: u32, das: u32, sdf: u32, dcd: u32) {
        self.arr = arr;
        self.das = das;
        self.sdf = sdf;
        self.dcd = dcd;
        if self.debug {
            console_log!(
                "[Config] Movement settings updated: ARR={}, DAS={}, SDF={}, DCD={}",
                self.arr,
                self.das,
                self.sdf,
                self.dcd
            );
        }
    }

    pub fn configure_logging(&mut self, debug: bool) {
        self.debug = debug;
    }

    fn recovery_reason(board: &Board) -> Option<&'static str> {
        let well = BOARD_WIDTH - 1;
        let mut covered = 0;
        for (row, &cells) in board.rows.iter().enumerate() {
            if cells != 0 && BOARD_HEIGHT - row >= 14 {
                return Some("stack at least 14 rows high");
            }
            if covered & !cells != 0 {
                return Some("hole under the left stack");
            }
            covered |= cells & ((1 << well) - 1);
            if board.is_fully_covered(well, row) {
                return Some("enclosed hole in the right well");
            }
        }
        None
    }

    fn determine_strategy(&mut self, board: &Board, requested: Strategy) -> Strategy {
        if requested != Strategy::NineZero {
            self.recovery = None;
            return requested;
        }

        let reason = Self::recovery_reason(board);
        if let Some(recovery) = &mut self.recovery {
            // A hold or replan does not change the settled board. A lock does,
            // even when a line clear shifts a hole to a different row.
            if recovery.last_board == *board {
                return Strategy::NineZeroRecovery;
            }
            recovery.last_board = *board;
            recovery.decisions_left = recovery.decisions_left.saturating_sub(1);
            recovery.safe_streak = if reason.is_some() {
                0
            } else {
                recovery.safe_streak + 1
            };
            if recovery.decisions_left == 0 && recovery.safe_streak >= 3 {
                if self.debug {
                    console_log!("9-0 resumed after {} safe boards", recovery.safe_streak);
                }
                self.recovery = None;
            }
        } else if let Some(reason) = reason {
            self.recovery = Some(Recovery {
                last_board: *board,
                decisions_left: 4,
                safe_streak: 0,
            });
            if self.debug {
                console_log!("9-0 recovery: {}", reason);
            }
        }

        if self.recovery.is_some() {
            Strategy::NineZeroRecovery
        } else {
            requested
        }
    }

    // Physics::spawnNewTetromino puts the lowest block at the top visible
    // row. At rotation zero only the O extends below its anchor.
    fn queue_spawn(kind: i32) -> (i32, i32) {
        let x = BOARD_WIDTH as i32 / 2 - 1;
        let y = (BOARD_HEIGHT - VISIBLE_HEIGHT) as i32 - i32::from(kind == PieceType::O as i32);
        (x, y)
    }

    pub fn get_best_move(
        &mut self,
        board: &[i32],
        current_piece: i32,
        next_piece: i32,
        strategy: Strategy,
    ) -> String {
        let (x, y) = Self::queue_spawn(current_piece);
        self.get_best_move_with_position(board, current_piece, x, y, 0, next_piece, strategy)
    }

    pub fn get_full_move_sequence(
        &mut self,
        board: &[i32],
        current_piece_idx: i32,
        next_piece_idx: i32,
        strategy: Strategy,
    ) -> String {
        let (x, y) = Self::queue_spawn(current_piece_idx);
        self.get_full_move_sequence_with_position(
            board,
            current_piece_idx,
            x,
            y,
            0,
            next_piece_idx,
            strategy,
        )
    }

    pub fn get_best_move_with_position(
        &mut self,
        board: &[i32],
        current_piece: i32,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        next_piece: i32,
        strategy: Strategy,
    ) -> String {
        self.get_best_move_with_position_and_hold(
            board,
            current_piece,
            current_x,
            current_y,
            current_rotation,
            next_piece,
            -1,
            true,
            strategy,
        )
    }

    pub fn get_best_move_with_position_and_hold(
        &mut self,
        board: &[i32],
        current_piece: i32,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        next_piece: i32,
        held_piece: i32,
        can_hold: bool,
        strategy: Strategy,
    ) -> String {
        if self.sequence_index >= self.current_move_sequence.len() {
            let sequence = self.get_full_move_sequence_with_position_and_hold(
                board,
                current_piece,
                current_x,
                current_y,
                current_rotation,
                next_piece,
                held_piece,
                can_hold,
                strategy,
            );
            if sequence.is_empty() {
                if self.debug {
                    console_log!("Empty sequence, using hard_drop fallback");
                }
                return "hard_drop".to_string();
            }
            self.current_move_sequence = sequence.split(',').map(String::from).collect();
            self.sequence_index = 0;
        }

        let command = self.current_move_sequence[self.sequence_index].clone();
        self.sequence_index += 1;
        command
    }

    pub fn get_full_move_sequence_with_position(
        &mut self,
        board: &[i32],
        current_piece_idx: i32,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        next_piece_idx: i32,
        strategy: Strategy,
    ) -> String {
        self.get_full_move_sequence_with_position_and_hold(
            board,
            current_piece_idx,
            current_x,
            current_y,
            current_rotation,
            next_piece_idx,
            -1,
            true,
            strategy,
        )
    }

    pub fn get_full_move_sequence_with_position_and_hold(
        &mut self,
        board: &[i32],
        current_piece_idx: i32,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        next_piece_idx: i32,
        held_piece_idx: i32,
        can_hold: bool,
        strategy: Strategy,
    ) -> String {
        let board = Board::from_flat_array(board);
        let effective_strategy = self.determine_strategy(&board, strategy);
        let piece_type = PieceType::from_i32(current_piece_idx).unwrap_or(PieceType::I);
        let next_piece_type = PieceType::from_i32(next_piece_idx);
        let held_piece_type = PieceType::from_i32(held_piece_idx);

        let search_result = self.search_engine.search(
            &board,
            piece_type,
            current_x,
            current_y,
            current_rotation,
            next_piece_type,
            held_piece_type,
            can_hold,
            effective_strategy,
            self.arr,
            self.das,
            self.debug,
        );
        search_result.best_move
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Strategy::{Cheese, NineZero, NineZeroRecovery};

    #[test]
    fn legacy_entry_points_plan_from_the_game_queue_spawn() {
        let mut board = [0; 200];
        for row in board[160..].chunks_mut(10) {
            row[..9].fill(1);
        }
        for kind in 0..7 {
            let mut engine = TetrisEngine::new();
            let spawn_row = if kind == PieceType::O as i32 { 19 } else { 20 };
            let expected = engine.get_full_move_sequence_with_position_and_hold(
                &board, kind, 4, spawn_row, 0, -1, -1, true, NineZero,
            );
            assert_eq!(
                engine.get_full_move_sequence(&board, kind, -1, NineZero),
                expected
            );
            for command in expected.split(',') {
                assert_eq!(engine.get_best_move(&board, kind, -1, NineZero), command);
            }
        }
    }

    #[test]
    fn recovery_follows_a_side_open_hole_after_a_clear_and_ignores_replans() {
        let mut engine = TetrisEngine::new();
        let mut board = Board::new();
        board.rows[37..].copy_from_slice(&[1, 4, 1023]);
        assert!(!board.is_fully_covered(0, 38));
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );
        assert_eq!(board.clear_lines().cleared_lines, 1);
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );

        board.rows[39] = 5;
        for _ in 0..6 {
            // A hold or another replan sees the same settled board.
            assert_eq!(
                engine.determine_strategy(&board, NineZero),
                NineZeroRecovery
            );
        }
        board.rows[39] = 7;
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );
        board.rows[39] = 15;
        assert_eq!(engine.determine_strategy(&board, NineZero), NineZero);
    }

    #[test]
    fn high_clean_stacks_trigger_at_fourteen_and_recover_for_at_least_four_decisions() {
        let mut engine = TetrisEngine::new();
        let mut board = Board::new();
        board.rows[27..].fill(511);
        assert_eq!(engine.determine_strategy(&board, NineZero), NineZero);
        board.rows[26] = 511;
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );
        for row in 26..29 {
            board.rows[row] = 0;
            assert_eq!(
                engine.determine_strategy(&board, NineZero),
                NineZeroRecovery
            );
        }
        board.rows[29] = 0;
        assert_eq!(engine.determine_strategy(&board, NineZero), NineZero);
    }

    #[test]
    fn renewed_danger_resets_safe_streak_and_switching_style_cancels_recovery() {
        let mut engine = TetrisEngine::new();
        let mut board = Board::new();
        board.rows[38..].copy_from_slice(&[511, 510]);
        for floor in [510, 511, 0, 511, 512] {
            board.rows[39] = floor;
            assert_eq!(
                engine.determine_strategy(&board, NineZero),
                NineZeroRecovery
            );
        }
        board.rows[39] = 511;
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );
        assert_eq!(engine.determine_strategy(&board, Cheese), Cheese);
        assert_eq!(engine.determine_strategy(&board, NineZero), NineZero);
    }

    #[test]
    fn a_clear_right_well_is_safe_but_an_enclosed_floor_hole_is_not() {
        let mut engine = TetrisEngine::new();
        let mut board = Board::new();
        board.rows[39] = 511;
        assert_eq!(engine.determine_strategy(&board, NineZero), NineZero);
        board.rows[38] = 512;
        assert_eq!(
            engine.determine_strategy(&board, NineZero),
            NineZeroRecovery
        );
    }
}
