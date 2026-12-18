//! Counterfactual replay analysis. Ignore the actual wave schedule, then
//! insert a single rise after one or two moves. A witness must leave room
//! for the next spawn. The strict query needs a public piece. For short
//! replay queues, require room for every possible piece in the public bag.
use super::*;

const MAX: i32 = 7;
const UNKNOWN: i32 = -2;
const DEAD: i32 = -1;

#[derive(Debug, PartialEq, Eq)]
pub(super) struct Tolerance {
    pub one: i32,
    pub two: i32,
    pub single: Option<Action>,
    pub pair: Option<[Action; 2]>,
}

// All queue spawns occupy rows 19 and/or 20. Combine their columns once
// before walking the landings. A gap in the union fits every allowed draw.
fn spawn_cells(next: u8) -> [u32; 2] {
    debug_assert!(next != 0);
    let mut rows = [0; 2];
    for kind in draws(next) {
        let piece = Piece::spawn(kind);
        let mask = piece.get_mask().unwrap();
        let top = SKY - piece.y as usize;
        rows[0] |= u32::from(mask[top]);
        rows[1] |= u32::from(mask[top + 1]);
    }
    rows
}

fn room(field: &Board, [upper, lower]: [u32; 2]) -> i32 {
    let cap = field.rows[SKY..SKY + MAX as usize]
        .iter()
        .take_while(|&&r| r == 0)
        .count();
    let last = SKY + cap;
    cap as i32 - i32::from((upper & field.rows[last - 1]) | (lower & field.rows[last]) != 0)
}

#[cfg(test)]
pub(super) fn capacity(field: &Board, next: Kind) -> i32 {
    let cap = field.rows[SKY..SKY + MAX as usize]
        .iter()
        .take_while(|&&r| r == 0)
        .count() as i32;
    // Every initial queue pose ends at logical row 20. One row less
    // always puts it above the highest occupied cell.
    cap - i32::from(!field.can_place_piece(&Piece::spawn(next).moved(0, cap)))
}

fn continuations(
    before: &Board,
    draw: Draw,
    rotated: bool,
    next: u8,
    mut visit: impl FnMut(Action, &Board, i32),
) {
    let masks = spawn_cells(next);
    landings::visit(
        before,
        draw.piece,
        0,
        landings::Mode::Exact,
        rotated,
        |piece, turned| {
            // Garbage identity cannot affect this test. It is an occupied cell.
            if let Some((after, _, lines)) = placed(before, piece, 0, 0) {
                let action = Action {
                    piece,
                    lines,
                    swap: draw.swap,
                    spin: turned && lines > 0,
                };
                visit(action, &after, room(&after, masks));
            }
        },
    );
}

impl Position {
    pub(super) fn probe(&self) -> Tolerance {
        self.tolerance(false)
    }

    pub(super) fn guarded_probe(&self) -> Tolerance {
        self.tolerance(true)
    }

    fn tolerance(&self, guard: bool) -> Tolerance {
        let next_mask = |index| {
            self.queue
                .get(index)
                .map_or(self.bag, |k: &Kind| 1 << *k as u8)
        };
        let mut result = Tolerance {
            one: UNKNOWN,
            two: UNKNOWN,
            single: None,
            pair: None,
        };
        if !guard && self.queue.len() < 2 + usize::from(self.hold.is_none() && self.can_hold) {
            return result;
        }
        result.one = DEAD;
        if self.queue.len()
            >= if guard {
                2
            } else {
                3 + usize::from(self.hold.is_none())
            }
        {
            result.two = DEAD;
        }
        for a in self.draws(0, self.hold) {
            continuations(
                &self.field,
                a,
                !a.swap && self.rotated,
                next_mask(a.index),
                |first, middle, cap| {
                    if cap > result.one {
                        result.one = cap;
                        result.single = Some(first);
                    }
                    // A guaranteed spawn does not reveal an active piece for
                    // another decision. Only plan drops from the public queue.
                    if cap < 0
                        || result.two == UNKNOWN
                        || result.two == MAX
                        || a.index == self.queue.len()
                    {
                        return;
                    }
                    for b in self.draws(a.index, a.hold) {
                        continuations(middle, b, false, next_mask(b.index), |second, _, cap| {
                            if cap > result.two {
                                result.two = cap;
                                result.pair = Some([first, second]);
                            }
                        });
                        if result.two == MAX {
                            break;
                        }
                    }
                },
            );
            if result.one == MAX && result.two == MAX {
                break;
            }
        }
        result
    }
}

#[cfg(test)]
#[test]
fn spawn_union_matches_full_piece_checks_at_every_height() {
    for bag in 1..128 {
        let masks = spawn_cells(bag);
        for height in 0..=MAX as usize {
            for row in 0..(1 << 10) {
                let mut field = Board::new();
                field.rows[SKY + height] = row;
                // Nonempty hidden rows are not playable, but are still
                // representable in a request. Keep the upper spawn check.
                if height == 0 {
                    field.rows[SKY - 1] = row.reverse_bits() >> 22;
                }
                let expected = draws(bag).map(|k| capacity(&field, k)).min().unwrap();
                assert_eq!(
                    room(&field, masks),
                    expected,
                    "bag {bag} at {height}, row {row}"
                );
            }
        }
    }
}
