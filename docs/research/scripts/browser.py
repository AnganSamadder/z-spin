"""Local Chrome CPU microbenchmark. Put variants in a scratch directory first.
Run with ZSPIN_ROOT pointing to a built game copy. No browser profile is reused.
"""

import argparse
import base64
import html
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
p = argparse.ArgumentParser()
p.add_argument("variants", type=Path)
p.add_argument("--chrome", default=shutil.which("google-chrome-stable") or shutil.which("chromium"))
p.add_argument("--runs", type=int, default=3)
p.add_argument("--cycles", type=int, default=2)
p.add_argument("--corpus", choices=["mixed", "danger"], default="mixed")
p.add_argument("--model", type=Path, default=here.parent / "evidence/ranker.json")
p.add_argument("--weights", type=Path, default=here.parent / "evidence/chosen.json")
args = p.parse_args()
assert args.runs > 0 and args.cycles > 0
root = Path(os.environ.get("ZSPIN_ROOT", ".")).resolve()
variants = args.variants.resolve()
assert args.chrome
env = {**os.environ, "ZSPIN_WASM": str(variants / "beam" / "wasm"), "ZSPIN_ROOT": str(root)}
doc = json.loads(
    subprocess.check_output(["node", str(here / "corpus.cjs"), args.corpus], env=env, text=True)
)
rows = doc["samples"]
assert len(rows) == (64 if args.corpus == "danger" else 512)
for sample in rows:
    assert all(sample["state"]["currentTetromino"][k] == sample[k] for k in ("x", "y", "rotation"))
    assert sample["state"]["currentTetromino"]["typeKey"] == "IOTSZJL"[sample["queue"][0]]
    assert sample["rows"] == [
        sum((v is not None) << i for i, v in enumerate(row)) for row in sample["state"]["board"][20:]
    ]
    assert (
        list(map(lambda t: "IOTSZJL".index(t["typeKey"]), sample["state"]["nextTetrominoQueue"]))
        == sample["queue"][1:]
    )
    assert (sample["held"] < 0) == (sample["state"]["heldTetromino"] is None)


def module(name, path):
    source = (path / "z_spin_engine.js").read_text()
    raw = base64.b64encode((path / "z_spin_engine_bg.wasm").read_bytes()).decode()
    extra = "experiment,finalists,forecast" if name in ("beam", "rapid") else ""
    return f'''<script type="module">
{source}
initSync({{module:Uint8Array.from(atob("{raw}"), c=>c.charCodeAt(0))}});
const instance = new WasmTetrisEngine();
instance.configureLogging(false);
window.modules["{name}"] = {{instance, {extra}}};
</script>'''


page = """<!doctype html><meta charset="utf-8"><pre id="result"></pre>
<script>
window.modules={}; window.messages=0; console.log=()=>{window.messages++};
window.onerror=(m)=>{document.getElementById('result').textContent='Error '+m};
</script>"""
page += module("stock", root / "tetris" / "wasm")
for name in ["quiet", "guard", "rows-guard", "beam", "rapid"]:
    page += module(name, variants / name / "wasm")
names = ["../../constants", "../state/GameState", "physics"]
loads = [
    "load(" + json.dumps(name) + ",(exports,require)=>{\n" + code + "\n});"
    for name, code in zip(names, doc["sources"], strict=True)
]
body = (
    (here / "timing.js")
    .read_text()
    .replace("INSERT_MODULES", "\n".join(loads))
    .replace("INSERT_FUNCTIONS", "\n".join(doc["functions"]))
)
body = (
    body.replace("INSERT_WEIGHTS", args.model.read_text())
    .replace("INSERT_STATES", json.dumps(rows, separators=(",", ":")))
    .replace("INSERT_CYCLES", str(args.cycles))
)
body = body.replace("INSERT_FITTED", args.weights.read_text())
runner = '<script type="module">' + body + "</script>"
version = subprocess.check_output([args.chrome, "--version"], text=True).strip()
for run in range(args.runs):
    with tempfile.TemporaryDirectory(prefix="zs-bench-") as td:
        t = Path(td)
        f = t / "benchmark.html"
        f.write_text(page + runner.replace("INSERT_TURN", str(3 * run)))
        proc = subprocess.run(
            [
                args.chrome,
                "--headless",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-gpu",
                "--disable-background-networking",
                "--disable-sync",
                "--disable-extensions",
                "--disable-component-update",
                "--host-resolver-rules=MAP * ~NOTFOUND",
                "--user-data-dir=" + str(t / "user"),
                "--dump-dom",
                f.as_uri(),
            ],
            text=True,
            capture_output=True,
            timeout=360,
        )
        m = re.search(r'<pre id="result">(.*?)</pre>', proc.stdout, re.S)
        if not m or not m[1].startswith("{"):
            raise RuntimeError(m[1][:300] if m else proc.stderr[-600:])
        result = json.loads(html.unescape(m[1]))
        assert all(r["n"] == len(rows) * args.cycles and r["disagree"] == 0 for r in result.values())
        print(json.dumps(dict(run=run, version=version, corpus=args.corpus, groups=result)), flush=True)
