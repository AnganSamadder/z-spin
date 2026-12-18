use super::*;

#[test]
fn final_entries_match_the_movement_graph_in_every_column() {
    for kind in draws(ALL) {
        for tile in &TILES[kind as usize] {
            for x in 0..10 {
                if tile.starts & (1 << x) == 0 {
                    continue;
                }
                let gaps = tile.bits << x;
                let height = (64 - gaps.leading_zeros() as usize).div_ceil(10);
                let mut board = Board::new();
                for (i, row) in board.rows[BOARD_HEIGHT - height..].iter_mut().enumerate() {
                    *row = FULL ^ ((gaps >> (10 * i)) & ROW) as u32;
                }
                let p = Position::new(board, Piece::spawn(kind), &[]).unwrap();
                let clear = pc::solve(&p, 1, 10, || false);
                assert_ne!(clear.status, pc::Status::Interrupted);
                let expected = if clear.path.is_empty() {
                    0
                } else {
                    1 << kind as u8
                };
                assert_eq!(
                    final_kind(gaps),
                    expected,
                    "{kind:?} at {x}, gaps {gaps:#x}"
                );
            }
        }
    }
}

// Enumerate ordered suffixes literally, including both possible
// hold choices at each step. A draw sequence scores at most once.
#[test]
fn factored_counts_match_explicit_pairs_and_triples() {
    fn wins(gaps: u64, queue: &[Kind], held: Kind) -> bool {
        let (&active, rest) = queue.split_first().unwrap();
        if rest.is_empty() {
            return final_kind(gaps) & ((1 << active as u8) | (1 << held as u8)) != 0;
        }
        let mut win = false;
        for (kind, next) in [(active, held), (held, active)] {
            tiles(gaps, kind, |g| win = win || wins(g, rest, next));
        }
        win
    }
    for gaps in [
        3 | (63u64 << 10),
        15 | (15 << 10),
        63 | (63 << 10),
        15 | (255 << 10),
    ] {
        let three = gaps.count_ones() == 12;
        let mut never = || false;
        let mut fits = Fits::new(three, &mut never);
        for held in draws(ALL) {
            for bag in [ALL, ALL ^ 2, 1] {
                let mut expected = [0; 7];
                for a in draws(bag) {
                    let next = after(bag, a);
                    for b in draws(next) {
                        if three {
                            for c in draws(after(next, b)) {
                                expected[a as usize] += u16::from(wins(gaps, &[a, b, c], held));
                            }
                        } else {
                            expected[a as usize] += u16::from(wins(gaps, &[a, b], held));
                        }
                    }
                }
                let masks = fits.outcomes(gaps, &[], held, bag);
                let actual = if three {
                    masks.map(|mask| mask.count_ones() as u16)
                } else {
                    std::array::from_fn(|i| ((masks[0] >> (8 * i)) as u8).count_ones() as u16)
                };
                assert_eq!(actual, expected, "gaps {gaps:#x}, held {held:?}, bag {bag}");
            }
        }
    }
}

fn test_position() -> (Position, Node) {
    let piece = Piece::spawn(Kind::S);
    let mut p = Position::new(Board::new(), piece, &[6, 0, 5, 2, 6]).unwrap();
    p.hold = Some(Kind::T);
    p.sprint_turn = Some(91);
    p.bag = ALL;
    let mut board = Board::new();
    board.rows[BOARD_HEIGHT - 5..].copy_from_slice(&[31, 31, 31, 31, 63]);
    let n = Node {
        rows: compact(&board),
        hold: p.hold,
        index: 3,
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
    (p, n)
}

#[test]
fn a_deadline_during_the_prefix_does_not_commit_partial_scores() {
    let (p, n) = test_position();
    let mut beam = [n; 2];
    let mut stats = Stats::default();
    let mut checks = 0;
    rank(&p, &mut beam, 3, true, &mut stats, || {
        checks += 1;
        checks > 1
    });
    assert!(stats.interrupted && !stats.forecast && stats.expanded > 0);
    assert!(beam.iter().all(|n| n.cost == 17 && n.reward == 0));
}

// At the second reveal only the first two continuations are interchangeable.
// The first move can still choose a different reply after either first draw.
#[test]
fn a_reply_cannot_depend_on_a_later_reveal() {
    let (_, node) = test_position();
    let mut beam = [node; 4];
    let choice = |x| Action {
        piece: Piece::new(Kind::O, x, 37),
        swap: false,
        lines: 0,
        spin: false,
    };
    beam[0].line = node.line.with(1, choice(1)).with(2, choice(1));
    beam[1].line = node.line.with(1, choice(1)).with(2, choice(2));
    beam[2].line = node.line.with(1, choice(3));
    beam[3].line = node.line.with(0, choice(4));
    let mut scores = [
        vec![4, 0, 0, 3, 0, 0],
        vec![0, 4, 0, 0, 3, 0],
        vec![0, 0, 5, 4, 4, 4],
        vec![5; 6],
    ];
    replies(&beam, &mut scores, &[2, 3]);
    // max(8, 5) + max(6, 12). Picking the second move with
    // knowledge of both draws would incorrectly score 25.
    assert_eq!(scores, [vec![20], vec![], vec![], vec![30]]);
}

// After lock 89 three pieces remain in the old bag. Each order must
// lead to a fresh bag with seven possible first and six second draws.
#[test]
fn the_old_bag_is_exhausted_before_a_fresh_draw() {
    let gaps = ROW | (ROW << 10) | (15 << 20);
    let held = Kind::O;
    let mut never = || false;
    let mut fits = Fits::new(true, &mut never);
    let mut actual = vec![0; 6 * 7 * 6];
    fits.cover(gaps, held, 7, &mut [held; 3], 0, &mut actual);
    let mut expected = Vec::new();
    for a in draws(7) {
        for b in draws(after(7, a)) {
            let c = draws(after(after(7, a), b)).next().unwrap();
            let masks = fits.outcomes(gaps, &[a, b, c], held, ALL);
            for first in draws(ALL) {
                for second in draws(after(ALL, first)) {
                    let mask = masks[first as usize] >> (8 * second as u8);
                    expected.push((mask as u8).count_ones() as u16);
                }
            }
        }
    }
    assert!(expected.iter().any(|&hits| hits > 0));
    assert_eq!(actual, expected);
}

#[test]
fn sprint_avoids_sealing_the_four_cells_on_2500360() {
    let mut field = Board::new();
    field.rows[BOARD_HEIGHT - 4..].copy_from_slice(&[24, 62, 31, 63]);
    let mut p = Position::new(field, Piece::spawn(Kind::I), &[1, 6, 4, 5, 4]).unwrap();
    p.sprint_turn = Some(92);
    p.hold = Some(Kind::S);
    p.bag = 111;
    let o = Options {
        style: Style::Finesse,
        ..Options::default()
    };
    let best = p.search(&o, || false);
    assert!(!best.stats.interrupted);
    assert!(best.action.swap);
    assert_eq!(best.action.piece, Piece::new(Kind::S, 2, 36));
}

#[test]
fn sprint_legal_forecast_counts_the_same_pairs_as_separate_searches() {
    let (_, mut n) = test_position();
    n.index = 2;
    let field = n.field();
    let mut successes = 0;
    let mut truncated = 0;
    let bag = ALL ^ (1 << Kind::Z as u8);
    for queue in [
        [Kind::I, Kind::I, Kind::I, Kind::I],
        [Kind::O, Kind::T, Kind::J, Kind::S],
        [Kind::L, Kind::J, Kind::L, Kind::Z],
    ] {
        let mut never = || false;
        let mut fits = Fits::new(false, &mut never);
        fits.prefix.resize(1 << PAIR_BITS, (0, 0));
        for held in draws(ALL) {
            // Compare the ordinary bounded result to the complete search.
            // Several holds can use the entire budget in an open well.
            let mut unlimited_time = || false;
            let mut limited = Fits::new(false, &mut unlimited_time);
            limited.prefix.resize(1 << PAIR_BITS, (0, 0));
            limited.cap = LIMIT;
            let bounded = limited.reachable(strip(&n, 6).unwrap(), &queue, held, bag);
            assert!(limited.work <= LIMIT);
            fits.work = 0;
            fits.cap = 100_000;
            let mask = fits.reachable(strip(&n, 6).unwrap(), &queue, held, bag);
            assert!(fits.work < fits.cap);
            let mut expected = 0u64;
            for a in draws(bag) {
                for b in draws(after(bag, a)) {
                    let mut trial = Position::new(
                        field,
                        Piece::spawn(queue[0]),
                        &[
                            queue[1] as u8,
                            queue[2] as u8,
                            queue[3] as u8,
                            a as u8,
                            b as u8,
                        ],
                    )
                    .unwrap();
                    trial.hold = Some(held);
                    trial.sprint_turn = Some(94);
                    let outcome = pc::solve_from(&trial, 6, 6, 100_000, || false);
                    assert_ne!(outcome.status, pc::Status::Interrupted);
                    if !outcome.path.is_empty() {
                        successes += 1;
                        expected |= 1u64 << (8 * a as u8 + b as u8);
                    }
                }
            }
            assert_eq!(mask, expected, "{queue:?} reserve {held:?}");
            if limited.work == LIMIT {
                truncated += 1;
                assert_eq!(bounded & !expected, 0);
            } else {
                assert_eq!(bounded, expected);
            }
        }
    }
    assert!(successes > 0 && successes < 630);
    assert!(truncated > 0 && truncated < 21);
}

#[test]
fn an_interruption_during_the_entry_check_keeps_the_previous_frontier() {
    let (mut p, mut n) = test_position();
    p.sprint_turn = Some(92);
    p.bag = 111;
    n.index = 2;
    let mut beam = [n; 4];
    let mut stats = Stats::default();
    let mut calls = 0;
    rank(&p, &mut beam, 2, true, &mut stats, || {
        calls += 1;
        calls >= 2
    });
    assert!(stats.interrupted && stats.expanded > 0 && !stats.forecast);
    assert!(beam.iter().all(|row| row.cost == 17 && row.reward == 0));
}
