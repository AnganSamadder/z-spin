// Hold, upcoming draws, incoming packets and line credit change on every
// visit. Only the landings and the static part of their price are reusable.
use super::{Field, Landing, Weights};
use crate::score::Shape;
#[derive(Default)]
pub(super) struct Memory {
    policy: Option<Weights>,
    slots: Vec<Slot>,
}
#[derive(Default)]
struct Slot {
    field: Field,
    key: u16,
    entries: Vec<(Landing, Shape)>,
}
const MAX_PER_PARENT: usize = 64;
impl Memory {
    pub fn begin(&mut self, w: &Weights, log: usize) {
        let length = if log == 0 { 0 } else { 1 << log };
        if self.policy.as_ref() != Some(w) || self.slots.len() != length {
            self.policy = Some(*w);
            self.slots.clear();
            self.slots.resize_with(length, Slot::default);
        }
    }
    #[inline]
    pub fn visit(
        &mut self,
        field: Field,
        p: u8,
        gray: u8,
        top: u8,
        mut f: impl FnMut(Landing, Option<Shape>) -> Shape,
    ) {
        if self.slots.is_empty() {
            field.generate(p, top, |l| {
                f(l, None);
            });
            return;
        }
        let key = 1 + u16::from(p) + (u16::from(gray) << 3) + (u16::from(top) << 9);
        let mut h = u64::from(key);
        for &c in &field.0 {
            h = h.wrapping_mul(0x9e3779b1) ^ c;
        }
        let id = (h.wrapping_mul(0x9e3779b97f4a7c15) >> 32) as usize & (self.slots.len() - 1);
        let slot = &mut self.slots[id];
        if key == slot.key && field == slot.field {
            for &(l, s) in &slot.entries {
                f(l, Some(s));
            }
        } else {
            slot.field = field;
            slot.key = key;
            slot.entries.clear();
            field.generate(p, top, |l| {
                let s = f(l, None);
                if slot.entries.len() < MAX_PER_PARENT {
                    slot.entries.push((l, s));
                } else {
                    slot.key = 0;
                } // Process the entire field but never retain a truncated list.
            });
        }
    }
}
