import { premium } from "./board";
import { letterValue } from "./letters";

/** Bingo when a turn places this many tiles (or more — the rack is not consumed). */
export const BINGO_TILES = 7;
export const BINGO = 50;

export interface ScoredCell {
  letter: string;
  row: number;
  col: number;
  /** Premiums apply only to squares newly covered this turn. */
  isNew: boolean;
}

/**
 * Scrabble score of one word.
 * Letter premiums (DL/TL) and word premiums (DW/TW, including the center star)
 * apply only when `isNew` is set. Several word premiums multiply together.
 */
export function scoreWord(cells: readonly ScoredCell[]): number {
  let sum = 0;
  let wordMultiplier = 1;
  for (const cell of cells) {
    let value = letterValue(cell.letter);
    if (cell.isNew) {
      const kind = premium(cell.row, cell.col);
      if (kind === "DL") value *= 2;
      else if (kind === "TL") value *= 3;
      else if (kind === "DW") wordMultiplier *= 2;
      else if (kind === "TW") wordMultiplier *= 3;
    }
    sum += value;
  }
  return sum * wordMultiplier;
}
