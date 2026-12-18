# Does the worker leave the game thread free?

Compare a synchronous search to the same WASM running in one dedicated browser worker. Use the existing [two corpora](scripts/corpus.cjs), compact generator and release web build. Test three configurations before choosing a production default.

- Survival at width 12 and depth 5.
- Fitted Survival at width 24 with all visible pieces and the public bag forecast.
- The trained attack weights at width 48 and depth 6.

Keep observation and TypeScript route verification on the main thread. Include message submission, wakeup, structured cloning and route building in elapsed time. Separately measure time spent in synchronous main-thread calls. Waiting for a reply leaves the main thread available. Use one request at a time to measure service without a backlog. Compare the full choice vector and action string between implementations on every timed request.

Use three new headless Chrome sessions per corpus, 32 warm-ups per method and two timed passes per session. Reverse or rotate execution order. Save individual times. Report the median of within-run p95s, counts exceeding 8 and 16 ms, worker initialization time and exact disagreements. Time to start the worker includes initializing the self-contained module, after the page itself has loaded. There is no rendering workload, mobile device or network transfer.

For a separate correctness check, send bursts of ten requests without yielding. Keep at most one job in flight and the latest replacement. Each request carries a generation. Verify that the older response cannot execute, intermediate jobs never start, only the last generation delivers a route and invalidation without replacement delivers none. Repeat ten times per session. This tests message ordering in the prototype. A running search still needs its own time limit.
