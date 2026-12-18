use super::{Exchange, Field, Landing, Pressure, Weights, NONE, O};

#[derive(Debug, Clone)]
pub struct View {
    pub field: Field,
    pub gray: u8,
    pub hold: u8,
    pub can_hold: bool,
    pub pressure: Pressure,
    pub queue: [u8; 6],
    pub unseen: u8,
    pub locked: u16,
}

#[derive(Clone, Copy, Debug)]
pub struct Options {
    pub width: usize,
    pub weights: Weights,
    pub branches: usize,
    pub continuation: usize,
    pub span: usize,
    pub cap: i32,
    pub prior: i32,
    pub carry: i32,
    pub memo: usize,
    pub model: usize,
    pub scale: i32,
    pub tail: i32,
    pub enrich: i32,
}
impl Default for Options {
    fn default() -> Self {
        Self {
            width: 96,
            weights: Weights::default(),
            branches: 0,
            continuation: 24,
            span: 2,
            cap: 150,
            prior: 0,
            carry: 0,
            memo: 13,
            model: 0,
            scale: 70,
            tail: 0,
            enrich: 0,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub struct Decision {
    pub landing: Landing,
    pub swap: bool,
    pub exchange: Exchange,
    pub lines: u8,
    pub chain: Pressure,
    pub score: i32,
    pub nodes: u32,
    pub depth: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct State {
    pub field: Field,
    pub chain: Pressure,
    pub hold: u8,
    pub gray: u8,
    pub cells: u16,
    pub risen: u8,
    pub(crate) cursor: u8,
    pub(crate) clutch: bool,
    // A blocked manual hold can still lock. The referee queues a
    // single automatic swap at the next successful ordinary spawn.
    pub(crate) forced: bool,
}

#[derive(Debug, Clone, Copy)]
struct Node {
    state: State,
    root: u16,
    path: i32,
    rank: i32,
    order: u32,
    second: Option<(Landing, bool)>,
}

impl State {
    #[inline]
    fn spawn(&self, p: u8) -> Option<u8> {
        let top = (22 + u8::from(p == O)).checked_sub(self.risen)?;
        self.field.spawn_at(p, top, self.clutch)
    }
    fn hash(&self) -> usize {
        let mut h =
            (self.hold as u64) << 41 | (self.chain.charge as u64) << 22 | self.chain.combo as u64;
        for &c in &self.field.0 {
            h = h.wrapping_mul(0x9e3779b1) ^ c;
        }
        (h.wrapping_mul(0x9e3779b97f4a7c15) >> 32) as usize
    }
}

impl Node {
    fn key(&self) -> (i32, u32) {
        (-self.rank, self.order)
    }
}

#[derive(Default)]
struct Beam {
    pool: Vec<Node>,
    cutoff: i32,
    seen: Vec<usize>,
    keys: Vec<u64>,
    kept: Vec<Node>,
}
impl Beam {
    fn reset(&mut self, width: usize) {
        self.pool.clear();
        self.cutoff = i32::MIN;
        self.seen
            .resize((4 * width).next_power_of_two(), usize::MAX);
    }
    #[inline]
    fn add(&mut self, candidate: Node, width: usize) {
        if candidate.rank <= self.cutoff {
            return;
        }
        self.pool.push(candidate);
        if self.pool.len() >= width * 3 {
            self.prune(width);
        }
    }
    fn prune(&mut self, width: usize) {
        // Equal ranks already follow arrival order in the pool. A previous
        // trim preserved that order, and new arrivals always come later.
        // Sort one word per candidate instead of moving the field per comparison.
        self.keys.clear();
        self.keys.extend(self.pool.iter().enumerate().map(|(i, n)| {
            let rank = (!n.rank as u32) ^ 0x8000_0000;
            (u64::from(rank) << 32) | i as u64
        }));
        let front = self.keys.len();
        self.keys[..front].sort_unstable();
        self.kept.clear();
        self.seen.fill(usize::MAX);
        let mask = self.seen.len() - 1;
        'item: for j in 0..self.keys.len() {
            let i = self.keys[j] as u32 as usize;
            let mut id = self.pool[i].state.hash() & mask;
            while self.seen[id] != usize::MAX {
                if self.pool[i].state == self.kept[self.seen[id]].state {
                    continue 'item;
                }
                id = (id + 1) & mask;
            }
            self.seen[id] = self.kept.len();
            self.kept.push(self.pool[i]);
            if self.kept.len() == width {
                self.cutoff = self.pool[i].rank;
                break;
            }
        }
        std::mem::swap(&mut self.pool, &mut self.kept);
    }
}

#[derive(Default)]
pub struct Search {
    memory: crate::reuse::Memory,
    current: Vec<Node>,
    next: Beam,
    roots: Vec<Decision>,
    frontier: Vec<Node>,
    costs: Vec<i32>,
    trial: Vec<i32>,
    planned: Option<(Field, u8, u16, Landing, bool)>,
}

impl Search {
    pub fn choose(&mut self, v: &View, opts: &Options) -> Option<Decision> {
        self.choose_until(v, opts, || false)
    }
    /// Finish the first complete legal layer, even when the caller already
    /// ran out of time. An interruption never gets a vote from an incomplete
    /// layer or a subset of the hypothetical continuations.
    pub fn choose_until(
        &mut self,
        v: &View,
        opts: &Options,
        mut expired: impl FnMut() -> bool,
    ) -> Option<Decision> {
        let width = opts.width;
        self.memory.begin(&opts.weights, opts.memo);
        assert!((1..=2048).contains(&width));
        self.roots.clear();
        self.current.clear();
        let mut draws = [NONE; 16];
        draws[..6].copy_from_slice(&v.queue);
        let count = if v.unseen.count_ones() == 1 {
            draws[6] = v.unseen.trailing_zeros() as u8;
            7
        } else {
            6
        };
        let initial = State {
            field: v.field,
            chain: v.pressure,
            hold: v.hold,
            gray: v.gray,
            cells: v
                .field
                .0
                .iter()
                .map(|&c| (c >> v.gray).count_ones() as u16)
                .sum(),
            risen: 0,
            cursor: 0,
            clutch: v.pressure.combo > 0,
            // Public inputs already contain the result of any auto-swap.
            forced: false,
        };
        self.current.push(Node {
            state: initial,
            root: 0,
            path: 0,
            rank: 0,
            order: 0,
            second: None,
        });
        let mut nodes = 0u32;
        let mut best = None;
        let has_tail = opts.branches > 0;
        // Holding with an empty slot consumes a second visible piece. In
        // that case split one ply sooner to let each forecast see the
        // correct next active piece, even when it keeps the original hold.
        let split = count - usize::from(has_tail && v.hold == NONE && v.can_hold);
        let mut next = None;
        for step in 0..split {
            let keep = if step + 1 == count && opts.enrich != 0 {
                width * (opts.enrich as usize + 1)
            } else {
                width
            };
            if !self.layer(
                v,
                opts,
                &draws[..=count],
                step,
                keep,
                (&mut nodes, &mut expired),
            ) {
                self.planned = None;
                return best.map(|d: Decision| Decision { nodes, ..d });
            }
            if self.next.pool.is_empty() {
                break;
            }
            self.next.prune(keep);
            std::mem::swap(&mut self.current, &mut self.next.pool);
            if step + 1 == count && opts.model != 0 {
                let mask = if count == 6 { v.unseen } else { 127 };
                let weight = (100 - opts.weights.decay * step as i32).max(30);
                for n in &mut self.current {
                    if n.state.hold != NONE {
                        let prediction = crate::predict::value(&n.state, mask, opts.model);
                        n.rank += prediction * weight * opts.scale / 100;
                    }
                }
                self.current.sort_unstable_by_key(Node::key);
            }
            self.current.truncate(width);
            let win = self.current[0];
            next = win.second;
            best = Some(Decision {
                depth: step as u8 + 1,
                score: win.rank,
                nodes,
                ..self.roots[win.root as usize]
            });
        }
        if has_tail && best.is_some_and(|d| d.depth as usize == split) {
            self.frontier.clone_from(&self.current);
            let branches = opts.branches;
            self.costs.clear();
            self.costs.resize(self.roots.len(), 0);
            self.trial.resize(self.roots.len(), 0);
            let dist = opts.cap * 100;
            if opts.prior != 0 {
                let score = self.frontier[0].rank;
                self.trial.fill(dist);
                for node in &self.frontier {
                    let loss = &mut self.trial[node.root as usize];
                    *loss = (*loss).min(score - node.rank);
                }
                for (a, b) in self.costs.iter_mut().zip(&self.trial) {
                    *a = *b * opts.prior * branches as i32 / 100;
                }
            }
            let max_depth = count + opts.span;
            let width = opts.continuation.min(width);
            let mut considered = 0;
            let mut tail = 0;
            for scenario in 0..branches {
                future(
                    &mut draws[count..max_depth],
                    if count == 6 { v.unseen } else { 127 },
                    scenario,
                    v.locked,
                );
                self.current.clear();
                self.current
                    .extend_from_slice(&self.frontier[..width.min(self.frontier.len())]);
                // Each branch may choose a different continuation. Only the
                // first action must work without knowing the next draw.
                let mut steps = 0;
                for step in split..max_depth {
                    if !self.layer(
                        v,
                        opts,
                        &draws[..=max_depth],
                        step,
                        width,
                        (&mut nodes, &mut expired),
                    ) {
                        self.planned = None;
                        return best.map(|d: Decision| Decision { nodes, ..d });
                    }
                    if self.next.pool.is_empty() {
                        break;
                    }
                    self.next.prune(width);
                    std::mem::swap(&mut self.current, &mut self.next.pool);
                    steps += 1;
                }
                if steps == 0 {
                    continue;
                }
                if split + steps == max_depth && opts.model != 0 && opts.tail != 0 {
                    let mut mask = if count == 6 { v.unseen } else { 127 };
                    for p in &draws[count..max_depth] {
                        debug_assert!(*p < 7 && mask & (1 << p) != 0);
                        mask ^= 1 << p;
                        if mask == 0 {
                            mask = 127;
                        }
                    }
                    let weight = (100 - opts.weights.decay * (max_depth as i32 - 1)).max(30);
                    for n in &mut self.current {
                        if n.state.hold != NONE {
                            let prediction = crate::predict::value(&n.state, mask, opts.model);
                            n.rank += prediction * weight * opts.tail / 100;
                        }
                    }
                    self.current.sort_unstable_by_key(Node::key);
                }
                tail = tail.max(steps);
                considered += 1;
                let score = self.current[0].rank;
                self.trial.fill(dist);
                for node in &self.current {
                    let loss = &mut self.trial[node.root as usize];
                    *loss = (*loss).min(score - node.rank);
                }
                for (a, b) in self.costs.iter_mut().zip(&self.trial) {
                    *a += *b;
                }
            }
            // Only roots in the known-piece beam are eligible. Its order
            // decides ties, including when every extension tops out.
            if considered > 0 {
                let win = self
                    .frontier
                    .iter()
                    .min_by_key(|n| self.costs[n.root as usize])
                    .unwrap();
                next = win.second;
                best = Some(Decision {
                    depth: (split + tail) as u8,
                    score: win.rank,
                    nodes,
                    ..self.roots[win.root as usize]
                });
            }
        }
        self.planned = None;
        if opts.carry != 0 {
            if let (Some(d), Some((p, swap))) = (best, next) {
                if d.exchange.rise == 0 {
                    self.planned = Some((
                        v.field.put(d.landing).0,
                        if !d.swap {
                            v.hold
                        } else if v
                            .field
                            .spawn(d.landing.piece, v.pressure.combo > 0)
                            .is_none()
                        {
                            v.queue[1 + usize::from(v.hold == NONE)]
                        } else {
                            v.queue[0]
                        },
                        v.locked + 1,
                        p,
                        swap,
                    ));
                }
            }
        }
        best.map(|d| Decision { nodes, ..d })
    }

    fn layer(
        &mut self,
        v: &View,
        opts: &Options,
        draws: &[u8],
        step: usize,
        width: usize,
        (nodes, expired): (&mut u32, &mut impl FnMut() -> bool),
    ) -> bool {
        let count = draws.len() - 1;
        let w = &opts.weights;

        self.next.reset(width);
        let weight = (100 - w.decay * step as i32).max(30);
        for (at, node) in self.current.iter().enumerate() {
            if step > 0 && at.is_multiple_of(8) && expired() {
                return false;
            }
            let before = node.state;
            let cursor = before.cursor as usize;
            let active = draws[cursor];
            if active != NONE && before.spawn(active).is_none() {
                continue;
            }
            for swap in [false, true] {
                if before.forced {
                    // First check the queued piece above, then the piece
                    // automatically brought out of reserve. A blocked
                    // second spawn ends the game before any input.
                    if !swap || before.spawn(before.hold).is_none() {
                        continue;
                    }
                } else if swap && ((step == 0 && !v.can_hold) || active == before.hold) {
                    continue;
                }
                let empty = swap && before.hold == NONE;
                let p = if empty {
                    draws[cursor + 1]
                } else if swap {
                    before.hold
                } else {
                    active
                };
                if p == NONE {
                    continue;
                }
                let entry = before.spawn(p);
                let top = entry.unwrap_or(22 + u8::from(p == O) - before.risen.min(22));
                let hold = if swap { active } else { before.hold };
                let index = (cursor + 1 + usize::from(empty)).min(count);
                let upcoming = &draws[index..count];
                let mut silent = before.chain;
                let fall = silent.lock(v.locked + step as u16, 0, crate::Spin::None, false, false);
                let common = crate::score::Quiet::new(
                    w,
                    &silent,
                    hold,
                    before.gray,
                    before.risen + fall.rise as u8,
                    upcoming,
                );
                self.memory
                    .visit(before.field, p, before.gray, top, |landing, cached| {
                        *nodes += 1;
                        // On a hit we only need to materialize fields entering the beam.
                        let (field, lines, dug) = if let Some(info) = cached {
                            (Field::default(), info.lines, info.dug)
                        } else {
                            let (field, clears) = before.field.put(landing);
                            (
                                field,
                                clears.count_ones() as u8,
                                (clears & ((1 << before.gray) - 1)).count_ones() as u8,
                            )
                        };
                        let cells = before.cells + 4 + 9 * u16::from(dug) - 10 * u16::from(lines);
                        let pc = lines > 0 && before.risen == 0 && before.gray == dug && cells == 0;
                        let (chain, ex) = if lines == 0 {
                            (silent, fall)
                        } else {
                            let mut chain = before.chain;
                            let ex = chain.lock(
                                v.locked + step as u16,
                                lines,
                                landing.spin,
                                dug != 0,
                                pc,
                            );
                            (chain, ex)
                        };
                        let mut state = State {
                            field,
                            chain,
                            gray: before.gray - dug,
                            // One block fills a garbage line, ten fill an ordinary line.
                            cells,
                            hold,
                            risen: before.risen + ex.rise as u8,
                            cursor: index as u8,
                            clutch: lines != 0,
                            forced: entry.is_none() && hold != NONE,
                        };
                        let root = if step == 0 {
                            self.roots.push(Decision {
                                landing,
                                swap,
                                exchange: ex,
                                lines,
                                chain,
                                ..Default::default()
                            });
                            (self.roots.len() - 1) as u16
                        } else {
                            node.root
                        };
                        let info = cached.unwrap_or_else(|| w.geometry(&state, lines, dug));
                        let (score, total) = if lines == 0 {
                            common.cost(w, info)
                        } else {
                            w.complete(info, &state, upcoming)
                        };
                        let danger = (total - 13).max(0);
                        let reward = w.reward(before.chain, chain, ex, landing, lines, dug)
                            - danger * danger;

                        let history = if step + 1 == count {
                            0
                        } else {
                            w.discount * score
                        };
                        let mut path = node.path + weight * reward + history;
                        if step == 0
                            && opts.carry != 0
                            && self.planned == Some((v.field, v.hold, v.locked, landing, swap))
                        {
                            path += 100 * opts.carry;
                        }
                        if path + weight * score <= self.next.cutoff {
                            return info;
                        }
                        if cached.is_some() {
                            state.field = before.field.put(landing).0;
                        }
                        let loses = total >= 22
                            && (upcoming
                                .first()
                                .is_some_and(|&next| state.spawn(next).is_none())
                                || (state.forced && state.spawn(state.hold).is_none()));
                        let rank = path + weight * score - if loses { 10_000_000 } else { 0 };
                        self.next.add(
                            Node {
                                state,
                                root,
                                path,
                                rank,
                                order: *nodes,
                                second: if step == 1 {
                                    Some((landing, swap && !before.forced))
                                } else {
                                    node.second
                                },
                            },
                            width,
                        );
                        info
                    });
            }
        }
        true
    }
}

// Permute only unseen members of the public bag. Sampling is a Latin
// rotation for the next piece. Deeper plies draw without replacement.
fn future(seq: &mut [u8], mut mask: u8, branch: usize, turn: u16) {
    let mut mix = 0x9e3779b1u32.wrapping_mul(branch as u32 + 1 + u32::from(turn) * 17);
    for (i, t) in seq.iter_mut().enumerate() {
        if mask == 0 {
            mask = 127;
        }
        mix ^= mix << 13;
        mix ^= mix >> 17;
        mix ^= mix << 5;
        let n = mask.count_ones();
        let mut k = if i == 0 {
            (branch as u32 + u32::from(turn) * 3) % n
        } else {
            mix % n
        };
        let mut bits = mask;
        while k != 0 {
            bits &= bits - 1;
            k -= 1;
        }
        *t = bits.trailing_zeros() as u8;
        mask ^= 1 << *t;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn branches_cover_every_remaining_draw_before_repetition() {
        for mask in 1..=127u8 {
            let mut covered = 0;
            for i in 0..mask.count_ones() {
                let mut hypothetical = [0; 7];
                future(&mut hypothetical, mask, i as usize, 197);
                covered |= 1 << hypothetical[0];
                let mut remaining = mask;
                for p in hypothetical {
                    if remaining == 0 {
                        remaining = 127
                    }
                    assert_ne!(remaining & (1 << p), 0);
                    remaining ^= 1 << p;
                }
            }
            assert_eq!(covered, mask);
        }
    }
}

#[cfg(test)]
mod compact_regression {
    use super::*;
    #[derive(Default)]
    struct Reference {
        pool: Vec<Node>,
        seen: Vec<Option<usize>>,
        cutoff: i32,
    }
    impl Reference {
        fn prune(&mut self, width: usize) {
            self.pool.sort_unstable_by_key(Node::key);
            self.seen.fill(None);
            let mask = self.seen.len() - 1;
            let mut keep = 0;
            'item: for i in 0..self.pool.len() {
                let mut id = self.pool[i].state.hash() & mask;
                while let Some(index) = self.seen[id] {
                    if self.pool[i].state == self.pool[index].state {
                        continue 'item;
                    }
                    id = (id + 1) & mask;
                }
                self.pool[keep] = self.pool[i];
                self.seen[id] = Some(keep);
                keep += 1;
                if keep == width {
                    self.cutoff = self.pool[keep - 1].rank;
                    break;
                }
            }
            self.pool.truncate(keep);
        }
    }
    #[test]
    fn repeated_cutoffs_match_full_state_sort() {
        let mut seed = 82736413u64;
        let mut draw = || {
            seed = seed
                .wrapping_mul(6364136223846793005)
                .wrapping_add(987654321);
            (seed >> 32) as u32
        };
        let mut beam = Beam::default();
        for width in [1, 3, 7, 19, 22, 96, 207, 344, 813, 2048, 2, 6] {
            for focus in [2, 7, 8000] {
                beam.reset(width);
                let mut reference = Reference {
                    pool: Vec::new(),
                    seen: vec![None; (4 * width).next_power_of_two()],
                    cutoff: i32::MIN,
                };
                let mut order = 0;
                for cycle in 0..5 {
                    let arriving = if cycle == 4 { 0 } else { width * 2 };
                    for _ in 0..arriving {
                        order += 1;
                        let rank = (draw() % focus) as i32 - 4;
                        let space = if cycle == 0 {
                            width / 3 + 1
                        } else {
                            width * 7 + 1
                        };
                        let nonce = draw() % space as u32;
                        let mut field = Field::default();
                        field.0[3] = u64::from(nonce);
                        let node = Node {
                            state: State {
                                field,
                                chain: Pressure::default(),
                                hold: NONE,
                                gray: 0,
                                cells: 0,
                                risen: 0,
                                cursor: 0,
                                clutch: false,
                                forced: false,
                            },
                            root: order as u16,
                            path: 0,
                            rank,
                            order,
                            second: None,
                        };
                        if rank > reference.cutoff {
                            reference.pool.push(node);
                        }
                        if rank > beam.cutoff {
                            beam.pool.push(node);
                        }
                    }
                    beam.prune(width);
                    reference.prune(width);
                    assert_eq!(beam.cutoff, reference.cutoff);
                    assert_eq!(beam.pool.len(), reference.pool.len());
                    for (x, y) in beam.pool.iter().zip(&reference.pool) {
                        assert_eq!((x.key(), x.state), (y.key(), y.state));
                    }
                }
            }
        }
    }
}

/// A fixed-work comparison from a fresh position. The first element in
/// the move list is always the actual decision. "Alternative" is the next
/// distinct root still represented in the final comparison. The remaining
/// labels measure a single lock among all generated legal landings.
pub fn review(v: &View, opts: &Options) -> Option<Vec<i32>> {
    let mut player = Search::default();
    let choice = player.choose(v, opts)?;
    let mut out = vec![
        choice.nodes as i32,
        choice.depth as i32,
        player.roots.len() as i32,
    ];

    let mut answers = vec![(choice, 1)];
    let mut mark = |d: Decision, tag| {
        if let Some((_, flags)) = answers.iter_mut().find(|(a, _)| same_move(*a, d)) {
            *flags |= tag;
        } else {
            answers.push((d, tag));
        }
    };
    let at_split = !player.frontier.is_empty();
    let beam = if at_split {
        &player.frontier
    } else {
        &player.current
    };
    let split =
        6 + usize::from(v.unseen.count_ones() == 1) - usize::from(v.hold == NONE && v.can_hold);
    let used_forecast = at_split && usize::from(choice.depth) > split;
    // The final beam keeps its original order. The continuation votes
    // compare only first moves, with that same order breaking ties.
    let rank = |node: &&Node| {
        if used_forecast {
            player.costs[node.root as usize]
        } else {
            0
        }
    };
    let root = |n: &Node| player.roots[n.root as usize];
    debug_assert!(same_move(root(beam.iter().min_by_key(rank)?), choice));
    if let Some(n) = beam
        .iter()
        .filter(|n| !same_move(root(n), choice))
        .min_by_key(rank)
    {
        mark(root(n), 2);
    }
    // Prefer an existing recommendation on ties.
    let mut height = u32::MAX;
    let mut low = choice;
    let mut send = choice;
    let mut cancel = choice;
    for d in std::iter::once(choice).chain(player.roots.iter().copied()) {
        let h = height_after(v, d);
        if h < height {
            low = d;
            height = h;
        }
        if d.exchange.sent > send.exchange.sent {
            send = d;
        }
        if d.exchange.canceled > cancel.exchange.canceled {
            cancel = d;
        }
    }
    if send.exchange.sent > 0 {
        mark(send, 4);
    }
    mark(low, 8);
    if cancel.exchange.canceled > 0 {
        mark(cancel, 16);
    }
    for (d, roles) in answers {
        encode_move(v, d, roles, &mut out)?;
    }
    Some(out)
}
fn height_after(v: &View, d: Decision) -> u32 {
    v.field.put(d.landing).0.height() + u32::from(d.exchange.rise)
}
fn same_move(a: Decision, b: Decision) -> bool {
    a.swap == b.swap && a.landing == b.landing
}
fn encode_move(v: &View, d: Decision, roles: i32, out: &mut Vec<i32>) -> Option<()> {
    let keys = v.prove(&d)?;
    let height = height_after(v, d);
    out.extend([roles, height as i32, keys.len() as i32]);
    out.extend(d.pack());
    out.extend(keys.into_iter().map(|x| x as i32));
    Some(())
}
#[cfg(test)]
mod blocked_swap {
    use super::*;
    use crate::{Input, I};

    // The independent referee's blocked-out hold example. O is on the
    // left. One high cell catches I, but leaves J's spawn free.
    fn setup(slot: u8, clutch: bool) -> (Search, View, Options, Vec<u8>) {
        let mut rows = [0u16; 40];
        rows[0] = 3;
        rows[1] = 3;
        rows[21] = 64;
        let mut v = View {
            field: Field::from_rows(&rows),
            hold: slot,
            can_hold: true,
            gray: 0,
            queue: if slot == NONE {
                [5, I, 4, 6, 3, 2]
            } else {
                [5, 4, 6, 3, 2, 1]
            },
            pressure: Pressure::default(),
            unseen: 127,
            locked: 1,
        };
        if clutch {
            v.pressure.combo = 1;
        }
        let cfg = Options {
            width: 256,
            ..Options::default()
        };
        let mut search = Search::default();
        let answer = search.choose_until(&v, &cfg, || true).unwrap();
        assert_eq!(answer.depth, 1);
        let mut draws = v.queue.to_vec();
        draws.push(NONE);
        (search, v, cfg, draws)
    }
    fn landing(search: &mut Search, v: &View) {
        let prior = search
            .current
            .iter()
            .find(|n| {
                let d = search.roots[n.root as usize];
                d.swap
                    && d.landing.piece == I
                    && v.prove(&d).as_deref() == Some(&[Input::Hold, Input::Lock])
            })
            .copied()
            .expect("the overlapping I can fall");
        search.current = vec![prior];
    }
    fn next(s: &mut Search, v: &View, o: &Options, draws: &[u8]) {
        assert!(s.layer(v, o, draws, 1, 256, (&mut 0, &mut || false)));
    }
    fn automatic(slot: u8) {
        let (mut s, v, o, draws) = setup(slot, false);
        landing(&mut s, &v);
        next(&mut s, &v, &o, &draws);
        assert!(!s.next.pool.is_empty());
        for n in &s.next.pool {
            let (p, press) = n.second.unwrap();
            assert_eq!(p.piece, 5, "a forced swap brings back J");
            assert_eq!(n.state.hold, 4, "Z automatically went to hold");
            assert!(!press, "do not press hold again");
            assert_eq!(n.state.cursor, 2 + u8::from(slot == NONE));
        }
        // The following piece spawns normally. The input lock expires.
        s.current = vec![s.next.pool[0]];
        assert!(s.layer(&v, &o, &draws, 2, 256, (&mut 0, &mut || false)));
        assert!(s.next.pool.iter().any(|n| n.state.hold == 4));
        assert!(s.next.pool.iter().any(|n| n.state.hold == 6));
    }

    #[test]
    fn filled() {
        automatic(I);
    }
    #[test]
    fn empty() {
        automatic(NONE);
    }
    #[test]
    fn second_obstruction_is_fatal() {
        let (mut s, v, o, mut draws) = setup(I, false);
        landing(&mut s, &v);
        // After the lock, O would fit but the forced J would not.
        draws[1] = O;
        s.current[0].state.field.0[3] |= 1 << 21;
        next(&mut s, &v, &o, &draws);
        assert!(s.next.pool.is_empty());
    }
    #[test]
    fn queued_piece_must_fit_first() {
        let (mut s, v, o, mut draws) = setup(I, false);
        landing(&mut s, &v);
        draws[1] = I;
        next(&mut s, &v, &o, &draws);
        assert!(s.next.pool.is_empty());
    }
    #[test]
    fn raised_entry_preserves_both_choices() {
        let (mut s, v, o, draws) = setup(I, true);
        let n = s
            .current
            .iter()
            .find(|n| s.roots[n.root as usize].swap && n.state.field.0[6] >> 22 == 0)
            .copied()
            .expect("I can enter above the high cell then shift");
        s.current = vec![n];
        next(&mut s, &v, &o, &draws);
        assert!(s
            .next
            .pool
            .iter()
            .any(|n| n.second.unwrap().0.piece == 4 && !n.second.unwrap().1));
        assert!(s
            .next
            .pool
            .iter()
            .any(|n| n.second.unwrap().0.piece == 5 && n.second.unwrap().1));
    }
}
