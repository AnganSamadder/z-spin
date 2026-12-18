use super::super::{open_sky, visit, Mode};
use super::{Board, Kind, Piece, BOARD_HEIGHT, SKY};

fn landings(b: &Board, p: Piece, rise: i32, mode: Mode) -> Vec<Piece> {
    let mut found = Vec::new();
    visit(b, p, rise, mode, false, |q, _| found.push(q));
    found
}

#[test]
fn slides_and_kicked_turns_can_reach_under_a_ledge() {
    let mut b = Board::new();
    b.rows[37] = 1;
    // Descend beside the ledge and slide left once.
    let tuck = Piece::new(Kind::O, 0, 38);
    for mode in [Mode::Exact, Mode::Footprints] {
        assert!(landings(&b, Piece::held(Kind::O), 5, mode).contains(&tuck));
    }

    // Descend two columns to the right, slide twice under the roof,
    // then kick up and left off the floor.
    b.rows[37] = 2;
    let turn = Piece::new(Kind::T, 0, 38).with_rotation(1);
    assert_eq!(
        Piece::new(Kind::T, 1, 39).try_rotate_clockwise(&b),
        Some(turn)
    );
    for mode in [Mode::Exact, Mode::Footprints] {
        assert!(landings(&b, Piece::spawn(Kind::T), 0, mode).contains(&turn));
    }
}

#[test]
fn a_later_fitting_kick_is_illegal_when_an_earlier_one_succeeds() {
    let mut b = Board::new();
    b.rows[37..].copy_from_slice(&[4, 1, 0]);
    let from = Piece::new(Kind::J, 1, 36);
    let tempting = from.with_rotation(3).moved(0, 2);
    assert!(b.can_place_piece(&tempting));
    assert!(!b.can_place_piece(&tempting.moved(0, 1)));
    assert_eq!(
        from.try_rotate_counter_clockwise(&b),
        Some(from.with_rotation(3))
    );
    for mode in [Mode::Exact, Mode::Footprints] {
        assert!(!landings(&b, Piece::held(Kind::J), 7, mode).contains(&tempting));
    }
}

#[test]
fn half_turns_can_reach_only_the_alternate_pivot_for_the_same_cells() {
    for (kind, rows, from, to, other) in [
        (Kind::I, [0, 0, 1, 16], (2, 38, 0), (1, 38, 2), (1, 39, 0)),
        (Kind::S, [2, 0, 1, 0], (2, 37, 1), (1, 37, 3), (0, 37, 1)),
        (Kind::Z, [1, 0, 2, 0], (2, 38, 1), (1, 37, 3), (0, 37, 1)),
    ] {
        let mut b = Board::new();
        b.rows[36..].copy_from_slice(&rows);
        let piece = |(x, y, r)| Piece::new(kind, x, y).with_rotation(r);
        assert_eq!(piece(from).try_rotate_180(&b), Some(piece(to)));
        assert_eq!(occupied(piece(to)), occupied(piece(other)));
        for mode in [Mode::Exact, Mode::Footprints] {
            let poses = landings(&b, Piece::spawn(kind), 0, mode);
            assert!(poses.contains(&piece(to)));
            assert!(!poses.contains(&piece(other)));
        }
    }
}

fn occupied(p: Piece) -> [u32; BOARD_HEIGHT] {
    let mut b = Board::new();
    assert!(b.lock_piece(&p));
    b.rows
}

#[test]
fn match_exact_from_each_actual_spawn_through_the_clear_sky_boundary() {
    for (rise, space) in [(0, 3), (3, 2), (5, 1), (7, 0), (17, 0), (18, 1), (19, 0)] {
        let mut b = Board::new();
        if SKY + rise + space < 37 {
            b.rows[37..].copy_from_slice(&[4, 1, 16]);
        }
        b.rows[SKY + rise + space] = 1 << 3;
        for id in 0..7 {
            let kind = Kind::from_i32(id).unwrap();
            for start in [Piece::spawn(kind), Piece::held(kind)] {
                let rise = rise as i32;
                let exact = landings(&b, start, rise, Mode::Exact);
                let fast = landings(&b, start, rise, Mode::Footprints);
                assert!(fast.iter().all(|p| exact.contains(p)));
                let keys = |poses: &[Piece]| {
                    let mut v: Vec<_> = poses.iter().copied().map(occupied).collect();
                    v.sort_unstable();
                    v.dedup();
                    v
                };
                assert_eq!(keys(&exact), keys(&fast), "{start:?}, rise {rise}");
                if open_sky(&b, start, rise, Mode::Footprints) {
                    assert_eq!(keys(&fast).len(), fast.len());
                }
            }
        }
    }
}

#[test]
fn masks_match_each_single_blocker_and_the_floor() {
    use super::{poses, BASE, BOARD_WIDTH};
    // Each cell can only rule out poses. Check it independently at every
    // position, including walls and the first visible row.
    for cell in 0..(BOARD_HEIGHT - SKY) * BOARD_WIDTH {
        let mut b = Board::new();
        b.rows[SKY + cell / BOARD_WIDTH] = 1 << (cell % BOARD_WIDTH);
        for id in 0..7 {
            let kind = Kind::from_i32(id).unwrap();
            let (fits, covered) = poses(&b, kind);
            let mut under = false;
            for (r, row) in fits.iter().enumerate() {
                if kind == Kind::O && r != 0 {
                    assert_eq!(*row, [0; BOARD_WIDTH + 1]);
                    continue;
                }
                for (x, &mask) in row.iter().enumerate() {
                    let mut expected = 0;
                    let mut blocked = false;
                    for y in BASE..BOARD_HEIGHT as i32 {
                        let p = Piece::new(kind, x as i32 - 1, y).with_rotation(r);
                        if b.can_place_piece(&p) {
                            expected |= 1 << (y - BASE);
                            under |= blocked;
                        } else {
                            blocked = true;
                        }
                    }
                    assert_eq!(mask, expected, "cell {cell}, {kind:?} r{r} slot {x}");
                }
            }
            assert_eq!(covered, under, "cell {cell}, {kind:?}");
        }
    }
}

#[test]
fn rescue_screen_includes_every_resting_pose_in_sealed_and_open_fields() {
    use super::{any_resting, BASE, BOARD_WIDTH};
    let mut seed: u32 = 0xa16f_e913;
    let mut board = Board::new();
    for n in 0..96 {
        for row in &mut board.rows[SKY..] {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            *row = match n % 4 {
                0 => seed,
                1 => seed & (seed >> 10),
                2 => seed | (seed >> 10),
                _ => seed & (seed >> 10) & (seed >> 20),
            } & 1023;
        }
        for id in 0..7 {
            let kind = Kind::from_i32(id).unwrap();
            let mut actual = Vec::new();
            assert!(!any_resting(&board, kind, |p| {
                actual.push(p);
                false
            }));
            let mut expected = Vec::new();
            for r in 0..if kind == Kind::O { 1 } else { 4 } {
                for x in -1..BOARD_WIDTH as i32 {
                    for y in BASE..BOARD_HEIGHT as i32 {
                        let p = Piece::new(kind, x, y).with_rotation(r);
                        if board.can_place_piece(&p) && !board.can_place_piece(&p.moved(0, 1)) {
                            expected.push(p);
                        }
                    }
                }
            }
            assert_eq!(actual, expected, "field {n}, {kind:?}");
            assert_eq!(any_resting(&board, kind, |_| true), !expected.is_empty());
        }
    }
}
