//! Price the command sequence that Route.ts will prove for this landing.
use super::landings::{address, corners, placement_check};
use super::{Board, Kind, Piece, BOARD_HEIGHT};
use std::collections::VecDeque;

// Symmetric orientations may occupy the same cells with a different pivot.
// Keep both poses during movement, but count only the first matching drop.
pub(super) fn canonical(p: Piece) -> Piece {
    match (p.piece_type, p.rotation) {
        (Kind::I | Kind::S | Kind::Z, 2) => p.moved(0, 1).with_rotation(0),
        (Kind::I | Kind::S | Kind::Z, 3) => p.moved(-1, 0).with_rotation(1),
        _ => p,
    }
}

// Estimate straight drops inside the beam. From spawn, two taps or a wall
// shift and one tap cover every column. Shifting before or after a turn
// reaches either wall, and opposite vertical poses have adjacent pivots.
pub(super) fn estimate(p: Piece) -> i32 {
    let p = canonical(p);
    let (left, right) = match p.piece_type {
        Kind::I => (1, 7),
        Kind::O => (0, 8),
        _ => (1, 8),
    };
    let shifts = |x: i32| {
        if x <= left || x >= right {
            1
        } else {
            (x - 4).abs().min(2)
        }
    };
    let horizontal = if p.rotation == 1 && matches!(p.piece_type, Kind::I | Kind::S | Kind::Z) {
        shifts(p.x).min(shifts(p.x + 1))
    } else {
        shifts(p.x)
    };
    1 + i32::from(p.rotation != 0) + horizontal
}

// A short preview leaves less room to repair the stack. Avoid paying for
// simplicity with a hole, especially when only the active piece is known.
pub(super) fn price(inputs: i32, awkward: bool, known: usize) -> i32 {
    let unit = (100 * known as i32).min(400);
    // Price longer paths and tucks separately. An existing grounded spin
    // needs just the hard drop, with no new maneuver.
    unit * (inputs + (inputs - 3).max(0) + 5 * i32::from(awkward && inputs > 1))
}

// Follow Route.ts in command order. Each layer adds one command, including
// a full wall shift or soft drop. Project a hard drop from each pose.
// Count the optional hold and the final hard drop from the start.
pub(super) fn routes(
    board: &Board,
    start: Piece,
    rotated: bool,
    swap: bool,
    mut emit: impl FnMut(Piece, bool, i32, bool),
) {
    let fits = placement_check(board, start.piece_type);
    if !fits(start) {
        return;
    }
    let mut queue = VecDeque::with_capacity(128);
    let mut seen = [0u64; BOARD_HEIGHT + 1];
    let mut drops = [0u64; BOARD_HEIGHT + 1];
    let mut push = |q: &mut VecDeque<_>, p: Piece, turned: bool, lowered: bool| {
        let (row, bit) = address(p);
        if seen[row] & bit == 0 {
            seen[row] |= bit;
            q.push_back((p, turned, lowered));
        }
    };
    push(&mut queue, start, rotated, false);
    let mut commands = 1 + i32::from(swap);
    while !queue.is_empty() {
        for _ in 0..queue.len() {
            let (p, turned, lowered) = queue.pop_front().unwrap();
            let mut floor = p;
            while fits(floor.moved(0, 1)) {
                floor.y += 1;
            }
            let (row, bit) = address(canonical(floor));
            if drops[row] & bit == 0 {
                drops[row] |= bit;
                let spin =
                    turned && floor == p && p.piece_type == Kind::T && corners(board, p) >= 3;
                emit(floor, spin, commands, lowered);
            }
            if floor != p {
                push(&mut queue, floor, false, true);
            }
            for dx in [-1, 1] {
                let mut q = p.moved(dx, 0);
                if fits(q) {
                    push(&mut queue, q, false, lowered);
                    while fits(q.moved(dx, 0)) {
                        q.x += dx;
                    }
                    push(&mut queue, q, false, lowered);
                }
            }
            if p.piece_type != Kind::O {
                for direction in [1, 3, 2] {
                    if let Some(q) = p.turn_if(direction, &fits) {
                        push(&mut queue, q, true, lowered);
                    }
                }
            }
            if floor != p {
                push(&mut queue, p.moved(0, 1), false, true);
            }
        }
        commands += 1;
    }
}
