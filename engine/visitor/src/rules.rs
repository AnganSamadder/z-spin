//! Four pieces per second. At most two *future* locks before an announced
//! packet becomes due. The 350-lock cap ends before the first damage increase.
use crate::Spin;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Pressure {
    // Zero is inactive. Values here are one more than the referee's raw counters.
    pub charge: u16,
    pub combo: u16,
    // The last two entries can be canceled now but cannot rise this lock.
    pub due: [u16; 3],
    // The opener counts only the first event that drains the incoming queue.
    pub opener_sent: u16,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Exchange {
    pub attack: u16,
    pub sent: u16,
    pub canceled: u16,
    pub rise: u16,
    pub surge: u16,
}

impl Pressure {
    #[inline]
    pub fn pending(self) -> u16 {
        self.due[0] + self.due[1] + self.due[2]
    }
    // Assumes a successful lock. The caller handles board and spawn.
    #[inline]
    pub fn lock(
        &mut self,
        prior_locks: u16,
        clear: u8,
        spin: Spin,
        dug: bool,
        perfect: bool,
    ) -> Exchange {
        let mut result = Exchange::default();
        if clear == 0 {
            self.combo = 0;
            result.rise = self.due[0].min(8);
            self.due[0] -= result.rise;
        } else {
            let power = spin != Spin::None || clear == 4;
            if power || perfect {
                self.charge += 1;
            } else {
                if self.charge >= 5 {
                    result.surge = self.charge - 1;
                }
                self.charge = 0;
            }
            let base = match (clear, spin) {
                (4, Spin::None) => 4,
                (4, _) => 10,
                (_, Spin::Full) => 2 * clear as u16,
                _ => clear as u16 - 1,
            };
            let combo = self.combo;
            self.combo += 1;
            let floor = match combo {
                0..=1 => 0,
                2..=5 => 1,
                6..=15 => 2,
                16..=42 => 3,
                43..=117 => 4,
                118..=321 => 5,
                322..=876 => 6,
                _ => 7,
            };
            let clear_damage = ((base + u16::from(self.charge > 1)) * (4 + combo) / 4).max(floor)
                + u16::from(power && dug);
            let bonus = 5 * u16::from(perfect);
            if usize::from(prior_locks) < MARGIN {
                result.attack = result.surge + clear_damage + bonus;
            } else {
                (result.attack, result.surge) = long_game(
                    prior_locks,
                    (base + u16::from(self.charge > 1)) * (4 + combo),
                    combo,
                    perfect,
                    power && dug,
                    result.surge,
                );
            }
            let pending = self.pending();
            if prior_locks < 14 {
                let third = (result.surge + 1) / 3;
                let mut left = pending;
                for part in [third, third, result.surge - 2 * third, clear_damage, bonus] {
                    if part == 0 {
                        continue;
                    }
                    if result.sent != 0 {
                        result.sent += part;
                        continue;
                    }
                    let extra = if left >= self.opener_sent { part } else { 0 };
                    result.sent = part.saturating_sub(left);
                    self.opener_sent += result.sent;
                    left = left.saturating_sub(part + extra);
                }
                result.canceled = pending - left;
            } else {
                result.sent = result.attack.saturating_sub(pending);
                result.canceled = pending.min(result.attack);
            }
            if result.canceled != 0 {
                let n = result.canceled;
                let b = n.saturating_sub(self.due[0]);
                let c = b.saturating_sub(self.due[1]);
                self.due[0] = self.due[0].saturating_sub(n);
                self.due[1] = self.due[1].saturating_sub(b);
                self.due[2] -= c;
            }
        }
        self.due = [self.due[0] + self.due[1], self.due[2], 0];
        result
    }
}

// The alternate referee runs fifteen frames between placements. Its
// multiplier advances once a frame after the first three minutes.
// Preserve that sequence of f64 additions. Jumping directly to 1 + n*d
// can cross an integer boundary when a packet is rounded down.
pub(crate) const MAX_LOCKS: usize = 1536;
const MARGIN: usize = 720;
const HORIZON: usize = 16;
const TICKS: usize = 15;
const COUNT: usize = MAX_LOCKS + HORIZON - MARGIN;
const fn pricing() -> [f64; COUNT] {
    let mut out = [1.; COUNT];
    let mut j = 0;
    let mut price = 1.;
    while j < COUNT {
        let mut tick = 0;
        while tick < TICKS {
            price += 0.008 / 60.;
            tick += 1;
        }
        out[j] = price;
        j += 1;
    }
    out
}
static PRICE: [f64; COUNT] = pricing();

#[cold]
fn long_game(
    old: u16,
    units: u16,
    streak: u16,
    bonus: bool,
    special: bool,
    release: u16,
) -> (u16, u16) {
    // Search can extend past a game's final useful move by up to 14 plies.
    let multiplier = PRICE[(usize::from(old) - MARGIN).min(PRICE.len() - 1)];
    let mut points = f64::from(units) * 0.25;
    if streak > 1 && points < 8. {
        points = points.max((1.25 * f64::from(streak)).ln_1p());
    }
    let surge = (f64::from(release) * multiplier) as u16;
    // A powered dig is a flat one-row bonus. Round the ordinary packet
    // and the perfect clear separately before adding them to the surge.
    let ordinary = (points * multiplier + u8::from(special) as f64) as u16;
    let extra = if bonus { (5. * multiplier) as u16 } else { 0 };
    (ordinary + extra + surge, surge)
}
