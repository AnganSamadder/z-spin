use z_spin_visitor::{Options, Search, View};
fn position(held: i32, bag: i32) -> View {
    let mut w = [0; 57];
    w[0..6].copy_from_slice(&[511, 1022, 959, 831, 32, 64]);
    w[40..49].copy_from_slice(&[2, held, 1, 7, 2, 2, 1, 2, 0]);
    w[49..57].copy_from_slice(&[2, 5, 3, 0, 1, 4, bag, 17]);
    View::parse(&w).unwrap()
}

#[test]
fn only_finished_layers_or_all_votes_may_decide() {
    let o = Options::parse("width=11,branches=5,span=3,continuation=9,prior=20").unwrap();
    for v in [position(1, 1), position(4, 87), position(7, 65)] {
        let mut polls = 0;
        let mut engine = Search::default();
        let target = engine
            .choose_until(&v, &o, || {
                polls += 1;
                false
            })
            .unwrap()
            .pack();
        assert_eq!(target, Search::default().choose(&v, &o).unwrap().pack());
        let nominal = 6 + u8::from(v.unseen.is_power_of_two());
        let split = nominal - u8::from(v.hold == 7);
        let mut seen = [None; 8];
        for cut in 0..polls {
            let mut steps = 0;
            let d = engine
                .choose_until(&v, &o, || {
                    steps += 1;
                    steps > cut
                })
                .unwrap();
            assert_eq!(steps, cut + 1);
            assert!((1..=split).contains(&d.depth));
            let keys = v.prove(&d).unwrap();
            assert!(!keys.is_empty());
            let mut record = d.pack();
            record[14] = 0;
            let prior = &mut seen[d.depth as usize];
            let sig: [i32; 23] = record.try_into().unwrap();
            if let Some(p) = prior {
                assert_eq!(sig, *p);
            } else {
                *prior = Some(sig);
            }
        }
        assert!(seen[1..=split as usize].iter().all(Option::is_some));
        assert_eq!(target[12], i32::from(nominal + 3));
        assert_eq!(engine.choose(&v, &o).unwrap().pack(), target);
    }
}

#[test]
fn move_proof_when_the_budget_is_already_spent() {
    let mut engine = Search::default();
    let opts = Options::parse("width=13,carry=55,branches=3").unwrap();
    let v = position(2, 24);
    let d = engine.choose_until(&v, &opts, || true).unwrap();
    assert_eq!(d.depth, 1);
    assert!(v.prove(&d).is_some());
    let full = engine.choose_until(&v, &opts, || false).unwrap();
    assert_eq!(
        full.pack(),
        Search::default().choose(&v, &opts).unwrap().pack()
    );
}
