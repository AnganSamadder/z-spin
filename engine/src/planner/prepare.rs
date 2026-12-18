//! Score how many possible public-bag continuations could tile a strip.
//! Geometric fits ignore reachability. An exhausted search can disprove a fit.
//! The perfect-clear solver and host are still responsible for every proof.
use super::*;
use crate::pieces::SHAPES;
use std::sync::LazyLock;

pub(super) mod endgame;
#[cfg(test)]
mod tests;

// A one marks a gap. Pack the top row into the low ten bits and the
// remaining rows below it. Repeated column zero lets us broadcast a mask.
const HEIGHT: usize = 6;
const LIMIT: usize = 4096;
const ROW: u64 = FULL as u64;
const COLUMN_ZERO: u64 = ((1 << (10 * HEIGHT)) - 1) / ROW;

fn columns(mut gaps: u64) -> u64 {
    gaps |= gaps >> 10;
    gaps |= gaps >> 20;
    (gaps | gaps >> 40) & ROW
}

// A filled column across the whole strip survives every line clear.
// No piece can cross it, so the gaps on each side must come in fours.
fn divided(gaps: u64) -> bool {
    // Adjacent walls have the same number of gaps on their left.
    let occupied = columns(gaps);
    let mut walls = (ROW ^ occupied) & (occupied << 1);
    while walls != 0 {
        let left = (1 << walls.trailing_zeros()) - 1;
        if !(gaps & (left * COLUMN_ZERO)).count_ones().is_multiple_of(4) {
            return true;
        }
        walls &= walls - 1;
    }
    false
}

// Prefer one compact stack. After an unsuccessful visible search, aim
// for the first compatible area beyond it. Each lock adds four cells.
// For even occupancy, cells + 4*locks is divisible by ten exactly when both
// counts agree modulo five. Penalize a poor fit without pruning it.
pub(super) fn value(b: &Board, min: usize) -> i32 {
    let mut rows = &b.rows[SKY..];
    while let Some(rest) = rows.strip_prefix(&[0; 4]) {
        rows = rest;
    }
    while let Some(rest) = rows.strip_prefix(&[0]) {
        rows = rest;
    }
    let mut seen = 0;
    let mut holes = 0;
    let mut edges = 0;
    let mut cells = 0;
    let mut gaps = 0;
    for &r in rows {
        gaps = (gaps << 10) | u64::from(FULL ^ r);
        seen |= r;
        holes += (seen & !r).count_ones();
        edges += ((r ^ (r >> 1)) & (FULL >> 1)).count_ones();
        cells += r.count_ones() as usize;
    }
    let left = min + (cells + 5 - min % 5) % 5;
    let target = (cells + 4 * left) / 10;
    let peak = rows.len();
    let cost = 8 * holes + 6 * (edges + seen.count_ones()) + peak as u32;
    let penalty = if peak > target || target > 4 * left {
        100 + 50 * peak.saturating_sub(target) as i32
    } else if peak == target && peak <= HEIGHT && divided(gaps) {
        120
    } else {
        0
    };
    cost as i32 + penalty
}

#[derive(Clone, Copy)]
struct Tile {
    cells: [u8; 4],
    bits: u64,
    starts: u64,
}

// Normalize at compile time so the two inner loops in endgame can
// use constant translations for every rotation. Valid starts
// exclude translations that would wrap a cell into the following row.
static TILES: [[Tile; 4]; 7] = {
    let empty = Tile {
        cells: [0; 4],
        bits: 0,
        starts: 0,
    };
    let mut tiles = [[empty; 4]; 7];
    let mut i = 0;
    while i < SHAPES.len() * 4 {
        let shape = SHAPES[i / 4][i % 4];
        let (mut left, mut top) = shape[0];
        let mut right = left;
        let mut j = 1;
        while j < 4 {
            let (x, y) = shape[j];
            if x < left {
                left = x;
            }
            if x > right {
                right = x;
            }
            if y < top {
                top = y;
            }
            j += 1;
        }
        let mut t = empty;
        t.starts = (ROW >> (right - left)) * COLUMN_ZERO;
        j = 0;
        while j < 4 {
            let (x, y) = shape[j];
            let bit = (x - left) as u8 + 10 * (y - top) as u8;
            t.cells[j] = bit;
            t.bits |= 1 << bit;
            j += 1;
        }
        tiles[i / 4][i % 4] = t;
        i += 1;
    }
    tiles
};

// Retain an overhang in the beam if a public piece could twist into it.
// This is a geometric estimate. Only the movement graph can earn a reward.
// Never price an untested pocket at the end of the visible queue.
pub(super) fn twist(b: &Board, held: Option<Kind>, next: &[Kind]) -> i32 {
    if next.is_empty() {
        return 0;
    }
    let gaps = b.rows[BOARD_HEIGHT - HEIGHT..]
        .iter()
        .rev()
        .fold(0, |g, &row| (g << 10) | (ROW ^ u64::from(row)));
    let mut best = 0;
    for &kind in held.iter().chain(next.iter().take(2)) {
        let rotations = match kind {
            Kind::T | Kind::O => continue,
            Kind::L | Kind::J => 4,
            _ => 2,
        };
        for (r, t) in TILES[kind as usize][..rotations].iter().enumerate() {
            let fits = t.cells.iter().fold(t.starts, |m, &d| m & (gaps >> d));
            // Rule out translations, stopping at the walls. A fit touching
            // the top of the strip has an unknown roof, so skip it.
            let left = (fits & !COLUMN_ZERO) >> 1;
            let right = (fits & !(COLUMN_ZERO << 9)) << 1;
            let mut stuck = fits & !(left | right | (fits << 10) | (fits >> 10) | ROW);
            while stuck != 0 {
                let rest = gaps ^ (t.bits << stuck.trailing_zeros());
                stuck &= stuck - 1;
                let lines = (0..HEIGHT)
                    .filter(|row| (rest >> (row * 10)) & ROW == 0)
                    .count();
                if lines > 0 {
                    // Vertical Z slots can reach a third row.
                    let bonus = if kind == Kind::Z {
                        75 * (1 + r as i32)
                    } else {
                        0
                    };
                    best = best.max(150 * lines as i32 + bonus);
                }
            }
        }
    }
    best
}

// Flag non-empty rows with bit nine of each ten-bit lane. Adding 511
// to the low nine bits cannot carry into a neighbouring lane. Most
// placements leave no internal blank row and require no shift.
#[inline(always)]
fn pack_rows(mut bits: u64) -> u64 {
    const NINE: u64 = COLUMN_ZERO * 511;
    let mut empty = !(((bits & NINE) + NINE) | bits) & (COLUMN_ZERO << 9);
    while empty != 0 {
        let cut = empty.trailing_zeros() - 9;
        if bits >> cut == 0 {
            break;
        }
        let above = (1 << cut) - 1;
        bits = (bits & above) | ((bits >> 10) & !above);
        empty = (empty & (empty - 1)) >> 10;
    }
    bits
}

// Check every translation in parallel. Keep only those with support,
// then remove any completed rows before trying the next piece.
#[inline(always)]
fn tiles(gaps: u64, kind: Kind, visit: impl FnMut(u64)) {
    fits_in(gaps, gaps, kind, visit);
}

#[inline(always)]
fn fits_in(gaps: u64, open: u64, kind: Kind, mut visit: impl FnMut(u64)) {
    placements(gaps, open, kind, |_, rest| visit(rest));
}
#[inline(always)]
fn placements(gaps: u64, open: u64, kind: Kind, mut visit: impl FnMut(u64, u64)) {
    let rotations = match kind {
        Kind::O => 1,
        Kind::S | Kind::Z | Kind::I => 2,
        _ => 4,
    };
    for t in &TILES[kind as usize][..rotations] {
        let fits = t.cells.iter().fold(t.starts, |m, &d| m & (open >> d));
        let mut supported = fits & !(fits >> 10);
        while supported != 0 {
            let cells = t.bits << supported.trailing_zeros();
            supported &= supported - 1;
            visit(cells, pack_rows(gaps ^ cells));
        }
    }
}

// A four-cell remainder can match at most one kind.
fn last(gaps: u64) -> u8 {
    debug_assert_eq!(gaps.count_ones(), 4);
    let bits = gaps >> columns(gaps).trailing_zeros();
    TILES
        .iter()
        .position(|shapes| shapes.iter().any(|t| t.bits == bits))
        .map_or(0, |k| 1 << k)
}

fn after(bag: u8, draw: Kind) -> u8 {
    match bag ^ (1 << draw as u8) {
        0 => ALL,
        mask => mask,
    }
}

// Each byte is a possible first draw. Its bits are the second draws that
// could complete the strip, allowing the reserved piece in either slot.
fn pairs(gaps: u64, held: Kind, bag: u8) -> u64 {
    let mut ends = [0u8; 8];
    for first in draws(bag | 1 << held as u8) {
        tiles(gaps, first, |rest| ends[first as usize] |= last(rest));
    }
    with_hold(u64::from_le_bytes(ends), held, bag)
}

// Each byte is a possible first draw. Its low seven bits are the
// possible second draws, unless it ends the bag and all seven return.
const LEGAL: [u64; 128] = {
    let mut table = [0; 128];
    let mut bag = 1;
    while bag < table.len() {
        let mut first = 0;
        while first < 7 {
            let bit = 1 << first;
            if bag & bit != 0 {
                let next = if bag == bit { ALL as usize } else { bag ^ bit };
                table[bag] |= (next as u64) << (8 * first);
            }
            first += 1;
        }
        bag += 1;
    }
    table
};

fn with_hold(ends: u64, held: Kind, bag: u8) -> u64 {
    // A legal ordered pair can finish directly or by using hold for
    // either piece. If the first draw and hold can finish in either
    // order, any second draw works. Check all seven rows at once.
    const LANES: u64 = 0x0001_0101_0101_0101;
    const SPREAD: u64 = ((1_u64 << 49) - 1) / 127; // copies every seven bits
    let shift = held as u8;
    let swap = (ends >> (8 * shift)) & u64::from(ALL);
    let either = ((ends >> shift) | (swap * SPREAD)) & LANES;
    (ends | (swap * LANES) | (either * 127)) & LEGAL[bag as usize]
}

// Union the possible final draws across different placements. Cap the
// geometric search independently for each hypothetical prefix so that
// one expensive setup cannot spend the budget for the entire frontier.
struct Estimate {
    limit: usize,
    bag: u8,
    pair: bool,
    full: u64,
    work: usize,
}

impl Estimate {
    fn cover(&mut self, gaps: u64, queue: &[Kind], held: Kind) -> u64 {
        if self.work >= self.limit {
            return 0;
        }
        self.work += 1;
        if queue.is_empty() && !self.pair {
            let win = last(gaps);
            return if win & (1 << held as u8) != 0 {
                self.full
            } else {
                u64::from(win & self.bag)
            };
        }
        if divided(gaps) {
            return 0;
        }
        let Some((&current, rest)) = queue.split_first() else {
            return pairs(gaps, held, self.bag);
        };
        let mut mask = 0;
        for (kind, next) in [(current, held), (held, current)] {
            tiles(gaps, kind, |field| {
                if mask != self.full {
                    mask |= self.cover(field, rest, next);
                }
            });
            if mask == self.full || held == current {
                break;
            }
        }
        mask
    }
}

// Which final draws fit this strip? A capped estimate can guide a
// forecast but cannot rule out a physical solution in the exact search.
fn suffix(gaps: u64, queue: &[Kind], held: Kind, bag: u8) -> (u8, usize) {
    let mut estimate = Estimate {
        bag,
        pair: false,
        full: u64::from(bag),
        work: 0,
        limit: LIMIT,
    };
    let hits = estimate.cover(gaps, queue, held);
    (hits as u8, estimate.work)
}

pub(super) fn impossible(rows: &[u32], queue: &[Kind], held: Kind) -> bool {
    if rows.len() > HEIGHT {
        return false;
    }
    let gaps = rows
        .iter()
        .rev()
        .fold(0, |g, &r| g << 10 | (ROW ^ u64::from(r)));
    let (&last, rest) = queue.split_last().unwrap();
    let (hits, work) = suffix(gaps, rest, held, 1 << last as u8);
    hits == 0 && work < LIMIT
}

// Enumerate zero to two hypothetical draws before the last one or two.
// Count each possible suffix once even if several placements would work.
fn chances(
    gaps: u64,
    queue: &[Kind],
    held: Kind,
    bag: u8,
    missing: usize,
    work: &mut usize,
) -> i32 {
    if missing <= 2 {
        let pair = missing == 2;
        let full = if pair {
            draws(bag).fold(0, |mask, k| {
                mask | u64::from(after(bag, k)) << (8 * k as u8)
            })
        } else {
            u64::from(bag)
        };
        let mut estimate = Estimate {
            limit: if queue.len() + missing > 5 {
                LIMIT
            } else {
                512
            },
            bag,
            pair,
            full,
            work: 0,
        };
        let mask = estimate.cover(gaps, queue, held);
        *work += estimate.work;
        return mask.count_ones() as i32;
    }
    // Only projected draws go in this scratch prefix. No hypothetical
    // draw is added to the observation.
    let mut future = [held; 4];
    future[..queue.len()].copy_from_slice(queue);
    let mut count = 0;
    for k in draws(bag) {
        future[queue.len()] = k;
        count += chances(
            gaps,
            &future[..queue.len() + 1],
            held,
            after(bag, k),
            missing - 1,
            work,
        );
    }
    count
}

fn strip(n: &Node, left: usize) -> Option<u64> {
    let cells = n
        .rows
        .iter()
        .map(|r| r.count_ones() as usize)
        .sum::<usize>();
    let height = (cells + 4 * left) / 10;
    if height > HEIGHT || n.rows[..VISIBLE_HEIGHT - height].iter().any(|&r| r != 0) {
        return None;
    }
    Some(
        n.rows[VISIBLE_HEIGHT - height..]
            .iter()
            .rev()
            .fold(0, |bits, &row| bits << 10 | (ROW ^ u64::from(row))),
    )
}

// Score only a completed frontier. Once a forecast is complete its
// bonus follows that branch.
pub(super) fn rank(
    p: &Position,
    beam: &mut [Node],
    depth: usize,
    strong: bool,
    stats: &mut Stats,
    mut expired: impl FnMut() -> bool,
) {
    // The finishing draw orders become tractable after lock 87.
    // Earlier turns only shape the stack for those later decisions.
    if p.sprint_turn.is_some_and(|t| t < 87) {
        return;
    }
    if let Some(layer) = endgame::layer(p) {
        if depth == layer {
            endgame::rank(p, beam, depth, strong, stats, expired);
        }
        return;
    }
    let sprint = p.sprint_turn.is_some();
    let known = p.queue.len() - usize::from(p.hold.is_none());
    let cells = p
        .field
        .rows
        .iter()
        .map(|r| r.count_ones() as usize)
        .sum::<usize>();
    // Map the area remainder to (extra draws, layer to compare). Sprint
    // leaves one more choice open to respond to the next reveal.
    let (missing, at) = match (cells + 4 * known) % 10 {
        6 => (1, 2),
        2 => (2, 3),
        8 => (3, 5),
        4 => (4, 6),
        _ => return,
    };
    if depth != (at - usize::from(sprint)).min(known) {
        return;
    }
    let left = known - depth + missing;
    let final_draw = sprint && missing == 1 && p.hold.is_some();
    let mut best = 0;
    let mut bonuses = Vec::with_capacity(beam.len());
    for n in beam.iter() {
        if expired() {
            stats.interrupted = true;
            return;
        }
        let mut bonus = 0;
        if let Some(gaps) = strip(n, left) {
            // Before first hold the unspent active and a filled reserve
            // offer the same two choices for the next hypothetical lock.
            let rest = &p.queue[n.index..];
            let (held, queue) = match n.hold {
                Some(k) => (k, rest),
                None => (rest[0], &rest[1..]),
            };
            if final_draw {
                let (mask, work) = suffix(gaps, queue, held, p.bag);
                stats.expanded += work;
                if mask.count_ones() > best {
                    // Five possible last draws. Spend more only on a
                    // setup that can beat the current reachable count.
                    let limit = if strong && p.queue.len() == 6 { 96 } else { 24 };
                    let hits = n.wins(p, mask, limit, stats, &mut expired);
                    if hits > best {
                        best = hits;
                        bonus = 300 + 150 * hits as i32;
                    }
                }
            } else {
                let hits = chances(gaps, queue, held, p.bag, missing, &mut stats.expanded);
                if hits > 0 {
                    // Prefer any plausible setup. Count distinct suffixes
                    // on a smaller scale when more draws are unknown.
                    bonus = 300 + hits * if missing > 2 { 3 } else { 30 };
                }
            }
        }
        bonuses.push(bonus);
        if final_draw && best == p.bag.count_ones() {
            break;
        }
    }
    if expired() {
        stats.interrupted = true;
        return;
    }
    for (n, bonus) in beam.iter_mut().zip(bonuses) {
        n.cost -= bonus;
        n.reward += bonus;
    }
    beam.sort_by_key(|n| n.cost);
    stats.forecast = true;
}
