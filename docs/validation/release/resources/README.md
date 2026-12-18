# Running the experiments on one machine

The first research session ran several jobs at once. A process group was stopped under memory pressure, and some of the output had accumulated on a memory-backed temporary filesystem. The recovered data moved to disk. For the later runs I kept a single batch active, sent temporary files to disk and measured memory in the batch's own Linux control group. An interrupted result counted only after checks or a repeat.

The two scripts here are copies of the ones used for that later session. They are optional. The game itself runs in a normal browser. These figures describe this desktop and the long benchmark runs.

| Setting | Value |
|---|---|
| Start a batch | At least 6,900 MiB of system memory available |
| Stop early | Two samples below 6,144 MiB, or one below 5,120 MiB |
| Sample interval | Three seconds, plus a last sample on exit |
| Batch memory | 1,770 MiB soft threshold, 2,400 MiB hard limit |
| Batch swap | 64 MiB limit |
| Concurrency | One batch. Up to 3.8 CPU cores on average. Individual studies can set lower limits. |

[The launcher](one-2.sh) takes a lock and starts a transient user scope. [The monitor](batch-2.py) uses a second lock held by the workload. It samples `MemAvailable` for the machine, plus memory, peak memory and swap for the whole scope. The peak can include the file cache. A blank end to a log means the exit still needs checking. Other applications can change memory pressure between samples. A batch can be stopped at its hard limit.

## Optional Linux example

Use Bash, Python 3, util-linux, systemd with a running user manager and cgroup v2 memory and swap controls. Run from this release's source root after a normal build. The example creates a new private folder on a drive and checks the filesystem type. Choose another parent if your home folder is in memory. Keep the same work path for all batches in the same experiment.

```sh
set -eu
export ZLAB=$(mktemp -d "$HOME/z-spin-batch.XXXXXXXX")
case $(findmnt -n -T "$ZLAB" -o FSTYPE) in
  tmpfs|ramfs) echo "Choose a disk for the batch."; exit 1 ;;
esac
printf 'Working directory %s\n' "$ZLAB"
mkdir "$ZLAB"/{resume,monitor,tmp-ssd}
cp docs/validation/release/resources/{one-2.sh,batch-2.py} "$ZLAB/resume"
cd tetris
bash "$ZLAB/resume/one-2.sh" small node bench/play.cjs --profile Survival \
  --mode flood --seed 42 --quality strong --previews 5 --limit 500 \
  --budget 0 --replay "$ZLAB/flood.zspin"
tail -n 2 "$ZLAB/monitor/small.tsv"
bash "$ZLAB/resume/one-2.sh" replay node bench/inspect.cjs "$ZLAB/flood.zspin"
```

The example leaves the logs and recording in place. Wait for one command to finish before starting another. Set study output paths explicitly, since a program with its own hard-coded output location can ignore the temporary directory. Check free disk space periodically. Avoid saving large runs in `/tmp` on a system that uses RAM for it.

## What the memory log showed

From 21:50:24 UTC on December 14 through the local film installation on December 15 I recorded **26,094 samples in 477 batches**. The lowest system reading was 11,850 MiB available. The peak for one group was 1,839 MiB. This includes development failures, negative controls and deliberately stopped runs. See [the batch summary](sessions.json) and [original samples](samples.zip). The window closes before the final packaging checks.

| Batch | Peak MiB | Lowest available MiB | Most swap sampled for the group, MiB |
|---|---:|---:|---:|
| First uncompressed picture loop, stopped | 1,839 | 11,850 | 64 |
| Clean rebuild of the 11 chapters, sound and captions | 1,123 | 13,976 | 0 |
| [Nine-hour browser run](../clocked/README.md) | 595 | 12,192 | 0 |
| First click on the long file, opened as text | 1,770 | 12,823 | 0 |
| Replay links through the game, all three browsers | 1,000 | 13,155 | 0 |
| [Finish lines](../targets/README.md) on all three browsers | 873 | 13,923 | 0 |

The first picture loop kept native buffers around while the renderer worked without yielding. I stopped it and made the renderer return control to Node after small groups of frames. That first loop was the only batch with nonzero swap in the samples. The swap column is for the measured group. The machine had other applications and other swap use.

Of the 477 monitor logs, 399 end with zero, 75 with a nonzero status and three lack a final status. The last group covers the [scoring rematch](../../arena/retained/response/README.md), an early reader test and the [1,536 games under Otto’s rules](../../otto/learning/README.md). In these three cases the monitoring shell stopped while the workers were still in their original scope. I reattached, checked the outputs and kept those exit fields unknown. The panel's separate inner exit record says zero. The reader tests ran again on the final edition.

The clock records whole seconds. Nine starts shared a timestamp with another start. In each case one of the jobs ended within that same second. Sorting by start alone initially put five of those jobs in the wrong order. No two measured windows have a positive span in common. The timestamps alone cannot resolve a subsecond tie or a gap in the sampling. The launch and workload locks are the controls that keep the jobs apart.

To check the report from this directory, use an empty folder on disk. The [archive writer](save.py) saved just the table headers, UTC timestamps, numbers and status fields. Each file has the batch label as its name.

```sh
set -eu
logs=$(mktemp -d "$HOME/z-spin-readings.XXXXXXXX")
python3 -B test_summary.py
python3 -B -m zipfile -e samples.zip "$logs"
python3 -B summarize.py "$logs" --until 2026-12-15T21:09:08Z | cmp - sessions.json
```

