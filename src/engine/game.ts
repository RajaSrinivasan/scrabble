import { emptyBoard, type Board } from "./board";
import { dealHand, mulberry32 } from "./deal";
import type { Dictionary } from "./dictionary";
import { isLetter } from "./letters";
import { judgePlay, type Placement, type ScoredWord } from "./play";

/**
 * Pure game engine. `GameState` and `Action` are plain JSON so a later
 * server can forward the same actions between phones. This module does not
 * touch the network, the DOM, or the clock. Dealing is fixed by `seed`.
 */

/** Letters drawn from the bag. The vowel and word-count re-deal applies only to these. */
export const DEALT_COUNT = 7;
/** Letters the player picks. They are not re-dealt. A hand is dealt plus chosen. */
export const CHOSEN_COUNT = 5;

export interface Player {
  name: string;
  /** Seven letters drawn from the weighted bag. Fixed for the game. */
  dealt: string[];
  /** Five letters the player chose. Null until they confirm. */
  chosen: string[] | null;
  score: number;
}

export interface LogEntry {
  player: number;
  points: number;
  words: ScoredWord[];
  bingo: boolean;
  penalty: boolean;
  pass: boolean;
}

export type Phase = "choose" | "handoff" | "play" | "ended";

export interface GameState {
  version: 1;
  players: Player[];
  current: number;
  phase: Phase;
  /** Set while `phase` is `handoff`: the next screen is letter-picking or a turn. */
  handoff: "choose" | "play" | null;
  board: Board;
  pending: Placement[];
  penalty: boolean;
  seed: number;
  note: string;
  /** Squares covered by the last accepted play, for a short highlight. */
  lastCells: { row: number; col: number }[];
  log: LogEntry[];
  turn: number;
}

export type Action =
  | { type: "start"; names: string[]; penalty: boolean; seed: number }
  | { type: "confirmLetters"; letters: string[] }
  | { type: "acknowledge" }
  | { type: "place"; row: number; col: number; letter: string }
  | { type: "lift"; row: number; col: number }
  | { type: "undo" }
  | { type: "submit" }
  | { type: "pass" }
  | { type: "end" };

export interface ApplyResult {
  state: GameState | null;
  rejected?: string;
}

export function playerLetters(player: Player): string[] {
  return player.chosen ? [...player.dealt, ...player.chosen] : [...player.dealt];
}

export function letterSet(player: Player): Set<string> {
  return new Set(playerLetters(player));
}

function reject(state: GameState | null, rejected: string): ApplyResult {
  return { state, rejected };
}

function fresh(state: GameState): GameState {
  return structuredClone(state);
}

function advanceAfterChoice(state: GameState): void {
  const count = state.players.length;
  if (state.current < count - 1) {
    state.current += 1;
    state.phase = "handoff";
    state.handoff = "choose";
    state.note = `Pass the device to ${state.players[state.current].name}.`;
    return;
  }
  state.current = 0;
  if (count === 1) {
    state.phase = "play";
    state.handoff = null;
    state.note = "Cover the center star. Any letter you hold can be used again.";
    return;
  }
  state.phase = "handoff";
  state.handoff = "play";
  state.note = `Pass the device to ${state.players[0].name} to start.`;
}

function advanceTurn(state: GameState, note: string): void {
  state.note = note;
  state.pending = [];
  state.turn += 1;
  if (state.players.length === 1) {
    state.phase = "play";
    state.handoff = null;
    return;
  }
  state.current = (state.current + 1) % state.players.length;
  state.phase = "handoff";
  state.handoff = "play";
}

function formatPlay(words: ScoredWord[], bingo: boolean, points: number): string {
  const parts = words.map((word) => `${word.word} ${word.points}`);
  if (bingo) parts.push("bingo 50");
  return `${parts.join(" + ")} = ${points}`;
}

function start(action: Extract<Action, { type: "start" }>, dict: Dictionary): ApplyResult {
  const names = action.names.map((name) => name.trim()).filter((name) => name.length > 0);
  if (names.length < 1) return reject(null, "Add at least one player.");
  const rng = mulberry32(action.seed);
  const players: Player[] = names.map((name) => ({
    name,
    dealt: dealHand(dict, rng),
    chosen: null,
    score: 0,
  }));
  const state: GameState = {
    version: 1,
    players,
    current: 0,
    phase: "choose",
    handoff: null,
    board: emptyBoard(),
    pending: [],
    penalty: action.penalty,
    seed: action.seed >>> 0,
    note: `${players[0].name}, pick ${CHOSEN_COUNT} more letters. Your dealt tiles stay as they are.`,
    lastCells: [],
    log: [],
    turn: 1,
  };
  return { state };
}

/**
 * Apply one serializable action.
 * On a rejected action the returned state is the same object (nothing changed).
 * A wrong-word penalty is not a rejection: the score changes and the tiles come off.
 */
export function apply(state: GameState | null, action: Action, dict: Dictionary): ApplyResult {
  if (action.type === "start") {
    if (state) return reject(state, "A game is already going.");
    return start(action, dict);
  }
  if (!state) return reject(null, "No game.");
  if (state.phase === "ended") return reject(state, "The game is over.");

  switch (action.type) {
    case "confirmLetters": {
      if (state.phase !== "choose") return reject(state, "Letters are already chosen.");
      const letters = action.letters.map((letter) => letter.toUpperCase());
      if (letters.length !== CHOSEN_COUNT || letters.some((letter) => !isLetter(letter))) {
        return reject(state, `Choose exactly ${CHOSEN_COUNT} letters, A to Z.`);
      }
      const next = fresh(state);
      next.players[next.current].chosen = letters;
      advanceAfterChoice(next);
      return { state: next };
    }
    case "acknowledge": {
      if (state.phase !== "handoff") return reject(state, "Nobody is waiting for the device.");
      const next = fresh(state);
      next.phase = next.handoff === "choose" ? "choose" : "play";
      next.handoff = null;
      if (next.phase === "choose") {
        next.note = `${next.players[next.current].name}, pick ${CHOSEN_COUNT} more letters.`;
      }
      return { state: next };
    }
    case "place": {
      if (state.phase !== "play") return reject(state, "It isn't time to play a word.");
      const letter = action.letter.toUpperCase();
      if (!isLetter(letter)) return reject(state, "Use letters A to Z.");
      const player = state.players[state.current];
      if (!letterSet(player).has(letter)) return reject(state, `${letter} is not one of your letters.`);
      if (action.row < 0 || action.col < 0 || action.row >= 15 || action.col >= 15) {
        return reject(state, "That square is off the board.");
      }
      if (state.board[action.row][action.col]) return reject(state, "That square is already taken.");
      const next = fresh(state);
      next.pending = next.pending.filter((tile) => tile.row !== action.row || tile.col !== action.col);
      next.pending.push({ row: action.row, col: action.col, letter });
      return { state: next };
    }
    case "lift": {
      if (state.phase !== "play") return reject(state, "It isn't time to play a word.");
      if (!state.pending.some((tile) => tile.row === action.row && tile.col === action.col)) {
        return reject(state, "That square has no uncommitted letter.");
      }
      const next = fresh(state);
      next.pending = next.pending.filter((tile) => tile.row !== action.row || tile.col !== action.col);
      return { state: next };
    }
    case "undo": {
      if (state.phase !== "play") return reject(state, "It isn't time to play a word.");
      if (state.pending.length === 0) return reject(state, "Nothing to take back.");
      const next = fresh(state);
      next.pending = [];
      next.note = "Took back the uncommitted letters.";
      return { state: next };
    }
    case "pass": {
      if (state.phase !== "play") return reject(state, "It isn't time to pass.");
      const next = fresh(state);
      const name = next.players[next.current].name;
      next.log.push({
        player: next.current,
        points: 0,
        words: [],
        bingo: false,
        penalty: false,
        pass: true,
      });
      advanceTurn(next, `${name} passed.`);
      return { state: next };
    }
    case "end": {
      const next = fresh(state);
      next.phase = "ended";
      next.handoff = null;
      next.pending = [];
      next.note = "Game over.";
      return { state: next };
    }
    case "submit": {
      if (state.phase !== "play") return reject(state, "It isn't time to play a word.");
      const player = state.players[state.current];
      for (const tile of state.pending) {
        if (!letterSet(player).has(tile.letter)) {
          return reject(state, `${tile.letter} is not one of your letters.`);
        }
      }
      const judged = judgePlay(state.board, state.pending, dict);
      if (!judged.ok && judged.kind === "shape") return reject(state, judged.message);
      if (!judged.ok && judged.kind === "dictionary") {
        if (!state.penalty) return reject(state, judged.message);
        const next = fresh(state);
        next.players[next.current].score -= judged.wouldBe;
        next.pending = [];
        next.note = `${judged.message} Penalty −${judged.wouldBe}.`;
        next.log.push({
          player: next.current,
          points: -judged.wouldBe,
          words: judged.words.map((word) => ({ word, points: 0 })),
          bingo: false,
          penalty: true,
          pass: false,
        });
        return { state: next };
      }
      if (!judged.ok) return reject(state, "That play is not allowed.");
      const next = fresh(state);
      for (const tile of next.pending) {
        next.board[tile.row][tile.col] = { letter: tile.letter, player: next.current };
      }
      next.lastCells = next.pending.map((tile) => ({ row: tile.row, col: tile.col }));
      next.players[next.current].score += judged.points;
      next.log.push({
        player: next.current,
        points: judged.points,
        words: judged.words,
        bingo: judged.bingo,
        penalty: false,
        pass: false,
      });
      const name = next.players[next.current].name;
      advanceTurn(next, `${name}: ${formatPlay(judged.words, judged.bingo, judged.points)}`);
      return { state: next };
    }
    default:
      return reject(state, "Unknown action.");
  }
}
