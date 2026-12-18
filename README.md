# Z-Spin

**Try to save a game that four engines lost on the same piece.** Open **Replays → Play against a ghost**, select **Blind · The last drop**, then **Outlast the ghost → Play piece 55**. Seven rows are about to rise. Try a move before reading the [solution](docs/validation/survival/cup/README.md).

Z-Spin is a falling-block game, a practice board and a Rust engine you can play against. It runs locally. The game uses TypeScript and Canvas. The planner runs as WebAssembly in a worker. You can play by hand, ask for a hint, let the engine play a single move or watch a whole game.

**To play offline**, extract one of the [game kits](docs/validation/release/kit.md). Open **Z-Spin.html** for the game or **Watch.html** for the film. Turn on **Pause on puzzles** to play along. The last chapter lets you [keep playing after a million pieces](docs/validation/release/clocked/README.md).

## Play

[Start on a specific move](docs/validation/guide/moments/README.md) with links like `Z-Spin.html#last-drop` and `Z-Spin.html#save-the-t`.

In the offline kit, **Time-Machine.html** lets you [play back 8,448 games](docs/validation/history/generations/README.md) from nine generations of Survival and two Classic styles. Choose **How it works** to jump to four turning points. Save either recording and open it here to take over.

Open **Away.html** to [compare two versions of Z-Spin on Otto’s field](docs/validation/otto/learning/README.md). Choose **Biggest send** and tap the move to see how it happened. These 1,536 matches have their own viewer because they use a different game’s rules.

If you have the standalone **Z-Spin.html**, open it directly in a browser. It contains the game, engine, fonts, lessons and recording examples. Your browser keeps settings and personal bests locally when it permits storage. Download a replay to keep it outside that browser.

| Try this | Where to go |
|---|---|
| Watch two styles play your seed | **Replays → Two ways to play → Compare styles**. Try **Twist** against **Combo** and pause at piece 24. [Where the streak starts](docs/validation/styles/lab/README.md). |
| Inspect every landing | **Replays → Try a highlight → Blind · All 26 landings**. [Only one of the fifteen saves clears a line](docs/validation/survival/cup/landings/README.md). Open a Survival replay and press **J → Compare landings**. [Change the wave](docs/validation/survival/cup/waves/README.md) to practice the same move under pressure. |
| Survive with no rows free | **Replays → Two ways to play → Torrent · Four doors → Watch both**. On piece 72, [try every possible next piece](docs/validation/guide/spawn/README.md). Then add one row. |
| Land a trapped J | **Replays → Two ways to play → Blind · No way down**. Step once. [Can a piece enter with nowhere to land?](docs/validation/guide/spawn/entry/README.md) |
| Find out why a run ended | In a pressure replay, press **J** after a piece. [Test a smaller rise](docs/validation/guide/spawn/recorded/README.md) or see every way you could have landed. |
| Play three moves under pressure | **Replays → Two ways to play → Climb · Three pieces left**. Choose **Beat A from piece 166** to race the ghost by placement. [See why four rows beat five](docs/validation/rescue/wave/README.md). |
| Save a Blind run | **Replays → Try a highlight → Blind · One in 70**. Six rows arrive on 114. [One move keeps room for the next spawn](docs/validation/field/path/aftermath/README.md). |
| Find the one save | **Modes → Last chance → 13. The last column**. Try puzzles 13 and 14 back to back. [Same six pieces, opposite walls](docs/validation/rescue/only/README.md). |
| Try two escapes from the same loss | **Replays → Two ways to play → Blind · Two ways out → Watch both**. [Play either move on 55](docs/validation/survival/cup/exits/README.md). [See which plan fooled Max](docs/validation/guide/decision/piece-55.html). |
| Score a spin in place | **Replays → Two ways to play → Board lab · Same four cells**. [Two half turns are worth 100 points](docs/validation/arena/retained/cells/README.md). |
| Learn the namesake twist | **Modes → Spin lab → Z-spin triple**. With the default keys, press **↓**, **X**, **↑**. |
| See five moves ahead | Start **Dig 16** on seed **42** with Survival, Strong, five previews. Choose **Hint → Move analysis** and inspect piece five. [Practice the line](docs/validation/guide/README.md). |
| Beat a ghost without a speed test | **Replays → Survival · Piece 7**. The ghost moves when you drop. Try again with your own best. |
| Compare two plans | **Replays → Two ways to play → Blind · Turn on 94**. Watch both, then start from the split. |
| Race | Try **40 lines**. The fewest pieces possible from an empty board is 100. Choose **Sprint**, Strong and five previews to watch the engine try. [How often does it get there?](docs/validation/styles/specialists/sprint/entry/README.md) |
| Save the T? | **Replays → Two ways to play → 40 lines · Save the T?** Try the last eight pieces. [See both solutions](docs/validation/styles/specialists/sprint/lesson/README.md). |
| Race the finish | [Start on piece 94](docs/validation/ghosts/split/README.md) of the 25-second ghost. You have seven pieces and four lines left. |
| Survive | Start with **Pulse**, then try **Flood**, **Torrent** or **Climb**. **Survival** and **Blind survival** share an irregular schedule. Only one gives you a warning. |
| Predict which move survives | Open [The next wave](docs/validation/survival/classic/longer/forks/the-next-wave.html). Pick **+5 on #196**, watch the two boards and press **Switch draws**. [How we tested the first move](docs/validation/survival/classic/longer/forks/README.md). |
| Study a real match | **Replays → Try a highlight → Duel · Cold Clear**. Save the left board with three rows coming. [Watch either side](docs/validation/arena/retained/examples/README.md). |
| Duel | In **Duel**, your opponent waits for your placement. In **Live duel**, each board runs at its own pace. |
| Design a puzzle | Use **Modes → Board lab** to draw, set the queue and hold, add a wave, set a goal and save the board. |

### Default controls

| Action | Keys |
|---|---|
| Move, soft drop, hard drop | **← →**, **↓**, **↑** |
| Turn clockwise, counterclockwise, half turn | **X**, **Z**, **Left Shift** |
| Hold | **C** or **Space** |
| Hint, play one engine move, toggle the engine | **H**, **N**, **B** |
| Pause, retry this seed | **P**, **R** |
| In a replay | **J** to jump, **Space** to play or pause, **← →** to step, **Shift + ← →** for one input, **Esc** to leave |

Change bindings under **Controls**. You can also use the on-screen controls. To replay a choice, click the counter, enter a piece number and pick **Before** or **After**. **Play from here** gives you the controls. A branch keeps its history. A practice attempt or assisted run cannot set a manual best.

Start with **Survival**, **Strong**, five previews and four pieces per second. [The style guide](tetris/STRATEGIES.md) explains all 15 choices, their tradeoffs, and which games suit each one.

## Build from source

Use Node 24 with npm, Rust with Cargo, and the `wasm32-unknown-unknown` target. The commands below use a POSIX shell with Bash. The project allows the install script of `wasm-pack@0.15.1` to download its platform binary. A first build also needs the Rust target, dependencies and WebAssembly tools. [The clean build notes](docs/validation/release/build.md) give the tool versions and checksums.

```sh
rustup target add wasm32-unknown-unknown
cd tetris
npm ci
npm run build
HOST=127.0.0.1 npm start
```

Open [localhost:3000](http://localhost:3000). The same build creates the self-contained `tetris/dist/Z-Spin.html`. The separate site files in `tetris/dist` need an HTTP server. For development, run `npm run dev` in a second terminal in `tetris`. It watches the browser sources. Rebuild after Rust changes or to refresh the standalone file.

## Check a change

From `tetris`, run the checks separately. The browser tests start a temporary local server and also open the standalone file. Build first. Chromium uses an installed Chrome or Chromium executable. Use `CHROME_PATH` for another location. The Firefox and WebKit projects use the matching Playwright binaries.

```sh
npm run lint
npm run typecheck
npm test
npm run test:browser
cargo test --manifest-path ../engine/Cargo.toml --locked
npm run test:wasm
(cd ../engine/visitor && bash test.sh)
```

To play a reproducible game, save the inputs and inspect the recording, run these commands from `tetris`.

```sh
work=$(mktemp -d)
node bench/play.cjs --mode flood --profile Survival --quality strong \
  --previews 5 --seed 42 --limit 500 --budget 0 --replay "$work/flood.zspin"
node bench/inspect.cjs "$work/flood.zspin"
```

A zero budget here selects a fixed amount of search work. Browser games have deadlines. Benchmark the actual worker with [the live runner](tetris/bench/live.cjs). The [opponent arena](tetris/bench/arena.md) and [offline player](tetris/bench/tbp-player.md) are separate tools for local testing.

## Z-Spin Arc and visitor engine

The current tree includes the sealed Z-Spin Arc (`edition5`) upgrades on top of the Phase 1 rebuild:

* **Blind and Climb surface evaluation** ([`engine/src/planner/blind.rs`](engine/src/planner/blind.rs), [`integer.rs`](engine/src/planner/blind/integer.rs)) scores shortlisted full-queue Strong Blind, Max Blind, and warned Climb boards with a fixed integer table (`pace.i8`) using packed 4×16-bit sums in WebAssembly while keeping approaching rise costs separate.
* **40-line Sprint endgame and worker replies** ([`sprint.rs`](engine/src/planner/sprint.rs), [`endgame.rs`](engine/src/planner/prepare/endgame.rs), [`planner.worker.ts`](tetris/src/planner.worker.ts)) widen reveal coverage and use a six-layer provisional reply on closing turns 94–99 so tight deadlines do not drop proven 100-piece finishes.
* **Independent competitive visitor** ([`engine/visitor/README.md`](engine/visitor/README.md)) is a separate Rust crate, CLI, and WebAssembly JavaScript client built for an independent battle referee’s ruleset and attack accounting. No external opponent executables or opponent weights are included.

## Follow the rebuild

Open **Watch.html** in the extracted kit to follow [One More Piece](docs/validation/release/film/README.md). The film stops for puzzles if you ask it to. The illustrated edition includes the same positions and transcript. Stay through the credits to [take over after a million pieces](docs/validation/release/clocked/README.md).

* [Engineering journal](docs/engineering-journal.md) covers the repairs, experiments, rejected ideas and failures.
* [Original investigation](docs/research/README.md) describes the starting commit. [Roadmap](docs/research/roadmap.md) records the proposal before implementation.
* [Release checks](docs/validation/release/README.md) cover a fresh install, three browsers, 66 short desktop sessions and [a nine-hour game](docs/validation/release/clocked/README.md). [Where the proposals landed](docs/validation/release/progress.md) connects the roadmap to code and tests.
* [Validation guide](docs/validation/README.md) links the measurements, methods and limits. [One million pieces](docs/validation/endurance/million/README.md) includes four playable escapes.
* [Game rules](tetris/src/modules/logic), [browser planner](tetris/src/modules/wasm) and [Rust search](engine/src/planner) contain the implementation. [Historical builds](docs/validation/history/README.md) explain how to reproduce older comparisons.

## License

[MIT](LICENSE). The fonts ship with their own license notices. The independent opponents used in the studies are separate projects.
