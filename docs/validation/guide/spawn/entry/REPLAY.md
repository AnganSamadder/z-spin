# Rebuild the two endings

From the repository root, install the dependencies in `tetris` and build the release. The recorded comparison uses version 133 with the fast Quick player, the timing study's Count variant and piece 337 from seed 2904010. The [study builds](../../../history/README.md) contain the earlier host. The [first recording](../../../short/quick/clock/hidden/cases/count-4-2904010.zspin) is already in this checkout. Work in an empty output folder on a disk with enough room.

```sh
here="$PWD/docs/validation/guide/spawn/entry"
old="$PWD/docs/validation/short/quick/clock/hidden/cases/count-4-2904010.zspin"
out=$(mktemp -d "$HOME/entry-XXXXXX")
cd tetris
node "$here/story.cjs" "$old" "$out/endings"
for name in position tree continuation
do
  cmp "$out/endings/$name.json" "$here/$name.json"
done
for name in ceiling-slide ceiling-turn
do
  cmp "$out/endings/$name.zspin" "public/runs/$name.zspin"
done
node --require ./test/register.cjs --test --test-concurrency=1 \
  test/entry.test.cjs test/route.test.cjs test/spawn.test.cjs
```

[The generator](story.cjs) checks distinct landings with a second movement implementation, then takes the alternative that survived two steps. The alternate game uses the ordinary host. Its last two groups of inputs come from Strong. Both games are packed using the same compact format as long runs. Decoding and exporting the original commands must recover the full recording.

## Test the claim about landings

To get all 568 losses, run the optional last step of the [Clock study](../../../short/quick/clock/REPLAY.md). Set `HIDDEN` to the directory containing the resulting 568 recordings. These files are on disk. The tests never need to load them all at once. From `tetris` run

```sh
node "$here/audit.cjs" "$HIDDEN" > "$out/checks.json"
cmp "$here/checks.json" "$out/checks.json"
```

[The check](audit.cjs) is exhaustive in the top row, shape and rise. It samples the rows below, using a fixed generator. It includes artificial full rows and impossible positions so even malformed-looking ceilings can challenge the geometry. A second implementation explores the entire field one step at a time, including the lowest rows that the new method leaves out. On a successful result the check plays the reported commands on the original field and, for a positive rise, on ten more fields. Each has a different hole in the first new row. It compares any claimed landing cell by cell. It also checks that the original field hasn't changed.

The last two groups use only the piece about to enter, without Hold. On 64 penultimate turns the active piece has no landing. The saved player can still swap. The [earlier analysis](../../../short/quick/clock/README.md) includes swaps, and asks whether there is a placement that leaves room for the next draw.

## Play it back

Use the project's browser setup. The game tests exercise both the local site and the offline file. The separate layout check uses only the offline file at six sizes.

```sh
for browser in chromium firefox webkit
do
  ZSPIN_BROWSER="$browser" node --require ./test/register.cjs --test \
    --test-concurrency=1 --test-name-pattern='No way down|Four doors|Recorded entry' \
    test/play/moments.cjs test/play/landings.cjs
  ZSPIN_BROWSER="$browser" node "$here/look.cjs" "$out/$browser"
done
```

The checks change the rise, change the shape, switch fields, compare the entry and landing images, reset, seek, start the race and play the J at the keyboard. These are desktop browsers with simulated touch at the small sizes.
