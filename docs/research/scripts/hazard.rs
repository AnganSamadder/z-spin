// Expected immediate death cost from the FIRST packet. A visible lock
// before the earliest possible arrival or after the latest pays nothing.
fn risk_cost(b: &Board, next: Option<Piece>, bag: u32, age: i32, step: i32, price: i32) -> i32 {
    if price == 0
        || !(5..=15).contains(&(age + step))
        || b.rows[SKY..SKY + 10].iter().all(|&r| r == 0)
    {
        return 0;
    }
    let remaining_dates = 16 - age.max(5);
    let failures = |p: Piece| (1..=7).filter(|&k| !space_for_rise(b, p, k)).count() as i32;
    let (bad, draws) = match next {
        Some(p) => (failures(p), 1),
        None => {
            let bad = (0..7)
                .filter(|&i| bag & (1 << i) != 0)
                .map(|i| failures(spawn(Kind::from_i32(i).unwrap(), false)))
                .sum::<i32>();
            (bad, bag.count_ones() as i32)
        }
    };
    let denominator = remaining_dates * 7 * draws;
    (price * bad + denominator / 2) / denominator
}

// Independent testing interface for the separate JS lift calculation.
#[wasm_bindgen]
pub fn check_hazard(rows: &[u32], next: i32, bag: u32, age: i32, step: i32, price: i32) -> i32 {
    let mut b = Board::new();
    b.rows.copy_from_slice(rows);
    let next = Kind::from_i32(next).map(|k| spawn(k, false));
    risk_cost(&b, next, bag, age, step, price)
}
