import { describe, expect, it } from "vitest";
import { apply, playerLetters, type Action, type GameState } from "../src/engine/game";
import { buildDictionary, type Dictionary } from "../src/engine/dictionary";

const dict: Dictionary = buildDictionary([
  "AT",
  "AH",
  "HO",
  "TO",
  "AAAAAAA",
  "AAAAAAAA",
  "AAAAAA",
]);

function solo(letters: string[], penalty = true, seed = 1): GameState {
  const started = apply(null, { type: "start", names: ["Ada"], penalty, seed }, dict);
  expect(started.rejected).toBeUndefined();
  const confirmed = apply(started.state, { type: "confirmLetters", letters }, dict);
  expect(confirmed.rejected).toBeUndefined();
  const state = confirmed.state!;
  expect(state.phase).toBe("play");
  return state;
}

function placeAll(state: GameState, tiles: [number, number, string][]): GameState {
  let current = state;
  for (const [row, col, letter] of tiles) {
    const placed = apply(current, { type: "place", row, col, letter }, dict);
    expect(placed.rejected, placed.rejected).toBeUndefined();
    current = placed.state!;
  }
  return current;
}

describe("game", () => {
  it("plays a scored opening and a crossing word without reusing old premiums", () => {
    let state = solo(["A", "T", "H", "O", "E"]);
    state = placeAll(state, [
      [7, 7, "A"],
      [7, 8, "T"],
    ]);
    const opening = apply(state, { type: "submit" }, dict);
    expect(opening.rejected).toBeUndefined();
    state = opening.state!;
    expect(state.players[0].score).toBe(4);
    expect(state.phase).toBe("play");
    expect(state.board[7][7]?.letter).toBe("A");

    state = placeAll(state, [
      [8, 7, "H"],
      [8, 8, "O"],
    ]);
    const cross = apply(state, { type: "submit" }, dict);
    expect(cross.rejected).toBeUndefined();
    state = cross.state!;
    expect(state.players[0].score).toBe(18);
    expect(state.log.map((entry) => entry.points)).toEqual([4, 14]);
  });

  it("fixes the hand at 7 dealt plus 5 chosen and still awards bingo for 7 tiles", () => {
    const started = apply(null, { type: "start", names: ["Ada"], penalty: true, seed: 4 }, dict);
    expect(started.state!.players[0].dealt).toHaveLength(7);
    const tooMany = apply(
      started.state,
      { type: "confirmLetters", letters: ["A", "B", "C", "D", "E", "F", "G"] },
      dict,
    );
    expect(tooMany.rejected).toMatch(/exactly 5/);
    expect(tooMany.state).toBe(started.state);

    const state = solo(["A", "B", "C", "D", "E"]);
    expect(state.players[0].chosen).toHaveLength(5);
    expect(playerLetters(state.players[0])).toHaveLength(12);
    const placed = placeAll(
      state,
      [4, 5, 6, 7, 8, 9, 10].map((col) => [7, col, "A"]),
    );
    const submitted = apply(placed, { type: "submit" }, dict);
    expect(submitted.rejected).toBeUndefined();
    expect(submitted.state!.players[0].score).toBe(64);
    expect(submitted.state!.log[0].bingo).toBe(true);
    expect(submitted.state!.players[0].chosen).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("charges the would-be score for an unknown word and keeps the turn", () => {
    let state = solo(["Q", "Z", "A", "T", "E"], true);
    state = placeAll(state, [
      [7, 7, "Q"],
      [7, 8, "Z"],
    ]);
    const before = state;
    const penalised = apply(state, { type: "submit" }, dict);
    expect(penalised.rejected).toBeUndefined();
    expect(penalised.state).not.toBe(before);
    expect(penalised.state!.players[0].score).toBe(-40);
    expect(penalised.state!.pending).toEqual([]);
    expect(penalised.state!.phase).toBe("play");
    expect(penalised.state!.current).toBe(0);
    expect(penalised.state!.board[7][7]).toBeNull();
    expect(penalised.state!.log[0].penalty).toBe(true);

    const clean = solo(["Q", "Z", "A", "T", "E"], false, 2);
    const placed = placeAll(clean, [
      [7, 7, "Q"],
      [7, 8, "Z"],
    ]);
    const rejected = apply(placed, { type: "submit" }, dict);
    expect(rejected.rejected).toMatch(/dictionary/i);
    expect(rejected.state).toBe(placed);
    expect(rejected.state!.players[0].score).toBe(0);
    expect(rejected.state!.pending).toHaveLength(2);
  });

  it("rejects illegal shapes without changing the board or the score", () => {
    const state = solo(["A", "T", "H", "O", "E"]);
    const placed = placeAll(state, [
      [0, 0, "A"],
      [0, 1, "T"],
    ]);
    const rejected = apply(placed, { type: "submit" }, dict);
    expect(rejected.rejected).toMatch(/center star/);
    expect(rejected.state).toBe(placed);
    expect(placed.players[0].score).toBe(0);
  });

  it("undoes only the unsubmitted placement", () => {
    let state = solo(["A", "T", "H", "O", "E"]);
    state = placeAll(state, [
      [7, 7, "A"],
      [7, 8, "T"],
    ]);
    const undone = apply(state, { type: "undo" }, dict);
    expect(undone.state!.pending).toEqual([]);
    expect(undone.state!.board[7][7]).toBeNull();
    const lifted = apply(placeAll(undone.state!, [[7, 7, "A"], [7, 8, "T"]]), { type: "lift", row: 7, col: 8 }, dict);
    expect(lifted.state!.pending).toEqual([{ row: 7, col: 7, letter: "A" }]);
  });

  it("refuses a letter the player does not hold", () => {
    const state = solo(["A", "T", "H", "O", "E"]);
    const refused = apply(state, { type: "place", row: 7, col: 7, letter: "Q" }, dict);
    expect(refused.rejected).toMatch(/not one of your letters/);
    expect(refused.state).toBe(state);
  });

  it("passes without scoring and rotates any number of players through a handoff", () => {
    const passed = apply(solo(["A", "T", "H", "O", "E"]), { type: "pass" }, dict);
    expect(passed.state!.players[0].score).toBe(0);
    expect(passed.state!.phase).toBe("play");
    expect(passed.state!.note).toMatch(/passed/);

    const started = apply(
      null,
      { type: "start", names: ["Ada", "Bob", "Cara", "Dee", "Eli"], penalty: true, seed: 3 },
      dict,
    );
    expect(started.state!.players).toHaveLength(5);
    let state = started.state!;
    const picks = ["A", "B", "C", "D", "E"];
    for (let player = 0; player < 5; player++) {
      if (state.phase === "handoff") {
        state = apply(state, { type: "acknowledge" }, dict).state!;
      }
      expect(state.phase).toBe("choose");
      expect(state.current).toBe(player);
      const confirmed = apply(state, { type: "confirmLetters", letters: picks }, dict);
      expect(confirmed.rejected).toBeUndefined();
      state = confirmed.state!;
    }
    expect(state.phase).toBe("handoff");
    expect(state.current).toBe(0);
    state = apply(state, { type: "acknowledge" }, dict).state!;
    expect(state.phase).toBe("play");
    state = placeAll(state, [
      [7, 7, "A"],
      [7, 8, "A"],
    ]);
    const submitted = apply(state, { type: "submit" }, buildDictionary(["AA"]));
    expect(submitted.rejected).toBeUndefined();
    expect(submitted.state!.phase).toBe("handoff");
    expect(submitted.state!.current).toBe(1);
    expect(submitted.state!.players[0].score).toBeGreaterThan(0);
    const hidden = apply(submitted.state, { type: "place", row: 7, col: 9, letter: "A" }, dict);
    expect(hidden.rejected).toBeTruthy();
    const next = apply(submitted.state, { type: "acknowledge" }, dict);
    expect(next.state!.phase).toBe("play");
    expect(next.state!.current).toBe(1);
  });

  it("replays a JSON action log into the same score", () => {
    const actions: Action[] = [
      { type: "start", names: ["Ada"], penalty: true, seed: 9 },
      { type: "confirmLetters", letters: ["A", "T", "H", "O", "E"] },
      { type: "place", row: 7, col: 7, letter: "A" },
      { type: "place", row: 7, col: 8, letter: "T" },
      { type: "submit" },
    ];
    const replay = (log: Action[]): GameState => {
      let state: GameState | null = null;
      for (const action of log) {
        const result = apply(state, action, dict);
        expect(result.rejected).toBeUndefined();
        state = result.state;
      }
      return state!;
    };
    const first = replay(actions);
    const second = replay(JSON.parse(JSON.stringify(actions)) as Action[]);
    expect(second.players[0].score).toBe(first.players[0].score);
    expect(second.players[0].score).toBe(4);
    const roundTrip = JSON.parse(JSON.stringify(first)) as GameState;
    expect(roundTrip.board).toHaveLength(15);
    const continued = apply(roundTrip, { type: "pass" }, dict);
    expect(continued.state!.players[0].score).toBe(4);
  });

  it("ends when asked and then refuses further plays", () => {
    const state = solo(["A", "T", "H", "O", "E"]);
    const ended = apply(state, { type: "end" }, dict);
    expect(ended.state!.phase).toBe("ended");
    const after = apply(ended.state, { type: "place", row: 7, col: 7, letter: "A" }, dict);
    expect(after.rejected).toMatch(/over/);
    expect(after.state).toBe(ended.state);
  });

  it("deals each player seven letters and the same seed twice", () => {
    const start = { type: "start" as const, names: ["Ada", "Bob"], penalty: false, seed: 11 };
    const a = apply(null, start, dict).state!;
    const b = apply(null, start, dict).state!;
    expect(a.players[0].dealt).toEqual(b.players[0].dealt);
    expect(a.players[1].dealt).toEqual(b.players[1].dealt);
    expect(a.players[0].dealt).toHaveLength(7);
    expect(a.players[1].dealt).toHaveLength(7);
    expect(a.phase).toBe("choose");
  });
});
