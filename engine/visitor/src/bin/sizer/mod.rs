const ADAPT: bool = true;
use z_spin_visitor::View;

// 42 positional piece indicators, 8 reserve, 7 possible bag sizes,
// a few public counts and stack geometry. First feature is the intercept.
const N: usize = 73;
fn features(v: &View) -> [i32; N] {
    let mut x = [0; N];
    x[0] = 1;
    for (i, &p) in v.queue.iter().enumerate() {
        x[1 + i * 7 + p as usize] = 1;
    }
    x[43 + v.hold as usize] = 1;
    x[50 + v.unseen.count_ones() as usize] = 1;
    x[58] = v.gray.min(12) as i32;
    x[59] = i32::from(v.pressure.combo > 0);
    x[60] = i32::from(v.pressure.charge > 0);
    x[61] = i32::from(v.pressure.due.iter().any(|&i| i > 0));
    x[62] = i32::from(v.can_hold && v.hold == v.queue[0]);
    x[63] = i32::from(v.can_hold && v.hold == v.queue[1]);
    let mut h = [0; 10];
    for (i, col) in v.field.0.iter().enumerate() {
        let c = col >> v.gray;
        h[i] = (64 - c.leading_zeros()) as i32;
        x[64] = x[64].max(h[i]);
        x[65] += h[i] - c.count_ones() as i32;
        x[66] += c.count_ones() as i32;
        x[67] += i32::from(c == 0);
        if i > 0 {
            x[68] += (h[i] - h[i - 1]).abs();
        }
    }
    x[65] = x[65].min(12);
    x[66] /= 4;
    x[68] = x[68].min(25);
    x[69] = i32::from(x[65] != 0);
    x[70] = i32::from(x[58] != 0);
    x[71] = i32::from(x[66] == 0);
    x[72] = i32::from(v.pressure.charge > 4);
    x
}
fn infer(x: &[i32; N], theta: &[i32; N]) -> u64 {
    let q: i64 = x
        .iter()
        .zip(theta)
        .map(|(&a, &b)| a as i64 * b as i64)
        .sum();
    ((q + 512) >> 10).clamp(1800, 18000) as u64
}

const MARGIN: u64 = 1164;
const WEIGHTS: [i32; N] = [
    8695798, 86440, -275123, 53119, 24952, -30926, 89598, 51939, 49266, -387158, 141287, 40804,
    -26415, 104723, 77493, -145264, -692046, 432108, -82439, -124498, 337088, 275053, -145340,
    -582535, 391959, -85872, -86824, 270562, 238050, -135921, -513440, 354690, -87716, -69507,
    238342, 213550, -151767, -464289, 337600, -124608, -117126, 274157, 246032, -23473, -462432,
    120040, -22485, -57291, 67386, 79963, 298291, 1713713, -632793, -313630, -157112, -82086,
    -27641, -500451, -60317, -1522058, -107653, 517288, 8843, -54410, 206677, 102623, -104230,
    23082, 4731, -126702, 67783, -17451, 641,
];

use std::time::Duration;
use z_spin_visitor::Options;

#[derive(Default)]
pub struct Budget {
    // Zero means no measurements yet. Unit is per mille of fit time.
    speed: u64,
}
impl Budget {
    pub fn aim(&self, original: &Options, v: &View, limit: Option<Duration>) -> (Options, u64) {
        let mut next = *original;
        let Some(cap) = limit else { return (next, 0) };
        let us = cap.as_micros() as u64;
        if us > 50000 || next.branches != 3 || next.span != 2 || next.width < 32 {
            return (next, 0);
        }
        let estimate = infer(&features(v), &WEIGHTS);
        let speed = if self.speed == 0 { 1000 } else { self.speed };
        let target =
            (us.saturating_sub(100) * 352 * 1_000_000 / (estimate * MARGIN * speed)) as usize;
        next.width = target.clamp(24, original.width);
        next.continuation = ((next.width * original.continuation + original.width / 2)
            / original.width)
            .max(1)
            .min(next.width);
        (next, estimate * next.width as u64 / 352)
    }
    pub fn record(&mut self, nominal: u64, us: u64, full: bool) {
        if nominal == 0 || !ADAPT {
            return;
        }
        let now = (1000 * us / nominal).clamp(400, 4000);
        let old = if self.speed == 0 { 1000 } else { self.speed };
        // Only completed searches teach the exact per-width cost. A
        // missed cutoff gives a lower bound and cannot lower the reserve.
        let update = if full { now } else { now.max(old * 11 / 10) };
        self.speed = (old * 7 + update + 4) / 8;
    }
}
#[cfg(test)]
mod checks {
    use super::*;
    use z_spin_visitor::{Field, Pressure, NONE};
    fn test_case() -> (Options, View) {
        let opts = Options {
            width: 480,
            continuation: 104,
            branches: 3,
            span: 2,
            ..Options::default()
        };
        let view = View {
            field: Field::default(),
            gray: 0,
            hold: NONE,
            can_hold: true,
            queue: [0, 2, 1, 3, 4, 5],
            pressure: Pressure::default(),
            unseen: 64,
            locked: 0,
        };
        (opts, view)
    }
    #[test]
    fn no_clock_no_tuning() {
        let (opts, v) = test_case();
        let c = Budget { speed: 2400 };
        for budget in [None, Some(Duration::from_secs(1))] {
            let (d, t) = c.aim(&opts, &v, budget);
            assert_eq!((d.width, d.continuation, t), (480, 104, 0));
        }
    }
    #[test]
    fn monotonic_width() {
        let (opts, v) = test_case();
        for speed in [400, 850, 1250, 3500] {
            let c = Budget { speed };
            let mut prev = 0;
            for i in (0..=50_000).step_by(10) {
                let (o, nom) = c.aim(&opts, &v, Some(Duration::from_micros(i)));
                assert!((24..=480).contains(&o.width));
                assert!(o.width >= prev && o.continuation >= 1 && o.continuation <= o.width);
                assert!(nom > 0);
                prev = o.width;
            }
        }
    }
    #[test]
    fn incomplete_never_estimates_excess_capacity() {
        let (opts, v) = test_case();
        let time = Some(Duration::from_micros(7000));
        let mut b = Budget::default();
        let (d, a) = b.aim(&opts, &v, time);
        for _ in 0..15 {
            b.record(a, 1, false);
        }
        let (d2, _) = b.aim(&opts, &v, time);
        if ADAPT {
            assert!(d2.width < d.width)
        } else {
            assert_eq!(d2.width, d.width)
        }
    }
    #[test]
    fn all_reserves_sizes_and_high_fields() {
        let (_, mut v) = test_case();
        for k in 0..=40 {
            for mask in 1..128 {
                v.hold = mask % 8;
                v.field = Field::from_rows(&vec![1022; k]);
                v.gray = k as u8;
                v.unseen = mask;
                assert!((1800..=18000).contains(&infer(&features(&v), &WEIGHTS)));
            }
        }
    }
}
