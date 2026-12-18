//! The root searches the actual movement graph. Interior Survival only
//! needs occupied cells. Other policies can depend on how a piece turned.
//! Spin, Combo and Versus also explore every T placement below the root.
use super::{Board, Kind, Piece, FULL, SKY};
use crate::board::{BOARD_HEIGHT, BOARD_WIDTH};
use crate::pieces::SHAPES;
use std::collections::VecDeque;

mod footprints;
pub(super) use footprints::any_resting;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Mode {
    Drops,
    FullT,
    Footprints,
    Exact,
}

// Every orientation can be reached in place and moved across the board.
// Held pieces spawn a row higher. Only the I can reach two rows below
// its pivot. Retain the original three-row cutoff for other generators.
pub(super) fn open_sky(b: &Board, active: Piece, risen: i32, mode: Mode) -> bool {
    let bottom = if mode == Mode::Footprints {
        active.y + 1 + i32::from(active.piece_type == Kind::I)
    } else {
        SKY as i32 + 2
    };
    let end = (bottom + risen + 1) as usize;
    risen >= 0 && end <= BOARD_HEIGHT && b.rows[SKY..end].iter().all(|&r| r == 0)
}

pub(super) fn visit(
    board: &Board,
    active: Piece,
    risen: i32,
    mode: Mode,
    rotated: bool,
    mut emit: impl FnMut(Piece, bool),
) {
    let start = active.moved(0, risen);
    if !board.can_place_piece(&start) {
        return;
    }
    if mode == Mode::Exact
        || active.rotation != 0
        || active.x != 4
        || !(19..=20).contains(&active.y)
        || !open_sky(board, active, risen, mode)
    {
        reachable(board, start, rotated, emit);
        return;
    }
    if mode == Mode::FullT && active.piece_type == Kind::T {
        // The whole airspace down to spawn must be empty before
        // seeding every column and rotation at the surface.
        if board.rows[..SKY + risen as usize].iter().any(|&r| r != 0) {
            reachable(board, start, rotated, emit);
            return;
        }
        all_t(board, emit);
        return;
    }
    let kind = active.piece_type;
    let orientations = match kind {
        Kind::O => 1,
        Kind::I | Kind::Z | Kind::S => 2,
        _ => 4,
    };
    if mode == Mode::Footprints {
        footprints::visit(board, kind, orientations, emit);
        return;
    }
    let heights = board.get_heights();
    for (r, cells) in SHAPES[kind as usize][..orientations].iter().enumerate() {
        let left = 1 - cells.iter().map(|&(x, _)| x).min().unwrap();
        let right = BOARD_WIDTH as i32 - cells.iter().map(|&(x, _)| x).max().unwrap();
        for x in left..=right {
            // Each cell in mask row i lands no lower than its column's first
            // occupied row minus i. The highest contact stops the piece.
            let contact = cells
                .iter()
                .map(|&(col, i)| heights[(x + col - 1) as usize] + i)
                .max()
                .unwrap();
            let q = Piece::new(kind, x, (BOARD_HEIGHT - contact) as i32).with_rotation(r);
            emit(q, false);
        }
    }
    // A covered T slot with a clear side channel admits a final rotation.
    if kind == Kind::T && heights.iter().all(|&h| h + risen as usize <= 15) {
        for (x, &h) in heights.iter().enumerate().take(9).skip(1) {
            if let Some((p, 1..=2, true)) = super::scoring::slot(board, x, h as i32) {
                if board.can_place_piece(&p) {
                    emit(p, true);
                }
            }
        }
    }
}

#[inline]
pub(super) fn address(p: Piece) -> (usize, u64) {
    // The I pivot can sit just left of the board or above its first cell.
    (
        (p.y + 1) as usize,
        1 << (((p.x + 1) as usize) * 4 + p.rotation),
    )
}

// Pad the top and left by two. A shape cell (col, row) now sits at
// (x + 1 + col, y + 1 + row). Intersect four shifted rows of free cells
// to check every horizontal position for a rotation and height at once.
pub(super) fn placement_check(b: &Board, kind: Kind) -> impl Fn(Piece) -> bool {
    let mut empty = [0u16; BOARD_HEIGHT + 4];
    for (slot, &row) in empty[2..].iter_mut().zip(&b.rows) {
        *slot = ((!row & FULL) << 2) as u16;
    }
    let mut valid = [[0u16; 4]; BOARD_HEIGHT + 1];
    for (r, cells) in SHAPES[kind as usize].iter().enumerate() {
        for (row, rotations) in valid.iter_mut().enumerate() {
            rotations[r] = cells
                .iter()
                .fold(u16::MAX, |m, &(x, y)| m & (empty[row + y] >> x));
        }
    }
    move |p| {
        let x = (p.x + 1) as usize;
        x <= BOARD_WIDTH
            && valid
                .get((p.y + 1) as usize)
                .is_some_and(|rotations| rotations[p.rotation] & (1 << x) != 0)
    }
}

fn reachable(b: &Board, start: Piece, rotated: bool, mut emit: impl FnMut(Piece, bool)) {
    grounded(b, start, rotated, |p, turned| {
        let spin = p.piece_type == Kind::T && turned && corners(b, p) >= 3;
        emit(p, spin);
    });
}

// The entry pose must be legal. A final rotation can be relevant to a
// practice goal even if the lock earns no T-spin credit.
pub(super) fn grounded(b: &Board, start: Piece, rotated: bool, mut emit: impl FnMut(Piece, bool)) {
    let fits = placement_check(b, start.piece_type);
    let mut queue = VecDeque::with_capacity(64);
    let mut grounded = Vec::with_capacity(40);
    let mut seen = [0u64; BOARD_HEIGHT + 1];
    let mut turned = [0u64; BOARD_HEIGHT + 1];
    let mut push = |p: Piece, last_turn: bool, queue: &mut VecDeque<Piece>| {
        let (row, bit) = address(p);
        // A pose first reached by sliding can also be reached by a later
        // rotation. Preserve that edge even when the pose is already queued.
        if last_turn {
            turned[row] |= bit;
        }
        if seen[row] & bit == 0 {
            seen[row] |= bit;
            queue.push_back(p);
        }
    };
    push(start, rotated, &mut queue);
    while let Some(p) = queue.pop_front() {
        let down = p.moved(0, 1);
        if fits(down) {
            push(down, false, &mut queue);
        } else {
            grounded.push(p);
        }
        for dx in [1, -1] {
            let q = p.moved(dx, 0);
            if fits(q) {
                push(q, false, &mut queue);
            }
        }
        if p.piece_type != Kind::O {
            for direction in [1, 3, 2] {
                if let Some(q) = p.turn_if(direction, &fits) {
                    push(q, true, &mut queue);
                }
            }
        }
    }
    for p in grounded {
        let (row, bit) = address(p);
        emit(p, turned[row] & bit != 0);
    }
}

pub(super) fn corners(board: &Board, p: Piece) -> usize {
    let mut filled = 0;
    for x in [p.x - 1, p.x + 1] {
        for y in [p.y - 1, p.y + 1] {
            if board.get_cell(x as usize, y as usize) {
                filled += 1;
            }
        }
    }
    filled
}

// Find every landing of a T after a clear spawn. One bit per pivot, ten
// columns per rotation in four 16-bit lanes. The first legal kick wins.
fn all_t(b: &Board, mut emit: impl FnMut(Piece, bool)) {
    // All orientations reach the last fully empty band by strafing at
    // spawn, then descending. Callers use ordinary search near the top.
    let top = BOARD_HEIGHT - super::scoring::stack(&b.rows[SKY..]).len() - 2;
    debug_assert!(top > SKY);
    // Two padded rows at both ends keep the largest kick in bounds.
    const N: usize = BOARD_HEIGHT - SKY + 6;
    let mut valid = [0u64; N];
    let mut seen = [0u64; N];
    let mut done = [0u64; N];
    let mut turned = [0u64; N];
    for y in top..BOARD_HEIGHT {
        let up = FULL ^ b.rows[y - 1];
        let mid = FULL ^ b.rows[y];
        let down = b.rows.get(y + 1).map_or(0, |r| FULL ^ r);
        let left = mid & (mid << 1);
        let right = mid & (mid >> 1);
        let poses = [
            up & left & right,
            up & right & down,
            down & left & right,
            up & left & down,
        ];
        valid[y - top + 2] = u64::from(poses[0])
            | (u64::from(poses[1]) << 16)
            | (u64::from(poses[2]) << 32)
            | (u64::from(poses[3]) << 48);
    }
    // A kick above this band is legal. It must preempt later kicks,
    // even though every pivot up there was already reachable.
    let open = valid[2];
    valid[..2].fill(open);
    seen[..3].fill(open);
    // Visit a height again only if a downward step or kick has
    // reached more pivots there. Extra turn evidence needs no revisit.
    let mut todo = 1u32 << 2;
    while todo != 0 {
        let i = todo.trailing_zeros() as usize;
        todo &= todo - 1;
        let mut reach = seen[i];
        loop {
            let more = ((reach << 1) | (reach >> 1)) & valid[i] & !reach;
            if more == 0 {
                break;
            }
            reach |= more;
        }
        let work = reach & !done[i];
        seen[i] = reach;
        done[i] = reach;
        let lower = work & valid[i + 1] & !seen[i + 1];
        if lower != 0 {
            seen[i + 1] |= lower;
            todo |= 1 << (i + 1);
        }
        for (from, tests) in crate::pieces::KICKS.iter().enumerate() {
            let src = (work >> (16 * from)) & FULL as u64;
            if src == 0 {
                continue;
            }
            for (to, offsets) in tests.iter().enumerate() {
                let mut remain = src;
                let shift = 16 * to;
                for &(dx, dy) in *offsets {
                    let j = (i as i32 - dy) as usize;
                    // Shift to candidate pivots, then shift successful
                    // bits back to remove their sources from later tests.
                    // All T kicks move at most one column sideways.
                    let ok = (((remain << 1) >> (1 - dx)) << shift) & valid[j];
                    if ok == 0 {
                        continue;
                    }
                    if ok & !seen[j] != 0 {
                        seen[j] |= ok;
                        todo |= 1 << j;
                    }
                    turned[j] |= ok;
                    remain &= !(((ok >> shift) << 1) >> (1 + dx));
                    if remain == 0 {
                        break;
                    }
                }
            }
        }
    }
    // A rotation can reach a pose already found through a slide. Wait
    // until the search has collected all such edges before awarding spins.
    for y in top..BOARD_HEIGHT {
        let i = y - top + 2;
        let mut poses = seen[i] & !valid[i + 1];
        while poses != 0 {
            let p = poses.trailing_zeros() as usize;
            poses &= poses - 1;
            let piece = Piece::new(Kind::T, (p % 16) as i32, y as i32).with_rotation(p / 16);
            emit(piece, turned[i] & (1 << p) != 0 && corners(b, piece) >= 3);
        }
    }
}

#[test]
fn parallel_t_moves_match_the_full_graph() {
    let mut seed = 0xdea23u32;
    let mut pick = |max: u32| {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        seed % max
    };
    let mut total = 0;
    let mut spins = 0;
    let mut triples = 0;
    let n = std::env::var("SPIN_N").map_or(2000, |v| v.parse().unwrap());
    for rep in 0..n {
        let mut board = Board::new();
        let height = pick(18) as usize;
        let risen = pick(18 - height as u32) as i32;
        let piece = if pick(2) == 0 {
            Piece::spawn(Kind::T)
        } else {
            Piece::held(Kind::T)
        };
        for row in &mut board.rows[BOARD_HEIGHT - height..] {
            let bits = pick(FULL);
            *row = match rep % 6 {
                0 => bits,
                1 => bits & pick(FULL),
                2 => FULL ^ (1 << pick(10)),
                3 => (bits | pick(FULL)) & !(1 << pick(10)),
                4 => FULL & !(7 << pick(8)),
                _ => bits & pick(FULL) & pick(FULL),
            };
        }
        if rep % 11 == 0 && height >= 3 {
            let x = 1 + pick(8);
            let y = BOARD_HEIGHT - height;
            board.rows[y] = FULL ^ (1 << x);
            board.rows[y + 1] = FULL ^ (3 << (x - pick(2)));
            board.rows[y + 2] = board.rows[y];
        }
        if rep % 13 == 0 && height >= 5 {
            let x = 1 + pick(7);
            let y = BOARD_HEIGHT - height;
            let mut setup = [
                (2 << x) - 1,
                (1 << x) - 1,
                FULL ^ (1 << x),
                FULL ^ (3 << x),
                FULL ^ (1 << x),
            ];
            if rep % 2 == 0 {
                for row in &mut setup {
                    *row = row.reverse_bits() >> 22;
                }
            }
            board.rows[y..y + 5].copy_from_slice(&setup);
        }
        let mut a = Vec::new();
        let mut b = Vec::new();
        visit(&board, piece, risen, Mode::Exact, false, |p, s| {
            a.push((p.x, p.y, p.rotation, s))
        });
        visit(&board, piece, risen, Mode::FullT, false, |p, s| {
            b.push((p.x, p.y, p.rotation, s));
            if s {
                spins += 1;
                let mut copy = board;
                assert!(copy.lock_piece(&p));
                if copy.clear_lines().cleared_lines == 3 {
                    triples += 1;
                }
            }
        });
        a.sort_unstable();
        b.sort_unstable();
        assert_eq!(
            a, b,
            "rep {rep} at {piece:?} risen {risen} on {:?}",
            board.rows
        );
        total += a.len();
    }
    assert!(n < 2000 || triples > 0);
    println!("verified {n} boards {total} placements with {spins} spins and {triples} triples");
}
