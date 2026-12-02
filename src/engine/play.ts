import { boardIsEmpty, SIZE, type Board } from "./board";
import type { Dictionary } from "./dictionary";
import { BINGO, BINGO_TILES, scoreWord, type ScoredCell } from "./score";

export interface Placement {
  row: number;
  col: number;
  letter: string;
}

export interface ScoredWord {
  word: string;
  points: number;
}

export interface PlayOk {
  ok: true;
  points: number;
  bingo: boolean;
  words: ScoredWord[];
}

export interface PlayShapeError {
  ok: false;
  kind: "shape";
  message: string;
}

export interface PlayDictionaryError {
  ok: false;
  kind: "dictionary";
  message: string;
  /** Points the move would have scored, including a bingo, if every word were valid. */
  wouldBe: number;
  words: string[];
}

export type PlayJudgement = PlayOk | PlayShapeError | PlayDictionaryError;

function shape(message: string): PlayShapeError {
  return { ok: false, kind: "shape", message };
}

/**
 * Check a placement and score it like Scrabble.
 * Shape problems (gaps, disconnected play, missing the star) carry no score.
 * A legal shape whose words are not all in the dictionary reports `wouldBe`
 * so the game can charge the optional penalty.
 */
export function judgePlay(board: Board, pending: readonly Placement[], dict: Dictionary): PlayJudgement {
  if (pending.length === 0) return shape("Place at least one letter.");

  const pendingMap = new Map<string, string>();
  for (const tile of pending) {
    if (tile.row < 0 || tile.col < 0 || tile.row >= SIZE || tile.col >= SIZE) {
      return shape("That square is off the board.");
    }
    if (!/^[A-Z]$/.test(tile.letter)) return shape("Use letters A to Z.");
    const key = `${tile.row},${tile.col}`;
    if (pendingMap.has(key)) return shape("One letter per square.");
    if (board[tile.row][tile.col]) return shape("That square is already taken.");
    pendingMap.set(key, tile.letter);
  }

  const sameRow = pending.every((tile) => tile.row === pending[0].row);
  const sameCol = pending.every((tile) => tile.col === pending[0].col);
  if (pending.length > 1 && !sameRow && !sameCol) {
    return shape("Place letters in a single row or column.");
  }

  const letterAt = (row: number, col: number): string | null => {
    if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) return null;
    const placed = pendingMap.get(`${row},${col}`);
    if (placed) return placed;
    return board[row][col]?.letter ?? null;
  };

  if (pending.length > 1 && sameRow) {
    const row = pending[0].row;
    const cols = pending.map((tile) => tile.col);
    for (let col = Math.min(...cols); col <= Math.max(...cols); col++) {
      if (!letterAt(row, col)) return shape("Fill the gaps so the word is continuous.");
    }
  }
  if (pending.length > 1 && sameCol && !sameRow) {
    const col = pending[0].col;
    const rows = pending.map((tile) => tile.row);
    for (let row = Math.min(...rows); row <= Math.max(...rows); row++) {
      if (!letterAt(row, col)) return shape("Fill the gaps so the word is continuous.");
    }
  }

  const firstMove = boardIsEmpty(board);
  if (firstMove) {
    if (!pending.some((tile) => tile.row === 7 && tile.col === 7)) {
      return shape("The first word must cover the center star.");
    }
  } else {
    const touches = pending.some((tile) =>
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dr, dc]) => board[tile.row + dr]?.[tile.col + dc]),
    );
    if (!touches) return shape("Connect your word to a word already on the board.");
  }

  const gather = (row: number, col: number, dr: number, dc: number): ScoredCell[] => {
    let r = row;
    let c = col;
    while (letterAt(r - dr, c - dc)) {
      r -= dr;
      c -= dc;
    }
    const cells: ScoredCell[] = [];
    while (letterAt(r, c)) {
      cells.push({
        row: r,
        col: c,
        letter: letterAt(r, c)!,
        isNew: pendingMap.has(`${r},${c}`),
      });
      r += dr;
      c += dc;
    }
    return cells;
  };

  const words: ScoredCell[][] = [];
  if (pending.length === 1 || (sameRow && sameCol)) {
    const horizontal = gather(pending[0].row, pending[0].col, 0, 1);
    const vertical = gather(pending[0].row, pending[0].col, 1, 0);
    if (horizontal.length >= 2) words.push(horizontal);
    if (vertical.length >= 2) words.push(vertical);
  } else if (sameRow) {
    words.push(gather(pending[0].row, pending[0].col, 0, 1));
    for (const tile of [...pending].sort((a, b) => a.col - b.col)) {
      const cross = gather(tile.row, tile.col, 1, 0);
      if (cross.length >= 2) words.push(cross);
    }
  } else {
    words.push(gather(pending[0].row, pending[0].col, 1, 0));
    for (const tile of [...pending].sort((a, b) => a.row - b.row)) {
      const cross = gather(tile.row, tile.col, 0, 1);
      if (cross.length >= 2) words.push(cross);
    }
  }

  if (words.length === 0 || words.some((word) => word.length < 2)) {
    return shape("Words must be at least 2 letters.");
  }

  const scored = words.map((cells) => ({
    word: cells.map((cell) => cell.letter).join(""),
    points: scoreWord(cells),
  }));
  const bingo = pending.length >= BINGO_TILES;
  const points = scored.reduce((sum, word) => sum + word.points, 0) + (bingo ? BINGO : 0);
  const missing = scored.filter((word) => !dict.has(word.word));
  if (missing.length > 0) {
    const list = missing.map((word) => word.word).join(", ");
    return {
      ok: false,
      kind: "dictionary",
      message: `Not in the dictionary: ${list}.`,
      wouldBe: points,
      words: missing.map((word) => word.word),
    };
  }
  return { ok: true, points, bingo, words: scored };
}
