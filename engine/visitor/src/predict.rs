// Empirical adjustment from the retained public boards. High bits and unseen
// garbage columns never enter this model. No foreign runtime or floats.
use crate::features::{Position, TABLE};
use crate::search::State;

#[inline]
fn adjustment<const H: usize>(state: &State, unseen: u8, model: &[u8]) -> i32 {
    debug_assert_eq!(model.len(), TABLE * H * 2);
    let x = Position {
        col: state.field.0,
        held: state.hold,
        gray: state.gray,
        raised: state.risen,
        unseen,
        streak: state.chain.charge,
        combo: state.chain.combo,
        pending: state.chain.pending(),
        material: state.cells,
    }
    .features();
    let mut sums = [0i32; H];
    for &k in x.list() {
        let start = k as usize * H * 2;
        let row = &model[start..start + H * 2];
        for (s, w) in sums.iter_mut().zip(row.as_chunks::<2>().0) {
            *s += i16::from_le_bytes(*w) as i32;
        }
    }
    let mut n = sums[0];
    for (j, value) in sums.into_iter().enumerate().skip(1) {
        let a = value.clamp(0, 4096);
        if j & 1 == 1 {
            n -= a;
        } else {
            n += a;
        }
    }
    // Model units = 1/2048 of an outgoing row. Evaluator uses 1/64.
    (n / 32).clamp(-640, 640)
}
pub(crate) fn value(s: &State, bag: u8, model: usize) -> i32 {
    match model {
        1 => adjustment::<1>(s, bag, include_bytes!("predict-1.i16")),
        2 => adjustment::<9>(s, bag, include_bytes!("predict-2.i16")),
        3 => adjustment::<17>(s, bag, include_bytes!("predict-3.i16")),
        _ => 0,
    }
}
