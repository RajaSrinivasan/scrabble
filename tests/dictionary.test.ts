import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDictionary, formableWords } from "../src/engine/dictionary";
import { signature } from "../src/engine/letters";

describe("bundled dictionary", () => {
  const dict = buildDictionary(readFileSync("public/dictionary.txt", "utf8").split(/\n/));

  it("indexes the ENABLE list and rejects a non-word from the note", () => {
    expect(dict.size).toBeGreaterThan(170_000);
    expect(dict.has("HELLO")).toBe(true);
    expect(dict.has("QI")).toBe(true);
    expect(dict.has("TRAPEZOID")).toBe(true);
    expect(dict.has("TRAPZOID")).toBe(false);
    expect(dict.has("AA")).toBe(true);
  });

  it("groups the Wordgames anagrams under one signature", () => {
    const sig = signature("CRPEI");
    expect(sig).toBe("4089745");
    const bucket = dict.bySignature.get(sig) ?? [];
    for (const word of ["CREEPIE", "CREEPIER", "PRECIPICE", "PRICE", "RECIPE", "PIERCE"]) {
      expect(bucket).toContain(word);
    }
    const formable = formableWords(dict, ["C", "R", "P", "E", "I"]);
    expect(formable).toContain("CREEPIE");
    expect(formable).toContain("PIE");
    expect(formable).not.toContain("AT");
    expect(formable).not.toContain("TRAP");
  });
});
