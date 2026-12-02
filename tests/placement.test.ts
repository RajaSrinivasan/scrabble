import { describe, expect, it } from "vitest";
import { emptyBoard, isCenter, premium, SIZE, type Board } from "../src/engine/board";
import { buildDictionary, type Dictionary } from "../src/engine/dictionary";
import { judgePlay, type Placement } from "../src/engine/play";

const dict: Dictionary = buildDictionary(["AT", "AH", "HO", "TO", "HELLO", "AAAAAAA", "AAAAAAAA", "AAAAAA"]);

function boardWith(entries: [number, number, string][]): Board {
  const board = emptyBoard();
  for (const [row, col, letter] of entries) board[row][col] = { letter, player: 0 };
  return board;
}

function tiles(entries: [number, number, string][]): Placement[] {
  return entries.map(([row, col, letter]) => ({ row, col, letter }));
}

describe("premium map", () => {
  it("has the standard counts and a center star", () => {
    const counts = { DL: 0, TL: 0, DW: 0, TW: 0, plain: 0 };
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const kind = premium(row, col);
        if (kind) counts[kind] += 1;
        else counts.plain += 1;
      }
    }
    expect(counts).toEqual({ DL: 24, TL: 12, DW: 17, TW: 8, plain: 15 * 15 - 24 - 12 - 17 - 8 });
    expect(isCenter(7, 7)).toBe(true);
    expect(premium(7, 7)).toBe("DW");
    expect(premium(0, 0)).toBe("TW");
    expect(premium(7, 3)).toBe("DL");
    expect(premium(1, 5)).toBe("TL");
    expect(premium(8, 8)).toBe("DL");
  });
});

describe("placement", () => {
  it("scores the opening word through the center star", () => {
    const play = judgePlay(emptyBoard(), tiles([[7, 7, "A"], [7, 8, "T"]]), dict);
    expect(play.ok).toBe(true);
    if (play.ok) {
      expect(play.words).toEqual([{ word: "AT", points: 4 }]);
      expect(play.bingo).toBe(false);
      expect(play.points).toBe(4);
    }
  });

  it("scores a vertical opening word", () => {
    const play = judgePlay(emptyBoard(), tiles([[6, 7, "A"], [7, 7, "T"]]), dict);
    expect(play.ok).toBe(true);
    if (play.ok) expect(play.points).toBe(4);
  });

  it("scores HELLO with a double letter and the star", () => {
    const play = judgePlay(
      emptyBoard(),
      tiles([
        [7, 3, "H"],
        [7, 4, "E"],
        [7, 5, "L"],
        [7, 6, "L"],
        [7, 7, "O"],
      ]),
      dict,
    );
    expect(play.ok).toBe(true);
    if (play.ok) {
      expect(play.words[0]).toEqual({ word: "HELLO", points: 24 });
      expect(play.points).toBe(24);
    }
  });

  it("scores the main word and both cross-words, premiums only on new squares", () => {
    const board = boardWith([
      [7, 7, "A"],
      [7, 8, "T"],
    ]);
    const play = judgePlay(board, tiles([[8, 7, "H"], [8, 8, "O"]]), dict);
    expect(play.ok).toBe(true);
    if (play.ok) {
      expect(play.words).toEqual([
        { word: "HO", points: 6 },
        { word: "AH", points: 5 },
        { word: "TO", points: 3 },
      ]);
      expect(play.points).toBe(14);
    }
  });

  it("adds the 50-point bonus once when 7 or more tiles are placed", () => {
    const seven = judgePlay(
      emptyBoard(),
      tiles([4, 5, 6, 7, 8, 9, 10].map((col) => [7, col, "A"])),
      dict,
    );
    expect(seven.ok).toBe(true);
    if (seven.ok) {
      expect(seven.bingo).toBe(true);
      expect(seven.points).toBe(64);
    }

    const eight = judgePlay(
      emptyBoard(),
      tiles([3, 4, 5, 6, 7, 8, 9, 10].map((col) => [7, col, "A"])),
      dict,
    );
    expect(eight.ok).toBe(true);
    if (eight.ok) expect(eight.points).toBe(68);

    const six = judgePlay(
      emptyBoard(),
      tiles([5, 6, 7, 8, 9, 10].map((col) => [7, col, "A"])),
      dict,
    );
    expect(six.ok).toBe(true);
    if (six.ok) {
      expect(six.bingo).toBe(false);
      expect(six.points).toBe(12);
    }
  });

  it("rejects an opening play that misses the star, a gap, a diagonal, and a one-letter word", () => {
    const off = judgePlay(emptyBoard(), tiles([[0, 0, "A"], [0, 1, "T"]]), dict);
    expect(off.ok).toBe(false);
    if (!off.ok) expect(off.kind).toBe("shape");

    const gap = judgePlay(emptyBoard(), tiles([[7, 7, "A"], [7, 9, "T"]]), dict);
    expect(gap.ok).toBe(false);
    if (!gap.ok && gap.kind === "shape") expect(gap.message).toMatch(/gaps/i);

    const diagonal = judgePlay(emptyBoard(), tiles([[7, 7, "A"], [8, 8, "T"]]), dict);
    expect(diagonal.ok).toBe(false);
    if (!diagonal.ok && diagonal.kind === "shape") expect(diagonal.message).toMatch(/row or column/i);

    const one = judgePlay(emptyBoard(), tiles([[7, 7, "A"]]), dict);
    expect(one.ok).toBe(false);
    if (!one.ok && one.kind === "shape") expect(one.message).toMatch(/2 letters/);
  });

  it("rejects a disconnected play and an unknown word, and reports the would-be score", () => {
    const board = boardWith([
      [7, 7, "A"],
      [7, 8, "T"],
    ]);
    const disconnected = judgePlay(board, tiles([[0, 0, "H"], [0, 1, "O"]]), dict);
    expect(disconnected.ok).toBe(false);
    if (!disconnected.ok) expect(disconnected.kind).toBe("shape");

    const unknown = judgePlay(emptyBoard(), tiles([[7, 7, "Q"], [7, 8, "Z"]]), dict);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok && unknown.kind === "dictionary") {
      expect(unknown.words).toEqual(["QZ"]);
      expect(unknown.wouldBe).toBe(40);
    }
  });

  it("rejects a play when a cross-word is missing from the dictionary", () => {
    const board = boardWith([
      [7, 7, "A"],
      [7, 8, "T"],
    ]);
    const play = judgePlay(board, tiles([[8, 7, "H"], [8, 8, "Z"]]), buildDictionary(["AT", "HZ", "AH"]));
    expect(play.ok).toBe(false);
    if (!play.ok && play.kind === "dictionary") expect(play.words).toContain("TZ");
  });
});
