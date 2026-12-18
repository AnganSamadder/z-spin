//! Rank shortlisted fields in Blind and late Climb searches.
//!
//! An independent model estimates what each placement leaves to dig over
//! the next 18 pieces. It only receives public rows, a reserve, any visible
//! suffix of the queue and the public bag mask. It never constructs moves.
use super::{Node, Options, Position, Style};

mod input;
mod integer;
#[cfg(test)]
mod tests;

const WEIGHTS: &[u8; integer::LENGTH] = include_bytes!("blind/pace.i8");
const ROW: i32 = 621;

pub(super) fn eligible(position: &Position, options: &Options) -> bool {
    let blind = options.quiet_locks.is_some()
        && options.carry_costs
        && !options.climb
        && position.wave.is_none();
    let climb = options.climb
        && !options.carry_costs
        && options.quiet_locks.is_none()
        && options.survival == super::scoring::SURVIVAL
        && matches!(position.wave, Some((1..=8, 4..=7)));
    (blind || climb)
        && options.style == Style::Survival
        && (options.width == 24 || (blind && options.width == 64))
        && options.depth == 6
        && options.price_tucks
        && options.exact_root
        && options.forecast
        && options.adaptive
        && options.continue_play
        && !options.finish_dig
        && position.queue.len() == 6
        && position.hold.is_some()
        && position.gray >= 4
        && position.deliveries.is_none()
        && position.chain.waiting == 0
}

#[inline]
pub(super) fn shortlist(pool: usize, step: usize, enabled: bool) -> usize {
    if enabled && step > 0 {
        pool + pool.div_ceil(2)
    } else {
        pool
    }
}

// The learned price describes the current field. Keep the full cost of a
// rise beyond that field in Climb. In Blind there is no announced rise.
fn rise_charge(rows: &[u16], risen: i32) -> i32 {
    if risen == 0 {
        return 0;
    }
    let w = &super::scoring::SURVIVAL;
    let peak = rows
        .iter()
        .rev()
        .rposition(|&row| row != 0)
        .map_or(0, |i| i as i32 + 1);
    w[6] * risen + w[7] * ((peak + risen - 12).max(0).pow(2) - (peak - 12).max(0).pow(2))
}

fn offset(node: &Node, bag: u8, remaining: &[u8]) -> i32 {
    let Some(held) = node.hold else {
        return 0;
    };
    if node.gray == 0 || node.cost >= 30_000 {
        return 0;
    }
    // Remove the cost of already known garbage and previous decisions.
    // Fit a replacement price in the same units, limiting its influence on
    // outliers. The last gray row receives half credit.
    let current = node.cost + node.reward
        - ROW * node.gray as i32
        - rise_charge(&node.rows, node.chain.risen);
    let ids = input::keys(
        &node.rows,
        node.gray,
        held as usize,
        bag,
        remaining,
        current,
    );
    let price = integer::estimate(&ids, WEIGHTS) + 1450;
    let diff = (price - current).clamp(-1450, 1450) * 75 / 100;
    if node.gray == 1 {
        diff / 2
    } else {
        diff
    }
}

pub(super) fn order(position: &Position, layer: &mut Vec<Node>, pool: usize, depth: usize) {
    let mut pieces = [0; 6];
    let visible = &position.queue[depth..];
    for (to, &piece) in pieces.iter_mut().zip(visible) {
        *to = piece as u8;
    }
    for node in layer.iter_mut() {
        debug_assert_eq!(node.index, depth);
        node.cost += offset(node, position.bag, &pieces[..visible.len()]);
    }
    // Stable order is part of the policy on equal costs. The search still
    // expands the same number of parents and publishes only complete layers.
    layer.sort_by_key(|n| n.cost);
    layer.truncate(pool);
}
