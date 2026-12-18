use std::{
    io::Write,
    process::{Command, Output, Stdio},
};
use z_spin_visitor::{Options, Search, View};
fn opening() -> [i32; 57] {
    let mut a = [0; 57];
    a[41] = 7;
    a[42] = 1;
    a[49..55].copy_from_slice(&[6, 5, 2, 3, 4, 1]);
    a[55] = 1;
    a
}
fn invoke(args: &[&str], rows: &str) -> Output {
    let mut process = Command::new(env!("CARGO_BIN_EXE_visitor"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    if !rows.is_empty() {
        process
            .stdin
            .take()
            .unwrap()
            .write_all(rows.as_bytes())
            .unwrap();
    }
    process.wait_with_output().unwrap()
}
#[test]
fn four_offline_levels_share_only_the_prices() {
    let view = View::parse(&opening()).unwrap();
    let mut stock = Options::parse("@strong").unwrap();
    stock.width = 1;
    stock.continuation = 1;
    for (key, width, tail) in [
        ("@quick", 96, 21),
        ("@lean", 352, 76),
        ("@strong", 384, 83),
        ("@max", 512, 111),
    ] {
        let mut o = Options::parse(key).unwrap();
        assert_eq!(
            (o.width, o.continuation, o.model, o.branches, o.span),
            (width, tail, 3, 3, 2)
        );
        let answer = Search::default().choose(&view, &o).expect("must decide");
        assert!(view.prove(&answer).is_some());
        o.width = 1;
        o.continuation = 1;
        assert_eq!(format!("{o:?}"), format!("{stock:?}"));
    }
    assert!(Options::parse("@slow").is_none());
    assert!(Options::parse("@quick,width=2048").is_none());
    assert!(Options::parse("width=300,@quick").is_none());
}
#[test]
fn help_matches_entry_point() {
    let h = invoke(&["--help"], "");
    assert!(h.status.success());
    let text = std::str::from_utf8(&h.stdout).unwrap();
    for name in [
        "@strong",
        "--keys",
        "--adaptive",
        "--budget-us",
        "reset",
        "57",
    ] {
        assert!(text.contains(name), "{name}");
    }
}
#[test]
fn bad_syntax_is_an_io_error() {
    for args in [
        &["@quick", "--adaptive"][..],
        &["--budget-us=0", "--adaptive", "--adaptive"],
        &["@quick", "--keys", "--keys"],
        &["@bad"],
        &["--bad"],
        &["--budget-us=60000001"],
    ] {
        let o = invoke(args, "");
        assert!(!o.status.success());
        assert!(
            !std::str::from_utf8(&o.stderr).unwrap().contains("panicked"),
            "{args:?}"
        );
    }
}
fn rounds(raw: &Output) -> Vec<Vec<i32>> {
    assert!(
        raw.status.success(),
        "{}",
        String::from_utf8_lossy(&raw.stderr)
    );
    std::str::from_utf8(&raw.stdout)
        .unwrap()
        .lines()
        .map(|line| {
            line.trim_start_matches('[')
                .trim_end_matches(']')
                .split(',')
                .filter(|x| !x.is_empty())
                .map(|x| x.trim().parse().unwrap())
                .collect()
        })
        .collect()
}
#[test]
fn explicit_and_implicit_strong_include_same_proof() {
    let s = opening().map(|n| n.to_string()).join(" ");
    let content = format!("{s}\nreset\n{s}\n");
    let a = rounds(&invoke(&["--keys"], &content));
    let b = rounds(&invoke(&["@strong", "--keys"], &content));
    let c = rounds(&invoke(
        &["@strong", "--adaptive", "--keys", "--budget-us=60000000"],
        &content,
    ));
    for sequence in [&a, &b, &c] {
        assert_eq!(sequence.len(), 3);
        assert!(sequence[1].is_empty());
        for fields in [&sequence[0], &sequence[2]] {
            assert!(fields.len() > 25);
            assert_eq!(&fields[..23], &a[0][..23]);
            assert_eq!(&fields[25..], &a[0][25..]);
        }
    }
}
