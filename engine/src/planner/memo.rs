//! Reuse Survival evaluations, never a decision or a route. The price of a
//! given placement is independent of the next draw, but whether it lives is
//! not. Keep a bit for each spawn that would fit, then check the real reveal.
use super::*;
use crate::board::BOARD_WIDTH;
use std::cell::RefCell;

const SLOTS: usize = 2048;
const USUAL_CAPACITY: usize = 36;

#[derive(Clone, Copy, PartialEq, Eq)]
struct Key {
    rows: [u16; VISIBLE_HEIGHT],
    gray: usize,
    start: Piece,
    risen: i32,
    wave: i32,
    weights: [i32; 10],
    finish_dig: bool,
    repair: scoring::Repair,
    mode: landings::Mode,
}

impl Key {
    fn slot(&self) -> usize {
        // Use all rows to spread the entries. Compare the full key on lookup.
        let mut h = (self.start.piece_type as u64) * 41 + self.start.y as u64;
        for block in self.rows.as_chunks::<4>().0 {
            let bits = (block[0] as u64)
                | (block[1] as u64) << 16
                | (block[2] as u64) << 32
                | (block[3] as u64) << 48;
            h = (h ^ bits).wrapping_mul(0x9e3779b97f4a7c15).rotate_left(27);
        }
        ((h ^ (h >> 28)) as usize) & (SLOTS - 1)
    }
}

pub(super) struct Price {
    pub(super) cost: i32,
    x: i8,
    y: i8,
    r: u8,
    spawns: u8,
}

#[derive(Default)]
struct Entry {
    key: Option<Key>,
    children: Vec<Price>,
    hidden: usize,
}

// The pivot matches Piece::get_mask. Keep both occupied row bounds
// because a horizontal I can have one or two leading empty rows.
#[derive(Clone, Copy)]
struct Shape {
    bits: u64,
    top: usize,
    bottom: usize,
}

impl Shape {
    // A signed offset handles leading empty rows and the I pivot at x=-1.
    // The caller checks that no occupied bit can wrap around the word.
    fn translated(self, x: i32, row: i32) -> u64 {
        self.bits
            .rotate_left((BOARD_WIDTH as i32 * row + x - 1) as u32)
    }
}

static STRIP_MASKS: [[Shape; 4]; 7] = {
    let mut shapes = [[Shape {
        bits: 0,
        top: 3,
        bottom: 0,
    }; 4]; 7];
    let mut pose = 0;
    while pose < 7 * 4 {
        let shape = &mut shapes[pose / 4][pose % 4];
        let mut i = 0;
        while i < 4 {
            let (x, y) = crate::pieces::SHAPES[pose / 4][pose % 4][i];
            shape.bits |= 1 << (y * BOARD_WIDTH + x as usize);
            if y < shape.top {
                shape.top = y;
            }
            if y > shape.bottom {
                shape.bottom = y;
            }
            i += 1;
        }
        pose += 1;
    }
    shapes
};

fn spawn_mask(row: u32) -> u8 {
    // Every queue shape ends on the first visible row. At the exact
    // ceiling this is the only row where a collision is possible.
    draws(ALL)
        .filter(|&kind| {
            let p = Piece::spawn(kind);
            let mask = p.get_mask().unwrap()[SKY + 1 - p.y as usize];
            row & u32::from(mask) == 0
        })
        .fold(0u8, |m, kind| m | 1 << kind as u8)
}

impl Price {
    pub(super) fn landing(&self, kind: Kind) -> Piece {
        Piece::new(kind, self.x.into(), self.y.into()).with_rotation(self.r.into())
    }

    fn new(p: Piece, cost: i32, spawns: u8) -> Self {
        Self {
            cost,
            x: p.x as i8,
            y: p.y as i8,
            r: p.rotation as u8,
            spawns,
        }
    }
}

fn full_price(
    board: &Board,
    k: &Key,
    field: &mut [u32; BOARD_HEIGHT + 3],
    p: Piece,
    start: usize,
) -> (i32, u8) {
    let rise = k.risen + k.wave;
    let j = (p.y - 1) as usize;
    let [a, b, c, d] = p.get_mask().expect("legal landing");
    let win = &mut field[j..j + 4];
    let saved = [win[0], win[1], win[2], win[3]];
    win[0] |= a as u32;
    win[1] |= b as u32;
    win[2] |= c as u32;
    win[3] |= d as u32;
    let mut gray = k.gray;
    let clear = (win[0] == FULL) | (win[1] == FULL) | (win[2] == FULL) | (win[3] == FULL);
    if clear {
        // A clear shifts the rows above it, leaving subsequent
        // mask rows and the boundary of the gray stack intact.
        for i in j..j + 4 {
            if field[i] == FULL {
                gray -= usize::from(i >= BOARD_HEIGHT - k.gray);
                field.copy_within(SKY - 1..i, SKY);
            }
        }
    }
    let finished = k.finish_dig && gray == 0;
    let stack = if clear {
        scoring::stack(&field[start..BOARD_HEIGHT])
    } else {
        &field[start..BOARD_HEIGHT]
    };
    let spawns = match stack.len() + rise as usize {
        _ if finished => ALL,
        0..VISIBLE_HEIGHT => ALL,
        // An empty stack here means the lift reaches the floor.
        VISIBLE_HEIGHT => spawn_mask(stack.first().copied().unwrap_or(FULL)),
        _ => 0,
    };
    let cost = if finished {
        FINISH
    } else if spawns == 0 {
        0
    } else {
        scoring::survival(stack, gray, rise, &k.weights, k.repair)
    };
    // Most placements change only the four saved rows.
    if clear {
        field[SKY..BOARD_HEIGHT].copy_from_slice(&board.rows[SKY..]);
    } else {
        field[j..j + 4].copy_from_slice(&saved);
    }
    (cost, spawns)
}

impl Entry {
    fn fill(&mut self, board: &Board, k: Key) {
        self.children.clear();
        self.hidden = 0;
        if self.children.capacity() < USUAL_CAPACITY {
            self.children.reserve(USUAL_CAPACITY);
        }
        let rise = k.risen + k.wave;
        let top = BOARD_HEIGHT - scoring::stack(&board.rows[SKY..]).len();
        let floor = BOARD_HEIGHT - k.gray;
        let strip = scoring::Strip::new(board, k.gray);
        let shapes = &STRIP_MASKS[k.start.piece_type as usize];
        // Both the parent and the landing must fit above the garbage,
        // with a free spawn row even after the next lift. A clear in
        // the strip only lowers the surface and leaves gray unchanged.
        let limit = (floor - scoring::STRIP_HEIGHT).max(SKY + rise as usize + 1);
        let use_strip = top >= limit
            && k.weights == *k.repair.weights()
            && k.weights[4] == 0
            && !(k.finish_dig && k.gray == 0);
        // Landings have already passed collision checks. Give each mask
        // four writable rows, even a horizontal piece on the floor.
        // The extra rows can only ever receive zero bits.
        let mut field = [0u32; BOARD_HEIGHT + 3];
        field[..BOARD_HEIGHT].copy_from_slice(&board.rows);
        landings::visit(
            board,
            k.start,
            k.risen,
            // Dig and Finesse can price the same field using different landings.
            k.mode,
            false,
            // Otherwise release WASM calls out once per landing and
            // reloads the captured pricing inputs each time.
            #[inline(always)]
            |p, _| {
                debug_assert!(board.can_place_piece(&p));
                let shape = shapes[p.rotation];
                let y = (p.y - 1) as usize;
                let first = y + shape.top;
                if use_strip && first >= limit && y + shape.bottom < floor {
                    let row = y as i32 - (floor - scoring::STRIP_HEIGHT) as i32;
                    let mask = shape.translated(p.x, row);
                    let cost = strip.price(mask, k.gray, rise, k.repair);
                    self.children.push(Price::new(p, cost, ALL));
                    return;
                }
                if first < SKY + k.risen as usize {
                    self.hidden += 1;
                    return;
                }
                let (cost, spawns) = full_price(board, &k, &mut field, p, top.min(first));
                self.children.push(Price::new(p, cost, spawns));
            },
        );
        self.key = Some(k);
    }
}

// One lazy table per search thread (one per browser worker). Never let
// unusually complex fields permanently increase the retained capacity.
thread_local! {
    static TABLE:RefCell<Box<[Entry]>>=RefCell::new(
        std::iter::repeat_with(Entry::default).take(SLOTS).collect()
    );
}

// Paired arena games share a WASM instance, but no search history.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn reset_planner_cache() {
    TABLE.with_borrow_mut(|table| {
        for entry in table {
            entry.key = None;
        }
    });
}

pub(super) struct Trial<'a> {
    pub node: &'a Node,
    pub field: &'a Board,
    pub piece: Piece,
    pub options: &'a Options,
    pub wave: i32,
    pub mode: landings::Mode,
}

impl Trial<'_> {
    // Valid only away from the active root, with no attack to cancel.
    pub fn visit(
        self,
        required: u8,
        forecast: bool,
        stats: &mut Stats,
        mut accept: impl FnMut(&Price),
    ) {
        let n = self.node;
        debug_assert!(self.options.style == Style::Survival && n.chain.waiting == 0);
        let mut start = self.piece;
        // Normalize only when the lower pivot still has room to reach
        // every orientation. A higher held spawn can escape a crowded row.
        if start.y == 19
            && landings::open_sky(
                self.field,
                Piece { y: 20, ..start },
                n.chain.risen,
                self.mode,
            )
        {
            start.y = 20;
        }
        let key = Key {
            rows: n.rows,
            gray: n.gray,
            start,
            risen: n.chain.risen,
            wave: self.wave,
            weights: self.options.survival,
            finish_dig: self.options.finish_dig,
            repair: self.options.repair(),
            mode: self.mode,
        };
        TABLE.with_borrow_mut(|table| {
            let e = &mut table[key.slot()];
            if e.key.as_ref() == Some(&key) {
                stats.reused += e.children.len() + e.hidden;
            } else {
                e.fill(self.field, key);
            }
            stats.expanded += e.children.len() + e.hidden;
            stats.hidden += e.hidden;
            for c in &e.children {
                if c.spawns & required == required {
                    accept(c);
                } else if forecast || n.chain.risen + self.wave == 0 {
                    stats.blocked += 1;
                } else {
                    stats.pressure += 1;
                }
            }
            if e.children.capacity() > USUAL_CAPACITY * 2 {
                *e = Entry::default();
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packed_poses_match_every_legal_row_and_column() {
        for kind in draws(ALL) {
            for (r, shape) in STRIP_MASKS[kind as usize].iter().enumerate() {
                for x in -1..10 {
                    let Some(rows) = Piece::new(kind, x, 20).with_rotation(r).get_mask() else {
                        continue;
                    };
                    assert_eq!(shape.top, rows.iter().position(|&v| v != 0).unwrap());
                    assert_eq!(shape.bottom, rows.iter().rposition(|&v| v != 0).unwrap());
                    for y in
                        -(shape.top as i32)..=scoring::STRIP_HEIGHT as i32 - 1 - shape.bottom as i32
                    {
                        let mut expected = 0;
                        for (i, &v) in rows.iter().enumerate() {
                            if v != 0 {
                                expected |= u64::from(v) << (BOARD_WIDTH as i32 * (i as i32 + y));
                            }
                        }
                        assert_eq!(shape.translated(x, y), expected, "{kind:?} {r} {x} {y}");
                    }
                }
            }
        }
    }

    #[test]
    fn one_spawn_row_gives_all_seven_collision_results() {
        for rise in [0, 1, 7, 19] {
            for row in 0..=FULL {
                let mut b = Board::new();
                b.rows[SKY + rise] = row;
                let expected = draws(ALL)
                    .filter(|&kind| fits(&b, Piece::spawn(kind), rise as i32))
                    .fold(0u8, |m, kind| m | 1 << kind as u8);
                assert_eq!(spawn_mask(row), expected);
            }
        }
        // A lift of all twenty rows puts the spawn below the board.
        assert!(!draws(ALL).any(|kind| fits(
            &Board::new(),
            Piece::spawn(kind),
            VISIBLE_HEIGHT as i32
        )));
        assert_eq!(spawn_mask(FULL), 0);
    }

    #[test]
    fn cached_prices_match_a_fresh_board_for_every_sibling() {
        let mut rng = 0x26745312u32;
        let mut draw = |n| {
            rng ^= rng << 13;
            rng ^= rng >> 17;
            rng ^= rng << 5;
            rng % n
        };
        let mut entry = Entry::default();
        let mut total = 0;
        let mut classes = [0; 5];
        for turn in 0..512 {
            let mut b = Board::new();
            let height = draw(21) as usize;
            let gray = draw(height as u32 + 1) as usize;
            let gap = 1 << draw(10);
            for (i, row) in b.rows.iter_mut().enumerate().skip(BOARD_HEIGHT - height) {
                *row = if i >= BOARD_HEIGHT - gray || turn % 3 == 0 {
                    FULL ^ if turn % 2 == 0 { gap } else { 1 << draw(10) }
                } else {
                    draw(FULL)
                };
            }
            let risen = draw((21 - height) as u32) as i32;
            let wave = draw(8) as i32;
            let repair = match turn % 7 {
                0 | 1 => scoring::Repair::Standard,
                2 | 3 => scoring::Repair::Access,
                _ => scoring::Repair::Fitted,
            };
            let weights = if turn % 2 == 0 {
                *repair.weights()
            } else {
                [14, 23, 12, 9, 3, 24, 1, 7, 140, 300]
            };
            for kind in draws(ALL) {
                let start = if turn % 3 == 1 {
                    Piece::held(kind)
                } else {
                    Piece::spawn(kind)
                };
                for mode in [Drops, landings::Mode::Footprints] {
                    let key = Key {
                        rows: compact(&b),
                        gray,
                        start,
                        risen,
                        wave,
                        weights,
                        mode,
                        finish_dig: turn % 5 == 0 && gray > 0,
                        repair,
                    };
                    entry.fill(&b, key);
                    let mut expected = Vec::new();
                    let mut hidden = 0;
                    landings::visit(&b, start, risen, mode, false, |p, _| {
                        let Some((other, left, lines)) = placed(&b, p, gray, risen) else {
                            hidden += 1;
                            return;
                        };
                        classes[lines] += 1;
                        let mut mask = 0;
                        for draw in draws(ALL) {
                            if fits(&other, Piece::spawn(draw), risen + wave) {
                                mask |= 1 << draw as u8;
                            }
                        }
                        let cost = if key.finish_dig && left == 0 {
                            mask = ALL;
                            FINISH
                        } else if mask == 0 {
                            0
                        } else {
                            scoring::survival(
                                scoring::stack(&other.rows[SKY..]),
                                left,
                                risen + wave,
                                &weights,
                                key.repair,
                            )
                        };
                        expected.push((p, cost, mask));
                    });
                    assert_eq!(hidden, entry.hidden);
                    assert_eq!(expected.len(), entry.children.len());
                    total += expected.len();
                    for (price, (p, cost, mask)) in entry.children.iter().zip(expected) {
                        let landing = price.landing(kind);
                        assert_eq!(
                            (landing, price.cost, price.spawns),
                            (p, cost, mask),
                            "board {turn}"
                        );
                    }
                }
            }
        }
        assert!(
            total > 20_000 && classes.iter().all(|&n| n > 0),
            "{total} {classes:?}"
        );
    }
}
