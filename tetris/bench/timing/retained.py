"""Linux TBP clock inside Bubblewrap. Only /agent is scheduled and charged."""
import json
import os
import resource
import signal
import subprocess
import sys
import time

clock = time.perf_counter_ns
delay = int(sys.argv[1]) * 1000
if not 0 <= delay <= 500_000_000 or len(os.sched_getaffinity(0)) != 1:
    raise ValueError("Use a single CPU and a 0..500000 us delay")
log = os.fdopen(3, "w", encoding="utf-8", buffering=1)


def record(**event):
    print(json.dumps(event, separators=(",", ":")), file=log)


def forward(line):
    sys.stdout.buffer.write(line)
    sys.stdout.buffer.flush()


def send(data):
    bot.stdin.write(data)
    bot.stdin.flush()


def read():
    line = bot.stdout.readline()
    if not line.endswith(b"\n"):
        raise RuntimeError("Closed native output")
    return line


def pause():
    os.kill(bot.pid, signal.SIGSTOP)
    # A group stop is reported only after all threads of this child have stopped.
    _, status, usage = os.wait4(bot.pid, os.WUNTRACED)
    if not os.WIFSTOPPED(status):
        bot.returncode = os.waitstatus_to_exitcode(status)
    if not os.WIFSTOPPED(status) or os.WSTOPSIG(status) != signal.SIGSTOP:
        raise RuntimeError("Native did not acknowledge stop")
    return clock(), (usage.ru_utime + usage.ru_stime) * 1000


def main():
    pending = []
    shutdown = paused = None
    try:
        info = read()
        forward(info)
        cc2 = json.loads(info)["name"] == "Cold Clear 2"
        rules = sys.stdin.buffer.readline()
        if json.loads(rules) != {"type": "rules", "randomizer": "seven_bag"}:
            raise RuntimeError("Expected seven-bag rules")
        send(rules)
        ready = read()
        paused, cpu = pause()
        record(event="ready", startupMs=(paused-started)/1e6, cpuMs=cpu,
               rules=json.loads(rules))
        forward(ready)
        turn = 0
        for line in sys.stdin.buffer:
            kind = json.loads(line)["type"]
            pending.append(line)
            if kind in ("stop", "start", "play", "new_piece"):
                continue
            if kind not in ("suggest", "quit") or len(pending) < 2:
                raise RuntimeError("Unexpected request " + kind)
            # CC2 can return an empty root if teardown consumes its new
            # position delay. Use the fresh gate's stop/rules/ready barrier.
            reset = cc2 and kind == "suggest" and json.loads(pending[0])["type"] == "stop"
            if reset:
                pending.insert(1, rules)
                batch = pending[0] + rules
            else:
                batch = b"".join(pending if kind == "quit" else pending[:-1])
            if len(batch) > os.fpathconf(bot.stdin, "PC_PIPE_BUF"):
                raise RuntimeError("Oversize position update")
            # All work after wakeup, including a reset, is on this turn's clock.
            before = clock()
            send(batch)
            os.kill(bot.pid, signal.SIGCONT)
            if kind == "quit":
                shutdown = before
                bot.stdin.close()
                if bot.stdout.read(1):
                    raise RuntimeError("Unexpected native output at quit")
                return
            published = before
            if reset:
                if json.loads(read()) != {"type": "ready"}:
                    raise RuntimeError("Expected ready after stop")
                published = clock()
                send(b"".join(pending[2:-1]))
            left = published + delay - clock()
            if left > 0:
                time.sleep(left/1e9)
            request = clock()
            send(line)
            reply = read()
            answered = clock()
            done, cpu = pause()
            turn += 1
            record(event="turn", turn=turn, messages=list(map(json.loads, pending)),
                   reply=reply.decode(), resetMs=(published-before)/1e6,
                   pausedMs=(before-paused)/1e6, delayMs=(request-published)/1e6,
                   replyMs=(answered-request)/1e6, stopMs=(done-answered)/1e6, cpuMs=cpu)
            pending.clear()
            paused = done
            forward(reply)
        raise RuntimeError("Closed arena input")
    finally:
        if sys.exc_info()[0]:
            bot.kill()
        bot.wait()
        end = clock()
        # /agent is this clock's only child. Include startup and teardown.
        usage = resource.getrusage(resource.RUSAGE_CHILDREN)
        record(event="exit", code=bot.returncode, userMs=usage.ru_utime*1000,
               systemMs=usage.ru_stime*1000, nativeWallMs=(end-started)/1e6,
               relayCpuMs=time.process_time_ns()/1e6,
               messages=list(map(json.loads, pending)),
               pausedMs=(shutdown-paused)/1e6 if shutdown else None,
               shutdownMs=(end-shutdown)/1e6 if shutdown else None)


started = clock()
bot = subprocess.Popen(["/agent"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
main()
sys.exit(bot.returncode)
