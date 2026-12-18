"""Lab-only positive control for a missing served index page, no checkout edits."""

import http.client
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
from pathlib import Path
from urllib.parse import unquote

P = Path(os.environ.get("ZSPIN_ROOT", ".")).resolve() / "tetris"
browser = shutil.which("google-chrome-stable") or shutil.which("chromium")
assert browser
shell = """<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Z-Spin check</title>
<div id="game-container"></div>
<button id="wasmToggleBtn">Play WASM Engine</button>
<button id="wasmDebugBtn">Debug next move</button>
<button id="debugModeBtn">Debug mode</button>
<div id="debugPanelRoot"></div>
<script type="module" src="/bundle.js"></script>
</html>"""
probe = """<script>
const emit = console.log.bind(console);
const data = {
  winners: 0,
  commands: 0,
  hardDrops: 0,
  replans: 0,
  frames: 0,
  canvas: false,
  toggle: false,
  touched: false,
  errors: [],
  warnings: [],
  times: 0,
};

const capture = (field, ...args) => {
  if (data[field].length < 5) data[field].push(args.map(String).join(' ').slice(0, 300));
};
window.addEventListener('error', (e) => capture('errors', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', (e) => capture('errors', String(e.reason)));
console.error = (...a) => capture('errors', ...a);
console.warn = (...a) => capture('warnings', ...a);

const tick = () => {
  data.frames++;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
console.log = (msg) => {
  if (typeof msg !== 'string') return;
  if (msg.includes('WINNER:')) data.winners++;
  if (msg.includes('REPLAN:')) data.replans++;
  if (msg.includes('EXECUTING MOVE:')) data.commands++;
  if (msg.includes('AFTER MOVE: hard_drop')) data.hardDrops++;
};

const test = setInterval(() => {
  data.times++;
  const canvas = document.querySelector('#game-container canvas');
  data.canvas = canvas && [canvas.width, canvas.height];
  const button = document.getElementById('wasmToggleBtn');
  if (canvas && button && !data.toggle) {
    button.click();
    data.toggle = button.textContent.includes('JS Engine');
  }
  if (data.toggle && !data.touched) {
    const debug = document.getElementById('debugModeBtn');
    debug.click();
    window.ZSPIN_SET_LOG_LEVEL('info');
    data.debug = debug.textContent;
    data.touched = true;
    data.requests = performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name).pathname)
      .filter((s) => s.startsWith('/wasm/'));
  }

  if (data.hardDrops >= 40 || data.times >= 600) {
    clearInterval(test);
    if (data.toggle) {
      button.click();
      data.toggledOff = button.textContent.includes('WASM Engine');
    }
    emit('ZSPIN_RESULT=' + encodeURIComponent(JSON.stringify(data)) + '=DONE');
  }
}, 50);
</script>"""
with tempfile.TemporaryDirectory(prefix="zs-page-") as td:
    t = Path(td)
    shutil.copytree(P / "dist", t / "dist")
    for path in ["server.js", "package.json", "node_modules", "assets", "wasm", "public"]:
        if path == "server.js":
            shutil.copyfile(P / path, t / path)
        else:
            (t / path).symlink_to(P / path)
    (t / "loopback.cjs").write_text(
        "const net=require('node:net'), original=net.Server.prototype.listen;\nnet.Server.prototype.listen=function(port,...args){return original.call(this,port,'127.0.0.1',...args)};"
    )
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {**os.environ, "PORT": str(port), "NODE_OPTIONS": "--require=" + str(t / "loopback.cjs")}
    proc = subprocess.Popen(
        ["npm", "start"],
        cwd=t,
        env=env,
        start_new_session=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    try:
        for line in proc.stdout:
            if "Server is listening" in line:
                break
        for phase in ["before", "shell"]:
            if phase == "shell":
                (t / "dist/index.html").write_text(shell.replace("</html>", probe + "</html>"))
            for url in [
                "/",
                "/index.html",
                "/bundle.js",
                "/wasm/z_spin_engine.js",
                "/wasm/z_spin_engine_bg.wasm",
            ]:
                con = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
                con.request("GET", url)
                res = con.getresponse()
                res.read()
                con.close()
                print(phase, "GET", url, res.status)
                assert res.status == (404 if phase == "before" and url in ("/", "/index.html") else 200)
        c = subprocess.Popen(
            [
                browser,
                "--headless",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-gpu",
                "--disable-webgl",
                "--disable-sync",
                "--disable-background-networking",
                "--disable-extensions",
                "--disable-component-update",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
                "--user-data-dir=" + str(t / "profile"),
                "--enable-logging=stderr",
                "--log-level=0",
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
                "http://127.0.0.1:" + str(port) + "/",
            ],
            start_new_session=True,
            text=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

        # A real-time render loop is important. Virtual timers can run to completion
        # while the game has seen just a handful of animation frames.
        def stop():
            if c.poll() is None:
                os.killpg(c.pid, signal.SIGTERM)

        timer = threading.Timer(40, stop)
        timer.start()
        data = None
        try:
            for line in c.stderr:
                match = re.search(r"ZSPIN_RESULT=([^ ]+?)=DONE", line)
                if match:
                    data = json.loads(unquote(match[1]))
                    break
        finally:
            timer.cancel()
            stop()
            c.wait(timeout=5)
            c.stderr.close()
        print(json.dumps(data))
        assert data and data["toggle"] and data["toggledOff"]
        assert data["canvas"] == [720, 690] and data["debug"] == "Debug: On"
        assert not data["errors"] and data["hardDrops"] >= 40
        assert data["frames"] >= 40 and data["winners"] >= 40 and data["commands"] >= 40
        assert "/wasm/z_spin_engine_bg.wasm" in data["requests"]
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=5)
