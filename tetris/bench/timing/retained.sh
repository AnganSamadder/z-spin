#!/usr/bin/bash
# Same namespace and CPU policy as gate.py. Only the clock inherits the log.
set -eu
exec bwrap --die-with-parent --new-session --unshare-user --unshare-pid \
  --unshare-ipc --unshare-net --unshare-uts --ro-bind /usr /usr \
  --symlink usr/lib /lib --symlink usr/lib /lib64 --symlink usr/bin /bin \
  --proc /proc --dev /dev --tmpfs /tmp --tmpfs /home --dir /home/study \
  --ro-bind "$GATE_BIN" /agent --ro-bind "$(dirname "$0")/retained.py" /clock.py \
  --chdir /tmp --clearenv --setenv HOME /home/study --setenv PATH /usr/bin \
  --setenv RAYON_NUM_THREADS 1 -- /usr/bin/python3 -IB /clock.py "$GATE_US" 3>>"$GATE_LOG"
