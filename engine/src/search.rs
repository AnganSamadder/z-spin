use crate::board::{Board, BOARD_HEIGHT, VISIBLE_HEIGHT};
use crate::console_log;
use crate::evaluation::{EvaluationWeights, Strategy};
use crate::pieces::{Piece, PieceType, Placement};
use std::collections::{hash_map::Entry, HashMap, HashSet, VecDeque};

const FIRST_VISIBLE_ROW: i32 = (BOARD_HEIGHT - VISIBLE_HEIGHT) as i32;

#[derive(Clone, Debug, Default)]
pub struct SearchResult {
    pub best_move: String,
    /// Verified pre-clear lock. No target means no playable route.
    pub target: Option<Piece>,
    pub used_hold: bool,
    /// Classic evaluation, including the hold cost, in heuristic units.
    pub score: f64,
    pub cleared_lines: usize,
    /// Only known losses are reported. Empty hold consumes the one preview.
    pub loss: Option<SearchLoss>,
}

// Sort after surviving plays, preferring a completed lock to an earlier loss.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum SearchLoss {
    BlockedNextSpawn,
    HiddenLock,
}

#[derive(Clone, Debug)]
pub struct PlacementEvaluation {
    pub score: f64,
    pub landed_y: i32,
    pub cleared_lines: usize,
    pub loss: Option<SearchLoss>,
}

struct Candidate {
    start: Piece,
    target: Piece,
    used_hold: bool,
    eval: PlacementEvaluation,
}

// Physics spawns a queued piece with its lowest block in the first visible
// row. A filled-slot swap puts the anchor one row above it for every piece.
fn spawn(kind: PieceType, from_hold: bool) -> Piece {
    if from_hold {
        Piece::held(kind)
    } else {
        Piece::spawn(kind)
    }
}

fn valid_start(board: &Board, start: &Piece) -> bool {
    (-1..BOARD_HEIGHT as i32).contains(&start.y) && board.can_place_piece(start)
}

#[derive(Default)]
pub struct SearchEngine {}

impl SearchEngine {
    pub fn new() -> Self {
        Self::default()
    }

    #[allow(clippy::too_many_arguments)]
    pub fn search(
        &mut self,
        board: &Board,
        current_piece: PieceType,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        next_piece: Option<PieceType>,
        held_piece: Option<PieceType>,
        can_hold: bool,
        strategy: Strategy,
        _arr: u32,
        _das: u32,
        debug: bool,
    ) -> SearchResult {
        let active =
            Piece::new(current_piece, current_x, current_y).with_rotation(current_rotation);
        if !valid_start(board, &active) {
            if debug {
                console_log!("Invalid active pose: {:?}", active);
            }
            return SearchResult::default();
        }

        let mut weights = EvaluationWeights::new(strategy);
        if current_piece == PieceType::I
            || next_piece == Some(PieceType::I)
            || held_piece == Some(PieceType::I)
        {
            weights.well_depth_without_i_penalty = 0.0;
        }

        let holes_before = board.get_evaluation_metrics().2;
        let mut candidates = Vec::new();
        let mut consider = |start: Piece, next: Option<Piece>, used_hold: bool| {
            let placements = self.generate_all_placements(
                board,
                start.piece_type,
                start.x,
                start.y,
                start.rotation,
                debug,
            );
            for placement in placements {
                let target = Piece::new(start.piece_type, placement.x, placement.y)
                    .with_rotation(placement.rotation);
                if let Some(mut eval) =
                    evaluate_placement(board, target, next, &weights, holes_before)
                {
                    if used_hold {
                        eval.score -= 0.5;
                    }
                    candidates.push(Candidate {
                        start,
                        target,
                        used_hold,
                        eval,
                    });
                }
            }
        };

        let next = next_piece.map(|kind| spawn(kind, false));
        consider(active, next, false);
        if can_hold {
            if let Some(held) = held_piece {
                consider(spawn(held, true), next, true);
            } else if let Some(draw) = next {
                // Empty hold consumes the only known preview.
                consider(draw, None, true);
            }
        }

        candidates.sort_by(|a, b| {
            a.eval
                .loss
                .cmp(&b.eval.loss)
                .then_with(|| b.eval.score.total_cmp(&a.eval.score))
                .then_with(|| a.used_hold.cmp(&b.used_hold))
                .then_with(|| b.eval.landed_y.cmp(&a.eval.landed_y))
        });

        for Candidate {
            start,
            target,
            used_hold,
            eval,
        } in candidates
        {
            let Some(mut inputs) = verified_route(board, start, target) else {
                if debug {
                    console_log!("No verified route to {:?}", target);
                }
                continue;
            };
            if used_hold {
                inputs.insert(0, "hold");
            }
            let best_move = inputs.join(",");
            if debug {
                console_log!(
                    "WINNER: x={}, y={}, rot={} piece={:?} score={:.2} lines={} loss={:?} inputs={}",
                    target.x, target.y, target.rotation, target.piece_type,
                    eval.score, eval.cleared_lines, eval.loss, best_move
                );
            }
            return SearchResult {
                best_move,
                target: Some(target),
                used_hold,
                score: eval.score,
                cleared_lines: eval.cleared_lines,
                loss: eval.loss,
            };
        }
        SearchResult::default()
    }

    // Keep the classic traversal order for equal scores. Wall shifts and full
    // descents are chains of taps, so only the path search needs those edges.
    pub(crate) fn generate_all_placements(
        &self,
        board: &Board,
        piece_type: PieceType,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        debug: bool,
    ) -> Vec<Placement> {
        let start = Piece::new(piece_type, current_x, current_y).with_rotation(current_rotation);
        if !valid_start(board, &start) {
            if debug {
                console_log!("Blocked starting pose: {:?}", start);
            }
            return Vec::new();
        }

        let mut placements = Vec::new();
        let mut visited = HashSet::from([start]);
        let mut queue = VecDeque::from([start]);
        while let Some(piece) = queue.pop_front() {
            let down = play(board, piece, "move_down");
            if down.is_none() {
                placements.push(Placement {
                    x: piece.x,
                    y: piece.y,
                    rotation: piece.rotation,
                });
            }
            let moves = [
                down,
                play(board, piece, "move_right"),
                play(board, piece, "move_left"),
                piece.try_rotate_clockwise(board),
                piece.try_rotate_counter_clockwise(board),
                piece.try_rotate_180(board),
            ];
            for next in moves.into_iter().flatten() {
                if visited.insert(next) {
                    queue.push_back(next);
                }
            }
        }
        if debug {
            console_log!(
                "Reachable placements from {:?}: {}",
                start,
                placements.len()
            );
        }
        placements
    }

    pub fn generate_all_placements_debug(
        &self,
        board: &Board,
        piece_type: PieceType,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
    ) -> Vec<Placement> {
        self.generate_all_placements(
            board,
            piece_type,
            current_x,
            current_y,
            current_rotation,
            true,
        )
    }

    /// The CLI asks for inputs to reach an exact pose without locking.
    pub fn generate_move_sequence_debug(
        &self,
        board: &Board,
        piece_type: PieceType,
        current_x: i32,
        current_y: i32,
        current_rotation: usize,
        target: &Placement,
    ) -> Vec<String> {
        let start = Piece::new(piece_type, current_x, current_y).with_rotation(current_rotation);
        let goal = Piece::new(piece_type, target.x, target.y).with_rotation(target.rotation);
        let path = route(board, start, true, |piece| piece == goal);
        console_log!("Route from {:?} to {:?}: {:?}", start, goal, path);
        path.unwrap_or_default()
            .into_iter()
            .map(String::from)
            .collect()
    }
}

// Placements are already grounded. Test the new piece's occupied cells before
// awarding clears, then test the next queue spawn on the compacted board.
fn evaluate_placement(
    board: &Board,
    piece: Piece,
    next: Option<Piece>,
    weights: &EvaluationWeights,
    holes_before: f64,
) -> Option<PlacementEvaluation> {
    if piece.y <= FIRST_VISIBLE_ROW
        && piece
            .get_mask()?
            .iter()
            .enumerate()
            .any(|(i, &row)| row != 0 && piece.y + i as i32 - 1 < FIRST_VISIBLE_ROW)
    {
        return Some(PlacementEvaluation {
            score: 0.0,
            landed_y: piece.y,
            cleared_lines: 0,
            loss: Some(SearchLoss::HiddenLock),
        });
    }

    let mut after = *board;
    after.lock_piece(&piece);
    let cleared_lines = after.clear_lines().cleared_lines;
    let loss = next
        .filter(|p| !after.can_place_piece(p))
        .map(|_| SearchLoss::BlockedNextSpawn);
    let score = score_after(&after, cleared_lines, weights, holes_before);
    Some(PlacementEvaluation {
        score,
        landed_y: piece.y,
        cleared_lines,
        loss,
    })
}

pub(crate) fn score_after(
    after: &Board,
    cleared_lines: usize,
    weights: &EvaluationWeights,
    holes_before: f64,
) -> f64 {
    let mut score = after.evaluate(weights).score;
    score += cleared_lines as f64 * weights.completed_lines;
    if cleared_lines == 4 {
        score += weights.tetris_clear_bonus;
    } else {
        score -= cleared_lines as f64 * weights.non_tetris_clear_penalty_per_line;
    }

    if weights.new_holes_penalty > 0.0 || weights.holes_cleared_bonus != 0.0 {
        let holes_after = after.get_evaluation_metrics().2;
        score -= (holes_after - holes_before).max(0.0) * weights.new_holes_penalty.max(0.0);
        score += (holes_before - holes_after).max(0.0) * weights.holes_cleared_bonus;
    }
    score
}

// One successful keypress. A grounded hard drop still locks the piece.
fn play(board: &Board, piece: Piece, input: &str) -> Option<Piece> {
    let (dx, dy, repeat) = match input {
        "rotate" => return piece.try_rotate_clockwise(board),
        "rotate_ccw" => return piece.try_rotate_counter_clockwise(board),
        "rotate_180" => return piece.try_rotate_180(board),
        "move_left" => (-1, 0, false),
        "move_right" => (1, 0, false),
        "move_down" => (0, 1, false),
        "move_to_left" => (-1, 0, true),
        "move_to_right" => (1, 0, true),
        "soft_drop" | "hard_drop" => (0, 1, true),
        _ => return None,
    };
    let mut moved = piece;
    while board.can_place_piece(&moved.moved(dx, dy)) {
        moved = moved.moved(dx, dy);
        if !repeat {
            break;
        }
    }
    (moved != piece || input == "hard_drop").then_some(moved)
}

// Breadth first gives the fewest button presses, including wall shifts.
// Save one predecessor per pose and reconstruct only the winning route.
fn route(
    board: &Board,
    start: Piece,
    allow_descents: bool,
    reached: impl Fn(Piece) -> bool,
) -> Option<Vec<&'static str>> {
    if !valid_start(board, &start) {
        return None;
    }
    let direct = [
        "rotate",
        "rotate_ccw",
        "rotate_180",
        "move_left",
        "move_right",
        "move_to_left",
        "move_to_right",
    ];
    let descents: &[&str] = if allow_descents {
        &["soft_drop", "move_down"]
    } else {
        &[]
    };
    let mut queue = VecDeque::from([start]);
    let mut parents = HashMap::from([(start, None)]);
    while let Some(mut piece) = queue.pop_front() {
        if reached(piece) {
            let mut path = Vec::new();
            while let Some((parent, input)) = parents[&piece] {
                path.push(input);
                piece = parent;
            }
            path.reverse();
            return Some(path);
        }
        for &input in direct.iter().chain(descents) {
            if let Some(next) = play(board, piece, input) {
                if let Entry::Vacant(entry) = parents.entry(next) {
                    entry.insert(Some((piece, input)));
                    queue.push_back(next);
                }
            }
        }
    }
    None
}

/// Inputs from the active (or already swapped) pose through the locking drop.
pub(crate) fn verified_route(
    board: &Board,
    start: Piece,
    target: Piece,
) -> Option<Vec<&'static str>> {
    // A stance above an overhang can match x and rotation but miss the lock.
    // Try the first matching stance, then search with descents if its drop
    // misses. Chasing the exact row with rotations alone can loop down a wall.
    for allow_descents in [false, true] {
        let reached = |piece: Piece| {
            piece.x == target.x
                && piece.rotation == target.rotation
                && (!allow_descents || play(board, piece, "hard_drop") == Some(target))
        };
        if let Some(mut inputs) = route(board, start, allow_descents, reached) {
            inputs.push("hard_drop");
            let landed = inputs
                .iter()
                .try_fold(start, |piece, input| play(board, piece, input));
            if landed == Some(target) {
                return Some(inputs);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use PieceType::*;

    fn balanced(
        board: &Board,
        active: Piece,
        next: Option<PieceType>,
        held: Option<PieceType>,
        can_hold: bool,
    ) -> SearchResult {
        SearchEngine::new().search(
            board,
            active.piece_type,
            active.x,
            active.y,
            active.rotation,
            next,
            held,
            can_hold,
            Strategy::Balanced,
            16,
            133,
            false,
        )
    }

    // Play the returned wire commands through the Rust controls. Supply the
    // actual host spawn explicitly so this also checks search's assumptions.
    fn replay(board: &Board, mut piece: Piece, swap: Option<Piece>, moves: &str) -> Piece {
        assert!(board.can_place_piece(&piece));
        let moves = if let Some(rest) = moves.strip_prefix("hold,") {
            piece = swap.expect("hold unavailable");
            assert!(board.can_place_piece(&piece), "blocked hold");
            rest
        } else {
            moves
        };
        let mut commands = moves.split(',');
        assert_eq!(commands.next_back(), Some("hard_drop"));
        for action in commands {
            let before = piece;
            match action {
                "rotate" => piece = piece.try_rotate_clockwise(board).unwrap(),
                "rotate_ccw" => piece = piece.try_rotate_counter_clockwise(board).unwrap(),
                "rotate_180" => piece = piece.try_rotate_180(board).unwrap(),
                "move_left" => piece.x -= 1,
                "move_right" => piece.x += 1,
                "move_down" => piece.y += 1,
                "move_to_left" => {
                    while board.can_place_piece(&piece.moved(-1, 0)) {
                        piece.x -= 1;
                    }
                }
                "move_to_right" => {
                    while board.can_place_piece(&piece.moved(1, 0)) {
                        piece.x += 1;
                    }
                }
                "soft_drop" => {
                    while board.can_place_piece(&piece.moved(0, 1)) {
                        piece.y += 1;
                    }
                }
                _ => panic!("invalid input {action}"),
            }
            assert_ne!(piece, before, "{action} failed in {moves}");
            assert!(
                board.can_place_piece(&piece),
                "{action} collided in {moves}"
            );
        }
        while board.can_place_piece(&piece.moved(0, 1)) {
            piece.y += 1;
        }
        piece
    }

    #[test]
    fn rejects_hidden_lock_before_crediting_a_double() {
        let mut board = Board::new();
        board.rows[21..23].fill(767);
        board.rows[23..].fill(1022);
        let active = Piece::new(I, 4, 20);
        let losing = replay(&board, active, None, "move_to_right,rotate,hard_drop");
        let mut prediction = board;
        prediction.lock_piece(&losing);
        assert_ne!(prediction.rows[19], 0);
        assert_eq!(prediction.clear_lines().cleared_lines, 2);

        let result = balanced(&board, active, Some(O), Some(S), true);
        let landing = replay(
            &board,
            active,
            Some(Piece::new(S, 4, 19)),
            &result.best_move,
        );
        assert_eq!(result.target, Some(landing));
        assert_eq!(result.loss, None);
        board.lock_piece(&landing);
        assert_eq!(board.rows[..20], [0; 20], "{}", result.best_move);
        assert_eq!(board.clear_lines().cleared_lines, result.cleared_lines);
        assert!(board.can_place_piece(&Piece::new(O, 4, 19)));
    }

    #[test]
    fn rejects_blocked_empty_hold() {
        let mut board = Board::new();
        board.rows[20..36].fill(1 << 6);
        board.rows[36..].fill(511);
        let active = Piece::new(S, 4, 20);
        let next = Piece::new(I, 4, 20);
        assert!(!board.can_place_piece(&next));

        let result = balanced(&board, active, Some(I), None, true);
        assert!(
            !result.best_move.starts_with("hold"),
            "{}",
            result.best_move
        );
        let landing = replay(&board, active, None, &result.best_move);
        assert_eq!(result.target, Some(landing));
        assert_eq!(result.loss, None);
        assert_eq!(result.cleared_lines, 1);
        board.lock_piece(&landing);
        assert_eq!(board.clear_lines().cleared_lines, 1);
        assert!(board.can_place_piece(&next));
    }

    #[test]
    fn filled_hold_spawns_above_a_blocked_queue_draw() {
        let mut board = Board::new();
        board.rows[20..36].fill(1 << 6);
        board.rows[36..].fill(511);
        let active = Piece::new(S, 4, 20);
        assert!(!board.can_place_piece(&Piece::new(I, 4, 20)));
        let result = balanced(&board, active, Some(O), Some(I), true);
        assert!(result.used_hold);
        let landing = replay(
            &board,
            active,
            Some(Piece::new(I, 4, 19)),
            &result.best_move,
        );
        assert_eq!(result.target, Some(landing));
        assert_eq!(result.cleared_lines, 4);
        board.lock_piece(&landing);
        assert_eq!(board.clear_lines().cleared_lines, 4);
        assert!(board.can_place_piece(&Piece::new(O, 4, 19)));
    }

    #[test]
    fn only_an_empty_hold_consumes_the_known_preview() {
        let mut board = Board::new();
        board.rows[21] = 1022;
        board.rows[22] = 1021;
        let active = Piece::new(O, 4, 19);
        let draw = Piece::new(I, 4, 20);
        // Every visible I lock covers at least one of the I spawn cells.
        let empty = balanced(&board, active, Some(I), None, true);
        let filled = balanced(&board, active, Some(I), Some(I), true);
        assert!(empty.used_hold && filled.used_hold);
        assert_eq!(empty.loss, None);
        assert_eq!(filled.loss, Some(SearchLoss::BlockedNextSpawn));
        for (result, swap) in [(empty, draw), (filled, Piece::new(I, 4, 19))] {
            let landing = replay(&board, active, Some(swap), &result.best_move);
            assert_eq!(result.target, Some(landing));
            let mut after = board;
            after.lock_piece(&landing);
            assert_eq!(after.rows[19], 0);
            assert!(!after.can_place_piece(&draw));
        }
    }

    #[test]
    fn forced_hidden_lock_gets_no_line_credit() {
        let mut board = Board::new();
        board.rows[20] = 1023 ^ (3 << 4);
        board.rows[21] = 1022;
        let active = Piece::new(O, 4, 19);
        let result = balanced(&board, active, Some(I), Some(T), false);
        assert_eq!(result.best_move, "hard_drop");
        assert_eq!(result.target, Some(active));
        assert_eq!(result.loss, Some(SearchLoss::HiddenLock));
        assert_eq!(result.cleared_lines, 0);
        board.lock_piece(&active);
        assert!(board.is_full_row(20));
    }

    #[test]
    fn an_invalid_start_is_not_a_drop_or_a_hold() {
        let mut board = Board::new();
        board.rows[20] = 1 << 3;
        let active = Piece::new(T, 4, 20);
        assert!(!board.can_place_piece(&active));
        let result = balanced(&board, active, Some(O), None, true);
        assert!(result.best_move.is_empty());
        assert_eq!(result.target, None);
    }

    #[test]
    fn forced_loss_still_prefers_a_visible_lock_to_an_immediate_lock_out() {
        let mut board = Board::new();
        board.rows[20] = 1 << 6; // I cannot spawn, and no line can be completed.
        board.rows[21] = 1 << 4; // Dropping T in place would lock in row 19.
        let active = Piece::new(T, 4, 20);
        let result = balanced(&board, active, Some(I), None, false);
        let landing = replay(&board, active, None, &result.best_move);
        assert_eq!(result.loss, Some(SearchLoss::BlockedNextSpawn));
        assert_eq!(result.target, Some(landing));
        board.lock_piece(&landing);
        assert_eq!(board.rows[19], 0);
        assert!(!board.can_place_piece(&Piece::new(I, 4, 20)));
    }

    #[test]
    fn tucks_i_under_the_first_j_on_the_second_lock() {
        let mut board = Board::new();
        let first = replay(
            &board,
            Piece::new(J, 4, 20),
            None,
            "rotate_180,move_to_right,hard_drop",
        );
        board.lock_piece(&first);
        assert_eq!(board.rows[38..], [896, 512]);

        let active = Piece::new(I, 4, 20);
        let result = balanced(&board, active, Some(T), None, true);
        let landing = replay(
            &board,
            active,
            Some(Piece::new(T, 4, 20)),
            &result.best_move,
        );
        assert_eq!(landing, Piece::new(I, 6, 39), "{}", result.best_move);
        assert_eq!(result.target, Some(landing));
        board.lock_piece(&landing);
        assert_eq!(board.rows[37..], [0, 896, 992]);
    }

    #[test]
    fn a_partial_descent_can_reach_a_tuck_with_the_final_hard_drop() {
        let mut board = Board::new();
        board.rows[36..].copy_from_slice(&[36, 144, 0, 128]);
        let start = Piece::new(I, 4, 20);
        let target = Piece::new(I, 3, 39);
        let path = verified_route(&board, start, target).unwrap();
        assert_eq!(replay(&board, start, None, &path.join(",")), target);
        assert!(path.contains(&"move_down"), "{path:?}");
        assert!(!path.ends_with(&["soft_drop", "hard_drop"]));
    }

    #[test]
    fn distinguishes_a_direct_drop_from_an_unreachable_lock_below_it() {
        let mut board = Board::new();
        board.rows[25] = 1022;
        let start = Piece::new(O, 4, 19);
        let above = Piece::new(O, 4, 23);
        let below = Piece::new(O, 4, 38);
        assert!(board.can_place_piece(&below));
        assert_eq!(
            verified_route(&board, start, above),
            Some(vec!["hard_drop"])
        );
        assert_eq!(verified_route(&board, start, below), None);
    }

    #[test]
    fn reports_the_selected_route_score_including_the_hold_cost() {
        let mut board = Board::new();
        board.rows[39] = 1023 ^ (15 << 3);
        let direct = balanced(&board, Piece::new(I, 4, 20), None, None, true);
        let swap = balanced(&board, Piece::new(O, 4, 19), None, Some(I), true);
        assert_eq!(direct.best_move, "hard_drop");
        assert_eq!(swap.best_move, "hold,hard_drop");
        assert_eq!(swap.target, direct.target);
        assert_eq!(swap.cleared_lines, 1);
        assert_eq!(
            direct.score,
            EvaluationWeights::new(Strategy::Balanced).completed_lines
        );
        assert_eq!(swap.score, direct.score - 0.5);
    }
}
