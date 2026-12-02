import { PRIMES, signature } from "./letters";

export interface Dictionary {
  size: number;
  has(word: string): boolean;
  /** Signature (decimal prime product) → words that use exactly that set of letters. */
  bySignature: ReadonlyMap<string, readonly string[]>;
}

/**
 * Build a Set for word checks and a signature map for anagram lookup.
 * Words are uppercase A–Z, length at least 2. The UI loads this lazily;
 * callers can also build a small dictionary for tests.
 */
export function buildDictionary(words: Iterable<string>): Dictionary {
  const set = new Set<string>();
  const bySignature = new Map<string, string[]>();
  for (const raw of words) {
    const word = raw.trim().toUpperCase();
    if (!/^[A-Z]{2,}$/.test(word) || set.has(word)) continue;
    set.add(word);
    const sig = signature(word);
    const list = bySignature.get(sig);
    if (list) list.push(word);
    else bySignature.set(sig, [word]);
  }
  for (const list of bySignature.values()) list.sort();
  return {
    size: set.size,
    has: (word: string) => set.has(word.toUpperCase()),
    bySignature,
  };
}

/** Every non-empty subset signature of the distinct letters in `letters`. */
export function subsetSignatures(letters: readonly string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const letter of letters) {
    if (letter >= "A" && letter <= "Z" && !seen.has(letter)) {
      seen.add(letter);
      unique.push(letter);
    }
  }
  if (unique.length > 20) {
    throw new Error("Too many distinct letters to enumerate signatures");
  }
  const sigs: string[] = [];
  const n = unique.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let sig = 1n;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) sig *= PRIMES[unique[i]];
    }
    sigs.push(sig.toString());
  }
  return sigs;
}

/** Dictionary words spellable from these letters, repeating a held letter freely. */
export function formableWords(dict: Dictionary, letters: readonly string[]): string[] {
  const words: string[] = [];
  for (const sig of subsetSignatures(letters)) {
    const list = dict.bySignature.get(sig);
    if (list) words.push(...list);
  }
  return words;
}

export function formableCount(dict: Dictionary, letters: readonly string[]): number {
  let count = 0;
  for (const sig of subsetSignatures(letters)) {
    count += dict.bySignature.get(sig)?.length ?? 0;
  }
  return count;
}

let pending: Promise<Dictionary> | null = null;

/** Fetch, index, and memoize the bundled word list. A failed fetch can be retried. */
export function loadDictionary(url?: string): Promise<Dictionary> {
  if (!pending) {
    const href = url ?? `${import.meta.env.BASE_URL}dictionary.txt`;
    pending = fetch(href)
      .then((res) => {
        if (!res.ok) throw new Error(`Word list failed to load (${res.status}).`);
        return res.text();
      })
      .then((text) => buildDictionary(text.split(/\r?\n/)))
      .catch((error: unknown) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}
