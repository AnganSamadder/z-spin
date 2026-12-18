//! The search keeps a concrete line through the public queue, even if the
//! winning root was chosen by sampling unknown continuations. Six packed
//! placements occupy the same 24 bytes as a single Action on wasm32.
use super::{Action, Kind, Piece};

#[derive(Clone, Copy, Default, Debug)]
pub(super) struct Line([u32; 6]);

impl Line {
    #[inline]
    pub(super) fn starts_like(&self, other: &Self) -> bool {
        self.same_through(other, 1)
    }

    pub(super) fn same_through(&self, other: &Self, depth: usize) -> bool {
        self.0[..depth] == other.0[..depth]
    }

    #[inline(always)]
    pub(super) fn with(mut self, step: usize, a: Action) -> Self {
        // Rollouts can run past the visible horizon. Their nodes vote for
        // a public line and are never returned as the line itself.
        if let Some(code) = self.0.get_mut(step) {
            let p = a.piece;
            debug_assert!((-1..=9).contains(&p.x) && (-1..40).contains(&p.y));
            debug_assert!(p.rotation < 4 && a.lines <= 4);
            *code = p.piece_type as u32
                | (((p.x + 1) as u32) << 3)
                | (((p.y + 1) as u32) << 7)
                | ((p.rotation as u32) << 13)
                | ((a.swap as u32) << 15)
                | ((a.spin as u32) << 16)
                | ((a.lines as u32) << 17);
        }
        self
    }

    pub(super) fn at(&self, step: usize) -> Action {
        let code = self.0[step];
        let kind = Kind::from_i32((code & 7) as i32).expect("encoded piece");
        let x = ((code >> 3) & 15) as i32 - 1;
        let y = ((code >> 7) & 63) as i32 - 1;
        let piece = Piece::new(kind, x, y).with_rotation(((code >> 13) & 3) as usize);
        Action {
            piece,
            swap: code & (1 << 15) != 0,
            spin: code & (1 << 16) != 0,
            lines: (code >> 17) as usize,
        }
    }
}

#[test]
fn occupied_cells_and_credit_survive_packing_at_every_depth() {
    let mut line = Line::default();
    for kind in 0..7 {
        for x in -1..=9 {
            for y in -1..40 {
                for r in 0..4 {
                    let piece = Piece::new(Kind::from_i32(kind).unwrap(), x, y).with_rotation(r);
                    for depth in 0..6 {
                        let action = Action {
                            piece,
                            swap: depth % 2 == 1,
                            spin: r & 1 == 1,
                            lines: depth % 5,
                        };
                        line = line.with(depth, action);
                        assert_eq!(line.at(depth), action);
                        assert_eq!(line.with(6, action).0, line.0);
                    }
                }
            }
        }
    }
    assert_eq!(std::mem::size_of::<Line>(), 24);
}
