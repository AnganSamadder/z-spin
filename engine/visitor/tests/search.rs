use z_spin_visitor::{Options, Search, View, I};
fn opening() -> [i32; 57] {
    let mut a = [0; 57];
    a[41] = 7;
    a[42] = 1;
    a[49..55].copy_from_slice(&[6, 5, 2, 3, 4, 1]);
    a[55] = 1 << I;
    a
}
#[test]
fn public_observation_has_an_exact_length() {
    let a = opening();
    assert!(View::parse(&a).is_some());
    for n in 0..=56 {
        assert!(View::parse(&a[..n]).is_none())
    }
    let mut extra = a.to_vec();
    extra.push(0);
    assert!(View::parse(&extra).is_none());
    for (i, v) in [(0, -1), (39, 1023), (41, 8), (54, 7), (55, 0), (56, 1536)] {
        let mut b = a;
        b[i] = v;
        assert!(View::parse(&b).is_none(), "{i} {v}");
    }
}
#[test]
fn fixed_work_replays_between_searches() {
    let a = opening();
    let v = View::parse(&a).unwrap();
    let opt = Options::parse("width=16").unwrap();
    let mut search = Search::default();
    let start = search.choose(&v, &opt).unwrap();
    assert_eq!(start.depth, 7);
    assert_ne!(start.nodes, 0);
    assert!(start.lines == 0 && start.exchange.sent == 0);
    for mut other in [v.clone(), v.clone()] {
        other.queue.swap(1, 5);
        other.unseen = 127;
        assert_eq!(search.choose(&other, &opt).unwrap().depth, 6);
        assert_eq!(search.choose(&v, &opt).unwrap().pack(), start.pack());
    }
}
#[test]
fn invalid_tuning_is_rejected() {
    for text in [
        "width=0",
        "width=-1",
        "width=2049",
        "a=33",
        "ceiling=1",
        "decay=17",
        "hold=1x",
        "oops",
    ] {
        assert!(Options::parse(text).is_none(), "{text}");
    }
}
#[test]
fn the_first_move_cannot_use_a_hypothetical_piece() {
    let mut a = opening();
    let opts = Options::parse("width=8,branches=4,span=3,continuation=5").unwrap();
    let mut player = Search::default();
    for hold in [0, 3, 7] {
        for unknown in [1, 3, 6, 68, 127u8] {
            a[41] = hold;
            a[55] = i32::from(unknown);
            let v = View::parse(&a).unwrap();
            let d = player.choose(&v, &opts).unwrap();
            assert_eq!(d.depth, 9 + u8::from(unknown.is_power_of_two()));
            let k = if d.swap {
                if hold == 7 {
                    v.queue[1]
                } else {
                    hold as u8
                }
            } else {
                v.queue[0]
            };
            assert_eq!(k, d.landing.piece);
            let mut valid = false;
            v.field.generate(k, v.field.spawn(k, false).unwrap(), |p| {
                valid |= p == d.landing
            });
            assert!(valid);
        }
    }
}
