use super::*;
use std::collections::BTreeSet;

// Cross-check the packed geometry against normal collision and clear code.
// Compare all supported placements, including those under overhangs.
#[test]
fn strips_match_the_board_at_both_walls_and_through_line_shifts() {
    for rows in [
        &[0][..],
        &[0, 0, 0, 0],
        &[1020, 960],
        &[0, 1019, 991, 991, 991, 991],
        &[0, 20, 507, 20, 1020],
        &[0, 383, 639, 127, 127, 511],
    ] {
        let top = BOARD_HEIGHT - rows.len();
        let mut board = Board::new();
        board.rows[top..].copy_from_slice(rows);
        let gaps = |rows: &[u32]| {
            rows.iter()
                .rev()
                .fold(0, |b, r| b << 10 | u64::from(FULL ^ r))
        };
        for kind in draws(ALL) {
            let mut expected = BTreeSet::new();
            for x in -1..=9 {
                for y in (top as i32 - 2)..BOARD_HEIGHT as i32 {
                    for rotation in 0..4 {
                        let p = Piece::new(kind, x, y).with_rotation(rotation);
                        let mut after = board;
                        if board.can_place_piece(&p.moved(0, 1))
                            || !after.lock_piece(&p)
                            || after.rows[..top].iter().any(|&r| r != 0)
                        {
                            continue;
                        }
                        let n = after.clear_lines().cleared_lines;
                        expected.insert(gaps(&after.rows[top + n..]));
                    }
                }
            }
            let mut actual = BTreeSet::new();
            tiles(gaps(rows), kind, |next| {
                actual.insert(next);
            });
            assert_eq!(actual, expected, "{kind:?} at {rows:?}");
        }
    }
}

#[test]
fn one_tile_cannot_wrap_and_a_last_bag_piece_refills_the_next_draw() {
    assert_eq!(last((1 << 9) | (7 << 10)), 0);
    assert_eq!(last(15 << 6), 1 << Kind::I as u8);
    let two = 3 | (63 << 10); // Only O and I can fill these eight gaps.
    let bag = 1 << Kind::I as u8;
    assert_eq!(pairs(two, Kind::O, bag), u64::from(ALL));
    assert_eq!(pairs(two, Kind::T, bag), 1 << Kind::O as u8);
    assert_eq!(pairs(two, Kind::T, bag | 1 << Kind::O as u8), 2 | (1 << 8));
}

#[test]
fn incomplete_forecasts_leave_the_completed_layer_untouched() {
    let mut b = Board::new();
    b.rows[39] = 255;
    let piece = Piece::spawn(Kind::I);
    let mut p = Position::new(b, piece, &[0]).unwrap();
    p.hold = Some(Kind::O);
    b.rows[38..].fill(1020);
    let n = Node {
        rows: compact(&b),
        hold: p.hold,
        index: 2,
        gray: 0,
        chain: p.chain,
        cost: 17,
        reward: 0,
        line: Line::default().with(
            0,
            Action {
                piece,
                swap: false,
                lines: 0,
                spin: false,
            },
        ),
    };
    let mut beam = [n, n];
    let mut stats = Stats::default();
    let mut ticks = 0;
    rank(&p, &mut beam, 2, false, &mut stats, || {
        ticks += 1;
        ticks > 1
    });
    assert!(stats.interrupted && !stats.forecast && stats.expanded > 0);
    assert!(beam.iter().all(|n| n.cost == 17 && n.reward == 0));
    rank(&p, &mut beam, 2, false, &mut Stats::default(), || false);
    assert!(beam.iter().all(|n| n.cost < 17 && n.reward > 0));
}

// Compare suffix unions against explicit sequences and both hold choices.
// A sequence with many tilings must still contribute only one hit.
#[test]
fn forecast_counts_distinct_draws_across_a_refill() {
    fn fits(gaps: u64, queue: &[Kind], held: Kind) -> bool {
        let Some((&current, rest)) = queue.split_first() else {
            return gaps == 0;
        };
        let mut won = false;
        for (kind, next) in [(current, held), (held, current)] {
            tiles(gaps, kind, |field| won = won || fits(field, rest, next));
        }
        won
    }
    fn count(gaps: u64, queue: &mut Vec<Kind>, held: Kind, bag: u8, missing: usize) -> i32 {
        if missing == 0 {
            return i32::from(fits(gaps, queue, held));
        }
        let mut wins = 0;
        for kind in draws(bag) {
            queue.push(kind);
            let remaining = bag & !(1 << kind as u8);
            let next = if remaining == 0 { ALL } else { remaining };
            wins += count(gaps, queue, held, next, missing - 1);
            queue.pop();
        }
        wins
    }
    let gaps = 255 | (255 << 10);
    for missing in 1..=4 {
        for bag in [1, 6, 115] {
            let mut queue = [Kind::O, Kind::I, Kind::L][..4 - missing].to_vec();
            for held in draws(ALL) {
                let expected = count(gaps, &mut queue, held, bag, missing);
                let actual = chances(gaps, &queue, held, bag, missing, &mut 0);
                assert_eq!(actual, expected, "{missing} {bag} {held:?}");
            }
        }
    }
}

#[test]
fn a_capped_geometric_search_does_not_disprove_a_clear() {
    use Kind::*;
    let rows = [0, 0, 63];
    let queue = [I, O, I, I, I, T];
    let gaps = ROW | (ROW << 10) | ((ROW ^ 63) << 20);
    assert_eq!(suffix(gaps, &queue[..5], J, 1 << T as u8), (0, LIMIT));
    assert!(!impossible(&rows, &queue, J));
}

// Any matrix is a union of single-entry matrices. Each legal second
// draw must be covered exactly in a fresh bag and within the same bag.
#[test]
fn packed_hold_covers_every_draw_and_reserved_piece() {
    for bag in 1..=ALL {
        for held in draws(ALL) {
            for a in 0..7 {
                for b in 0..7 {
                    let entry = 1_u64 << (8 * a + b);
                    let mut expected = 0;
                    for first in draws(bag) {
                        for second in draws(after(bag, first)) {
                            let allowed = [
                                (first, second),
                                (first, held),
                                (held, first),
                                (held, second),
                            ];
                            if allowed.iter().any(|&(x, y)| (x as u8, y as u8) == (a, b)) {
                                expected |= 1_u64 << (8 * first as u8 + second as u8);
                            }
                        }
                    }
                    assert_eq!(with_hold(entry, held, bag), expected);
                }
            }
        }
    }
}

#[test]
fn any_subset_of_completed_rows_can_collapse() {
    // Six rows, all blank-row combinations, every choice of a single
    // nonzero ten-bit pattern. Offset each retained row to check order.
    for mask in 0..64 {
        for pattern in 1..=ROW {
            let mut src = 0;
            let mut dest = 0;
            for r in 0..6 {
                if mask & (1 << r) == 0 {
                    src <<= 10;
                } else {
                    let b = (pattern + r - 1) % ROW + 1;
                    src = src << 10 | b;
                    dest = dest << 10 | b;
                }
            }
            assert_eq!(pack_rows(src), dest);
        }
    }
}
