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

## Lane Dash (the three-lane runner, id `lane_dash`)
The owner asked for "a subway surf with questions" (11 Dec 2026). It is an original runner in the Hushbreakers city: never the name, characters, art or look of another game.
- Rules are in `src/lib/arcade/laneDash.ts` (pure), the screen in `LaneDash.tsx`, the street in `world/HushWorld.ts` (`dash`, `steer`, `steerTo`, `LANE_X`).
- **The answer earns the run.** A wall is a question asked through `QuestionGate`. A right answer breaks the wall and gives that child a short dash down three lanes, steering for sparks (arrow keys, A and D, or a tap on a lane). A missed wall holds: no dash, and the question comes back later.
- **The dash can never outweigh the answer.** Sparks pay two gems each, capped at `DASH.share` (30 %) of what the answer itself paid. Do not raise the cap: the report says points must follow the language, not the reflexes.
- **Speed scores nothing.** A dash lasts a set time (12 seconds after a right first answer, 8 after the second try, 5 after "say it together"), never longer for a fast answer; a bump on a block only slows the rider for a moment and takes nothing away. There is no falling, no losing, no "game over".
- **Under ten there are no blocks** (`plan.gentle`): sparks only, on a line that moves one lane at a time.
- The crew in last place earns double sparks, the same rule as Crew Run's boss.

## Boom Shot (the launcher, id `boom_shot`)
The owner asked for "an angry bird version that also takes my questions" (11 Dec 2026). It is an original launcher in the Hushbreakers city: the Hush has caged the city's bells in forts of silence, and the crew fires booms (balls of sound) from a brass horn. Never the name, characters, art, sounds or look of another game: no birds, no pigs, no slingshot.
- Rules are in `src/lib/arcade/boomShot.ts` (pure). The physics is `src/lib/arcade/boomSim.ts`: planck (Box2D, MIT), a side-on world in metres run in fixed steps, so it runs the same in a test as on the screen. The picture is `world/BoomStage.ts`, built on the street through `HushWorld.stage()`; the screen is `BoomShot.tsx`.
- **The answer loads the horn.** A wall is a question asked through `QuestionGate`. Right first time loads two booms; right after the hint, or said together, loads one. A missed wall holds: no boom, and the question comes back later.
- **Every turn has a fresh fort with three caged bells** (`fort(layout, gentle)`). A cage breaks when a boom strikes it or when it is knocked out of place (`SIM.moved`, `SIM.tipped`). A new fort shape must stand by itself and hold three cages; the suite stands and shoots every shape.
- **Bells can never outweigh the answer.** A bell pays ten gems, capped at `BOOM.share` (30 %) of what the answer paid. Do not raise the cap.
- **No clock on the aim, and a boom that frees nothing takes nothing away.** The screen then says the answer was right and that is what counts.
- **Under ten** (`plan.gentle`): only the low forts, nearer the horn, a bigger boom, the whole flight shown as dots, and the horn already points at a cage (`firstAim`), so a child who only presses FIRE frees a bell.
- The crew in last place frees bells for double.
- Aim: drag anywhere and let go (down lifts the aim, back adds power), or the arrow keys and Space, or the FIRE button. A plain tap never fires.
- `HushWorld.stage(cam, tick)` is for any mode that needs its own scene on the stopped street: it returns a group to build into, moves the camera (with a second place to stand for tall screens), and runs `tick` on every step. `endStage()` empties it.

## Monster modes: Loudling Keep and Roar Ring (owner, 11 Dec 2026)
- The owner asked: "kids love monsters, so build around that. then something like a tower defense"; "look for better already made open source 3d models ... don't invent the wheel"; "i need the game to give the students dopamine rush".
- **The story.** LOUDLINGS (23 of our own, named for sounds: `src/lib/arcade/monsters/roster.ts`) sing grey, sleepy HUSHLINGS awake. Nobody is hurt, nothing is destroyed and no crew loses anything: a tower's "shot" is a note, a woken monster gets its colour back and dances. Keep it that way; the youngest classes play these.
- **Loudling Keep** (`keep`, tower defence; rules `modes/keep.ts`, screen `LoudlingKeep.tsx`, world `monsters/KeepWorld.ts`): a right answer lets the child pick one of three eggs; the Loudling that hatches takes or grows a tower of its crew; then a wave of sleepwalkers comes up the road and the towers sing. **Roar Ring** (`arena`; rules `modes/ring.ts`, screen `RoarRing.tsx`, world `monsters/RingWorld.ts`): each crew has one champion that grows at two and four right answers; its roars colour in a grey giant, which is then seen to be a Loudling.
- **The rush stays inside the evidence rules.** Chance (which Loudling is in the egg, how rare) comes only AFTER a right answer and never changes who is ahead by much; there is no steal, swap or trap; a miss costs nothing and the question comes back; stars are for what the whole class woke; the crew in last place sings for double in the last round; the class wakes the Big Hush together. Do not add a timer, a streak or a per-child score to these modes.
- **The album.** Every Loudling a class has met is kept in the browser (`monsters/album.ts`, one list per class id) and in the play's summary (`hatched`). It is the class's, never a child's. Reading it back from `arcade_plays` across devices is not built yet.
- **Shared between the two** (and for a third monster mode): `modes/core.ts` (crews, turns, the last round, the summary), `monsters/Stage.ts` (the 3D stage; everything moves through `step(dt)`, so a test can drive it), `monsters/MonsterKit.ts` (one model, grey to colour), `monsters/Bits.tsx`, `monsters/monsters.css`, `monsters/LoudSong.ts`.
- **Models** are in `public/arcade/monsters/` with their own `CREDITS.txt`: Quaternius "Ultimate Monsters" and KayKit "Medieval Hexagon Pack", both CC0, with weapons removed. A new model gets a line there and must be CC0 or the owner's own.
- **Tests and headless play.** `scripts/pgtest/arcade-monsters.test.mjs` (rules, whole games many times over, roster against the files, album). To watch a game without a screen: `window.__keep` / `window.__ring` give `state()`, `census()` and `world`; step the world in an ASYNC loop (`await null` between `world.step(0.05)` calls, or the chains of promises inside the world never move on).
- **Not proven yet (11 Dec 2026):** no child has played; the sounds were written without being heard; speed on the classroom laptop is not measured (about 150 to 200 draw calls and 60,000 to 110,000 triangles at medium).

## The looks of the city (themes)
The owner asked for "more styles and themes like that so I can rotate the options" (11 Dec 2026). A look is the same street in other colours under another sky; rules, questions and gems never change with it.
- The looks are plain data in `src/lib/arcade/looks.ts` (no 3D import, so the Games page lists them without loading the city): Echo at dusk, Coral Deep, Sugar Rush, Frost Night. `world/materials.ts` (sky) and `world/HushWorld.ts` (buildings, signs, road, fog, light) paint with the look passed as `ModeProps.look`.
- A mode that plays in the city sets `looks: true` in its `.mode.ts`; the Games page then shows the "City" choice. The default is "A different one each game", which never repeats the last game's look on that computer. A mode with its own scene leaves `looks` out and ignores the prop.
- A new look is one more entry in `LOOKS`: keep its palette to one family of colours (a look with every colour in it reads the same as the others), give it a night sky (the Hush holds the city) and a brighter day sky (the city awake), and look at it in a headless picture before it ships.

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
- `scripts/pgtest/arcade-dash.test.mjs`: Lane Dash's rules over whole games: the dash's share of the gems, no blocks under ten, double for the crew behind, a missed question coming back.
- `scripts/pgtest/arcade-boom.test.mjs`: Boom Shot: every fort stands until it is hit, hundreds of real shots come to rest, the same shots end the same way, the bells' share of the gems, the kind fort under ten, whole games.
- Headless play: mount the screen in a Vite page outside the repo, drive the world with `window.__hush.world.step(0.05)`, read `window.__hush.state()`, and click through the DOM (the automation's own clicks are too slow for the question clock).
