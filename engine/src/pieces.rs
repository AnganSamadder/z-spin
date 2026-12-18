//! SRS offsets use positive y for up. Logical board rows increase downward.
//! Every mask row i is at piece.y - 1 + i, including the O and I pieces.
use crate::board::Board;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PieceType {
    I = 0,
    O = 1,
    T = 2,
    S = 3,
    Z = 4,
    J = 5,
    L = 6,
}

impl PieceType {
    pub(crate) fn kicks(self, from: usize, to: usize) -> &'static [(i32, i32)] {
        let table = if self == PieceType::I {
            &I_KICKS
        } else {
            &KICKS
        };
        table[from][to]
    }

    pub fn from_i32(value: i32) -> Option<Self> {
        match value {
            0 => Some(PieceType::I),
            1 => Some(PieceType::O),
            2 => Some(PieceType::T),
            3 => Some(PieceType::S),
            4 => Some(PieceType::Z),
            5 => Some(PieceType::J),
            6 => Some(PieceType::L),
            _ => None,
        }
    }

    pub fn spawn_position(&self) -> (i32, i32) {
        (4, if *self == PieceType::O { 19 } else { 20 })
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub struct Piece {
    pub piece_type: PieceType,
    pub x: i32,
    pub y: i32,
    pub rotation: usize,
}

impl Piece {
    pub fn new(piece_type: PieceType, x: i32, y: i32) -> Self {
        Self {
            piece_type,
            x,
            y,
            rotation: 0,
        }
    }

    pub fn spawn(piece_type: PieceType) -> Self {
        let (x, y) = piece_type.spawn_position();
        Self::new(piece_type, x, y)
    }

    pub fn held(piece_type: PieceType) -> Self {
        Self::new(piece_type, 4, 19)
    }

    #[inline]
    pub fn get_mask(&self) -> Option<[u16; 4]> {
        // A vertical I at x = -1 still occupies column zero.
        *MASKS[self.piece_type as usize]
            .get(self.rotation)?
            .get(self.x.wrapping_add(1) as usize)?
    }

    pub fn with_rotation(&self, rotation: usize) -> Self {
        Self { rotation, ..*self }
    }

    pub fn moved(&self, dx: i32, dy: i32) -> Self {
        Self {
            x: self.x + dx,
            y: self.y + dy,
            ..*self
        }
    }

    pub fn try_rotate_clockwise(&self, board: &Board) -> Option<Self> {
        self.turn(board, 1)
    }

    pub fn try_rotate_counter_clockwise(&self, board: &Board) -> Option<Self> {
        self.turn(board, 3)
    }

    pub fn try_rotate_180(&self, board: &Board) -> Option<Self> {
        self.turn(board, 2)
    }

    pub fn try_rotate_clockwise_debug(&self, board: &Board) -> Option<Self> {
        self.try_rotate_clockwise(board)
    }

    #[inline]
    pub(crate) fn turn(&self, board: &Board, direction: usize) -> Option<Self> {
        self.turn_if(direction, |next| board.can_place_piece(&next))
    }

    #[inline]
    pub(crate) fn turn_if(&self, direction: usize, fits: impl Fn(Self) -> bool) -> Option<Self> {
        if self.piece_type == PieceType::O || self.rotation >= 4 {
            return None;
        }
        let to = (self.rotation + direction) % 4;
        if to == self.rotation {
            return None;
        }
        // All nonempty kick lists try a turn in place first. Only
        // load the displacement table if that test fails.
        let direct = self.with_rotation(to);
        if fits(direct) {
            return Some(direct);
        }
        let kicks = self.piece_type.kicks(self.rotation, to);
        debug_assert_eq!(kicks[0], (0, 0));
        for &(dx, dy) in &kicks[1..] {
            let next = self.moved(dx, -dy).with_rotation(to);
            if fits(next) {
                return Some(next);
            }
        }
        None
    }
}

type Kicks = [[&'static [(i32, i32)]; 4]; 4];

pub(crate) const KICKS: Kicks = [
    [
        &[],
        &[(0, 0), (-1, 0), (-1, 1), (0, -2), (-1, -2)],
        &[(0, 0), (1, 0), (1, 1), (0, 1), (1, -1), (0, -1)],
        &[(0, 0), (1, 0), (1, 1), (0, -2), (1, -2)],
    ],
    [
        &[(0, 0), (1, 0), (1, -1), (0, 2), (1, 2)],
        &[],
        &[(0, 0), (1, 0), (1, -1), (0, 2), (1, 2)],
        &[(0, 0), (0, 1), (-1, 1), (-1, 0), (-1, 2), (0, 2)],
    ],
    [
        &[(0, 0), (-1, 0), (-1, -1), (0, -1), (-1, 1), (0, 1)],
        &[(0, 0), (-1, 0), (-1, 1), (0, -2), (-1, -2)],
        &[],
        &[(0, 0), (1, 0), (1, 1), (0, -2), (1, -2)],
    ],
    [
        &[(0, 0), (-1, 0), (-1, -1), (0, 2), (-1, 2)],
        &[(0, 0), (0, -1), (1, -1), (1, 0), (1, -2), (0, -2)],
        &[(0, 0), (-1, 0), (-1, -1), (0, 2), (-1, 2)],
        &[],
    ],
];

const I_KICKS: Kicks = [
    [
        &[],
        &[(0, 0), (-2, 0), (1, 0), (-2, -1), (1, 2)],
        &[(0, 0), (-1, 0), (2, 0), (-1, -1), (2, -1)],
        &[(0, 0), (-1, 0), (2, 0), (-1, 2), (2, -1)],
    ],
    [
        &[(0, 0), (2, 0), (-1, 0), (2, 1), (-1, -2)],
        &[],
        &[(0, 0), (-1, 0), (2, 0), (-1, 2), (2, -1)],
        &[(0, 0), (0, 1), (0, -2), (2, 1), (-1, 1)],
    ],
    [
        &[(0, 0), (1, 0), (-2, 0), (1, 1), (-2, 1)],
        &[(0, 0), (1, 0), (-2, 0), (1, -2), (-2, 1)],
        &[],
        &[(0, 0), (2, 0), (-1, 0), (2, 1), (-1, -2)],
    ],
    [
        &[(0, 0), (1, 0), (-2, 0), (1, -2), (-2, 1)],
        &[(0, 0), (0, -1), (0, 2), (-2, -1), (1, -1)],
        &[(0, 0), (-2, 0), (1, 0), (-2, -1), (1, 2)],
        &[],
    ],
];

// Four (grid column, grid row) cells per orientation. The pivot is (1,1).
// Build the collision table at compile time without strings or hash lookups.
pub(crate) const SHAPES: [[[(i32, usize); 4]; 4]; 7] = [
    [
        [(0, 1), (1, 1), (2, 1), (3, 1)],
        [(2, 0), (2, 1), (2, 2), (2, 3)],
        [(0, 2), (1, 2), (2, 2), (3, 2)],
        [(1, 0), (1, 1), (1, 2), (1, 3)],
    ],
    [[(1, 1), (2, 1), (1, 2), (2, 2)]; 4],
    [
        [(1, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (1, 1), (1, 2), (2, 1)],
        [(0, 1), (1, 1), (2, 1), (1, 2)],
        [(1, 0), (0, 1), (1, 1), (1, 2)],
    ],
    [
        [(1, 0), (2, 0), (0, 1), (1, 1)],
        [(1, 0), (1, 1), (2, 1), (2, 2)],
        [(1, 1), (2, 1), (0, 2), (1, 2)],
        [(0, 0), (0, 1), (1, 1), (1, 2)],
    ],
    [
        [(0, 0), (1, 0), (1, 1), (2, 1)],
        [(2, 0), (1, 1), (2, 1), (1, 2)],
        [(0, 1), (1, 1), (1, 2), (2, 2)],
        [(1, 0), (0, 1), (1, 1), (0, 2)],
    ],
    [
        [(0, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (2, 0), (1, 1), (1, 2)],
        [(0, 1), (1, 1), (2, 1), (2, 2)],
        [(1, 0), (1, 1), (1, 2), (0, 2)],
    ],
    [
        [(2, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (1, 1), (1, 2), (2, 2)],
        [(0, 1), (1, 1), (2, 1), (0, 2)],
        [(0, 0), (1, 0), (1, 1), (1, 2)],
    ],
];
type Masks = [[[Option<[u16; 4]>; 11]; 4]; 7];
static MASKS: Masks = build_masks();

const fn build_masks() -> Masks {
    let mut table = [[[None; 11]; 4]; 7];
    let mut kind = 0;
    while kind < 7 {
        let mut rot = 0;
        while rot < 4 {
            let mut anchor = -1;
            while anchor <= 9 {
                let mut mask = [0u16; 4];
                let mut i = 0;
                while i < 4 {
                    let (col, row) = SHAPES[kind][rot][i];
                    let x = anchor + col - 1;
                    if x < 0 || x >= 10 {
                        break;
                    }
                    mask[row] |= 1 << x;
                    i += 1;
                }
                if i == 4 {
                    table[kind][rot][(anchor + 1) as usize] = Some(mask);
                }
                anchor += 1;
            }
            rot += 1;
        }
        kind += 1;
    }
    table
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct Placement {
    pub x: i32,
    pub y: i32,
    pub rotation: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::Board;

    #[test]
    fn queue_and_swap_anchors_match_host_physics() {
        for id in 0..7 {
            let kind = PieceType::from_i32(id).unwrap();
            assert_eq!(Piece::held(kind), Piece::new(kind, 4, 19));
            assert_eq!(
                Piece::spawn(kind),
                Piece::new(kind, 4, if kind == PieceType::O { 19 } else { 20 })
            );
        }
    }

    #[test]
    fn masks_never_wrap_or_clip_an_out_of_bounds_piece() {
        for id in 0..7 {
            let kind = PieceType::from_i32(id).unwrap();
            let mut count = 0;
            for rot in 0..4 {
                for x in -5..15 {
                    if let Some(mask) = Piece::new(kind, x, 20).with_rotation(rot).get_mask() {
                        count += 1;
                        assert!(mask.iter().all(|m| *m < 1024));
                        assert_eq!(mask.iter().map(|m| m.count_ones()).sum::<u32>(), 4);
                    }
                }
            }
            assert_eq!(count, if kind == PieceType::O { 36 } else { 34 });
            assert!(Piece::new(kind, i32::MAX, 20).get_mask().is_none());
            assert!(Piece::new(kind, 0, 20)
                .with_rotation(4)
                .get_mask()
                .is_none());
        }
    }

    #[test]
    fn turns_try_the_same_kicks_in_order() {
        for (kind, table) in [(PieceType::T, KICKS), (PieceType::I, I_KICKS)] {
            for (from, choices) in table.iter().enumerate() {
                let start = Piece::new(kind, 4, 20).with_rotation(from);
                for (to, &offsets) in choices.iter().enumerate() {
                    for take in 0..=offsets.len() {
                        let attempts = std::cell::Cell::new(0usize);
                        let actual = start.turn_if((to + 4 - from) % 4, |p| {
                            let (x, y) = offsets[attempts.get()];
                            assert_eq!(p, start.moved(x, -y).with_rotation(to));
                            attempts.set(attempts.get() + 1);
                            attempts.get() == take + 1
                        });
                        assert_eq!(attempts.get(), (take + 1).min(offsets.len()));
                        assert_eq!(
                            actual,
                            offsets
                                .get(take)
                                .map(|&(x, y)| start.moved(x, -y).with_rotation(to))
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn srs_quarter_turns_have_ordered_inverses() {
        // https://tetris.wiki/SRS#Wall_Kicks. Each state pair must pass
        // through the same offsets in reverse when turning back.
        for table in [KICKS, I_KICKS] {
            for src in 0..4 {
                let dst = (src + 1) % 4;
                assert_eq!(table[src][dst].len(), 5);
                for i in 0..5 {
                    let (x, y) = table[src][dst][i];
                    assert_eq!(table[dst][src][i], (-x, -y));
                }
            }
        }
        assert_eq!(KICKS[2][3], KICKS[0][3]);
        assert_eq!(I_KICKS[2][3], I_KICKS[1][0]);
        assert_eq!(I_KICKS[3][2], I_KICKS[0][1]);
    }

    #[test]
    fn rotate_uses_the_first_legal_kick_even_on_the_wall() {
        let b = Board::new();
        let p = Piece::new(PieceType::I, -1, 22).with_rotation(1);
        assert!(b.can_place_piece(&p));
        assert_eq!(
            p.try_rotate_counter_clockwise(&b),
            Some(Piece::new(PieceType::I, 1, 22))
        );
        assert_eq!(
            p.try_rotate_clockwise(&b),
            Some(Piece::new(PieceType::I, 1, 22).with_rotation(2))
        );
        assert_eq!(Piece::spawn(PieceType::O).try_rotate_180(&b), None);
    }
}
