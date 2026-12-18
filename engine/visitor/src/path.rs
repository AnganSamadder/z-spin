//! Find a shortest sequence of actual keys for one selected footprint.
//! A position reached twice can have two different spin awards. Test the
//! final rotation before merging visits. Every move extending it would
//! overwrite the old spin, so the rest of the search can share the pose.
use crate::kicks::{I_KICKS, KICKS};
use crate::shapes::SHAPES;
use crate::{Decision, Field, Landing, Spin, View, I, NONE, O, T};

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
#[repr(u8)]
pub enum Input {
    Hold,
    Left,
    Right,
    WallLeft,
    WallRight,
    Clockwise,
    Counterclockwise,
    Half,
    Sonic,
    Lock,
}
impl Input {
    pub fn name(self) -> &'static str {
        [
            "hold",
            "moveLeft",
            "moveRight",
            "dasLeft",
            "dasRight",
            "rotateCW",
            "rotateCCW",
            "rotate180",
            "softDrop",
            "hardDrop",
        ][self as usize]
    }
}
const LIMIT: usize = 44 * 64;
struct Routes<'a> {
    board: &'a Field,
    want: Landing,
    slots: [u64; 64],
    parent: [u16; LIMIT],
    action: [Input; LIMIT],
    queue: [u16; LIMIT],
    len: usize,
}
fn descent(free: u64, top: usize) -> usize {
    64 - (!free & ((1 << top) - 1)).leading_zeros() as usize
}
impl Routes<'_> {
    fn push(
        &mut self,
        from: usize,
        pose: usize,
        top: usize,
        key: Input,
        fin: bool,
    ) -> Option<Vec<Input>> {
        let g = self.want;
        let available = self.slots[pose];
        let stop = descent(available, top);
        if available >> stop & 1 != 0 {
            let (canonical, y) = match (g.piece, pose / 16) {
                (O, _) => (pose % 16, stop),
                (I | 3 | 4, 2) => (pose - 32, stop - 1),
                (I | 3 | 4, 3) => (pose - 33, stop),
                _ => (pose, stop),
            };
            if canonical == g.pose as usize && y == g.top as usize {
                let mut spin = Spin::None;
                if stop == top
                    && matches!(
                        key,
                        Input::Clockwise | Input::Counterclockwise | Input::Half
                    )
                {
                    if (self.slots[pose - 1] | self.slots[pose + 1] | available >> 1) >> top & 1
                        == 0
                    {
                        spin = Spin::Mini;
                    }
                    if g.piece == T {
                        spin = spin.max(self.board.corners(pose, top, fin));
                    }
                }
                if spin == g.spin {
                    let mut path = vec![Input::Lock];
                    if from != LIMIT {
                        path.push(key);
                    }
                    let mut last = from;
                    while last != LIMIT && self.parent[last] as usize != LIMIT {
                        path.push(self.action[last]);
                        last = self.parent[last] as usize;
                    }
                    path.reverse();
                    return Some(path);
                }
            }
        }
        let index = pose + top * 64;
        if self.parent[index] == u16::MAX {
            self.parent[index] = from as u16;
            self.action[index] = key;
            self.queue[self.len] = index as u16;
            self.len += 1;
        }
        None
    }
    fn find(&mut self, spawn: usize) -> Option<Vec<Input>> {
        use Input::*;
        let k = self.want.piece;
        for (r, shape) in SHAPES[k as usize].iter().enumerate() {
            let left = 4 - shape.iter().map(|c| c.0).min().unwrap();
            let right = 13 - shape.iter().map(|c| c.0).max().unwrap();
            for x in left..=right {
                self.slots[16 * r + x as usize] = self.board.free(shape, x - 4);
            }
        }
        if let Some(keys) = self.push(LIMIT, 7, spawn, Lock, false) {
            return Some(keys);
        }
        let mut head = 0;
        let kicks = if k == I { &I_KICKS } else { &KICKS };
        while head < self.len {
            let from = self.queue[head] as usize;
            head += 1;
            let (i, top) = (from % 64, from / 64);
            for (dx, step, wall) in [(-1, Left, WallLeft), (1, Right, WallRight)] {
                let mut j = i.wrapping_add_signed(dx);
                if self.slots[j] >> top & 1 == 0 {
                    continue;
                }
                if let Some(path) = self.push(from, j, top, step, false) {
                    return Some(path);
                }
                let first = j;
                while self.slots[j.wrapping_add_signed(dx)] >> top & 1 != 0 {
                    j = j.wrapping_add_signed(dx);
                }
                if j != first {
                    if let Some(path) = self.push(from, j, top, wall, false) {
                        return Some(path);
                    }
                }
            }
            let r = i / 16;
            for (delta, key) in [(1, Clockwise), (3, Counterclockwise), (2, Half)] {
                let to = (r + delta) & 3;
                for &(dx, dy) in kicks[r][to] {
                    let j = (16 * to + i % 16).wrapping_add_signed(dx as isize);
                    let y = top.wrapping_add_signed(dy as isize);
                    if y >= 44 || self.slots[j] >> y & 1 == 0 {
                        continue;
                    }
                    let fin = r & 1 == 0 && to & 1 != 0 && dy == -2 && dx != 0;
                    if let Some(path) = self.push(from, j, y, key, fin) {
                        return Some(path);
                    }
                    break;
                }
            }
            let y = descent(self.slots[i], top);
            if y < top {
                if let Some(path) = self.push(from, i, y, Sonic, false) {
                    return Some(path);
                }
            }
        }
        None
    }
}
impl View {
    /// Prove the requested cells and spin with the same spawn, hold and
    /// motion rules as the visitor. The last input always commits the lock.
    pub fn prove(&self, d: &Decision) -> Option<Vec<Input>> {
        if d.swap && !self.can_hold {
            return None;
        }
        let p = if d.swap {
            if self.hold == NONE {
                self.queue[1]
            } else {
                self.hold
            }
        } else {
            self.queue[0]
        };
        if p != d.landing.piece || p >= 7 || (d.swap && self.hold == self.queue[0]) {
            return None;
        }
        let clutch = self.pressure.combo != 0;
        self.field.spawn(self.queue[0], clutch)?;
        let spawn = self.field.spawn(p, clutch).unwrap_or(22 + u8::from(p == O));
        let mut routes = Routes {
            board: &self.field,
            want: d.landing,
            slots: [0; 64],
            parent: [u16::MAX; LIMIT],
            action: [Input::Lock; LIMIT],
            queue: [0; LIMIT],
            len: 0,
        };
        let mut keys = routes.find(spawn as usize)?;
        if d.swap {
            keys.insert(0, Input::Hold)
        }
        Some(keys)
    }
}
