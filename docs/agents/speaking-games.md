# Speaking games ("Speak & Play") (owner, 10 Dec 2026)

Read this before changing `src/lib/speakGames`, `src/components/speakGames`, `/student/games`, `/games-preview`, or the `speak_*` tables and functions.

## What the owner asked for and agreed

The owner's aim: "my students will be fluent speakers of English", through games the children want to come back to, built for each class from that class's own content. Seven decisions (grill round 1, owner: "yes to all", 10 Dec 2026):

1. Class first, home second. A 5 to 10 minute game on the big screen in class; the same games at home on the parent's phone, reached from the lesson report link with no password.
2. The voice is the only controller. A child scores only by saying the answer aloud. No tapping an answer.
3. Three games first: Speak Sprint (race the clock), Treasure Talk (chests, missed tasks return), Team Showdown (two teams, one screen, in class).
4. Teach Pip: the child teaches the mascot the unit's big idea aloud; Pip only asks, never marks; the teacher approves a draft result.
5. Game points go on the same class leaderboard with a daily cap; a daily speaking streak; each class's top speaker of the week on the reception TV.
6. The youngest classes (no decks in the app yet, cannot read) come second, with a picture-and-say version using real photos only.
7. About 15 minutes of games and one Teach Pip talk per child per day.

Built so far: the engine, the database, Speak Sprint, Treasure Talk, the games home (`/student/games`), Team Showdown (`/teacher/speak-games`), the preview. Not built yet: Teach Pip, the TV's top speaker, the youngest classes' version.

## Rules

- **Nothing is written by a model and nothing about a task is stored.** Every task is lifted in the browser from a slide of the class's own lesson decks (`bank.ts`). A deck that changes changes its games. Do not add a task table or generated tasks.
- **Only the voice scores.** No button may count as an answer. "I don't know" is a miss; "I have finished" only stops the listening. The typed ear (`listen.ts typedEar`) exists for the preview page and the suites only; the signed-in page never passes `typed`.
- **`hear.ts judge` is the one place a spoken answer is judged.** A grammar fix is strict: the whole right sentence, and never when what was heard matches the mistake on screen at least as well. The speech engine is never given the right answer as a phrase to expect for a fix or a join (`listen.ts`, `games.ts phrasesFor`).
- **A task must be fair to say.** `bank.ts` leaves out a fix whose correction cannot be heard (a comma, an apostrophe, your/you're), a question that needs its page ("Does Kiki have a ball?"), a clue that contains its own answer, and any line with a child's name slot. `speak-games.test.mjs` builds the bank from every unit in the repo.
- **In class the teacher decides.** Team Showdown (`showdown.ts`, `TeamShowdown.tsx`) names the child whose go it is: the next in the team's line, never whoever shouts first, so every child speaks. The microphone only suggests (its words, a highlighted button); the teacher's tap or Y / N is the answer, and the game runs with no microphone at all (`listen.ts noEar`). The right words are shown to the class only when a square closes, never while the other team may steal it. Each child's own answers are filed (`speak_class_finish`): class points go to the child who spoke, not to a team.
- **Silence is not a wrong answer.** Nothing heard gets one more go, said once; only then is it a miss. A task the Sprint clock cut off before the child could speak is not an answer at all.
- **The microphone is open only while a task is listening**, is asked for by the child's tap on Play, and is closed when the game ends. Nothing is recorded or kept: sound goes to the speech engine and only words come back. Azure bills the seconds it is sent, so never stream a whole game.
- **The database does every sum that matters** (migration `20261211100000_speak_games.sql`): class points (5 per task said right, at most 40 a game and 100 a day, as `point_transactions` type `engagement`), coins (never more than the right answers could bring), the day streak, each task's box. The numbers live in `speak_limits()`. `ladder.ts` mirrors the arithmetic for the screen; `speak-games-db.test.mjs` holds the two together. Tables are read-only to the browser; writes go through `speak_finish` (home: `can_view_student`, and the child must be in the class today) and `speak_class_finish` (class: a teacher of that class).
- **No child is compared with a classmate on the games' screens.** A family sees its own child's line and the class total only (`speak_class_week`).
- **The numbers are starting choices, not research.** Start skill 35, step 6, three in four right, boxes 1/2/4/8/16 days, a scripted word counted as said at accuracy 40, 1.3 s of quiet to end an answer: tune them from `speak_plays` and real plays, never by feel.
- **Pictures:** a name task shows a photo only from `pictures.ts` or the first words' `photos.ts` (real photos with credits). No emoji, no drawings that teach a word. The chest in Treasure Talk is game furniture, not teaching content.
- **Vietnamese is a draft** (`copy.ts`, every line `draft: true`), shown beneath the English for the bands that read it and for a family login.
- **Motion** follows `apple-design` and the motion level: springs from `fx/motion.ts`, a bounce only on a reward (a right answer, the chosen chest), nothing moves under calm or off. The win scene is a Remotion composition (`remotion/WinScene.tsx`) played once by the Player, muted so it starts by itself; with motion calm or off it opens on its last frame. Remotion's free licence holds while HEC is three people or fewer (see `leaderboard/remotion/BoardPlayer.tsx`).
- **The game stage is the design system's dark palette** (`.dark` around an inner `data-hec-theme="ivory"`), never colours of its own.

## The preview

`/games-preview` needs no sign-in, reads nothing from the database and saves nothing (`memoryStore`). Team Showdown is on it too, with invented children and the two buttons as the judge. It never asks the school's speech key: it listens with the browser's own speech recognition, or a text box with `?typed=1`. `?book=od1|od2|od3|rh3|ielts`, `?unit=N`, `?vi=1`. `?book=first` plays the youngest classes' first words. The Grammar Coach card is on it for every book with decks.

## The youngest classes: first words (owner, 11 Dec 2026)

Stars, Stars 2 (Oxford Phonics) and Mars (Look 1) have no lesson decks in the app, and their books' word lists are not published anywhere we may copy from. The owner chose "Use common first words" on a card (the other choices were sending the books' word pages, or leaving these classes for now).

- **Which classes.** A class plays from the first words only when it has no decks AND is still learning to read (`wordSets.ts usesFirstWords`: level 0 or 1). An older class with no decks still waits for its own slides. The day a young class gets decks, it plays from them by itself.
- **The words** are in `src/content/speakWords/firstWords.ts`: everyday words in themes, a theme standing where a unit stands (the picker, the 1, 2, 4, 8 spacing, the progress lines). They are NOT from the classes' books; say so wherever a teacher or the owner reads about them (`firstWords.teacher` on the teacher's page). The school's own word pages can replace the themes later in the same shape.
- **Each word is two tasks**: name the photo ("What is it?", said aloud), then say the sentence back ("It's a cat."). Both are ordinary `name` and `echo` tasks, so every game and the database treat them as any other.
- **A word needs a real photo a small child would name with that word and no other**, chosen by eye. A word with none is left out, never drawn, and never given a near photo (turned down on 11 Dec 2026: coat, finger, foot, hair, head, mouth, sun). The sentence matches the photo: two dogs are "They are dogs."
- **These photos are kept apart from the lesson decks' list** (`src/content/speakWords/photos.ts`, not `lessonDecks/pictures.ts`), so a deck word with the same spelling ("train" the verb) cannot pick one up by itself. The files and credits share `public/deck-photos` and its credits page. To add one: `scripts/deck-pictures` as for the decks (candidates, look at every sheet, final), then the line in `photos.ts`. Commons searches return unsuitable photos for some words (bodies, medical pictures): look at every sheet yourself and never commit the review folder.
- **On a miss** in a class that cannot read yet, the photo stays on screen and the right word is said aloud once (`TaskTurn.tsx`): a child who cannot read "doll" learns nothing from seeing it written. Not in Team Showdown, where the teacher says it.
- **Sound-alikes.** `accept` may hold a true sound-alike the listening writes for one word said alone ("flour" for flower), never a common word a child says anyway ("I" for eye).
- **No Teach Pip** for a first-words class: there is no big idea to ask about, so the card is not shown.
- **Not proven (11 Dec 2026):** no child of four to six has played. One short word said by a small child is the hardest thing for the listening to hear right, so in class use Team Showdown (the teacher decides) until `speak_plays` shows how often a right word is refused.

## Grammar Coach (owner, 11 Dec 2026)

The owner asked for "a grammar teacher built as a game also. It has to be very illustrative and highly explanatory". It is a fourth speaking game (`coach.ts`, `GrammarCoach.tsx`), one rule at a time from the class's own `grammar` slides.

- **Nothing is written by a model here either.** The rule's line, its pattern, the reasons, the examples and the usual mistakes are the teacher's slide; the gap sentences are the worksheet that follows that slide (`worksheet.slide === slide.title`). `coach.ts` imports only the decks' types, `bank.ts` and `ladder.ts`. A slide that changes changes its lesson. To improve a lesson, improve the slide or its worksheet (the lesson decks' own rules apply).
- **A rule is a lesson in four steps.** See it (the rule in one line with its pattern as blocks, then why, with the slide's "Vietnamese speakers" paragraph set apart as a tip, then up to three examples with the words that matter lit), say it (two examples said back), choose it (a sentence with a gap and the words to choose from: the child SAYS THE WHOLE SENTENCE, the words are never buttons), fix it (the class's usual mistake said right).
- **After every miss the screen shows why**: the wrong and the right sentence with the changed words marked (`wordDiff`), the slide's own reason, then "Say it once more" with the right sentence in view, and the pattern again underneath. Only the first try is filed.
- **Which rules.** A slide becomes a lesson only when it has at least four tasks that can be said aloud and two of them are more than repeating (`COACH_MIN_TASKS`, `COACH_MIN_THINKING`). On 11 Dec 2026 that was 207 rules, at least one in every unit of every book. The IELTS decks have few worksheets with gaps, so their rules are say it and fix it only. Two slides of one unit with the same name are one rule.
- **The tasks are ordinary tasks.** Say-it and fix-it tasks are the class bank's own (same id, so one record of a sentence whichever game asked it). A choose-it task is a `fix` to the ear with a `gap` to draw, under its own id (`deck:gap:...`). A wrong word that only adds to the right one ("might TO go") must be the mistake on screen, because `hear.ts` refuses only that one sentence when every right word was said (`gapTask` puts it first).
- **Lit words** come from the example's own note when it is written as a change ("I am -> I'm") and from the words the slide's usual mistakes get wrong (`ruleWords`). Nothing is lit when that would be most of the sentence.
- **Progress is the child's own record**: one star once a rule was played, two when half its tasks were last said right, three when every task is learned (box 3). A second play asks what was missed first, then what was never tried. No child is compared with another.
- **The database learns only the game's name** (`20261211120000_speak_grammar_coach.sql`: 'grammar' in the play table's check and in `speak__apply`, which is otherwise the first migration's function word for word). Points, coins, limits and boxes are the other games'. Cloudflare may publish the page a few minutes before the deploy applies the migration; in that gap a Coach save is refused as an unknown game and nothing is lost but that play.
- **Classes that cannot read yet** hear the rule and the examples by themselves (`readAloud`); the long reasons are read only when Listen is tapped. First-words classes have no grammar slides and no Coach.
- **Not proven (11 Dec 2026):** no child has played it. It is a home and one-child game; in class a teacher can put `/student/games` or the preview on the board and let children take turns, but there is no team version yet.

## Teach Pip (owner, 10 Dec 2026)

The owner asked for homework where the child teaches a model an idea from the lessons ("for example kindness") and it "keeps asking them questions". Agreed the same day: the learner is Pip, the mascot, who talks back live but **only asks**; the teacher approves a draft result; one talk a child a day.

- **Pip only asks.** Pip never teaches, corrects the child's English, praises or marks. The rules the model is given, the fixed first line, the fixed closing lines and every check on what the model returns are in `supabase/functions/_lib/teach-pip.ts`. `cleanSay` cuts a reply back to one question and replaces anything else with a plain question; do not loosen it to let the model "encourage".
- **What Pip asks about** is the unit in play: its big question and `Unit.generalizations` (the teacher's planned understandings, at most six). They go to the model and the teacher, never to the child. The topic comes from the deck in the browser, so `cleanTopic` treats it as outside text.
- **The result is the teacher's.** After a talk the model drafts, for each idea, explained / partly / not yet with the child's own words quoted (`cleanDraft` drops a quote the child did not say and takes back an "explained" without one). The draft is in `pip_talks.draft`, which only staff can select. The child and the family read `pip_home`, which gives a talk's count of ideas and the note only after `pip_review` (the teacher's ticks). Never show a child anything a model wrote about their talk.
- **Off until an admin switches it on** (`pip_settings`, the switch is on `/teacher/speak-games`). Each talk spends the school's Claude credit; the function records the tokens of every talk and the teacher's page shows the month's figure. `teach-pip` starts with `requireSpender`.
- **Money and points.** `pip_close` (service role only) pays 10 class points once the child has spoken three times, inside the games' 100 a day, and counts the day for the streak. A talk does not use the games' fifteen minutes. A talk Pip stopped for a concern pays nothing and is listed first for the teacher.
- **A concern.** If the child's words suggest they are being hurt, in danger or very upset about real life, the model sets `concern`; the talk ends with a fixed line telling the child to speak to the teacher or a grown-up they trust, and the teacher's list flags it. That flag is a prompt for a person to read the talk, nothing more.
- **Screens.** `TeachPip.tsx` (the talk: Pip's question is read aloud before the microphone opens; a turn ends after 3.5 quiet seconds once something was said, or on the child's button), the card and past talks in `SpeakGames.tsx`, `PipReview.tsx` on the teacher's page. The preview uses `previewPip()`: four set questions, no model, nothing saved.
- **Not proven (11 Dec 2026):** no real child has talked to Pip; the model's questions have not been read on real talks (read the first ten talks before trusting the prompt); the teacher's screen has been type-checked and its database calls tested, but not seen against the live database; the cost per talk (10 to 20 US cents at list price for ten questions and a draft) is an estimate until `pip_queue`'s month figure has real talks in it.

## On the reception TV (owner, 10 Dec 2026)
- Each class's top speaker of the week has a scene on the reception TV, "Top speakers this week": the child who said the most right answers out loud since Monday, from `speak_plays`. The rule and the scene live with the TV (`docs/agents/files-docs-reception.md`, `_lib/reception-speakers.ts`, `public/reception-tv/speakers.js`). It is the one place a child is compared with classmates; the games' own screens still compare a child only with their own past. A Teach Pip talk adds nothing to it (its row carries no right answers).

## Not proven yet (10 Dec 2026)

- Real microphones and real children: Azure's scripted assessment of a child's voice, the pass marks, the pauses, Zalo's in-app browser (the page asks to be opened in Chrome or Safari), iPhone Safari's speech recognition as the fallback.
- A family login made from the report link may hold no role; `get-speech-token` refuses a login with no role, and the game then falls back to the browser's own listening.
- Azure's price was not readable on Microsoft's page on 10 Dec 2026 (shown as "$-"). A community answer of Nov 2025 gives about 1.32 US dollars per audio hour, with pronunciation assessment inside that price; the price page lists it as an add-on. Confirm in the Azure portal before quoting a cost.

## Tests

`speak-games.test.mjs` (hearing, bank, ladder, level), `speak-games-db.test.mjs` (the migration: who may save, caps, streak, boxes), `speak-games-play.test.mjs` (the home games' rules, a whole Team Showdown, the record, the wording, the wiring), `teach-pip.test.mjs` (what Pip may be told and may say, what a draft may claim, the wiring), `teach-pip-db.test.mjs` (the migration: who reads what, one talk a day, the approval, the points), `reception-speakers.test.mjs` (the TV's top speaker of the week), `speak-first-words.test.mjs` (the youngest classes: every word has its photo and credit, the tasks, a whole game from any theme, the wiring). `speak-coach.test.mjs` (Grammar Coach: names and patterns, what a miss shows, gap rows as spoken tasks, every rule and task of every unit in the repo, one play, progress, the wiring), `speak-coach-db.test.mjs` (its migration: the game is saved like any other, unknown games still refused).
