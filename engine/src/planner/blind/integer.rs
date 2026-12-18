use super::input::{ACTIVE, SIZE};
#[cfg(target_arch = "wasm32")]
use packed as sums;
#[cfg(not(target_arch = "wasm32"))]
use scalar as sums;
pub const N: usize = 16;
pub const LENGTH: usize = (SIZE + 2) * N;
// Multiply only after adding every feature for a hidden unit. With
// eight-bit weights the accumulator's range fits within 16 bits.
// The serializer bounds the sum of the absolute output weights.
#[inline]
pub fn estimate(ids: &[u16; ACTIVE], model: &[u8; LENGTH]) -> i32 {
    let z = sums(ids, model);
    let mut v = 0;
    for (k, &j) in z.iter().enumerate() {
        if j > 0 {
            let l = SIZE * N + k * 2;
            let scale = i16::from_le_bytes([model[l], model[l + 1]]);
            v += i32::from(j) * i32::from(scale);
        }
    }
    ((v + 128) >> 8) - 960
}

#[cfg(any(test, not(target_arch = "wasm32")))]
#[inline]
fn scalar(ids: &[u16; ACTIVE], model: &[u8; LENGTH]) -> [i16; N] {
    let mut z = [0i16; N];
    for &id in ids {
        let l = id as usize * N;
        let chunk = &model[l..l + N];
        for k in 0..N {
            z[k] += i16::from(chunk[k] as i8);
        }
    }
    z
}
#[cfg(any(test, target_arch = "wasm32"))]
// WebAssembly without SIMD. Flip the sign bit to map [-128,127] to
// [0,255]. Four partial sums fit in the even bytes of one word, four in
// the odd bytes of the other. None can carry over a 16-bit boundary.
#[inline]
fn packed(ids: &[u16; ACTIVE], model: &[u8; LENGTH]) -> [i16; N] {
    const SIGN: u64 = 0x8080_8080_8080_8080;
    const BYTE: u64 = 0x00ff_00ff_00ff_00ff;
    const BIAS: i32 = 128 * ACTIVE as i32;
    const _: () = assert!(ACTIVE * 255 <= u16::MAX as usize && N == 16);
    let (mut even_lo, mut odd_lo, mut even_hi, mut odd_hi) = (0u64, 0u64, 0u64, 0u64);
    for &id in ids {
        let at = usize::from(id) * 16;
        let slice = &model[at..at + 16];
        let lo = u64::from_le_bytes(slice[..8].try_into().unwrap()) ^ SIGN;
        let hi = u64::from_le_bytes(slice[8..].try_into().unwrap()) ^ SIGN;
        even_lo += lo & BYTE;
        odd_lo += (lo >> 8) & BYTE;
        even_hi += hi & BYTE;
        odd_hi += (hi >> 8) & BYTE;
    }
    let mut out = [0i16; N];
    for (i, chunk) in out.as_chunks_mut::<8>().0.iter_mut().enumerate() {
        let (even, odd) = if i == 0 {
            (even_lo, odd_lo)
        } else {
            (even_hi, odd_hi)
        };
        for k in 0..4 {
            chunk[k * 2] = (((even >> (16 * k)) & 65535) as i32 - BIAS) as i16;
            chunk[k * 2 + 1] = (((odd >> (16 * k)) & 65535) as i32 - BIAS) as i16;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn equal(ids: &[u16; ACTIVE], weights: &[u8; LENGTH]) {
        let plain = scalar(ids, weights);
        assert_eq!(packed(ids, weights), plain);
        assert_eq!(sums(ids, weights), plain);
    }

    #[test]
    fn web_sums_keep_all_sixteen_signs_and_stay_within_their_lanes() {
        let mut weights = Box::new([0u8; LENGTH]);
        for value in [0, 1, 63, 127, 128, 129, 254, 255] {
            weights[..SIZE * N].fill(value);
            equal(&[0; ACTIVE], &weights);
            equal(&[(SIZE - 1) as u16; ACTIVE], &weights);
        }
        let mut ids = std::array::from_fn(|i| i as u16);
        let mut state = 0xc601_0123u32;
        for i in 0..16 {
            for b in &mut weights[..SIZE * N] {
                state ^= state << 13;
                state ^= state >> 17;
                state ^= state << 5;
                *b = state as u8;
            }
            for k in 0..16 {
                for (j, id) in ids.iter_mut().enumerate() {
                    *id = ((k * 3571 + j * 123 + i * 701) % SIZE) as u16;
                }
                equal(&ids, &weights);
                equal(&ids, super::super::WEIGHTS);
            }
        }
    }
}
