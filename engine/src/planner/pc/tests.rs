use super::*;

fn puzzle(rows: &[u32], active: Kind, previews: &[u8]) -> Position {
    let mut board = Board::new();
    board.rows[BOARD_HEIGHT - rows.len()..].copy_from_slice(rows);
    Position::new(board, Piece::spawn(active), previews).unwrap()
}

#[test]
fn clears_the_last_known_piece_without_asking_for_another_spawn() {
    let p = puzzle(&[FULL ^ 15], Kind::I, &[]);
    let result = solve(&p, 6, 1, || false);
    assert_eq!(result.status, Status::Solved);
    assert_eq!(result.path.len(), 1);
    let action = result.path[0];
    assert_eq!(action.lines, 1);
    assert!(!action.swap);
    let mut board = p.field;
    assert!(board.lock_piece(&action.piece));
    assert_eq!(board.clear_lines().cleared_lines, 1);
    assert_eq!(board, Board::new());
}

#[test]
fn two_locks_use_only_public_pieces_and_respect_hold() {
    let rows = [FULL ^ 3, FULL ^ 63];
    let mut p = puzzle(&rows, Kind::Z, &[Kind::O as u8, Kind::I as u8]);
    let result = solve(&p, 2, 500, || false);
    assert_eq!(result.status, Status::Solved);
    assert_eq!(result.path.len(), 2);
    assert!(result.path[0].swap);
    assert_eq!(result.path[0].piece.piece_type, Kind::O);
    assert_eq!(result.path[1].piece.piece_type, Kind::I);
    assert_eq!(solve(&p, 1, 500, || false).status, Status::Impossible);
    p.queue.remove(1);
    assert_eq!(solve(&p, 2, 500, || false).status, Status::Impossible);
    p.hold = Some(Kind::O);
    let result = solve(&p, 2, 500, || false);
    assert_eq!(result.status, Status::Solved);
    assert!(result.path[0].swap);
    p.can_hold = false;
    assert_eq!(solve(&p, 2, 500, || false).status, Status::Impossible);
}

#[test]
fn interruption_never_returns_a_partial_path_or_claims_impossibility() {
    let p = puzzle(&[FULL ^ 3, FULL ^ 63], Kind::O, &[Kind::I as u8]);
    let mut ticks = 0;
    for result in [
        solve(&p, 2, 1, || false),
        solve(&p, 2, 500, || {
            ticks += 1;
            ticks > 1
        }),
    ] {
        assert_eq!(result.status, Status::Interrupted);
        assert!(result.path.is_empty());
        assert_eq!(result.nodes, 1);
    }
}

#[test]
fn arithmetic_and_divided_gaps_can_disprove_a_clear_without_expanding() {
    for rows in [&[1][..], &[1, 2, 4, 8, 16, 32], &[FULL ^ 0b110011]] {
        let result = solve(&puzzle(rows, Kind::I, &[]), 1, 1, || false);
        assert_eq!(result.status, Status::Impossible);
        assert_eq!(result.nodes, 0);
    }
}

#[test]
fn a_square_cannot_spend_four_gaps_in_one_row() {
    let p = puzzle(&[FULL ^ 15], Kind::O, &[]);
    let result = solve(&p, 1, 1, || false);
    assert_eq!(result.status, Status::Impossible);
    assert_eq!(result.nodes, 0);
}

#[test]
fn an_expired_last_expansion_cannot_be_reported_as_a_complete_search() {
    let mut ticks = 0;
    let p = puzzle(&[FULL ^ 15], Kind::I, &[]);
    let result = solve(&p, 1, 1, || {
        ticks += 1;
        ticks > 1
    });
    assert_eq!(result.status, Status::Interrupted);
    assert!(result.path.is_empty());
}

// Slow cross-check for six-lock outcomes. Start every graph at the actual
// pose and use Board's general lock/clear. Only prune by total cell capacity.
#[test]
#[ignore = "run with cargo test --release plain_search -- --ignored"]
fn plain_search_agrees_on_the_hardest_replays() {
    fn can_clear(
        p: &Position,
        field: Board,
        cursor: usize,
        held: Option<Kind>,
        seen: &mut HashSet<([u32; BOARD_HEIGHT], usize, Option<Kind>)>,
    ) -> bool {
        if field == Board::new() {
            return true;
        }
        if cursor == p.queue.len()
            || (cursor != 0 && !field.can_place_piece(&Piece::spawn(p.queue[cursor])))
        {
            return false;
        }
        let gaps: u32 = field
            .rows
            .iter()
            .filter(|&&r| r != 0)
            .map(|r| 10 - r.count_ones())
            .sum();
        if gaps as usize > 4 * (p.queue.len() - cursor) || !seen.insert((field.rows, cursor, held))
        {
            return false;
        }
        p.draws(cursor, held).any(|draw| {
            let mut found = false;
            landings::visit(
                &field,
                draw.piece,
                0,
                landings::Mode::Exact,
                false,
                |piece, _| {
                    if found {
                        return;
                    }
                    let mut next = field;
                    assert!(next.lock_piece(&piece));
                    if next.rows[..SKY].iter().any(|&r| r != 0) {
                        return;
                    }
                    next.clear_lines();
                    found = can_clear(p, next, draw.index, draw.hold, seen);
                },
            );
            found
        })
    }
    for (seed, rows, active, preview, held) in [
        (337626, &[112, 126, 127][..], Kind::O, [6, 0, 5, 0, 4], None),
        (
            338653,
            &[512, 768, 769],
            Kind::O,
            [6, 3, 2, 2, 4],
            Some(Kind::Z),
        ),
        (
            338737,
            &[512, 768, 896],
            Kind::L,
            [2, 4, 5, 2, 3],
            Some(Kind::O),
        ),
        (
            338295,
            &[512, 768, 769],
            Kind::L,
            [3, 1, 0, 4, 0],
            Some(Kind::Z),
        ),
        (
            338783,
            &[512, 768, 771, 959],
            Kind::S,
            [5, 1, 0, 4, 3],
            Some(Kind::T),
        ),
    ] {
        let mut p = puzzle(rows, active, &preview);
        p.hold = held;
        let mut seen = HashSet::new();
        let possible = can_clear(&p, p.field, 0, p.hold, &mut seen);
        let exact = solve(&p, 6, 100_000, || false);
        eprintln!(
            "{seed} plain {} bounded {} {:?}",
            seen.len(),
            exact.nodes,
            exact.status
        );
        assert_eq!(
            exact.status,
            if possible {
                Status::Solved
            } else {
                Status::Impossible
            }
        );
    }
}

// At three locks there is only one feasible length. Exhaust every queue,
// including duplicates across bag boundaries, and compare with the original
// movement search without geometric pruning.
#[test]
fn sprint_pruning_preserves_reachable_paths() {
    let mut wins = 0;
    for first in draws(ALL) {
        for second in draws(ALL) {
            for third in draws(ALL) {
                let mut p = puzzle(
                    &[FULL ^ 15, FULL ^ 255],
                    first,
                    &[second as u8, third as u8],
                );
                p.hold = Some(Kind::O);
                let base = solve(&p, 3, 1000, || false);
                let sprint = solve_from(&p, 3, 3, 1000, || false);
                assert_ne!(base.status, Status::Interrupted);
                assert_eq!(sprint.status, base.status);
                assert_eq!(sprint.path, base.path);
                wins += usize::from(sprint.status == Status::Solved);
            }
        }
    }
    assert!((1..343).contains(&wins));
}
