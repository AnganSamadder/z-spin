# Pick a Z-Spin player

**Start with Survival at Strong and five previews.** Four pieces per second gives you time to watch. For a close look, pause the engine and use **Hint** or **Step**. In a live game, speed controls how often pieces lock. Strength controls how much search the engine tries to finish before each lock.

Use **Replays → Two ways to play → Compare styles** to put any two players on the same seed. The first pairing gives you [a streak of 14 and 24 Z-spins](../docs/validation/styles/lab/README.md). Change the measure and watch the two boards in sync.

## What should it try to do?

| Play style | Try it here | Watch for |
|---|---|---|
| **Survival** | Flood, Blind survival, Dig 16 | It sometimes takes a single now to make a buried gap easier to reach two pieces later. |
| **9–0 stack** | Free play or Pulse | It leaves the far-right column open. A four-line clear in the intended well is worth more to this player than one elsewhere. |
| **6–3 stack** | Free play or Pulse | Look for a straight channel between stacks six and three columns wide. |
| **Spin** | Free play or Spin lab | It builds a roof, leaves room for a T, and turns the T into the slot. |
| **Twist** | Free play with five previews | It looks for turns that trap a Z, S, J, L or I under a ledge while clearing lines. The game tracks them separately from T-spins. |
| **Versus** | Duel and Live duel | It builds back-to-back attacks, extends combos and cancels incoming rows. Its recording and benchmark name is `Tempo`. |
| **Finesse** | Free play | It spends fewer inputs on ordinary stacks. Tight garbage and fewer previews can cost it room. |
| **All clear** | Free play or Clear lab | It tries to empty the field in one to six placements. On a low, quiet board it can prepare the next finish. |
| **Combo** | Free play or Pulse | It can spend the first 20 or more pieces building up the sides for a long run of consecutive clears. The high opening is risky in a duel. |
| **Sprint** | 40 lines only | Aim for an empty board on piece 100. With Strong and five previews, it starts comparing [possible endings](../docs/validation/styles/specialists/sprint/late/README.md) on piece 88. On 93 it checks [the route into each useful gap](../docs/validation/styles/specialists/sprint/entry/README.md). |

The five **Classic** options keep the original one-placement playing styles. **Balanced** mixes clears with a clean surface. **Aggressive** values bigger clears. **Defensive** penalizes height and holes. **9–0** protects a right-hand well and can switch to recovery. **Cheese** emphasizes downstacking. The repaired Classic logic shares the game's movement and lock checks.

### Five experiments you can play

1. Start **Pulse** on a fixed seed. Pick **6–3 stack**. Watch where the I goes. Retry with **Practice** on. That switch lets the well and Spin players keep building longer before they dig. The [style comparison](../docs/validation/styles/revision.md) shows both more successful setups and the cost when a Blind wave catches a tall stack.
2. Open **Replays** and choose **Five twist triples**. The [original run](public/runs/five.zspin) gets a triple with each of the five non-T twist pieces. Press **J** and go to **992** to try the J yourself. These are rare highlights selected from a longer game. [Twist study](../docs/validation/styles/twist/README.md)
3. Open **Modes → Last chance → 12. Double tuck**. One of 43 initial landings preserves a two-piece escape. Ask for a hint and check the second diagram before committing. [Puzzle analysis](../docs/validation/rescue/README.md)
4. Open **Replays → Two ways to play → 40 lines · Save the T?** and try to use exactly eight more pieces. [Both approaches replayed against every remaining order of the bag](../docs/validation/styles/specialists/sprint/lesson/README.md).
5. Try **Replays → Try a highlight → Blind · One in 70**. The recorded move fits, but the next piece cannot enter. Find the only placement that keeps the game going. [What the engine can learn from a loss](../docs/validation/field/path/aftermath/README.md).

## What the search knows

The [host](src/modules/wasm/Planner.ts) sends the board, current pose, hold, visible previews, remaining bag possibilities and public pressure information. The piece source draws one of each kind per shuffled bag. If six different pieces have appeared, the seventh is known even with the preview panel hidden. Other unseen pieces remain uncertain. The opponent's future moves, private queue and random generator stay out of the search.

[Rust](../engine/src/planner/mod.rs) generates landings and keeps several promising continuations at each depth. This is beam search. The beam width is how many candidate states a layer can retain. When a search goes beyond visible pieces it can [sample legal draws](../engine/src/planner/rollout.rs) from the public bag. The browser [checks the chosen inputs](src/modules/wasm/Proof.ts) against the game's own physics before it plays. A hint can show several placements. It verifies the next step again as you play. A rise, hold or different placement can change the rest of the plan.

### Quick, Strong and Max

* **Quick** usually keeps up to 12 states per layer for up to five placements. With fewer than five previews in solo pressure modes, Survival [compares the next possible draws](../docs/validation/short/quick/README.md). From [two previews](../docs/validation/short/quick/middle/README.md), it also judges access under ledges and what it can save in Hold. At [three previews](../docs/validation/short/quick/eleven/README.md), it keeps eleven boards to fit the extra work into its budget. With all five previews and a piece in reserve, Survival [looks six moves ahead](../docs/validation/short/quick/full/README.md) under pressure. A hint stops at the last piece it can identify or the next rise.
* **Strong** usually starts with 24 states and a six-piece horizon. Versus starts with 48. Some pressure and digging positions warrant a wider search. A hint is a plan for the public pieces it can verify.
* **Max** tries more continuations. It can improve a dangerous position, but a slow device may only finish part of that work. Turn down the pieces per second before comparing it with Strong. [Search size study](../docs/validation/max/README.md) · [Step through a loss and its repair](../docs/validation/guide/decision/piece-55.html) · [Where Max survived longer](../docs/validation/field/path/max/README.md)

The exact presets and exceptional cases live in [Protocol.ts](src/modules/wasm/Protocol.ts). Classic keeps its short horizon. All clear, Sprint, Spin lab and the rescue puzzles also have specialized finish checks. A late response can miss the deadline. A live game can therefore diverge from an untimed benchmark on the same seed.

### Why did it switch styles?

The modern 9–0, 6–3 and Spin players look at headroom, holes, garbage and approaching rises. They can borrow Survival for a few moves. An open, nearly complete well is worth keeping if the announced rise leaves enough space. The original Classic 9–0 player uses a separate recovery rule. It waits at least four decisions and looks for three safe boards. Repeatedly asking for a hint on the same piece does not run down the counter.

Open **Move analysis** to inspect a proposed route or the last lock. With a hint active, use **Copy position** to keep a position for [offline inspection](../docs/validation/diagnostics/README.md). A live branch always uses the current position, so a copied position may be a better record of what the player actually knew than a later screenshot.

## For engine work

* [Scoring](../engine/src/planner/scoring.rs) prices height, roughness, cavities, cover, wells and the work needed to expose garbage. [Gap experiments](../docs/validation/field/README.md) explain the unusual cases.
* [Classic scoring](../engine/src/evaluation.rs) retains old parameters for compatibility. The Classic board evaluator sees occupancy. The preserved garbage-relative height and non-I building penalties are inactive because it cannot identify the source of each block.
* [Route search](src/modules/wasm/Route.ts), [physics](src/modules/logic/Physics.ts) and [round resolution](src/modules/logic/Round.ts) decide what can legally happen. A zero-distance hard drop preserves a qualifying turn. A real translation clears it.
* [Comparison tools](bench/compare.cjs) work on paired solo runs. [The arena](bench/arena.md) checks legal moves and accounts for timing separately. Published measurements identify their builds. A specialist's best score on its own task says little about an unrelated match.

The original Cheese strategy credits [MinusKelvin's Cold Clear](https://github.com/MinusKelvin/cold-clear) for its downstacking inspiration. The [engine research](../docs/research/engines.md) distinguishes that project, Cold Clear 2 and the other players studied.
