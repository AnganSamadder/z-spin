//! Compact typed-array boundary. The matching encoder is in Protocol.ts.
//! Never send the private bag, its seed, future gaps or a hidden wave.
use super::*;
use wasm_bindgen::prelude::*;

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = performance, js_name = now)]
    fn now() -> f64;
}

#[wasm_bindgen]
pub fn plan(rows: &[u16], garbage: &[u16], queue: &[u8], args: &[i32], budget_ms: f64) -> Vec<i32> {
    if !(0.0..=500.0).contains(&budget_ms) {
        return vec![];
    }
    let Some((position, options)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    encode(position.search(&options, deadline(budget_ms)), args[0])
}

/// A hint may ask for the completed public layers behind its selected move.
/// Prefix the regular response with a count and that many seven-word actions.
/// Omit hypothetical continuation votes and stop at the first public rise.
#[wasm_bindgen]
pub fn plan_line(
    rows: &[u16],
    garbage: &[u16],
    queue: &[u8],
    args: &[i32],
    budget_ms: f64,
) -> Vec<i32> {
    if !(0.0..=500.0).contains(&budget_ms) {
        return vec![];
    }
    let Some((position, options)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    let plan = position.search(&options, deadline(budget_ms));
    let count = position
        .wave
        .map_or(plan.depth, |(turn, _)| turn.min(plan.depth));
    let mut out = Vec::with_capacity(1 + 7 * count + 42);
    out.push(count as i32);
    for step in 0..count {
        encode_action(&mut out, plan.line.at(step));
    }
    out.extend(encode(plan, args[0]));
    out
}

fn deadline(budget_ms: f64) -> impl FnMut() -> bool {
    #[cfg(target_arch = "wasm32")]
    let expired = {
        let end = now() + budget_ms;
        move || budget_ms > 0.0 && now() >= end
    };
    #[cfg(not(target_arch = "wasm32"))]
    let expired = {
        let start = std::time::Instant::now();
        move || budget_ms > 0.0 && start.elapsed().as_secs_f64() * 1000.0 >= budget_ms
    };
    expired
}

fn flag(value: i32) -> Option<bool> {
    match value {
        0 => Some(false),
        1 => Some(true),
        _ => None,
    }
}

fn decode(
    rows: &[u16],
    garbage: &[u16],
    queue: &[u8],
    args: &[i32],
) -> Option<(Position, Options)> {
    // Version one remains available for the archived benchmark clients.
    let (reuse, continue_play, adaptive) = match args {
        [1, ..] if args.len() == 18 => (false, false, false),
        [2, .., enabled] if args.len() == 19 => (flag(*enabled)?, false, false),
        [3, .., enabled, extend] if args.len() == 20 => (flag(*enabled)?, flag(*extend)?, false),
        [7, ..]
            if args.len() == 22
                && matches!(args[13], 18 | 21)
                && args[11] == 0
                && (0..15).contains(&args[21]) =>
        {
            (flag(args[18])?, flag(args[19])?, flag(args[20])?)
        }
        [6, ..] if args.len() == 22 && args[13] == 8 && (0..40).contains(&args[21]) => {
            (flag(args[18])?, flag(args[19])?, flag(args[20])?)
        }
        [5, ..] if args.len() == 26 => (flag(args[18])?, flag(args[19])?, flag(args[20])?),
        [4, .., enabled, extend, widen] if args.len() == 21 => {
            (flag(*enabled)?, flag(*extend)?, flag(*widen)?)
        }
        _ => return None,
    };
    let &[_, x, y, rotation, held, can_hold, rotated, bag, streak, b2b, waiting, when, amount, style, width, depth, forecast, exact] =
        &args[..18]
    else {
        return None;
    };
    if rows.len() != BOARD_HEIGHT
        || garbage.len() != BOARD_HEIGHT
        || !(1..=6).contains(&queue.len())
        || !(-1..=9).contains(&x)
        || !(0..4).contains(&rotation)
        || !(1..=127).contains(&bag)
        || streak < 0
        || waiting < 0
        || !(1..=128).contains(&width)
        || !(1..=6).contains(&depth)
    {
        return None;
    }
    let mut field = Board::new();
    let mut gray = 0;
    for (i, (&row, &mask)) in rows.iter().zip(garbage).enumerate() {
        field.rows[i] = u32::from(row);
        if mask != 0 {
            if mask != row || mask.count_ones() != 9 {
                return None;
            }
            gray += 1;
        } else if gray > 0 {
            return None;
        }
    }
    let kind = Kind::from_i32(i32::from(queue[0]))?;
    let active = Piece::new(kind, x, y).with_rotation(rotation as usize);
    let mut position = Position::new(field, active, &queue[1..])?;
    position.hold = if held == -1 {
        None
    } else {
        Some(Kind::from_i32(held)?)
    };
    position.can_hold = flag(can_hold)?;
    position.rotated = flag(rotated)?;
    position.bag = bag as u8;
    position.gray = gray;
    position.chain = Chain {
        streak: streak.min(10),
        b2b: flag(b2b)?,
        waiting: waiting.min(100),
        risen: 0,
    };
    position.wave = match (when, amount) {
        (0, 0) => None,
        (1..=15, 1..=7) => Some((when as usize, amount)),
        _ => return None,
    };
    if args[0] == 5 {
        if position.wave.is_some() || args[21..].iter().any(|&n| n < 0) {
            return None;
        }
        let mut rows = [0; 5];
        for (slot, &n) in rows.iter_mut().zip(&args[21..]) {
            *slot = n.min(100);
        }
        if rows != [0; 5] {
            position.deliveries = Some(rows);
        }
    }
    if args[0] == 6 {
        let material = sprint::cells(&position.field) + 10 * args[21] as usize;
        if !material.is_multiple_of(4) {
            return None;
        }
        // Strong starts arranging the final field at 84 placements.
        // Accept early setups only with a full hold and the expected
        // public remainder at the start of this seven-piece bag.
        let turn = material / 4;
        let early = width as usize == sprint::STRONG_WIDTH
            && exact == 1
            && forecast == 1
            && depth == 6
            && position.queue.len() == 6
            && position.hold.is_some()
            && matches!(
                (turn, position.bag.count_ones()),
                (84, 7) | (85, 6) | (86, 5) | (87, 4) | (88, 3)
            );
        if early || turn + position.queue.len() + 5 >= sprint::MINIMUM {
            position.sprint_turn = Some(turn);
        }
    }
    let short_queue = args[0] == 4 && queue.len() <= 2 && waiting == 0;
    let options = Options {
        reuse,
        continue_play,
        adaptive,
        finish_dig: style == 7,
        short_forecast: style == 16,
        price_tucks: matches!(style, 17 | 18 | 21 | 23),
        carry_costs: style == 21,
        quiet_locks: (args[0] == 7).then(|| args[21] as u8),
        survival: if style == 21 {
            scoring::FITTED
        } else {
            scoring::SURVIVAL
        },
        climb: style == 17,
        style: match style {
            0 => Style::Survival,
            1 => Style::Right,
            2 => Style::Center,
            3 => Style::Spin,
            4 => Style::Tempo,
            5 => Style::Finesse,
            6 => Style::Perfect,
            7 if args[0] == 4 && gray > 0 && waiting == 0 && when == 0 => Style::Survival,
            8 if args[0] == 6 && gray == 0 && waiting == 0 && when == 0 => Style::Finesse,
            9 => Style::Combo,
            17 | 21
                if (args[0] == 4 || (style == 21 && args[0] == 7))
                    && queue.len() == 6
                    && waiting == 0
                    && (style == 21 || (when <= 8 && amount >= 4))
                    && forecast == 1
                    && exact == 1
                    && continue_play
                    && adaptive =>
            {
                Style::Survival
            }
            18 if args[0] == 4 && queue.len() >= 3 && waiting == 0 => Style::Survival,
            18 if args[0] == 7
                && (4..=5).contains(&queue.len())
                && waiting == 0
                && forecast == 1
                && exact == 1
                && continue_play
                && adaptive =>
            {
                Style::Survival
            }
            23 if args[0] == 4
                && (4..=5).contains(&queue.len())
                && waiting == 0
                && when > 0
                && forecast == 1
                && exact == 1
                && continue_play
                && adaptive =>
            {
                Style::Survival
            }
            19 => Style::Twist,
            16 if short_queue && forecast == 1 && continue_play => Style::Survival,
            10 => Style::Classic(Strategy::Balanced),
            11 => Style::Classic(Strategy::Aggressive),
            12 => Style::Classic(Strategy::Defensive),
            13 => Style::Classic(Strategy::NineZero),
            14 => Style::Classic(Strategy::NineZeroRecovery),
            15 => Style::Classic(Strategy::Cheese),
            _ => return None,
        },
        // Strong has fewer known layers with a short queue. Widen only
        // the tested cases (Torrent with 3–4 previews, Blind with 3).
        width: if width == 24
            && depth == 6
            && (style == 23 || (args[0] == 7 && queue.len() == 4))
            && position.under_pressure()
        {
            64
        } else {
            width as usize
        },
        depth: depth as usize,
        exact_root: flag(exact)?,
        forecast: flag(forecast)?,
        ..Options::default()
    };
    Some((position, options))
}

fn encode(plan: Plan, version: i32) -> Vec<i32> {
    let stats = plan.stats;
    let mut out = vec![
        version,
        plan.depth as i32,
        stats.expanded as i32,
        stats.hidden as i32,
        stats.blocked as i32,
        stats.pressure as i32,
        stats.forecast as i32,
        stats.interrupted as i32,
        plan.cost,
    ];
    if version >= 2 {
        out.push(stats.reused as i32);
    }
    if version >= 3 {
        out.extend([
            stats.scenarios as i32,
            stats.contenders as i32,
            stats.extension as i32,
        ]);
    }
    if version >= 4 {
        out.push(plan.width as i32);
    }
    for action in std::iter::once(plan.action).chain(plan.alternatives) {
        encode_action(&mut out, action);
    }
    out
}

fn encode_action(out: &mut Vec<i32>, action: Action) {
    let p = action.piece;
    out.extend([
        p.piece_type as i32,
        p.x,
        p.y,
        p.rotation as i32,
        action.swap as i32,
        action.spin as i32,
        action.lines as i32,
    ]);
}

// The hypothetical wave is applied only after the specified number of
// locks. Its ceiling and the next spawn depend on no unrevealed gap.
#[wasm_bindgen]
pub fn pressure_probe(rows: &[u16], garbage: &[u16], queue: &[u8], args: &[i32]) -> Vec<i32> {
    let Some((position, _)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    encode_tolerance(position.probe())
}

// Like pressure_probe, but only drops known pieces and reserves room
// for every remaining draw if the final spawn is unknown.
#[wasm_bindgen]
pub fn pressure_guard(rows: &[u16], garbage: &[u16], queue: &[u8], args: &[i32]) -> Vec<i32> {
    let Some((position, _)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    encode_tolerance(position.guarded_probe())
}

fn encode_tolerance(result: probe::Tolerance) -> Vec<i32> {
    let mut out = vec![1, result.one, result.two];
    for action in result
        .single
        .into_iter()
        .chain(result.pair.into_iter().flatten())
    {
        encode_action(&mut out, action);
    }
    out
}

// Same public observation and seven-word targets as plan. The header is
// [version, status, expanded positions, memo hits]. Zero ms is node-only.
#[wasm_bindgen]
pub fn perfect_clear(
    rows: &[u16],
    garbage: &[u16],
    queue: &[u8],
    args: &[i32],
    nodes: f64,
    budget_ms: f64,
) -> Vec<i32> {
    // Keep the JS number intact until validated. A wasm32 integer parameter
    // would silently wrap a caller's oversized or fractional node limit.
    let limit = nodes as usize;
    if !(1..=100_000).contains(&limit)
        || limit as f64 != nodes
        || !(0.0..=500.0).contains(&budget_ms)
    {
        return vec![];
    }
    let Some((p, options)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    // The host's route graph has no negative pivot rows or rotated O.
    if p.active.y < 0 || (p.active.piece_type == Kind::O && p.active.rotation != 0) {
        return vec![];
    }
    let result = pc::solve(&p, options.depth, limit, deadline(budget_ms));
    let mut out = vec![
        1,
        result.status as i32,
        result.nodes as i32,
        result.reused as i32,
    ];
    for action in result.path {
        encode_action(&mut out, action);
    }
    out
}

// A one-piece exercise ends as soon as rows clear, before any rise or
// next spawn. Return one witness for each T-spin size, quad, twist and
// perfect clear. A single action can satisfy two goals at once.
// Header: [version, landings checked]. Finish bits after each action
// distinguish an empty board (1) and an immobile non-T rotation (2).
#[wasm_bindgen]
pub fn finishes(rows: &[u16], garbage: &[u16], queue: &[u8], args: &[i32]) -> Vec<i32> {
    let Some((p, _)) = decode(rows, garbage, queue, args) else {
        return vec![];
    };
    if p.active.y < 0 || (p.active.piece_type == Kind::O && p.active.rotation != 0) {
        return vec![];
    }
    let mut out = vec![2, 0];
    let mut found = 0;
    // A single piece can empty at most four rows, using four cells.
    let cells = p.field.rows.iter().map(|r| r.count_ones()).sum::<u32>();
    let can_empty = cells <= 36 && cells % 10 == 6;
    for draw in p.draws(0, p.hold) {
        if (!can_empty && draw.piece.piece_type == Kind::O) || !p.field.can_place_piece(&draw.piece)
        {
            continue;
        }
        landings::grounded(
            &p.field,
            draw.piece,
            !draw.swap && p.rotated,
            |piece, turned| {
                out[1] += 1;
                let Some((after, _, lines)) = placed(&p.field, piece, p.gray, 0) else {
                    return;
                };
                if lines == 0 {
                    return;
                }
                let perfect = can_empty && after.rows[SKY..].iter().all(|&r| r == 0);
                let spin = turned
                    && piece.piece_type == Kind::T
                    && landings::corners(&p.field, piece) >= 3;
                let twist = turned && wedged(&p.field, piece);
                let goals = if spin || lines == 4 { 1 << lines } else { 0 }
                    | i32::from(perfect)
                    | (i32::from(twist) << 5);
                if goals & !found != 0 {
                    found |= goals;
                    encode_action(
                        &mut out,
                        Action {
                            piece,
                            lines,
                            swap: draw.swap,
                            spin,
                        },
                    );
                    out.push(i32::from(perfect) | (i32::from(twist) << 1));
                }
            },
        );
    }
    out
}

#[test]
fn early_sprint_setup_requires_the_strong_public_queue() {
    let mut rows = [0; BOARD_HEIGHT];
    rows[BOARD_HEIGHT - 1] = 255; // 34 lines plus eight occupied cells is 87 locks.
    let queue = [0, 1, 2, 4, 5, 6];
    let turn = |width, forecasts, exact, held, bag, visible| {
        let args = [
            6, 4, 20, 0, held, 1, 0, bag, 0, 0, 0, 0, 0, 8, width, 6, forecasts, exact, 0, 0, 0, 34,
        ];
        decode(&rows, &[0; BOARD_HEIGHT], &queue[..visible], &args)
            .unwrap()
            .0
            .sprint_turn
    };
    assert_eq!(turn(24, 1, 1, 1, 15, 6), Some(87));
    assert_eq!(turn(12, 1, 1, 1, 15, 6), None);
    assert_eq!(turn(80, 1, 1, 1, 15, 6), None);
    assert_eq!(turn(24, 1, 1, 1, 15, 5), None);
    assert_eq!(turn(24, 1, 1, -1, 15, 6), None);
    assert_eq!(turn(24, 1, 1, 1, 31, 6), None);
    assert_eq!(turn(24, 0, 1, 1, 15, 6), None);
    assert_eq!(turn(24, 1, 0, 1, 15, 6), None);
}

#[test]
fn start_sprint_setup_only_at_the_public_bag_boundary() {
    let decode_turn = |lines, row, bag, width, hold, visible, depth, forecast, exact| {
        let mut rows = [0; BOARD_HEIGHT];
        rows[BOARD_HEIGHT - 1] = row;
        let queue = [1, 0, 2, 3, 4, 5];
        let args = [
            6, 4, 20, 0, hold, 1, 0, bag, 0, 0, 0, 0, 0, 8, width, depth, forecast, exact, 0, 0, 0,
            lines,
        ];
        decode(&rows, &[0; BOARD_HEIGHT], &queue[..visible], &args)
            .unwrap()
            .0
            .sprint_turn
    };
    for (lines, row, turn, bag) in [(33, 63, 84, 127), (34, 0, 85, 63), (34, 15, 86, 31)] {
        assert_eq!(decode_turn(lines, row, bag, 24, 1, 6, 6, 1, 1), Some(turn));
        assert_eq!(decode_turn(lines, row, bag >> 1, 24, 1, 6, 6, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 12, 1, 6, 6, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 80, 1, 6, 6, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 24, -1, 6, 6, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 24, 1, 5, 6, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 24, 1, 6, 4, 1, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 24, 1, 6, 6, 0, 1), None);
        assert_eq!(decode_turn(lines, row, bag, 24, 1, 6, 6, 1, 0), None);
    }
    assert_eq!(decode_turn(33, 3, 1, 24, 1, 6, 6, 1, 1), None);
}
