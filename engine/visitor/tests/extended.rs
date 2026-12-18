use z_spin_visitor::{Options, Pressure, Search, Spin, View};

fn fire(
    n: u16,
    lines: u8,
    combo: u16,
    charge: u16,
    pc: bool,
    dug: bool,
    spin: Spin,
) -> (u16, u16, u16) {
    let mut p = Pressure {
        combo,
        charge,
        due: [1, 0, 0],
        ..Pressure::default()
    };
    let q = p.lock(n, lines, spin, dug, pc);
    (q.attack, q.sent, q.surge)
}

#[test]
fn later_play_accepts_public_positions_within_the_study() {
    let mut obs = [0; 57];
    obs[41] = 0;
    obs[42] = 1;
    obs[49..55].copy_from_slice(&[1, 2, 3, 4, 5, 6]);
    obs[55] = 1;
    obs[56] = 1535;
    let v = View::parse(&obs).unwrap();
    let o = Options::parse("width=4,branches=1,continuation=2,span=7").unwrap();
    let d = Search::default().choose(&v, &o).unwrap();
    assert_eq!(d.depth, 14);
    assert!(v.prove(&d).is_some());
    obs[56] += 1;
    assert!(View::parse(&obs).is_none());
}

#[test]
fn round_after_multiplying_fractional_attacks() {
    // A double after a single has 1.25 raw points. On move 1,121
    // the multiplier exceeds 1.8 and so the packet is two.
    assert_eq!(fire(719, 2, 1, 0, false, false, Spin::None), (1, 0, 0));
    assert_eq!(fire(720, 2, 1, 0, false, false, Spin::None), (1, 0, 0));
    assert_eq!(fire(1120, 2, 1, 0, false, false, Spin::None), (2, 1, 0));
    // A single with a long combo is logarithmic before scaling.
    assert_eq!(fire(1120, 1, 4, 0, false, false, Spin::None), (3, 2, 0));
}

#[test]
fn surge_all_clear_and_clean_dig_are_separate() {
    // Release (6-1) points separately from the 2 raw attack of a triple.
    assert_eq!(fire(1120, 3, 0, 6, false, false, Spin::None), (12, 11, 9));
    // A first powered double has 4 points, one flat dig and a 5-point wipe.
    assert_eq!(fire(1120, 2, 0, 0, true, true, Spin::Full), (17, 16, 0));
    // At 1,271 the multiplier exceeds two. The dig is still a single point.
    assert_eq!(fire(1270, 1, 0, 0, false, true, Spin::Mini), (1, 0, 0));
}
