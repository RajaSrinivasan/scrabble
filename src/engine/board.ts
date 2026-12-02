/**
 * Standard 15×15 Scrabble premium layout.
 * T triple word, D double word, t triple letter, d double letter, * center star (double word).
 */
export const LAYOUT: readonly string[] = [
  "T..d...T...d..T",
  ".D...t...t...D.",
  "..D...d.d...D..",
  "d..D...d...D..d",
  "....D.....D....",
  ".t...t...t...t.",
  "..d...d.d...d..",
  "T..d...*...d..T",
  "..d...d.d...d..",
  ".t...t...t...t.",
  "....D.....D....",
  "d..D...d...D..d",
  "..D...d.d...D..",
  ".D...t...t...D.",
  "T..d...T...d..T",
];

export const SIZE = 15;
export const CENTER = 7;

export type Premium = "DL" | "TL" | "DW" | "TW";

if (LAYOUT.length !== SIZE || LAYOUT.some((row) => row.length !== SIZE)) {
  throw new Error("Scrabble board layout must be 15×15");
}

export function premium(row: number, col: number): Premium | null {
  const cell = LAYOUT[row]?.[col];
  if (cell === "d") return "DL";
  if (cell === "t") return "TL";
  if (cell === "D" || cell === "*") return "DW";
  if (cell === "T") return "TW";
  return null;
}

export function isCenter(row: number, col: number): boolean {
  return row === CENTER && col === CENTER;
}

export function premiumLabel(row: number, col: number): string {
  if (isCenter(row, col)) return "★";
  return premium(row, col) ?? "";
}

export interface Cell {
  letter: string;
  player: number;
}

export type Board = (Cell | null)[][];

export function emptyBoard(): Board {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null));
}

export function boardIsEmpty(board: Board): boolean {
  for (const row of board) {
    for (const cell of row) if (cell) return false;
  }
  return true;
}
