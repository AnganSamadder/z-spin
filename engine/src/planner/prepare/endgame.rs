//! Rank prospective Sprint positions near lock 94, where a full
//! public queue will cover the six placements left to finish on 100.
use super::*;

#[cfg(test)]
mod tests;

// With five previews and a full hold, each lock reveals one piece.
// Leave shorter queues and nonstandard bags on the existing forecast.
pub(in crate::planner) fn layer(p: &Position) -> Option<usize> {
    let depth = sprint::LAST_SETUP.checked_sub(p.sprint_turn?)?;
    if p.queue.len() != 6 || p.hold.is_none() {
        return None;
    }
    match (depth, p.bag.count_ones()) {
        (7, 4) | (6, 3) => Some(6),
        (5, 2) | (4, 1) | (3, 7) | (2, 6) => Some(depth),
        _ => None,
    }
}

// Pack the possible second kinds into a byte for each first kind.
// For a triple, keep one such word for each leading kind. Until we
// apply hold and bag restrictions these fits depend only on the gaps.
type Triples = [u64; 7];

const PAIR_BITS: u32 = 13;
const TRIPLE_BITS: u32 = 11;

fn bucket(gaps: u64, bits: u32) -> usize {
    (gaps.wrapping_mul(0x9e37_79b9_7f4a_7c15) >> (64 - bits)) as usize
}

// Make all rotations constant in the two hot inner loops.
fn all_tiles(gaps: u64, mut visit: impl FnMut(Kind, u64, u64)) {
    #[inline(always)]
    fn each(gaps: u64, kind: Kind, visit: &mut impl FnMut(Kind, u64, u64)) {
        placements(gaps, gaps, kind, |cells, rest| visit(kind, cells, rest));
    }
    each(gaps, Kind::I, &mut visit);
    each(gaps, Kind::O, &mut visit);
    each(gaps, Kind::T, &mut visit);
    each(gaps, Kind::S, &mut visit);
    each(gaps, Kind::Z, &mut visit);
    each(gaps, Kind::J, &mut visit);
    each(gaps, Kind::L, &mut visit);
}

// A simple approach works for most placements. Only ask the movement
// graph when a useful continuation needs a covered square. A field in
// this search always has at least fourteen empty rows above it.
fn enters(gaps: u64, kind: Kind, cells: u64) -> bool {
    let mut shadow = !gaps << 10;
    shadow |= shadow << 10;
    shadow |= shadow << 20;
    if cells & (shadow | shadow << 40) == 0 {
        return true;
    }
    let height = (64 - gaps.leading_zeros() as usize).div_ceil(10);
    let mut field = Board::new();
    for (i, row) in field.rows[BOARD_HEIGHT - height..].iter_mut().enumerate() {
        *row = FULL ^ ((gaps >> (10 * i)) & ROW) as u32;
    }
    let mut reached = false;
    landings::visit(
        &field,
        Piece::spawn(kind),
        0,
        landings::Mode::Footprints,
        false,
        |pose, _| {
            if reached {
                return;
            }
            let mut shape = 0;
            for (x, y) in SHAPES[kind as usize][pose.rotation] {
                let py = (pose.y as usize + y - 1).wrapping_sub(BOARD_HEIGHT - height);
                if py >= height {
                    return;
                }
                shape |= 1 << (10 * py + (pose.x + x - 1) as usize);
            }
            reached = shape == cells;
        },
    );
    reached
}

struct Fits<'a> {
    expired: &'a mut dyn FnMut() -> bool,
    interrupted: bool,
    pairs: Vec<(u64, u64)>,
    // Allocated only for Strong on 93. Its queue and bag are fixed.
    prefix: Vec<(u64, u64)>,
    triples: Vec<(u64, Triples)>,
    work: usize,
    cap: usize,
    ordered: bool,
}

impl<'a> Fits<'a> {
    fn new(three: bool, expired: &'a mut dyn FnMut() -> bool) -> Self {
        Self {
            expired,
            interrupted: false,
            prefix: Vec::new(),
            pairs: vec![(0, 0); 1 << PAIR_BITS],
            triples: if three {
                vec![(0, [0; 7]); 1 << TRIPLE_BITS]
            } else {
                vec![]
            },
            work: 0,
            cap: 512,
            ordered: false,
        }
    }

    fn stopped(&mut self) -> bool {
        self.interrupted = self.interrupted || (self.expired)();
        self.interrupted
    }

    // Direct-mapped scratch tables, local to this decision.
    // Check the full gap mask on every hit. A collision only costs work.
    fn pair(&mut self, gaps: u64) -> u64 {
        let index = bucket(gaps, PAIR_BITS);
        let slot = &mut self.pairs[index];
        if slot.0 != gaps {
            let mut ends = 0;
            if !divided(gaps) {
                all_tiles(gaps, |kind, cells, rest| {
                    let added = u64::from(final_kind(rest)) << (8 * kind as u8);
                    if added & !ends != 0 && (self.prefix.is_empty() || enters(gaps, kind, cells)) {
                        ends |= added;
                    }
                });
            }
            *slot = (gaps, ends);
        }
        slot.1
    }

    fn triple(&mut self, gaps: u64) -> Triples {
        let index = bucket(gaps, TRIPLE_BITS);
        if self.triples[index].0 != gaps {
            let mut ends = [0; 7];
            if !divided(gaps) {
                all_tiles(gaps, |k, _, rest| ends[k as usize] |= self.pair(rest));
            }
            self.triples[index] = (gaps, ends);
        }
        self.triples[index].1
    }

    // Group endings by the piece still held. Union each set before
    // counting, even when many placements would complete the strip.
    fn visit(
        &mut self,
        gaps: u64,
        queue: &[Kind],
        held: Kind,
        ends: &mut [Triples; 7],
        limit: usize,
    ) {
        let pair = self.triples.is_empty();
        if self.interrupted || self.work >= limit {
            return;
        }
        if self.work > 0 && self.work.is_multiple_of(128) && self.stopped() {
            return;
        }
        self.work += 1;
        if pair && queue.is_empty() {
            ends[held as usize][0] |= self.pair(gaps);
            return;
        }
        let Some((&active, rest)) = queue.split_first() else {
            for (slot, mask) in ends[held as usize].iter_mut().zip(self.triple(gaps)) {
                *slot |= mask;
            }
            return;
        };
        if divided(gaps) {
            return;
        }
        // Buried fits can require impossible kicks. For the last two
        // known pieces on turn 93, score only straight approaches. This
        // restriction never prunes a branch of the exact solver.
        let open = if pair && queue.len() <= 2 {
            let mut shadow = !gaps << 10;
            shadow |= shadow << 10;
            shadow |= shadow << 20;
            gaps & !(shadow | shadow << 40)
        } else {
            gaps
        };
        // A wide first draw can consume the entire triple budget.
        // Reserve half for hold, plus anything the first choice leaves.
        let split = !pair && self.work == 1 && active != held;
        for (kind, next) in [(active, held), (held, active)] {
            let cap = if split && kind == active {
                limit / 2
            } else {
                limit
            };
            if self.ordered && queue.len() >= 3 {
                // Use the first part of a tight budget on contiguous gaps.
                // Count vertical runs, then transitions in the packed strip.
                let mut boards = Vec::with_capacity(16);
                fits_in(gaps, open, kind, |field| {
                    if !divided(field) && !boards.contains(&field) {
                        boards.push(field);
                    }
                });
                boards.sort_unstable_by_key(|&b| {
                    ((b & (!b << 10)).count_ones(), (b ^ (b >> 1)).count_ones())
                });
                for field in boards {
                    if self.work >= cap || self.interrupted {
                        break;
                    }
                    self.visit(field, rest, next, ends, cap);
                }
            } else {
                fits_in(gaps, open, kind, |field| {
                    self.visit(field, rest, next, ends, cap)
                });
            }
            if active == held {
                break;
            }
        }
    }

    fn outcomes(&mut self, gaps: u64, queue: &[Kind], held: Kind, bag: u8) -> Triples {
        let mut ends = [[0; 7]; 7];
        self.work = 0;
        // A triple leaf can visit a pair set for each leading kind.
        let limit = if self.triples.is_empty() {
            LIMIT
        } else {
            self.cap
        };
        self.visit(gaps, queue, held, &mut ends, limit);
        let mut masks = [0u64; 7];
        for reserve in draws(ALL) {
            let row = &ends[reserve as usize];
            if *row == [0; 7] {
                continue;
            }
            if self.triples.is_empty() {
                masks[0] |= with_hold(row[0], reserve, bag);
            } else {
                for first in draws(bag) {
                    let next = after(bag, first);
                    masks[first as usize] |= with_hold(row[first as usize], reserve, next)
                        | with_hold(row[reserve as usize], first, next);
                }
            }
        }
        masks
    }

    // A byte holds the possible final draws for one ordered pair.
    // Keep the two reveals separate until we have compared the replies
    // available after each of them.
    fn cover(
        &mut self,
        gaps: u64,
        held: Kind,
        bag: u8,
        queue: &mut [Kind],
        known: usize,
        scores: &mut [u16],
    ) -> usize {
        // Complete only the old bag, without replacement. The scratch
        // queue and these hypothetical draws never enter the public line.
        if known < queue.len() {
            let mut work = 0;
            let width = scores.len() / bag.count_ones() as usize;
            for (k, row) in draws(bag).zip(scores.chunks_exact_mut(width)) {
                if self.stopped() {
                    break;
                }
                queue[known] = k;
                work += self.cover(gaps, held, after(bag, k), queue, known + 1, row);
            }
            return work;
        }
        let masks = self.outcomes(gaps, queue, held, bag);
        if self.triples.is_empty() {
            counts(masks[0], bag, scores);
        } else if scores.len() == 7 {
            // At 88 the sixth public placement ends on 93. Two future
            // reveals are still unknown when that placement is chosen.
            for (score, mask) in scores.iter_mut().zip(masks) {
                *score = mask.count_ones() as u16;
            }
        } else {
            for (row, first) in scores.as_chunks_mut::<6>().0.iter_mut().zip(draws(bag)) {
                counts(masks[first as usize], after(bag, first), row);
            }
        }
        self.work
    }

    // Four known pieces lead to two draws. Only check a covered entry
    // if the remaining placements can finish on a new draw pair. A turn
    // or a slide may reach cells that a vertical drop would miss.
    //
    // Every lock removes four empty cells, even across line clears.
    // Thus the same gaps and reserve imply the same queue suffix.
    fn reachable(&mut self, gaps: u64, queue: &[Kind], held: Kind, bag: u8) -> u64 {
        if self.work >= self.cap || self.interrupted {
            return 0;
        }
        self.work += 1;
        if self.work.is_multiple_of(128) && self.stopped() {
            return 0;
        }
        let Some((&active, rest)) = queue.split_first() else {
            return with_hold(self.pair(gaps), held, bag);
        };
        let key = gaps | ((held as u64) << 60);
        let i = bucket(key, PAIR_BITS);
        if self.prefix[i].0 == key {
            return self.prefix[i].1;
        }
        let mut mask = 0;
        if !divided(gaps) {
            for (kind, next) in [(active, held), (held, active)] {
                placements(gaps, gaps, kind, |cells, after| {
                    if mask != LEGAL[bag as usize] {
                        let added = self.reachable(after, rest, next, bag) & !mask;
                        if added != 0 && enters(gaps, kind, cells) {
                            mask |= added;
                        }
                    }
                });
                if mask == LEGAL[bag as usize] || active == held {
                    break;
                }
            }
        }
        if self.work < self.cap && !self.interrupted {
            self.prefix[i] = (key, mask);
        }
        mask
    }

    fn score(&mut self, p: &Position, n: &Node, scores: &mut [u16]) -> usize {
        // Hold was already full, so each placement used one public draw.
        let left = sprint::MINIMUM - p.sprint_turn.unwrap() - n.index;
        let Some(gaps) = strip(n, left) else {
            return 0;
        };
        let held = n.hold.unwrap();
        let known = &p.queue[n.index..];
        if !self.prefix.is_empty() {
            debug_assert_eq!(known.len(), 4);
            self.work = 0;
            let mask = self.reachable(gaps, known, held, p.bag);
            counts(mask, p.bag, scores);
            return self.work;
        }
        let len = left - if self.triples.is_empty() { 2 } else { 3 };
        let mut queue = [held; 4];
        queue[..known.len()].copy_from_slice(known);
        self.cover(gaps, held, p.bag, &mut queue[..len], known.len(), scores)
    }
}

fn counts(mask: u64, bag: u8, scores: &mut [u16]) {
    for (score, k) in scores.iter_mut().zip(draws(bag)) {
        *score = ((mask >> (8 * k as u8)) as u8).count_ones() as u16;
    }
}

// Sum equally likely branches before comparing moves made without
// that reveal. Write each shorter row over the input, from the left.
fn sum_draws(row: &mut Vec<u16>, choices: usize) {
    let n = row.len() / choices;
    for i in 0..n {
        row[i] = row[i * choices..(i + 1) * choices].iter().sum();
    }
    row.truncate(n);
}

// Fold the tree from the last public placement back to the first.
// Only lines that made the same earlier moves may share a score.
// The first such line represents the group in the preceding layer.
fn replies(beam: &[Node], scores: &mut [Vec<u16>], draws: &[usize]) {
    for (d, &choices) in draws.iter().enumerate().rev() {
        for i in 0..scores.len() {
            if scores[i].is_empty() {
                continue;
            }
            if let Some(j) = (0..i).find(|&j| beam[j].line.same_through(&beam[i].line, d + 1)) {
                let (before, rest) = scores.split_at_mut(i);
                for (best, &hits) in before[j].iter_mut().zip(&rest[0]) {
                    *best = (*best).max(hits);
                }
                rest[0].clear();
            }
        }
        for row in scores.iter_mut() {
            sum_draws(row, choices);
        }
    }
}

pub(super) fn rank(
    p: &Position,
    beam: &mut [Node],
    depth: usize,
    strong: bool,
    stats: &mut Stats,
    mut expired: impl FnMut() -> bool,
) {
    let turn = p.sprint_turn.unwrap();
    let pair = depth == 2;
    let mut fits = Fits::new(!pair, &mut expired);
    // Each projected move after the root knows one additional draw.
    // A row has one entry per possible history of those draws, at
    // most 3 × 2 × 1 × 7 × 6 entries. Reset at the bag boundary.
    let mut branches = Vec::with_capacity(depth - 1);
    let mut next = p.bag.count_ones() as usize;
    for _ in 1..depth {
        branches.push(next);
        next = if next == 1 { 7 } else { next - 1 };
    }
    let cases = branches.iter().product::<usize>();
    // Decision 88 projects to lock 93, the others to lock 94.
    // The unplayed part has two draws (6 × 5) or one draw (5).
    let full = (cases * if turn == 87 { 30 } else { 5 }) as u16;

    // Four or three unknown pieces in the old bag give 24 or six
    // possible orders. Compare fewer boards there. On 90–92, screen
    // a broader set before spending the longer search on 24 setups.
    let refine = strong && (89..=91).contains(&turn);
    let (count, cap) = match turn {
        87 => (8, 256),
        88 => (16, 384),
        _ if refine => (beam.len(), 128),
        _ => (beam.len(), 512),
    };
    fits.cap = cap;
    fits.ordered = strong && !pair;
    let mut scores = Vec::with_capacity(beam.len().min(count));
    let mut totals = Vec::with_capacity(scores.capacity());
    if pair && strong {
        fits.cap = LIMIT;
        fits.prefix.resize(1 << PAIR_BITS, (0, 0));
    }
    for n in beam.iter().take(count) {
        if fits.stopped() {
            stats.interrupted = true;
            return;
        }
        let mut row = vec![0; cases];
        stats.expanded += fits.score(p, n, &mut row);
        let total = row.iter().sum::<u16>();
        scores.push(row);
        totals.push(total);
        if total == full || (pair && strong && all_replies(beam, &scores)) {
            break;
        }
    }
    if refine && totals.last() != Some(&full) {
        fits.cap = 1024;
        let mut order = (0..scores.len()).collect::<Vec<_>>();
        order.sort_by_key(|&i| beam[i].cost - 3 * i32::from(totals[i]));
        for i in order.into_iter().take(24) {
            if fits.stopped() {
                stats.interrupted = true;
                return;
            }
            stats.expanded += fits.score(p, &beam[i], &mut scores[i]);
            totals[i] = scores[i].iter().sum();
            if totals[i] == full {
                break;
            }
        }
    }
    if !strong {
        // Quick and Max keep the original single-reveal comparison.
        for row in &mut scores {
            sum_draws(row, cases / branches[0]);
        }
        branches.truncate(1);
    }
    replies(beam, &mut scores, &branches);
    if fits.stopped() {
        stats.interrupted = true;
        return;
    }
    for (i, total) in totals.into_iter().enumerate() {
        if total == 0 {
            continue;
        }
        let first = beam[..i]
            .iter()
            .position(|n| n.line.starts_like(&beam[i].line))
            .unwrap_or(i);
        let hits = i32::from(scores[first][0]);
        // Early turns compare up to 5,040 orders. Once fewer remain,
        // give coverage priority over small differences in board cost.
        let bonus = 300
            + match turn {
                87 => hits / 4,
                88 => hits,
                92 if strong => hits * 120,
                92 => hits * 30,
                _ if strong => hits * 12,
                _ => hits * 3,
            };
        beam[i].cost -= bonus;
        beam[i].reward += bonus;
    }
    beam.sort_by_key(|n| n.cost);
    stats.forecast = true;
}

// The last four gaps can match a shape yet be impossible to enter.
// These are the blocked poses under this engine's kicks, including
// two west-wall exceptions. Check every translation against the solver.
fn final_kind(gaps: u64) -> u8 {
    // The 19 distinct normalized shape masks have distinct remainders
    // modulo 72. Always compare the full mask, including for misses.
    static FINAL: LazyLock<[(u64, u8, u8); 72]> = LazyLock::new(|| {
        let mut masks = [(0, 0, 0); 72];
        for kind in draws(ALL) {
            for (rotation, t) in TILES[kind as usize].iter().enumerate() {
                let k = 1 << kind as u8;
                let (west, elsewhere) = match (kind, rotation) {
                    (Kind::T, 0 | 1 | 3) | (Kind::Z, 1 | 3) | (Kind::J, 3) => (0, 0),
                    (Kind::S, 1 | 3) | (Kind::L, 1) => (0, k),
                    _ => (k, k),
                };
                let entry = &mut masks[(t.bits % 72) as usize];
                assert!(entry.0 == 0 || entry.0 == t.bits);
                *entry = (t.bits, west, elsewhere);
            }
        }
        masks
    });
    let x = columns(gaps).trailing_zeros();
    let shape = gaps >> x;
    let (bits, west, elsewhere) = FINAL[(shape % 72) as usize];
    if bits != shape {
        0
    } else if x == 0 {
        west
    } else {
        elsewhere
    }
}

// After 92 placements and a full hold, one piece of the current bag
// is known. The last two draws can arrive in 6 × 5 orders. For each
// possible next reveal, mark replies covering all five final kinds.
const ALL_SIX: u8 = 0b11_1111;
fn complete_draws(hits: &[u16]) -> u8 {
    debug_assert_eq!(hits.len(), 6);
    hits.iter()
        .fold(0, |mask, &n| (mask << 1) | u8::from(n == 5))
}

fn all_replies(beam: &[Node], scores: &[Vec<u16>]) -> bool {
    let last = scores.len() - 1;
    let mut covered = complete_draws(&scores[last]);
    if covered == 0 {
        return false;
    }
    let current = &beam[last].line;
    for (node, row) in beam.iter().zip(&scores[..last]) {
        if current.starts_like(&node.line) {
            covered |= complete_draws(row);
            if covered == ALL_SIX {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod reveal_tests {
    use super::*;

    #[test]
    fn a_reply_is_chosen_after_one_reveal_only() {
        // Each row counts how many of five final draws can still win
        // after the first reveal. Two incomplete replies can cover it.
        let left = [5, 5, 4, 5, 3, 5];
        let right = [4, 2, 5, 5, 5, 5];
        assert_ne!(complete_draws(&left), ALL_SIX);
        assert_ne!(complete_draws(&right), ALL_SIX);
        assert_eq!(complete_draws(&left) | complete_draws(&right), ALL_SIX);
        // Even a different second reply can't be chosen after seeing
        // the final draw, so never add partial counts together.
        let broken = [5, 5, 3, 3, 5, 5];
        assert_ne!(complete_draws(&left) | complete_draws(&broken), ALL_SIX);
        assert_eq!(complete_draws(&[5; 6]), ALL_SIX);
        assert_eq!(complete_draws(&[4; 6]), 0);
    }
}
