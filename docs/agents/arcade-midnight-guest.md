# The Midnight Guest, the arcade's mystery game (owner, 11 Dec 2026)

Read this before changing `src/lib/arcade/mystery`, `src/components/arcade/mystery`, `public/arcade/mystery` or `src/components/arcade/modes/midnight_guest.mode.ts`. It is one mode of the games arcade, so `arcade.md` binds it first: one question bank, one question card (`QuestionGate`), one price, only the teacher assigns.

## What the owner asked for
- "A murder mystery game. Highly animated and the clues must test for conceptual understanding, sentence structures, grammar etc. As usual teacher loads the templates and then the game runs. Something like 100 suspects, each clue reduces the suspects by half till there's just one left. Make it very dramatic so if the class tries to eliminate the wrong suspect something scary happens ... Have the suspects pleading their case when it's down to 4 suspects. Have them try to trick the students."
- Read as agreed with the coordinator: it is for children of about 6 to 15 on the class screen, so "murder" is a mystery nobody is hurt in (a missing cake, a missing diamond, a professor found safe) and "scary" is suspense: thunder, lights out, eyes in the dark, the culprit getting away at midnight. The youngest classes get the gentle version.
- The owner was then asked "Keep the mystery harmless, or make it a real murder story?" and chose **"Real murder, oldest classes only"** (11 Dec 2026): SKY 1, Jupiter and Sun get a story in which a guest is found dead; younger classes keep the harmless stories.

## How a game goes
- 32, 64 or 128 guests of Hotel Midnight hang as portraits. Seven things can be SEEN on every guest (hat, glasses, scarf, coat colour, lantern or umbrella, cat, rain), and every combination exists once, so each clue sends exactly half of them home.
- A clue is locked behind the teacher's own questions (1 to 3 per clue, asked through `QuestionGate`, crews take turns). A missed question moves the hotel clock one minute towards midnight and comes back later.
- The clue is ONE English sentence about the culprit, written at the class's level (`clues.ts`, four bands): a picture sentence for the youngest, then negatives, relative clauses, deduction ("can't have"), passives, past perfect. The whole class decides which half is innocent. The sentence is the test: the clue never names the half outright above the youngest band.
- Read wrong: the fright (by tone), the clock moves, the key words light up and the class reads again. Wrong twice: the Inspector reads it for them. After every clue: what it meant and why, shown and said.
- At four guests they plead, one line each. From then on a guest SHOUTS an answer to the teacher's question, true or a trap (the sheet's "Trap answer" column, else a wrong option, the unfixed sentence, swapped words). The crew rules TRUST or TRICK. A caught trick pays a bonus and the crew then answers properly; a swallowed trick brings the fright, and the right answer with its reason follows at once.
- The last clue is an accusation between two. Caught: the unmasking and a harmless confession. Midnight first: the culprit slips away (never in the youngest band, which has no limit).
- The end screen ranks crews, never children, and shows how the class read each clue (first try, second try, read for you) beside the grammar each clue tested.

## Rules
- **The rules are pure and separate from the screen.** `src/lib/arcade/mystery/case.ts` is a reducer (`start`, `begin`, `resolve`, `rule`, `release`, `accuse`, `proceed`, `summary`); `cast.ts` makes the guests; `clues.ts` holds every sentence; `trap.ts` makes a guest's wrong answer. The screen (`MidnightGuest.tsx`) only plays what the state says. Change a rule in the reducer and its test, not in the screen.
- **A clue must be decidable from the pictures.** Only the seven visible traits may be used. A new clue sentence needs its key words, an explanation of at most twenty words, and a "focus" tag (the grammar it tests); the test reads every line.
- **Four stories** (`TONES` in case.ts): gentle (band 0, a missing cake), spooky (band 1, a missing diamond), thriller (bands 2 and 3, a professor found safe), murder (a guest found dead). In the first three nobody is hurt; the test "no story hurts anybody" reads every story, plea, clue and fib for a list of words.
- **The murder story is never a default of the rules.** `toneFor` never returns it. The screen asks for it (`storyFor`) only when the class's OWN level (its book and ages, read from `classes` by `classId`) is in the two top bands AND the game is played at band 2 or 3. A younger class set to "Harder" keeps the harmless story; a class whose level cannot be read within 2.5 seconds counts as young. On the first card the teacher of such a class sees "A murder / Nobody is hurt" and can switch before the case opens; a teacher's choice may only make a story softer (`toneAllowed`).
- **The murder story says that a guest is dead and nothing more**: no body on the screen, no weapon, no wound, no method. The test "the murder story shows and describes nothing" reads it for a list of words and allows the word "dead" once. Do not add a picture of the victim.
- **The youngest band** always gets 32 guests, has no midnight limit, hears every clue, and its fright is a giggle in a dimmed room.
- **A wrong answer is never left standing.** After a trick, caught or not, the right answer and its explanation are shown through the question card.
- **With calm motion asked for** (prefers-reduced-motion) there is no lightning flash and no shaking.
- **No new dependency.** The portraits are SVG drawn by the app (`Portrait.tsx`), the sound is made in the browser (`sound.ts`), the voices are the browser's own (`voices.ts`, one pitch per guest). Two fonts are in `public/arcade/mystery/fonts` with their licences; `public/arcade/mystery/CREDITS.txt` lists them.
- The summary kept in `arcade_plays` (`summary()` in case.ts) carries `game: "midnight_guest"`, the ending, how each clue was read, and right answers per skill; nothing in it ranks a child.

## Not proven yet (11 Dec 2026)
- No child has played. The sound and the voices were written without being heard. Speed on the classroom laptop is not measured (it is DOM and SVG with CSS animation, no 3D). The browser's own voices differ by machine; with none installed the lines are only shown.
- Clue sentences were written by Claude for each band and have not been checked against each class's book.

## Tests
- `node scripts/pgtest/arcade-mystery.test.mjs`: the cast (every guest unique, every clue halves), every clue line, traps, the reducer, 240 whole simulated games (a class at three right in four nearly always catches the culprit; the youngest never lose).
- Headless play: mount `<MidnightGuest>` in a Vite page outside the repo, set `window.__mg = { fast: true }` (skips the waits and the voices; `quiet: true` keeps the timing and says nothing), read `window.__mgGame.state()`, click through the DOM.
