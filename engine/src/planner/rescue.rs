//! Recover a short public line the beam pruned. We never need the holes
//! in a new wave to check the spawn immediately after it.
use super::*;

struct Rescue<'a, F> {
    position: &'a Position,
    options: &'a Options,
    stats: &'a mut Stats,
    expired: F,
    end: usize,
    rise: i32,
    first: Action,
    possible: bool,
}

#[derive(Clone, Copy)]
struct Prefix<'a> {
    board: &'a Board,
    gray: usize,
    index: usize,
    held: Option<Kind>,
    line: Line,
    step: usize,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Entry {
    Blocked,
    Partial,
    Certain,
}

// With a short queue the wave can arrive just as the last visible piece
// lands. Only test public draws. No guess about the next garbage gap.
fn entry(position: &Position, index: usize, field: &Board, rise: i32) -> Entry {
    if let Some(&kind) = position.queue.get(index) {
        return if fits(field, Piece::spawn(kind), rise) {
            Entry::Certain
        } else {
            Entry::Blocked
        };
    }
    debug_assert_eq!(index, position.queue.len());
    debug_assert!(rise > 0);
    let mut drawn = draws(position.bag).map(|kind| fits(field, Piece::spawn(kind), rise));
    let Some(first) = drawn.next() else {
        return Entry::Blocked;
    };
    if drawn.any(|ok| ok != first) {
        Entry::Partial
    } else if first {
        Entry::Certain
    } else {
        Entry::Blocked
    }
}

impl Position {
    pub(super) fn rescue(&self, options: &Options, plan: &mut Plan, expired: impl FnMut() -> bool) {
        let Some((end @ (2 | 3), rise)) = self.wave else {
            return;
        };
        // Require every placement up to the wave to be visible. An empty
        // hold can consume an additional piece along the way.
        if options.style != Style::Survival
            || options.depth < end
            || plan.depth == 0
            || plan.depth >= end
            || plan.stats.interrupted
            || options.finish_dig
            || self.chain.waiting != 0
            || self.deliveries.is_some()
            || self.queue.len() < end + usize::from(self.hold.is_none())
        {
            return;
        }
        let mut search = Rescue {
            position: self,
            options,
            stats: &mut plan.stats,
            expired,
            end,
            rise,
            first: plan.action,
            possible: false,
        };
        if let Some((line, cost)) = search.find(Prefix {
            board: &self.field,
            gray: self.gray,
            index: 0,
            held: self.hold,
            line: Line::default(),
            step: 0,
        }) {
            plan.action = line.at(0);
            plan.cost = cost;
            plan.line = line;
            plan.depth = end;
            plan.alternatives.clear();
        }
    }
}

impl<F: FnMut() -> bool> Rescue<'_, F> {
    fn find(&mut self, p: Prefix<'_>) -> Option<(Line, i32)> {
        if (self.expired)() {
            self.stats.interrupted = true;
            return None;
        }
        let position = self.position;
        // Prefer the original move if any continuation can still save it.
        if p.step == 0 {
            let draw = position
                .draws(0, p.held)
                .find(|d| d.swap == self.first.swap)?;
            if let Some(answer) = self.try_lock(p, draw, self.first.piece, self.first.spin) {
                return Some(answer);
            }
            // The first move still has a chance, even if no single line
            // works for every piece. Replan once that piece is revealed.
            if self.possible {
                return None;
            }
        }
        // Each clear can remove at most one occupied row from the strip
        // that would overflow. Empty interior rows do not count.
        let lines = p.board.rows[SKY..SKY + self.rise as usize]
            .iter()
            .filter(|&&row| row != 0)
            .count();
        if lines > 4 * (self.end - p.step) {
            return None;
        }
        for draw in position.draws(p.index, p.held) {
            if self.stats.interrupted {
                break;
            }
            let mode = if p.step == 0 || draw.piece.piece_type == Kind::T {
                Exact
            } else {
                landings::Mode::Footprints
            };
            if p.step + 1 == self.end {
                let max = match draw.piece.piece_type {
                    Kind::I => 4,
                    Kind::O => 2,
                    _ => 3,
                };
                if lines > max {
                    continue;
                }
                let precheck = mode == Exact || !landings::open_sky(p.board, draw.piece, 0, mode);
                if precheck
                    && !landings::any_resting(p.board, draw.piece.piece_type, |piece| {
                        self.stats.expanded += 1;
                        placed(p.board, piece, p.gray, 0).is_some_and(|(board, _, _)| {
                            entry(position, draw.index, &board, self.rise) != Entry::Blocked
                        })
                    })
                {
                    continue;
                }
            }
            let mut answer = None;
            let rotated = p.step == 0 && !draw.swap && position.rotated;
            landings::visit(p.board, draw.piece, 0, mode, rotated, |piece, turned| {
                let tried =
                    p.step == 0 && piece == self.first.piece && draw.swap == self.first.swap;
                if answer.is_none() && !self.stats.interrupted && !tried {
                    answer = self.try_lock(p, draw, piece, turned);
                }
            });
            if answer.is_some() {
                return answer;
            }
        }
        None
    }

    fn try_lock(
        &mut self,
        p: Prefix<'_>,
        draw: Draw,
        piece: Piece,
        turned: bool,
    ) -> Option<(Line, i32)> {
        self.stats.expanded += 1;
        let Some((board, gray, lines)) = placed(p.board, piece, p.gray, 0) else {
            self.stats.hidden += 1;
            return None;
        };
        let step = p.step + 1;
        let rise = if step == self.end { self.rise } else { 0 };
        let spawn = entry(self.position, draw.index, &board, rise);
        if spawn != Entry::Certain {
            // Only a reachable lock can save the original first move.
            // The geometry check above can also see sealed chambers.
            self.possible |= spawn == Entry::Partial;
            if rise > 0 {
                self.stats.pressure += 1;
            } else {
                self.stats.blocked += 1;
            }
            return None;
        }
        let line = p.line.with(
            p.step,
            Action {
                piece,
                swap: draw.swap,
                spin: turned && lines > 0,
                lines,
            },
        );
        let options = self.options;
        let price = || options.survival_cost(&board, gray, rise) + options.reserve(draw.hold);
        if step == self.end {
            return Some((line, price()));
        }
        let (line, mut cost) = self.find(Prefix {
            board: &board,
            gray,
            index: draw.index,
            held: draw.hold,
            line,
            step,
        })?;
        if options.climb || options.carry_costs {
            cost += price() / 12;
        }
        Some((line, cost))
    }
}
