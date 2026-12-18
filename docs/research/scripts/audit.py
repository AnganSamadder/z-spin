"""Extract active weights and isolate feature reads in temporary Rust copies."""

import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("output", type=Path)
d = p.parse_args().output
d.mkdir(parents=True, exist_ok=False)
root = Path(os.environ.get("ZSPIN_ROOT", ".")).resolve()
src = root / "engine"
source = (src / "src/evaluation.rs").read_text()
data = {
    k: dict(re.findall(r"^\s+([a-z0-9_]+): (-?[\d.]+|true|false),", block, re.M))
    for k, block in re.findall(r"Strategy::(\w+) => Self \{(.*?)\n +\}", source, re.S)
}
assert len(data) == 6 and data["Cheese"] == data["NineZeroRecovery"]
names = list(data["Balanced"])
assert all(set(m) == set(names) for m in data.values())
with (d / "weights.csv").open("w", newline="") as out:
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["term", *data])
    for name in names:
        w.writerow([name, *[m[name] for m in data.values()]])
probe = r"""
#[test]
fn regression_feature_check() {
    for rows in [
        vec![511;4],vec![511,511,509,511],vec![511;8],
        vec![7,5],vec![341],vec![31],vec![1],vec![7,7],
    ] {
        let mut b=Board::new();
        b.rows[40-rows.len()..].copy_from_slice(&rows);
        let m=b.get_evaluation_metrics();
        let c=b.get_cavities_and_overhangs();
        let v=b.get_covered_cells();
        let mut w=EvaluationWeights::default();
        let base=b.evaluate(&w).score;
        w.row_transitions=1.0;
        let transitions=b.evaluate(&w).score-base;
        w.row_transitions=0.0;
        w.well_depth_without_i_penalty=1.0;
        let no_i=b.evaluate(&w).score-base;
        println!("PROBE {}",serde_json::json!({
            "rows":rows,"maxHeight":m.1,"holes":m.2,"cavities":c.0,"overhangs":c.1,
            "cover":v.0,"coverSquared":v.1,"transitions":transitions.round(),
            "noI":no_i,"enclosedAtFloor":b.is_fully_covered(1,39)
        }));
    }
}
"""
results = []
with tempfile.TemporaryDirectory(prefix="z-spin-features-") as tmp:
    lab = Path(tmp)
    for name in ["Cargo.lock", "Cargo.toml"]:
        shutil.copyfile(src / name, lab / name)
    shutil.copytree(src / "src", lab / "src")
    for variant, indices in [("stock", []), ("cavity", [438]), ("rows", [438, 480, 701])]:
        lines = source.splitlines(keepends=True)
        for i in indices:
            line = lines[i - 1]
            assert "self.get_cell(x, y)" in line
            lines[i - 1] = line.replace("self.get_cell(x, y)", "self.get_cell(x, BOARD_HEIGHT - 1 - y)")
        (lab / "src/evaluation.rs").write_text("".join(lines) + probe)
        result = subprocess.check_output(
            [
                "cargo",
                "test",
                "--locked",
                "--lib",
                "--release",
                "regression_feature_check",
                "--",
                "--nocapture",
            ],
            cwd=lab,
            text=True,
            env={**os.environ, "CARGO_TARGET_DIR": str(lab / "target"), "CARGO_BUILD_JOBS": "2"},
        )
        for line in result.splitlines():
            if "PROBE " in line:
                results.append({"variant": variant, **json.loads(line.split("PROBE ", 1)[1])})
assert len(results) == 24
assert [r["cavities"] for r in results[::8]] == [36, 0, 0]
assert [r["cover"] for r in results[::8]] == [45, 45, 0]
with (d / "features.csv").open("w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(results[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(results)
