use z_spin_visitor::{Field, Pressure, Spin, I, O, T};
#[test]
fn spawn_and_sonic_drop() {
    let f = Field::default();
    for (piece, total) in [17, 9, 34, 17, 17, 34, 34].into_iter().enumerate() {
        let k = piece as u8;
        let mut found = 0;
        f.generate(k, f.spawn(k, false).unwrap(), |p| {
            assert_eq!(p.spin, Spin::None);
            assert_eq!(p.cells().map(|v| v.1).into_iter().min(), Some(0));
            let (next, clear) = f.put(p);
            assert_eq!(clear, 0);
            assert_eq!(next.0.iter().map(|v| v.count_ones()).sum::<u32>(), 4);
            found += 1;
        });
        assert_eq!(found, total);
    }
}
#[test]
fn wedged_spawn_accepts_direct_drop() {
    // The 2x2 opening can also be entered by rotating the O in place.
    // The bridge uses the ordinary move if requested without a spin.
    let mut rows = [0; 24];
    rows[20] = 16;
    rows[21] = 8 | 64;
    rows[23] = 16;
    let f = Field::from_rows(&rows);
    let mut got = vec![];
    f.generate(O, f.spawn(O, false).unwrap(), |p| got.push(p));
    assert_eq!(got.len(), 1);
    assert_eq!(got[0].spin, Spin::None);
    assert_eq!(got[0].top, 23);
    assert_eq!(f.spawn(I, false), None);
    assert_eq!(f.spawn(I, true), Some(23));
    assert_eq!(f.spawn(T, true), Some(25));
}
#[test]
fn gray_quad_and_delayed_rows() {
    let mut pressure = Pressure {
        charge: 1,
        due: [3, 4, 5],
        ..Default::default()
    };
    let lock = pressure.lock(14, 4, Spin::None, true, false);
    assert_eq!((lock.attack, lock.canceled, lock.sent), (6, 6, 0));
    assert_eq!(pressure.due, [1, 5, 0]);
    assert_eq!(pressure.lock(15, 0, Spin::None, false, false).rise, 1);
    assert_eq!(pressure.lock(16, 0, Spin::None, false, false).rise, 5);
    assert_eq!(pressure.charge, 2);
}
#[test]
fn opening_bonus_depends_on_previously_sent_rows() {
    let mut pressure = Pressure {
        due: [7, 0, 0],
        ..Default::default()
    };
    let mut other = pressure;
    other.opener_sent = 8;
    assert_eq!(pressure.lock(13, 2, Spin::Full, false, false).canceled, 7);
    assert_eq!(other.lock(13, 2, Spin::Full, false, false).canceled, 4);
}
#[test]
fn surge_precedes_line_damage() {
    let mut pressure = Pressure {
        charge: 12,
        due: [5, 0, 0],
        ..Default::default()
    };
    let event = pressure.lock(7, 2, Spin::None, false, false);
    assert_eq!(
        (event.surge, event.attack, event.canceled, event.sent),
        (11, 12, 5, 8)
    );
    assert_eq!(pressure.opener_sent, 4);
}
