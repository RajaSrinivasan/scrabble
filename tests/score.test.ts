import { describe, expect, it } from "vitest";
import { faceScore, signature } from "../src/engine/letters";
import { scoreWord, type ScoredCell } from "../src/engine/score";

function cell(letter: string, row: number, col: number, isNew: boolean): ScoredCell {
  return { letter, row, col, isNew };
}

describe("letter faces", () => {
  it("matches the Wordgames note for CREEPIE and TRAP", () => {
    expect(faceScore("CREEPIE")).toBe(11);
    expect(faceScore("TRAP")).toBe(6);
    expect(signature("CREEPIE")).toBe("4089745");
    expect(signature("PRICE")).toBe("4089745");
    expect(signature("PRECIPICE")).toBe("4089745");
    expect(signature("TRAP")).toBe("459086");
    expect(signature("TARP")).toBe(signature("TRAP"));
  });
});

describe("scoreWord", () => {
  it("doubles a new letter on DL and triples one on TL", () => {
    expect(scoreWord([cell("H", 7, 3, true), cell("E", 7, 4, true)])).toBe(9);
    expect(scoreWord([cell("Q", 1, 5, true)])).toBe(30);
  });

  it("applies word premiums only on newly covered squares", () => {
    expect(scoreWord([cell("A", 7, 7, true), cell("T", 7, 8, true)])).toBe(4);
    expect(scoreWord([cell("Z", 0, 0, true), cell("A", 0, 1, true)])).toBe(33);
    expect(scoreWord([cell("Z", 0, 0, false), cell("A", 0, 1, true)])).toBe(11);
    expect(scoreWord([cell("A", 7, 7, false), cell("H", 8, 7, true)])).toBe(5);
  });

  it("multiplies double-word squares together", () => {
    expect(scoreWord([cell("A", 4, 4, true), cell("A", 4, 10, true)])).toBe(8);
  });
});
