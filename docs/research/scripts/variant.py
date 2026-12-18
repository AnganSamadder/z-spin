"""Prepare an isolated copy of Z-Spin's engine and build a named research variant.

The supplied destination root must be outside the game checkout. Its engine
sources are freshly copied into a new subdirectory. No production files change.
"""

import argparse
import os
import shutil
import subprocess
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument(
    "name",
    choices=[
        "stock",
        "cavity",
        "rows",
        "route",
        "rows-route",
        "guard",
        "rows-guard",
        "quiet",
        "beam",
        "rapid",
        "reserve",
        "hazard",
        "meter",
    ],
)
p.add_argument("dest", type=Path)
args = p.parse_args()
root = Path(os.environ.get("ZSPIN_ROOT", ".")).resolve()
src = root / "engine"
lab = args.dest.resolve()
if lab == root or root in lab.parents:
    raise SystemExit("Point the destination at a fresh research directory outside the project.")
target = lab / args.name
target.mkdir(parents=True, exist_ok=False)
for name in ["Cargo.toml", "Cargo.lock", "LICENSE"]:
    shutil.copy2(src / name, target / name)
shutil.copytree(src / "src", target / "src")


def change(name, before, after):
    f = target / "src" / name
    s = f.read_text()
    assert s.count(before) == 1, (name, before)
    f.write_text(s.replace(before, after))


if args.name in ("cavity", "rows", "rows-route", "rows-guard"):
    change(
        "evaluation.rs",
        "self.get_cell(x, y) || y >= heights[x]",
        "self.get_cell(x, BOARD_HEIGHT - 1 - y) || y >= heights[x]",
    )
if args.name in ("rows", "rows-route", "rows-guard"):
    change(
        "evaluation.rs",
        "if !self.get_cell(x, y) {\n                    let cells =",
        "if !self.get_cell(x, BOARD_HEIGHT - 1 - y) {\n                    let cells =",
    )
    change(
        "evaluation.rs",
        "let filled = self.get_cell(x, y);\n                    if filled !=",
        "let filled = self.get_cell(x, BOARD_HEIGHT - 1 - y);\n                    if filled !=",
    )
if args.name in ("route", "rows-route", "guard", "rows-guard"):
    # Keep the existing exact path finder and omit heuristic post-processing.
    f = target / "src" / "search.rs"
    s = f.read_text()
    a = s.index("        // 🎯 SMART DROPPING LOGIC")
    b = s.index("        // Always end with hard_drop", a)
    full = "false" if args.name.endswith("guard") else "true"
    f.write_text(
        s[:a]
        + f"""        let mut final_sequence = self.generate_move_sequence(
            board, current_piece, current_x, current_y, current_rotation,
            best_placement, arr, das, {full}, debug,
        );
"""
        + s[b:]
    )
if args.name.endswith("guard"):
    # A simple route is sufficient only when its straight drop hits the
    # selected row. Reuse the unmodified exact solver otherwise.
    change(
        "search.rs",
        "            if reached_target {",
        """            if reached_target {
                if !allow_soft_drops {
                    let mut projected = piece;
                    while board.can_place_piece(&projected.moved(0, 1)) {
                        projected.y += 1;
                    }
                    if projected.y != placement.y {
                        break;
                    }
                }""",
    )
    change(
        "search.rs",
        "        // Fallback - check if we can reach target by any path found",
        """
        if !allow_soft_drops {
            return self.generate_move_sequence(board, piece_type, current_x,
                current_y, current_rotation, placement, _arr, _das, true, debug);
        }""",
    )
if args.name == "quiet":
    change(
        "engine.rs",
        "held_piece_type, can_hold, effective_strategy, self.arr, self.das, true);",
        "held_piece_type, can_hold, effective_strategy, self.arr, self.das, self.debug);",
    )
if args.name in ("beam", "rapid", "reserve", "hazard", "meter"):
    change("search.rs", "    fn generate_all_placements(", "    pub(crate) fn generate_all_placements(")
    change("lib.rs", "mod engine;", "mod engine;\nmod beam;")
    shutil.copyfile(Path(__file__).with_name("beam.rs"), target / "src" / "beam.rs")
if args.name in ("rapid", "reserve", "hazard", "meter"):
    shutil.copyfile(Path(__file__).with_name("compact.rs"), target / "src" / "compact.rs")
    change(
        "pieces.rs",
        "PIECE_MASKS.get(&(self.piece_type, self.rotation, self.x)).copied()",
        "lookup(self)",
    )
    with (target / "src" / "pieces.rs").open("a") as f:
        f.write('\ninclude!("compact.rs");\n')
    start = "pub(crate) fn generate_all_placements("
    search = (target / "src" / "search.rs").read_text()
    a = search.index(start)
    b = search.index("{", a) + 1
    change(
        "search.rs",
        search[a:b],
        search[a:b]
        + """
        if !debug {
            return crate::pieces::compact(board,Piece::new(piece_type,current_x,current_y).with_rotation(current_rotation));
        }
""",
    )
if args.name == "reserve":
    # A supplementary experiment. At the root alone, require that a
    # hypothetical lift leaves a legal next spawn and no hidden blocks.
    change(
        "beam.rs",
        "    // A small frontier-independent penalty",
        """    let (params, reserve) = if bag != 0 && params.len() == 12 {
        assert_eq!(params[10], 0);
        assert!(matches!(params[11], 5 | 7));
        (&params[..10], params[11])
    } else {
        (params, 0)
    };
    // A small frontier-independent penalty""",
    )
    change(
        "beam.rs",
        "                    let delay = if urgency > 0 {",
        """                    if step == 0 && reserve > 0 && !space_for_rise(&b, upcoming.unwrap(), reserve) {
                        rejected += 1;
                        return;
                    }
                    let delay = if urgency > 0 {""",
    )
if args.name == "meter":
    change(
        "beam.rs",
        "    // A small frontier-independent penalty",
        """    let (params, when, amount) = if bag != 0 && params.len() == 12 {
        assert!((0..=1).contains(&params[10]) && (1..=7).contains(&params[11]));
        (&params[..10], params[10] as usize, params[11])
    } else {
        (params, 0, 0)
    };
    // A small frontier-independent penalty""",
    )
    change(
        "beam.rs",
        "                    let delay = if urgency > 0 {",
        """                    if step == when && amount > 0 && !space_for_rise(&b, upcoming.unwrap(), amount) {
                        rejected += 1;
                        return;
                    }
                    let delay = if urgency > 0 {""",
    )
if args.name == "hazard":
    shutil.copyfile(Path(__file__).with_name("hazard.rs"), target / "src" / "hazard.rs")
    with (target / "src" / "beam.rs").open("a") as f:
        f.write('\ninclude!("hazard.rs");\n')
    change(
        "beam.rs",
        "    // A small frontier-independent penalty",
        """    let (params, age, price) = if bag != 0 && params.len() == 12 {
        assert!((1..=15).contains(&params[10]));
        assert!(matches!(params[11], 0 | 2176 | 8704 | 34816));
        (&params[..10], params[10], params[11])
    } else {
        (params, 1, 0)
    };
    // A small frontier-independent penalty""",
    )
    change(
        "beam.rs",
        "                    let reward = n.reward - delay",
        """                    let risk = risk_cost(&b, upcoming, bag, age, step as i32, price);
                    let reward = n.reward - delay - risk""",
    )
    # average_next compares sums over the same bag. Apply the accumulated
    # risk once to each draw so it remains in field-cost units.
    change(
        "beam.rs",
        "let best = guaranteed.min(extra_cost(n, draw, w, counters));",
        "let best = guaranteed.min(extra_cost(n, draw, w, counters)) - n.reward;",
    )
env = {**os.environ, "CARGO_TARGET_DIR": str(lab / "target")}
subprocess.run(
    ["wasm-pack", "build", "--target", "web", "--out-dir", "wasm", "--release", "--", "--locked"],
    cwd=target,
    env=env,
    check=True,
)
print(target / "wasm")
