import "./style.css";
import { registerSW } from "virtual:pwa-register";
import { isCenter, premium, premiumLabel, SIZE } from "./engine/board";
import { buildDictionary, formableWords, loadDictionary, type Dictionary } from "./engine/dictionary";
import { apply, CHOSEN_COUNT, letterSet, playerLetters, type ApplyResult, type GameState } from "./engine/game";
import { faceScore, letterValue } from "./engine/letters";
import { judgePlay } from "./engine/play";

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const refresh = () => {
        registration.update().catch(() => {});
      };
      refresh();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") refresh();
      });
    },
  });
}

const STORAGE_KEY = "scrabblet.v1";
const PLAYER_COLORS = ["#1f6b4a", "#1d4e89", "#8a4b08", "#7a2f4b", "#445c16", "#5b3d8a", "#0f6e6e", "#8c3a1e"];
const MAX_PLAYERS = 20;

const app = document.querySelector<HTMLElement>("#app")!;
const ghost = document.createElement("div");
ghost.className = "ghost";
ghost.hidden = true;
ghost.setAttribute("aria-hidden", "true");
document.body.appendChild(ghost);

let game: GameState | null = restore();
let dict: Dictionary | null = null;
let dictError: string | null = null;
let names: string[] = [""];
let penaltyOn = true;
let captureSetup = true;
let selected: string | null = null;
let picks: string[] = [];
let sheet = false;
let hintFilter = "";
let hintWords: { word: string; points: number }[] | null = null;
let hintKey = "";
let noteOverride: string | null = null;
let modal: { title: string; body: string; confirm: string; onConfirm: () => void } | null = null;

interface Drag {
  letter: string;
  x: number;
  y: number;
  pid: number;
  moved: boolean;
}
let drag: Drag | null = null;
let ignoreClick = false;
const emptyDictionary = buildDictionary([]);

function esc(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function playerColor(index: number): string {
  return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

function words(): Dictionary {
  return dict ?? emptyDictionary;
}

function restore(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as GameState;
    if (data?.version !== 1 || !Array.isArray(data.board) || data.board.length !== SIZE) return null;
    if (data.board.some((row) => !Array.isArray(row) || row.length !== SIZE)) return null;
    return data;
  } catch {
    return null;
  }
}

function save(): void {
  if (!game) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
}

function readNames(): void {
  const fields = [...document.querySelectorAll<HTMLInputElement>(".pname")];
  if (fields.length === 0) return;
  names = fields.map((field) => field.value);
  const box = document.querySelector<HTMLInputElement>("#penalty");
  if (box) penaltyOn = box.checked;
}

function commit(result: ApplyResult): void {
  if (result.rejected) {
    noteOverride = result.rejected;
    render();
    return;
  }
  const prevPlayer = game?.current;
  const prevPhase = game?.phase;
  game = result.state;
  noteOverride = null;
  if (!game || game.current !== prevPlayer || game.phase !== prevPhase) {
    selected = null;
    sheet = false;
    hintWords = null;
    hintKey = "";
    picks = [];
    hintFilter = "";
  }
  save();
  render();
}

function hintsFor(letters: string[]): { word: string; points: number }[] {
  if (!dict) return [];
  const key = [...new Set(letters)].sort().join("");
  if (hintWords && hintKey === key) return hintWords;
  hintKey = key;
  hintWords = formableWords(dict, letters)
    .filter((word) => word.length <= SIZE)
    .map((word) => ({ word, points: faceScore(word) }));
  hintWords.sort((a, b) => b.points - a.points || b.word.length - a.word.length || a.word.localeCompare(b.word));
  return hintWords;
}

function fitBoard(): void {
  const slot = document.querySelector<HTMLElement>(".board-slot");
  const frame = document.querySelector<HTMLElement>(".board-frame");
  if (!slot || !frame) return;
  const size = Math.floor(Math.min(slot.clientWidth, slot.clientHeight));
  if (size < 32) return;
  frame.style.width = `${size}px`;
  frame.style.height = `${size}px`;
  frame.style.fontSize = `${(size - 10) / SIZE}px`;
}

function render(): void {
  if (captureSetup && !game) readNames();
  const active = document.activeElement;
  const filterFocused = active instanceof HTMLInputElement && active.id === "hint-filter";
  const caret = filterFocused ? active.selectionStart : null;
  const phase = game?.phase ?? "setup";
  app.className = `app ${game ? phase : "setup"}`;
  app.dataset.phase = game ? phase : "setup";
  app.innerHTML = (game ? renderGame(game) : renderSetup()) + (modal ? renderModal() : "");
  captureSetup = true;
  if (filterFocused) {
    const input = document.querySelector<HTMLInputElement>("#hint-filter");
    input?.focus();
    if (input && caret != null) input.setSelectionRange(caret, caret);
  }
  fitBoard();
}

function renderSetup(): string {
  const fields = names
    .map(
      (name, index) =>
        `<input class="pname" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="Player ${index + 1}" aria-label="Player ${index + 1} name" value="${esc(name)}" />`,
    )
    .join("");
  const ready = dict ? `${dict.size.toLocaleString()} words ready` : dictError ? esc(dictError) : "Loading the word list…";
  return `
    <div class="setup-card">
      <header class="brand">
        <div class="mark" aria-hidden="true">S<small>1</small></div>
        <div>
          <h1>Scrabblet</h1>
          <p class="tagline">Reusable letters on a shared board</p>
        </div>
      </header>
      <section class="panel">
        <div class="control-label">Players</div>
        <div class="stepper">
          <button type="button" class="icon-btn" data-act="remove-player" aria-label="Fewer players">−</button>
          <b>${names.length}</b>
          <button type="button" class="icon-btn" data-act="add-player" aria-label="More players">+</button>
        </div>
        <div class="names">${fields}</div>
        <label class="switch">
          <input id="penalty" type="checkbox" ${penaltyOn ? "checked" : ""} />
          <span>Penalty for a wrong word</span>
        </label>
        <p class="help">On: a play in the right shape that isn't in the dictionary costs the points it would have scored, and you keep the turn. Off: that play is rejected and the tiles stay.</p>
        <button type="button" class="primary" data-act="start" ${dict ? "" : "disabled"}>${dict ? "Start game" : "Loading word list…"}</button>
        <p class="fine">${ready}${dictError ? ` <button type="button" class="text-btn" data-act="retry-dict">Try again</button>` : ""}</p>
      </section>
      <p class="rules">Each player is dealt 7 letters, then chooses 5 more. Those 12 never change, and any letter you hold can be played any number of times on every turn. The first word covers the star. Later words have to touch what's there. Scoring matches Scrabble, with 50 extra points for placing 7 or more tiles.</p>
    </div>`;
}

function renderGame(state: GameState): string {
  if (state.phase === "handoff") return renderHandoff(state);
  if (state.phase === "choose") return renderChoose(state);
  if (state.phase === "ended") return renderEnded(state);
  return renderPlay(state);
}

function renderChoose(state: GameState): string {
  const player = state.players[state.current];
  const dealt = player.dealt
    .map(
      (letter) =>
        `<span class="static-tile" aria-label="${letter}, ${letterValue(letter)} points">${letter}<i>${letterValue(letter)}</i></span>`,
    )
    .join("");
  const chips = Array.from({ length: CHOSEN_COUNT }, (_, index) => {
    const letter = picks[index];
    if (!letter) return `<span class="chip empty" aria-hidden="true">${index + 1}</span>`;
    return `<button type="button" class="chip" data-act="unpick" data-index="${index}" aria-label="Remove ${letter}">${letter}</button>`;
  }).join("");
  const keys = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    .split("")
    .map(
      (letter) =>
        `<button type="button" class="key" data-act="pick" data-letter="${letter}" aria-label="${letter}, ${letterValue(letter)} points"><span>${letter}</span><small>${letterValue(letter)}</small></button>`,
    )
    .join("");
  const remain = CHOSEN_COUNT - picks.length;
  return `
    <div class="choose-scroll">
      <header class="brand">
        <div class="mark" aria-hidden="true">S<small>1</small></div>
        <div>
          <h1>${esc(player.name)}</h1>
          <p class="tagline">Dealt tiles, then 5 of your own</p>
        </div>
      </header>
      <p class="control-label">Dealt</p>
      <div class="dealt" aria-label="Dealt letters">${dealt}</div>
      <p class="help">A letter you hold can be used again and again, so a duplicate doesn't add a new one.</p>
      <p class="control-label">Your 5</p>
      <div class="chips">${chips}</div>
      <div class="alpha">${keys}</div>
    </div>
    <div class="choose-bar">
      <p class="note ${noteOverride ? "warn" : ""}" aria-live="polite">${esc(noteOverride ?? state.note)}</p>
      <button type="button" class="primary" data-act="confirm" ${remain === 0 ? "" : "disabled"}>${
        remain === 0 ? "Use these letters" : `Choose ${remain} more`
      }</button>
    </div>`;
}

function renderHandoff(state: GameState): string {
  const player = state.players[state.current];
  const verb = state.handoff === "choose" ? "choose your letters" : "show my letters";
  return `
    <section class="handoff">
      <p class="eyebrow">Pass the device</p>
      <h2>${esc(player.name)}</h2>
      <p class="help">${esc(state.note)}</p>
      <button type="button" class="primary go" data-act="ack">I'm ${esc(player.name)} — ${verb}</button>
    </section>`;
}

function renderPlay(state: GameState): string {
  const player = state.players[state.current];
  const owned = playerLetters(player);
  let submitLabel = "Submit";
  if (dict && state.pending.length > 0) {
    const judged = judgePlay(state.board, state.pending, dict);
    if (judged.ok) submitLabel = `Submit ${judged.points}`;
  }
  const scores = state.players
    .map((entry, index) => {
      const on = index === state.current ? " on" : "";
      return `<span class="${on.trim()}">${esc(entry.name)} ${entry.score}</span>`;
    })
    .join("");
  const rack = owned
    .map((letter, index) => {
      const origin = index < player.dealt.length ? "dealt" : "chosen";
      const pressed = selected === letter ? "true" : "false";
      return `<button type="button" class="tile-btn ${origin}" data-letter="${letter}" aria-pressed="${pressed}" aria-label="${letter}, ${letterValue(letter)} points, ${origin}"><span class="face">${letter}</span><span class="val">${letterValue(letter)}</span></button>`;
    })
    .join("");
  const note = noteOverride ?? state.note;
  return `
    <h1 class="sr-only">Scrabblet</h1>
    <div class="play-bar">
      <div class="play-row">
        <div class="score-strip" aria-label="Scores">${scores}</div>
        <span class="pill ${state.penalty ? "" : "off"}">${state.penalty ? "Penalty" : "No penalty"}</span>
      </div>
      <p class="note ${noteOverride ? "warn" : ""}" aria-live="polite" title="${esc(note)}">${esc(note)}</p>
      <div class="play-actions">
        <button type="button" class="tool-btn primary" data-act="submit" ${state.pending.length === 0 || !dict ? "disabled" : ""}>${submitLabel}</button>
        <button type="button" class="tool-btn" data-act="undo" ${state.pending.length === 0 ? "disabled" : ""}>Undo</button>
        <button type="button" class="tool-btn" data-act="words" aria-pressed="${sheet}">Words</button>
        <button type="button" class="tool-btn" data-act="pass">Pass</button>
        <button type="button" class="tool-btn" data-act="end">End</button>
        <button type="button" class="tool-btn" data-act="new">New</button>
      </div>
    </div>
    <div class="board-slot">
      <div class="board-frame">
        <div class="board" role="grid" aria-label="Scrabble board">${renderBoard(state)}</div>
      </div>
    </div>
    <div class="rack-wrap">
      <div class="rack" aria-label="Your letters">${rack}</div>
      <p class="rack-legend">${
        selected
          ? `Placing ${selected}. Tap squares to repeat it, or tap ${selected} again to stop.`
          : "Green edge dealt · brown edge chosen · tap a letter, then a square"
      }</p>
    </div>
    ${renderSheet(owned)}`;
}

function renderBoard(state: GameState): string {
  const pending = new Map(state.pending.map((tile) => [`${tile.row},${tile.col}`, tile.letter]));
  const fresh = new Set(state.lastCells.map((cell) => `${cell.row},${cell.col}`));
  let html = "";
  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      const key = `${row},${col}`;
      const committed = state.board[row][col];
      const pendingLetter = pending.get(key) ?? null;
      const letter = pendingLetter ?? committed?.letter ?? null;
      const kind = premium(row, col);
      const classes = ["sq"];
      if (kind === "TW") classes.push("tw");
      else if (kind === "DW") classes.push("dw");
      else if (kind === "TL") classes.push("tl");
      else if (kind === "DL") classes.push("dl");
      if (isCenter(row, col)) classes.push("star");
      const where = `Row ${row + 1}, column ${col + 1}`;
      const squareName = isCenter(row, col) ? "center star, double word" : kind ? kind : "plain square";
      const label = letter
        ? `${where}, ${letter}${pendingLetter ? ", not submitted" : ""}`
        : `${where}, ${squareName}`;
      html += `<button type="button" class="${classes.join(" ")}" data-sq="${key}" data-row="${row}" data-col="${col}" aria-label="${esc(label)}">`;
      if (letter) {
        const owner = pendingLetter ? state.current : committed!.player;
        const tileClass = pendingLetter ? "tile pending" : fresh.has(key) ? "tile fresh" : "tile";
        html += `<span class="${tileClass}" style="--pc:${playerColor(owner)}">${letter}<i>${letterValue(letter)}</i></span>`;
      } else {
        const text = premiumLabel(row, col);
        if (text) html += `<span class="prem">${text}</span>`;
      }
      html += "</button>";
    }
  }
  return html;
}

function renderSheet(letters: string[]): string {
  if (!sheet) return "";
  if (!dict) {
    return `<section class="sheet"><header><p>Words</p><button type="button" class="text-btn" data-act="close-words">Close</button></header><p>Word list is still loading.</p></section>`;
  }
  const all = hintsFor(letters);
  const query = hintFilter.trim().toUpperCase();
  const matched = query ? all.filter((item) => item.word.includes(query)) : all;
  const shown = matched.slice(0, 80);
  const items = shown
    .map((item) => `<li><span>${item.word}</span><b>${item.points}</b></li>`)
    .join("");
  const more =
    matched.length > shown.length ? `<p class="more">Showing ${shown.length} of ${matched.length}. Filter to narrow.</p>` : "";
  return `
    <section class="sheet" aria-label="Words from your letters">
      <header>
        <p>${matched.length.toLocaleString()} words</p>
        <button type="button" class="text-btn" data-act="close-words">Close</button>
      </header>
      <input id="hint-filter" type="text" enterkeyhint="search" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Filter" value="${esc(hintFilter)}" aria-label="Filter words" />
      <ul>${items || `<li>No matches.</li>`}</ul>
      ${more}
      <p class="more">Face values only. A letter you hold can be repeated. Premiums are extra, on the board.</p>
    </section>`;
}

function renderEnded(state: GameState): string {
  const ranked = state.players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => b.player.score - a.player.score || a.index - b.index);
  const best = ranked[0]?.player.score ?? 0;
  const winners = ranked.filter((entry) => entry.player.score === best).map((entry) => entry.player.name);
  const title =
    state.players.length === 1
      ? `${esc(state.players[0].name)} scored ${state.players[0].score}`
      : winners.length === 1
        ? `${esc(winners[0])} wins`
        : `${winners.map(esc).join(" and ")} tie`;
  const rows = ranked
    .map(
      (entry) =>
        `<li class="${entry.player.score === best ? "winner" : ""}"><span>${esc(entry.player.name)}</span><span>${entry.player.score}</span></li>`,
    )
    .join("");
  const plays = state.log.filter((entry) => !entry.pass).length;
  return `
    <section class="results">
      <h2>${title}</h2>
      <ol>${rows}</ol>
      <p class="log-line">${plays} scoring ${plays === 1 ? "play" : "plays"}.</p>
      <button type="button" class="primary" data-act="new">New game</button>
    </section>
    <div class="board-slot">
      <div class="board-frame">
        <div class="board" role="grid" aria-label="Final board">${renderBoard(state)}</div>
      </div>
    </div>`;
}

function renderModal(): string {
  if (!modal) return "";
  return `
    <div class="modal-back" data-act="modal-no">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-act="modal-stop">
        <h2 id="modal-title">${esc(modal.title)}</h2>
        <p>${esc(modal.body)}</p>
        <div class="modal-actions">
          <button type="button" class="text-btn" data-act="modal-no">Stay</button>
          <button type="button" class="text-btn primary" data-act="modal-yes">${esc(modal.confirm)}</button>
        </div>
      </div>
    </div>`;
}

function ask(title: string, body: string, confirm: string, onConfirm: () => void): void {
  modal = { title, body, confirm, onConfirm };
  render();
}

function newGame(): void {
  game = null;
  selected = null;
  sheet = false;
  picks = [];
  hintWords = null;
  hintKey = "";
  hintFilter = "";
  noteOverride = null;
  modal = null;
  names = [""];
  save();
  render();
}

function startGame(): void {
  if (!dict || game) return;
  readNames();
  const cleaned = names.map((name, index) => name.trim() || `Player ${index + 1}`);
  const seed = (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
  commit(apply(null, { type: "start", names: cleaned, penalty: penaltyOn, seed }, dict));
}

function confirmPicks(): void {
  if (!game || picks.length !== CHOSEN_COUNT) return;
  commit(apply(game, { type: "confirmLetters", letters: picks }, words()));
}

function onSquare(row: number, col: number): void {
  if (!game || game.phase !== "play") return;
  const pendingTile = game.pending.some((tile) => tile.row === row && tile.col === col);
  if (!selected) {
    if (pendingTile) commit(apply(game, { type: "lift", row, col }, words()));
    else if (!game.board[row][col]) {
      noteOverride = "Tap one of your letters, then a square.";
      render();
    }
    return;
  }
  commit(apply(game, { type: "place", row, col, letter: selected }, words()));
}

function showGhost(letter: string, x: number, y: number): void {
  ghost.hidden = false;
  ghost.style.left = `${x}px`;
  ghost.style.top = `${y}px`;
  ghost.innerHTML = `${letter}<i>${letterValue(letter)}</i>`;
}

app.addEventListener("click", (event) => {
  if (ignoreClick) return;
  const hit = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-act], [data-sq]");
  if (!hit) return;
  if (hit.dataset.sq && !hit.dataset.act) {
    onSquare(Number(hit.dataset.row), Number(hit.dataset.col));
    return;
  }
  const act = hit.dataset.act;
  if (!act || act === "modal-stop") return;
  if (act === "add-player") {
    readNames();
    if (names.length < MAX_PLAYERS) names.push("");
    captureSetup = false;
    render();
  } else if (act === "remove-player") {
    readNames();
    if (names.length > 1) names.pop();
    captureSetup = false;
    render();
  } else if (act === "start") startGame();
  else if (act === "retry-dict") retryDictionary();
  else if (act === "pick") pickLetter(hit.dataset.letter ?? "");
  else if (act === "unpick") {
    const index = Number(hit.dataset.index);
    picks = picks.filter((_, item) => item !== index);
    noteOverride = null;
    render();
  } else if (act === "confirm") confirmPicks();
  else if (act === "ack" && game) commit(apply(game, { type: "acknowledge" }, words()));
  else if (act === "submit" && game && dict) commit(apply(game, { type: "submit" }, dict));
  else if (act === "undo" && game) commit(apply(game, { type: "undo" }, words()));
  else if (act === "pass" && game) commit(apply(game, { type: "pass" }, words()));
  else if (act === "words") {
    if (!dict) {
      noteOverride = "Word list is still loading.";
      render();
    } else {
      sheet = !sheet;
      render();
    }
  } else if (act === "close-words") {
    sheet = false;
    render();
  } else if (act === "end" && game) {
    ask("End the game?", "The board stays up so you can look, and the scores are final.", "End game", () => {
      if (game) commit(apply(game, { type: "end" }, words()));
    });
  } else if (act === "new") {
    if (!game || game.phase === "ended") newGame();
    else ask("New game?", "This game's board and scores will be cleared.", "New game", newGame);
  } else if (act === "modal-no") {
    modal = null;
    render();
  } else if (act === "modal-yes") {
    const action = modal?.onConfirm;
    modal = null;
    action?.();
  }
});

app.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.id === "hint-filter") {
    hintFilter = target.value;
    render();
  }
});

app.addEventListener("pointerdown", (event) => {
  const button = (event.target as HTMLElement | null)?.closest<HTMLElement>(".tile-btn");
  if (!button || game?.phase !== "play") return;
  drag = {
    letter: button.dataset.letter ?? "",
    x: event.clientX,
    y: event.clientY,
    pid: event.pointerId,
    moved: false,
  };
  button.setPointerCapture(event.pointerId);
});

app.addEventListener("pointermove", (event) => {
  if (!drag || event.pointerId !== drag.pid) return;
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
    drag.moved = true;
    showGhost(drag.letter, event.clientX, event.clientY);
  }
});

function finishDrag(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pid) return;
  const info = drag;
  drag = null;
  ghost.hidden = true;
  ignoreClick = true;
  setTimeout(() => {
    ignoreClick = false;
  }, 0);
  if (!info.moved) {
    selected = selected === info.letter ? null : info.letter;
    render();
    return;
  }
  selected = info.letter;
  const under = document.elementFromPoint(event.clientX, event.clientY);
  const square = under?.closest<HTMLElement>("[data-sq]");
  if (square) onSquare(Number(square.dataset.row), Number(square.dataset.col));
  else render();
}

app.addEventListener("pointerup", finishDrag);
app.addEventListener("pointercancel", () => {
  drag = null;
  ghost.hidden = true;
});

app.addEventListener("contextmenu", (event) => {
  if ((event.target as HTMLElement | null)?.closest(".tile-btn, .sq")) event.preventDefault();
});

function pickLetter(letter: string): void {
  if (!/^[A-Z]$/.test(letter)) return;
  if (picks.length >= CHOSEN_COUNT) {
    noteOverride = `That's ${CHOSEN_COUNT} letters. Tap one to remove it.`;
    render();
    return;
  }
  picks = [...picks, letter];
  noteOverride = null;
  render();
}

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    if (event.key === "Escape") target.blur();
    return;
  }
  if (modal) {
    if (event.key === "Escape") {
      modal = null;
      render();
    }
    return;
  }
  if (!game) {
    if (event.key === "Enter") startGame();
    return;
  }
  if (game.phase === "choose") {
    if (/^[a-zA-Z]$/.test(event.key)) {
      pickLetter(event.key.toUpperCase());
      event.preventDefault();
    } else if (event.key === "Backspace") {
      picks = picks.slice(0, -1);
      noteOverride = null;
      render();
      event.preventDefault();
    } else if (event.key === "Enter" && picks.length === CHOSEN_COUNT) confirmPicks();
    return;
  }
  if (game.phase === "handoff" && (event.key === "Enter" || event.key === " ")) {
    commit(apply(game, { type: "acknowledge" }, words()));
    event.preventDefault();
    return;
  }
  if (game.phase !== "play") return;
  if (event.key === "Enter") {
    if (dict) commit(apply(game, { type: "submit" }, dict));
    event.preventDefault();
  } else if (event.key === "Backspace") {
    if (game.pending.length > 0) commit(apply(game, { type: "undo" }, words()));
    event.preventDefault();
  } else if (event.key === "Escape") {
    selected = null;
    sheet = false;
    render();
  } else if (/^[a-zA-Z]$/.test(event.key)) {
    const letter = event.key.toUpperCase();
    if (!letterSet(game.players[game.current]).has(letter)) return;
    selected = letter;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.dataset.row) {
      onSquare(Number(active.dataset.row), Number(active.dataset.col));
    } else render();
    event.preventDefault();
  }
});

window.addEventListener("resize", fitBoard);
window.visualViewport?.addEventListener("resize", fitBoard);

function retryDictionary(): void {
  dictError = null;
  render();
  loadDictionary()
    .then((loaded) => {
      dict = loaded;
      readNames();
      render();
    })
    .catch((error: unknown) => {
      dictError = error instanceof Error ? error.message : "The word list didn't load.";
      render();
    });
}

render();
retryDictionary();
