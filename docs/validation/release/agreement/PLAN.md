# Repeating the comparisons

I chose the final test on 15 December at 07:45 UTC, after the production files matched on clean builds. I will run three other deals, **2907001 to 2907003**, in all 258 settings against the build with the older tooling. Everything in the [release plan](release.json) must match. No policy settings, search widths or counter exceptions are allowed here.

Next I will extract the historical builds from the evidence archive on disk and use their recorded WebAssembly. The [check](repeat.py) covers the earlier comparisons too. Each must produce the same complete JSON file, including every digest, command count, rejection exception and test group, with only one installed TypeScript compiler available. Keep all failures and describe any repeats.

The [first plan](../AGREEMENT.md) predates this final repeat. These comparisons check that a build still plays a measured move. They give us no extra independent evidence for its strength.
