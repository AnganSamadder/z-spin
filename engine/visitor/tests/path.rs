use z_spin_visitor::{Decision, Field, Input, Pressure, Spin, View, I, NONE, O, T};
fn board(rows: &[u16], active: u8, hold: u8) -> View {
    View {
        field: Field::from_rows(rows),
        gray: 0,
        hold,
        can_hold: true,
        pressure: Pressure::default(),
        queue: [active; 6],
        unseen: 127,
        locked: 0,
    }
}
#[test]
fn proof_can_return_to_an_already_seen_pose_with_a_spin() {
    // Rotating into a closed pocket must preserve the final spin even
    // when those cells can also be reached with a hard drop.
    let v = board(&[1021, 1016, 1020], T, NONE);
    let mut full = 0;
    v.field.generate(T, 22, |p| {
        if p.spin == Spin::Full {
            let keys = v
                .prove(&Decision {
                    landing: p,
                    ..Decision::default()
                })
                .unwrap();
            assert_eq!(keys.last(), Some(&Input::Lock));
            assert!(matches!(
                keys[keys.len() - 2],
                Input::Clockwise | Input::Counterclockwise | Input::Half
            ));
            full += 1;
        }
    });
    assert!(full > 0);
}
#[test]
fn all_empty_field_targets_have_a_short_path() {
    for piece in 0..7 {
        let mut v = board(&[], piece, NONE);
        let spawn = v.field.spawn(piece, false).unwrap();
        v.queue[1] = piece;
        v.field.generate(piece, spawn, |landing| {
            for swap in [false, true] {
                let d = Decision {
                    landing,
                    swap,
                    ..Decision::default()
                };
                let keys = v.prove(&d).unwrap();
                assert_eq!(keys.last(), Some(&Input::Lock));
                assert_eq!(keys[0] == Input::Hold, swap);
                assert!(keys.len() <= 5 + usize::from(swap));
            }
        });
    }
}
#[test]
fn a_rejected_hold_or_impossible_piece_has_no_path() {
    let mut v = board(&[], T, I);
    v.can_hold = false;
    let mut d = Decision {
        swap: true,
        ..Decision::default()
    };
    assert!(v.prove(&d).is_none());
    v.can_hold = true;
    d.landing.piece = O;
    assert!(v.prove(&d).is_none());
}
