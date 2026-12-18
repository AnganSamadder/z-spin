import { readFile } from 'node:fs/promises';
import { visitor } from '../client/visitor.mjs';

const get = (name) => readFile(new URL(name, import.meta.url));
const bytes = await get('../target/wasm32-unknown-unknown/release/z_spin_visitor.wasm');
const input = (await get('../example.txt')).toString().trim().split(/\s+/).map(Number);
const player = await visitor(bytes);
const view = player.review(input);
if (!view) throw Error('No playable landing');
for (const move of view.moves) {
  console.log(move.roles.join(' + '), move.piece, move.cells.map(cell => cell.join(',')).join('  '));
  console.log(' ', move.commands.join(' → '));
}
