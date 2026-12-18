use std::io::{self, BufRead, Write};
use std::time::Instant;
use z_spin_visitor::{Options, Search, View};

fn cpu_ns() -> u64 {
    std::fs::read_to_string("/proc/thread-self/schedstat")
        .ok()
        .and_then(|v| v.split_whitespace().next()?.parse().ok())
        .unwrap_or(0)
}
mod sizer;
fn main() -> io::Result<()> {
    let mut args = std::env::args().skip(1).peekable();
    if args.peek().is_some_and(|v| v == "--help" || v == "-h") {
        println!(
            "Z-Spin visitor · independent rules · five previews
Usage: visitor [@quick|@lean|@strong|@max|key=value,...] [--keys] [--budget-us=N] [--adaptive]
The default is @strong. Input is one line of 57 public integers per decision.
Send reset between games. --keys includes a replayable proof after the timers.
--budget-us sets a cooperative deadline in microseconds (0 to 60000000).
--adaptive also sizes the search for short deadlines on the four presets."
        );
        return Ok(());
    }
    let settings = args
        .next_if(|v| !v.starts_with("--"))
        .unwrap_or_else(|| "@strong".into());
    let opts = Options::parse(&settings).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            "Unknown visitor settings. Use visitor --help.",
        )
    })?;
    let mut include_keys = false;
    let mut adaptive = false;
    let mut budget = None;
    for arg in args {
        if arg == "--keys" && !include_keys {
            include_keys = true;
        } else if arg == "--adaptive" && !adaptive {
            adaptive = true;
        } else if let Some(us) = arg
            .strip_prefix("--budget-us=")
            .and_then(|v| v.parse::<u32>().ok())
            .filter(|v| *v <= 60_000_000 && budget.is_none())
        {
            budget = Some(std::time::Duration::from_micros(us.into()));
        } else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Invalid or repeated flag. Use visitor --help.",
            ));
        }
    }
    if adaptive && budget.is_none() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "--adaptive requires --budget-us=N",
        ));
    }
    let mut pacing = sizer::Budget::default();
    let mut player = Search::default();
    let mut out = io::stdout().lock();
    for row in io::stdin().lock().lines() {
        let row = row?;
        if row == "reset" {
            pacing = sizer::Budget::default();
            player = Search::default();
            writeln!(out, "[]")?;
        } else {
            let words = row
                .split_whitespace()
                .map(str::parse::<i32>)
                .collect::<Result<Vec<_>, _>>();
            let view = words.ok().and_then(|v| View::parse(&v));
            let cpu = cpu_ns();
            let start = Instant::now();
            let (opts, nominal) = view.as_ref().map_or((opts, 0), |v| {
                pacing.aim(&opts, v, budget.filter(|_| adaptive))
            });
            let d = view.as_ref().and_then(|v| match budget {
                Some(limit) => player.choose_until(v, &opts, || start.elapsed() >= limit),
                None => player.choose(v, &opts),
            });
            let proof = if include_keys {
                d.map(|decision| {
                    view.as_ref()
                        .unwrap()
                        .prove(&decision)
                        .expect("unproven visitor move")
                })
                .unwrap_or_default()
            } else {
                Vec::new()
            };
            if let (Some(v), Some(decision)) = (view.as_ref(), d) {
                let expected = 6 + usize::from(v.unseen.count_ones() == 1) + opts.span;
                pacing.record(
                    nominal,
                    start.elapsed().as_micros() as u64,
                    decision.depth as usize >= expected,
                );
            }
            let wall = start.elapsed().as_micros() as i32;
            let used = cpu_ns().saturating_sub(cpu) / 1000;
            let mut result = d.map(|x| x.pack()).unwrap_or_default();
            result.push(used as i32);
            result.push(wall);
            result.extend(proof.into_iter().map(|k| k as i32));
            writeln!(out, "{result:?}")?;
        }
        out.flush()?;
    }
    Ok(())
}
