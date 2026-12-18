//! In clear sky every orientation can move to every in-bounds column.
//! Seed straight descents, then close the movement graph over only the
//! legal poses below obstructions. Survival needs no spin or route price.
use super::{Board, Kind, Piece, BOARD_HEIGHT, BOARD_WIDTH, SHAPES, SKY};
use crate::planner::scoring::HEIGHT_STEPS;

const BASE: i32 = SKY as i32 - 1;
const COLUMN: u32 = (1 << (BOARD_HEIGHT as i32 - BASE + 1)) - 1;
type Poses = [[u32; BOARD_WIDTH + 1]; 4];

// The low 50 bits of HEIGHT_STEPS spread the ten cells into five-bit
// lanes. Pack five rows at a time, ignoring the higher roughness bits.
// Bit zero in a column is row 18, so a shift by a mask cell's row
// yields pivot bits starting at BASE. Invert only rows 18..40 so the floor
// and everything below it remain unavailable.
fn empty_columns(b: &Board) -> [u32; BOARD_WIDTH] {
    let mut groups = [0; 4];
    for (group, rows) in groups.iter_mut().zip(b.rows[SKY..].as_chunks::<5>().0) {
        for &row in rows.iter().rev() {
            *group = (*group << 1) | HEIGHT_STEPS[row as usize];
        }
    }
    std::array::from_fn(|x| {
        let part = |i: usize| (groups[i] >> (5 * x)) as u32 & 31;
        let occupied = (part(0) << 2) | (part(1) << 7) | (part(2) << 12) | (part(3) << 17);
        COLUMN ^ occupied
    })
}

#[inline(always)]
fn rotation_masks(
    columns: &[u32; BOARD_WIDTH],
    cells: &[(i32, usize); 4],
    covered: &mut u32,
) -> [u32; BOARD_WIDTH + 1] {
    let mut fits = [0; BOARD_WIDTH + 1];
    let left = 1 - cells.iter().map(|&(x, _)| x).min().unwrap();
    let right = BOARD_WIDTH as i32 - cells.iter().map(|&(x, _)| x).max().unwrap();
    for x in left..=right {
        // At least one cell is in mask row 1 or lower, so the floor
        // removes every pivot at or below BOARD_HEIGHT.
        let free = cells.iter().fold(u32::MAX, |m, &(col, row)| {
            m & (columns[(x + col - 1) as usize] >> row)
        });
        fits[(x + 1) as usize] = free;
        // Adding one clears the initial run of direct descents.
        *covered |= free & (free + 1);
    }
    fits
}

#[inline(always)]
fn shape_masks(columns: &[u32; BOARD_WIDTH], kind: Kind) -> (Poses, bool) {
    let cells = &SHAPES[kind as usize];
    let mut fits = [[0; BOARD_WIDTH + 1]; 4];
    let mut covered = 0;
    fits[0] = rotation_masks(columns, &cells[0], &mut covered);
    // I, S and Z still need all four pivot labels for kicks. Only O
    // cannot turn. The caller emits just the distinct straight drops.
    if kind != Kind::O {
        fits[1] = rotation_masks(columns, &cells[1], &mut covered);
        fits[2] = rotation_masks(columns, &cells[2], &mut covered);
        fits[3] = rotation_masks(columns, &cells[3], &mut covered);
    }
    (fits, covered != 0)
}

// Pass a constant kind to each arm so the compiler can fold the bounds
// and shifts for every cell. Keep this separate from the scoring callback
// so all callers share the same specialized code.
fn poses(board: &Board, kind: Kind) -> (Poses, bool) {
    let columns = empty_columns(board);
    match kind {
        Kind::I => shape_masks(&columns, Kind::I),
        Kind::O => shape_masks(&columns, Kind::O),
        Kind::T => shape_masks(&columns, Kind::T),
        Kind::S => shape_masks(&columns, Kind::S),
        Kind::Z => shape_masks(&columns, Kind::Z),
        Kind::J => shape_masks(&columns, Kind::J),
        Kind::L => shape_masks(&columns, Kind::L),
    }
}

// A geometry-only screen for a last-chance clear. Include every resting
// pose, even ones behind a sealed roof. A "yes" still needs a real route.
pub(in crate::planner) fn any_resting(
    board: &Board,
    kind: Kind,
    mut accept: impl FnMut(Piece) -> bool,
) -> bool {
    let (fits, _) = poses(board, kind);
    for (r, row) in fits.iter().enumerate() {
        for (x, &free) in row.iter().enumerate() {
            let mut grounded = free & !(free >> 1);
            while grounded != 0 {
                let y = BASE + grounded.trailing_zeros() as i32;
                if accept(Piece::new(kind, x as i32 - 1, y).with_rotation(r)) {
                    return true;
                }
                grounded &= grounded - 1;
            }
        }
    }
    false
}

pub(super) fn visit(
    board: &Board,
    kind: Kind,
    orientations: usize,
    mut emit: impl FnMut(Piece, bool),
) {
    let (fits, covered) = poses(board, kind);
    for (r, row) in fits[..orientations].iter().enumerate() {
        for (x, &free) in row.iter().enumerate() {
            // Clear sky guarantees a nonzero mask for every in-bounds x.
            if free != 0 {
                let y = BASE + free.trailing_ones() as i32 - 1;
                emit(Piece::new(kind, x as i32 - 1, y).with_rotation(r), false);
            }
        }
    }
    if covered {
        extras(board, kind, orientations, &fits, emit);
    }
}

fn entered(board: &Board, seen: &Poses, q: Piece) -> bool {
    let reached = |p: Piece| {
        seen[p.rotation]
            .get((p.x + 1) as usize)
            .is_some_and(|bits| bits & (1 << (p.y - BASE)) != 0)
    };
    if reached(q.moved(0, -1)) || reached(q.moved(-1, 0)) || reached(q.moved(1, 0)) {
        return true;
    }
    if q.piece_type == Kind::O {
        return false;
    }
    // All three turns try the current pivot first.
    if (0..4).any(|r| reached(q.with_rotation(r))) {
        return true;
    }
    for r in 0..4 {
        for &(dx, dy) in q.piece_type.kicks(r, q.rotation).iter().skip(1) {
            let p = q.with_rotation(r).moved(-dx, dy);
            // An earlier legal kick wins, even if its target is unseen.
            if reached(p) && p.turn(board, (q.rotation + 4 - r) % 4) == Some(q) {
                return true;
            }
        }
    }
    false
}

fn extras(
    board: &Board,
    kind: Kind,
    orientations: usize,
    fits: &Poses,
    mut emit: impl FnMut(Piece, bool),
) {
    let piece = |r, x, i: u32| Piece::new(kind, x as i32 - 1, BASE + i as i32).with_rotation(r);
    let mut seen = fits.map(|row| row.map(|m| m & !(m + 1)));
    // A covered pose is at least two rows below spawn. Even a two-row
    // kick cannot enter one from the unused prefix above spawn. Each pass
    // adds only actual one-move successors until no new pose is reachable.
    loop {
        let mut changed = false;
        for (r, row) in fits.iter().enumerate() {
            for (x, &free) in row.iter().enumerate() {
                let mut pending = free & !seen[r][x];
                while pending != 0 {
                    let i = pending.trailing_zeros();
                    pending &= pending - 1;
                    if entered(board, &seen, piece(r, x, i)) {
                        seen[r][x] |= 1 << i;
                        changed = true;
                    }
                }
            }
        }
        if !changed {
            break;
        }
    }
    for (r, row) in fits.iter().enumerate() {
        for (x, &free) in row.iter().enumerate() {
            // Remove direct descents and poses with room to fall.
            let mut locked = seen[r][x] & (free + 1) & !(free >> 1);
            // I/S/Z rotation 2 matches 0 one row lower, and 3 matches 1
            // one column left. Skip a duplicate only if both pivots work.
            if orientations == 2 && r == 2 {
                locked &= !(seen[0][x] >> 1);
            } else if orientations == 2 && r == 3 && x != 0 {
                locked &= !seen[1][x - 1];
            }
            while locked != 0 {
                emit(piece(r, x, locked.trailing_zeros()), false);
                locked &= locked - 1;
            }
        }
    }
}

#[cfg(test)]
mod tests;
