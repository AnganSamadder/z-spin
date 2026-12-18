// Encode one afterstate. The first garbage opening determines orientation.
// Empty cells to either side of an outside column meet a solid wall.
pub const SIZE: usize = 6144;
pub const ACTIVE: usize = 112;
const MIRROR: [usize; 7] = [0, 1, 2, 4, 3, 6, 5];

#[allow(clippy::needless_range_loop)]
pub fn keys(
    rows: &[u16; 20],
    gr: usize,
    reserve: usize,
    bag: u8,
    queue: &[u8],
    cost: i32,
) -> [u16; ACTIVE] {
    debug_assert!((1..=20).contains(&gr));
    let n = 20 - gr;
    let flip = rows[n] & 31 == 31;
    let piece = |k: usize| if flip { MIRROR[k] } else { k };
    let norm = |r: u16| if flip { r.reverse_bits() >> 6 } else { r };
    let mut ids = [0u16; ACTIVE];
    let (mut k, mut at) = (0, 0);
    let mut put = |i: usize, count: usize| {
        debug_assert!(i < count);
        ids[k] = (at + i) as u16;
        k += 1;
        at += count;
    };
    let held = piece(reserve);
    put(held, 7);
    let mut group = 0usize;
    for i in 0..7 {
        if bag & (1 << i) != 0 {
            group |= 1 << piece(i);
        }
    }
    put(group, 128);
    for i in 0..5 {
        put(queue.get(i).map_or(7, |&k| piece(k as usize)), 8);
    }
    let mut gaps = [10usize; 5];
    for i in 0..5 {
        if i < gr {
            gaps[i] = ((!norm(rows[n + i])) & 1023).trailing_zeros() as usize;
        }
        put(gaps[i], 11);
    }
    for i in 1..5 {
        put(
            if i >= gr {
                19
            } else {
                9 + gaps[i] - gaps[i - 1]
            },
            20,
        );
    }
    let mut stack = [0usize; 3];
    let mut heights = [0usize; 12];
    heights[0] = 9;
    heights[11] = 9;
    let mut bodies = [0usize; 11];
    let mut spaces = [10usize; 11];
    let (mut cells, mut holes, mut surface, mut tallest, mut rough) = (0, 0, 0usize, 0usize, 0);
    for (j, &row) in rows[..n].iter().rev().enumerate() {
        let mut bits = norm(row) as usize;
        if j < 3 {
            stack[j] = bits;
        }
        if bits == 0 {
            break;
        }
        let filled = bits.count_ones() as usize;
        cells += filled;
        surface |= bits;
        tallest = j + 1;
        while bits != 0 {
            let i = bits.trailing_zeros() as usize;
            heights[i + 1] = j + 1;
            bodies[i] += 1;
            // The highest obstruction on an entry path.
            spaces[i] = 10 - filled;
            bits &= bits - 1;
        }
    }
    let mut covered = surface;
    while covered != 0 {
        let i = covered.trailing_zeros() as usize;
        holes += heights[i + 1] - bodies[i];
        covered &= covered - 1;
    }
    for x in 1..10 {
        rough += heights[x].abs_diff(heights[x + 1]);
    }
    put(cells.min(40), 41);
    put(holes.min(13), 14);
    put(tallest.min(9), 10);
    put(((cost.clamp(-500, 5000) + 500) / 90) as usize, 64);
    put(rough.min(40), 41);
    for r in stack {
        put(r & 31, 32);
        put((r >> 5) & 31, 32);
    }
    for i in 1..11 {
        put(heights[i].min(6), 7);
    }
    for i in 1..10 {
        put(
            (heights[i + 1] as i32 - heights[i] as i32 + 5).clamp(0, 10) as usize,
            11,
        );
    }
    let wall = |r: usize| 2049 | (r << 1);
    let mut lead = 0;
    for (i, &x) in gaps.iter().enumerate() {
        let y = x.min(9);
        let pattern = heights[y].min(4) + 5 * heights[y + 1].min(4) + 25 * heights[y + 2].min(4);
        if i == 0 {
            lead = pattern;
        }
        let mask = ((wall(stack[0]) >> y) & 7) + 8 * ((wall(stack[1]) >> y) & 7);
        put(if x < 10 { pattern } else { 125 }, 126);
        put(if x < 10 { mask } else { 64 }, 65);
        put(bodies[x].min(3), 4);
        put(spaces[x], 11);
    }
    for x in 0..9 {
        let footprint =
            ((stack[0] >> x) & 3) + 4 * ((stack[1] >> x) & 3) + 16 * ((stack[2] >> x) & 3);
        put(footprint, 64);
    }
    put(125 * held + lead, 875);
    let (entries, exits, linked) = access(rows, gr);
    let next = queue.first().map_or(0, |p| 1 << piece(*p as usize));
    let active = next | (1 << held);
    let upcoming = queue
        .iter()
        .fold(1 << held, |b, &k| b | (1 << piece(k as usize)));
    let mut counts = [0usize; 3];
    for (j, mask) in [entries, exits, linked].into_iter().enumerate() {
        let v = if flip {
            let shift = ((mask >> 1) ^ mask) & 0b00101000;
            usize::from(mask ^ shift ^ (shift << 1))
        } else {
            usize::from(mask)
        };
        put(v, 128);
        put(v & active, 128);
        put(v & upcoming, 128);
        put(v & group, 128);
        counts[j] = (v & active).count_ones() as usize;
    }
    let mut contacts = [0usize; 3];
    let mut opened = [0usize; 3];
    let mut pieces = [0usize; 3];
    let usable: [usize; 3] = std::array::from_fn(|i| if gaps[i] == 10 { 0 } else { 1 << gaps[i] });
    let mut bottleneck = 0usize;
    for (j, &r) in rows[..n].iter().rev().take_while(|&&r| r != 0).enumerate() {
        let a = norm(r) as usize;
        let needed = usize::from(NEED[a]);
        let empty = 10 - a.count_ones() as usize;
        if j < 3 {
            pieces[j] = needed * 11 + empty;
        }
        bottleneck = bottleneck.max(needed);
        for h in 0..3 {
            if a & usable[h] != 0 {
                contacts[h] = contacts[h].max(needed);
                opened[h] = opened[h].max(empty);
            }
        }
    }
    for j in 0..3 {
        put(pieces[j], 66);
        put(contacts[j] + 6 * bodies[gaps[j]].min(5), 36);
        put(contacts[j] + 6 * opened[j], 66);
        put(contacts[j] + 6 * counts[0], 18);
        put(contacts[j] + 6 * held, 42);
    }
    for j in 0..3 {
        put(counts[j] + 3 * bottleneck, 18);
        put(counts[j] + 3 * contacts[1], 18);
        put(counts[j] + 3 * opened[0], 33);
    }
    debug_assert_eq!(k, ACTIVE);
    debug_assert!(at <= SIZE);
    ids
}
use crate::pieces::SHAPES;
const FULL: u16 = 1023;
// A tip enters the first gap from above. Across the surface, columns
// can be completely open, one cell high, or too high for a wing.
// For a fourth-row reach the only shape is a vertical I.
#[derive(Clone, Copy)]
struct Tip {
    ok: bool,
    clear: u16,
    low: u16,
    span: u16,
    above: u16,
}
const INVALID: Tip = Tip {
    ok: false,
    clear: 0,
    low: 0,
    span: 0,
    above: 0,
};
const TIPS: [[[Tip; 4]; 4]; 7] = {
    let mut data = [[[INVALID; 4]; 4]; 7];
    let mut k = 0;
    while k < 7 {
        let mut r = 0;
        while r < 4 {
            let a = SHAPES[k][r];
            let mut u = 0;
            let mut v = 0;
            let mut j = 0;
            while j < 4 {
                if a[j].1 >= v {
                    u = a[j].0;
                    v = a[j].1;
                }
                j += 1;
            }
            let mut d = 1;
            while d <= 4 {
                let mut mask = Tip {
                    ok: true,
                    ..INVALID
                };
                let mut j = 0;
                while j < 4 {
                    let (x, y) = a[j];
                    let h = v - y;
                    let bit = 1 << (3 + x - u);
                    mask.span |= bit;
                    if h < d {
                        if x != u {
                            mask.ok = false;
                        }
                    } else {
                        mask.above |= bit;
                        if h == d {
                            mask.clear |= bit;
                        } else {
                            mask.low |= bit;
                        }
                    }
                    j += 1;
                }
                mask.ok &= v + 1 >= d;
                if mask.ok {
                    data[k][r][d - 1] = mask;
                }
                d += 1;
            }
            r += 1;
        }
        k += 1;
    }
    data
};

pub struct Roof {
    edge: u16,
    free: u16,
    low: u16,
    repeat: usize,
    gaps: [u16; 4],
    shut: [bool; 4],
}
impl Roof {
    pub fn new(rows: &[u16; 20], gray: usize) -> Self {
        let y = 20 - gray;
        let gap = FULL ^ rows[y];
        let x = gap.trailing_zeros();
        let high = rows[..y.saturating_sub(1)]
            .iter()
            .rev()
            .take_while(|&&v| v != 0)
            .fold(0, |b, r| b | r);
        let covered = high | if y != 0 { rows[y - 1] } else { 0 };
        let at = |v: u16| (v << 3) >> x;
        let mut a = Self {
            edge: at(FULL),
            free: at(FULL ^ covered),
            low: at(FULL ^ high),
            repeat: 0,
            gaps: [0; 4],
            shut: [false; 4],
        };
        if covered & gap != 0 {
            return a;
        }
        for j in 0..4.min(gray) {
            if (rows[y + j] ^ FULL) != gap {
                break;
            }
            a.repeat = j + 1;
            let next = rows.get(y + j + 1).map_or(0, |r| FULL ^ r);
            a.gaps[j] = at(next);
            a.shut[j] = next & covered != 0;
        }
        a
    }
    #[inline]
    pub fn opportunity(&self, k: usize) -> (usize, bool) {
        let mut best = 0;
        let mut clean = false;
        if k >= 7 || self.repeat == 0 {
            return (0, false);
        }
        for shape in &TIPS[k] {
            for j in (0..self.repeat).rev() {
                let m = shape[j];
                if m.ok
                    && m.span & !self.edge == 0
                    && m.clear & !self.free == 0
                    && m.low & !self.low == 0
                {
                    best = best.max(j + 1);
                    clean |= !self.shut[j] && m.above & self.gaps[j] == 0;
                    break;
                }
            }
        }
        (best, clean)
    }
}
// Minimum contacts that can cover a row, ignoring all the other rows.
const NEED: [u8; 1024] = {
    let mut t = [0u8; 1024];
    let mut mask = 0;
    while mask < 1024 {
        let mut run = 0;
        let mut x = 0;
        while x < 10 {
            if mask & (1 << x) != 0 {
                run = 0;
            } else {
                if run % 4 == 0 {
                    t[mask] += 1;
                }
                run += 1;
            }
            x += 1;
        }
        mask += 1;
    }
    t
};
fn access(rows: &[u16; 20], gr: usize) -> (u8, u8, u8) {
    let roof = Roof::new(rows, gr);
    let (mut any, mut free, mut long) = (0u8, 0u8, 0u8);
    for k in [0, 2, 3, 4, 5, 6] {
        let (n, next) = roof.opportunity(k);
        any |= u8::from(n != 0) << k;
        free |= u8::from(next) << k;
        long |= u8::from(n > 1) << k;
    }
    (any, free, long)
}
