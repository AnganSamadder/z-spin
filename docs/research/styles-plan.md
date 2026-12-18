# When should a style resume?

The first tests showed that Right, Center and Spin spent over four fifths of their time recovering during two-row pressure. Compare three ways to decide when to deviate from a style. Use the same move generator and evaluator inside each mode. Preserve stationary final rotations in all cases.

- **Wait** is the original experimental policy. Switch to Survival when garbage is present, height reaches fourteen, or there is a hole (three for Spin). Keep recovering for the next three safe decisions.
- **Resume** enters recovery on the same conditions but returns to the preferred style on the first safe decision.
- **Tolerate** allows up to two gray rows if height stays below twelve and holes above the garbage remain below the style's threshold. Revert to the style on the second consecutive safe decision. Spin setup bonuses are still limited to zero gray rows. No new slot detector.

On seeds 67,001–67,128, try each under the two-row and four-row challenges from the [confirmation plan](protocol.md). Cross width 6 and depth 3 with width 12 and depth 5. The two-row task is the main comparison. For each style report completions, time in recovery, transitions between modes, and measured style. For Right and Center count the share of lines earned from four-line clears. For Spin use displayed spin clears per hundred locks. Retain the rates across all games so losses remain visible. Watch for an apparent style improvement that comes from dying early.
