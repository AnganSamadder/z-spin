# A clean checkout

The browser game built from the smaller toolchain is byte-for-byte the same as the earlier clean build. I started with an archive of the working sources. I extracted it on disk, in a new directory without a browser bundle, WebAssembly, dependencies or a Rust build directory. The first install added 351 npm packages. The second added 201.

The change from `v135notes` to `v136tools` is confined to four files under `tetris/`. I removed the legacy lint file, added [the new one](../../../tetris/eslint.config.mjs) and changed the [development dependencies](../../../tetris/package.json) and [lockfile](../../../tetris/package-lock.json). I kept the same versions and integrity values for the runtime packages, compiler, output builder, platform packages and fonts. The [game sources](../../../tetris/src) and [Rust engine](../../../engine/src) are the same in both snapshots.

## What came out

The original install printed seven deprecation warnings. Rollup never imported its CommonJS or Node resolution plugins. ESLint never loaded the import or Prettier plugins. I took those four dependencies out. Prettier's own command and the shared config that stops conflicting rules are still present. The first attempt to switch ESLint in place ran into the old version's required peers. I let npm resolve the remaining tools, then added the new lint packages. The resulting checkout uses the normal single `npm ci`.

I used [the TypeScript ESLint setup](https://typescript-eslint.io/getting-started/) and [ESLint's migration guide](https://eslint.org/docs/latest/use/configure/migration-guide). The previous and current configurations both flag a debugger statement as an error and an unused variable and empty condition body as warnings. Both accept an intentionally unused argument starting with an underscore. The [probe](accept.sh) sends these controls to the project's lint command. Run the probe only on a disposable copy, as it starts by installing dependencies from scratch.

The project already used `wasm-pack` to compile Rust. I tried leaving out its install script. On the npm version tested, that also removed the executable link that [the build](../../../engine/build.sh) calls. After checking the installer, I used [npm's project-level setting](https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts/) for exactly `wasm-pack@0.15.1`. Its install command downloads the platform's tool from the package's upstream release. The downloaded executable matched the one from the initial build. This change does not set any global npm options.

## Repeat it

Use the [root instructions](../../../README.md) to install Rust and the WebAssembly target. Start in a newly extracted source archive. Have a working Node 24 and npm, Cargo, Rustfmt and Clippy. Keep the browser binaries available separately as described in [the checks](../../../README.md#check-a-change).

```sh
set -eu
here=$PWD
work=$(mktemp -d "$HOME/z-spin-check.XXXXXXXX")
bash docs/validation/release/checks.sh build >"$work/build.txt" 2>&1
for browser in chromium firefox webkit; do
  bash docs/validation/release/checks.sh "$browser" >"$work/$browser.txt" 2>&1
done
(cd tetris && bash "$here/docs/validation/release/independent.sh" "$work/independent")
```

The [source archiver](sources.py) uses the local Git file list. Run that one in a checkout. The archive itself needs no Git data. The first smaller trial had omitted two research inputs, so the Sold and saved-rescue tests failed when they tried to open their fixtures. I restored the original files, then tested the full package with the whole research folder.

## Compare identical files

These hashes describe the normal build. The offline kit also embeds a [library of study recordings](reader/README.md) in the game page. That gives the kit page its own digest.

| File in `tetris/` | SHA-256 |
|---|---|
| `dist/Z-Spin.html` | `00e29d3dc74bdc1d4df3d473d7f5ac3d73db5808a7ef6c80ade330d879841096` |
| `wasm/z_spin_engine_bg.wasm` | `0a4898a7322e334d914e9ad402f4e146dcc570e332a1f061ef38dce95e8af2ef` |

The checks compare the other files under `dist/` and `wasm/` as well. These hashes describe the recorded toolchain. A different compiler or optimization tool can produce different bytes. The host and independent replay checks still apply.

## Compare a local build

I built with Node 24.19.0, npm 11.17.0, rustc 1.100.1 and Cargo 1.100.1 on Linux x86-64. The [build log](checks/build.txt) uses `[build]` for the temporary checkout path. Its ZIP digest identifies the source copy at the start of the test. The source download also includes the reports written afterward.

The [source list](checks/sources.sha256) covers 271 inputs including the Rust code, TypeScript, recorded lessons and tests. The [generated list](checks/compiled.sha256) covers 58 files. I checked both against the fresh install and the working tree. Verify them from the project root with a version of sha256sum that supports `--check`.

```sh
sha256sum --check --quiet docs/validation/release/checks/sources.sha256
sha256sum --check --quiet docs/validation/release/checks/compiled.sha256
```

For an isolated check on the install and diagnostics, run [accept.sh](accept.sh) from `tetris/` in a freshly extracted **second** copy. Pass it the path of a new log directory on disk. It runs `npm ci` there and checks that known lint problems are detected at the intended severity, a clean TypeScript example passes and npm emitted no warning with these versions.
