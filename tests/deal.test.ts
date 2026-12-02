import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { acceptHand, chooseHand, dealHand, drawSeven, makeBag, mulberry32 } from "../src/engine/deal";
import { buildDictionary, formableCount } from "../src/engine/dictionary";
import { COUNT, vowelCount } from "../src/engine/letters";

const tiny = buildDictionary(["AT", "ATE", "EAT", "TEA", "BE"]);

describe("dealing", () => {
  it("builds a 98-tile bag with Scrabble counts and no blanks", () => {
    const bag = makeBag();
    expect(bag).toHaveLength(98);
    expect(Object.values(COUNT).reduce((sum, count) => sum + count, 0)).toBe(98);
    expect(bag.includes("?")).toBe(false);
    for (const [letter, count] of Object.entries(COUNT)) {
      expect(bag.filter((tile) => tile === letter)).toHaveLength(count);
    }
  });

  it("draws seven tiles without replacement, weighted like the bag", () => {
    const rng = mulberry32(1);
    const hands = Array.from({ length: 2000 }, () => drawSeven(rng));
    for (const hand of hands) {
      expect(hand).toHaveLength(7);
      expect(hand.every((letter) => letter >= "A" && letter <= "Z")).toBe(true);
      expect(hand.filter((letter) => letter === "Q").length).toBeLessThanOrEqual(1);
      expect(hand.filter((letter) => letter === "Z").length).toBeLessThanOrEqual(1);
    }
    const again = Array.from({ length: 2000 }, () => 0);
    void again;
    const counts: Record<string, number> = {};
    for (const hand of hands) {
      for (const letter of hand) counts[letter] = (counts[letter] ?? 0) + 1;
    }
    expect(counts.E).toBeGreaterThan(counts.Q * 6);
    expect(counts.A).toBeGreaterThan(counts.Z * 3);
    expect(counts.E).toBeGreaterThan(counts.X * 4);
  });

  it("re-deals vowel-heavy hands and hands that spell too little", () => {
    const vowels = acceptHand(["A", "A", "A", "A", "E", "E", "I"], tiny);
    expect(vowels.ok).toBe(false);
    if (!vowels.ok) expect(vowels.reason).toBe("vowels");

    const chosen = chooseHand(
      [
        ["A", "A", "A", "A", "E", "E", "I"],
        ["B", "C", "D", "F", "G", "H", "J"],
        ["A", "T", "E", "B", "C", "D", "F"],
      ],
      tiny,
      { minWords: 4 },
    );
    expect(chosen.tries).toBe(3);
    expect(chosen.hand).toEqual(["A", "T", "E", "B", "C", "D", "F"]);
    expect(vowelCount(chosen.hand)).toBeLessThanOrEqual(3);
    expect(formableCount(tiny, chosen.hand)).toBeGreaterThanOrEqual(4);
  });

  it("keeps the best hand when every candidate is rejected", () => {
    const chosen = chooseHand(
      [
        ["A", "A", "A", "A", "E", "E", "I"],
        ["B", "C", "D", "F", "G", "H", "J"],
      ],
      tiny,
      { minWords: 25 },
    );
    expect(chosen.hand).toEqual(["B", "C", "D", "F", "G", "H", "J"]);
    expect(chosen.tries).toBe(2);
  });

  it("deals a reproducible hand from the bundled word list", () => {
    const text = readFileSync("public/dictionary.txt", "utf8");
    const dict = buildDictionary(text.split(/\n/));
    const first = dealHand(dict, mulberry32(42));
    const second = dealHand(dict, mulberry32(42));
    expect(second).toEqual(first);
    expect(first).toHaveLength(7);
    expect(vowelCount(first)).toBeLessThanOrEqual(3);
    expect(formableCount(dict, first)).toBeGreaterThanOrEqual(25);
  });
});
