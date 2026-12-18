import { Match } from './Match';
import type { BotCommand } from '../wasm/Route';

// Opening of a real Versus-style run on the public Survival schedule.
// Anyone can rewind this position, play it, or start a fresh seed.
const moves: BotCommand[][] = [
  ['move_to_right'],
  ['soft_drop', 'move_to_right'],
  ['hold', 'move_to_left'],
  ['move_to_left'],
  ['move_right', 'rotate'],
  ['hold', 'rotate_ccw', 'soft_drop', 'rotate_ccw'],
  ['move_to_right', 'move_left'],
  ['hold', 'move_to_left'],
  ['move_left', 'rotate_ccw'],
  ['hold', 'rotate', 'move_to_right'],
  ['move_to_left'],
  ['hold', 'move_right', 'move_right'],
  ['move_to_right', 'rotate_ccw'],
  ['rotate_ccw'],
  ['move_left'],
  ['soft_drop', 'move_to_left', 'rotate'],
  ['move_to_right', 'rotate_180'],
  ['move_left', 'rotate_ccw'],
  ['hold', 'rotate'],
  ['move_right', 'move_right', 'rotate'],
  ['hold', 'move_to_right'],
  ['hold', 'move_to_left', 'rotate_ccw'],
  ['hold', 'soft_drop', 'move_right', 'rotate_ccw'],
  ['soft_drop', 'move_to_left'],
  ['move_to_right'],
  ['hold', 'move_to_left', 'rotate_ccw'],
  ['hold', 'move_to_right'],
];

export function sample(): Match {
  const game = new Match('burst', 26);
  moves.forEach((commands, i) => {
    for (const [j, command] of commands.entries()) {
      game.time = i * 250 + Math.round(((j + 1) * 210) / commands.length);
      game.act(0, command, 'engine');
    }
    game.time = (i + 1) * 250;
    game.act(0, 'hard_drop', 'engine');
  });
  return game;
}
