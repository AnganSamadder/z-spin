//! Shortest perfect clear on a static field, using only revealed draws.
use super::*;
use crate::pieces::SHAPES;
use std::collections::HashSet;

#[cfg(test)]
mod tests;

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub(super) enum Status {
    #[default]
    Impossible = 0,
    Solved = 1,
    Interrupted = 2,
    Pressure = 3,
}

#[derive(Default)]
pub(super) struct Clear {
    pub status: Status,
    pub path: Vec<Action>,
    pub nodes: usize,
    pub reused: usize,
}

struct Search<F> {
    limit: usize,
    expired: F,
    sprint: bool,
    floating: bool,
    result: Clear,
    // Rows, next draw, hold, locks remaining. Only memoize exhausted nodes.
    dead: HashSet<([u16; VISIBLE_HEIGHT], usize, Option<Kind>, usize)>,
}

pub(super) fn solve(
    p: &Position,
    depth: usize,
    limit: usize,
    expired: impl FnMut() -> bool,
) -> Clear {
    solve_from(p, 1, depth, limit, expired)
}

// Sprint needs a clear at a particular lock. An earlier one can leave
// an impossible two-row finish, even if the six-lock solution exists.
pub(super) fn solve_from(
    p: &Position,
    first: usize,
    depth: usize,
    limit: usize,
    expired: impl FnMut() -> bool,
) -> Clear {
    // Stop before a public rise. Unknown gaps cannot prove impossibility.
    let depth = depth.min(p.queue.len());
    let horizon = if p.chain.waiting > 0 {
        0
    } else {
        p.wave.map_or(depth, |(turn, _)| depth.min(turn - 1))
    };
    let horizon = p
        .deliveries
        .and_then(|a| a.iter().position(|&rows| rows > 0))
        .map_or(horizon, |index| horizon.min(index + 1));
    let mut search = Search {
        limit,
        expired,
        sprint: first > 1,
        floating: p.field.rows.windows(2).any(|r| r[0] != 0 && r[1] == 0),
        result: Clear::default(),
        dead: HashSet::new(),
    };
    let cells = p
        .field
        .rows
        .iter()
        .map(|r| r.count_ones() as usize)
        .sum::<usize>();
    // Each lock adds four cells and each clear removes ten per row.
    // Only depths congruent modulo five can work. Try the shorter one first.
    for locks in first..=horizon {
        let total = cells + 4 * locks;
        if !total.is_multiple_of(10) {
            continue;
        }
        search.result.status = search.visit(p, &p.field, 0, p.hold, locks, total / 10);
        if search.result.status != Status::Impossible {
            break;
        }
    }
    let mut result = search.result;
    if result.nodes > 0 && (search.expired)() {
        result.status = Status::Interrupted;
        result.path.clear();
    } else if result.status == Status::Impossible && horizon < depth {
        result.status = Status::Pressure;
    }
    result.path.reverse();
    result
}

// Every occupied row must clear. A grounded placement cannot introduce a
// blank row under the stack. Allow pre-existing floating rows in puzzles.
fn band(field: &Board, lines: usize, floating: bool) -> Option<&[u32]> {
    if floating {
        let rows = &field.rows[SKY..];
        return (rows.iter().filter(|&&r| r != 0).count() <= lines).then_some(rows);
    }
    let top = BOARD_HEIGHT - lines;
    if field.rows[top - 1] != 0 {
        return None;
    }
    let rows = &field.rows[top..];
    // A column filled over the entire band stays filled across every clear.
    // No piece can straddle it, so the gaps on either side come in fours.
    let mut walls = rows.iter().fold(FULL, |w, r| w & r);
    while walls != 0 {
        let left = (1 << walls.trailing_zeros()) - 1;
        let gaps: u32 = rows.iter().map(|r| (!r & left).count_ones()).sum();
        if !gaps.is_multiple_of(4) {
            return None;
        }
        walls &= walls - 1;
    }
    Some(rows)
}

// Intersect the four shifted gap masks to try every column at once.
// Ignore gravity here. The movement graph still proves every landing.
fn room(rows: &[u32], kind: Kind) -> bool {
    SHAPES[kind as usize].iter().any(|cells| {
        let first = cells.iter().map(|c| c.1).min().unwrap();
        let last = cells.iter().map(|c| c.1).max().unwrap();
        rows.windows(last - first + 1).any(|window| {
            cells.iter().fold(u32::MAX, |xs, &(x, y)| {
                xs & ((FULL ^ window[y - first]) << (3 - x))
            }) != 0
        })
    })
}

impl<F: FnMut() -> bool> Search<F> {
    fn visit(
        &mut self,
        p: &Position,
        field: &Board,
        cursor: usize,
        held: Option<Kind>,
        left: usize,
        lines: usize,
    ) -> Status {
        if left == 0 {
            return if *field == Board::new() {
                Status::Solved
            } else {
                Status::Impossible
            };
        }
        // Spawn happens before the next hold becomes available.
        if lines > 4 * left
            || (cursor > 0 && !field.can_place_piece(&Piece::spawn(p.queue[cursor])))
        {
            return Status::Impossible;
        }
        let Some(rows) = band(field, lines, self.floating) else {
            return Status::Impossible;
        };
        let key = (compact(field), cursor, held, left);
        if self.dead.contains(&key) {
            self.result.reused += 1;
            return Status::Impossible;
        }
        if self.sprint && !self.floating && cursor > 0 && left > 1 {
            if (self.expired)() {
                return Status::Interrupted;
            }
            if held.is_some_and(|k| prepare::impossible(rows, &p.queue[cursor..cursor + left], k)) {
                return Status::Impossible;
            }
        }
        // Empty hold consumes another draw. Every lock needs a known active.
        let mut choices = p
            .draws(cursor, held)
            .filter(|d| d.index + left - 1 <= p.queue.len() && room(rows, d.piece.piece_type))
            .peekable();
        if choices.peek().is_none() {
            return Status::Impossible;
        }
        if self.result.nodes == self.limit || (self.expired)() {
            return Status::Interrupted;
        }
        self.result.nodes += 1;
        // In clear sky every rotation can be made at the centre and slid
        // to any legal column. Start at the last fully empty four-row band.
        let sky = field
            .rows
            .iter()
            .position(|&r| r != 0)
            .unwrap_or(BOARD_HEIGHT) as i32
            - 3;
        for mut draw in choices {
            if draw.piece.y >= 1 && draw.piece.y < sky {
                draw.piece.y = sky;
            }
            let rotated = cursor == 0 && !draw.swap && p.rotated;
            let mut status = Status::Impossible;
            landings::visit(
                field,
                draw.piece,
                0,
                landings::Mode::Exact,
                rotated,
                |piece, turned| {
                    if status != Status::Impossible
                        || piece.y + 1 < (BOARD_HEIGHT - rows.len()) as i32
                    {
                        return;
                    }
                    let Some((after, _, cleared)) = placed(field, piece, 0, 0) else {
                        return;
                    };
                    if cleared > lines {
                        return;
                    }
                    status =
                        self.visit(p, &after, draw.index, draw.hold, left - 1, lines - cleared);
                    if status == Status::Solved {
                        self.result.path.push(Action {
                            piece,
                            lines: cleared,
                            swap: draw.swap,
                            spin: turned && cleared > 0,
                        });
                    }
                },
            );
            if status != Status::Impossible {
                return status;
            }
        }
        self.dead.insert(key);
        Status::Impossible
    }
}
