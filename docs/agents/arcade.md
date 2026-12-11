# The games arcade and Hushbreakers (owner, 11 Dec 2026)

Read this before changing `src/lib/arcade`, `src/components/arcade`, `public/arcade`, `/teacher/arcade` (the teachers' Games page), or the `arcade_*` tables and functions. The older Speak & Play games have their own file, `speaking-games.md`.

## What the owner asked for and agreed
- The owner called Speak Sprint, Treasure Talk, Team Showdown and Grammar Coach "boring, no kid will ever want to play them", said not to patch them, and asked for a game built from scratch in the spirit of Wayground, Blooket and Baamboozle: thrill and adventure, premium pictures, one machine for every class with the difficulty adjusted, and it must build speaking confidence. The owner chose "Build it" on the pitch (Hushbreakers) on 11 Dec 2026.
- "The teacher uploads a spreadsheet containing the questions", "the games must have correct answers for suitable questions, include the template for teachers to download ... and explanation to answers".
- "All games must be accessible by the teacher and only the teacher can assign a game." Children see only what was assigned. This binds every game in the app, the older ones too.
- "It must not always be a spoken answer": say, tap, type or build, chosen per question or per game.
- More modes were asked for on the same questions ("so I can rotate the options"): a three-lane runner, a launcher, a monster arena, tower defence, a mystery. Every question set must play in every mode.
- The world, the names and the characters are our own. Never copy the name, characters, art, music or look of an existing game, whatever a mode is nicknamed in conversation.

## Rules
- **One question bank.** `types.ts` (Question), `sheet.ts` (the reader: .xlsx, .csv, pasted rows; every problem named by its row in plain words; a row with a mistake in an optional cell is kept without that cell), `sample.ts`. New Question fields are OPTIONAL, so every saved set and every mode keeps working. The template at `public/arcade/hushbreakers-question-template.xlsx` is generated; its header row must equal `COLUMNS` (the suite reads the real file).
- **One question card.** Every mode asks through `QuestionGate` (rules in `ask.ts`, screen in `QuestionPanel.tsx`): think time before answers open, the way of answering, one more try after a hint, "say it together" in the classes that have it, the teacher's keys (Space right, X not yet, S skip), then the right answer and its explanation, shown and said, after EVERY question. A mode never draws its own question or its own judging.
- **One price.** `crews.ts`: crew names and colours, and `gemsFor` for a plain right answer. Accuracy is paid, never speed. A mode may add its own extras (a boss hit, a hatch), not its own price.
- **From the evidence report** (`/mnt/project-files/deep-research/reports/`, summarised in `levels.ts`): no countdown for bands 0 and 1; the microphone never marks an answer wrong (the teacher's key is final) and is off by default for ages 4 to 6; with no microphone the child STILL says the answer and the teacher confirms it (only the teacher's "Quiet" choice turns spoken answers into tap, build or type); crews are ranked, never children; crates only give under ten; the crew in last place hits the boss for double; a missed question comes back later.
- **Adding a mode.** One new file `src/components/arcade/modes/<id>.mode.ts` whose default export is a `Mode` (`modes/mode.ts`), plus the screen it loads. `index.ts` finds it; no shared file is edited. The screen takes `ModeProps` and hands back one `ModeSummary` (`asked`, `right`, `crews`, anything else under 60 KB) through `onSave`. The database takes any lowercase game id, so a mode needs no migration.
- **Only the teacher assigns.** `/teacher/arcade` is for teachers and admins. A class-screen game is started there by the teacher. A home game shows on a child's page only while `arcade_assignments` holds an open row for the child's class (`arcade_assigned`), and `speak_finish` refuses a home play of a game that is not set. `/games-preview` is staff only (it was public before 11 Dec 2026). Teach Pip is hidden the same way on the page; its own functions do not check the assignment yet.
- **Who may read what.** `arcade_sets` hold the answers: no child or family login can read them. A teacher reads their own sets and sets assigned to their classes; staff of a class write its assignments and its plays; policies are scoped by `is_teacher_of_class`, never by the role alone. `arcade_plays` keeps crews and gems for a class game, nothing ranked per child.
- **Removing a set** takes it off the list (`archived_at`); it is never deleted from the page.
- The 3D city is plain three.js (`world/HushWorld.ts`), not react-three-fiber. Models are CC0 (`public/arcade/CREDITS.txt`); a new asset gets a line there with its licence.

## Shader and screen gotchas (learnt the slow way)
- One NaN pixel plus bloom turns the whole picture black: clamp before `sqrt()` or `pow()` of an interpolated value, and never `pow()` a negative.
- Keep the road matt; a shiny road throws the back light at the camera.
- `.hb-root` resets buttons with `:where(.hb-root) button` so class font sizes win. Sizes are in `--u`.

## Not proven yet (11 Dec 2026)
- No child has played. The sound was written without being heard. Speed on the classroom laptop is not measured (about 300 draw calls, 55,000 triangles at medium; the headless test machine has no graphics card). A real microphone with real children is untried.
- Not built yet: home Missions, crews answering at the same time, a beat-last-week bonus, spacing questions across lessons.

## Tests
- `scripts/pgtest/arcade.test.mjs`: the sheet reader on the real template, judging, levels, the question rules, the shared price, a hundred whole Crew Run games.
- `scripts/pgtest/arcade-db.test.mjs`: the migration against an in-process Postgres: who may keep, read, assign and play.
- Headless play: mount the screen in a Vite page outside the repo, drive the world with `window.__hush.world.step(0.05)`, read `window.__hush.state()`, and click through the DOM (the automation's own clicks are too slow for the question clock).
