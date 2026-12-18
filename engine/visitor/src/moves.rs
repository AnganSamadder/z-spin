use super::kicks::{I_KICKS, KICKS};
use super::shapes::SHAPES;
use super::{I, O, T};

const ROWS: u64 = (1 << 40) - 1;
#[derive(Copy, Clone, Debug, Default, Eq, PartialEq, Hash)]
pub struct Field(pub [u64; 10]);

#[derive(Copy, Clone, Debug, Default, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u8)]
pub enum Spin {
    #[default]
    None,
    Mini,
    Full,
}

#[derive(Copy, Clone, Debug, Default, Eq, PartialEq)]
pub struct Landing {
    pub piece: u8,
    // High bits are orientation. Low bits encode matrix left + 4.
    pub pose: u8,
    // Absolute row of the top of Z-Spin's shape matrix. The floor is row 0.
    pub top: u8,
    pub spin: Spin,
}

impl Landing {
    pub fn cells(self) -> [(u8, u8); 4] {
        let x0 = self.pose & 15;
        SHAPES[self.piece as usize][(self.pose >> 4) as usize]
            .map(|(x, y)| (x0 + x as u8 - 4, self.top - y as u8))
    }
}

impl Field {
    pub fn from_rows(rows: &[u16]) -> Self {
        assert!(rows.len() <= 40);
        let mut out = Self::default();
        for (y, &mask) in rows.iter().enumerate() {
            assert!(mask < 1023);
            let mut row = mask;
            while row != 0 {
                out.0[row.trailing_zeros() as usize] |= 1 << y;
                row &= row - 1;
            }
        }
        out
    }
    pub fn rows(&self) -> [u16; 40] {
        std::array::from_fn(|y| {
            self.0
                .iter()
                .enumerate()
                .fold(0, |a, (x, c)| a | (((c >> y) & 1) as u16) << x)
        })
    }
    #[inline]
    pub fn height(&self) -> u32 {
        64 - self.0.iter().fold(0, |a, c| a | c).leading_zeros()
    }

    #[inline]
    pub fn put(&self, p: Landing) -> (Self, u64) {
        let mut b = *self;
        let d = PATCH[(usize::from(p.piece) << 6) + usize::from(p.pose)];
        let offset = usize::from(d.left);
        let height = p.top - d.down;
        let dst = &mut b.0[offset..offset + 4];
        for (col, mask) in dst.iter_mut().zip(d.masks) {
            let bits = u64::from(mask) << height;
            debug_assert_eq!(*col & bits, 0);
            *col |= bits;
        }
        let ends = b.0[0] & b.0[9] & b.0[4] & b.0[6];
        if ends == 0 {
            return (b, 0);
        }
        let full = ends & b.0[1] & b.0[2] & b.0[3] & b.0[5] & b.0[7] & b.0[8] & ROWS;
        if full != 0 {
            let mut above = full;
            while above != 0 {
                let row = 63 - above.leading_zeros();
                let low = (1u64 << row) - 1;
                for c in &mut b.0 {
                    *c = (*c & low) | ((*c >> 1) & !low);
                }
                above &= low;
            }
        }
        (b, full)
    }

    // Valid matrix tops for the four cells, including board limits.
    #[inline]
    pub(crate) fn free(&self, shape: &[(i32, usize); 4], left: i32) -> u64 {
        shape.iter().fold(!0, |valid, &(x, dy)| {
            valid & ((!self.0[(x + left) as usize] & ROWS) << dy)
        })
    }
    #[inline]
    pub fn spawn(&self, kind: u8, clutch: bool) -> Option<u8> {
        self.spawn_at(kind, 22 + u8::from(kind == O), clutch)
    }
    #[inline]
    pub(crate) fn spawn_at(&self, kind: u8, y: u8, clutch: bool) -> Option<u8> {
        let free = self.free(&SHAPES[kind as usize][0], 3) >> y;
        if free & 1 != 0 {
            Some(y)
        } else if clutch && free != 0 {
            Some(y + free.trailing_zeros() as u8)
        } else {
            None
        }
    }

    // Sonic descent has no opportunity for a mid-air turn. The first
    // blocked row below each reachable top determines its one endpoint.
    pub fn generate(&self, kind: u8, top: u8, mut emit: impl FnMut(Landing)) {
        let distinct = match kind {
            O => 1,
            I | 3 | 4 => 2,
            _ => 4,
        };
        let mut valid = [0u64; 64];
        let mut ids = 0u64;
        let mut direct = [0u64; 64];
        let mut covered = false;
        let mut open = true;
        let sky = 1u64 << top;
        self.map_heights(kind, &mut valid, &mut ids);
        for_each_bit(ids, |idx| {
            let free = valid[idx];
            open &= free & sky != 0;
            let stop = 64 - (!free & (sky - 1)).leading_zeros();
            direct[idx] = 1 << stop;
            covered |= free & (direct[idx] - 1) != 0;
        });
        // With an unobstructed spawn, every pose can drop vertically.
        // Any other lock needs a legal pose underneath an obstruction.
        // T corner awards can depend on the last turn even on a direct drop.
        if open && !covered && kind != T {
            let mut mask = ids & canonical_mask(distinct);
            while mask != 0 {
                let i = mask.trailing_zeros() as usize;
                mask &= mask - 1;
                emit(Landing {
                    piece: kind,
                    pose: i as u8,
                    top: direct[i].trailing_zeros() as u8,
                    spin: Spin::None,
                });
            }
            return;
        }
        let mut reach = [0u64; 64];
        let mut done = [0u64; 64];
        let mut turn = [0u64; 64];
        let mut fin = [0u64; 64];
        let mut work = 0;
        if open {
            for_each_bit(ids, |i| reach[i] = sky | direct[i]);
            work = ids;
        } else {
            // The referee accepts a blocked hold if the very next movement
            // escapes. The blocked pose itself is never emitted.
            reach[7] = sky;
            work |= 1 << 7;
        }
        let blocked = valid[7] & sky == 0;
        let kicks = if kind == I { &I_KICKS } else { &KICKS };
        while work != 0 {
            let i = work.trailing_zeros() as usize;
            work &= work - 1;
            let wave = reach[i] & !done[i];
            let free = valid[i];
            done[i] |= wave;
            let mut dropping = wave & (free << 1);
            while dropping != 0 {
                let below = dropping.isolate_lowest_one() - 1;
                dropping &= dropping - 1;
                let target = 1u64 << (64 - (!free & below).leading_zeros());
                if reach[i] & target == 0 {
                    reach[i] |= target;
                    work |= 1 << i;
                }
            }
            for j in [i - 1, i + 1] {
                if wave & valid[j] & !reach[j] != 0 {
                    reach[j] |= wave & valid[j];
                    work |= 1 << j;
                }
            }
            if kind == O && !(blocked && i == 7 && wave & sky != 0) {
                continue;
            }
            let r = i / 16;
            for to in [(r + 1) & 3, (r + 3) & 3, (r + 2) & 3] {
                let at = if kind == O { i } else { to * 16 + (i & 15) };
                let mut rest = wave;
                for &(dx, dy) in kicks[r][to] {
                    let j = at.wrapping_add_signed(dx as isize);
                    let hits = rest.rotate_left(dy as u32) & valid[j];
                    if hits != 0 {
                        if hits & !reach[j] != 0 {
                            reach[j] |= hits;
                            work |= 1 << j;
                        }
                        turn[j] |= hits;
                        if kind == T && r & 1 == 0 && to & 1 != 0 && dy == -2 && dx != 0 {
                            fin[j] |= hits;
                        }
                        rest &= !hits.rotate_right(dy as u32);
                        if rest == 0 {
                            break;
                        }
                    }
                }
            }
        }
        if blocked {
            reach[7] &= !sky;
        }
        if distinct == 2 {
            // South and west use the same cells as north and east with
            // different pivots. Fold after kicks, never before.
            for x in 2..=13 {
                reach[x] |= reach[32 + x] >> 1;
                reach[16 + x - 1] |= reach[48 + x];
                turn[x] |= turn[32 + x] >> 1;
                turn[16 + x - 1] |= turn[48 + x];
            }
        }
        for_each_bit(ids & canonical_mask(distinct), |i| {
            let locks = reach[i] & valid[i] & !(valid[i] << 1);
            let fixed = !(valid[i - 1] | valid[i + 1] | (valid[i] >> 1));
            for_each_bit(locks, |y| {
                let mut spin = Spin::None;
                if (turn[i] >> y) & 1 != 0 || kind == O {
                    // For non-T pieces the bridge selects an ordinary
                    // entrance if one exists. A spawn wedged on all four
                    // sides, or a shift from a blocked hold, can be the
                    // same landing as a later turn with a mini award.
                    let plain_start = kind != T
                        && ((y == top as usize && (i == 7 || (blocked && (i == 6 || i == 8))))
                            || (blocked && i == 7 && y + 1 == top as usize));
                    if (fixed >> y) & 1 != 0 && !plain_start {
                        spin = Spin::Mini;
                    }
                    if kind == T {
                        spin = spin.max(self.corners(i, y, fin[i] >> y & 1 != 0));
                    }
                }
                emit(Landing {
                    piece: kind,
                    pose: i as u8,
                    top: y as u8,
                    spin,
                });
            });
        });
    }

    pub(crate) fn corners(&self, pose: usize, top: usize, fin: bool) -> Spin {
        let x = (pose & 15) - 3;
        let filled = |col: usize| {
            let c = self.0.get(col).copied().unwrap_or(!0) | !ROWS;
            ((c << 2) | 3) >> top
        };
        let l = filled(x.wrapping_sub(1));
        let r = filled(x + 1);
        let corners = (l >> 2 & 1) | (r >> 1 & 2) | (r << 2 & 4) | (l << 3 & 8);
        if corners.count_ones() < 3 {
            return Spin::None;
        }
        let front = [3, 6, 12, 9][pose >> 4];
        if fin || corners & front == front {
            Spin::Full
        } else {
            Spin::Mini
        }
    }
}

fn canonical_mask(rotations: usize) -> u64 {
    !0u64 >> (64 - rotations * 16)
}

#[inline]
fn for_each_bit(mut mask: u64, mut use_bit: impl FnMut(usize)) {
    while mask != 0 {
        use_bit(mask.trailing_zeros() as usize);
        mask &= mask - 1;
    }
}

// Every shape fits in a four-column window. At the right edge slide
// that window left, padding the shape with zeros on its left side.
#[derive(Clone, Copy)]
struct Patch {
    left: u8,
    down: u8,
    masks: [u8; 4],
}
const PATCH: [Patch; 7 * 64] = {
    let mut data = [Patch {
        left: 0,
        down: 0,
        masks: [0; 4],
    }; 7 * 64];
    let mut i = 0;
    while i < data.len() {
        let shape = SHAPES[i >> 6][(i >> 4) & 3];
        let mut j = 0;
        let mut min = 14;
        let mut max = 0;
        let mut bottom = 0;
        while j < 4 {
            let x = (i & 15) + shape[j].0 as usize;
            if x < min {
                min = x
            }
            if x > max {
                max = x
            }
            if shape[j].1 > bottom {
                bottom = shape[j].1;
            }
            j += 1;
        }
        if min >= 4 && max < 14 {
            let left = if min > 10 { 6 } else { min - 4 };
            j = 0;
            while j < 4 {
                let x = (i & 15) + shape[j].0 as usize - 4 - left;
                data[i].masks[x] |= 1 << (bottom - shape[j].1);
                j += 1;
            }
            data[i].left = left as u8;
            data[i].down = bottom as u8;
        }
        i += 1;
    }
    data
};

#[cfg(test)]
mod reference {
    use super::*;
    fn put(mut board: Field, p: Landing) -> (Field, u64) {
        for (x, y) in p.cells() {
            board.0[x as usize] |= 1 << y;
        }
        let mut pending = board.0.iter().fold(ROWS, |s, c| s & c);
        let mask = pending;
        while pending != 0 {
            let h = 63 - pending.leading_zeros();
            let level = (1u64 << h) - 1;
            for b in &mut board.0 {
                *b = (*b & level) | ((*b >> 1) & !level)
            }
            pending &= level;
        }
        (board, mask)
    }
    #[test]
    fn compare_all_poses_and_heights() {
        let mut state = 0x27478d9_u64;
        let mut rnd = || {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state
        };
        let mut n = 0;
        for piece in 0..7 {
            for rot in 0..4 {
                let shape = SHAPES[piece as usize][rot as usize];
                for offset in 0..16 {
                    for top in 0..44 {
                        if !shape.iter().all(|(x, d)| {
                            (4..14).contains(&(i32::from(offset) + x)) && *d <= top && top - d < 40
                        }) {
                            continue;
                        }
                        let p = Landing {
                            piece,
                            pose: 16 * rot + offset,
                            top: top as u8,
                            spin: Spin::None,
                        };
                        for template in 0..48 {
                            let mut before = Field(std::array::from_fn(|_| rnd() & ROWS));
                            if template == 0 {
                                before = Field::default();
                            }
                            for (i, (_, y)) in p.cells().into_iter().enumerate() {
                                if template & (1 << i) != 0 {
                                    for c in &mut before.0 {
                                        *c |= 1 << y
                                    }
                                }
                            }
                            for (x, y) in p.cells() {
                                before.0[x as usize] &= !(1 << y);
                            }
                            let want = put(before, p);
                            let actual = before.put(p);
                            assert_eq!(actual, want, "placement {p:?}");
                            n += 1;
                        }
                    }
                }
            }
        }
        assert!(n > 400000);
    }
}

impl Field {
    // A constant shape and orientation lets the compiler construct an
    // entire run of horizontal positions from the ten input columns.
    #[inline(always)]
    fn masks<const K: usize, const R: usize>(&self, valid: &mut [u64; 64], ids: &mut u64) {
        let s = &SHAPES[K][R];
        let first = 4 - s.iter().map(|p| p.0).min().unwrap() as usize;
        let last = 13 - s.iter().map(|p| p.0).max().unwrap() as usize;
        *ids |= ((2u64 << last) - (1u64 << first)) << (R * 16);
        for x in first..=last {
            valid[R * 16 + x] = self.free(s, x as i32 - 4);
        }
    }
    #[inline(always)]
    fn orientations<const K: usize>(&self, valid: &mut [u64; 64], ids: &mut u64) {
        self.masks::<K, 0>(valid, ids);
        if K != O as usize {
            self.masks::<K, 1>(valid, ids);
            if K == I as usize || K == 3 || K == 4 {
                // These three shapes use the same occupied cells at
                // opposite rotations, with different matrix pivots.
                // Keep separate entries for all subsequent kick tests.
                for x in 2..14 {
                    valid[32 + x] = valid[x] << 1;
                    valid[48 + x] = valid[16 + x - 1];
                }
                *ids |= ((*ids & 0xffff) << 32) | ((*ids & 0xffff0000) << 33);
            } else {
                self.masks::<K, 2>(valid, ids);
                self.masks::<K, 3>(valid, ids);
            }
        }
    }
    fn map_heights(&self, kind: u8, a: &mut [u64; 64], m: &mut u64) {
        match kind {
            I => self.orientations::<0>(a, m),
            O => self.orientations::<1>(a, m),
            T => self.orientations::<2>(a, m),
            3 => self.orientations::<3>(a, m),
            4 => self.orientations::<4>(a, m),
            5 => self.orientations::<5>(a, m),
            6 => self.orientations::<6>(a, m),
            _ => unreachable!(),
        }
    }
}

impl Field {
    #[cfg(test)]
    fn original(&self, kind: u8, top: u8, mut emit: impl FnMut(Landing)) {
        let shape = &SHAPES[kind as usize];
        let distinct = match kind {
            O => 1,
            I | 3 | 4 => 2,
            _ => 4,
        };
        let mut valid = [0u64; 64];
        let mut ids = 0u64;
        let mut direct = [0u64; 64];
        let mut covered = false;
        let mut open = true;
        let sky = 1u64 << top;
        for (r, s) in shape.iter().enumerate() {
            if r == 1 && kind == O {
                break;
            }
            let first = 4 - s.iter().map(|v| v.0).min().unwrap();
            let last = 13 - s.iter().map(|v| v.0).max().unwrap();
            let base = r * 16;
            for x in first..=last {
                let idx = base + x as usize;
                ids |= 1 << idx;
                let free = self.free(s, x - 4);
                valid[idx] = free;
                open &= free & sky != 0;
                let stop = 64 - (!free & (sky - 1)).leading_zeros();
                direct[idx] = 1 << stop;
                covered |= free & (direct[idx] - 1) != 0;
            }
        }
        // With an unobstructed spawn, every pose can drop vertically.
        // Any other lock needs a legal pose underneath an obstruction.
        // T corner awards can depend on the last turn even on a direct drop.
        if open && !covered && kind != T {
            let mut mask = ids & canonical_mask(distinct);
            while mask != 0 {
                let i = mask.trailing_zeros() as usize;
                mask &= mask - 1;
                emit(Landing {
                    piece: kind,
                    pose: i as u8,
                    top: direct[i].trailing_zeros() as u8,
                    spin: Spin::None,
                });
            }
            return;
        }
        let mut reach = [0u64; 64];
        let mut done = [0u64; 64];
        let mut turn = [0u64; 64];
        let mut fin = [0u64; 64];
        let mut work = 0;
        if open {
            for_each_bit(ids, |i| reach[i] = sky | direct[i]);
            work = ids;
        } else {
            // The referee accepts a blocked hold if the very next movement
            // escapes. The blocked pose itself is never emitted.
            reach[7] = sky;
            work |= 1 << 7;
        }
        let blocked = valid[7] & sky == 0;
        let kicks = if kind == I { &I_KICKS } else { &KICKS };
        while work != 0 {
            let i = work.trailing_zeros() as usize;
            work &= work - 1;
            let wave = reach[i] & !done[i];
            let free = valid[i];
            done[i] |= wave;
            let mut dropping = wave & (free << 1);
            while dropping != 0 {
                let below = dropping.isolate_lowest_one() - 1;
                dropping &= dropping - 1;
                let target = 1u64 << (64 - (!free & below).leading_zeros());
                if reach[i] & target == 0 {
                    reach[i] |= target;
                    work |= 1 << i;
                }
            }
            for j in [i - 1, i + 1] {
                if wave & valid[j] & !reach[j] != 0 {
                    reach[j] |= wave & valid[j];
                    work |= 1 << j;
                }
            }
            if kind == O && !(blocked && i == 7 && wave & sky != 0) {
                continue;
            }
            let r = i / 16;
            for to in [(r + 1) & 3, (r + 3) & 3, (r + 2) & 3] {
                let at = if kind == O { i } else { to * 16 + (i & 15) };
                let mut rest = wave;
                for &(dx, dy) in kicks[r][to] {
                    let j = at.wrapping_add_signed(dx as isize);
                    let hits = rest.rotate_left(dy as u32) & valid[j];
                    if hits != 0 {
                        if hits & !reach[j] != 0 {
                            reach[j] |= hits;
                            work |= 1 << j;
                        }
                        turn[j] |= hits;
                        if kind == T && r & 1 == 0 && to & 1 != 0 && dy == -2 && dx != 0 {
                            fin[j] |= hits;
                        }
                        rest &= !hits.rotate_right(dy as u32);
                        if rest == 0 {
                            break;
                        }
                    }
                }
            }
        }
        if blocked {
            reach[7] &= !sky;
        }
        if distinct == 2 {
            // South and west use the same cells as north and east with
            // different pivots. Fold after kicks, never before.
            for x in 2..=13 {
                reach[x] |= reach[32 + x] >> 1;
                reach[16 + x - 1] |= reach[48 + x];
                turn[x] |= turn[32 + x] >> 1;
                turn[16 + x - 1] |= turn[48 + x];
            }
        }
        for_each_bit(ids & canonical_mask(distinct), |i| {
            let locks = reach[i] & valid[i] & !(valid[i] << 1);
            let fixed = !(valid[i - 1] | valid[i + 1] | (valid[i] >> 1));
            for_each_bit(locks, |y| {
                let mut spin = Spin::None;
                if (turn[i] >> y) & 1 != 0 || kind == O {
                    // For non-T pieces the bridge selects an ordinary
                    // entrance if one exists. A spawn wedged on all four
                    // sides, or a shift from a blocked hold, can be the
                    // same landing as a later turn with a mini award.
                    let plain_start = kind != T
                        && ((y == top as usize && (i == 7 || (blocked && (i == 6 || i == 8))))
                            || (blocked && i == 7 && y + 1 == top as usize));
                    if (fixed >> y) & 1 != 0 && !plain_start {
                        spin = Spin::Mini;
                    }
                    if kind == T {
                        spin = spin.max(self.corners(i, y, fin[i] >> y & 1 != 0));
                    }
                }
                emit(Landing {
                    piece: kind,
                    pose: i as u8,
                    top: y as u8,
                    spin,
                });
            });
        });
    }
}

#[cfg(test)]
mod sky_columns {
    use super::*;
    fn check(b: Field, p: u8, y: u8) -> usize {
        let mut a = Vec::new();
        let mut v = Vec::new();
        b.generate(p, y, |l| a.push(l));
        b.original(p, y, |l| v.push(l));
        assert_eq!(a, v, "shape {p}, top {y}, field {b:?}");
        v.len()
    }

    #[test]
    fn every_pivot_and_raw_mask() {
        let mut state = 0x9ca53b1du64;
        let mut cols = [0u64; 10];
        for sample in 0..640 {
            for c in &mut cols {
                state = state.wrapping_mul(6364136223846793005).wrapping_add(4709);
                *c = if sample == 0 { 0 } else { state >> 24 };
            }
            let b = Field(cols);
            for k in 0..7 {
                let mut a = [0u64; 64];
                let mut m = 0;
                b.map_heights(k, &mut a, &mut m);
                let mut n = 0u64;
                for (r, s) in SHAPES[k as usize]
                    .iter()
                    .enumerate()
                    .take(if k == O { 1 } else { 4 })
                {
                    for location in 0..16 {
                        let at = location + r * 16;
                        let left = location as i32 - 4;
                        let ok = s.iter().all(|(dx, _)| (0..10).contains(&(left + dx)));
                        if ok {
                            n |= 1 << at;
                        }
                        let expected = if ok { b.free(s, left) } else { 0 };
                        assert_eq!(a[at], expected, "column case {sample}/{k}/{r}/{left}");
                    }
                }
                assert_eq!(m, n, "orientation {k}");
            }
        }
    }

    #[test]
    fn ordered_stops_kicks_and_spins() {
        let mut state = 0x5b1379160abu64;
        let mut ran = 0;
        let mut advance = || {
            state = state.wrapping_mul(6364136223846793005).wrapping_add(17);
            state >> 24
        };
        for i in 0..1536 {
            let height = i % 24;
            let mut rows = [0; 40];
            for (y, h) in rows[..height].iter_mut().enumerate() {
                *h = match i / 24 % 6 {
                    0 => 1023 ^ (1 << (advance() % 10)),
                    1 => {
                        if y + 2 < height {
                            1023 ^ 2
                        } else {
                            (advance() % 1023) as u16
                        }
                    }
                    2 => {
                        if y + 1 == height {
                            1 << (advance() % 10)
                        } else {
                            0
                        }
                    }
                    3 => 1015u16.rotate_left((y % 3) as u32) & 1023,
                    _ => (advance() % 1023) as u16,
                };
            }
            let b = Field::from_rows(&rows);
            for kind in 0..7 {
                for y in [
                    22 + u8::from(kind == O),
                    height as u8,
                    (advance() % 24) as u8,
                ] {
                    ran += check(b, kind, y);
                }
            }
        }
        for x in 1..9 {
            for r in 0..1024 {
                let mut a = Field::default();
                a.0[x - 1] = r & 15;
                a.0[x] = (r >> 4) & 3;
                a.0[x + 1] = (r >> 6) & 15;
                ran += check(a, T, 22);
            }
        }
        eprintln!("Tested {ran} ordered landings across 40448 inputs");
        assert!(ran > 300000);
    }
}
