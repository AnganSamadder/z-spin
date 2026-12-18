//! Aim for 40 lines in 100 locks on a static field with no garbage.
use super::*;

// Sprint uses Finesse widths. The worker's provisional search uses six.
pub(super) const STRONG_WIDTH: usize = 24;
pub(super) const MINIMUM: usize = 100;
// After this lock a full queue covers all remaining placements.
pub(super) const LAST_SETUP: usize = MINIMUM - 6;

pub(super) fn cells(b: &Board) -> usize {
    b.rows[SKY..].iter().map(|r| r.count_ones() as usize).sum()
}

// At lock t the field has 4t minus ten cells for each line cleared.
// Prefer to fill the rows still needed for line 40. Cells above them
// often cost another lock, but a clear elsewhere can still win.
pub(super) fn overflow(field: &Board, turn: usize) -> i32 {
    let needed = (4 * MINIMUM + cells(field)).saturating_sub(4 * turn) / 10;
    let above = VISIBLE_HEIGHT.saturating_sub(needed);
    let extra: u32 = field.rows[SKY..SKY + above]
        .iter()
        .map(|row| row.count_ones())
        .sum();
    1000 * extra as i32
}

impl Position {
    pub(super) fn sprint(
        &self,
        turn: usize,
        o: &Options,
        stats: &mut Stats,
        expired: &mut dyn FnMut() -> bool,
    ) -> Option<Plan> {
        if turn >= MINIMUM || !o.exact_root {
            return None;
        }
        let left = MINIMUM - turn;
        let known = self.queue.len();
        let strong = o.width == STRONG_WIDTH && known == 6 && self.hold.is_some();
        // A four-line well underneath the setup can still be cleared
        // before the forecast reaches its six-row strip.
        let height = if strong { 10 } else { 6 };
        if left <= known.min(o.depth) {
            if let Some(line) = self.finish(left, strong, stats, expired) {
                return Some(Plan {
                    action: line.at(0),
                    line,
                    alternatives: vec![],
                    stats: *stats,
                    depth: left,
                    width: o.width,
                    cost: FINISH,
                });
            }
        } else if known >= 2
            && o.depth >= known
            && o.forecast
            && self.field.rows[SKY..BOARD_HEIGHT - height]
                .iter()
                .all(|&r| r == 0)
        {
            // Use the setup heuristic without cashing in an early clear.
            let mut setup = o.clone();
            setup.style = Style::Perfect;
            return Some(self.search(&setup, expired));
        }
        None
    }

    fn finish(
        &self,
        left: usize,
        strong: bool,
        stats: &mut Stats,
        expired: &mut dyn FnMut() -> bool,
    ) -> Option<Line> {
        let mut budget = 256;
        let lines = (cells(&self.field) + 4 * left) / 10;
        if let Some(held) = self.hold.filter(|_| {
            self.queue.len() == 6
                && lines <= 6
                && self.active == Piece::spawn(self.queue[0])
                && self.field.rows[..BOARD_HEIGHT - lines]
                    .iter()
                    .all(|&r| r == 0)
        }) {
            let mut finish = Finish {
                position: self,
                locks: left,
                expired,
                nodes: 0,
                compare: if strong { 96 } else { Finish::LIMIT },
                best: i32::MAX,
                path: None,
            };
            finish.visit(&self.field, 0, held, lines, 0, Line::default());
            stats.expanded += finish.nodes;
            budget -= finish.nodes;
            if finish.path.is_some() && !(finish.expired)() {
                return finish.path;
            }
        }
        let clear = pc::solve_from(self, left, left, budget, expired);
        stats.expanded += clear.nodes;
        if clear.path.is_empty() {
            return None;
        }
        Some(
            clear
                .path
                .into_iter()
                .enumerate()
                .fold(Line::default(), |line, (i, a)| line.with(i, a)),
        )
    }
}

// Count the possible draws with a reachable ending after this first move.
// The hypothetical piece stays in a scratch queue. Only the public first
// move is ranked. A new observation precedes the next decision.
impl Node {
    pub(super) fn wins(
        &self,
        p: &Position,
        mask: u8,
        limit: usize,
        stats: &mut Stats,
        expired: &mut dyn FnMut() -> bool,
    ) -> u32 {
        let mut trial = p.clone();
        trial.field = self.field();
        trial.queue.drain(..self.index);
        trial.active = Piece::spawn(trial.queue[0]);
        trial.hold = self.hold;
        trial.rotated = false;
        trial.can_hold = true;
        let left = trial.queue.len() + 1;
        let mut hits = 0;
        for kind in draws(mask) {
            trial.queue.push(kind);
            let clear = pc::solve_from(&trial, left, left, limit, &mut *expired);
            trial.queue.pop();
            stats.expanded += clear.nodes;
            if expired() {
                break;
            }
            if let Some(last) = clear.path.last() {
                // A final hold spends the known reserve. Every spawn fits
                // this low strip, so the last draw can be anything.
                if last.swap {
                    return p.bag.count_ones();
                }
                hits += 1;
            }
        }
        hits
    }
}

// Once all six placements are public, spend a small part of the clear
// budget comparing complete routes. A cheap first drop can force several
// holds or a long tuck later. Keep only a witnessed clear.
struct Finish<'a> {
    position: &'a Position,
    locks: usize,
    expired: &'a mut dyn FnMut() -> bool,
    nodes: usize,
    compare: usize,
    best: i32,
    path: Option<Line>,
}

impl Finish<'_> {
    const LIMIT: usize = 32;

    fn visit(
        &mut self,
        field: &Board,
        index: usize,
        held: Kind,
        lines: usize,
        price: i32,
        line: Line,
    ) {
        let left = self.locks - index;
        if price + left as i32 >= self.best {
            return;
        }
        if left == 0 {
            if lines == 0 && *field == Board::new() {
                self.path = Some(line);
                self.best = price;
            }
            return;
        }
        // Spend extra nodes on shorter routes only after a witnessed
        // clear. Leave the same fallback budget when there is none.
        if self.nodes >= self.compare
            || (self.nodes >= Self::LIMIT && self.path.is_none())
            || (self.expired)()
        {
            return;
        }
        let p = self.position;
        let top = BOARD_HEIGHT - lines;
        if index > 0
            && left > 1
            && prepare::impossible(&field.rows[top..], &p.queue[index..self.locks], held)
        {
            return;
        }
        self.nodes += 1;
        for draw in p.draws(index, Some(held)) {
            if draw.swap && p.queue[index] == held {
                continue;
            }
            let mut start = draw.piece;
            // Keep the actual pose at the root. From clear sky the
            // interior may start at the last empty four-row band.
            if index > 0 {
                start.y = top as i32 - 3;
            }
            let rotated = index == 0 && !draw.swap && p.rotated;
            finesse::routes(
                field,
                start,
                rotated,
                draw.swap,
                |piece, turned, inputs, _| {
                    if piece.y + 1 < top as i32 || price + inputs + (left - 1) as i32 >= self.best {
                        return;
                    }
                    let Some((next, _, cleared)) = placed(field, piece, 0, 0) else {
                        return;
                    };
                    if cleared > lines || next.rows[top + cleared - 1] != 0 {
                        return;
                    }
                    let action = Action {
                        piece,
                        swap: draw.swap,
                        lines: cleared,
                        spin: turned && cleared > 0,
                    };
                    self.visit(
                        &next,
                        index + 1,
                        draw.hold.unwrap(),
                        lines - cleared,
                        price + inputs,
                        line.with(index, action),
                    );
                },
            );
        }
    }
}

// At 88–91 pieces down, a T or a J/L can still cover a short ledge
// after the next reveal. Count the held piece along with visible draws.
#[derive(Clone, Copy)]
pub(super) struct Setup {
    remaining: usize,
    reserve: i32,
}

impl Setup {
    pub(super) fn price(self, field: &Board) -> i32 {
        let occupied = &field.rows[SKY..];
        let height = occupied.len() - occupied.iter().take_while(|&&r| r == 0).count();
        let cells: usize = occupied[occupied.len() - height..]
            .iter()
            .map(|row| row.count_ones() as usize)
            .sum();
        let lines = (4 * self.remaining + cells) / 10;
        if height > lines {
            // The final rows cannot fit. Leave their relative scores alone.
            return 0;
        }
        // A low, sparse field can require building several complete rows
        // before it offers a useful contour for the final six pieces.
        self.reserve + 10 * (lines - height).saturating_sub(1) as i32
    }
}

pub(super) fn setup(turn: usize, step: usize, hold: Kind, next: &[Kind]) -> Setup {
    let elbow = |k: Kind| matches!(k, Kind::J | Kind::L);
    let has_t = hold == Kind::T || next.contains(&Kind::T);
    let has_elbow = elbow(hold) || next.iter().copied().any(elbow);
    Setup {
        remaining: MINIMUM - turn - step - 1,
        reserve: 12 * i32::from(!has_t) + 8 * i32::from(!has_elbow)
            - 6 * i32::from(hold == Kind::T || elbow(hold)),
    }
}

#[cfg(test)]
mod setup_tests {
    use super::*;
    #[test]
    fn a_known_square_and_a_corner_have_different_uses() {
        let b = Board::new();
        // Five placements left after this lock. No hidden choices enter
        // these prices, including after a hold at the last known placement.
        assert_eq!(setup(90, 4, Kind::O, &[]).price(&b), 30);
        assert_eq!(setup(90, 4, Kind::O, &[Kind::T, Kind::L]).price(&b), 10);
        assert_eq!(setup(90, 4, Kind::T, &[Kind::J]).price(&b), 4);
        assert_eq!(setup(90, 4, Kind::J, &[Kind::T]).price(&b), 4);
        assert_eq!(setup(90, 4, Kind::L, &[Kind::T]).price(&b), 4);
        assert_eq!(setup(90, 4, Kind::S, &[Kind::T]).price(&b), 18);
    }
    #[test]
    fn price_leaves_an_overheight_finish_to_the_existing_checks() {
        let mut b = Board::new();
        b.rows[BOARD_HEIGHT - 3..].fill(1);
        b.rows[BOARD_HEIGHT - 1] = 3;
        assert_eq!(setup(91, 4, Kind::O, &[]).price(&b), 0);
        b.rows[BOARD_HEIGHT - 3] = 0;
        b.rows[BOARD_HEIGHT - 2] = 3;
        assert_eq!(setup(91, 4, Kind::O, &[]).price(&b), 20);
    }
}
