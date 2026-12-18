import type { Kind } from '../state/GameState';

interface Puzzle {
  number: number;
  name: string;
  seed: number;
  pieces: number;
  held: Kind;
  rows: number[];
}

// Each position came from Free play after (10 - pieces) locks, with one
// additional draw in hold. Keep the seed and masks stable for old replays.
export const PUZZLES: readonly Puzzle[] = [
  { number: 1, name: 'Straight down', seed: 337291, pieces: 1, held: 'S', rows: [903] },
  { number: 2, name: 'In reserve', seed: 337427, pieces: 1, held: 'T', rows: [575, 895] },
  { number: 3, name: 'Room for two', seed: 337297, pieces: 2, held: 'Z', rows: [15, 255] },
  { number: 4, name: 'Under the shelf', seed: 337759, pieces: 2, held: 'I', rows: [960, 999] },
  { number: 5, name: 'Two long bars', seed: 337013, pieces: 3, held: 'I', rows: [1020] },
  { number: 6, name: 'The staircase', seed: 338037, pieces: 3, held: 'I', rows: [31, 63, 127] },
  { number: 7, name: 'Split the pair', seed: 337560, pieces: 4, held: 'S', rows: [760, 1017] },
  { number: 8, name: 'Double swap', seed: 337242, pieces: 4, held: 'L', rows: [24, 62, 127] },
  { number: 9, name: 'Side by side', seed: 337121, pieces: 5, held: 'J', rows: [512, 960, 992] },
  { number: 10, name: 'Below the roof', seed: 337961, pieces: 5, held: 'Z', rows: [49, 575] },
  { number: 11, name: 'The long way', seed: 337096, pieces: 6, held: 'T', rows: [8, 248] },
  {
    number: 12,
    name: 'One last twist',
    seed: 337001,
    pieces: 6,
    held: 'Z',
    rows: [128, 1016, 1020],
  },
];

export function puzzleFor(seed: number): Puzzle {
  return PUZZLES.find((p) => p.seed === seed) ?? PUZZLES[0];
}

// The original twelve restore both streams. The bonus puzzles keep the
// six public pieces and use their own seeds for fresh garbage gaps.
export type Rescue = {
  number: number;
  name: string;
  seed: number;
  pieces: number;
  amount: number;
  held: Kind;
  idea: string;
} & (
  | { turn: number; gaps: number; stack: readonly number[]; holes: readonly number[] }
  | { queue: string; rows: readonly number[]; garbage: number }
);

export const ONLY_MOVE_SEED = 550011;

export const RESCUES: readonly Rescue[] = [
  {
    number: 1,
    name: 'One column over',
    seed: 160048,
    turn: 589,
    pieces: 1,
    amount: 7,
    gaps: 248,
    held: 'S',
    stack: [24, 31, 319],
    holes: [7, 6, 8, 9, 0, 7, 8, 9, 3, 2],
    idea: 'Leave space for the next T after seven rows rise.',
  },
  {
    number: 2,
    name: 'Make way',
    seed: 277358,
    turn: 70,
    pieces: 1,
    amount: 5,
    gaps: 21,
    held: 'I',
    stack: [256, 892],
    holes: [4, 3, 0, 0, 7, 6, 0, 5, 9, 0, 0, 7, 0],
    idea: "You don't have to clear a row. Leave the middle open for the next piece.",
  },
  {
    number: 3,
    name: 'The spare key',
    seed: 277641,
    turn: 36,
    pieces: 1,
    amount: 7,
    gaps: 14,
    held: 'J',
    stack: [767],
    holes: [8, 3, 6, 9, 1, 6, 9, 5, 4, 4, 6, 6, 6],
    idea: 'A piece in reserve fits the far edge and clears two rows.',
  },
  {
    number: 4,
    name: 'Under the lip',
    seed: 277135,
    turn: 33,
    pieces: 1,
    amount: 7,
    gaps: 13,
    held: 'Z',
    stack: [256, 799, 383],
    holes: [2, 2, 8, 0, 4, 6, 0, 6, 0, 3, 8],
    idea: 'Drop to the ledge without locking. Slide under the overhang.',
  },
  {
    number: 5,
    name: 'Change direction',
    seed: 277411,
    turn: 68,
    pieces: 1,
    amount: 7,
    gaps: 23,
    held: 'I',
    stack: [112, 112, 1015, 1015],
    holes: [0, 7, 9, 9, 9, 3, 2, 2, 1],
    idea: 'Try turning a piece after it reaches the stack.',
  },
  {
    number: 6,
    name: 'The twist',
    seed: 277714,
    turn: 342,
    pieces: 1,
    amount: 6,
    gaps: 135,
    held: 'O',
    stack: [500, 1020, 1016],
    holes: [1, 0, 9, 8, 3, 3, 1, 2, 9, 6, 1, 6],
    idea: 'The T fits by the wall. Find its last rotation.',
  },
  {
    number: 7,
    name: 'Five in two',
    seed: 277010,
    turn: 306,
    pieces: 2,
    amount: 5,
    gaps: 127,
    held: 'Z',
    stack: [96, 127],
    holes: [8, 4, 4, 4, 1, 6, 0, 2, 6, 2, 2, 1, 9, 4, 5, 5],
    idea: 'Can you clear five lines in just two placements?',
  },
  {
    number: 8,
    name: 'Save the I',
    seed: 277307,
    turn: 112,
    pieces: 2,
    amount: 6,
    gaps: 43,
    held: 'O',
    stack: [64, 1000, 1016],
    holes: [2, 5, 3, 2, 3, 7, 5, 1, 6, 3, 1, 0, 5],
    idea: 'Keep a channel open for the long piece.',
  },
  {
    number: 9,
    name: 'Two trades',
    seed: 277027,
    turn: 206,
    pieces: 2,
    amount: 7,
    gaps: 86,
    held: 'S',
    stack: [512, 535],
    holes: [6, 7, 7, 6, 7, 2, 5, 2, 8, 4, 3, 7],
    idea: 'Hold opens up again after each lock.',
  },
  {
    number: 10,
    name: 'The side door',
    seed: 277028,
    turn: 42,
    pieces: 2,
    amount: 3,
    gaps: 20,
    held: 'S',
    stack: [768, 831, 1021, 1015],
    holes: [7, 7, 4, 2, 4, 8, 8, 5, 2, 6, 3, 6, 8, 5],
    idea: 'Try the right side first. Check your hold on the next turn.',
  },
  {
    number: 11,
    name: 'Turnaround',
    seed: 277808,
    turn: 26,
    pieces: 2,
    amount: 7,
    gaps: 12,
    held: 'S',
    stack: [3, 799, 1022],
    holes: [8, 3, 0, 1, 9, 5, 7, 2, 3, 5],
    idea: 'Leave the T enough room to turn near the floor.',
  },
  {
    number: 12,
    name: 'Double tuck',
    seed: 277015,
    turn: 124,
    pieces: 2,
    amount: 4,
    gaps: 25,
    held: 'O',
    stack: [850, 1011, 891],
    holes: [1, 9, 2, 3, 3, 8, 4, 7, 1, 5, 7, 0, 6, 0],
    idea: 'Both pieces can still move after they touch down.',
  },
  // Each of these waves leaves one surviving footprint.
  {
    number: 13,
    name: 'The last column',
    seed: ONLY_MOVE_SEED,
    pieces: 1,
    amount: 5,
    held: 'T',
    queue: 'IZJTLI',
    garbage: 11,
    rows: [280, 280, 509, 511, 1021, 959, 1019, 1022, 767, 767, 1007, 1021, 1015, 991, 767],
    idea: 'Look for a gap that lines up with a side wall.',
  },
  {
    number: 14,
    name: 'Same six pieces',
    seed: 550012,
    pieces: 1,
    amount: 5,
    held: 'J',
    queue: 'IZJTLI',
    garbage: 14,
    rows: [512, 930, 1022, 1007, 511, 1021, 959, 1019, 1022, 767, 767, 1007, 1021, 1015, 991, 767],
    idea: 'The queue is the same as in puzzle 13. Check what changed in hold.',
  },
  {
    number: 15,
    name: 'High water',
    seed: 614696,
    pieces: 1,
    amount: 6,
    held: 'L',
    queue: 'ZJZJTI',
    garbage: 12,
    rows: [512, 560, 568, 767, 1022, 895, 767, 1007, 991, 1007, 1021, 767, 1007, 1021, 895],
    idea: 'Take the L to the wall before turning it.',
  },
  {
    number: 16,
    name: 'Two landings',
    seed: 460012,
    pieces: 1,
    amount: 7,
    held: 'T',
    queue: 'ISOZTL',
    garbage: 11,
    rows: [2, 835, 1009, 1019, 895, 1015, 1022, 1007, 511, 1021, 959, 1019, 1022, 767, 767],
    idea: 'The T can touch down twice. Turn it at each stop.',
  },
];

export function rescueFor(seed: number): Rescue {
  return RESCUES.find((p) => p.seed === seed) ?? RESCUES[0];
}
