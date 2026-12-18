use super::*;

fn start(queue: &[u8]) -> Position {
    let first = Kind::from_i32(queue[0] as i32).unwrap();
    Position::new(Board::new(), Piece::spawn(first), &queue[1..]).unwrap()
}

fn standard(position: &Position, style: Style) -> Plan {
    position.search(
        &Options {
            style,
            ..Options::default()
        },
        || false,
    )
}

#[test]
fn insert_keeps_distinct_futures_and_appends_a_cheaper_duplicate_after_equal_costs() {
    let mut rows = [0; VISIBLE_HEIGHT];
    rows[4..].fill((FULL ^ 1) as u16);
    let original = Node {
        rows,
        hold: None,
        index: 1,
        gray: 16,
        chain: Chain::default(),
        reward: 0,
        cost: 20,
        line: Line::default().with(
            0,
            Action {
                piece: Piece::spawn(Kind::I),
                swap: false,
                lines: 0,
                spin: false,
            },
        ),
    };
    let mut other = original;
    other.rows[0] = 4;
    other.cost = 10;
    let mut chain = other;
    chain.chain.b2b = true;
    let mut cheaper = original;
    cheaper.line = cheaper.line.with(
        0,
        Action {
            swap: true,
            ..cheaper.line.at(0)
        },
    );
    cheaper.cost = 10;
    let tie = Node {
        cost: 10,
        ..original
    };
    // Saturating the filter forces all candidates down the collision path.
    for bits in [0, u64::MAX] {
        let mut seen = [bits; 256];
        let mut beam = Vec::new();
        for n in [original, other, chain, cheaper, tie] {
            insert(&mut beam, &mut seen, n, 3);
        }
        // A late adjustment can make a finalist miss the cutoff.
        for cost in [10, 20] {
            insert(
                &mut beam,
                &mut seen,
                Node {
                    index: 2,
                    cost,
                    ..other
                },
                3,
            );
        }
        assert_eq!(beam.len(), 3);
        assert_eq!(beam[0].rows, other.rows);
        assert!(!beam[0].chain.b2b);
        assert!(beam[1].chain.b2b);
        assert!(beam[2].line.at(0).swap);
        assert_eq!(beam[2].cost, 10);
    }
}

#[test]
fn sees_exactly_the_public_queue_and_never_assumes_an_empty_hold_reveal() {
    for len in 1..=6 {
        let mut p = start(&[0, 1, 2, 3, 4, 6][..len]);
        let result = standard(&p, Style::Survival);
        assert_eq!(result.depth, len.saturating_sub(1).max(1));
        if len == 1 {
            assert!(!result.action.swap);
        }
        p.hold = Some(Kind::J);
        assert_eq!(standard(&p, Style::Survival).depth, len);
    }
}

#[test]
fn rejects_hidden_cells_before_simulating_a_clear() {
    let mut p = start(&[2]);
    p.field.rows[20] = 1023 ^ (7 << 3);
    p.field.rows[21] = 1023 ^ 1;
    let result = standard(&p, Style::Survival);
    assert_eq!(result.depth, 0);
    assert!(result.stats.hidden > 0);
}

#[test]
fn visible_seven_row_warning_saves_the_study_position() {
    let mut p = start(&[0, 2, 5, 6, 1, 4]);
    p.hold = Some(Kind::S);
    p.field.rows[27..30].copy_from_slice(&[24, 31, 319]);
    for (y, hole) in [7, 6, 8, 9, 0, 7, 8, 9, 3, 2].into_iter().enumerate() {
        p.field.rows[30 + y] = 1023 ^ (1 << hole);
    }
    p.gray = 10;
    p.wave = Some((1, 7));
    let result = standard(&p, Style::Survival);
    assert!(result.depth > 0);
    assert!(result.stats.pressure > 0);
    let (next, _, _) = placed(&p.field, result.action.piece, p.gray, 0).unwrap();
    let after = Kind::T;
    assert!(fits(&next, Piece::spawn(after), 7));
}

#[test]
fn spin_lab_requires_a_real_last_rotation_and_three_rows() {
    let mut p = start(&[2, 5, 6, 4, 3, 1]);
    p.field.rows[30..].copy_from_slice(&[63, 63, 63, 63, 63, 127, 63, 959, 831, 959]);
    let result = standard(&p, Style::Spin);
    assert_eq!(
        result.action.piece,
        Piece::new(Kind::T, 6, 38).with_rotation(1)
    );
    assert_eq!(result.action.lines, 3);
    assert!(result.action.spin);
    assert!(!result.action.swap);
}

#[test]
fn twist_builds_a_public_slot_and_distinguishes_a_stationary_turn() {
    // Free play 1510002, locks 18–19. L closes the roof over a held Z.
    let mut p = start(&[Kind::Z as u8]);
    let target = Piece::new(Kind::Z, 4, 38).with_rotation(2);
    p.field.rows[36..].copy_from_slice(&[6, 6, 903, 975]);
    assert!(p.field.can_place_piece(&target.moved(0, -1)));
    assert_eq!(prepare::twist(&p.field, Some(Kind::Z), &[Kind::T]), 0);
    p.field.rows[36..].copy_from_slice(&[38, 38, 999, 975]);
    assert!(prepare::twist(&p.field, Some(Kind::Z), &[Kind::T]) > 0);
    assert_eq!(prepare::twist(&p.field, None, &[Kind::T, Kind::O]), 0);
    assert_eq!(prepare::twist(&p.field, Some(Kind::Z), &[]), 0);

    let entered = standard(&p, Style::Twist);
    assert_eq!(entered.action.lines, 2);
    assert!(!entered.action.spin);
    assert!(wedged(&p.field, entered.action.piece));
    // A manual request can begin in the same cells at either pivot.
    // A stationary drop only preserves an actual preceding rotation.
    for piece in [target, finesse::canonical(target)] {
        p.active = piece;
        p.rotated = false;
        let still = standard(&p, Style::Twist);
        p.rotated = true;
        let turned = standard(&p, Style::Twist);
        assert_eq!(still.action, turned.action);
        assert!(turned.cost < still.cost);
        assert_eq!(entered.cost, turned.cost);
    }
}

#[test]
fn twist_digs_inside_its_normal_budget_before_a_visible_rise() {
    let mut p = start(&[4, 2, 6, 3, 5, 0]);
    p.wave = Some((3, 5));
    let twist = standard(&p, Style::Twist);
    let dig = standard(&p, Style::Survival);
    assert_eq!(twist.action, dig.action);
    assert_eq!(twist.width, dig.width);
    assert_eq!(twist.cost, dig.cost);
}

#[test]
fn interrupted_work_preserves_the_last_completed_layer() {
    let p = start(&[0, 1, 2, 3, 4, 5]);
    let mut options = Options {
        depth: 1,
        forecast: false,
        ..Options::default()
    };
    let shallow = p.search(&options, || false);
    options.depth = 6;
    let stopped = p.search(&options, || true);
    assert!(stopped.stats.interrupted);
    assert_eq!(stopped.depth, 1);
    assert_eq!(stopped.action, shallow.action);
}

#[test]
fn same_public_state_same_action_across_repeated_searches() {
    let mut p = start(&[4, 1, 2, 3, 5, 0]);
    p.hold = Some(Kind::L);
    p.bag = 0b0100000;
    let first = standard(&p, Style::Survival);
    let second = standard(&p, Style::Survival);
    assert_eq!(first.action, second.action);
    assert_eq!(first.depth, 6);
    assert!(first.stats.forecast);
    assert_eq!(first.stats.expanded, second.stats.expanded);
}

#[test]
fn wire_rejects_bad_rows_poses_garbage_and_envelopes_without_panicking() {
    let mut field = [0u16; 40];
    let mut garbage = [0u16; 40];
    let queue = [2u8, 1, 3, 4, 0, 6];
    let valid = [1, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 6, 3, 0, 1];
    let run = |b: &[u16], g: &[u16], q: &[u8], a: &[i32]| wire::plan(b, g, q, a, 0.0);
    let good = run(&field, &garbage, &queue, &valid);
    assert_eq!(good[0], 1);
    assert_eq!(good[1], 3);
    assert!(good.len() >= 16);
    assert!(run(&field[..20], &garbage, &queue, &valid).is_empty());
    assert!(run(&field, &garbage, &[], &valid).is_empty());
    assert!(run(&field, &garbage, &[3, 7], &valid).is_empty());
    assert!(run(&field, &garbage, &queue, &valid[..7]).is_empty());
    for (index, bad) in [
        (0, 0),
        (1, i32::MAX),
        (2, i32::MIN),
        (3, 4),
        (4, 7),
        (5, 2),
        (6, -1),
        (7, 128),
        (8, -1),
        (9, 2),
        (10, -1),
        (11, 1),
        (12, 8),
        (13, 99),
        (14, 0),
        (15, 0),
        (16, -1),
        (17, -1),
    ] {
        let mut invalid = valid;
        invalid[index] = bad;
        assert!(
            run(&field, &garbage, &queue, &invalid).is_empty(),
            "parameter {index}"
        );
    }
    field[39] = 1024;
    assert!(run(&field, &garbage, &queue, &valid).is_empty());
    field[39] = 1022;
    garbage[39] = 1021;
    assert!(run(&field, &garbage, &queue, &valid).is_empty());
    garbage[39] = 1022;
    assert!(!run(&field, &garbage, &queue, &valid).is_empty());
}

#[test]
fn malformed_requests_cannot_set_unbounded_time_or_search_work() {
    let args = [1, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 6, 3, 0, 1];
    for budget in [f64::NAN, f64::INFINITY, -1., 1e10] {
        assert!(wire::plan(&[0; 40], &[0; 40], &[0], &args, budget).is_empty());
    }
}

#[test]
fn all_classic_profiles_share_the_public_preview_and_landing_contract() {
    let mut args = [1, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 10, 8, 6, 1, 0];
    for style in 10..=15 {
        args[13] = style;
        let result = wire::plan(&[0; 40], &[0; 40], &[0, 2, 4, 1], &args, 0.0);
        assert!(result.len() >= 16);
        assert_eq!(result[1], 1);
        assert_eq!(result[6], 0);
        assert_eq!(result[9], if result[13] == 1 { 2 } else { 0 });
    }
}

#[test]
fn placing_an_i_compacts_separated_clears_and_counts_only_dug_rows() {
    let mut b = Board::new();
    let gap = FULL ^ 8;
    b.rows[35..].copy_from_slice(&[17, gap, 16, gap, gap]);
    let vertical = Piece::new(Kind::I, 2, 37).with_rotation(1);
    let (after, gray, lines) = placed(&b, vertical, 2, 0).unwrap();
    assert_eq!((gray, lines), (0, 3));
    assert_eq!(after.rows[35..], [0, 0, 0, 17, 24]);

    b.rows[39] = FULL ^ 1;
    let (after, gray, lines) = placed(&b, vertical.moved(0, -1), 2, 0).unwrap();
    assert_eq!((gray, lines), (1, 2));
    assert_eq!(after.rows[35..], [0, 0, 25, 24, FULL ^ 1]);
}

#[test]
fn straight_landings_match_single_row_descent_in_rotation_then_column_order() {
    for heights in [
        [0; 10],
        [1, 4, 8, 11, 0, 7, 4, 17, 12, 9],
        [17, 16, 17, 16, 17, 16, 17, 16, 17, 16],
    ] {
        let mut board = Board::new();
        for (x, h) in heights.into_iter().enumerate() {
            if h > 0 {
                board.rows[BOARD_HEIGHT - h] |= 1 << x;
            }
        }
        for (id, rotations) in [2, 1, 4, 2, 2, 4, 4].into_iter().enumerate() {
            let kind = Kind::from_i32(id as i32).unwrap();
            let mut expected = Vec::new();
            for r in 0..rotations {
                for x in -1..10 {
                    let mut p = Piece::new(kind, x, 20).with_rotation(r);
                    if board.can_place_piece(&p) {
                        while board.can_place_piece(&p.moved(0, 1)) {
                            p.y += 1;
                        }
                        expected.push(p);
                    }
                }
            }
            for start in [Piece::spawn(kind), Piece::held(kind)] {
                let mut actual = Vec::new();
                landings::visit(&board, start, 0, Drops, false, |p, spin| {
                    if !spin {
                        actual.push(p);
                    }
                });
                assert_eq!(actual, expected);
            }
        }
    }
}

#[test]
fn collision_masks_match_piece_checks_including_walls_floor_and_kicks() {
    let mut board = Board::new();
    board.rows[SKY] = 1 | (1 << 9);
    board.rows[35..].copy_from_slice(&[24, 31, 319, 1022, 511]);
    for id in 0..7 {
        let kind = Kind::from_i32(id).unwrap();
        let fits = landings::placement_check(&board, kind);
        for r in 0..4 {
            for y in -3..=41 {
                for x in -3..=11 {
                    let p = Piece::new(kind, x, y).with_rotation(r);
                    assert_eq!(fits(p), board.can_place_piece(&p), "{p:?}");
                }
            }
        }
    }
}

#[test]
fn a_public_rise_moves_the_visible_lock_boundary_and_queue_and_swap_spawns() {
    let mut b = Board::new();
    let i = Piece::spawn(Kind::I);
    b.rows[22] = 1 << 3;
    b.rows[23] = FULL ^ 1;
    assert!(!fits(&b, i, 2));
    assert!(fits(&b, Piece::held(Kind::I), 2));
    assert!(placed(&b, i.moved(0, 1), 0, 0).is_some());
    assert!(placed(&b, i.moved(0, 1), 0, 2).is_none());
    let mut count = 0;
    landings::visit(&b, i, 2, Drops, false, |_, _| count += 1);
    assert_eq!(count, 0);
    landings::visit(&b, Piece::held(Kind::I), 2, Drops, false, |_, _| count += 1);
    assert!(count > 0);
}

#[test]
fn version_two_reports_reused_work_without_changing_the_decision() {
    let mut args = [2, 4, 20, 0, 3, 1, 0, 127, 0, 0, 0, 0, 0, 0, 24, 6, 1, 1, 0];
    let queue = [6, 4, 1, 2, 3, 5];
    let mut board = [0; 40];
    board[37..].copy_from_slice(&[24, 31, 319]);
    let run = |a: &[i32]| wire::plan(&board, &[0; 40], &queue, a, 0.0);
    let direct = run(&args);
    assert!(direct.len() >= 17);
    assert_eq!((direct[0], direct[9]), (2, 0));
    args[18] = 1;
    run(&args);
    let mut warm = run(&args);
    assert!(warm[9] > 0 && warm[9] <= warm[2]);
    warm[9] = 0;
    assert_eq!(warm, direct);
    assert!(run(&args[..18]).is_empty());
    args[18] = 9;
    assert!(run(&args).is_empty());
    args[0] = 1;
    let old = run(&args[..18]);
    assert_eq!(old[0], 1);
    assert_eq!(&old[1..9], &direct[1..9]);
    assert_eq!(&old[9..], &direct[10..]);
    assert!(run(&args).is_empty());
}

#[test]
fn cached_lines_match_fresh_search_on_narrow_beams_and_blind_rises() {
    let mut board = [0u16; BOARD_HEIGHT];
    for (i, row) in board[28..].iter_mut().enumerate() {
        *row = 1023 ^ (1 << ((i * 3 + 1) % 10));
    }
    let queue = [4, 1, 3, 6, 0, 2];
    for (width, len, age) in [
        (1, 6, None),
        (6, 6, None),
        (24, 6, None),
        (24, 4, Some(0)),
        (24, 4, Some(10)),
        (24, 5, Some(10)),
        (24, 5, Some(14)),
        (24, 6, Some(0)),
        (24, 6, Some(10)),
        (24, 6, Some(14)),
    ] {
        let run = |args: &[i32]| wire::plan_line(&board, &board, &queue[..len], args, 0.0);
        let mut args = vec![
            4, 4, 20, 0, 6, 1, 0, 3, 0, 0, 0, 0, 0, 18, width, 6, 1, 1, 0, 1, 0,
        ];
        if let Some(age) = age {
            args[0] = 7;
            args[20] = 1;
            args.push(age);
            // Both clocks use version 7. The fitted cost needs all five
            // previews. The shorter queues keep their own evaluator.
            args[13] = if len == 6 { 21 } else { 18 };
            let mut wrong = args.clone();
            wrong[13] = if len == 6 { 18 } else { 21 };
            assert!(run(&wrong).is_empty());
            if len == 6 {
                for (index, value) in [
                    (10, 1),
                    (11, 2),
                    (16, 0),
                    (17, 0),
                    (19, 0),
                    (20, 0),
                    (21, 15),
                ] {
                    let mut invalid = args.clone();
                    invalid[index] = value;
                    assert!(run(&invalid).is_empty(), "unexpected argument {index}");
                }
            }
        } else if width == 24 {
            args[13] = 21;
            args[20] = 1;
        }
        let fresh = run(&args);
        assert_eq!(fresh.first(), Some(&(len as i32)));
        args[18] = 1;
        run(&args);
        let mut warm = run(&args);
        // Only the reuse count may differ after the visible placements.
        let hits = 1 + len * 7 + 9;
        assert!(warm[hits] > 0);
        warm[hits] = 0;
        assert_eq!(warm, fresh, "width {width}, age {age:?}");
    }
}

#[test]
fn survival_review_needs_a_public_spawn_for_every_hold_branch() {
    for len in 1..=5 {
        let mut p = start(&[2, 3, 4, 5, 6][..len]);
        let check = |p: &Position, empty_now: bool, empty: bool| {
            let v = p.probe();
            assert_eq!(
                v.one,
                if len >= 2 + usize::from(empty_now) {
                    7
                } else {
                    -2
                }
            );
            assert_eq!(v.two, if len >= 3 + usize::from(empty) { 7 } else { -2 });
            assert_eq!(v.single.is_some(), v.one >= 0);
            assert_eq!(v.pair.is_some(), v.two >= 0);
        };
        check(&p, true, true);
        p.can_hold = false;
        check(&p, false, true);
        p.hold = Some(Kind::Z);
        check(&p, false, false);
    }
}

#[test]
fn review_handles_a_locked_reserve_and_tests_the_spawn_not_just_the_ceiling() {
    let mut p = start(&[1, 2, 6]);
    p.hold = Some(Kind::I);
    p.can_hold = false;
    p.field.rows[26..].fill(511);
    let v = p.probe();
    assert_eq!(v.one, 4);
    assert_eq!(v.two, 7);
    let [first, second] = v.pair.unwrap();
    assert!(!first.swap && second.swap);
    assert_eq!(second.piece.piece_type, Kind::I);
    p.can_hold = true;
    assert_eq!(p.probe().one, 7);
    // In the middle column, an otherwise empty top row would block this O.
    let mut field = Board::new();
    field.rows[26] = 1 << 4;
    assert_eq!(probe::capacity(&field, Kind::O), 5);
    field.rows[20] = 1 << 4;
    assert_eq!(probe::capacity(&field, Kind::T), -1);
    assert_eq!(probe::capacity(&field, Kind::L), -1);
    field.rows[20] = 1 << 9;
    assert_eq!(probe::capacity(&field, Kind::I), 0);
}

#[test]
fn review_refuses_hidden_clears_and_is_independent_of_any_other_waves() {
    let mut p = start(&[2, 0, 6, 5]);
    p.can_hold = false;
    p.field.rows[20] = 1023 ^ (7 << 3);
    p.field.rows[21] = 1023 ^ 1;
    let v = p.probe();
    assert_eq!((v.one, v.two), (-1, -1));
    assert!(v.single.is_none() && v.pair.is_none());
    p.wave = Some((1, 7));
    p.chain.waiting = 5;
    assert_eq!(p.probe(), v);
}

fn precarious() -> Position {
    let mut position = start(&[4, 1, 3, 6, 0, 2]);
    position.hold = Some(Kind::L);
    position.gray = 6;
    position.field.rows[34..].copy_from_slice(&[511, 1015, 1022, 895, 1007, 1019]);
    position.bag = ALL;
    position.wave = Some((5, 4));
    position
}

#[test]
fn partial_samples_never_displace_a_finished_public_forecast() {
    let p = precarious();
    let mut config = Options::default();
    let mut base_checks = 0;
    let baseline = p.search(&config, || {
        base_checks += 1;
        false
    });
    assert!(baseline.stats.forecast);
    config.continue_play = true;
    let mut checks = 0;
    let full = p.search(&config, || {
        checks += 1;
        false
    });
    assert_eq!(full.stats.scenarios, 7);
    assert_eq!(full.stats.extension, 4);
    assert!(full.stats.contenders > 1);
    assert!(checks > base_checks);
    for stop in [base_checks, (base_checks + checks) / 2, checks - 1] {
        let mut remaining = stop;
        let partial = p.search(&config, || {
            remaining -= 1;
            remaining < 0
        });
        assert!(partial.stats.interrupted);
        assert!(partial.stats.forecast);
        assert_eq!(partial.stats.scenarios, 0);
        assert_eq!(partial.stats.extension, 0);
        assert_eq!(partial.action, baseline.action);
        assert_eq!(partial.cost, baseline.cost);
        assert_eq!(partial.alternatives, baseline.alternatives);
    }
}

#[test]
fn sampling_has_no_access_to_covered_previews_and_does_not_change_other_styles() {
    let mut p = precarious();
    let mut opts = Options {
        continue_play: true,
        ..Default::default()
    };
    let baseline = p.search(&opts, || false);
    opts.reuse = false;
    let cold = p.search(&opts, || false);
    assert_eq!(baseline.action, cold.action);
    assert_eq!(baseline.stats.expanded, cold.stats.expanded);
    assert_eq!(baseline.cost, cold.cost);
    opts.style = Style::Tempo;
    assert_eq!(p.search(&opts, || false).stats.extension, 0);
    opts.style = Style::Survival;
    p.chain.waiting = 1;
    assert_eq!(p.search(&opts, || false).stats.extension, 0);
    p.chain.waiting = 0;
    p.queue.pop();
    let shorter = p.search(&opts, || false);
    assert_eq!(shorter.depth, 5);
    assert!(shorter.stats.forecast);
    assert_eq!(shorter.stats.extension, 4);
}

#[test]
fn adaptive_width_only_uses_public_pressure_inside_the_previews() {
    let mut p = start(&[1, 2, 0, 4, 5, 3]);
    let mut opts = Options {
        adaptive: true,
        continue_play: true,
        ..Options::default()
    };
    assert_eq!(p.search(&opts, || false).width, 24);
    p.wave = Some((7, 7));
    assert_eq!(p.search(&opts, || false).width, 24);
    p.wave = Some((6, 5));
    let widened = p.search(&opts, || false);
    assert_eq!(widened.width, 64);
    assert!(widened.stats.scenarios >= 3);
    opts.width = 80;
    assert_eq!(p.search(&opts, || false).width, 80);
    opts.width = 24;
    p.wave = None;
    p.field.rows[30..].fill(1);
    assert_eq!(p.search(&opts, || false).width, 64);
    p.field.rows[30] = 0;
    assert_eq!(p.search(&opts, || false).width, 24);
    p = precarious();
    p.wave = None;
    assert_eq!(p.search(&opts, || false).width, 64);
    opts.style = Style::Right;
    assert_eq!(p.search(&opts, || false).width, 24);
}

#[test]
fn adaptive_envelope_reports_actual_width_and_retains_v3_behavior() {
    let mut args = [
        4, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 3, 6, 0, 24, 6, 1, 1, 1, 1, 1,
    ];
    let q = [2, 4, 5, 3, 6, 0];
    let run = |a: &[i32]| wire::plan(&[0; 40], &[0; 40], &q, a, 0.0);
    let boosted = run(&args);
    assert_eq!(boosted[13], 64);
    args[20] = 2;
    assert!(run(&args).is_empty());
    args[20] = 0;
    args[18] = 0; // Compare deterministic headers without a warm-cache counter.
    let plain = run(&args);
    assert_eq!(plain[13], 24);
    args[0] = 3;
    let archived = run(&args[..20]);
    assert_eq!(plain[1..13], archived[1..13]);
    assert_eq!(plain[14..], archived[13..]);
}

#[test]
fn survival_counts_depth_per_hole_and_cover_only_above_the_top_garbage_gap() {
    let mut b = Board::new();
    b.rows[29] = 513;
    b.rows[30..37].fill(1);
    b.rows[38..].copy_from_slice(&[FULL ^ 1, FULL ^ 512]);

    // Two towers of height 9. The right has eight holes, the left just
    // one at depth 8. Every depth saturates at 6, even on the same row.
    let features = [9, 8, 39, 18, 162, 18, 14, 4, 2, 8];
    // Seven one-cell rows and one two-cell row must be completed to
    // reach the first gap. The right tower shares that top row.
    let gap_work = 25 * (7 * 9 + 8);
    for (i, expected) in features.into_iter().enumerate() {
        let mut weights = [0; 10];
        weights[i] = 1;
        assert_eq!(
            scoring::value(&b, 2, 3, Style::Survival, &weights, false, false),
            expected + gap_work,
            "feature {i}"
        );
    }
}

#[test]
fn tempo_rewards_open_garbage_gaps_only_when_the_top_one_is_clear() {
    let cost = |top: u32, next: Option<u32>| {
        let mut b = Board::new();
        let gray = if next.is_some() { 2 } else { 1 };
        let y = BOARD_HEIGHT - gray;
        b.rows[y - 1] = 2; // Only column one has a block above the garbage.
        b.rows[y] = FULL ^ (1 << top);
        if let Some(x) = next {
            b.rows[y + 1] = FULL ^ (1 << x);
        }
        scoring::tempo(&b, gray, Chain::default(), false, false, &scoring::TACTICS)
    };
    let isolated = cost(0, Some(1));
    assert_eq!(cost(9, Some(1)), isolated - 18);
    assert_eq!(cost(0, Some(4)), isolated - 24);
    assert_eq!(cost(9, Some(9)), isolated - 18 - 24);
    assert_eq!(cost(1, Some(4)), isolated + scoring::TACTICS[8]);
    assert_eq!(cost(9, None), cost(0, None) - 18);
}

#[test]
fn tempo_without_previews_keeps_a_low_surface_and_still_scores_attacks() {
    let mut p = start(&[Kind::J as u8]);
    p.field.rows[38..].copy_from_slice(&[19, 59]);
    let plan = standard(&p, Style::Tempo);
    assert!(!plan.action.swap);
    let (after, _, _) = placed(&p.field, plan.action.piece, 0, 0).unwrap();
    assert!(after.rows[..38].iter().all(|&r| r == 0));

    let mut p = start(&[Kind::O as u8]);
    p.hold = Some(Kind::I);
    p.gray = 4;
    p.field.rows[36..].fill(FULL ^ 1);
    p.chain.waiting = 2;
    let plan = standard(&p, Style::Tempo);
    assert!(plan.action.swap);
    assert_eq!(plan.action.lines, 4);
    let (_, gain) = p.chain.apply(4, false, true, false, 0, &scoring::TACTICS);
    assert_eq!(plan.cost, -gain);
}

#[test]
fn tempo_without_previews_leaves_room_for_a_rise_near_the_ceiling() {
    let mut p = start(&[Kind::S as u8]);
    p.field.rows[23..25].copy_from_slice(&[184, 510]);
    p.field.rows[25..29].fill(FULL ^ 1);
    p.field.rows[29..].fill(FULL ^ 512);
    p.gray = 9;
    let plan = standard(&p, Style::Tempo);
    let (after, _, _) = placed(&p.field, plan.action.piece, p.gray, 0).unwrap();
    assert!(draws(ALL).all(|kind| fits(&after, Piece::spawn(kind), 1)));
}

#[test]
fn tempo_exempts_the_leftmost_low_column_only_with_an_i_nearby() {
    let mut b = Board::new();
    b.rows[38..].copy_from_slice(&[2, FULL ^ 5]);
    // Columns 0 and 2 tie. Ignore the edge at 0 with a nearby I.
    // Otherwise count both two-cell steps.
    let score = |near| scoring::tempo(&b, 0, Chain::default(), false, near, &scoring::TACTICS);
    assert_eq!(score(true), 10 + 4 - 10);
    assert_eq!(score(false), 10 + 10 + 4 - 10);
}

#[test]
fn setup_checks_the_side_channel_only_when_a_roof_is_present() {
    let mut b = Board::new();
    b.rows[37..].copy_from_slice(&[1, FULL ^ 7, FULL ^ 2]);
    let reward = |b: &Board| {
        let spin = |near| scoring::value(b, 0, 0, Style::Spin, &scoring::SURVIVAL, near, false);
        let tempo = |near| scoring::tempo(b, 0, Chain::default(), near, false, &scoring::TACTICS);
        (spin(false) - spin(true), tempo(false) - tempo(true))
    };
    assert_eq!(reward(&b), (245, 132));
    b.rows[36] = 4;
    assert_eq!(reward(&b), (0, 0));
    b.rows[37] = 0;
    assert_eq!(reward(&b), (33, 22));
}

#[test]
fn full_height_columns_do_not_contribute_to_their_neighbors() {
    let mut b = Board::new();
    b.rows[SKY..].fill(1 | 512);
    let mut weights = [0; 10];
    weights[5] = 1;
    assert_eq!(
        scoring::value(&b, 0, 0, Style::Survival, &weights, false, false),
        40
    );
    weights[4] = 1;
    assert_eq!(
        scoring::value(&b, 0, 0, Style::Survival, &weights, false, false),
        40 + 2 * 20 * 20
    );
}

#[test]
fn a_miss_resets_combo_preserves_back_to_back_and_caps_the_rise() {
    let chain = Chain {
        streak: 4,
        b2b: true,
        waiting: 9,
        risen: 2,
    };
    let expected = Chain {
        streak: 0,
        b2b: true,
        waiting: 3,
        risen: 8,
    };
    // At step two the 18-point T penalty is discounted to 86% and truncated.
    for (used_t, reward) in [(false, 0), (true, -15)] {
        assert_eq!(
            chain.apply(0, false, false, used_t, 2, &scoring::TACTICS),
            (expected, reward)
        );
    }
}

#[test]
fn stack_players_reward_the_actual_quad_column() {
    for (style, x) in [(Style::Right, 9), (Style::Center, 6)] {
        for hole in [6, 9] {
            let mut p = start(&[Kind::I as u8]);
            p.field.rows[36..].fill(FULL ^ (1 << hole));
            let plan = standard(&p, style);
            assert_eq!(plan.action.lines, 4);
            assert_eq!(plan.cost, if x == hole { -180 } else { -36 });
        }
    }
}

#[test]
fn spin_sees_a_roof_over_garbage_while_a_t_is_near() {
    let mut b = Board::new();
    b.rows[36..].copy_from_slice(&[1, FULL ^ 7, FULL ^ 2, FULL ^ 8]);
    let eval = |near| scoring::value(&b, 1, 0, Style::Spin, &scoring::SURVIVAL, near, false);
    assert_eq!(eval(false) - eval(true), 245);
}

#[test]
fn live_arrivals_keep_the_first_lock_free_and_constrain_later_spawns() {
    let mut args = [
        5, 4, 19, 0, 1, 1, 0, 127, 0, 0, 0, 0, 0, 4, 24, 6, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
    ];
    let q = [1; 6];
    let run = |a: &[i32]| wire::plan(&[0; 40], &[0; 40], &q, a, 0.0);
    let empty = run(&args);
    assert!(!empty.is_empty());
    assert_eq!((empty[0], empty[1]), (5, 6));
    args[0] = 4;
    assert_eq!(run(&args[..21])[1..], empty[1..]);
    args[0] = 5;
    args[21..].fill(6);
    let pressured = run(&args);
    assert!((2..6).contains(&pressured[1]));
    assert!(pressured[5] > 0);
    args[15] = 1;
    let one = run(&args);
    args[21..].fill(0);
    assert_eq!(run(&args), one);
    // No extra work or impossible inputs from unsupported payloads.
    assert!(run(&args[..25]).is_empty());
    args[21] = -1;
    assert!(run(&args).is_empty());
    args[21] = 1;
    args[11] = 1;
    args[12] = 3;
    assert!(run(&args).is_empty());
}

#[test]
fn live_packets_close_the_static_perfect_clear_window() {
    let mut args = [
        5, 4, 19, 0, 1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 12, 6, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4,
    ];
    let run = |a: &[i32]| wire::perfect_clear(&[0; 40], &[0; 40], &[1; 6], a, 1000.0, 0.0);
    let open = run(&args);
    assert_eq!(open.get(1), Some(&1)); // Five squares clear before the sixth lock.
    args[24] = 1;
    assert_eq!(run(&args)[1], 3); // A delivery on the fifth lock is too early.
}

#[test]
fn finesse_counts_commands_to_cells_including_hold_and_hard_drop() {
    let board = Board::new();
    for (id, count) in [17, 9, 34, 17, 17, 34, 34].into_iter().enumerate() {
        let kind = Kind::from_i32(id as i32).unwrap();
        let mut distinct = std::collections::HashSet::new();
        finesse::routes(
            &board,
            Piece::held(kind),
            false,
            true,
            |p, spin, inputs, _| {
                assert!(!spin);
                assert_eq!(inputs, 1 + finesse::estimate(p));
                assert!(distinct.insert(placed(&board, p, 0, 0).unwrap().0.rows));
            },
        );
        assert_eq!(distinct.len(), count);
    }
    // An inverted I can drop without turning. A vertical I at the wall
    // needs one turn, one wall shift, and the hard drop.
    assert_eq!(
        finesse::estimate(Piece::new(Kind::I, 4, 38).with_rotation(2)),
        1
    );
    assert_eq!(
        finesse::estimate(Piece::new(Kind::I, -1, 37).with_rotation(1)),
        3
    );
}

#[test]
fn finesse_prices_the_host_tuck_single_step_and_existing_spin() {
    let route = |board: Board, start, rotated, target| {
        let mut found = None;
        finesse::routes(&board, start, rotated, false, |p, turn, inputs, lowered| {
            if p == target {
                found = Some((inputs, lowered, turn));
            }
        });
        found.unwrap()
    };
    let mut b = Board::new();
    b.rows[38..].copy_from_slice(&[896, 512]);
    assert_eq!(
        route(b, Piece::spawn(Kind::I), false, Piece::new(Kind::I, 6, 39)),
        (3, true, false)
    );
    let mut b = Board::new();
    b.rows[20] = 64;
    b.rows[23] = 512;
    assert_eq!(
        route(
            b,
            Piece::new(Kind::O, 4, 20),
            false,
            Piece::new(Kind::O, 8, 21)
        ),
        (3, true, false)
    );
    let mut b = Board::new();
    b.rows[37..].copy_from_slice(&[8, FULL ^ 56, 40]);
    let slot = Piece::new(Kind::T, 4, 38).with_rotation(2);
    assert_eq!(route(b, slot, true, slot), (1, false, true));
    assert_eq!(finesse::price(1, true, 6), finesse::price(1, false, 6));
}

#[test]
fn tempo_finds_spins_at_both_walls_and_under_either_roof() {
    for (x, roof, rotation) in [(0, 0, 1), (9, 0, 3), (4, 1 << 3, 3), (5, 1 << 6, 1)] {
        let mut board = Board::new();
        board.rows[39] = FULL ^ (1 << x);
        board.rows[37] = roof;
        let t = Piece::spawn(Kind::T);
        let target = Piece::new(Kind::T, x, 38).with_rotation(rotation);
        for mode in [FullT, Exact] {
            let mut found = false;
            landings::visit(&board, t, 0, mode, false, |p, spin| {
                found |= p == target && spin;
            });
            assert!(found);
        }
        let (_, gray, lines) = placed(&board, target, 1, 0).unwrap();
        assert_eq!((gray, lines), (0, 1));
    }
}

#[test]
fn every_fast_tempo_spin_has_a_reachable_final_rotation() {
    let mut count = [0; 4];
    for x in 0..10 {
        for (height, risen) in [(0, 0), (2, 4), (8, 6), (14, 0)] {
            let t = if risen == 0 {
                Piece::spawn(Kind::T)
            } else {
                Piece::held(Kind::T)
            };
            for mask in 0u32..64 {
                let mut b = Board::new();
                let bottom = 39 - height;
                b.rows[bottom] = FULL ^ (1 << x);
                for (bit, dx) in [-2, -1, 1, 2, -1, 1].into_iter().enumerate() {
                    if mask & (1 << bit) != 0 {
                        b.set_cell((x + dx) as usize, bottom - 1 - bit / 4, true);
                    }
                }
                let mut exact = vec![];
                landings::visit(&b, t, risen, Exact, false, |p, spin| {
                    if spin {
                        exact.push(p);
                    }
                });
                landings::visit(&b, t, risen, FullT, false, |p, spin| {
                    if spin {
                        assert!(exact.contains(&p), "{p:?} {b:?}");
                        count[p.rotation] += 1;
                    }
                });
            }
        }
    }
    assert!(count[1..].iter().all(|&n| n > 0));
}

#[test]
fn tempo_values_sending_more_but_cancels_the_full_combo_attack() {
    let play = |waiting| {
        Chain {
            streak: 8,
            b2b: true,
            waiting,
            ..Chain::default()
        }
        .apply(1, true, false, true, 0, &scoring::TACTICS)
    };
    // Two for the spin, one for back-to-back and four for the combo.
    let (after, canceled) = play(8);
    let (_, sent) = play(0);
    assert_eq!(
        (after.streak, after.b2b, after.waiting, after.risen),
        (9, true, 1, 0)
    );
    assert!(sent > canceled && canceled > 0);
    let (next, _) = after.apply(0, false, false, false, 1, &scoring::TACTICS);
    assert_eq!((next.waiting, next.risen), (0, 1));
}

#[test]
fn tempo_accepts_small_rises_but_prices_a_dangerous_stack_and_waiting_rows() {
    let cost = |risen, waiting| {
        scoring::tempo(
            &Board::new(),
            0,
            Chain {
                risen,
                waiting,
                ..Chain::default()
            },
            false,
            false,
            &scoring::TACTICS,
        )
    };
    assert!(cost(4, 0) < cost(0, 0));
    assert!(cost(12, 0) > cost(8, 0));
    assert!(cost(12, 6) > cost(12, 0));
}

#[test]
fn forecast_never_spends_an_unknown_piece_but_uses_a_real_reserve() {
    let opts = Options {
        continue_play: true,
        ..Default::default()
    };
    for active in 0..7 {
        let mut p = start(&[active]);
        let only = p.search(&opts, || false);
        assert!(only.stats.forecast);
        assert_eq!(only.depth, 1);
        assert_eq!(only.stats.extension, 4);
        assert_eq!(only.stats.scenarios, 7);
        assert_eq!(only.stats.contenders, 5);
        for a in std::iter::once(only.action).chain(only.alternatives) {
            assert!(!a.swap);
            assert_eq!(a.piece.piece_type, p.active.piece_type);
        }
        p.hold = Some(Kind::T);
        let available = p.search(&opts, || false);
        assert!(available.stats.forecast);
        assert!(available.stats.expanded > only.stats.expanded);
        let cold = p.search(
            &Options {
                reuse: false,
                ..opts.clone()
            },
            || false,
        );
        assert_eq!(available.action, cold.action);
        assert_eq!(available.stats.expanded, cold.stats.expanded);
        p.can_hold = false;
        let locked = p.search(&opts, || false);
        assert!(!locked.action.swap);
        assert!(!locked.alternatives.iter().any(|a| a.swap));
    }
}

#[test]
fn short_continuations_stop_before_voting_if_the_clock_expires() {
    let p = start(&[2, 5]);
    let opts = Options {
        continue_play: true,
        ..Default::default()
    };
    let mut calls = 0;
    let full = p.search(&opts, || {
        calls += 1;
        false
    });
    assert!(full.stats.contenders > 1);
    let standard = p.search(
        &Options {
            continue_play: false,
            ..opts.clone()
        },
        || false,
    );
    let partial = p.search(&opts, || {
        calls -= 1;
        calls == 0
    });
    assert!(partial.stats.interrupted);
    assert!(partial.stats.forecast);
    assert_eq!(partial.stats.scenarios, 0);
    assert_eq!(partial.action, standard.action);
    assert_eq!(partial.alternatives, standard.alternatives);
}

#[test]
fn survival_and_spin_account_for_the_next_visible_gap_below_an_open_one() {
    // The first gap (column 8) and the player's surface are identical.
    let mut open = Board::new();
    open.rows[37..].copy_from_slice(&[0b0000111100, FULL ^ (1 << 8), FULL ^ (1 << 6)]);
    let mut covered = open;
    covered.rows[39] = FULL ^ (1 << 3);
    let cost = |b: &Board, style| scoring::value(b, 2, 0, style, &scoring::SURVIVAL, false, false);
    assert!(cost(&open, Style::Survival) < cost(&covered, Style::Survival));
    assert!(cost(&open, Style::Spin) < cost(&covered, Style::Spin));
    for style in [Style::Right, Style::Center] {
        assert_eq!(cost(&open, style), cost(&covered, style));
    }
}

#[test]
fn clearing_one_player_row_can_open_multiple_gaps() {
    let score = |row, gaps: [usize; 3]| {
        let mut b = Board::new();
        b.rows[36] = row;
        for (row, col) in b.rows[37..].iter_mut().zip(gaps) {
            *row = FULL ^ (1 << col);
        }
        scoring::value(&b, 3, 0, Style::Survival, &scoring::SURVIVAL, false, false)
    };
    let sparse = 0b0000111100;
    // Columns 2 and 3 are covered by the same player row.
    assert_eq!(score(sparse, [8, 2, 3]), score(sparse, [8, 2, 6]));
    assert!(score(sparse, [8, 2, 6]) > score(sparse, [8, 6, 2]));
    // The same obstruction costs less if the row is almost full.
    let extra = |row| score(row, [8, 2, 9]) - score(row, [8, 9, 9]);
    assert!(extra(sparse) > extra(0b0011111111));
    assert!(extra(0b0011111111) > 0);
}

#[test]
fn survival_prices_a_deep_single_column_gap_against_either_wall() {
    let tower = |x: usize| {
        let mut board = Board::new();
        board.rows[38..].fill(0b11 << x);
        scoring::value(
            &board,
            0,
            0,
            Style::Survival,
            &scoring::SURVIVAL,
            false,
            false,
        )
    };
    // Same square, height, holes and roughness. Only the space beside it differs.
    assert!(tower(1) > tower(2));
    assert_eq!(tower(1), tower(7));
}

#[test]
fn survival_prefers_clearing_the_last_garbage_row_to_preserving_its_open_gap() {
    let cost = |field: &Board, gray| {
        scoring::value(
            field,
            gray,
            0,
            Style::Survival,
            &scoring::SURVIVAL,
            false,
            false,
        )
    };
    let empty = Board::new();
    for x in 0..10 {
        let mut last = Board::new();
        last.rows[39] = FULL ^ (1 << x);
        assert!(cost(&empty, 0) < cost(&last, 1));
    }
}

#[test]
fn dig_stops_at_the_first_finished_layer_without_predicting_a_new_stack() {
    let mut field = [0u16; 40];
    field[37..].copy_from_slice(&[193, 207, 767]);
    let mut garbage = [0; 40];
    garbage[39] = 767;
    let queue = [2, 6, 4, 0, 3, 6];
    let mut args = [
        4, 4, 20, 0, 1, 1, 0, 54, 1, 0, 0, 0, 0, 7, 24, 6, 1, 1, 1, 0, 0,
    ];
    let run = |a: &[i32]| wire::plan(&field, &garbage, &queue, a, 0.);
    let result = run(&args);
    assert!(!result.is_empty());
    assert_eq!((result[1], result[6]), (1, 0));
    assert_eq!((result[14], result[18], result[20]), (2, 0, 1));
    args[13] = 0;
    assert_eq!(run(&args)[1], 6);
    args[13] = 7;
    assert_eq!(result, run(&args));
    args[10] = 1;
    assert!(run(&args).is_empty());
    args[10] = 0;
    args[11] = 1;
    args[12] = 2;
    assert!(run(&args).is_empty());
}

#[test]
fn dig_can_plan_the_second_clear_under_a_ledge() {
    // Dig 10, seed 877812, before lock 14. An L opens the next gap
    // for an S that must descend beside the ledge before turning.
    let mut p = start(&[6, 3, 4, 0, 5, 1]);
    p.field.rows[37..].copy_from_slice(&[553, 767, 895]);
    p.gray = 2;
    p.hold = Some(Kind::O);
    p.bag = 1 << Kind::T as u8;
    for reuse in [false, true] {
        let options = Options {
            finish_dig: true,
            reuse,
            ..Options::default()
        };
        let plan = p.search(&options, || false);
        assert_eq!((plan.depth, plan.cost), (2, FINISH));
        assert_eq!(
            plan.action.piece,
            Piece::new(Kind::L, 8, 37).with_rotation(3)
        );
        assert!(!plan.action.swap);
    }
}

#[test]
fn partial_dig_replies_cannot_outvote_the_completed_beam() {
    // Dig 10, seed 889704, two previews. Four possible next reveals.
    let mut p = start(&[1, 4, 5]);
    p.field.rows[30..].copy_from_slice(&[1015, 991, 1021, 1022, 1022, 1015, 959, 1021, 1015, 1019]);
    p.gray = 10;
    p.bag = 77;
    let mut opts = Options {
        finish_dig: true,
        forecast: false,
        ..Options::default()
    };
    let beam = p.search(&opts, || false);
    opts.forecast = true;
    let mut calls = 0;
    let full = p.search(&opts, || {
        calls += 1;
        false
    });
    assert!(full.stats.forecast);
    assert_ne!(full.action, beam.action);
    assert_eq!(full.action.piece, Piece::new(Kind::O, 8, 28));
    let partial = p.search(&opts, || {
        calls -= 1;
        calls == 0
    });
    assert!(partial.stats.interrupted && !partial.stats.forecast);
    assert_eq!(partial.action, beam.action);
    assert_eq!(partial.alternatives, beam.alternatives);
}

#[test]
fn cached_dig_finishes_are_separate_from_unlimited_survival() {
    let mut field = [0u16; 40];
    let mut garbage = [0u16; 40];
    for y in 35..40 {
        field[y] = 767;
        garbage[y] = 767;
    }
    let queue = [5, 2, 4, 0, 3, 6];
    for policy in [0, 7, 0, 7] {
        let mut args = [
            4, 4, 20, 0, 0, 1, 0, 54, 1, 0, 0, 0, 0, policy, 24, 6, 1, 1, 0, 0, 0,
        ];
        let plain = wire::plan(&field, &garbage, &queue, &args, 0.);
        assert!(!plain.is_empty());
        args[18] = 1;
        for _ in 0..2 {
            let mut cached = wire::plan(&field, &garbage, &queue, &args, 0.);
            cached[9] = 0;
            assert_eq!(cached, plain);
        }
    }
}

#[test]
fn versus_compares_common_tails_only_after_finishing_every_public_turn() {
    let mut p = start(&[6, 0, 2, 5, 4, 3]);
    p.bag = 1 << Kind::O as u8;
    let mut opts = Options {
        style: Style::Tempo,
        width: 48,
        reuse: false,
        ..Options::default()
    };
    let mut baseline = 0;
    let base = p.search(&opts, || {
        baseline += 1;
        false
    });
    assert_eq!(base.stats.scenarios, 0);
    opts.continue_play = true;
    let mut total = 0;
    let full = p.search(&opts, || {
        total += 1;
        false
    });
    assert!(full.stats.forecast);
    assert_eq!(
        (full.depth, full.stats.extension, full.stats.scenarios),
        (5, 3, 3)
    );
    assert!((2..=3).contains(&full.stats.contenders));
    assert!(full.stats.expanded > base.stats.expanded);
    for stop in [baseline, (baseline + total) / 2, total - 1] {
        let mut count = 0;
        let partial = p.search(&opts, || {
            count += 1;
            count > stop
        });
        assert!(partial.stats.interrupted);
        assert!(!partial.stats.forecast);
        assert_eq!(partial.stats.extension, 0);
        assert_eq!(partial.action, base.action);
        assert_eq!(partial.alternatives, base.alternatives);
    }
    opts.depth = 4;
    assert_eq!(p.search(&opts, || false).stats.extension, 0);
    opts.depth = 6;
    p.queue.pop();
    assert_eq!(p.search(&opts, || false).stats.extension, 0);
}

#[test]
fn survival_counts_all_edges_and_clips_each_hole_depth_at_six() {
    let mut board = Board::new();
    let score =
        |b: &Board, w: [i32; 10]| scoring::value(b, 0, 0, Style::Survival, &w, false, false);
    for mask in [0b0101010101, 0b1010101010] {
        board.rows[SKY..].fill(mask);
        // Nine full-height differences and five troughs, including a wall.
        assert_eq!(
            score(&board, [0, 0, 0, 1, 0, 0, 0, 0, 0, 0]),
            9 * 20 + 190 * 5 * 19
        );
    }
    board = Board::new();
    for x in 0..10 {
        board.rows[39 - x] = 1 << x;
    }
    // The ten columns have zero through nine holes under a single block.
    let depth = (1..=9).map(|d| (10 - d) * d.min(6)).sum::<i32>();
    assert_eq!(score(&board, [0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), depth);
}

#[test]
fn survival_charges_only_the_first_of_five_blocked_gaps() {
    for (first, price) in [25, 45, 25, 9, 9, 0].into_iter().enumerate() {
        let mut b = Board::new();
        b.rows[33] = 3;
        for (i, row) in b.rows[34..].iter_mut().enumerate() {
            *row = FULL ^ if i < first { 4 } else { 1 };
        }
        let cost = scoring::value(&b, 6, 0, Style::Survival, &[0; 10], false, false);
        assert_eq!(cost, price * 8, "first covered gap at {first}");
    }
}

#[test]
fn finishes_require_legal_paths_and_only_reveal_public_pieces() {
    let mut rows = [0u16; BOARD_HEIGHT];
    rows[36..].fill(511);
    let mut args = [
        4, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 24, 1, 0, 1, 0, 0, 0,
    ];
    let find = |rows: &[u16], queue: &[u8], args: &[i32]| {
        wire::finishes(rows, &[0; BOARD_HEIGHT], queue, args)
    };
    // The well is open. Only a vertical I reaches all four rows.
    assert_eq!(find(&rows, &[5], &args).len(), 2);
    let result = find(&rows, &[5, 0], &args);
    assert_eq!(result[0], 2);
    assert!(result[1] > 0);
    let mut choices = result[2..].as_chunks::<8>().0.iter();
    let first = choices.next().unwrap();
    assert_eq!(first[0], 0);
    assert_eq!(&first[4..], &[1, 0, 4, 1]);
    assert!(choices.next().is_none());
    args[5] = 0;
    assert_eq!(find(&rows, &[5, 0], &args).len(), 2);
    args[4] = 0;
    args[5] = 1;
    assert_eq!(&find(&rows, &[5], &args)[6..], &[1, 0, 4, 1]);
    // An overhang leaves the same white space but seals off the I.
    rows[35] = 512;
    assert_eq!(find(&rows, &[5, 0], &args).len(), 2);
    assert!(find(&rows, &[], &args).is_empty());
}

#[test]
fn finish_scanner_keeps_the_final_turn_of_a_kicked_triple() {
    let mut rows = [0u16; BOARD_HEIGHT];
    rows[30..].copy_from_slice(&[63, 63, 63, 63, 63, 127, 63, 959, 831, 959]);
    let args = [
        4, 4, 20, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 24, 1, 0, 1, 0, 0, 0,
    ];
    let out = wire::finishes(&rows, &[0; BOARD_HEIGHT], &[2], &args);
    assert!(out[2..]
        .as_chunks::<8>()
        .0
        .contains(&[2, 6, 38, 1, 0, 1, 3, 0]));
}

#[test]
fn combo_stages_then_spends_a_held_i_to_clear() {
    // Only the held I can finish the bottom row on this turn.
    let choose = |height: usize, streak, can_hold| {
        let mut rows = [0u16; 40];
        rows[40 - height..].fill(63);
        rows[39] = 511;
        let args = [
            4, 4, 19, 0, 0, can_hold, 0, 127, streak, 0, 0, 0, 0, 9, 24, 6, 0, 1, 1, 0, 0,
        ];
        let plan = wire::plan(&rows, &[0; 40], &[1, 5, 0, 4, 2, 3], &args, 0.);
        assert_eq!(plan[1], 6);
        (plan[18], plan[20]) // hold, lines
    };
    assert_eq!(choose(6, 0, 1).1, 0);
    assert_eq!(choose(17, 0, 1), (1, 1));
    assert_eq!(choose(6, 6, 1), (1, 1));
    assert_eq!(choose(6, 6, 0), (0, 0));
}

#[test]
fn combo_digs_within_its_width_under_heavy_garbage() {
    let mut p = start(&[2, 1, 0, 5, 6, 3]);
    p.field.rows[30..].fill(FULL ^ 1);
    p.gray = 10;
    p.wave = Some((1, 5));
    let combo = p.search(
        &Options {
            style: Style::Combo,
            adaptive: true,
            ..Options::default()
        },
        || false,
    );
    let rescue = standard(&p, Style::Survival);
    assert_eq!(combo.width, 24);
    assert_eq!(combo.action, rescue.action);
    assert_eq!(combo.depth, rescue.depth);
    assert_eq!(combo.cost, rescue.cost);
}

#[test]
fn combo_only_finishes_an_established_wall_over_garbage() {
    let mut p = start(&[2, 1, 0, 5, 6, 3]);
    p.gray = 4;
    p.field.rows[36..].fill(FULL ^ 1);
    p.wave = Some((2, 4));
    assert!(!p.building_combo(0, 0));
    for wall in [63, 1008] {
        p.field.rows[33..36].fill(wall);
        assert!(p.building_combo(0, 0));
        assert!(!p.building_combo(3, 4)); // 54 cells + 3 locks + 4 rising rows
    }
    p.wave = None;
    assert!(!p.building_combo(0, 0));
}

#[test]
fn extra_max_samples_only_vote_after_the_last_contender() {
    let mut p = precarious();
    let config = Options {
        width: 112,
        continue_play: true,
        ..Options::default()
    };
    // Cover each possible next kind equally, even with a short remaining bag.
    for draws in 1..=7 {
        p.bag = (1 << draws) - 1;
        let full = p.search(&config, || false);
        assert_eq!(full.stats.scenarios, draws * 7usize.div_ceil(draws));
        assert_eq!(full.stats.extension, 6);
        assert!(!full.stats.interrupted);
    }

    p.bag = 0b11;
    let mut checks = 0;
    let complete = p.search(&config, || {
        checks += 1;
        false
    });
    assert_eq!(complete.stats.scenarios, 8);
    let stop = |at| {
        let mut i = 0;
        p.search(&config, || {
            i += 1;
            i > at
        })
    };
    let mut lo = 0;
    let mut hi = checks;
    while hi - lo > 1 {
        let mid = (hi + lo) / 2;
        if stop(mid).stats.scenarios == 0 {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    // Closing the first balanced batch creates one safe fallback. An
    // unfinished second comparison cannot leak a vote to its first group.
    let first = stop(hi);
    assert_eq!(first.stats.scenarios, 4);
    assert!(first.stats.interrupted);
    for cap in [hi + 1, (hi + checks) / 2, checks - 1] {
        let partial = stop(cap);
        assert_eq!(partial.stats.scenarios, 4);
        assert_eq!(partial.stats.contenders, first.stats.contenders);
        assert!(partial.stats.interrupted);
        assert_eq!(partial.action, first.action);
        assert_eq!(partial.cost, first.cost);
        assert_eq!(partial.alternatives, first.alternatives);
    }
    assert_eq!(stop(checks).action, complete.action);
}

// A filled reserve consumes exactly one public draw per lock.
fn sprint_step(p: &Position, action: Action, draw: Kind) -> Position {
    let mut next = p.clone();
    next.field = placed(&p.field, action.piece, 0, 0).unwrap().0;
    if action.swap {
        next.hold = Some(p.queue[0]);
    }
    next.queue.remove(0);
    next.queue.push(draw);
    next.active = Piece::spawn(next.queue[0]);
    next.bag ^= 1 << draw as u8;
    if next.bag == 0 {
        next.bag = ALL;
    }
    next.sprint_turn = p.sprint_turn.map(|turn| turn + 1);
    next
}

// The tempting vertical Z seals a pocket. A horizontal Z preserves
// all 30 ordered pairs, with a new observation before each decision.
#[test]
fn sprint_keeps_a_finish_open_across_the_last_two_draws() {
    let mut p = start(&[2, 1, 0, 6, 5, 1]);
    p.field.rows[BOARD_HEIGHT - 3..].copy_from_slice(&[96, 1020, 1020]);
    p.hold = Some(Kind::Z);
    p.bag = ALL ^ (1 << Kind::O as u8);
    p.sprint_turn = Some(92);
    assert_all_draw_pairs(&p);
}

// With seven rows occupied, playing the L on the left leaves no
// covered pair. The held I on the right brings the setup into range.
#[test]
fn sprint_can_enter_the_six_row_strip_from_above() {
    let mut p = start(&[6, 2, 4, 5, 1, 0]);
    p.field.rows[BOARD_HEIGHT - 7..].copy_from_slice(&[1, 29, 63, 63, 63, 63, 511]);
    p.hold = Some(Kind::I);
    p.bag = ALL ^ (1 << Kind::I as u8);
    p.sprint_turn = Some(92);
    assert_all_draw_pairs(&p);
}

// A buried pair of gaps used to look like a 30/30 setup. No draw
// could actually finish it. A different first move covers all 30.
#[test]
fn sprint_checks_a_geometrically_perfect_setup_before_stopping() {
    let mut p = start(&[4, 1, 5, 6, 0, 0]);
    p.field.rows[BOARD_HEIGHT - 1] = 927;
    p.hold = Some(Kind::S);
    p.bag = ALL ^ (1 << Kind::I as u8);
    p.sprint_turn = Some(92);
    assert_all_draw_pairs(&p);
}

fn assert_all_draw_pairs(p: &Position) {
    let root = standard(p, Style::Finesse);
    assert_ne!(root.cost, FINISH);
    let mut wins = 0;
    for first in draws(p.bag) {
        let q = sprint_step(p, root.action, first);
        let reply = standard(&q, Style::Finesse);
        assert_ne!(reply.cost, FINISH);
        for second in draws(q.bag) {
            let r = sprint_step(&q, reply.action, second);
            wins += usize::from(standard(&r, Style::Finesse).cost == FINISH);
        }
    }
    assert_eq!(wins, 30);
}

#[test]
fn sprint_compares_complete_routes_within_the_clear_budget() {
    let mut p = start(&[3, 6, 0, 5, 2, 6]);
    p.field.rows[BOARD_HEIGHT - 5..].copy_from_slice(&[31, 31, 31, 31, 63]);
    p.hold = Some(Kind::T);
    p.bag = 27;
    p.sprint_turn = Some(94);
    let mut total = 0;
    for left in (1..=6).rev() {
        let plan = standard(&p, Style::Finesse);
        assert_eq!((plan.cost, plan.depth), (FINISH, left));
        assert!(plan.stats.expanded <= 256);
        let action = plan.action;
        let draw = p.draws(0, p.hold).find(|d| d.swap == action.swap).unwrap();
        let mut cost = None;
        finesse::routes(
            &p.field,
            draw.piece,
            false,
            draw.swap,
            |piece, spin, commands, _| {
                if piece == action.piece && action.spin == (spin && action.lines > 0) {
                    cost = Some(commands);
                }
            },
        );
        total += cost.expect("the winning first move has a route");
        let reveal = draws(p.bag).next().unwrap();
        p = sprint_step(&p, action, reveal);
    }
    assert_eq!(p.field, Board::new());
    assert!(total <= 19, "took {total} commands");
}

#[test]
fn survival_and_finesse_rescue_never_share_different_landing_lists() {
    let mut p = start(&[0]);
    p.field.rows[37] = 1;
    p.hold = Some(Kind::O);
    p.can_hold = false;
    p.bag = 1 << Kind::O as u8;
    p.wave = Some((5, 1));
    let mut expanded = Vec::new();
    for style in [Style::Survival, Style::Finesse, Style::Survival] {
        let mut opts = Options {
            style,
            depth: 1,
            width: 64,
            reuse: false,
            ..Options::default()
        };
        let plain = p.search(&opts, || false);
        expanded.push(plain.stats.expanded);
        opts.reuse = true;
        let warm = p.search(&opts, || false);
        assert!(warm.stats.reused > 0);
        assert_eq!(warm.stats.expanded, plain.stats.expanded);
        assert_eq!(warm.action, plain.action);
        assert_eq!(warm.cost, plain.cost);
    }
    assert!(expanded[0] > expanded[1]);
    assert_eq!(expanded[0], expanded[2]);
}

#[test]
fn finishes_include_the_immobile_z_only_when_public() {
    let mut rows = [0u16; BOARD_HEIGHT];
    rows[36..].copy_from_slice(&[15, 991, 975, 1007]);
    let args = [
        4, 4, 19, 0, -1, 1, 0, 127, 0, 0, 0, 0, 0, 0, 24, 1, 0, 1, 0, 0, 0,
    ];
    let find = |queue: &[u8]| wire::finishes(&rows, &[0; BOARD_HEIGHT], queue, &args);
    assert_eq!(find(&[1]).len(), 2);
    let result = find(&[1, 4]);
    assert_eq!(result.len(), 10);
    assert_eq!(result[2], 4);
    // Hold, no T-spin, three lines, twist only.
    assert_eq!(&result[6..], &[1, 0, 3, 2]);
}

#[test]
fn blind_risk_matches_each_of_the_seven_possible_rises() {
    let mut field = Board::new();
    let mut options = Options {
        quiet_locks: Some(14),
        ..Options::default()
    };
    for space in 0..=8 {
        for top in 1..FULL {
            field.rows[SKY + space] = top;
            for kind in draws(ALL) {
                let p = Piece::spawn(kind);
                let losses = (1..=7).filter(|&n| !fits(&field, p, n)).count() as i32;
                assert_eq!(
                    options.blind_cost(0, &field, Some(p)),
                    600 * losses,
                    "{kind:?} at {space} rows, {top}"
                );
            }
            assert_eq!(
                options.blind_cost(0, &field, None),
                600 * (7 - space as i32).max(0)
            );
        }
        field.rows[SKY + space] = 0;
    }

    field.rows[SKY] = 1;
    for age in 0..15 {
        options.quiet_locks = Some(age);
        for step in 0..6 {
            let count = (5u8..=15).filter(|&i| i > age).count() as i32;
            let cost = if (5..=15).contains(&(age as usize + step + 1)) {
                4200 / count
            } else {
                0
            };
            assert_eq!(options.blind_cost(step, &field, None), cost);
        }
    }
    // The price was fitted for six placements. Do not charge it on
    // additional steps used only to compare possible continuations.
    options.quiet_locks = Some(3);
    assert!(options.blind_cost(5, &field, None) > 0);
    assert_eq!(options.blind_cost(6, &field, None), 0);
    assert_eq!(Options::default().blind_cost(4, &field, None), 0);
}

#[test]
fn review_never_drops_an_unknown_piece_or_forgets_a_blocking_draw() {
    for active in 0..7 {
        for bag in 1..=ALL {
            let mut p = start(&[active]);
            p.bag = bag;
            p.field.rows[27..].fill(FULL ^ 1);
            p.field.rows[26] = 1 << 6;
            let g = p.guarded_probe();
            assert_eq!(g.two, -2);
            assert!(g.pair.is_none());
            assert!(!g.single.unwrap().swap);
            let (after, _, _) = placed(&p.field, g.single.unwrap().piece, 0, 0).unwrap();
            assert_eq!(
                g.one,
                draws(bag)
                    .map(|k| probe::capacity(&after, k))
                    .min()
                    .unwrap()
            );
            p.queue.push(Kind::T);
            let v = p.guarded_probe();
            assert!(v.two >= 0);
            assert!(v.pair.unwrap().iter().all(|a| !a.swap));
            p.queue.extend([Kind::L, Kind::O]);
            assert_eq!(p.guarded_probe(), p.probe());
        }
    }
}

#[test]
fn fitted_blind_cost_matches_a_direct_sum_over_seven_rises() {
    const RATE: [i32; 9] = [356, 108, 80, 64, 21, 9, 9, 0, 0];
    const FATAL: i32 = 600;
    assert!(RATE.windows(2).all(|w| w[0] >= w[1]));
    assert!(RATE.iter().all(|&v| FATAL >= v));
    let mut options = Options {
        carry_costs: true,
        quiet_locks: Some(14),
        ..Options::default()
    };
    for h in 0..20 {
        for mask in [1, 0b1001011, 0b110000, 0b1101011001, FULL - 1] {
            let mut field = Board::new();
            field.rows[SKY + h] = mask;
            for next in draws(ALL).map(Piece::spawn).map(Some).chain([None]) {
                let cost: i32 = (1..=7)
                    .map(|n| {
                        if h < n || next.is_some_and(|p| !fits(&field, p, n as i32)) {
                            FATAL
                        } else {
                            RATE[(h - n).min(8)]
                        }
                    })
                    .sum();
                for age in 0..15u8 {
                    options.quiet_locks = Some(age);
                    let times = (5..=15).filter(|&a| a > age).count() as i32;
                    for step in 0..=6 {
                        let expected =
                            if step < 6 && (5..=15).contains(&(step + 1 + usize::from(age))) {
                                cost / times
                            } else {
                                0
                            };
                        assert_eq!(options.blind_cost(step, &field, next), expected);
                    }
                }
            }
        }
    }
    options.quiet_locks = None;
    let mut field = Board::new();
    field.rows[SKY] = 1;
    assert_eq!(options.blind_cost(4, &field, None), 0);
}

fn last_wave(early: bool) -> (Position, Options) {
    // Positions before Climb 2750016 #166 and 2750096 #199.
    let mut p = if early {
        let mut p = start(&[4, 3, 0, 1, 0, 1]);
        p.field.rows[26..].copy_from_slice(&[
            32, 511, 1021, 1022, 1007, 1007, 511, 767, 1019, 991, 895, 1022, 991, 1019,
        ]);
        p.wave = Some((2, 6));
        p.gray = 12;
        p.hold = Some(Kind::Z);
        p.bag = 124;
        p.chain.streak = 3;
        p
    } else {
        let mut p = start(&[2, 6, 0, 1, 4, 6]);
        p.field.rows[23..].copy_from_slice(&[
            33, 63, 63, 895, 959, 767, 895, 991, 1019, 1015, 1019, 1022, 511, 1019, 991, 991, 1019,
        ]);
        p.wave = Some((3, 6));
        p.gray = 14;
        p.hold = Some(Kind::S);
        p.bag = 44;
        p
    };
    p.can_hold = true;
    (
        p,
        Options {
            width: if early { 6 } else { 12 },
            depth: if early { 3 } else { 5 },
            exact_root: !early,
            forecast: false,
            ..Options::default()
        },
    )
}

#[test]
fn a_missed_wave_must_reopen_the_earlier_layer() {
    for early in [false, true] {
        let (p, options) = last_wave(early);
        let (turn, rise) = p.wave.unwrap();
        let plan = p.search(&options, || false);
        assert!(!plan.stats.interrupted);
        assert_eq!(plan.depth, turn);
        assert_eq!(plan.action, plan.line.at(0));
        let (mut field, mut gray, mut cursor, mut held) = (p.field, p.gray, 0, p.hold);
        for step in 0..turn {
            let a = plan.line.at(step);
            let q = p.draws(cursor, held).find(|q| q.swap == a.swap).unwrap();
            let mut legal = false;
            landings::visit(&field, q.piece, 0, Exact, false, |piece, turned| {
                let same = piece.get_mask() == a.piece.get_mask() && piece.y == a.piece.y;
                legal |= same && (turned && a.lines > 0) == a.spin;
            });
            assert!(legal);
            let lines;
            (field, gray, lines) = placed(&field, a.piece, gray, 0).unwrap();
            assert_eq!(lines, a.lines);
            held = q.hold;
            cursor = q.index;
            let next = Piece::spawn(p.queue[cursor]);
            assert!(fits(&field, next, if step + 1 == turn { rise } else { 0 }));
        }
    }
}

#[test]
fn an_interrupted_rescue_leaves_the_completed_move_and_line_intact() {
    for early in [false, true] {
        let (p, options) = last_wave(early);
        let turn = p.wave.unwrap().0;
        let shallow = p.search(
            &Options {
                depth: turn - 1,
                ..options.clone()
            },
            || false,
        );
        assert_eq!(shallow.depth, turn - 1);
        let mut retry = shallow.clone();
        let mut checks = 0;
        p.rescue(&options, &mut retry, || {
            checks += 1;
            checks >= 2
        });
        assert!(retry.stats.interrupted);
        assert_eq!(retry.depth, shallow.depth);
        assert_eq!(retry.action, shallow.action);
        assert_eq!(retry.alternatives, shallow.alternatives);
        assert_eq!(retry.cost, shallow.cost);
        for step in 0..retry.depth {
            assert_eq!(retry.line.at(step), shallow.line.at(step));
        }

        // A full retry finds the saving line from the same position.
        let mut saved = shallow.clone();
        p.rescue(&options, &mut saved, || false);
        assert_eq!(saved.depth, turn);
        assert_ne!(saved.action, shallow.action);
        assert!(saved.alternatives.is_empty());
        assert_eq!(saved.action, p.search(&options, || false).action);
    }
}

#[test]
fn a_rescue_cannot_assume_an_unseen_landing_even_with_empty_hold() {
    for early in [false, true] {
        let (mut p, options) = last_wave(early);
        let turn = p.wave.unwrap().0;
        for empty in [false, true] {
            if empty {
                p.hold = None;
            }
            let mut short = p.clone();
            short.queue.truncate(turn - 1 + usize::from(empty));
            let mut plan = short.search(
                &Options {
                    depth: turn - 1,
                    ..options.clone()
                },
                || false,
            );
            assert!(plan.depth > 0 && plan.depth < turn);
            let before = plan.stats.expanded;
            short.rescue(&options, &mut plan, || panic!("read past the public queue"));
            assert_eq!(plan.stats.expanded, before);
        }
    }
}

// Torrent 2772083 #71. The initial twelve fields all lose to the wave.
// Hold Z and play S to leave space for all four possible spawns.
#[test]
fn bag_rescue_keeps_all_four_possible_spawns() {
    let mut p = start(&[4, 2]);
    p.field.rows[24..].copy_from_slice(&[
        96, 127, 895, 511, 1015, 991, 895, 1007, 1019, 1015, 1019, 1015, 1022, 1007, 959, 1019,
    ]);
    p.gray = 13;
    p.wave = Some((2, 5));
    p.can_hold = true;
    p.hold = Some(Kind::S);
    p.bag = 99;
    p.chain.streak = 3;
    let options = Options {
        width: 12,
        depth: 5,
        forecast: false,
        ..Options::default()
    };
    let plan = p.search(&options, || false);
    assert_eq!(plan.depth, 2);
    assert_eq!(plan.line.at(0), plan.action);
    assert!(plan.action.swap);
    assert_eq!(plan.action.piece.piece_type, Kind::S);
    let (field, gray, _) = placed(&p.field, plan.action.piece, p.gray, 0).unwrap();
    assert!(fits(&field, Piece::spawn(Kind::T), 0));
    let (field, _, _) = placed(&field, plan.line.at(1).piece, gray, 0).unwrap();
    assert_eq!(draws(p.bag).count(), 4);
    assert!(draws(p.bag).all(|kind| fits(&field, Piece::spawn(kind), 5)));
}

// Climb 2774082 #175. With just the first worker answer, the chosen
// Z has a follow-up for O or Z. Don't assume the next draw is fatal.
#[test]
fn bag_rescue_keeps_a_move_that_still_has_a_chance() {
    let mut p = start(&[3, 6]);
    p.field.rows[26..].copy_from_slice(&[
        896, 1019, 1022, 959, 991, 1007, 959, 1015, 991, 767, 1007, 511, 1007, 1019,
    ]);
    p.gray = 13;
    p.wave = Some((2, 6));
    p.can_hold = true;
    p.hold = Some(Kind::Z);
    p.bag = 55;
    p.chain.streak = 4;
    let options = Options {
        width: 6,
        depth: 3,
        forecast: false,
        exact_root: false,
        ..Options::default()
    };
    let plan = p.search(&options, || false);
    let old = p.search(
        &Options {
            depth: 1,
            ..options.clone()
        },
        || false,
    );
    assert_eq!(plan.depth, 1);
    assert_eq!(plan.action, old.action);
    assert!(plan.action.swap);
    assert_eq!(plan.action.piece.piece_type, Kind::Z);
}
