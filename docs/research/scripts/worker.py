"""Run the optional local worker benchmark, writing JSON Lines to stdout."""

import argparse
import base64
import json
import os
import re
import shutil
import signal
import subprocess
import tempfile
import threading
from collections import deque
from pathlib import Path
from urllib.parse import unquote

HERE = Path(__file__).resolve().parent


def prepare(variants, mode, evidence):
    env = {**os.environ, "ZSPIN_WASM": str(variants / "beam" / "wasm")}
    env.pop("ZSPIN_SPIN", None)
    doc = json.loads(subprocess.check_output(["node", str(HERE / "corpus.cjs"), mode], env=env))
    assert len(doc["samples"]) == (64 if mode == "danger" else 512)
    names = ["../../constants", "../state/GameState", "physics"]
    modules = [
        "load(" + json.dumps(name) + ",(exports,require)=>{\n" + code + "\n});"
        for name, code in zip(names, doc["sources"], strict=True)
    ]
    path = variants / "rapid" / "wasm"
    source = (path / "z_spin_engine.js").read_text()
    raw = base64.b64encode((path / "z_spin_engine_bg.wasm").read_bytes()).decode()
    source += f'\ninitSync({{module:Uint8Array.from(atob("{raw}"), c=>c.charCodeAt(0))}});\n'
    page = (HERE / "worker.js").read_text()
    for token, value in {
        "INSERT_STATES": json.dumps(doc["samples"], separators=(",", ":")),
        "INSERT_FUNCTIONS;": "\n".join(doc["functions"][:4]),
        "INSERT_MODULES;": "\n".join(modules),
        "INSERT_SOURCE": json.dumps(source),
        "INSERT_FITTED": (evidence / "chosen.json").read_text(),
        "INSERT_TACTICS": (evidence / "tactics.json").read_text(),
    }.items():
        assert page.count(token) == 1
        page = page.replace(token, value)
    assert "</script" not in page.lower()
    return '<!doctype html><meta charset="utf-8"><script type="module">' + page + "</script>"


def run(chrome, html, attempt):
    with tempfile.TemporaryDirectory(prefix="zs-worker-") as td:
        page = Path(td) / "worker.html"
        page.write_text(html.replace("INSERT_PASS", str(attempt)))
        proc = subprocess.Popen(
            [
                chrome,
                "--headless",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-gpu",
                "--disable-sync",
                "--disable-background-networking",
                "--disable-extensions",
                "--disable-component-update",
                "--host-resolver-rules=MAP * ~NOTFOUND",
                "--user-data-dir=" + str(Path(td) / "profile"),
                "--enable-logging=stderr",
                "--log-level=0",
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
                page.as_uri(),
            ],
            start_new_session=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
        )

        def stop():
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGTERM)

        timer = threading.Timer(180, stop)
        timer.start()
        sets = {}
        tail = deque(maxlen=8)
        try:
            for line in proc.stderr:
                tail.append(line[:350])
                hit = re.search(r"WORKER_RESULT=([^ ]+?)=END", line)
                if hit:
                    val = json.loads(unquote(hit[1]))
                    if "failure" in val:
                        raise RuntimeError(val["failure"][:1000])
                    if val.get("done"):
                        assert len(sets) == 6
                        return dict(**val, records=sets)
                    assert val["key"] not in sets
                    sets[val["key"]] = val["values"]
                elif "Uncaught " in line and "CONSOLE" in line:
                    raise RuntimeError(line[:500])
        finally:
            timer.cancel()
            stop()
            proc.wait(timeout=5)
            proc.stderr.close()
        raise RuntimeError("No worker result. Last messages " + "".join(tail))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("variants", type=Path)
    p.add_argument("--evidence", type=Path, default=HERE.parent / "evidence")
    p.add_argument("--chrome", default=shutil.which("google-chrome-stable") or shutil.which("chromium"))
    p.add_argument("--runs", type=int, default=3)
    p.add_argument("--corpus", choices=["danger", "mixed"])
    args = p.parse_args()
    assert args.chrome and args.runs > 0
    version = subprocess.check_output([args.chrome, "--version"], text=True).strip()
    for mode in [args.corpus] if args.corpus else ["danger", "mixed"]:
        page = prepare(args.variants.resolve(), mode, args.evidence)
        for attempt in range(args.runs):
            result = run(args.chrome, page, attempt)
            assert all(len(v) == 2 * result["states"] for v in result["records"].values())
            print(
                json.dumps(
                    dict(version=version, corpus=mode, run=attempt, **result), separators=(",", ":")
                ),
                flush=True,
            )


if __name__ == "__main__":
    main()
