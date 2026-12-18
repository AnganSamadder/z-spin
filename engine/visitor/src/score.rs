//! Value is denominated in 1/64 of one outgoing row. The chain bank is
//! credited only on the change, so a released row cannot be counted twice.
use crate::search::State;
use crate::{Exchange, Field, Landing, Pressure, Spin, I, T};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub(crate) struct Shape {
    base: i32,
    slot: i32,
    height: u8,
    quad: bool,
    pub lines: u8,
    pub dug: u8,
}
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
pub struct Weights {
    pub cancel: i32,
    pub active: i32,
    pub link: i32,
    pub long: i32,
    pub extra: i32,
    pub ceiling: i32,
    pub break_cost: i32,
    pub punch: i32,
    pub waste: i32,
    pub spin: i32,
    pub combo: i32,
    pub early: i32,
    pub hole: i32,
    pub bury: i32,
    pub cover: i32,
    pub rough: i32,
    pub sharp: i32,
    pub risk: i32,
    pub debt: i32,
    pub over: i32,
    pub rise: i32,
    pub gray: i32,
    pub mass: i32,
    pub foundation: i32,
    pub well: i32,
    pub quad: i32,
    pub slot: i32,
    pub hold: i32,
    pub gap: i32,
    pub decay: i32,
    pub ordinary: i32,
    pub mini: i32,
    pub pocket: i32,
    pub channel: i32,
    pub roof: i32,
    pub extend: i32,
    pub cheap: i32,
    pub center: i32,
    pub partial: i32,
    pub odd: i32,
    pub discount: i32,
    pub threshold: i32,
}
impl Default for Weights {
    fn default() -> Self {
        Self {
            cancel: 27,
            active: 55,
            link: 56,
            long: 73,
            extra: 52,
            ceiling: 14,
            break_cost: 32,
            punch: 11,
            waste: 25,
            spin: 16,
            combo: 22,
            early: 5,
            hole: 64,
            bury: 57,
            cover: 10,
            rough: 9,
            sharp: 1,
            risk: 11,
            debt: 6,
            over: 19,
            rise: 4,
            gray: 10,
            mass: 4,
            foundation: 16,
            well: 12,
            quad: 80,
            slot: 99,
            hold: 64,
            gap: 23,
            decay: 5,
            ordinary: 0,
            mini: 0,
            pocket: 0,
            channel: 0,
            roof: 0,
            extend: 0,
            cheap: 0,
            center: 0,
            partial: 0,
            odd: 0,
            discount: 0,
            threshold: 0,
        }
    }
}

impl Weights {
    #[inline]
    fn bank(&self, charge: u16) -> i32 {
        let n = charge as i32;
        self.active * i32::from(n != 0)
            + self.link * n.min(4)
            + self.long * (n - 4).clamp(0, self.ceiling - 4)
            + self.extra * (n - self.ceiling).max(0)
    }

    #[inline]
    pub fn reward(
        &self,
        old: Pressure,
        new: Pressure,
        ex: Exchange,
        landing: Landing,
        lines: u8,
        dug: u8,
    ) -> i32 {
        let full = landing.spin == Spin::Full;
        let mut gain = if landing.piece == T && !full {
            -self.waste
        } else {
            0
        };
        if lines != 0 {
            let power = landing.spin != Spin::None || lines == 4;
            gain += 64 * i32::from(ex.attack) - self.cancel * i32::from(ex.canceled)
                + self.bank(new.charge)
                - self.bank(old.charge);
            if old.charge != 0 && new.charge == 0 {
                gain -= self.break_cost;
            }
            if !power && new.charge == 0 {
                gain -= self.ordinary;
            }
            if landing.spin == Spin::Mini {
                gain += self.mini;
            }
            gain += self.punch * (i32::from(ex.sent) - 7).clamp(0, 16);
            // On a break, a long chain is useful only to the extent that
            // the opponent actually receives it.
            if ex.surge != 0 {
                gain += self.extend * (i32::from(ex.sent) - 10).clamp(-6, 6);
            }
            gain -= self.cheap * (i32::from(ex.canceled) - 2).clamp(0, 8);
            gain += if full {
                self.spin + if lines >= 2 { 10 } else { 0 }
            } else {
                3 * i32::from(power)
            };
            gain += 6 * i32::from(dug > 0 && power) + self.early * i32::from(lines == 4);
        }
        gain
    }

    #[inline]
    pub(crate) fn geometry(&self, state: &State, lines: u8, dug: u8) -> Shape {
        let board = &state.field;
        let mut h = [0i32; 10];
        let gray = i32::from(state.gray);
        let cells = i32::from(state.cells);
        // Summarize each ordinary column. The largest benchmarked fields
        // and the public 40-row limit use the same packed statistics.
        let cols = board.0.map(|v| v >> gray);
        let occupied = cols.iter().fold(0, |a, &c| a | c);
        let peak = (64 - occupied.leading_zeros()) as i32;
        let mut packed = 0;
        let mut best = u32::MAX;
        let pockets = if occupied < 1024 {
            for (x, c) in cols.iter().enumerate() {
                let z = PROFILE[(*c & 1023) as usize];
                packed += z;
                let height = z & 511;
                h[x] = height as i32;
                best = best.min((height << 4) + x as u32);
            }
            five_each(&cols)
        } else {
            let mut pockets = 0;
            for (x, &c) in cols.iter().enumerate() {
                let z = lane(c);
                packed += z;
                let height = z & 511;
                h[x] = height as i32;
                best = best.min((height << 4) + x as u32);
                let shelf = (!c) & (c >> 1);
                if shelf != 0 {
                    let l = if x == 0 { !0 } else { cols[x - 1] };
                    let r = if x == 9 { !0 } else { cols[x + 1] };
                    pockets += (shelf & (!(l | l >> 1) | !(r | r >> 1))).count_ones() as i32;
                }
            }
            pockets
        };
        let mut low = (best & 15) as usize;
        let shortest = (best >> 4) as i32;
        let holes = (packed & 511) as i32 - cells;
        let cover = ((packed >> 9) & 511) as i32;
        let cap = ((packed >> 18) & 15) as i32;
        let bury = ((packed >> 22) & 15) as i32;
        let odd = (packed >> 26) as i32;
        // Heights are at most 40. Nine squared differences sum to
        // 14,400 or less, and even ten dents cost less than 10,000.
        let small = h.map(|v| v as i16);
        let mut sums = 0i16;
        let mut squares = 0i16;
        for i in 1..10 {
            let d = small[i] - small[i - 1];
            sums += d.abs();
            squares += d * d;
        }
        let l = h[low.saturating_sub(1)] - shortest;
        let r = h[(low + 1).min(9)] - shortest;
        let free = l + r;
        let rough = i32::from(sums) - free;
        let sharp = i32::from(squares) - l * l - r * r;
        let dent = |d: i16| (d - 1).max(0) * 9 + (d - 3).max(0) * 15;
        let trap = match low {
            0 => r,
            9 => l,
            _ => l.min(r),
        };
        let mut penalty = dent(small[1] - small[0]) + dent(small[8] - small[9]) - dent(trap as i16);
        for x in 1..9 {
            penalty += dent(small[x - 1].min(small[x + 1]) - small[x]);
        }
        let dents = i32::from(penalty);
        let total = peak + gray;
        let mut score = self.mass * (cells + cells.min(20)) + self.foundation * h[low]
            - self.hole * holes
            - self.bury * bury
            - self.cover * cover
            - 30 * cap
            - self.rough * rough
            - self.sharp * sharp
            - free
            - dents
            - self.gray * gray;
        score += self.pocket * pockets - self.odd * (odd - 5).abs();
        score -= self.channel * (trap - 1).max(0);
        score -= self.center * (h[3].max(h[4]).max(h[5]).max(h[6]) + gray - 8).max(0);
        let mut gap = 0;
        if gray != 0 {
            let top = 1u64 << (gray - 1);
            let col = board.0.iter().position(|&v| v & top == 0).unwrap_or(low);
            let depth = (board.0[col] & (top - 1)).leading_zeros() as i32 - 64 + gray;
            if h[col] == 0 {
                low = col;
                gap = depth;
                score += self.gap * depth.min(4);
            } else {
                score -= self.gap * h[col].min(6);
            }
        }
        let offset = h[low] + gray - gap;
        let mut other = !0;
        for (i, c) in board.0.iter().enumerate() {
            if i != low {
                other &= *c;
            }
        }
        let well = (other >> offset).trailing_ones() as i32;
        score += self.well * well.min(5);
        let value = if total < 18 {
            let (slot, partial) = slots(board, h, gray);
            if slot != 0 {
                slot * self.slot + self.roof * 4
            } else {
                partial * self.partial
            }
        } else {
            0
        };
        Shape {
            base: score,
            slot: value,
            quad: well >= 4,
            height: total as u8,
            lines,
            dug,
        }
    }
    #[inline]
    pub(crate) fn complete(&self, shape: Shape, state: &State, upcoming: &[u8]) -> (i32, i32) {
        Quiet::new(
            self,
            &state.chain,
            state.hold,
            state.gray,
            state.risen,
            upcoming,
        )
        .cost(self, shape)
    }
}

// Count fillable T doubles and nearly complete shelves, using the depth
// below the middle column as well as the two shoulders.
#[inline]
fn slots(board: &Field, h: [i32; 10], gray: i32) -> (i32, i32) {
    let mut best = 0;
    let mut partial = 0;
    for mid in 1..9 {
        let y = h[mid] + gray;
        let l = board.0[mid - 1] >> y;
        let r = board.0[mid + 1] >> y;
        if l & r & 1 == 0 || (l | r) & 2 != 0 || (l >= 4 && r >= 4) {
            continue;
        }
        let mut both = 3;
        for (x, &col) in board.0.iter().enumerate() {
            if x + 1 < mid || x > mid + 1 {
                both &= col >> y;
            }
        }
        let ready = 1 + 2 * both.count_ones() as i32;
        if (l | r) & 4 == 0 {
            partial = partial.max(ready)
        } else {
            best = best.max(ready)
        }
    }
    (best, partial)
}

// Every placement without a clear leaves its siblings with the same
// reserve, previews and next packet. Compute that part of the price once.
#[derive(Clone, Copy)]
pub(crate) struct Quiet {
    offset: i32,
    peak: i32,
    danger: i32,
    threat: i32,
    slot: i32,
    quad: i32,
}
impl Quiet {
    #[inline]
    pub(crate) fn new(
        w: &Weights,
        chain: &crate::Pressure,
        held: u8,
        gray: u8,
        raised: u8,
        upcoming: &[u8],
    ) -> Self {
        let total = raised as i32;
        let reserve = match held {
            I => 54 + 5 * i32::from(gray.min(8)),
            T => 51,
            5 | 6 => 15,
            1 => -14,
            _ => 0,
        };
        let now = held == I || upcoming.first() == Some(&I);
        let pending = i32::from(chain.pending());
        Self {
            offset: w.hold * reserve / 64 - w.rise * total
                + w.combo * i32::from(chain.combo.min(5)),
            peak: total,
            danger: pending.min(8) - 15 - w.threshold,
            threat: pending - 17,
            slot: 1 + i32::from(held == T || upcoming.iter().take(4).any(|&p| p == T)),
            quad: if now {
                w.quad
            } else if upcoming.iter().take(3).any(|&p| p == I) {
                w.quad / 3
            } else {
                0
            },
        }
    }
    #[inline]
    pub(crate) fn cost(self, w: &Weights, shape: Shape) -> (i32, i32) {
        let total = self.peak + shape.height as i32;
        let d = (total + self.danger).max(0);
        let t = (total + self.threat).clamp(0, 100);
        let bonus = if total < 18 {
            shape.slot * self.slot / 8
        } else {
            0
        };
        let price = shape.base + self.offset + 5 * total
            - w.over * (total - 9).max(0)
            - w.risk * d * d
            - w.debt * t * t
            + i32::from(shape.quad) * self.quad
            + bonus;
        (price, total)
    }
}

#[cfg(test)]
impl Weights {
    #[inline]
    fn reference_shape(&self, state: &State, lines: u8, dug: u8) -> Shape {
        let board = &state.field;
        let mut h = [0i32; 10];
        let gray = i32::from(state.gray);
        let cells = i32::from(state.cells);
        let mut shortest = i32::MAX;
        let mut holes = -cells;
        let mut bury = 0;
        let mut cover = 0;
        let mut peak = 0i32;
        let mut pockets = 0;
        let mut odd = 0i32;
        let mut low = 0;
        let mut cap = 0i32;
        // The bottom gray rows each have one open cell. They cost no
        // ordinary holes, even when there is a stack on top of them.
        for (x, col) in board.0.iter().copied().enumerate() {
            let clean = col >> gray;
            let height = (64 - clean.leading_zeros()) as i32;
            holes += height;
            h[x] = height;
            odd += height & 1;
            if clean & (clean + 1) != 0 {
                let above = (height - clean.trailing_ones() as i32 - 1).max(0);

                cover += above;
                let mask = (!clean) & ((1 << height) - 1);
                bury += 1;
                cap += i32::from(above > 2);
                if self.pocket != 0 {
                    let l = if x == 0 { !0 } else { board.0[x - 1] >> gray };
                    let r = if x == 9 { !0 } else { board.0[x + 1] >> gray };
                    // Opening leading under a single roof. Clearing the
                    // row can make the whole burden disappear at once.
                    let shelf = mask & (clean >> 1);
                    let side = !(l | (l >> 1)) | !(r | (r >> 1));
                    pockets += (shelf & side).count_ones() as i32;
                }
            }
            peak = peak.max(height);
            if height < shortest {
                shortest = height;
                low = x;
            }
        }
        // Sum all edges and remove the two beside the chosen well.
        // Keeping the same ten columns lets native builds vectorize.
        let mut rough = 0;
        let mut sharp = 0;
        for x in 1..10 {
            let delta = (h[x] - h[x - 1]).abs();
            rough += delta;
            sharp += delta * delta;
        }
        let l = h[low.saturating_sub(1)] - shortest;
        let r = h[(low + 1).min(9)] - shortest;
        let free = l + r;
        rough -= free;
        sharp -= l * l + r * r;
        let dent = |d: i32| (d - 1).max(0) * 9 + (d - 3).max(0) * 15;
        let trap = if low == 0 {
            r
        } else if low == 9 {
            l
        } else {
            l.min(r)
        };
        let mut dents = dent(h[1] - h[0]) + dent(h[8] - h[9]) - dent(trap);
        for x in 1..9 {
            dents += dent(h[x - 1].min(h[x + 1]) - h[x]);
        }
        let total = peak + gray;
        let mut score = self.mass * (cells + cells.min(20)) + self.foundation * h[low]
            - self.hole * holes
            - self.bury * bury
            - self.cover * cover
            - 30 * cap
            - self.rough * rough
            - self.sharp * sharp
            - free
            - dents
            - self.gray * gray;
        score += self.pocket * pockets - self.odd * (odd - 5).abs();
        score -= self.channel * (trap - 1).max(0);
        score -= self.center * (h[3].max(h[4]).max(h[5]).max(h[6]) + gray - 8).max(0);
        let mut gap = 0;
        if gray != 0 {
            let top = 1u64 << (gray - 1);
            let col = board.0.iter().position(|&v| v & top == 0).unwrap_or(low);
            let depth = (board.0[col] & (top - 1)).leading_zeros() as i32 - 64 + gray;
            if h[col] == 0 {
                low = col;
                gap = depth;
                score += self.gap * depth.min(4);
            } else {
                score -= self.gap * h[col].min(6);
            }
        }
        let offset = h[low] + gray - gap;
        let mut other = !0;
        for (i, c) in board.0.iter().enumerate() {
            if i != low {
                other &= *c;
            }
        }
        let well = (other >> offset).trailing_ones() as i32;
        score += self.well * well.min(5);
        let value = if total < 18 {
            let (slot, partial) = slots(board, h, gray);
            if slot != 0 {
                slot * self.slot + self.roof * 4
            } else {
                partial * self.partial
            }
        } else {
            0
        };
        Shape {
            base: score,
            slot: value,
            quad: well >= 4,
            height: total as u8,
            lines,
            dug,
        }
    }
    #[inline]
    fn reference_price(&self, shape: Shape, state: &State, upcoming: &[u8]) -> (i32, i32) {
        let gray = state.gray as i32;
        let total = shape.height as i32 + i32::from(state.risen);
        let pending = i32::from(state.chain.pending());
        let danger = (total + pending.min(8) - 15 - self.threshold).max(0);
        let threat = (total + pending - 17).clamp(0, 100);
        let mut score = shape.base - self.rise * i32::from(state.risen) + 5 * total
            - self.over * (total - 9).max(0)
            - self.risk * danger * danger
            - self.debt * threat * threat
            + self.combo * i32::from(state.chain.combo.min(5));
        if shape.quad {
            let now = state.hold == I || upcoming.first() == Some(&I);
            let ready = now || upcoming.iter().take(3).any(|&p| p == I);
            score += if now {
                self.quad
            } else if ready {
                self.quad / 3
            } else {
                0
            };
        }
        if total < 18 && shape.slot != 0 {
            let near = state.hold == T || upcoming.iter().take(4).any(|&p| p == T);
            score += shape.slot * if near { 2 } else { 1 } / 8;
        }
        let reserve = match state.hold {
            I => 54 + 5 * gray.min(8),
            T => 51,
            5 | 6 => 15,
            1 => -14,
            _ => 0,
        };
        (score + self.hold * reserve / 64, total)
    }
}

#[cfg(test)]
mod static_prices {
    use super::*;
    use crate::{I, NONE, T};
    #[test]
    fn silent_siblings_and_column_profiles_are_exact() {
        let mut rng = cover_seed();
        for i in 0..120_000u32 {
            let top = if i % 3 == 0 { 10 } else { 1 + rng() % 40 };
            let gray = (rng() % (top + 1)) as u8;
            let mut field = Field::default();
            for y in 0..gray {
                let gap = rng() as usize % 10;
                for (x, col) in field.0.iter_mut().enumerate() {
                    *col |= u64::from(x != gap) << y;
                }
            }
            let mut cells = 0;
            for col in &mut field.0 {
                let bits = if i % 5 == 0 {
                    (1u64 << (rng() % (top + 1 - gray as u32))) - 1
                } else {
                    (u64::from(rng()) | ((rng() as u64) << 32))
                        & ((1u64 << (top - gray as u32)) - 1)
                };
                cells += bits.count_ones() as u16;
                *col |= bits << gray;
            }
            // Permit high and nearly full fields, and multiple queued rises.
            let before = Pressure {
                charge: (rng() % 20) as u16,
                combo: (rng() % 17) as u16,
                due: std::array::from_fn(|_| (rng() % 17) as u16),
                opener_sent: (rng() % 7) as u16,
            };
            let mut chain = before;
            let hold = if i % 7 == 0 {
                T
            } else if i % 23 == 0 {
                I
            } else if i % 53 == 0 {
                NONE
            } else {
                (rng() % 7) as u8
            };

            let k = (rng() % 400) as u16;
            let exchange = chain.lock(k, 0, crate::Spin::None, false, false);
            let lifted = (rng() % 12) as u8;
            let mut state = State {
                field,
                chain,
                hold,
                gray,
                cells,
                risen: lifted + exchange.rise as u8,
                cursor: 1,
                clutch: false,
                forced: false,
            };
            let w = Weights {
                pocket: if i % 6 == 0 {
                    0
                } else {
                    (rng() % 253) as i32 - 130
                },
                odd: (rng() % 100) as i32 - 53,
                partial: (rng() % 201) as i32 - 50,
                threshold: (rng() % 7) as i32 - 3,
                hold: (rng() % 100) as i32 - 20,
                ..Weights::default()
            };
            let suffix: [u8; 7] = std::array::from_fn(|_| (rng() % 7) as u8);
            let next = &suffix[..(rng() % 8) as usize];
            let scalar = w.reference_shape(&state, 0, 0);
            let trial = w.geometry(&state, 0, 0);
            assert_eq!(scalar, trial, "case {i} at height {top}, {field:?}");
            let (price, total) = w.reference_price(scalar, &state, next);
            let result = w.complete(trial, &state, next);
            assert_eq!(result, (price, total));
            state.gray = 0;
            state.cells = field.0.iter().map(|v| v.count_ones() as u16).sum();
            assert_eq!(w.reference_shape(&state, 2, 1), w.geometry(&state, 2, 1));
        }
    }
    fn cover_seed() -> impl FnMut() -> u32 {
        let mut x = 0xac11_1008u32;
        move || {
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            x
        }
    }
}

// Per column, the first two totals are each bounded by 40 × 10, the
// last three by 10. Addition cannot carry into a neighboring total.
const fn lane(c: u64) -> u32 {
    let h = 64 - c.leading_zeros();
    let above = h.saturating_sub(c.trailing_ones() + 1);
    h | (above << 9)
        | (u32_from(above > 2) << 18)
        | (u32_from(c & (c + 1) != 0) << 22)
        | ((h & 1) << 26)
}
const fn u32_from(b: bool) -> u32 {
    b as u32
}
static PROFILE: [u32; 1024] = {
    let mut data = [0; 1024];
    let mut x = 0;
    while x < 1024 {
        data[x] = lane(x as u64);
        x += 1;
    }
    data
};
// Pack columns 0..=5, and 4..=9. In each word inspect five columns
// with one neighbor in reserve. The ninth bit of a ten-cell column
// (starting from zero) cannot have an occupied cell above it. Ignore
// that bit to suppress carry across column boundaries. No access is
// possible from outside the first and last columns.
#[inline]
fn five_each(c: &[u64; 10]) -> i32 {
    const UNIT: u64 = 1 + (1 << 10) + (1 << 20) + (1 << 30) + (1 << 40);
    const MASK: u64 = UNIT * 511;
    let word = |k: usize| {
        c[k] | (c[k + 1] << 10)
            | (c[k + 2] << 20)
            | (c[k + 3] << 30)
            | (c[k + 4] << 40)
            | (c[k + 5] << 50)
    };
    let count = |stack: u64, select: u64| {
        let shelf = (!stack) & (stack >> 1);
        let open = !(stack | (stack >> 1)) & (MASK | (MASK << 10));
        (select & shelf & ((open << 10) | (open >> 10))).count_ones()
    };
    (count(word(0), MASK) + count(word(4), MASK << 10)) as i32
}
#[cfg(test)]
mod side_access {
    use super::*;
    fn cell_walk(c: &[u64; 10]) -> i32 {
        let mut n = 0;
        for x in 0..10 {
            for y in 0..9 {
                let h = 3 << y;
                if c[x] & h != 2 << y {
                    continue;
                }
                if (x > 0 && c[x - 1] & h == 0) || (x < 9 && c[x + 1] & h == 0) {
                    n += 1;
                }
            }
        }
        n
    }
    #[test]
    fn projection_includes_midpoint_and_walls_once() {
        let mut cols = [0u64; 10];
        for (i, c) in cols.iter_mut().enumerate() {
            *c = if i % 2 == 0 { 682 } else { 0 };
        }
        assert_eq!(five_each(&cols), 25);
        cols.reverse();
        assert_eq!(five_each(&cols), 25);
        assert_eq!(five_each(&[682; 10]), 0);
    }
    #[test]
    fn roof_and_open_side_exhaustion() {
        for x in 0..10usize {
            for y in 0..9 {
                for a in 0u64..64 {
                    let mut c = [1023; 10];
                    for (i, n) in c.iter_mut().enumerate() {
                        if i.abs_diff(x) <= 1 {
                            let bits = (a >> (2 * (i + 1 - x))) & 3;
                            *n = (*n & !(3 << y)) | (bits << y);
                        }
                    }
                    assert_eq!(five_each(&c), cell_walk(&c));
                }
            }
        }
        let mut rng = 1378469u32;
        for _ in 0..65536 {
            let c = std::array::from_fn(|_| {
                rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
                u64::from(rng >> 22)
            });
            assert_eq!(five_each(&c), cell_walk(&c));
        }
    }
}
