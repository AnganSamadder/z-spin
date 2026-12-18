# Choice for confirmation

At 21:56 UTC on December 14 I selected [the second version](beta/pilot.json) on development data alone. It checks whether *any* final piece placement can leave room for the next spawn before trying to reach it. This first test even allows pieces that are sealed off. A positive result still needs an actual route. That shortcut took the 99th percentile of the 2,943 attempts from about 11 ms to 3 ms in the pilot. The same 40 first moves changed, with the same routes and outcomes. Linux reported many sub-millisecond calls as zero. The figures describe coarse CPU costs.

Both variants ran on the original pilot. The first draft of the summary added up the per-game maxima in an extra field. I changed the script to take their maximum. The recorded times and decision checks stayed intact. The 99th percentile uses the separate list of attempts in both versions. The game still uses the earlier engine while the confirmation runs.
