//! Extend several different first moves past the public previews.
//! Give each move the same hypothetical draws and garbage gaps. No game
//! seed is available here. A partial comparison has no vote.
use super::*;

const MAX_CONTENDERS: usize = 5;

struct Noise(u32);
impl Noise {
    fn index(&mut self, n: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        ((self.0 as u64 * n as u64) >> 32) as usize
    }
    fn shuffle(&mut self, xs: &mut [Kind]) {
        for i in (1..xs.len()).rev() {
            let j = self.index(i + 1);
            xs.swap(i, j);
        }
    }
}

struct Sample {
    queue: Vec<Kind>,
    holes: [u16; VISIBLE_HEIGHT],
}

// Take alternating ends of a rotated bag. With four draws, for example,
// each ordered pair occurs as neighbors exactly once across four trials.
fn alternate(bag: &mut [Kind]) {
    for i in 2..bag.len() {
        bag[i..].reverse();
    }
}

fn sample(mask: u8, num: usize, depth: usize, short: bool) -> Sample {
    let mut seed = Noise(0xbaf03ca5u32 ^ ((mask as u32) << 13));
    let mut hidden: Vec<_> = draws(mask).collect();
    seed.shuffle(&mut hidden);
    let n = hidden.len();
    hidden.rotate_left(num % n);
    let mut rng = Noise(seed.0 ^ ((num as u32 + 1).wrapping_mul(0x9e3779b1)));
    let offset = 1 + rng.index(9);
    // Duels can lift the field more than once. Keep the original seven
    // holes and subsequent bag order stable for single-wave survival.
    let mut extra = Noise(rng.0 ^ 0x32fe2181);
    let holes = std::array::from_fn(|i| {
        let rng = if i < 7 { &mut rng } else { &mut extra };
        (FULL ^ (1 << ((i + num * 3 + offset + rng.index(10)) % 10))) as u16
    });
    if short && n == 3 && num >= n {
        // Cover all six permutations, keeping the first draw balanced.
        hidden.swap(1, 2);
    } else if num >= n {
        rng.shuffle(&mut hidden[1..]);
    } else if short {
        alternate(&mut hidden);
    }
    while hidden.len() <= depth {
        let mut bag: Vec<_> = draws(ALL).collect();
        if short {
            // Rotate a common new bag so repeated trials of a small
            // remainder also cover different first draws of the next bag.
            let mut fresh = Noise(
                0xd6912f97
                    ^ (mask as u32).wrapping_mul(0x74c2f581)
                    ^ (hidden.len() as u32).wrapping_mul(0x96586d1b),
            );
            fresh.shuffle(&mut bag);
            bag.rotate_left(num % 7);
            alternate(&mut bag);
        } else {
            rng.shuffle(&mut bag);
        }
        hidden.extend(bag);
    }
    hidden.truncate(depth + 1);
    Sample {
        queue: hidden,
        holes,
    }
}

// Beam rows are stored before hypothetical lifts so that no guessed gap
// can change a real spawn or the height check in the main search. Only
// a scratch continuation gets a complete field with sampled gaps.
fn reveal(n: &mut Node, s: &Sample, packet: usize) {
    let z = n.chain.risen as usize;
    if z == 0 {
        return;
    }
    debug_assert!(z <= VISIBLE_HEIGHT && n.rows[..z].iter().all(|&r| r == 0));
    n.rows.copy_within(z.., 0);
    let rows = &mut n.rows[VISIBLE_HEIGHT - z..];
    if packet == 0 {
        rows.copy_from_slice(&s.holes[..z]);
    } else {
        // Further arrivals in this continuation get new gaps. The same
        // hypothetical turn uses the same pattern for every first move.
        let mut rng = Noise(
            (u32::from(s.holes[0]) << 10)
                ^ u32::from(s.holes[1])
                ^ (packet as u32).wrapping_mul(0x811a7f23),
        );
        for row in rows {
            *row = (FULL ^ (1 << rng.index(10))) as u16;
        }
    }
    n.gray += z;
    n.chain.risen = 0;
}

// Anchor each first move at its cheapest estimate. Preserve
// insertion order for exact ties, even when another leaf replaces it.
pub(super) fn group(groups: &mut Vec<(Node, i32)>, n: Node, cost: i32) {
    if let Some(old) = groups
        .iter_mut()
        .find(|(anchor, _)| anchor.line.starts_like(&n.line))
    {
        if cost < old.1 {
            *old = (n, cost);
        }
    } else {
        groups.push((n, cost));
    }
}

// Split about 24 beam slots per contender between whole passes over
// the public remainder. Each trial sees a different continuation.
fn short_budget(remaining: usize) -> (usize, usize) {
    let count = match remaining {
        1 => 7,
        2 | 3 => 6,
        _ => remaining,
    };
    (count, (24 + count / 2) / count)
}

pub(super) fn choose(
    p: &Position,
    opts: &Options,
    beam: &[Node],
    known: usize,
    stats: &mut Stats,
    mut groups: Vec<(Node, i32)>,
    mut expired: impl FnMut() -> bool,
) -> Option<Node> {
    // Short queues leave many more plausible first moves. Spend the
    // same order of work on more alternatives and narrower continuations.
    let versus = opts.style == Style::Tempo;
    let (contenders, width, depth) = if versus {
        match opts.width {
            ..=32 => (2, 6, 3),
            33..=79 => (3, 6, 3),
            _ => (4, 12, 4),
        }
    } else if p.queue.len() <= 2 {
        (5, 5, 4)
    } else if opts.width >= 112 {
        (5, 20, 6)
    } else if opts.width >= 96 {
        (4, 14, 5)
    } else {
        (3, 8, 4)
    };
    let expansion = if p.queue.len() == 1 {
        Expansion::Unseen
    } else {
        Expansion::Fast
    };
    groups.sort_by_key(|(_, c)| *c);
    let distinct = groups.len().min(contenders);
    let trials = p.bag.count_ones() as usize;
    // Cover every possible next draw equally. For small remainders, add
    // samples of the following bag unless on the smallest duel budget.
    let (first, width) = if opts.short_forecast {
        short_budget(trials)
    } else if versus && opts.width <= 32 {
        (trials, width)
    } else {
        (trials * 3usize.div_ceil(trials), width)
    };
    // Under heavy pressure Max can afford a second, larger comparison.
    // Finish the normal one first. It remains the answer if a live deadline
    // interrupts the extra work. Both sizes contain complete bag cycles.
    let count = if !versus && p.queue.len() > 2 && opts.width >= 112 {
        trials * 7usize.div_ceil(trials)
    } else {
        first
    };
    let mut hypothesis = p.clone();
    let mut answer = None;
    let mut sum = [0i64; MAX_CONTENDERS];
    let mut children = Vec::with_capacity(width);
    let mut nodes = Vec::with_capacity(width);
    for j in 0..count {
        let tail = sample(p.bag, j, depth, opts.short_forecast);
        hypothesis.queue.truncate(p.queue.len());
        hypothesis.queue.extend_from_slice(&tail.queue);
        for (i, (anchor, _)) in groups.iter().take(distinct).enumerate() {
            nodes.clear();
            nodes.push(*anchor);
            nodes.extend(
                beam.iter()
                    .filter(|n| {
                        n.line.starts_like(&anchor.line)
                            && (n.rows != anchor.rows
                                || n.hold != anchor.hold
                                || n.index != anchor.index)
                    })
                    .take(width - 1),
            );
            let mut cost = 0i32;
            for d in 0..depth {
                children.clear();
                let mut seen = [0; 256];
                for n in &mut nodes {
                    if expired() {
                        stats.interrupted = true;
                        return answer;
                    }
                    reveal(n, &tail, if versus { d } else { 0 });
                    hypothesis.expand(
                        n,
                        known + d,
                        opts,
                        width,
                        expansion,
                        &mut children,
                        &mut seen,
                        stats,
                        &mut None,
                    );
                }
                if children.is_empty() {
                    cost = 30000 + 2000 * (depth - d) as i32;
                    break;
                }
                std::mem::swap(&mut children, &mut nodes);
                cost = nodes[0].cost;
                if opts.finish_dig && nodes[0].gray == 0 {
                    // Stop as soon as the last gray row is gone. A hypothetical
                    // finish is worth one row for each unused move.
                    cost = -opts.survival[8] * (depth - d - 1) as i32;
                    break;
                }
                if (opts.short_forecast || opts.climb) && d + 1 == depth {
                    // The next placements will be chosen without seeing the
                    // whole trial. Prefer leaves with good alternatives.
                    let leaders = &nodes[..nodes.len().min(3)];
                    cost = (cost + leaders.iter().map(|n| n.cost).sum::<i32>())
                        / (1 + leaders.len() as i32);
                }
            }
            sum[i] += cost as i64;
        }
        let completed = j + 1;
        if completed != first && completed != count {
            continue;
        }
        let mut best = i64::MAX;
        for (i, (n, price)) in groups.iter().take(distinct).enumerate() {
            // Survival's one-draw estimate is a sum over the public bag.
            // Versus already has a single price including attacks to date.
            let nominal = i64::from(if versus {
                *price
            } else {
                *price / trials as i32
            });
            // One part the public estimate, three parts the continuation mean.
            let score = nominal * completed as i64 + 3 * sum[i];
            if score < best {
                best = score;
                answer = Some(*n);
            }
        }
        stats.scenarios = completed;
        stats.contenders = distinct;
        stats.extension = depth;
    }
    answer
}

#[test]
fn future_is_bag_compatible_and_equal_at_first_reveal() {
    for m in 1..=ALL {
        let n = m.count_ones() as usize;
        let mut freq = [0; 7];
        for j in 0..n * 2 {
            let mut known = m;
            let s = sample(m, j, 12, false);
            freq[s.queue[0] as usize] += 1;
            for k in s.queue {
                let bit = 1 << k as u8;
                assert_ne!(known & bit, 0);
                known ^= bit;
                if known == 0 {
                    known = ALL
                }
            }
            assert!(s.holes.iter().all(|r| r.count_ones() == 9));
        }
        for k in draws(m) {
            assert_eq!(freq[k as usize], 2);
        }
    }
}

#[test]
fn short_samples_balance_remainders_and_crossings() {
    for mask in 1..=ALL {
        let n = mask.count_ones() as usize;
        let (count, width) = short_budget(n);
        assert!((21..=25).contains(&(count * width)));
        assert!((3..=7).contains(&count));
        let mut first = [0; 7];
        let mut next = 0;
        let mut orders = std::collections::HashSet::new();
        for j in 0..count {
            let queue = sample(mask, j, 4, true).queue;
            first[queue[0] as usize] += 1;
            let mut remaining = mask;
            for &kind in &queue {
                let bit = 1 << kind as u8;
                assert_ne!(remaining & bit, 0);
                remaining ^= bit;
                if remaining == 0 {
                    remaining = ALL;
                }
            }
            if n < queue.len() {
                next |= 1u8 << queue[n] as u8;
            }
            if n == 3 {
                orders.insert(queue[..n].to_vec());
            }
        }
        for kind in draws(mask) {
            assert_eq!(first[kind as usize] * n, count);
        }
        if n <= 4 {
            assert_eq!(next.count_ones() as usize, count);
        }
        if n == 3 {
            assert_eq!(orders.len(), 6);
        }
    }
}
