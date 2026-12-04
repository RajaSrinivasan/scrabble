# Scrabblet

Pass-and-play Scrabble on one phone, tablet, or laptop. Each player keeps a fixed rack of 12 letters, and any letter they hold can be played again on every turn. The board, premiums, and scoring are standard Scrabble.

This follows the solo game in [Wordgames](https://github.com/RajaSrinivasan/assignments/blob/master/Wordgames.pdf) (Scrabblet): tiles are dealt by Scrabble letter frequency, letters are reusable, and a vowel-heavy hand is dealt again. The anagram lookup uses the prime-number signature from that note (CREEPIE and PRICE both sign as `4089745`).

Play it at [rajasrinivasan.github.io/scrabble](https://rajasrinivasan.github.io/scrabble/) after the Pages workflow has run. In the repository settings, **Pages → Build and deployment → Source must be GitHub Actions**, not “Deploy from a branch”.

## Play

1. Choose how many people are sharing the device (one is solo) and whether a wrong word costs points.
2. Each player is dealt 7 letters. They then pick 5 more. A handoff screen hides the next player's letters until they tap.
3. Tap a letter, then a square, or drag the letter onto the board. The same letter can be placed again. Undo takes back the tiles you have not submitted.
4. Submit scores every word you formed. End game shows the final scores. New game returns to setup.

The first word must cover the center star. Later words are one continuous row or column and must touch a word already on the board. Every word formed, including cross-words, has to be in the dictionary.

## Rules chosen for this version

- **No blanks.** A blank that can be reused without limit would spell every word for 0 points, so blanks are left out. Draws use the standard Scrabble counts for A–Z (98 tiles). The odds among those letters match the physical bag.
- **Wrong-word penalty, on by default.** If the tiles are in a legal shape but any word is not in the dictionary, those tiles come off and the player loses the points the play would have scored, including the 50-point bonus when they placed at least 7 tiles. The turn does not pass. With the penalty off, the play is rejected and the tiles stay.
- **Bingo.** 50 points for placing 7 or more tiles in one turn. Letter and word premiums apply only to squares newly covered this turn. The center star is a double word.
- **Dealing.** Seven tiles are drawn without replacement. That dealt seven is re-dealt when it has more than 3 vowels (A, E, I, O, U — Y counts as a consonant) or can spell fewer than 25 dictionary words, up to 40 times. Words may repeat any letter in the hand. The 5 letters a player chooses afterwards are not re-dealt. The fixed hand is those 12 letters.
- **Duplicates.** A letter you hold once may be used any number of times, so a second copy in the 12 does not add a new letter. The rack still shows the dealt 7 and the chosen 5.

The word list is the ENABLE list from [redbo/scrabble `dictionary.txt`](https://github.com/redbo/scrabble/blob/master/dictionary.txt). It is bundled, indexed into a `Set` plus a signature map, loaded when the app starts, and precached by the service worker for offline play. **Words** lists what the current rack can spell (face values only).

## Layout

The installed app uses `viewport-fit=cover`, safe-area insets, and `100dvh` / `100svh`. Once a game starts, setup is replaced by a status bar, the actions, the board, and the rack. The board is sized to the smaller of the available width and the remaining height, so it fits an iPhone and an iPad.

## Engine

`src/engine` is plain TypeScript. `GameState` and `Action` are JSON-serializable, and `apply(state, action, dictionary)` is the only way the state changes. Nothing in the engine talks to the network. A later server can forward those same actions between phones.

## Develop

```bash
npm install
npm test
npm run dev
```

The dev server uses base path `/scrabble/`, so open `http://localhost:5173/scrabble/`. `npm run build` typechecks and writes `dist/`. `npm test` covers scoring, placement, dealing, the dictionary signature, and turn order.

GitHub Actions runs the tests and the build on pull requests. Pushes to `main` also deploy with `actions/upload-pages-artifact` and `actions/deploy-pages`. The service worker uses `skipWaiting` and `clientsClaim` with a versioned cache (`scrabblet-v2`). The App menu’s Update app button checks for a new build, clears this app’s Cache Storage entries, and reloads. It does not clear localStorage, so a game in progress stays. When a new service worker is detected, a banner offers the same refresh.
