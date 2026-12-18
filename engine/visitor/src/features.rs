//! Sparse features for the positions left after the visible pieces.
//! Each active number indexes a row of an additive or neural evaluator.
pub const TABLE: usize = 4096;
// Each column contributes its shape, relative height and at most
// one notch. Add four gap features and the 33 global features.
pub const ACTIVE: usize = 10 * 3 + 4 + 33;

#[derive(Clone, Copy)]
pub struct Position {
    pub col: [u64; 10],
    pub held: u8,
    pub gray: u8,
    pub raised: u8,
    pub unseen: u8,
    pub streak: u16,
    pub combo: u16,
    pub pending: u16,
    pub material: u16,
}
#[derive(Clone)]
pub struct Features {
    pub ids: [u16; ACTIVE],
    pub n: u8,
}
impl Features {
    #[inline]
    pub fn list(&self) -> &[u16] {
        &self.ids[..self.n as usize]
    }
    #[inline]
    fn add(&mut self, id: usize) {
        debug_assert!(id < TABLE);
        self.ids[self.n as usize] = id as u16;
        self.n += 1;
    }
}
fn gap(col: &[u64; 10], y: usize) -> usize {
    col.iter().position(|c| c >> y & 1 == 0).unwrap_or(0)
}
#[inline]
fn shape(height: usize, other: usize) -> usize {
    if other == 60 {
        7
    } else {
        (other + 3).saturating_sub(height).min(6)
    }
}
impl Position {
    #[inline]
    pub fn features(&self) -> Features {
        let mut v = Features {
            ids: [0; ACTIVE],
            n: 0,
        };
        let mut h = [60; 12];
        let mu = self.material as usize;
        let g = self.gray as usize;
        let q = g + self.raised as usize;
        let mut low = 40;
        let mut peak = 0;
        let mut sum = 0;
        let mut overhangs = 0;
        let mut odd = 0;
        let mut changes = 0;
        let mut narrow = 0;
        let mut dominant = 0;
        let mut width = 0;
        let mut slots = 0;
        let mut maxwell = 0;
        let mut empty = 0;
        let mut flat = 0;
        let mut close = 0;
        let mut top = 0;
        let mut bits = [0u64; 12];
        for x in 1..11 {
            let clean = self.col[x - 1] >> g;
            bits[x] = clean;
            let y = 64 - clean.leading_zeros() as usize;
            h[x] = y;
            low = low.min(y);
            peak = peak.max(y);
            sum += y;
            odd += y & 1;
            empty += usize::from(y == 0);
            if y > 0 {
                top |= 1 << x;
            }
        }
        let roof = peak + q;
        let due = self.pending as usize;
        let charge = (self.streak as usize).min(16);
        let held = self.held as usize;
        let chain = (self.combo as usize).min(6);
        let holes = sum - mu;
        for x in 1..11 {
            let y = h[x];
            let (l, r) = (h[x - 1], h[x + 1]);
            let a = shape(y, l);
            let b = shape(y, r);
            let d = l.min(r).saturating_sub(y);
            let delta = x.abs_diff(5).min(x.abs_diff(6));
            let covered = (bits[x] << (3usize)).checked_shr(y as u32).unwrap_or(0) as usize & 3;
            let p = if y == 0 { 4 } else { covered };
            // 0..319. Mirror each local neighborhood.
            v.add(p * 64 + a.min(b) * 8 + a.max(b));
            // 320..399. Relative height along the width of the field.
            v.add(320 + delta * 16 + (y - low).min(15));
            if x > 1 {
                changes += l.abs_diff(y);
                flat += usize::from(l == y);
            }
            width += usize::from(y == low);
            narrow += usize::from(d >= 2);
            if d > maxwell {
                maxwell = d;
                dominant = delta;
            }
            let c = bits[x];
            if c & (c + 1) != 0 {
                overhangs += 1;
                let cover = y - c.trailing_ones() as usize;
                // 400..911. Is a notch under the surface open on either side?
                let z = c.trailing_ones() as usize;
                let u = if x == 1 {
                    7
                } else {
                    (bits[x - 1] >> z) as usize & 7
                };
                let w = if x == 10 {
                    7
                } else {
                    (bits[x + 1] >> z) as usize & 7
                };
                v.add(400 + cover.min(7) * 64 + u.min(w) * 8 + u.max(w));
            }
            if x > 1 && x < 10 && d != 0 {
                let z = bits[x - 1] >> y;
                let w = bits[x + 1] >> y;
                if (z & w) & 1 != 0 && (z | w) & 2 == 0 {
                    let roofed = usize::from((z | w) & 4 != 0);
                    if z < 4 || w < 4 {
                        let mut filled = 3;
                        for (i, &f) in bits.iter().enumerate().skip(1).take(10) {
                            if i.abs_diff(x) > 1 {
                                filled &= f >> y;
                            }
                        }
                        let ready = filled.count_ones() as usize;
                        slots = slots.max(1 + 3 * roofed + ready);
                    }
                }
            }
        }
        let well = maxwell.min(8);
        let risk = (roof + due).min(31);
        if g > 0 {
            let x = gap(&self.col, g - 1);
            let run = (self.col[x] & ((1 << (g - 1)) - 1)).leading_zeros() as usize + g - 64;
            let buried = h[x + 1].min(8);
            let left = shape(h[x + 1], h[x]);
            let right = shape(h[x + 1], h[x + 2]);
            // 912..1487. Shape over the highest gray gap.
            v.add(912 + buried * 64 + left.min(right) * 8 + left.max(right));
            // 1488..1568.
            v.add(1488 + run.min(8) * 9 + buried);
            // 1569..1649.
            if run < g {
                let next = gap(&self.col, g - run - 1);
                close = x.abs_diff(next).min(8);
                v.add(1569 + h[next + 1].min(8) * 9 + close);
            }
            // 1650..1721.
            v.add(1650 + held * 9 + buried);
        }
        v.add(1722 + held * 9 + well);
        v.add(1794 + held * 7 + slots);
        v.add(1850 + held * 17 + charge);
        v.add(1986 + held * 7 + chain);
        v.add(2042 + (self.unseen as usize & 127));
        v.add(2170 + mu.min(79));
        v.add(2250 + low.min(15));
        v.add(2266 + peak.min(31));
        v.add(2298 + q.min(31));
        v.add(2330 + roof.min(31));
        v.add(2362 + risk);
        v.add(2394 + due.min(31));
        v.add(2426 + holes.min(31));
        v.add(2458 + overhangs);
        v.add(2469 + odd);
        v.add(2480 + empty);
        v.add(2491 + width);
        v.add(2502 + flat);
        v.add(2512 + changes.min(63));
        v.add(2576 + dominant * 9 + well);
        v.add(2621 + narrow);
        // 2632..3143. Read the active lanes at the bottom.
        v.add(2632 + ((top >> 1) & 511));
        // 3144..3347. Chain changes in pressure.
        v.add(3144 + charge * 12 + (risk / 2).min(11));
        // 3348..3523. How many useful cells remain at each height.
        v.add(3348 + (mu / 4).min(15) * 11 + (q / 2).min(10));
        v.add(3524 + slots * 11 + (risk / 2).min(10));
        v.add(3601 + chain * 11 + (risk / 2).min(10));
        v.add(3678 + held * 9 + (holes.min(8)));
        v.add(3750 + overhangs * 11 + (risk / 2).min(10));
        v.add(3871 + charge);
        v.add(3888 + close);
        v.add(3897 + self.raised.min(31) as usize);
        v.add(3929 + held);
        v.add(3937);
        v
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_column_has_a_hole_above_two_misaligned_gaps() {
        // Every piece of floating material introduces a notch. A second
        // distinct garbage gap introduces one more feature at index 1569+.
        let mut p = Position {
            col: std::array::from_fn(|i| if i & 1 == 0 { 0b01011 } else { 0b10011 }),
            held: 7,
            gray: 2,
            raised: 6,
            unseen: 127,
            streak: 21,
            combo: 50,
            pending: 32,
            material: 10,
        };
        p.col[0] ^= 1;
        p.col[1] ^= 2;
        let f = p.features();
        assert_eq!(f.list().len(), 67);
        assert_eq!(f.list().last(), Some(&3937));
        assert!(f.list().iter().all(|&id| usize::from(id) < TABLE));

        // The failing leaf on 31053030, seat A, lock 97.
        p.gray = 14;
        p.col = [
            245759, 95231, 114687, 65534, 196607, 261121, 196607, 229375, 184319, 229375,
        ];
        p.material = p
            .col
            .iter()
            .map(|c| (c >> p.gray).count_ones() as u16)
            .sum();
        let f = p.features();
        assert_eq!(f.list().len(), 65);
        assert_eq!(f.list().last(), Some(&3937));
    }
}
