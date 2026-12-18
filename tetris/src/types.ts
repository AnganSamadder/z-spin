import type { TETROMINOES } from './constants';

export interface HeldTetrominoState {
  typeKey: keyof typeof TETROMINOES;
}

export interface TetrominoState extends HeldTetrominoState {
  shape: number[][];
  x: number;
  y: number;
  color: number;
  rotation: number;
}
