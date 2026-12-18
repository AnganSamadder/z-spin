#!/usr/bin/env python3
"""Snapshot TBP clock for CC1, CC2, Lemon and the Sold adapter on Linux."""
import json
import os
from pathlib import Path
import tempfile
import subprocess
import sys
import time

clock = time.perf_counter_ns
delay = int(os.environ["GATE_US"]) * 1000
if not 0 <= delay <= 500_000_000 or len(os.sched_getaffinity(0)) != 1:
    raise ValueError("Use a single CPU and a 0..500000 us delay")
log = open(os.environ["GATE_LOG"], "a", encoding="utf-8", buffering=1)


def record(**event):
    print(json.dumps(event, separators=(",", ":")), file=log)


def send(line):
    bot.stdin.write(line)
    bot.stdin.flush()


def read():
    line = bot.stdout.readline()
    if not line:
        raise RuntimeError("Closed native output")
    return line


def forward(line):
    sys.stdout.buffer.write(line)
    sys.stdout.buffer.flush()


def main():
    forward(read())
    pending = rules = None
    turn = 0
    stopped = False
    for line in sys.stdin.buffer:
        kind = json.loads(line)["type"]
        if kind == "rules" and rules is None:
            rules = line
            send(line)
            forward(read())
            record(event="ready", startupMs=(clock()-started)/1e6)
        elif kind == "start" and pending is None and not stopped:
            # Do not publish the position until the arena actually requests it.
            pending = line
        elif kind == "suggest" and pending is not None and rules:
            turn += 1
            before = clock()
            send(pending)
            left = before + delay - clock()
            if left > 0:
                time.sleep(left/1e9)
            request = clock()
            send(line)
            reply = read()
            answered = clock()
            # No play or reveals. The Sold adapter can keep its WASM session.
            send(b'{"type":"stop"}\n' + rules)
            ready = read()
            done = clock()
            if json.loads(ready)["type"] != "ready":
                raise RuntimeError("No ready after stop")
            record(event="turn", turn=turn, start=json.loads(pending),
                   delayMs=(request-before)/1e6, replyMs=(answered-request)/1e6,
                   stopMs=(done-answered)/1e6)
            pending = None
            stopped = True
            forward(reply)
        elif kind == "stop" and stopped:
            stopped = False  # already delivered to the native before returning its answer
        elif kind == "quit" and not stopped and pending is None:
            send(line)
            bot.stdin.close()
            # Refuse extra output rather than silently accepting a malformed exit.
            if bot.stdout.read(1):
                raise RuntimeError("Unexpected native output at quit")
            return bot.wait()
        else:
            raise RuntimeError("Expected fresh positions only, received " + kind)
    raise RuntimeError("Closed arena input")


# The retained isolation setup, with Bash time around the same binary.
# The outer bwrap supervisor's rusage excludes the isolated bot here.
sandbox = [
    "bwrap", "--die-with-parent", "--new-session", "--unshare-user", "--unshare-pid",
    "--unshare-ipc", "--unshare-net", "--unshare-uts", "--ro-bind", "/usr", "/usr",
    "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib", "/lib64",
    "--symlink", "usr/bin", "/bin", "--proc", "/proc", "--dev", "/dev",
    "--tmpfs", "/tmp", "--tmpfs", "/home", "--dir", "/home/study",
    "--ro-bind", os.environ["GATE_BIN"], "/agent",
    "--ro-bind", str(Path(__file__).with_name("clock.sh")), "/clock.sh",
    "--chdir", "/tmp", "--clearenv", "--setenv", "HOME", "/home/study",
    "--setenv", "PATH", "/usr/bin", "--setenv", "RAYON_NUM_THREADS", "1",
]
command = ["--", "/usr/bin/bash", "/clock.sh"]
if "GATE_S2_SRC" in os.environ:
    sandbox.extend([
        "--ro-bind", os.environ["GATE_S2_SRC"], "/repo/src-js",
        "--ro-bind", os.environ["GATE_S2_SHIM"], "/shim.mjs",
        "--ro-bind", os.environ["GATE_S2_WASM"], "/bot.wasm",
        "--setenv", "ZSPIN_SELECTIONS", os.environ["ZSPIN_SELECTIONS"],
        "--setenv", "ZSPIN_S2_SOURCE", "/repo",
        "--setenv", "ZSPIN_S2_WASM", "/bot.wasm",
    ])
    command.append("/shim.mjs")
sandbox.extend(command)
started = clock()
with tempfile.TemporaryFile() as err:
    bot = subprocess.Popen(sandbox, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=err)
    try:
        sys.exit(main())
    finally:
        if bot.poll() is None:
            bot.kill()
            bot.wait()
        err.seek(0)
        timing = {}
        for line in err:
            if line.startswith(b"arena-native-cpu "):
                user, system, wall = [float(x)*1000 for x in line.split()[1:]]
                timing = dict(userMs=user, systemMs=system, nativeWallMs=wall)
            else:
                sys.stderr.buffer.write(line)
        record(event="exit", code=bot.returncode, wallMs=(clock()-started)/1e6,
               relayCpuMs=time.process_time_ns()/1e6, **timing)
