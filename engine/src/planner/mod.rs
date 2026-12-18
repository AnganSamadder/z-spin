//! A bounded beam over public previews. Only complete layers may replace
//! a decision. The host independently proves the route to the chosen cells.
use crate::board::{Board, BOARD_HEIGHT, VISIBLE_HEIGHT};
use crate::evaluation::{EvaluationWeights, Strategy};
use crate::pieces::{Piece, PieceType as Kind};
use landings::Mode::{Drops, Exact, FullT};
use line::Line;
use scoring::Chain;

mod blind;
mod finesse;
mod landings;
mod line;
mod memo;
mod pc;
mod prepare;
mod probe;
mod rescue;
mod rollout;
mod scoring;
mod sprint;
#[cfg(test)]
mod tests;
mod wire;

const SKY: usize = BOARD_HEIGHT - VISIBLE_HEIGHT;
const FULL: u32 = 1023;
const ALL: u8 = 127;
// A completed Dig or Sprint outranks any field score. No subsequent piece spawns.
const FINISH: i32 = -1_000_000;

// A reserve has no value once the last gray row is gone.
fn with_reserve(cost: i32, reserve: i32) -> i32 {
    if cost == FINISH {
        FINISH
    } else {
        cost + reserve
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Expansion {
    Exact,
    Fast,
    Unseen,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Style {
    Survival,
    Right,
    Center,
    Spin,
    Twist,
    Tempo,
    Combo,
    Finesse,
    Perfect,
    Classic(Strategy),
}

impl Style {
    fn well(self) -> Option<usize> {
        match self {
            Self::Right => Some(9),
            Self::Center => Some(6),
            _ => None,
        }
    }
}

#[derive(Clone, Debug)]
pub struct Options {
    pub style: Style,
    pub width: usize,
    pub depth: usize,
    pub forecast: bool,
    pub exact_root: bool,
    pub reuse: bool,
    pub continue_play: bool,
    pub adaptive: bool,
    pub finish_dig: bool,
    pub short_forecast: bool,
    pub price_tucks: bool,
    pub carry_costs: bool,
    // Completed locks since the last visible rise in Blind. Never a countdown.
    pub quiet_locks: Option<u8>,
    pub climb: bool,
    pub survival: [i32; 10],
    pub tactics: [i32; 14],
}

impl Default for Options {
    fn default() -> Self {
        Self {
            style: Style::Survival,
            width: 24,
            depth: 6,
            forecast: true,
            exact_root: true,
            reuse: true,
            continue_play: false,
            adaptive: false,
            finish_dig: false,
            short_forecast: false,
            price_tucks: false,
            carry_costs: false,
            quiet_locks: None,
            climb: false,
            survival: scoring::SURVIVAL,
            tactics: scoring::TACTICS,
        }
    }
}

impl Options {
    // Keep the provisional Dig answer on the cheap drop search.
    fn exact_dig(&self) -> bool {
        self.finish_dig && self.exact_root
    }

    // A blind interval is uniformly 5..=15 locks. The possible remaining
    // times are still uniform after observing that nothing has risen yet.
    // Charge each size that would overflow or prevent the next known spawn.
    fn blind_cost(&self, step: usize, field: &Board, next: Option<Piece>) -> i32 {
        let Some(age) = self.quiet_locks else {
            return 0;
        };
        // Skip speculative steps beyond the six-lock training horizon.
        if step >= 6 || !(5..=15).contains(&(usize::from(age) + step + 1)) {
            return 0;
        }
        if self.carry_costs {
            // Sum over all seven possible rises. For a surviving rise the
            // price estimates excess losses over the next 5 pieces under
            // Strong play. Rates flatten at eight free rows, so fifteen
            // before a rise costs nothing. See docs/validation/field/path/aftermath.
            const PRICES: [i32; 15] = [
                4200, 3956, 3464, 2944, 2408, 1829, 1238, 647, 291, 183, 103, 39, 18, 9, 0,
            ];
            let Some(space) = field.rows[SKY..SKY + 15].iter().position(|&r| r != 0) else {
                return 0;
            };
            // Only a rise exactly equal to the available room can
            // obstruct the next spawn without causing overflow.
            let blocked =
                (1..=7).contains(&space) && next.is_some_and(|p| !fits(field, p, space as i32));
            let cost = PRICES[space] + i32::from(blocked) * 244;
            return cost / (15 - i32::from(age)).min(11);
        }
        let top = &field.rows[SKY..SKY + 8];
        let Some(space) = top.iter().position(|&row| row != 0) else {
            return 0;
        };
        // A rise smaller than the empty space cannot touch the next spawn.
        let blocked = space > 0 && next.is_some_and(|p| !fits(field, p, space as i32));
        let losses = 7 - space as i32 + i32::from(blocked);
        600 * losses / (15 - i32::from(age)).min(11)
    }

    fn repair(&self) -> scoring::Repair {
        if self.carry_costs {
            scoring::Repair::Fitted
        } else if self.price_tucks {
            scoring::Repair::Access
        } else {
            scoring::Repair::Standard
        }
    }

    // An O cannot fill a single gap. S and Z need a clear neighbor on
    // one particular side.
    fn reserve(&self, held: Option<Kind>) -> i32 {
        if self.carry_costs {
            return match held {
                Some(Kind::I) => -125,
                Some(Kind::J | Kind::L) => -144,
                Some(Kind::T) => -109,
                Some(Kind::O) => 268,
                Some(Kind::S | Kind::Z) => 127,
                None => 0,
            };
        }
        if !(self.short_forecast || self.exact_dig() || self.price_tucks) {
            return 0;
        }
        let price = match held {
            Some(Kind::I) => -120,
            Some(Kind::J | Kind::L) => -95,
            Some(Kind::T) => -110,
            Some(Kind::O) => 250,
            Some(Kind::S | Kind::Z) => 85,
            None => 0,
        };
        // The visible queue already lets this search plan around the
        // reserve. Give it less influence than in a short forecast.
        if self.price_tucks && !self.climb {
            price * 7 / 10
        } else {
            price
        }
    }

    fn survival_cost(&self, board: &Board, gray: usize, rise: i32) -> i32 {
        scoring::survival(
            scoring::stack(&board.rows[SKY..]),
            gray,
            rise,
            &self.survival,
            self.repair(),
        )
    }
}

#[derive(Clone, Debug)]
pub struct Position {
    field: Board,
    active: Piece,
    // Current type followed by zero to five revealed pieces.
    queue: Vec<Kind>,
    hold: Option<Kind>,
    can_hold: bool,
    rotated: bool,
    gray: usize,
    bag: u8,
    chain: Chain,
    wave: Option<(usize, i32)>,
    // Rows already in flight that become cancelable on locks 2 through 6.
    // Lock 1 includes the ready amount in chain.waiting.
    deliveries: Option<[i32; 5]>,
    // Completed locks when the Sprint finish is within planning range.
    sprint_turn: Option<usize>,
    survival_landings: landings::Mode,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Action {
    pub piece: Piece,
    pub swap: bool,
    pub lines: usize,
    pub spin: bool,
}

#[derive(Default, Debug, Clone, Copy)]
pub struct Stats {
    pub expanded: usize,
    pub reused: usize,
    pub hidden: usize,
    pub blocked: usize,
    pub pressure: usize,
    pub forecast: bool,
    pub interrupted: bool,
    pub scenarios: usize,
    pub contenders: usize,
    pub extension: usize,
}

#[derive(Debug, Clone)]
pub struct Plan {
    pub action: Action,
    line: Line,
    pub alternatives: Vec<Action>,
    pub stats: Stats,
    pub depth: usize,
    pub width: usize,
    pub cost: i32,
}

#[derive(Clone, Copy)]
struct Draw {
    piece: Piece,
    swap: bool,
    index: usize,
    hold: Option<Kind>,
}

#[derive(Clone, Copy)]
struct Node {
    rows: [u16; VISIBLE_HEIGHT],
    hold: Option<Kind>,
    index: usize,
    gray: usize,
    chain: Chain,
    reward: i32,
    cost: i32,
    line: Line,
}

// Hidden rows never survive a lock. Store just the ten occupied bits
// per visible row and reconstruct the full board once per expanded node.
fn compact(board: &Board) -> [u16; VISIBLE_HEIGHT] {
    std::array::from_fn(|i| board.rows[SKY + i] as u16)
}

impl Node {
    fn field(&self) -> Board {
        let mut board = Board::new();
        for (row, &bits) in board.rows[SKY..].iter_mut().zip(&self.rows) {
            *row = u32::from(bits);
        }
        board
    }
}

impl Position {
    pub fn new(field: Board, active: Piece, previews: &[u8]) -> Option<Self> {
        if previews.len() > 5
            || field.rows[..SKY].iter().any(|&r| r != 0)
            || field.rows.iter().any(|&r| r >= FULL)
            || !(-1..40).contains(&active.y)
            || !field.can_place_piece(&active)
        {
            return None;
        }
        let mut queue = Vec::with_capacity(previews.len() + 1);
        queue.push(active.piece_type);
        for &p in previews {
            queue.push(Kind::from_i32(p as i32)?);
        }
        Some(Self {
            field,
            active,
            queue,
            hold: None,
            can_hold: true,
            rotated: false,
            gray: 0,
            bag: ALL,
            chain: Chain::default(),
            wave: None,
            deliveries: None,
            sprint_turn: None,
            survival_landings: landings::Mode::Footprints,
        })
    }

    // A filled hold has a distinct spawn position. Empty hold consumes
    // one more visible draw. The player may already have used hold at root.
    fn draws(&self, cursor: usize, held: Option<Kind>) -> impl Iterator<Item = Draw> + '_ {
        let current = self.queue[cursor];
        let play = Draw {
            piece: if cursor == 0 {
                self.active
            } else {
                Piece::spawn(current)
            },
            swap: false,
            index: cursor + 1,
            hold: held,
        };
        let reserve = if cursor == 0 && !self.can_hold {
            None
        } else {
            held.map(Piece::held)
                .or_else(|| self.queue.get(cursor + 1).copied().map(Piece::spawn))
                .map(|piece| Draw {
                    piece,
                    swap: true,
                    index: cursor + 1 + usize::from(held.is_none()),
                    hold: Some(current),
                })
        };
        std::iter::once(play).chain(reserve)
    }

    // Widen when at least five garbage rows or a stack ten high is in
    // sight. Count a public rise inside our six-piece horizon exactly once.
    fn under_pressure(&self) -> bool {
        let near = self
            .wave
            .filter(|&(turn, _)| turn <= 6)
            .map_or(0, |(_, rows)| rows as usize);
        let peak = VISIBLE_HEIGHT
            - self.field.rows[SKY..]
                .iter()
                .take_while(|&&r| r == 0)
                .count();
        self.gray + near >= 5 || peak + near >= 10
    }

    fn building_combo(&self, step: usize, risen: i32) -> bool {
        if self.chain.streak > 0 || self.chain.waiting > 0 || self.deliveries.is_some() {
            return false;
        }
        // On garbage, finish an established wall or play down to the next
        // opening. An unannounced rise leaves no time to budget a tall build.
        if self.gray > 0 {
            let base = self.field.rows[BOARD_HEIGHT - self.gray - 3];
            let six = 0b11_1111;
            let wall = base & six == six || (base >> 4) & six == six;
            if self.wave.is_none_or(|(_, rows)| rows > 4) || (self.gray > 2 && !wall) {
                return false;
            }
        }

        // Six filled columns 16 high plus the channel use about 100 cells.
        // With at most one preview, aim four rows lower. Each lock
        // adds four cells even when filling an empty hold.
        // Fix the build horizon for this search, then recount at the next lock.
        let target = if self.queue.len() <= 2 { 76 } else { 100 };
        let cells: usize = self.field.rows[SKY..]
            .iter()
            .map(|r| r.count_ones() as usize)
            .sum();
        cells + 4 * step + 9 * (risen as usize) < target
    }

    pub fn search(&self, options: &Options, mut expired: impl FnMut() -> bool) -> Plan {
        // Leave room to dig before committing to another overhang.
        if (options.style == Style::Combo && self.gray >= 7)
            || (options.style == Style::Twist && self.under_pressure())
        {
            let mut rescue = options.clone();
            rescue.style = Style::Survival;
            rescue.adaptive = false;
            return self.search(&rescue, expired);
        }
        let mut stats = Stats::default();
        if let (Style::Finesse, Some(turn)) = (options.style, self.sprint_turn) {
            if let Some(plan) = self.sprint(turn, options, &mut stats, &mut expired) {
                return plan;
            }
        }
        // Price simple routes only in open play. Hand the whole decision to
        // Survival for garbage, a pending attack, a near rise or a high stack.
        if options.style == Style::Finesse
            && self.sprint_turn.is_none()
            && (self.gray > 0
                || self.chain.waiting > 0
                || self
                    .deliveries
                    .is_some_and(|rows| rows.iter().any(|&r| r > 0))
                || self.wave.is_some_and(|(turn, _)| turn <= 6)
                || self.under_pressure())
        {
            let mut rescue = options.clone();
            rescue.style = Style::Survival;
            // Preserve the original Finesse rescue, including its beam order.
            let mut position = self.clone();
            position.survival_landings = Drops;
            return position.search(&rescue, expired);
        }
        let classic = matches!(options.style, Style::Classic(_));
        let stressed = options.adaptive
            && options.style == Style::Survival
            && (options.climb || self.under_pressure());
        let widen = stressed && self.queue.len() == 6;
        let width = options.width.clamp(if widen { 64 } else { 1 }, 128);
        // Empty hold can consume two draws. With a single piece and no preview
        // only the active piece can be planned. Always examine that placement.
        let limit = (self.queue.len() - usize::from(self.hold.is_none())).max(1);
        let horizon = if classic {
            1
        } else {
            options.depth.clamp(1, limit)
        };
        let mut drop = self.active;
        while self.field.can_place_piece(&drop.moved(0, 1)) {
            drop.y += 1;
        }
        // With a full Dig queue, trade half the last layer's speculative
        // forecasts for more setups after the second and third locks.
        let spread = options.exact_dig()
            && options.forecast
            && self.queue.len() == 6
            && horizon == limit
            && width < 48;
        let capacity = if spread {
            (width + width / 2).min(48)
        } else {
            width
        };
        let mut beam = Vec::with_capacity(capacity);
        beam.push(Node {
            rows: compact(&self.field),
            hold: self.hold,
            index: 0,
            gray: self.gray,
            chain: self.chain,
            reward: 0,
            cost: 0,
            line: Line::default().with(
                0,
                Action {
                    piece: drop,
                    swap: false,
                    spin: false,
                    lines: 0,
                },
            ),
        });
        let mut next = Vec::with_capacity(capacity);
        let mut depth = 0;
        let mut last_stand = None;
        let early = if width == sprint::STRONG_WIDTH
            && options.style == Style::Perfect
            && options.forecast
            && matches!(self.sprint_turn, Some(89..=91))
        {
            prepare::endgame::layer(self)
        } else {
            None
        };
        let price_digs = blind::eligible(self, options);
        'layers: for step in 0..horizon {
            next.clear();
            let layer_width = if early.is_some_and(|d| step + 1 < d) {
                48
            } else {
                width
            };
            let pool = if layer_width > width {
                layer_width
            } else if spread && matches!(step, 1 | 2) {
                capacity
            } else if spread && step + 1 == horizon {
                width.div_ceil(2)
            } else if width == sprint::STRONG_WIDTH
                && step == 0
                && options.style == Style::Perfect
                && self.sprint_turn == Some(sprint::LAST_SETUP - 1)
                && self.queue.len() == 6
                && self.hold.is_some()
            {
                // At 94, compare more legal first moves against the last draw.
                64
            } else if width < 48
                && options.style == Style::Perfect
                && prepare::endgame::layer(self) == Some(step + 1)
            {
                // Sprint widens only this comparison layer. Only the
                // usual width advances after ranking, even on interruption.
                if width == sprint::STRONG_WIDTH && step + 1 < 6 {
                    // Only decisions 90–93 compare this many boards.
                    if matches!(self.sprint_turn, Some(89..=91)) {
                        176
                    } else if self.sprint_turn == Some(92) {
                        240
                    } else {
                        112
                    }
                } else {
                    (width * 2).min(48)
                }
            } else {
                width
            };
            let shortlist = blind::shortlist(pool, step, price_digs);
            let mut seen = [0; 256];
            for node in &beam {
                if step > 0 && expired() {
                    stats.interrupted = true;
                    break 'layers;
                }
                self.expand(
                    node,
                    step,
                    options,
                    shortlist,
                    if step == 0 && (classic || options.exact_root) {
                        Expansion::Exact
                    } else {
                        Expansion::Fast
                    },
                    &mut next,
                    &mut seen,
                    &mut stats,
                    &mut last_stand,
                );
                // The first finish wins every tie in this layer.
                if options.exact_dig() && next.first().is_some_and(|n| n.gray == 0) {
                    break;
                }
            }
            if step == 0 && next.is_empty() && !options.exact_root && !classic {
                // Straight drops are insufficient evidence of forced loss.
                self.expand(
                    &beam[0],
                    0,
                    options,
                    width,
                    Expansion::Exact,
                    &mut next,
                    &mut seen,
                    &mut stats,
                    &mut last_stand,
                );
            }
            if next.is_empty() {
                break;
            }
            // Apply each batch once, after the earlier lock has resolved.
            // Nodes that differ only in their upcoming packet get the same
            // addition. Their relative ordering within the layer is unchanged.
            if let Some(rows) = self
                .deliveries
                .and_then(|a| a.get(step).copied())
                .filter(|&r| r > 0)
            {
                for node in &mut next {
                    node.chain.waiting += rows;
                }
            }
            if shortlist > pool {
                blind::order(self, &mut next, pool, step + 1);
            }
            std::mem::swap(&mut beam, &mut next);
            depth += 1;
            if (options.finish_dig && beam[0].gray == 0)
                || (self.sprint_turn.is_some() && beam[0].cost == FINISH)
            {
                break;
            }
            if options.style == Style::Perfect
                && options.forecast
                && options.depth >= self.queue.len()
            {
                prepare::rank(
                    self,
                    &mut beam,
                    depth,
                    width == sprint::STRONG_WIDTH,
                    &mut stats,
                    &mut expired,
                );
                beam.truncate(layer_width);
                // Match the three-layer provisional plan before stopping
                // on a promising setup. Short queues keep their own limit.
                if stats.interrupted || (depth >= 3 && beam[0].reward > 0) {
                    break;
                }
            }
        }
        let mut leader = beam[0];
        if depth == 0 {
            if let Some((_, action)) = last_stand {
                leader.line = leader.line.with(0, action);
            }
        } else if options.style == Style::Tempo
            && options.forecast
            && options.continue_play
            && self.queue.len() == 6
            && depth == limit
            && self.wave.is_none()
        {
            // All scheduled deliveries have entered the beam by now, even
            // if an empty hold consumed a preview. Compare only distinct
            // first moves, keeping the completed beam if time runs out.
            let mut groups = Vec::new();
            for node in &beam {
                rollout::group(&mut groups, *node, node.cost);
            }
            if groups.len() > 1 {
                if let Some(better) = rollout::choose(
                    self,
                    options,
                    &beam,
                    depth,
                    &mut stats,
                    groups,
                    &mut expired,
                ) {
                    leader = better;
                    stats.forecast = true;
                } else {
                    stats.interrupted = true;
                }
            }
        } else if options.forecast
            && options.style == Style::Survival
            && depth == limit
            && !(options.finish_dig && leader.gray == 0)
            && !(options.exact_dig() && beam.iter().all(|n| n.line.starts_like(&leader.line)))
        {
            // Only rank by expectation when the whole frontier has a result.
            let mut best = i32::MAX;
            let mut winner = leader;
            let extend = options.continue_play
                && self.deliveries.is_none()
                && self.chain.waiting == 0
                && (self.queue.len() <= 2 || self.gray >= 5 || stressed);
            let mut groups = Vec::new();
            let slots = if options.exact_dig() { beam.len() } else { 0 };
            let mut replies = vec![[i32::MAX; 7]; slots];
            for (i, n) in beam.iter().enumerate() {
                if expired() {
                    stats.interrupted = true;
                    break;
                }
                let mut own = [i32::MAX; 7];
                let scores = if options.exact_dig() {
                    // After this lock another draw is public. Each draw
                    // can choose its best continuation of the same move.
                    // Never mix replies to different first moves.
                    let index = beam[..i]
                        .iter()
                        .position(|b| b.line.starts_like(&n.line))
                        .unwrap_or(i);
                    &mut replies[index]
                } else {
                    &mut own
                };
                let cost = self.average(n, depth + 1, options, &mut stats, scores);
                if extend {
                    rollout::group(&mut groups, *n, cost);
                }
                if cost < best {
                    best = cost;
                    winner = *n;
                }
            }
            if !stats.interrupted {
                stats.forecast = true;
                leader = winner;
                if groups.len() > 1 {
                    if let Some(better) = rollout::choose(
                        self,
                        options,
                        &beam,
                        depth,
                        &mut stats,
                        groups,
                        &mut expired,
                    ) {
                        leader = better;
                    } else {
                        stats.interrupted = true;
                    }
                }
            }
        }
        let mut alternatives = Vec::new();
        for n in &beam {
            if alternatives.len() == 3 {
                break;
            }
            if depth > 0 && !n.line.starts_like(&leader.line) {
                let action = n.line.at(0);
                if !alternatives.contains(&action) {
                    alternatives.push(action);
                }
            }
        }
        let mut plan = Plan {
            action: leader.line.at(0),
            line: leader.line,
            alternatives,
            stats,
            depth,
            width,
            cost: leader.cost,
        };
        if depth < 3 && self.wave.is_some() {
            self.rescue(options, &mut plan, expired);
        }
        plan
    }

    fn interior(&self, n: &Node, options: &Options) -> landings::Mode {
        // Footprints have no spin metadata. Never use them for attack credit.
        if options.style == Style::Survival
            && (!options.finish_dig || options.exact_root)
            && n.chain.waiting == 0
            && self.deliveries.is_none()
        {
            self.survival_landings
        } else {
            Drops
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn expand(
        &self,
        node: &Node,
        step: usize,
        options: &Options,
        width: usize,
        expansion: Expansion,
        next: &mut Vec<Node>,
        seen: &mut SeenBoards,
        stats: &mut Stats,
        last_stand: &mut Option<(i32, Action)>,
    ) {
        // In rising garbage, a cheap final board can hide a
        // dangerous route to get there. Charge one twelfth of each earlier
        // board. Adding the reward back recovers its price in isolation.
        let prior = if options.climb || options.carry_costs {
            node.reward - (node.cost + node.reward) / 12
        } else {
            node.reward
        };
        let current = self.queue[node.index];
        let sprint = self
            .sprint_turn
            .filter(|_| options.exact_root && self.queue.len() == 6 && self.hold.is_some());
        // Charge less per command while the forecast is still uncertain.
        let price = match sprint {
            Some(93) => 8,
            Some(87 | 88) => 4,
            Some(89..=92) if options.width == sprint::STRONG_WIDTH => 2,
            _ => 0,
        };
        let short_routes = step == 0 && options.style == Style::Perfect && price > 0;
        let recovery = sprint.filter(|&turn| turn >= sprint::LAST_SETUP);
        let combo = options.style == Style::Combo;
        let twist = options.style == Style::Twist;
        let setup = combo && self.building_combo(step, node.chain.risen);
        let before = node.field();
        // Clearing 40 lines removes 400 cells. At lock 100 + n, at most
        // 4n cells may remain, even if the clear overshot the target.
        let spare = self
            .sprint_turn
            .and_then(|t| (t + step + 1).checked_sub(sprint::MINIMUM));
        let classic = if let Style::Classic(strategy) = options.style {
            let mut weights = EvaluationWeights::new(strategy);
            if current == Kind::I
                || self.queue.get(1) == Some(&Kind::I)
                || self.hold == Some(Kind::I)
            {
                weights.well_depth_without_i_penalty = 0.0;
            }
            Some((weights, before.get_evaluation_metrics().2))
        } else {
            None
        };
        for Draw {
            piece,
            swap,
            index,
            hold,
        } in self.draws(node.index, node.hold)
        {
            // A simulated tail must not let the player choose a particular
            // replacement from an empty hold with no previews.
            if expansion == Expansion::Unseen && swap && node.hold.is_none() {
                continue;
            }
            // The memoized board price is independent of the reserve.
            let mut reserve = options.reserve(hold);
            // The known queue can still put a poor reserve to use.
            // Only charge its full price at the Dig forecast.
            if options.exact_dig() {
                reserve /= 2;
            }
            let sprint_setup = match (sprint, hold) {
                (Some(turn @ 88..=91), Some(held))
                    if options.style == Style::Perfect
                        && options.width == sprint::STRONG_WIDTH
                        && options.forecast =>
                {
                    Some(sprint::setup(turn, step, held, &self.queue[index..]))
                }
                _ => None,
            };
            let upcoming = self.queue.get(index).copied().map(Piece::spawn);
            let near = |kind| {
                hold == Some(kind)
                    || self.queue[index..(index + 3).min(self.queue.len())].contains(&kind)
            };
            let t_near = near(Kind::T);
            let i_near = near(Kind::I);
            let tempo = options.style == Style::Tempo;
            let wave = self.arrival(step + 1);
            let rotated = !swap && step == 0 && self.rotated;
            // Only the height of a future wave is public. Leave the new
            // holes out of the board. Translate each future spawn and the
            // lock-out boundary together, including filled-slot swaps.
            let mode =
                if expansion == Expansion::Exact || (step == 0 && piece.piece_type == Kind::T) {
                    Exact
                } else if matches!(options.style, Style::Spin | Style::Tempo | Style::Combo)
                    && piece.piece_type == Kind::T
                {
                    FullT
                } else if twist && piece.piece_type != Kind::T {
                    // Covered placements need the full kick graph, even in
                    // the interior. Keep T-spin recognition on its own path.
                    landings::Mode::Footprints
                } else if step == 1
                    && sprint == Some(92)
                    && options.style == Style::Perfect
                    && options.width == sprint::STRONG_WIDTH
                    && self.bag.count_ones() == 6
                {
                    // The reply on 94 can also slide or turn under a ledge.
                    // This forecast needs occupied cells, not spin credit.
                    landings::Mode::Footprints
                } else if step > 0 {
                    self.interior(node, options)
                } else {
                    Drops
                };
            let risen = node.chain.risen;
            if step > 0
                && options.reuse
                && options.style == Style::Survival
                && node.chain.waiting == 0
                && self.deliveries.is_none()
            {
                let mask = upcoming
                    .map(|p| 1 << p.piece_type as u8)
                    .unwrap_or(self.bag);
                let mut chain = node.chain;
                chain.risen += wave;
                // Only insertion can change this bound during a visit.
                // Most siblings miss it without needing a decoded pose.
                let mut cutoff = next.get(width - 1).map(|n| n.cost);
                memo::Trial {
                    node,
                    field: &before,
                    piece,
                    options,
                    mode,
                    wave,
                }
                .visit(mask, false, stats, |price| {
                    let cost = with_reserve(price.cost, reserve) - prior;
                    if cutoff.is_some_and(|c| cost >= c) {
                        return;
                    }
                    // Materialize only accepted children. Never reuse the
                    // previous root choice or the previous reveal's hold.
                    let p = price.landing(piece.piece_type);
                    let mut field = before;
                    let (gray, lines) =
                        place(&mut field, p, node.gray, risen).expect("cached legal placement");
                    // The cache holds only the board price. The observation
                    // clock and the next spawn can differ between searches.
                    let risk = options.blind_cost(step, &field, upcoming);
                    let cost = cost + risk;
                    if cutoff.is_some_and(|c| cost >= c) {
                        return;
                    }
                    insert(
                        next,
                        seen,
                        Node {
                            rows: compact(&field),
                            hold,
                            index,
                            gray,
                            chain,
                            reward: prior - risk,
                            cost,
                            line: node.line.with(
                                step,
                                Action {
                                    piece: p,
                                    swap,
                                    spin: false,
                                    lines,
                                },
                            ),
                        },
                        width,
                    );
                    cutoff = next.get(width - 1).map(|n| n.cost);
                });
                continue;
            }
            let mut consider = |landing: Piece, turned: bool, inputs: i32, lowered: bool| {
                stats.expanded += 1;
                let mut field = before;
                let Some((gray, lines)) = place(&mut field, landing, node.gray, risen) else {
                    stats.hidden += 1;
                    return;
                };
                let spin = turned && lines != 0;
                let action = Action {
                    piece: landing,
                    swap,
                    spin,
                    lines,
                };
                let used_t = landing.piece_type == Kind::T;
                let (mut chain, gain) =
                    if tempo || combo || node.chain.waiting > 0 || self.deliveries.is_some() {
                        let perfect = lines > 0
                            && node.chain.risen == 0
                            && field.rows[SKY..].iter().all(|&r| r == 0);
                        node.chain
                            .apply(lines, spin, perfect, used_t, step, &options.tactics)
                    } else {
                        (node.chain, 0)
                    };
                chain.risen += wave;
                let rise = chain.risen;
                let lives = |p| fits(&field, p, rise);
                // Every spawn occupies only hidden rows and the top visible row.
                let finished = (options.finish_dig && gray == 0)
                    || spare.is_some_and(|n| sprint::cells(&field) <= 4 * n);
                let valid = finished
                    || (rise == 0 && field.rows[SKY] == 0)
                    || match upcoming {
                        Some(piece) => lives(piece),
                        None => draws(self.bag).all(|kind| lives(Piece::spawn(kind))),
                    };
                if !valid {
                    if rise > 0 {
                        stats.pressure += 1;
                    } else {
                        stats.blocked += 1;
                    }
                    if step == 0 {
                        // Prefer a visible clear to an early lock-out. When the
                        // next draw is unknown, maximize the number that fit.
                        let chances = if upcoming.is_some() {
                            0
                        } else {
                            draws(self.bag).filter(|&k| lives(Piece::spawn(k))).count() as i32
                        };
                        let rank = 100 * chances + 8 * lines as i32 + i32::from(spin);
                        if last_stand.is_none_or(|(prev, _)| rank > prev) {
                            *last_stand = Some((rank, action));
                        }
                    }
                    return;
                }
                let mut reward = prior
                    + match options.style {
                        Style::Tempo => gain,
                        Style::Combo if setup => -115 * lines as i32,
                        // The attack bonus stops increasing at the ninth clear.
                        Style::Combo if lines > 0 => gain + 35 * (chain.streak - 1).min(8),
                        Style::Combo => 0,
                        Style::Finesse => {
                            let commands = if step == 0 {
                                inputs
                            } else {
                                finesse::estimate(landing) + i32::from(swap)
                            };
                            let price =
                                finesse::price(commands, lowered || turned, self.queue.len());
                            // When the clear search misses, give line 40
                            // priority over a short route.
                            if recovery.is_some() {
                                -price / 4
                            } else {
                                -price
                            }
                        }
                        Style::Right | Style::Center => {
                            if lines == 4 {
                                // Only a vertical I can span four rows.
                                // Its east orientation sits right of the pivot.
                                let x = landing.x + i32::from(landing.rotation == 1);
                                if options.style.well() == Some(x as usize) {
                                    180
                                } else {
                                    36
                                }
                            } else {
                                -18 * lines as i32
                            }
                        }
                        Style::Twist => twist_reward(&before, piece, landing, lines, step, rotated),
                        Style::Spin if spin => [0, 75, 400, 760][lines],
                        Style::Spin if lines == 4 => 20,
                        Style::Spin => -3 * lines as i32 - 30 * i32::from(used_t),
                        Style::Perfect if short_routes => -price * inputs,
                        Style::Survival | Style::Perfect | Style::Classic(_) => 0,
                    };
                let cost = if finished {
                    FINISH
                } else if let Some((weights, holes)) = &classic {
                    let score = crate::search::score_after(&field, lines, weights, *holes);
                    (500 * i32::from(swap)) - (score * 1000.0).round() as i32
                } else if options.style == Style::Perfect {
                    // Before 90, targeting the next five-lock cycle
                    // would reward a clear five placements too early.
                    let left = match sprint {
                        Some(t @ 84..=88) => sprint::MINIMUM - t - step - 1,
                        _ => options.depth.min(self.queue.len()) - step,
                    };
                    prepare::value(&field, left) + sprint_setup.map_or(0, |s| s.price(&field))
                } else if tempo && self.queue.len() == 1 {
                    // With no preview, favor a level surface. Score the board
                    // in Tempo units while retaining this lock's attack reward.
                    let mut weights = options.survival;
                    // Above twelve rows, leave space for a rise before the next spawn.
                    weights[7] = 32;
                    scoring::value(&field, gray, rise, Style::Survival, &weights, false, false) / 16
                } else if tempo {
                    scoring::tempo(&field, gray, chain, t_near, i_near, &options.tactics)
                } else if options.style == Style::Survival {
                    options.survival_cost(&field, gray, rise)
                } else if twist {
                    // Spin's stack price without a T-slot bonus. A potential
                    // twist affects this layer only, never the attack chain.
                    scoring::value(
                        &field,
                        gray,
                        rise,
                        Style::Spin,
                        &options.survival,
                        false,
                        false,
                    ) - prepare::twist(&field, hold, &self.queue[index..])
                } else if combo {
                    scoring::combo(&field, gray, chain, setup, &options.survival)
                } else {
                    scoring::value(
                        &field,
                        gray,
                        rise,
                        options.style,
                        &options.survival,
                        t_near,
                        i_near,
                    )
                };
                // A short route can leave work for a later turn. Keep a share
                // of each intermediate board cost alongside command costs.
                if finished {
                    reward = 0;
                } else if options.style == Style::Finesse {
                    reward -= cost / 4;
                }
                let mut cost = with_reserve(cost - reward, reserve);
                if let Some(turn) = recovery.filter(|_| !finished) {
                    cost += sprint::overflow(&field, turn + step + 1);
                }
                let risk = options.blind_cost(step, &field, upcoming);
                cost += risk;
                reward -= risk;
                // Most candidates miss the cutoff. Avoid copying those boards into nodes.
                if next.len() == width && cost >= next.last().unwrap().cost {
                    return;
                }
                insert(
                    next,
                    seen,
                    Node {
                        rows: compact(&field),
                        hold,
                        index,
                        gray,
                        chain,
                        reward,
                        cost,
                        line: node.line.with(step, action),
                    },
                    width,
                );
            };
            if short_routes || (step == 0 && options.style == Style::Finesse) {
                finesse::routes(&before, piece, rotated, swap, consider);
            } else {
                landings::visit(&before, piece, risen, mode, rotated, |p, turned| {
                    consider(p, turned, 0, false)
                });
            }
        }
    }

    fn arrival(&self, ply: usize) -> i32 {
        self.wave
            .filter(|&(when, _)| when == ply)
            .map_or(0, |(_, rows)| rows)
    }

    fn average(
        &self,
        n: &Node,
        ply: usize,
        options: &Options,
        stats: &mut Stats,
        scores: &mut [i32; 7],
    ) -> i32 {
        // After consuming all previews, a held piece is a guaranteed choice.
        // With an empty hold one known active remains and the next draw can
        // be taken by holding it. With no previews or held piece there is
        // no fixed choice. Evaluate every possible spawn by itself.
        let fixed = n
            .hold
            .map(Piece::held)
            .or_else(|| self.queue.get(n.index).copied().map(Piece::spawn));
        let field = n.field();
        let wave = self.arrival(ply);
        let mode = self.interior(n, options);
        let mut price = |piece| extra(n, &field, piece, wave, options, mode, stats);
        let fixed_cost = fixed.map(&mut price);
        // If we never held, the fixed piece is the last visible one.
        let kept = options.reserve(fixed.map(|p| p.piece_type));
        draws(self.bag)
            .map(|kind| {
                let use_draw = with_reserve(price(Piece::spawn(kind)), kept);
                let cost = fixed_cost.map_or(use_draw, |cost| {
                    use_draw.min(with_reserve(cost, options.reserve(Some(kind))))
                });
                let cost = cost - n.reward;
                let best = &mut scores[kind as usize];
                *best = (*best).min(cost);
                *best
            })
            .sum()
    }
}

fn draws(mask: u8) -> impl Iterator<Item = Kind> {
    (0..7)
        .filter(move |k| mask & (1 << k) != 0)
        .map(|k| Kind::from_i32(k).unwrap())
}

fn extra(
    n: &Node,
    before: &Board,
    active: Piece,
    wave: i32,
    options: &Options,
    mode: landings::Mode,
    stats: &mut Stats,
) -> i32 {
    let mut best = 1_000_000;
    if options.reuse && n.chain.waiting == 0 {
        memo::Trial {
            node: n,
            field: before,
            piece: active,
            options,
            mode,
            wave,
        }
        .visit(ALL, true, stats, |price| best = best.min(price.cost));
        return best;
    }
    landings::visit(before, active, n.chain.risen, mode, false, |landing, _| {
        stats.expanded += 1;
        let mut field = *before;
        let Some((gray, lines)) = place(&mut field, landing, n.gray, n.chain.risen) else {
            stats.hidden += 1;
            return;
        };
        if options.finish_dig && gray == 0 {
            best = FINISH;
            return;
        }
        let mut rise = n.chain.risen + wave;
        if lines == 0 {
            rise += n.chain.waiting.min(6);
        }
        if (field.rows[SKY] != 0 || rise > 0)
            && !draws(ALL).all(|k| fits(&field, Piece::spawn(k), rise))
        {
            stats.blocked += 1;
            return;
        }
        best = best.min(options.survival_cost(&field, gray, rise));
    });
    best
}

// Hidden cells end the game before line clears. Garbage occupies a contiguous
// suffix of one-gap rows, a property checked when decoding each observation.
#[inline(always)]
fn placed(before: &Board, p: Piece, gray: usize, risen: i32) -> Option<(Board, usize, usize)> {
    let mut field = *before;
    let (gray, lines) = place(&mut field, p, gray, risen)?;
    Some((field, gray, lines))
}

// Keep the scratch board in the caller to avoid a second full copy in
// the WASM scoring loops. Discard it on failure after a partial lock.
#[inline(always)]
fn place(field: &mut Board, p: Piece, gray: usize, risen: i32) -> Option<(usize, usize)> {
    // Search boards have no full rows before the lock. Only the four mask
    // rows can clear. Going top to bottom keeps unvisited rows at their
    // original indices, including the boundary of the garbage suffix.
    let mut dug = 0;
    let mut lines = 0;
    let mut lock = |dy: i32, mask: u16| {
        if mask == 0 {
            return Some(());
        }
        let row = p.y.checked_add(dy)? as usize;
        let cells = field.rows.get_mut(row)?;
        if row < SKY + risen as usize || *cells & u32::from(mask) != 0 {
            return None;
        }
        *cells |= u32::from(mask);
        if *cells == FULL {
            dug += usize::from(row >= BOARD_HEIGHT - gray);
            lines += 1;
            field.rows.copy_within(SKY - 1..row, SKY);
        }
        Some(())
    };
    // Spell out the four offsets so WASM can unroll the mask checks.
    let [above, pivot, below, bottom] = p.get_mask()?;
    lock(-1, above)?;
    lock(0, pivot)?;
    lock(1, below)?;
    lock(2, bottom)?;
    Some((gray - dug, lines))
}

// Grounded before the lock. Check the remaining exits before removing lines.
fn wedged(board: &Board, piece: Piece) -> bool {
    !matches!(piece.piece_type, Kind::T | Kind::O)
        && [(0, -1), (-1, 0), (1, 0)]
            .into_iter()
            .all(|(x, y)| !board.can_place_piece(&piece.moved(x, y)))
}

#[inline]
fn twist_reward(
    board: &Board,
    start: Piece,
    p: Piece,
    lines: usize,
    step: usize,
    rotated: bool,
) -> i32 {
    // A reachable, immobile piece cannot have entered by translation.
    // A manual start already there needs an actual preceding rotation.
    if lines == 0
        || !wedged(board, p)
        || (step == 0 && !rotated && finesse::canonical(start) == finesse::canonical(p))
    {
        return -40 * i32::from(p.piece_type == Kind::Z);
    }
    // Favor Z and multi-line clears. An I under a ledge often clears
    // just one row. Discount later locks by five percent per step.
    let bonus = match p.piece_type {
        Kind::Z => 50 + 150 * lines as i32,
        Kind::I => 75,
        _ => 0,
    };
    ([0, 125, 450, 1000, 1600][lines] + bonus) * (20 - step as i32) / 20
}

fn fits(field: &Board, spawn: Piece, rise: i32) -> bool {
    if rise == 0 {
        return field.can_place_piece(&spawn);
    }
    rise <= 20
        && field.rows[SKY..SKY + rise as usize].iter().all(|&r| r == 0)
        && field.can_place_piece(&spawn.moved(0, rise))
}

// A missing bit rules out a duplicate in this layer. Never clear a bit
// on eviction. Collisions and stale bits only trigger the full comparison.
type SeenBoards = [u64; 256];

fn insert(beam: &mut Vec<Node>, seen: &mut SeenBoards, node: Node, width: usize) {
    let mut h = 0u32;
    for &[lo, hi] in node.rows.as_chunks::<2>().0 {
        h = h.rotate_left(7) ^ u32::from(lo) ^ (u32::from(hi) << 16);
    }
    // Use the top 14 bits to address the 16,384-bit filter.
    let index = (h.wrapping_mul(0x9e37_79b9) >> 18) as usize;
    let word = &mut seen[index / 64];
    let bit = 1 << (index % 64);
    if *word & bit == 0 {
        *word |= bit;
    } else if let Some(index) = beam.iter().position(|old| {
        // Compare complete futures. Queue, bag and waves are layer constants.
        old.rows == node.rows
            && old.index == node.index
            && old.hold == node.hold
            && old.gray == node.gray
            && old.chain == node.chain
    }) {
        if node.cost >= beam[index].cost {
            return;
        }
        beam.remove(index);
    }
    let at = beam.partition_point(|n| n.cost <= node.cost);
    if at == width {
        return;
    }
    if beam.len() == width {
        beam.pop();
    }
    beam.insert(at, node);
}
