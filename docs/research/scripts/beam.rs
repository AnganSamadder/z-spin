//! Offline research policy for the Z-Spin simulator. This module is only compiled
//! into a temporary copy of the game. It imports the project's masks, board,
//! kick-aware search and line clears. Lower costs win. No future RNG is passed.
use crate::board::Board;
use crate::pieces::{Piece, PieceType as Kind};
use crate::search::SearchEngine;
use once_cell::sync::Lazy;
use wasm_bindgen::prelude::*;

const FLOOR: usize = 39;
const SKY: usize = 20;
const FULL: u32 = 1023;

#[derive(Clone, Copy)]
struct Node {
    field: Board,
    hold: Option<Kind>,
    index: usize, // position of the next active piece in the PUBLIC queue
    gray: usize,  // contiguous garbage at the bottom, one vacancy per row
    reward: i32,
    cost: i32,
    first: Piece,
    swap: bool,
    spin: bool,
    chain: Chain,
}

// The TypeScript spawn differs from Piece::spawn for a queue draw and a swap.
fn spawn(kind: Kind, from_hold: bool) -> Piece {
    Piece::new(kind, 4, if from_hold || kind == Kind::O { 19 } else { 20 })
}

// The fast branch deliberately omits tucks. With the top three visible rows
// empty, all canonical spawn-height rotations followed by a shift are legal.
type Form = (Piece, [u16; 4]);
static FORMS: Lazy<[Vec<Form>; 7]> = Lazy::new(|| {
    std::array::from_fn(|i| {
        let kind = Kind::from_i32(i as i32).unwrap();
        let n = match kind {
            Kind::O => 1,
            Kind::I | Kind::Z | Kind::S => 2,
            _ => 4,
        };
        let mut forms = Vec::new();
        for rot in 0..n {
            for x in -1..10 {
                let p = Piece::new(kind, x, 0).with_rotation(rot);
                if let Some(m) = p.get_mask() {
                    forms.push((p, m));
                }
            }
        }
        forms
    })
});

fn landings(b: &Board, p: Piece, exhaustive: bool, mut visit: impl FnMut(Piece)) {
    if !b.can_place_piece(&p) {
        return;
    }
    if exhaustive
        || p.rotation != 0
        || p.x != 4
        || p.y > 20
        || b.rows[SKY..SKY + 3].iter().any(|&r| r != 0)
    {
        let list = SearchEngine::new().generate_all_placements(
            b,
            p.piece_type,
            p.x,
            p.y,
            p.rotation,
            false,
        );
        for a in list {
            visit(Piece::new(p.piece_type, a.x, a.y).with_rotation(a.rotation));
        }
        return;
    }
    for &(mut q, mask) in &FORMS[p.piece_type as usize] {
        let mut y = p.y as usize;
        // Mask row 0 at landing y+1 touches board[y].
        while y < 40 {
            if mask
                .iter()
                .enumerate()
                .any(|(i, &m)| m != 0 && (y + i >= 40 || b.rows[y + i] & u32::from(m) != 0))
            {
                break;
            }
            y += 1;
        }
        q.y = y as i32;
        visit(q);
    }
}

// Optional coefficients are used only for the survival tuning experiment.
// The default integer weights reproduce the original research policy.
const DEFAULTS: [i32; 10] = [68, 15, 4, 3, 1, 1, 4, 3, 24, 13];

// A narrow test of a spin-oriented policy. Down-facing T only. The two
// shoulders must be supported, and one side of the shaft must be clear for
// a vertical T to slide down. A roof on the other side supplies corner #3.
// The TypeScript route finder independently requires a final rotation.
fn slot(b: &Board, x: usize, height: i32) -> Option<(Piece, i32, bool)> {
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

fn value(b: &Board, g: usize, well: i32, w: &[i32; 10], t_near: bool) -> i32 {
    // Price *created* holes separately from the holes dealt by the scenario.
    // Pay for how much material must move before the next garbage hole opens.
    let mut h = [0i32; 10];
    let mut seen = 0;
    let mut holes = 0;
    let mut buried_rows = 0;
    let mut cover = 0;
    let mut cover_depth = 0;
    let gap = if g > 0 { FULL ^ b.rows[40 - g] } else { 0 };
    for y in SKY..40 - g {
        let row = b.rows[y];
        let mut new = row & !seen;
        while new != 0 {
            h[new.trailing_zeros() as usize] = (40 - y - g) as i32;
            new &= new - 1;
        }
        seen |= row;
        let mut air = seen & !row;
        if air != 0 {
            buried_rows += 1;
        }
        while air != 0 {
            holes += 1;
            let depth = h[air.trailing_zeros() as usize] - (40 - y - g) as i32;
            cover_depth += depth.min(6);
            air &= air - 1;
        }
        if row & gap != 0 {
            cover += 1;
        }
    }
    let peak = *h.iter().max().unwrap() + g as i32;
    let mut rough = 0;
    let mut sum = 0;
    for x in 0..10 {
        sum += h[x];
        if x != 0 && x as i32 != well && x as i32 != well + 1 {
            let d = (h[x] - h[x - 1]).abs();
            rough += w[3] * d + w[4] * d * d;
        }
    }
    let danger = (peak - 12).max(0);
    let mut cost = w[0] * holes
        + w[1] * buried_rows
        + w[2] * cover_depth
        + rough
        + w[5] * sum
        + w[6] * peak
        + w[7] * danger * danger
        + w[8] * g as i32
        + w[9] * cover;
    if well >= 0 {
        let bit = 1 << well;
        let aligned = b.rows[SKY..]
            .iter()
            .rev()
            .take_while(|&&row| row == FULL ^ bit)
            .count()
            .min(4) as i32;
        cost += 70 * h[well as usize] - 12 * aligned - sum - 3 * peak;
    }
    if well == -2 && g == 0 && t_near && peak < 15 {
        let mut option = 0;
        for x in 1..=8 {
            if let Some((_, lines, covered)) = slot(b, x, h[x]) {
                let credit = if covered {
                    [80, 132, 182][lines as usize]
                } else {
                    [4, 11, 25][lines as usize]
                };
                option = option.max(credit);
            }
        }
        cost -= option;
    }
    cost
}

// See tactics.py for the corresponding column names and fitting procedure.
// All default settings retain exactly the original Tempo arithmetic.
type Tactics = [i32; 14];
const TEMPO: Tactics = [28, 30, 38, 43, 3, 12, 9, 13, 7, 13, 144, 20, 5, 4];

// Extra state for the hypothetical spin-enabled referee. Tempo sees the same
// fields supplied to the reference engines. Shield also knows the number of
// pending rows, without knowing their gaps or the opponent's next decision.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Default)]
struct Chain {
    streak: i32,
    b2b: bool,
    waiting: i32,
    risen: i32,
}

impl Chain {
    fn apply(
        mut self,
        clear: usize,
        spin: bool,
        perfect: bool,
        used_t: bool,
        step: usize,
        t: &Tactics,
    ) -> (Self, i32) {
        self.streak = if clear == 0 { 0 } else { self.streak + 1 };
        let paid_spin = spin && !perfect;
        let difficult = paid_spin || clear == 4;
        let base = if paid_spin {
            [0, 2, 4, 6][clear]
        } else {
            [0, 0, 1, 2, 4][clear]
        };
        let attack = base
            + i32::from(self.b2b && difficult)
            + 6 * i32::from(perfect)
            + ((self.streak - 1) / 2).clamp(0, 4);
        if clear > 0 {
            self.b2b = difficult;
        }
        let canceled = self.waiting.min(attack);
        self.waiting -= canceled;
        let rise = if clear == 0 { self.waiting.min(6) } else { 0 };
        self.risen += rise;
        self.waiting -= rise;
        // Distinguish the event from the position. A plain double costs two
        // rows of material the player might have saved for a larger attack.
        let mut gain = 40 * attack - t[0] * clear as i32 - t[1] * i32::from(used_t && !spin);
        if clear == 4 {
            gain += t[2];
        }
        if spin {
            gain += 12;
        }
        gain += 6 * canceled;
        (self, gain * (100 - t[13] * step as i32) / 100)
    }
}

// A pressure forecast never invents the incoming holes. Charge the vertical
// headroom already spent on unknown garbage. This is exact on the first
// no-clear rise and conservative farther out, where garbage could be dug.
fn space_for_rise(b: &Board, next: Piece, n: i32) -> bool {
    if n == 0 {
        return true;
    }
    let n = n as usize;
    if n > 20 || b.rows[SKY..SKY + n].iter().any(|&r| r != 0) {
        return false;
    }
    let mut projected = Board::new();
    projected.rows[SKY..40 - n].copy_from_slice(&b.rows[SKY + n..]);
    projected.can_place_piece(&next)
}

fn pressure_value(b: &Board, g: usize, c: Chain, t_near: bool, i_near: bool, t: &Tactics) -> i32 {
    let mut h = [0i32; 10];
    let mut seen = 0;
    let mut holes = 0;
    let mut rows = 0;
    let mut cover = 0;
    let mut depth = 0;
    let gap = if g > 0 { FULL ^ b.rows[40 - g] } else { 0 };
    for y in SKY..40 - g {
        let row = b.rows[y];
        let mut new = row & !seen;
        while new != 0 {
            h[new.trailing_zeros() as usize] = (40 - y - g) as i32;
            new &= new - 1;
        }
        seen |= row;
        let mut air = seen & !row;
        if air != 0 {
            rows += 1;
        }
        while air != 0 {
            holes += 1;
            depth += (h[air.trailing_zeros() as usize] - (40 - y - g) as i32).min(6);
            air &= air - 1;
        }
        if row & gap != 0 {
            cover += 1;
        }
    }
    let peak = *h.iter().max().unwrap() + g as i32 + c.risen;
    let low = (0..10).min_by_key(|&x| h[x]).unwrap();
    let mut rough = 0;
    for x in 1..10 {
        if x != low && x - 1 != low {
            let d = (h[x] - h[x - 1]).abs();
            rough += t[4] * d + d * d;
        }
    }
    let base = 40 - g - h[low] as usize;
    let well = b.rows[SKY..base]
        .iter()
        .rev()
        .take_while(|&&m| m == FULL ^ (1 << low))
        .count()
        .min(4) as i32;
    let mut setup = 0;
    if t_near && peak < 15 {
        for x in 1..=8 {
            if let Some((_, lines, covered)) = slot(b, x, h[x] + g as i32) {
                let credit = if covered {
                    [46, 92, 144][lines as usize]
                } else {
                    [4, 12, 24][lines as usize]
                };
                setup = setup.max(credit);
            }
        }
    }
    let risk = peak + c.waiting.min(6);
    t[3] * holes
        + 7 * rows
        + 5 * depth
        + rough
        + 4 * peak
        + t[5] * (peak - 8).max(0)
        + t[6] * (risk - 13).max(0).pow(2)
        + t[7] * g as i32
        + t[8] * cover
        + 14 * c.risen
        + 7 * c.waiting
        - (if i_near { t[9] } else { 7 }) * well
        - setup * t[10] / 144
        - t[11] * i32::from(c.b2b)
        - t[12] * c.streak.min(6)
}

fn insert(beam: &mut Vec<Node>, n: Node, width: usize) {
    if beam.len() == width && n.cost >= beam.last().unwrap().cost {
        return;
    }
    // Same actionable state. A cheaper route can replace it. Compare fields,
    // not just a hash, and keep the first path on ties.
    if let Some(i) = beam.iter().position(|m| {
        m.index == n.index
            && m.hold == n.hold
            && m.gray == n.gray
            && m.chain == n.chain
            && m.field == n.field
    }) {
        if n.cost >= beam[i].cost {
            return;
        }
        beam.remove(i);
    }
    let i = beam.partition_point(|m| m.cost <= n.cost);
    if beam.len() == width {
        beam.pop();
    }
    beam.insert(i, n);
}

// First move identity includes the exact occupied cells, the hold decision
// and spin eligibility. Equivalent I/S/Z/O encodings get a single vote pool.
fn footprint(n: &Node) -> u64 {
    let p = n.first;
    let masks = p.get_mask().unwrap();
    let top = masks.iter().position(|&m| m != 0).unwrap();
    let cells = masks[top..]
        .iter()
        .rev()
        .fold(0u64, |acc, &row| (acc << 10) | u64::from(row));
    let y = p.y - 1 + top as i32;
    assert!((20..40).contains(&y));
    cells
        | ((y as u64) << 40)
        | ((p.piece_type as u64) << 46)
        | ((n.swap as u64) << 49)
        | ((n.spin as u64) << 50)
}

// rows are the visible twenty occupancy masks in top-down order.
// queue begins with the active type. Poses and indices match the local game.
#[wasm_bindgen]
pub fn experiment(
    rows: &[u32],
    queue: &[i32],
    x: i32,
    y: i32,
    rotation: usize,
    held: i32,
    can_hold: bool,
    gray: usize,
    well: i32,
    width: usize,
    depth: usize,
    exact_root: bool,
    params: &[i32],
) -> Vec<i32> {
    plan(
        rows, queue, x, y, rotation, held, can_hold, gray, well, width, depth, exact_root, params,
        false, 0, false,
    )
}

// Only the small ranking study copies all finalists back to the host.
#[wasm_bindgen]
pub fn finalists(
    rows: &[u32],
    queue: &[i32],
    x: i32,
    y: i32,
    rotation: usize,
    held: i32,
    can_hold: bool,
    gray: usize,
) -> Vec<i32> {
    plan(
        rows,
        queue,
        x,
        y,
        rotation,
        held,
        can_hold,
        gray,
        -1,
        6,
        3,
        false,
        &[],
        true,
        0,
        false,
    )
}

// Look one lock past the last visible piece. Compare the best legal response
// after each possible reveal, and average over that public set. The held piece
// is an alternative for every reveal. No placement can select the next draw.
fn extra_cost(n: &Node, p: Piece, w: &[i32; 10], counters: &mut (i32, i32)) -> i32 {
    let mut best = if w == &DEFAULTS { 10000 } else { 1_000_000 };
    landings(&n.field, p, false, |landing| {
        counters.0 += 1;
        let mut b = n.field;
        assert!(b.lock_piece(&landing));
        if b.rows[..SKY].iter().any(|&m| m != 0) {
            counters.1 += 1;
            return;
        }
        let dug = b.rows[40 - n.gray..].iter().filter(|&&m| m == FULL).count();
        b.clear_lines();
        if b.rows[SKY..SKY + 2].iter().any(|&m| m != 0)
            && !(0..7).all(|k| b.can_place_piece(&spawn(Kind::from_i32(k).unwrap(), false)))
        {
            counters.1 += 1;
            return;
        }
        best = best.min(value(&b, n.gray - dug, -1, w, false));
    });
    best
}

fn average_next(
    n: &Node,
    queue: &[i32],
    mask: u32,
    robust: bool,
    w: &[i32; 10],
    counters: &mut (i32, i32),
) -> i32 {
    let fixed = if let Some(h) = n.hold {
        assert_eq!(n.index, queue.len());
        spawn(h, true)
    } else {
        // If hold stayed empty there is one last known active piece.
        assert_eq!(n.index + 1, queue.len());
        spawn(Kind::from_i32(queue[n.index]).unwrap(), false)
    };
    let guaranteed = extra_cost(n, fixed, w, counters);
    let mut sum = 0;
    let mut worst = 0;
    for k in 0..7 {
        if mask & (1 << k) == 0 {
            continue;
        }
        let draw = spawn(Kind::from_i32(k).unwrap(), false);
        let best = guaranteed.min(extra_cost(n, draw, w, counters));
        sum += best;
        worst = worst.max(best);
    }
    let count = mask.count_ones() as i32;
    if robust {
        3 * sum + count * worst
    } else {
        4 * sum
    }
}

#[wasm_bindgen]
pub fn forecast(
    rows: &[u32],
    queue: &[i32],
    x: i32,
    y: i32,
    rotation: usize,
    held: i32,
    can_hold: bool,
    gray: usize,
    width: usize,
    mask: u32,
    robust: bool,
    weights: &[i32],
) -> Vec<i32> {
    assert_eq!(queue.len(), 6);
    assert!((1..=127).contains(&mask));
    plan(
        rows,
        queue,
        x,
        y,
        rotation,
        held,
        can_hold,
        gray,
        -1,
        width,
        6 - usize::from(held < 0),
        false,
        weights,
        false,
        mask,
        robust,
    )
}

fn plan(
    rows: &[u32],
    queue: &[i32],
    x: i32,
    y: i32,
    rotation: usize,
    held: i32,
    can_hold: bool,
    gray: usize,
    well: i32,
    width: usize,
    depth: usize,
    exact_root: bool,
    params: &[i32],
    all: bool,
    bag: u32,
    robust: bool,
) -> Vec<i32> {
    // A small frontier-independent penalty for delaying a dig. Only the
    // Survival timing experiment supplies this optional eleventh value.
    let (params, urgency) = if well == -1 && params.len() == 11 {
        assert!((0..=12).contains(&params[10]));
        (&params[..10], params[10])
    } else {
        (params, 0)
    };
    let tempo = well == -3;
    let (params, tactics) = if tempo && params.len() == 18 {
        let t = <&Tactics>::try_from(&params[4..]).unwrap();
        assert!(t.iter().all(|v| (0..=512).contains(v)) && t[13] <= 15);
        (&params[..4], t)
    } else {
        (params, &TEMPO)
    };
    let election = if tempo && params.len() == 4 {
        params[3]
    } else {
        0
    };
    let mut votes: Vec<(u64, i32)> = Vec::new();
    let chain = if tempo {
        assert!((3..=4).contains(&params.len()) && (0..=2).contains(&election));
        Chain {
            streak: params[0],
            b2b: params[1] != 0,
            waiting: params[2],
            risen: 0,
        }
    } else {
        Chain::default()
    };
    let w = if tempo || params.is_empty() {
        &DEFAULTS
    } else {
        assert!(well == -1 && params.iter().all(|v| (0..=10000).contains(v)));
        <&[i32; 10]>::try_from(params).unwrap()
    };
    assert_eq!(rows.len(), 20);
    assert!((1..=6).contains(&depth) && depth + usize::from(held < 0) <= queue.len());
    assert!(gray <= 20 && (1..=128).contains(&width));
    assert!((-3..=9).contains(&well));
    let mut field = Board::new();
    field.rows[SKY..].copy_from_slice(rows);
    let piece = |i: usize| Kind::from_i32(queue[i]).unwrap();
    let start = Piece::new(piece(0), x, y).with_rotation(rotation);
    let initial = Node {
        field,
        hold: Kind::from_i32(held),
        index: 0,
        gray,
        reward: 0,
        cost: 0,
        first: start,
        swap: false,
        spin: false,
        chain,
    };
    let mut beam = vec![initial];
    let mut expanded = 0;
    let mut completed = 0;
    let mut rejected = 0;
    for step in 0..depth {
        let mut next = Vec::with_capacity(width);
        for n in &beam {
            let cur = piece(n.index);
            for swap in [false, true] {
                if swap && !can_hold && step == 0 {
                    continue;
                }
                let mut index = n.index + 1;
                let (active, hold) = if swap {
                    let drawn = if let Some(h) = n.hold {
                        spawn(h, true)
                    } else {
                        index += 1;
                        spawn(piece(n.index + 1), false)
                    };
                    (drawn, Some(cur))
                } else {
                    (if step == 0 { start } else { spawn(cur, false) }, n.hold)
                };
                // The sixth visible placement can leave no revealed spawn.
                // In that case require room for every type, without peeking.
                let upcoming = (index < queue.len()).then(|| spawn(piece(index), false));
                let t_near = hold == Some(Kind::T)
                    || queue[index..(index + 3).min(queue.len())].contains(&(Kind::T as i32));
                let i_near = tempo
                    && (hold == Some(Kind::I)
                        || queue[index..(index + 3).min(queue.len())].contains(&(Kind::I as i32)));
                let mut assess = |landing: Piece, spin: bool| {
                    expanded += 1;
                    let mut b = n.field;
                    assert!(b.lock_piece(&landing));
                    // Before a clear, any block in the hidden area loses here.
                    if b.rows[..SKY].iter().any(|&r| r != 0) {
                        rejected += 1;
                        return;
                    }
                    let dug = b.rows[40 - n.gray..].iter().filter(|&&r| r == FULL).count();
                    let g = n.gray - dug;
                    let cleared = b.clear_lines().cleared_lines;
                    let lives = |p: Piece, n: i32| {
                        b.can_place_piece(&p) && (!tempo || space_for_rise(&b, p, n))
                    };
                    let (chain, gain) = if tempo {
                        let perfect = cleared > 0
                            && b.rows[SKY..].iter().all(|r| *r == 0)
                            && n.chain.risen == 0;
                        n.chain.apply(
                            cleared,
                            spin,
                            perfect,
                            landing.piece_type == Kind::T,
                            step,
                            tactics,
                        )
                    } else {
                        (n.chain, 0)
                    };
                    let valid = match upcoming {
                        Some(p) => lives(p, chain.risen),
                        None => (0..7)
                            .all(|k| lives(spawn(Kind::from_i32(k).unwrap(), false), chain.risen)),
                    };
                    if !valid {
                        rejected += 1;
                        return;
                    }
                    let delay = if urgency > 0 {
                        let peak = b.rows[SKY..]
                            .iter()
                            .position(|&r| r != 0)
                            .map(|y| 20 - y as i32)
                            .unwrap_or(0);
                        urgency * (2 * g as i32 + (peak - 10).max(0).pow(2))
                    } else {
                        0
                    };
                    let reward = n.reward - delay
                        + if tempo {
                            gain
                        } else if well >= 0 {
                            if cleared == 4 {
                                140
                            } else {
                                -18 * cleared as i32
                            }
                        } else if well == -2 {
                            if spin {
                                [0, 140, 310, 390][cleared]
                            } else if cleared == 4 {
                                90
                            } else {
                                -6 * cleared as i32 - 12 * i32::from(landing.piece_type == Kind::T)
                            }
                        } else {
                            0
                        };
                    let cost = if tempo {
                        pressure_value(&b, g, chain, t_near, i_near, tactics)
                    } else {
                        value(&b, g, well, w, t_near)
                    } - reward;
                    insert(
                        &mut next,
                        Node {
                            field: b,
                            hold,
                            index,
                            gray: g,
                            reward,
                            cost,
                            chain,
                            first: if step == 0 { landing } else { n.first },
                            spin: if step == 0 { spin } else { n.spin },
                            swap: if step == 0 { swap } else { n.swap },
                        },
                        width,
                    );
                };
                landings(&n.field, active, step == 0 && exact_root, |p| {
                    assess(p, false)
                });
                if (tempo || (well == -2 && n.gray == 0))
                    && active.piece_type == Kind::T
                    && active.rotation == 0
                    && active.x == 4
                    && active.y <= 20
                {
                    let heights = n.field.get_heights();
                    if *heights.iter().max().unwrap() <= 15 {
                        for x in 1..=8 {
                            if let Some((p, lines, true)) = slot(&n.field, x, heights[x] as i32) {
                                if lines > 0 && n.field.can_place_piece(&p) {
                                    assess(p, true);
                                }
                            }
                        }
                    }
                }
            }
        }
        if next.is_empty() {
            break;
        }
        beam = next;
        if election != 0 {
            for n in &beam {
                let key = footprint(n);
                if let Some(v) = votes.iter_mut().find(|v| v.0 == key) {
                    v.1 += 1;
                } else {
                    votes.push((key, 1));
                }
            }
        }
        completed += 1;
    }
    // If there is no surviving first action, let the game score a real drop.
    let n = if bag != 0 && completed == depth as i32 {
        let mut count = (0, 0);
        let leader = *beam
            .iter()
            .min_by_key(|v| average_next(v, queue, bag, robust, w, &mut count))
            .unwrap();
        expanded += count.0;
        rejected += count.1;
        leader
    } else if election != 0 && completed > 0 {
        // Vote counts surviving children in every layer. Blend adds a
        // smaller descendant bonus to the usual best-leaf decision.
        *beam
            .iter()
            .min_by_key(|n| {
                let key = footprint(n);
                let count = votes.iter().find(|v| v.0 == key).unwrap().1;
                if election == 1 {
                    -count
                } else {
                    n.cost - 60 * count / width as i32
                }
            })
            .unwrap()
    } else {
        beam[0]
    };
    let mut p = n.first;
    if completed == 0 {
        while field.can_place_piece(&p.moved(0, 1)) {
            p.y += 1;
        }
    }
    let mut out = vec![
        p.piece_type as i32,
        p.x,
        p.y,
        p.rotation as i32,
        n.swap as i32,
        expanded,
        completed,
        rejected,
        n.cost,
        n.spin as i32,
    ];
    if all && completed == depth as i32 {
        for c in beam {
            let first = c.first;
            out.extend_from_slice(&[
                first.piece_type as i32,
                first.x,
                first.y,
                first.rotation as i32,
                c.swap as i32,
                c.cost,
                c.index as i32,
                c.hold.map(|v| v as i32).unwrap_or(-1),
                c.gray as i32,
            ]);
            out.extend(c.field.rows[SKY..].iter().map(|&row| row as i32));
        }
    }
    out
}

// Diagnostic used only to compare legal landings on identical states.
#[wasm_bindgen]
pub fn reachable(rows: &[u32], id: i32, x: i32, y: i32, r: usize) -> Vec<i32> {
    assert_eq!(rows.len(), 40);
    let mut b = Board::new();
    b.rows.copy_from_slice(rows);
    let moves = SearchEngine::new().generate_all_placements(
        &b,
        Kind::from_i32(id).unwrap(),
        x,
        y,
        r,
        false,
    );
    moves
        .into_iter()
        .flat_map(|p| [p.x, p.y, p.rotation as i32])
        .collect()
}

// Independent comparisons against Physics.ts. These two diagnostics expose
// the research transition, including its hidden-lock rule and next spawns.
#[wasm_bindgen]
pub fn verify_spawn(rows: &[u32], id: i32, held: bool) -> Vec<i32> {
    let mut field = Board::new();
    field.rows.copy_from_slice(rows);
    let p = spawn(Kind::from_i32(id).unwrap(), held);
    vec![
        p.x,
        p.y,
        p.rotation as i32,
        i32::from(field.can_place_piece(&p)),
    ]
}

#[wasm_bindgen]
pub fn verify_lock(rows: &[u32], id: i32, x: i32, y: i32, r: usize) -> Vec<u32> {
    let mut b = Board::new();
    b.rows.copy_from_slice(rows);
    let p = Piece::new(Kind::from_i32(id).unwrap(), x, y).with_rotation(r);
    assert!(b.can_place_piece(&p) && !b.can_place_piece(&p.moved(0, 1)));
    assert!(b.lock_piece(&p));
    let lost = b.rows[..SKY].iter().any(|&m| m != 0);
    let mut mask = 0;
    let mut cleared = 0;
    if !lost {
        cleared = b.clear_lines().cleared_lines;
        for i in 0..7 {
            if b.can_place_piece(&spawn(Kind::from_i32(i).unwrap(), false)) {
                mask |= 1 << i;
            }
        }
    }
    let mut out = vec![u32::from(lost), cleared as u32, mask];
    out.extend(b.rows);
    out
}
