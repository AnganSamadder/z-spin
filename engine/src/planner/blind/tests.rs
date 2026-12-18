use super::*;
use crate::pieces::{Piece, PieceType as Kind};
fn request() -> (Position, Options) {
    let mut field = super::super::Board::new();
    field.rows[36..].copy_from_slice(&[1022, 1021, 1019, 1015]);
    let mut p = Position::new(field, Piece::spawn(Kind::I), &[3, 5, 2, 4, 6]).unwrap();
    p.hold = Some(Kind::J);
    p.gray = 4;
    let o = Options {
        adaptive: true,
        continue_play: true,
        carry_costs: true,
        price_tucks: true,
        quiet_locks: Some(0),
        survival: super::super::scoring::FITTED,
        ..Options::default()
    };
    (p, o)
}
#[test]
fn full_strength_only() {
    let (p, mut o) = request();
    assert!(eligible(&p, &o));
    for (&w, &v) in [1, 18, 23, 24, 25, 96, 112]
        .iter()
        .zip(&[false, false, false, true, false, false, false])
    {
        o.width = w;
        assert_eq!(eligible(&p, &o), v);
    }
    o.width = 24;
    o.depth = 5;
    assert!(!eligible(&p, &o));
    o.depth = 6;
    o.quiet_locks = Some(14);
    assert!(eligible(&p, &o));
    o.quiet_locks = None;
    assert!(!eligible(&p, &o));
}
#[test]
fn preserve_short_queue_and_provisional_coverage() {
    let (p, o) = request();
    assert!(eligible(&p, &o));
    let mut no_hold = p.clone();
    no_hold.hold = None;
    assert!(!eligible(&no_hold, &o));
    let mut few = p.clone();
    few.queue.pop();
    assert!(!eligible(&few, &o));
    for alternate in [
        Options {
            forecast: false,
            ..o.clone()
        },
        Options {
            adaptive: false,
            ..o.clone()
        },
        Options {
            style: Style::Spin,
            ..o.clone()
        },
        Options {
            carry_costs: false,
            ..o.clone()
        },
        Options {
            continue_play: false,
            ..o.clone()
        },
        Options {
            price_tucks: false,
            ..o.clone()
        },
        Options {
            exact_root: false,
            ..o.clone()
        },
        Options {
            finish_dig: true,
            ..o.clone()
        },
    ] {
        assert!(!eligible(&p, &alternate));
    }
    let mut calm = p;
    calm.gray = 3;
    assert!(!eligible(&calm, &o));
}
#[test]
fn compare_after_first_root_only() {
    for n in [24, 64] {
        assert_eq!(shortlist(n, 0, true), n);
        assert_eq!(shortlist(n, 1, true), n + n / 2);
        assert_eq!(shortlist(n, 5, true), n + n / 2);
        for step in 0..6 {
            assert_eq!(shortlist(n, step, false), n);
        }
    }
}

fn climb_request() -> (Position, Options) {
    let (mut p, mut o) = request();
    p.wave = Some((8, 4));
    o.quiet_locks = None;
    o.carry_costs = false;
    o.climb = true;
    o.survival = super::super::scoring::SURVIVAL;
    (p, o)
}
#[test]
fn four_through_seven_announced_rows_in_climb() {
    let (mut p, o) = climb_request();
    for clock in 0..=9 {
        for n in 1..=8 {
            p.wave = Some((clock, n));
            assert_eq!(
                eligible(&p, &o),
                (1..=8).contains(&clock) && (4..=7).contains(&n)
            );
        }
    }
    p.wave = None;
    assert!(!eligible(&p, &o));
}
#[test]
fn climb_does_not_change_another_style_or_the_fast_reply() {
    let (p, o) = climb_request();
    assert!(eligible(&p, &o));
    for changed in [
        Options {
            climb: false,
            ..o.clone()
        },
        Options {
            quiet_locks: Some(0),
            ..o.clone()
        },
        Options {
            carry_costs: true,
            ..o.clone()
        },
        Options {
            price_tucks: false,
            ..o.clone()
        },
        Options {
            exact_root: false,
            ..o.clone()
        },
        Options {
            forecast: false,
            ..o.clone()
        },
        Options {
            continue_play: false,
            ..o.clone()
        },
        Options {
            adaptive: false,
            ..o.clone()
        },
        Options {
            finish_dig: true,
            ..o.clone()
        },
        Options {
            width: 6,
            ..o.clone()
        },
        Options {
            width: 96,
            ..o.clone()
        },
        Options {
            depth: 5,
            ..o.clone()
        },
        Options {
            style: Style::Finesse,
            ..o.clone()
        },
        Options {
            survival: super::super::scoring::FITTED,
            ..o.clone()
        },
    ] {
        assert!(!eligible(&p, &changed));
    }
    let mut off = p.clone();
    off.queue.pop();
    assert!(!eligible(&off, &o));
    let mut off = p.clone();
    off.hold = None;
    assert!(!eligible(&off, &o));
    let mut off = p.clone();
    off.gray = 3;
    assert!(!eligible(&off, &o));
    let mut off = p.clone();
    off.chain.waiting = 4;
    assert!(!eligible(&off, &o));
    let mut off = p;
    off.deliveries = Some([0, 0, 0, 0, 4]);
    assert!(!eligible(&off, &o));
}
#[test]
fn leave_the_known_height_charge_out_of_the_prediction() {
    use super::super::scoring::{stack, survival, Repair, SURVIVAL};
    let mut rows = [0u16; 20];
    for height in 0..=20 {
        if height > 0 {
            rows[20 - height] = 1023 ^ (1 << (height % 10));
        }
        let grid = rows.map(u32::from);
        let value = |rise| survival(stack(&grid), height, rise, &SURVIVAL, Repair::Standard);
        for risen in 0..=7 {
            assert_eq!(
                rise_charge(&rows, risen),
                value(risen) - value(0),
                "height {height}, rise {risen}"
            );
        }
    }
}

#[test]
fn blind_wide_keeps_public_estimate_at_full_hold() {
    let (mut p, mut o) = request();
    o.width = 64;
    for n in [0, 4, 10, 14] {
        o.quiet_locks = Some(n);
        assert!(eligible(&p, &o));
    }
    for w in [6, 12, 23, 25, 63, 65, 80, 112] {
        o.width = w;
        assert!(!eligible(&p, &o));
    }
    o.width = 64;
    o.quiet_locks = None;
    assert!(!eligible(&p, &o));
    o.quiet_locks = Some(5);
    o.exact_root = false;
    assert!(!eligible(&p, &o));
    o.exact_root = true;
    p.hold = None;
    assert!(!eligible(&p, &o));
    p.hold = Some(Kind::J);
    p.gray = 3;
    assert!(!eligible(&p, &o));
    p.gray = 4;
    p.queue.pop();
    assert!(!eligible(&p, &o));
}

#[test]
fn climb_does_not_share_the_wide_blind_setting() {
    let (p, mut o) = climb_request();
    assert!(eligible(&p, &o));
    o.width = 64;
    assert!(!eligible(&p, &o));
}
