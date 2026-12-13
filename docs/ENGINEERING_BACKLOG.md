# Happy English Club — Engineering Backlog (Phases 1–4)

Status tracked against [Research: Teaching and games](https://claude.ai/artifact/PEjMnNSdGePwLH9wsY9c11) and `main`.

## Phase 1: Protect the learning principles

| # | Item | Status | Notes |
|---|---|---|---|
| 1.1 | Answer and explanation card after every question, in every game | Done | Live across Speak & Play and Arcade |
| 1.2 | Hint on every retry, all classes; trap answer explained | Done | PR #152 |
| 1.3 | Missed questions return within the same game, 3+ questions later | Done | QuestionGate queue |
| 1.4 | Missed questions return next game; right ones ~1 week later | Done | GateLog + spaced history |
| 1.5 | Crews ranked, never children; no double points for the crew behind | Done | PR #152 |
| 1.6 | Microphone never marks a child wrong; off by default for ages 4–6 | Done | Spoken grace & level floor |
| 1.7 | Each child's record for teacher only, A–Z; class rate against 70–85% | Done | TeacherGames Progress |
| 1.8 | Ages 4–6 never type or build written tiles in games | Done | `planFor` + `QuestionPanel` |
| 1.9 | Review quiz floor: levels 0–1 only listen, point, match, trace, copy, say | Done | `quiz-level.ts` + `quiz-floor.test.mjs` |
| 1.10 | Explanation required and ~15 words in the question sheet | Done | `src/lib/arcade/sheet.ts` (`needsExplain`) |
| 1.11 | "Go over the answers" step for paper quizzes on the run sheet | Done | `src/lib/lessonPack/runSheet.ts` (`GO_OVER_STEP`) |
| 1.12 | Spell Vault follows the same rules (hint, no doubles, book words, records) | Done | PR #183 |

## Phase 2: Improve speaking instruction

| # | Item | Status | Notes |
|---|---|---|---|
| 2.1 | 4-3-2 / retell with 3 partners, New partner card, Big Question repeat, fluency-check homework | Done | PRs #69, #78 |
| 2.2 | Drop the second talk set (75–82 min) from standard decks | Done | Enforced in `lesson-decks-revamp.test.mjs` |
| 2.3 | OD1 60/45/30 s talks use a 3–4 picture strip | Done | `talkPictureStrip` + `TalkPictureStrip` across all 99 OD1 timed talks |
| 2.4 | Pause measures without words: speech seconds, long pauses/min, seconds between pauses | Built | `audioFluencyMeasures` in `videoHomework.ts` (audio-only VAD without transcripts) |
| 2.5 | Check word counts against people: 15–20 child clips transcribed by hand | To do (field) | Owner + 2nd labeller before trusting WPM |
| 2.6 | Fluency checks per child linked in Speaking Journey tab | Done | `<FluencyChecks studentId />` in `StudentJourneyTab.tsx` |
| 2.7 | All crews answer at the same time (signal, board, act it out) | Done | Simultaneous Turns mode (`phase2.ts`, `QuestionPanel`, `TeacherGames`) |
| 2.8 | Class "beat last week" goal or cooperative last round | Done | `beatLastWeekGoal` + live Class Goal HUD & Cooperative Final Round |
| 2.9 | Picture options read aloud for ages 4–6 | Done | Studio TTS auto-read + photo tiles & Hear buttons for band 0 |
| 2.10 | Seconds per question measured, keeping 15 min at 15–20 questions | Done | `QuestionGate` elapsed seconds + live pacing chip & Progress summary |

## Phase 3: Validate the adaptive quiz

| # | Item | Status | Notes |
|---|---|---|---|
| 3.1 | Several formats per level with counts and word limits | Done | Ladder + floor live (`quiz-level.ts`) |
| 3.2 | Track each child's misconceptions (error type per wrong answer) | Done | `classifyQuizError` + `buildMisconceptionSummary` in `quizAnalytics.ts` & `QuizAnalyticsCard` |
| 3.3 | Too easy / About right / Too hard tied to 70–85% marked score | Done | `ONLINE_HARD = 0.70`, `ONLINE_EASY = 0.85` in `quiz-level.ts` |
| 3.4 | Check starting levels against real results after 3 quizzes/class | To do (data) | Awaits live marked quiz submissions |
| 3.5 | Compare scores on items asked again 2–4 weeks later | Done | Spaced recall 2/4/8 + `buildQuizSpacedRetention` report in `QuizAnalyticsCard` |

## Phase 4: Evaluate

| # | Item | Status | Notes |
|---|---|---|---|
| 4.1 | Baseline before the pilot: fluency check, quiz retention, game accuracy/class | To do | Needs field checks (2.5, 3.4, 3.5) |
| 4.2 | One term: one class on new approach, one control class | To do | Owner selects the two classes |
| 4.3 | Report: week-later items vs others; quiet children's turns | Done | `arcadeRetentionReport` & `quietChildrenTurnsReport` in `phase4Report.ts` & `Progress.tsx` |
