//! Inspect each line independently. Output is the same as the WASM report.
use std::io::{self, BufRead, Write};
use z_spin_visitor::{review, Options, View};
fn main() -> io::Result<()> {
    let opts = Options::parse(&std::env::args().nth(1).unwrap_or_else(|| "@strong".into()))
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "unknown or invalid visitor option",
            )
        })?;
    let mut out = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let words = line?
            .split_whitespace()
            .map(str::parse::<i32>)
            .collect::<Result<Vec<_>, _>>();
        let result = words
            .ok()
            .and_then(|v| View::parse(&v))
            .and_then(|v| review(&v, &opts))
            .unwrap_or_default();
        writeln!(out, "{result:?}")?;
        out.flush()?;
    }
    Ok(())
}
