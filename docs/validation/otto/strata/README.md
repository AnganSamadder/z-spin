# Playing Otto on its own field

**Z-Spin earned 37.30% of match points on Otto's rules, up from 15.04%.** The matched gain was 22.27 percentage points, with a 95% paired interval of 17.97–26.46. The referee accepted every game. The neural opponent won comfortably. The interval against the hand-tuned opponent includes parity.

These are two Z-Spin builds adapted to [Otto's game](../README.md). The reference is v50k, the earlier visitor. The new one is called Strata in the [experiment notes](JOURNAL.md) and `next` in the records. The [changes](guest.patch) belong to this ruleset. Applying the attack formula to ordinary Z-Spin would reward moves the home game scores differently.

| Opponent | Guest | Wins | Draws | Losses | Invalid | Points | Guest CPU per decision | Otto CPU |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Hand-tuned | Earlier | 11 | 69 | 176 | 0 | 17.77% | 11.66 ms | 10.41 ms |
| Hand-tuned | Strata | 71 | 98 | 87 | 0 | 46.88% | 10.23 ms | 10.48 ms |
| Neural | Earlier | 5 | 53 | 198 | 0 | 12.30% | 13.43 ms | 12.32 ms |
| Neural | Strata | 24 | 94 | 138 | 0 | 27.73% | 11.13 ms | 11.59 ms |

The [protocol](DESIGN.md) reserved seeds 1690001–1690128. Each guest played both seats against both opponents. A win earns one point, a draw half and a loss or invalid game zero. Games could end in a draw after 350 pieces per side. The interval resamples 128 whole deals 20,000 times. The clock advances at four pieces per second in the referee. Search effort is fixed, with real CPU measured after the fact. This does not establish equal response deadlines or a ladder ranking.

## What changed on the board

One T turned into a two-line clear with only one front corner occupied. The old forecast credited four rows of cancellation. Otto awarded one. A [regression](regression.rs) captures the difference. The guest now distinguishes mini and full spins, accounts for final kicks, and checks when a piece can spawn higher after a clear. It also cancels announced packets in their arrival order, prices the held piece and tracks the payoff still stored in a chain.

The change shows up in actual play. Per 100 placements, Z-Spin broke a short chain 1.56 times instead of 3.77. It sent 88.64 rows instead of 67.18. Otto still sent 97.97. On the same 512 matchups, 68 outright losses became wins and two wins became losses. The full outcome matrix, attack ledger, seat splits and timing are in [the referee report](evidence/final.txt).

## Verification and recovery

I verified all 1,024 [primary games](evidence/main.jsonl.xz) by replaying the keys through the pinned independent judge. Across both boards, those histories contain 1,680,832 keys and 460,105 locks. Another [16 games](evidence/repeat.jsonl.xz) repeated all decisions and event digests. They do not add new seeds to the estimate.

The selection and [files](evidence/freeze.txt) were fixed before these games. A server restart interrupted the seventh block. A later memory pause stopped it again. I copied all 876 completed games, their key traces and the 28 study headers into a fresh SSD workspace. All [1,780 saved files](evidence/before-resume.sha256) and the first [six compressed blocks](evidence/checkpoint.sha256) retained their hashes. Only the missing 148 games ran before the independent checks and repeats. Peak memory in the recovery run was [413 MiB](evidence/otto-primary.tsv).

All 17 new guest tests passed. The historical guests both fail the same 24 assertions for the home rules. The older scorer also has two Clippy errors for terms multiplied by zero. The new one retains an argument-count warning. [Native results](evidence/native.txt) show those failures. They are separate from the ordinary game's checks.

## Reproduce it

From this folder, run `python3 report.py --data evidence` to check the archive and calculate the paired results. To validate the actual inputs with Otto, follow the [parent study](../README.md) to build its pinned bridge and referee. The input checker requires no neural weights. Set `work` to the absolute path of that new study folder and run the following here.

```sh
bin="$work/source/target/release"
python3 report.py --data evidence --judge "$bin/rejudge"
```

To rebuild the challengers, use the same historical toolchain, a writable copy of this folder and the decompressed network from the parent study. Supply absolute `WB` and `WO` paths for the matching wasm-bindgen and wasm-opt if needed. The frozen build script assumes the original CPU numbering and a populated Rust registry. Its strict hash checks are intentional. The following commands use a new directory named `reproduction`.

```sh
export STOCK="$work/v50k" DRIVER="$work/scripts/chain.cjs"
export OTTO_BRIDGE="$bin/bridge" OTTO_NET=/absolute/path/to/v5s1.nnue
export JUDGE="$bin/rejudge"
bash run.sh build
bash test.sh
bash run.sh main
bash run.sh repeat
python3 report.py --data reproduction --judge "$JUDGE" --against evidence/main.jsonl.xz
```

The [development sample](evidence/confirmation.txt) was used for selection. Its scores are excluded from the validation table. The experiment never requires access to a live opponent.
