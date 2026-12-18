import { examples } from './scripts/examples.mjs';
import { readFileSync } from 'node:fs';
import typescript from '@rollup/plugin-typescript';

const assets = {
  'index.html': 'public/index.html',
  'game.css': 'public/game.css',
  'mark.svg': 'public/mark.svg',
  ...Object.fromEntries(examples.map((file) => [file, 'public/' + file])),
  'wasm/z_spin_engine.js': 'wasm/z_spin_engine.js',
  'wasm/z_spin_engine_bg.wasm': 'wasm/z_spin_engine_bg.wasm',
};
for (const [library, name, variant] of [
  ['@fontsource-variable', 'space-grotesk', 'wght-normal'],
  ['@fontsource-variable', 'jetbrains-mono', 'wght-normal'],
  ['@fontsource', 'barlow-condensed', '800-italic'],
]) {
  const root = 'node_modules/' + library + '/' + name;
  assets['fonts/' + name + '.woff2'] = root + '/files/' + name + '-latin-' + variant + '.woff2';
  assets['fonts/' + name + '.txt'] = root + '/LICENSE';
}

export default {
  input: { bundle: 'src/game.ts', 'planner.worker': 'src/planner.worker.ts' },
  output: { dir: 'dist', chunkFileNames: 'shared/[name].js', format: 'es', sourcemap: true },
  plugins: [
    typescript({ tsconfig: './tsconfig.json', noEmitOnError: true }),
    {
      name: 'game-assets',
      buildStart() {
        for (const [fileName, file] of Object.entries(assets)) {
          this.addWatchFile(file);
          this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
        }
      },
    },
  ],
};
