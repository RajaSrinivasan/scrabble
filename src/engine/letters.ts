/** Standard Scrabble letter values. Blanks are not used; see README. */
export const VALUE: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

/**
 * Standard Scrabble tile counts, without the two blanks.
 * Relative frequencies match the 100-tile bag (A:E is still 9:12).
 */
export const COUNT: Record<string, number> = {
  A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4, M: 2,
  N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1,
};

/** Primes from the Wordgames note, one per letter, used as anagram signatures. */
export const PRIMES: Record<string, bigint> = {
  A: 2n, B: 3n, C: 5n, D: 7n, E: 11n, F: 13n, G: 17n, H: 19n, I: 23n, J: 29n,
  K: 31n, L: 37n, M: 41n, N: 43n, O: 47n, P: 53n, Q: 59n, R: 61n, S: 67n, T: 71n,
  U: 73n, V: 79n, W: 83n, X: 89n, Y: 97n, Z: 101n,
};

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Vowels the dealer counts. Y is a consonant, matching the Wordgames examples. */
export const VOWELS = new Set(["A", "E", "I", "O", "U"]);

export function isLetter(value: string): boolean {
  return value.length === 1 && value >= "A" && value <= "Z";
}

export function letterValue(letter: string): number {
  return VALUE[letter] ?? 0;
}

export function faceScore(word: string): number {
  let sum = 0;
  for (const ch of word) sum += letterValue(ch);
  return sum;
}

export function vowelCount(letters: readonly string[]): number {
  let n = 0;
  for (const letter of letters) if (VOWELS.has(letter)) n++;
  return n;
}

/**
 * Product of the primes of the distinct letters in a word.
 * CREEPIE and PRICE both sign as 4089745, as in the Wordgames note.
 * Repeated letters do not change the signature: a held letter may be reused.
 */
export function signature(word: string): string {
  let seen = 0;
  let sig = 1n;
  for (const ch of word) {
    const bit = ch.charCodeAt(0) - 65;
    if (bit < 0 || bit > 25) continue;
    if (seen & (1 << bit)) continue;
    seen |= 1 << bit;
    sig *= PRIMES[ch];
  }
  return sig.toString();
}
