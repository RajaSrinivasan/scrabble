import { formableCount, type Dictionary } from "./dictionary";
import { COUNT, vowelCount } from "./letters";

/** Re-deal a hand that can spell fewer dictionary words than this. */
export const MIN_WORDS = 25;
/** Re-deal when a hand has more vowels than this (A, E, I, O, U). */
export const MAX_VOWELS = 3;
export const MAX_DEAL_TRIES = 40;

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeBag(): string[] {
  const bag: string[] = [];
  for (const [letter, count] of Object.entries(COUNT)) {
    for (let i = 0; i < count; i++) bag.push(letter);
  }
  return bag;
}

/**
 * Seven tiles drawn without replacement, each physical tile equally likely.
 * This is only the dealt half of a hand. The vowel and word-count re-deal
 * looks at these seven, not at the five letters the player chooses later.
 */
export function drawSeven(rng: Rng): string[] {
  const bag = makeBag();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = bag[i];
    bag[i] = bag[j];
    bag[j] = swap;
  }
  return bag.slice(0, 7);
}

export interface AcceptOptions {
  minWords?: number;
  maxVowels?: number;
}

export type HandVerdict =
  | { ok: true; vowels: number; words: number }
  | { ok: false; reason: "vowels" | "words"; vowels: number; words: number };

/** Vowels are checked first. Word count uses signature subsets (letters may repeat). */
export function acceptHand(
  hand: readonly string[],
  dict: Dictionary,
  options: AcceptOptions = {},
): HandVerdict {
  const maxVowels = options.maxVowels ?? MAX_VOWELS;
  const minWords = options.minWords ?? MIN_WORDS;
  const vowels = vowelCount(hand);
  if (vowels > maxVowels) {
    return { ok: false, reason: "vowels", vowels, words: 0 };
  }
  const words = formableCount(dict, hand);
  if (words < minWords) return { ok: false, reason: "words", vowels, words };
  return { ok: true, vowels, words };
}

export interface ChosenHand {
  hand: string[];
  tries: number;
}

/**
 * Walk candidate hands with the house rules.
 * Stops at the first acceptable hand. If none qualify, keeps the best:
 * a hand within the vowel cap and, among those, the most spellable words.
 */
export function chooseHand(
  candidates: readonly (readonly string[])[],
  dict: Dictionary,
  options: AcceptOptions = {},
): ChosenHand {
  const maxVowels = options.maxVowels ?? MAX_VOWELS;
  let best: { hand: string[]; vowels: number; words: number } | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const hand = [...candidates[i]];
    const verdict = acceptHand(hand, dict, options);
    if (verdict.ok) return { hand, tries: i + 1 };
    if (
      !best ||
      (best.vowels > maxVowels && verdict.vowels <= maxVowels) ||
      (verdict.vowels <= maxVowels && best.vowels <= maxVowels && verdict.words > best.words) ||
      (verdict.vowels > maxVowels && best.vowels > maxVowels && verdict.vowels < best.vowels)
    ) {
      best = { hand, vowels: verdict.vowels, words: verdict.words };
    }
  }
  if (!best) throw new Error("No candidate hands");
  return { hand: best.hand, tries: candidates.length };
}

export function dealHand(dict: Dictionary, rng: Rng, options: AcceptOptions = {}): string[] {
  const maxTries = MAX_DEAL_TRIES;
  const candidates: string[][] = [];
  for (let i = 0; i < maxTries; i++) candidates.push(drawSeven(rng));
  return chooseHand(candidates, dict, options).hand;
}
