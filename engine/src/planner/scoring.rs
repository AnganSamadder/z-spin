//! Leaf costs and transition rewards. A lower cost is a better position.
//! The fitted starting values and trials are in docs/research/{search,versus}.md.
use super::{Board, Kind, Piece, Style, FULL, SKY};
use crate::board::{BOARD_HEIGHT, BOARD_WIDTH};

// Holes, rows with holes, cover depth, linear and quadratic roughness,
// aggregate height, peak, danger, garbage rows, cover over the top gap.
// Every hole has depth >= 1. Even the shallowest costs 318 - 124
// before its row penalty. Finesse retains its original route trade-off.
pub const SURVIVAL: [i32; 10] = [-124, 495, 318, 96, 0, -4, -30, 11, 621, 334];
pub const FITTED: [i32; 10] = [-190, 495, 291, 94, 0, -6, 16, 11, 621, 399];

// Both evaluators must apply the same prices. Standard and Access differ
// only in whether a hole near open space can earn a discount.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Repair {
    Standard,
    Access,
    Fitted,
}

impl Repair {
    #[inline(always)]
    pub(super) fn weights(self) -> &'static [i32; 10] {
        match self {
            Self::Fitted => &FITTED,
            _ => &SURVIVAL,
        }
    }

    #[inline(always)]
    fn trough(self) -> i32 {
        if self == Self::Fitted {
            184
        } else {
            190
        }
    }

    #[inline(always)]
    fn gaps(self) -> [i32; 4] {
        if self == Self::Fitted {
            [26, 68, 36, 9]
        } else {
            [25, 45, 25, 9]
        }
    }
}

const FINESSE: [i32; 10] = [1088, 174, 90, 93, 13, 5, 45, 4, 621, 373];
// Lines spent, spent T, quad, holes, roughness, high stack, danger,
// garbage, cover, I well, setup, back-to-back, combo, future discount.
pub const TACTICS: [i32; 14] = [31, 18, 14, 56, 3, 26, 16, 23, 18, 6, 132, 11, 20, 7];

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct Chain {
    pub streak: i32,
    pub b2b: bool,
    pub waiting: i32,
    // Holes from future packets are unknown. Only count their height.
    pub risen: i32,
}

impl Chain {
    pub(super) fn apply(
        mut self,
        clear: usize,
        spin: bool,
        perfect: bool,
        used_t: bool,
        step: usize,
        t: &[i32; 14],
    ) -> (Self, i32) {
        let discount = 100 - t[13] * step as i32;
        // A miss cannot attack or break back-to-back. Only spending a T
        // costs points, and up to six waiting rows rise immediately.
        if clear == 0 {
            self.streak = 0;
            let rise = self.waiting.min(6);
            self.risen += rise;
            self.waiting -= rise;
            let gain = if used_t { -t[1] } else { 0 };
            return (self, gain * discount / 100);
        }
        self.streak += 1;
        let paid_spin = spin && !perfect;
        let difficult = paid_spin || clear == 4;
        let base = if paid_spin {
            [0, 2, 4, 6][clear]
        } else {
            [0, 0, 1, 2, 4][clear]
        };
        let combo = ((self.streak - 1) / 2).clamp(0, 4);
        let attack = base + i32::from(self.b2b && difficult) + 6 * i32::from(perfect) + combo;
        self.b2b = difficult;
        let canceled = self.waiting.min(attack);
        self.waiting -= canceled;
        // All rows cancel at face value. When ranking moves, prioritize
        // rows that reach the opponent and discount speculative combos.
        let attack_value = 40 * (attack - canceled) + 21 * canceled - 5 * combo;
        let gain = attack_value - t[0] * clear as i32 - t[1] * i32::from(used_t && !spin)
            + t[2] * i32::from(clear == 4)
            + 12 * i32::from(spin);
        (self, gain * discount / 100)
    }
}

// A T slot has two shoulders and a vertical channel. A roof on one side
// supplies the last corner. The route verifier proves the final rotation.
pub(super) fn slot(b: &Board, x: usize, height: i32) -> Option<(Piece, i32, bool)> {
    if height > 15 {
        return None;
    }
    let y = 38 - height as usize;
    let mid = 1 << x;
    let sides = mid * 2 + mid / 2;
    if b.rows[y + 1] & sides != sides || b.rows[y] & sides != 0 {
        return None;
    }
    let roof = b.rows[y - 1] & sides;
    if roof == sides {
        return None;
    }
    let channel = sides ^ roof;
    if roof != 0 && b.rows[SKY..y].iter().any(|r| r & channel != 0) {
        return None;
    }
    let bottom = b.rows[y + 1] | mid;
    let across = b.rows[y] | sides | mid;
    let lines = i32::from(across == FULL) + i32::from(bottom == FULL);
    Some((
        Piece::new(Kind::T, x as i32, y as i32).with_rotation(2),
        lines,
        roof != 0,
    ))
}

// Each column gains one level per row starting at its first occupied cell,
// including holes. Spread the seen mask into ten five-bit counters so one
// addition updates all heights. No counter can exceed 20 or carry into another.
const HEIGHT_BITS: usize = 5;
const ROUGHNESS_SHIFT: usize = BOARD_WIDTH * HEIGHT_BITS;
pub(super) static HEIGHT_STEPS: [u64; FULL as usize + 1] = {
    let mut steps = [0; FULL as usize + 1];
    let mut mask = 1;
    while mask < steps.len() {
        steps[mask] = (steps[mask >> 1] << HEIGHT_BITS) | (mask & 1) as u64;
        mask += 1;
    }
    // Each edge between a seen and unseen column contributes one level
    // of height difference. The spare high bits can hold all 9 * 20.
    mask = 1;
    while mask < steps.len() {
        let edges = (mask ^ (mask >> 1)) & (FULL as usize >> 1);
        steps[mask] |= (edges.count_ones() as u64) << ROUGHNESS_SHIFT;
        mask += 1;
    }
    steps
};

#[derive(Default)]
struct Surface {
    heights: u64,
    lowest: u32,
    shoulders: u32,
    holes: i32,
    buried: i32,
    cover: i32,
    depth: i32,
    peak: i32,
    sum: i32,
    digging: i32,
}

#[inline(always)]
pub(super) fn stack(mut rows: &[u32]) -> &[u32] {
    // Skip empty sky in blocks. Keep the garbage suffix in the stack.
    while let Some(rest) = rows.strip_prefix(&[0; 4]) {
        rows = rest;
    }
    while let Some(rest) = rows.strip_prefix(&[0]) {
        rows = rest;
    }
    rows
}

// Give an opening more weight if there are two adjacent empty columns.
// A row gets the last discount only when all its holes are within two
// cells of an entrance. This estimates the cost of repair. Only the
// movement generator decides whether a particular piece can slide in.
#[inline(always)]
fn tuck_credit(repair: Repair, near: u32, wide: u32, shallow_rows: u32) -> i32 {
    let [side, broad, shallow] = if repair == Repair::Fitted {
        [192, 90, 300]
    } else {
        [110, 70, 220]
    };
    side * near as i32 + broad * wide as i32 + shallow * shallow_rows as i32
}

impl Surface {
    fn height(&self, x: usize) -> i32 {
        ((self.heights >> (HEIGHT_BITS * x)) & ((1 << HEIGHT_BITS) - 1)) as i32
    }

    #[inline(always)]
    fn read(stack: &[u32], gray: usize, survival: bool, repair: Repair) -> Self {
        let (rows, garbage) = stack.split_at(stack.len() - gray);
        let mut result = Self {
            peak: stack.len() as i32,
            lowest: FULL,
            ..Self::default()
        };
        // One bit in each of six ten-bit lanes. Multiplying by this
        // repeats a row mask across the previous six levels of cover.
        const REPEAT_SIX: u64 = ((1_u64 << (6 * BOARD_WIDTH)) - 1) / FULL as u64;
        let mut history = 0u64;
        let mut seen = 0u32;
        let gap_at = |i| garbage.get(i).map_or(0, |&r| FULL ^ r);
        let gap = gap_at(0);
        let second = gap_at(1);
        let third = gap_at(2);
        let later = gap_at(3) | gap_at(4);
        for &row in rows {
            let covered = row & gap != 0;
            if survival {
                // Count each trough level below the top one. Both neighbors
                // (or walls) must already have appeared in a higher row.
                let sides = ((seen << 1) | 1) & ((seen >> 1) | (1 << (BOARD_WIDTH - 1)));
                result.digging += repair.trough() * (sides & !(seen | row)).count_ones() as i32;
                // Work upward so the first covered gap wins. A row is
                // charged once, even if it blocks several future gaps.
                if gray != 0 {
                    let [first_price, second_price, third_price, last_price] = repair.gaps();
                    let mut price = if row & later != 0 { last_price } else { 0 };
                    if row & third != 0 {
                        price = third_price;
                    }
                    if row & second != 0 {
                        price = second_price;
                    }
                    if covered {
                        price = first_price;
                    }
                    result.digging += price * (10 - row.count_ones() as i32);
                }
            }
            // Each match counts a level since the first cover of this
            // hole. The six copies cap the depth, even on a tall stack.
            let air = seen & !row;
            if repair != Repair::Standard && air != 0 {
                let free = FULL & !(seen | row);
                let side = |m: u32| (m << 1) | (m >> 1);
                let near = air & side(free);
                let wide = near & side(free & side(free));
                let far = air & !(near | side(near));
                result.digging -= tuck_credit(
                    repair,
                    near.count_ones(),
                    wide.count_ones(),
                    u32::from(far == 0),
                );
            }
            history = (history << BOARD_WIDTH) | u64::from(seen);
            result.buried += i32::from(air != 0);
            result.holes += air.count_ones() as i32;
            result.depth += (history & (u64::from(air) * REPEAT_SIX)).count_ones() as i32;
            seen |= row;
            result.sum += seen.count_ones() as i32;
            result.heights += HEIGHT_STEPS[seen as usize];
            result.cover += i32::from(covered);
            // The last nonempty set of unseen columns ties for lowest.
            // Tempo takes its least significant bit to break ties to the left.
            if seen != FULL {
                result.lowest = FULL ^ seen;
            }
            // A slot needs two shoulders around a column open to the sky.
            // setup() still verifies height, roof, channel and completed lines.
            result.shoulders |= (row << 1) & (row >> 1) & !seen;
        }
        result
    }

    #[inline(always)]
    fn roughness(&self, well: Option<usize>, a: i32, b: i32) -> i32 {
        if well.is_none() && b == 0 {
            return a * (self.heights >> ROUGHNESS_SHIFT) as i32;
        }
        let mut total = 0;
        for x in 1..10 {
            if well != Some(x) && well != Some(x - 1) {
                let d = (self.height(x) - self.height(x - 1)).abs();
                total += a * d + b * d * d;
            }
        }
        total
    }

    #[inline(always)]
    fn score(&self, gray: usize, risen: i32, w: &[i32; 10]) -> i32 {
        let peak = self.peak + risen;
        w[0] * self.holes
            + w[1] * self.buried
            + w[2] * self.depth
            + self.roughness(None, w[3], w[4])
            + w[5] * self.sum
            + w[6] * peak
            + w[7] * (peak - 12).max(0).pow(2)
            + w[8] * gray as i32
            + w[9] * self.cover
            + self.digging
    }

    fn setup(&self, board: &Board, gray: usize, tempo: bool) -> i32 {
        let mut best = 0;
        let mut slots = self.shoulders;
        while slots != 0 {
            let x = slots.trailing_zeros() as usize;
            slots &= slots - 1;
            if let Some((_, lines, roof)) = slot(board, x, self.height(x) + gray as i32) {
                let rewards = match (tempo, roof) {
                    (true, true) => [46, 92, 144],
                    (true, false) => [4, 12, 24],
                    (false, true) => [80, 132, 182],
                    (false, false) => [4, 11, 25],
                };
                best = best.max(rewards[lines as usize]);
            }
        }
        best
    }
}

#[inline(always)]
pub(super) fn value(
    board: &Board,
    gray: usize,
    risen: i32,
    style: Style,
    weights: &[i32; 10],
    t_near: bool,
    i_near: bool,
) -> i32 {
    let rows = stack(&board.rows[SKY..]);
    if style == Style::Survival {
        return survival(rows, gray, risen, weights, Repair::Standard);
    }
    let f = Surface::read(rows, gray, style == Style::Spin, Repair::Standard);
    let peak = f.peak + risen;
    let gray_rows = gray as i32;
    let danger = 6 * (peak - 10).max(0).pow(2);
    if let Some(x) = style.well() {
        // An I can finish four rows *above* the floor of a partially
        // buried well. A garbage gap below it gets its own cover cost.
        let well = f.height(x);
        let rows = aligned(board, BOARD_HEIGHT - gray - well as usize, x);
        return 70 * f.holes
            + 12 * f.buried
            + 5 * f.depth
            + f.roughness(Some(x), 3, 1)
            + 2 * peak
            + danger
            + 45 * gray_rows
            + 21 * f.cover
            + (if gray > 0 { 18 } else { 65 }) * well
            - (if i_near { 22 } else { 13 }) * rows;
    }
    if style == Style::Spin {
        // A usable slot can sit immediately above garbage. Its side
        // channel and the height after any visible rise still matter.
        let slot = if t_near && peak < 15 {
            f.setup(board, gray, false)
        } else {
            0
        };
        return 70 * f.holes
            + 12 * f.buried
            + 6 * f.depth
            + f.roughness(None, 3, 1)
            + 4 * peak
            + 9 * (peak - 8).max(0).pow(2)
            + 60 * gray_rows
            + 22 * f.cover
            + f.digging / 12
            - slot * 135 / 100;
    }
    debug_assert_eq!(style, Style::Finesse);
    f.score(gray, risen, &FINESSE)
}

#[inline(always)]
pub(super) fn survival(
    rows: &[u32],
    gray: usize,
    risen: i32,
    weights: &[i32; 10],
    repair: Repair,
) -> i32 {
    Surface::read(rows, gray, true, repair).score(gray, risen, weights)
}

// The six rows immediately above the garbage fit in a single word. Each
// ten-bit lane has column zero on the left. The top row is the low lane.
pub(super) const STRIP_HEIGHT: usize = 6;
const STRIP_BITS: u32 = (STRIP_HEIGHT * BOARD_WIDTH) as u32;
const BAND: u64 = (1 << STRIP_BITS) - 1;
const LEFT: u64 = BAND / FULL as u64;
const RIGHT: u64 = LEFT << (BOARD_WIDTH - 1);
const LOW: u64 = BAND ^ RIGHT;

pub(super) struct Strip {
    bits: u64,
    gaps: [u32; 5],
}

impl Strip {
    pub(super) fn new(b: &Board, gray: usize) -> Self {
        let (field, garbage) = b.rows.split_at(BOARD_HEIGHT - gray);
        let bits = field
            .last_chunk::<STRIP_HEIGHT>()
            .unwrap()
            .iter()
            .rev()
            .fold(0, |bits, &row| (bits << BOARD_WIDTH) | u64::from(row));
        // Each garbage row has exactly one gap. A missing row shifts
        // past the entire strip, so it can never charge for cover.
        let gaps =
            std::array::from_fn(|i| garbage.get(i).map_or(STRIP_BITS, |row| row.trailing_ones()));
        Self { bits, gaps }
    }

    // The caller has checked the bounds of the landing and the next spawn.
    #[inline(always)]
    pub(super) fn price(&self, mask: u64, gray: usize, rise: i32, repair: Repair) -> i32 {
        let mut bits = self.bits | mask;
        // Carry into an occupied tenth bit identifies a full row.
        let mut clears = ((bits & LOW) + LEFT) & bits & RIGHT;
        while clears != 0 {
            // Shift everything through the top clear down one lane. Rows
            // below it stay put, including all remaining clear positions.
            let prefix = clears ^ (clears - 1);
            bits = (bits & !prefix) | ((bits << BOARD_WIDTH) & prefix);
            clears &= clears - 1;
        }
        // Zero has 64 trailing zeros, giving six empty rows as well.
        let empty = bits.trailing_zeros() as usize / BOARD_WIDTH;
        let peak = (gray + STRIP_HEIGHT - empty) as i32;
        self.surface(bits, peak, repair)
            .score(gray, rise, repair.weights())
    }

    // Linear roughness needs only the edge count in the high bits of heights.
    // Keep using Surface::read when a score needs individual column heights.
    #[inline(always)]
    fn surface(&self, bits: u64, peak: i32, repair: Repair) -> Surface {
        // Mark the high bit of each nonempty lane. No carry can enter the next one.
        let marked = |x: u64| (((x & LOW) + LOW) | x) & RIGHT;
        // Prefix OR down the field. A bit stays set from its first occupied row.
        let mut seen = bits | (bits << 10);
        seen |= seen << 20;
        seen |= seen << 40;
        seen &= BAND;
        let air = seen & !bits;
        let holes = air.count_ones() as i32;
        // Every hole has cover one row up. Four more levels can contribute
        // before we run out of rows in this strip.
        let depth = holes
            + ((air & (seen << 20)).count_ones()
                + (air & (seen << 30)).count_ones()
                + (air & (seen << 40)).count_ones()
                + (air & (seen << 50)).count_ones()) as i32;
        let edges = ((seen ^ (seen >> 1)) & LOW).count_ones();
        let above = seen << 10;
        let sides = ((above << 1) | LEFT) & ((above >> 1) | RIGHT);
        let mut f = Surface {
            heights: u64::from(edges) << ROUGHNESS_SHIFT,
            peak,
            holes,
            depth,
            sum: seen.count_ones() as i32,
            buried: marked(air).count_ones() as i32,
            digging: repair.trough() * (sides & !seen & BAND).count_ones() as i32,
            ..Surface::default()
        };
        if repair != Repair::Standard {
            // All three credit counts vanish when air is zero. Mask
            // horizontal steps at the ten-bit row boundaries.
            let free = BAND & !seen;
            let side = |m: u64| ((m & LOW) << 1) | ((m >> 1) & LOW);
            let near = air & side(free);
            let wide = near & side(free & side(free));
            let far = air & !(near | side(near));
            f.digging -= tuck_credit(
                repair,
                near.count_ones(),
                wide.count_ones(),
                (marked(air) & !marked(far)).count_ones(),
            );
        }
        // Every validated garbage row has a gap, including the top one.
        if self.gaps[0] != STRIP_BITS {
            // One charge per row. The first covered gap takes precedence.
            // Spread each winning bit back across its row to count empty cells.
            let empty = |flag: u64| ((flag * FULL as u64) & !bits).count_ones() as i32;
            let [first, second, third, fourth, fifth] = self.gaps.map(|gap| (bits >> gap) & LEFT);
            let later = fourth | fifth;
            f.cover = first.count_ones() as i32;
            let [a, b, c, d] = repair.gaps();
            f.digging += a * empty(first)
                + b * empty(second & !first)
                + c * empty(third & !(first | second))
                + d * empty(later & !(first | second | third));
        }
        f
    }
}

#[test]
fn packed_survival_matches_the_row_scan() {
    let features = |s: Surface| {
        [
            s.holes,
            s.buried,
            s.depth,
            s.roughness(None, 1, 0),
            s.sum,
            s.cover,
            s.digging,
        ]
    };
    let mut seed = 839701u32;
    let mut next = || {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        seed
    };
    for turn in 0..8192 {
        let gray = turn % 21;
        let height = (turn / 21 % (STRIP_HEIGHT + 1)).min(BOARD_HEIGHT - SKY - gray);
        let floor = BOARD_HEIGHT - gray;
        let mut b = Board::new();
        for row in &mut b.rows[floor - height..floor] {
            *row = next() % FULL;
        }
        for row in &mut b.rows[floor..] {
            *row = FULL ^ (1 << (next() % 10));
        }
        let rows = stack(&b.rows[SKY..]);
        let strip = Strip::new(&b, gray);
        for access in [Repair::Standard, Repair::Access, Repair::Fitted] {
            let packed = strip.surface(strip.bits, rows.len() as i32, access);
            assert_eq!(
                features(packed),
                features(Surface::read(rows, gray, true, access)),
                "{turn} tuck pricing {access:?}"
            );
        }
    }
    let empty = Strip::new(&Board::new(), 0);
    for lane in 0..STRIP_HEIGHT {
        for row in 0..=FULL {
            let bits = u64::from(row) << (BOARD_WIDTH * lane);
            let received = empty.price(bits, 0, 0, Repair::Standard);
            let mut rows = [0; STRIP_HEIGHT];
            if row != FULL {
                rows[lane] = row;
            }
            let expected = survival(stack(&rows), 0, 0, &SURVIVAL, Repair::Standard);
            assert_eq!(received, expected);
        }
    }
}

#[test]
fn packed_rows_clear_together_above_garbage() {
    for gray in [0, 1, 5, 14] {
        let mut board = Board::new();
        let floor = BOARD_HEIGHT - gray;
        for (i, row) in board.rows[floor..].iter_mut().enumerate() {
            *row = FULL ^ (1 << (i % 10));
        }
        for selection in 1..(1 << STRIP_HEIGHT) {
            let mut mask = 0u64;
            let mut rows = Vec::new();
            for i in 0..STRIP_HEIGHT {
                let clear = selection & (1 << i) != 0;
                let row = if clear { FULL ^ 1 } else { 7 << i };
                board.rows[floor - STRIP_HEIGHT + i] = row;
                if clear {
                    mask |= 1 << (BOARD_WIDTH * i);
                } else {
                    rows.push(row);
                }
            }
            rows.extend_from_slice(&board.rows[floor..]);
            let strip = Strip::new(&board, gray);
            for repair in [Repair::Standard, Repair::Access, Repair::Fitted] {
                let expected = survival(&rows, gray, 0, repair.weights(), repair);
                assert_eq!(strip.price(mask, gray, 0, repair), expected);
            }
        }
    }
}

fn aligned(board: &Board, bottom: usize, x: usize) -> i32 {
    board.rows[SKY..bottom]
        .iter()
        .rev()
        .take(4)
        .take_while(|&&r| r == FULL ^ (1 << x))
        .count() as i32
}

pub(super) fn combo(board: &Board, gray: usize, c: Chain, setup: bool, weights: &[i32; 10]) -> i32 {
    let rows = stack(&board.rows[SKY..]);
    if !setup {
        // Keep a route down to the next gap while valuing each extra clear.
        return survival(rows, gray, c.risen, weights, Repair::Standard) / 4;
    }
    // A single in a four-wide channel adds four cells and removes four.
    // Aim to leave three. Summing heights also charges for covered gaps.
    let f = Surface::read(rows, gray, false, Repair::Standard);
    let side = |start, edge| {
        let channel = (start..start + 4).map(|x| f.height(x)).sum::<i32>();
        f.roughness(Some(edge), 4, 2) + 40 * (channel - 3).abs()
    };
    95 * f.holes
        + 9 * f.depth
        + side(0, 3).min(side(6, 6))
        + 25 * (f.peak + c.risen - 16).max(0).pow(2)
}

pub(super) fn tempo(
    board: &Board,
    gray: usize,
    c: Chain,
    t_near: bool,
    i_near: bool,
    t: &[i32; 14],
) -> i32 {
    let f = Surface::read(stack(&board.rows[SKY..]), gray, false, Repair::Standard);
    let peak = f.peak + c.risen;
    let low = f.lowest.trailing_zeros() as usize;
    let well = aligned(board, 40 - gray - f.height(low) as usize, low);
    let setup = if t_near && peak < 15 {
        f.setup(board, gray, true)
    } else {
        0
    };
    // When the top gap is clear, the lowest columns are precisely the
    // open ones. Favor room beside the gap and a clear path to the next.
    let access = if gray == 0 {
        0
    } else {
        let top = BOARD_HEIGHT - gray;
        let gap = FULL ^ board.rows[top];
        let sides = (gap << 1) | (gap >> 1);
        let next = board.rows.get(top + 1).copied().unwrap_or(FULL);
        i32::from(f.cover == 0)
            * (18 * i32::from(f.lowest & sides != 0) + 24 * i32::from(f.lowest & !next != 0))
    };
    // Low stacks can build material for a combo. Above eight rows
    // the height penalty takes over. Price the next rise in danger.
    let risk = peak + c.waiting.min(6);
    t[3] * f.holes + 7 * f.buried + 5 * f.depth + f.roughness(i_near.then_some(low), t[4], 1)
        - 5 * peak
        + t[5] * (peak - 8).max(0)
        + t[6] * (risk - 13).max(0).pow(2)
        + t[7] * gray as i32
        + t[8] * f.cover
        - access
        - (if i_near { t[9] } else { 7 }) * well
        - setup * t[10] / 144
        - t[11] * i32::from(c.b2b)
        - t[12] * c.streak.min(6)
}

#[test]
fn discount_only_holes_with_an_open_side_in_the_same_row() {
    // A one-cell mouth, a wider entrance, a two-cell notch and a deeper cave.
    // Mirroring also checks that a wall never counts as open space.
    for (roof, base, expected) in [
        (1, 2, 0),
        (1, 4, 330),
        (1, 8, 400),
        (3, 16, 400),
        (7, 32, 180),
        (1, FULL ^ 1, 0),
        (1 | (1 << 8), 4 | (1 << 7) | (1 << 9), 110),
        (2, 2, 0),
    ] {
        for rows in [
            [roof, base],
            [roof, base].map(|r: u32| r.reverse_bits() >> (32 - BOARD_WIDTH)),
        ] {
            let score = |tuck| survival(&rows, 0, 0, &SURVIVAL, tuck);
            assert_eq!(
                score(Repair::Standard) - score(Repair::Access),
                expected,
                "rows: {rows:?}"
            );
        }
    }
}
