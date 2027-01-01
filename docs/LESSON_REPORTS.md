# Lesson reports (21 Nov 2026)

A daily report of what happened in a lesson, for the teacher first and then for each family.
Database contract: `supabase/migrations/20261121130000_lesson_reports.sql` (read its header);
suite: `scripts/pgtest/lesson-reports.test.mjs`.

## Owner's rulings (21 Nov 2026)
- The lesson monitor transcript (in-class pseudo-names included) may go to Claude to write the draft.
- Context for the draft, all of it: the transcript; photos a teacher or TA took of the screen,
  whiteboard, worksheets and other material (`lesson_report_photos`); student work uploaded from the
  lesson's start to **30 minutes after its end** (`student_work`, with its OCR text); attendance;
  points given in that lesson; homework set that day and recent homework results; target words if any.
- A child's part comes from the app's records plus the teacher's line. The AI MAY suggest moments where
  the teacher names a child ("name moments"); staff only, each accepted or deleted by the teacher.
- Since 11 Dec 2026 (owner: "it must contain real details from the class") a child's part is written from the
  child's OWN lines of the recording too: a second read beside the draft's (`_lib/child-highlights.ts`), in which
  the model points at lines and the app copies every quote. Rules, spending and what is not proven:
  `docs/agents/recording-and-voice.md`, "Each child's part of the lesson report comes from the child's own lines".
- Since 1 Jan 2027 a family's line stands only on what the child said, what the child wrote, or what the teacher
  tapped (`lesson_child_taps`). Otherwise it stays empty and the page asks the teacher. Same section, last bullet.
- The AI proposes 2-4 objectives; the teacher confirms them.
- Approval sets an auto-marked review quiz as the class's homework.
- Nothing reaches a family before a teacher approves. Another child's work or part never reaches a family.

## Stages
- **A - draft and teacher review.** Photo capture (teacher/TA), edge function `lesson-report-draft`,
  the teacher's review-and-approve screen. Writes through `lesson_report_claim` / `lesson_report_finish` /
  `approve_lesson_report`.
- **B - families.** What a parent and a child see: `get_lesson_reports_for_student` (class_part + that
  child's part only) and edge function `lesson-report-file` for the shared photos and the child's own work.
- **C - review quiz.** `get_lesson_review_quiz` (no answers) and `submit_lesson_review` (marks, grades the
  homework, awards points through `award_homework_points`), rendered in the Homework section.

## What the lesson set out to teach (`20261121150000`, `20261121151000`)
- `curriculum_lessons` holds one row per course-book lesson (Oxford Discover 2e Level 3 so far: 90 rows,
  Get Ready / Read / Understand / Communicate per unit, Big Question and Wrap Up per unit pair), generated
  from the school's own Teacher's Guide by `scripts/build-curriculum-seed.mjs` - objectives, words, reading
  strategy, grammar point, skills focus, Big Question and Student Book page, no teaching notes. Any staff
  member reads it; only an admin changes it. Another level is another generated seed migration.
- `session_lesson_plans` says which of those a session covered, set on the review screen ("What this lesson
  covered", which suggests the lesson after the class's last one). Staff of the session only; who and when
  are the server's.
- `lesson-report-draft` reads the plan as the caller and passes it as `planned_lessons` in the evidence;
  the instructions make it the starting point for the 2-4 objectives and say a plan is intent, never proof
  (no evidence means `unknown`). No plan, or a database without the migration, builds exactly as before.
- `scripts/pgtest/curriculum-lessons.test.mjs` runs both migrations.

## The draft body (`lesson_report_drafts.body`, written by A)
Every family-facing text has an English field and a `_vi` Vietnamese field.

```jsonc
{
  "schema": "hec-lesson-report-draft/1",
  "lesson":     { "title": "", "title_vi": "", "summary": "", "summary_vi": "" },
  "objectives": [ { "text": "", "text_vi": "", "met": "yes|partly|no|unknown", "evidence": "" } ],   // 2-4
  "taught":     [ { "topic": "", "detail": "", "detail_vi": "" } ],
  "words":      [ { "en": "", "vi": "", "example": "" } ],
  "structures": [ { "pattern": "", "example": "" } ],
  "activities": [ { "name": "", "description": "", "description_vi": "" } ],
  "gaps":       [ { "issue": "", "kind": "misconception|gap|grammar|vocabulary|pronunciation",
                    "who": "class|some", "evidence": [ { "t": 0, "quote": "" } ], "suggestion": "" } ],  // staff only
  "class_focus":[ { "en": "", "vi": "" } ],          // the gaps, softened, for families
  "students":   [ { "student_id": "", "highlight": "", "highlight_vi": "", "focus_next": "", "focus_next_vi": "",
                    "work_ids": [], "points": 0, "attendance": "Present|Late|Absent|Excused|unknown",
                    "name_moments": [ { "t": 0, "quote": "", "why": "" } ],                      // name_moments: staff only
                    "evidence": { "level": "rich|some|thin|none|absent", "by": "model|rules|records|none",
                                  "focus_by": "model|records|", "note": "",                      // evidence: staff only
                                  "used":  [ { "t": 0, "quote": "", "how": "named|tapped|mic|teacher|work|points", "after": "" } ],
                                  "maybe": [ { "t": 0, "text": "" } ] } } ],
  "parents":    { "tips": [ { "en": "", "vi": "" } ], "ask_your_child": [ { "en": "", "vi": "" } ],
                  "next_lesson": { "en": "", "vi": "" } },
  "homework":   [ { "homework_id": null, "title": "", "due_date": null } ],
  "photos":     [ { "photo_id": "", "share": true, "caption": "", "caption_vi": "" } ],
  "quiz":       { "title": "", "questions": [ /* see below */ ] },
  "sources":    { "transcript": true, "transcript_lines": 0, "transcript_note": "", "photos": 0, "works": 0, "attendance": 0, "points": 0,
                  "children": { "engine": "hec-child-highlights/2", "at": "", "mode": "careful|light|off", "lines": "ok|none|failed",
                                "second_read": "ok|partly|timeout|no_time|failed|no_key|off|nothing_to_read|error", "model": "",
                                "calls": 0, "calls_ok": 0, "children": 0, "by_model": 0, "by_rules": 0, "records_only": 0, "nothing": 0,
                                "sure_lines": 0, "mic_lines": 0, "mics_believed": false, "refreshed": true } }
                // transcript_note only when there is no transcript (e.g. an admin built it: only the lesson's teacher reads it)
                // children: how each child's part was written (codes and counts only); refreshed only after "Write the children's parts again"
}
```

## What approval stores (A's screen calls `approve_lesson_report`; B and C read it)
- `class_part` = `{ schema: "hec-lesson-report/1", lesson, objectives (text, text_vi, met), taught, words,
  structures, activities, class_focus, parents, homework, photo_captions: {photo_id: {caption, caption_vi}} }`.
  Never `gaps`, `name_moments`, `evidence` or `sources`.
- `staff_part` = `{ gaps, name_moments_accepted: [{student_id, t, quote}], sources, model }`, and
  `children_evidence: [{student_id, level, by, used: [{t, quote, how}]}]` when a child's part came with evidence
  (what each approved part stood on; staff only).
- each child's `part` = `{ highlight, highlight_vi, focus_next, focus_next_vi, attendance, points, work_ids,
  teacher_comment }` - `work_ids` only that child's own `student_work` ids. Never `evidence`.
- `p_photo_ids` = photos the teacher ticked to share.
- `p_quiz` = `{ title, body?, due_date?, points?, questions }`.

## Quiz questions (`lesson_review_quizzes.questions`)
```jsonc
{ "id": "q1", "kind": "choice|gap|order|fix|transform|combine|write", "prompt": "", "prompt_vi": "",
  "options": ["", ""],        // choice: the choices; order: the pieces, shuffled; [] for every other kind
  "answer": "",               // choice/gap: the text; order: the pieces joined by one space;
                              // fix/transform/combine: the whole correct sentence; write: a model paragraph
  "accept": [""],             // gap: other spellings; fix/transform/combine: other correct sentences
  "start": "",                // transform, optional: the words the answer must begin with (shown to the child)
  "frames": [""], "min_words": 0, "min_sentences": 0,       // write: starters and length (shown)
  "checks": [{ "label": "", "label_vi": "", "any": [""] }],  // write: label shown; any = words that pass it (hidden)
  "recycled_from": "",        // staff only: the earlier lesson's date for a spaced-recall item
  "explain": "", "explain_vi": "", "objective": 0 }
```
Marking (C, in SQL): choice/gap/order compare trimmed, case-folded, inner spaces collapsed, trailing .!? dropped.

### Questions that grill grammar and writing (owner, 9 Dec 2026; `20261209160000_review_quiz_grammar_writing.sql`)
The owner found the quizzes "too basic": almost all choice / gap / order on vocabulary and spelling. Now:
- `fix`: the class's own mistake (from the gaps' quotes), one per sentence, which the child rewrites whole. The child
  must find and fix it themselves (a prompt, not a recast: the speaking fluency research, 9 Dec 2026).
- `transform`: rewrite in another form with the lesson's grammar, from the `start` words. `combine`: join two
  sentences with a linking word. All three are marked by the SENTENCE rule (`lesson_quiz_norm_sentence`):
  punctuation, case, curly apostrophes and contractions (don't = do not, it's = it is) do not matter;
  the answer or anything in `accept` counts.
- `write`: a guided paragraph. Right when it has `min_words` words, `min_sentences` sentences (pieces between
  . ! ? with letters) and passes every check (one of `any` appears as whole words). The result returns
  `words`, `sentences` and each check with `ok`, so the child sees exactly what to add; the teacher sees the text.
  Nothing a model writes about the child's work reaches the child: the marks are the database's.
- How many of each kind is now set per class (next section); `cleanDraft` drops a fix with nothing to fix or a
  transform whose answer does not begin with its start words.
- Spaced recall: the draft's evidence carries `earlier_lessons` (`earlierLessons`), the class's grammar and
  vocabulary gaps from its approved reports 2, 4 and 8 lessons back; 2 items come from there, with `recycled_from`.
- Tests: section H of `lesson-reports.test.mjs` (marking, what the child sees, the whole submit), "grill" cases in
  `lesson-report-approval.test.mjs` (the draft's checks, recall, the review screen and the approval mapping).

### Sized to each class, warm up to stretch (owner, 10 Dec 2026: "TOOOO EASY"; `20261210230000_quiz_level.sql`)
The owner printed Venus's spare quiz and found it far too easy. It was drafted under the old one-line prompt, and
nothing had ever matched a quiz to a class's level: a 5-year-old's class got the same shape as a 12-year-old's.
- **Level** (`supabase/functions/_lib/quiz-level.ts`, imports nothing): 0 to 8 from the class's book
  (`classes.curriculum`: phonics 0, Look N = N, Oxford Discover / Reach Higher N = N+1, IELTS 6) or else its ages
  (`age_range`), capped for very young classes and raised for teenagers; no book and no ages = level 3, said so.
  `LEVELS` gives each level its number of questions, warm-up items, choice items allowed, fix and stretch items, the
  shortest put-in-order sentence, and the paragraph's sentences and words. These numbers are the school's own starting
  choices, not a study's: change them there, and the tests say what moved.
- **Step**: up or down by 1 from each of the last 3 approved quizzes (at most 2 either way). The teacher's word wins
  (`lesson_quiz_feels`: Too easy +1, About right 0, Too hard -1, on the report page of the lesson that STARTED with that
  quiz); else the children's online marks when 3 or more did it (85% or more +1, 50% or less -1).
- **Ladder**: warm up (gap written FROM MEMORY, few choice items, options of the same kind), think (find the mistake,
  from the class's own mistakes), stretch (rewrite, join, put in order of single words), then the paragraph. Half or
  more come from the class's real mistakes, this lesson's or the spaced-recall ones. The draft's evidence carries
  `quiz_level` (the numbers and the reasons) and the prompt asks for exactly that.
- **Checks** (`cleanQuiz`, no model): a question is LEFT OUT, with its reason, when its answer is in its own words or
  printed in another question (gap, choice), a choice has fewer than 3 different options, an order has chunks instead
  of words or is shorter than the level asks, a fix sentence is a different sentence rather than one small mistake,
  there are more of a kind than the level asks, or the quiz is longer than the level asks. The kept questions are
  stored in ladder order. `quiz.level` in the draft keeps the level, the reasons and the left-out questions; the
  report page shows them to staff only ("How hard the quiz is", `QuizLevelPanel`), with the three feel buttons.
- Paper: `src/lib/lessonPack/paper.ts` prints the same ladder with its rung beside each heading (rules in
  `docs/agents/lesson-pack.md`).
- Tests: `lesson-quiz-level.test.mjs` (levels for the live classes, steps, the old Venus quiz losing its guessable
  items, every check, the three sample quizzes in `fixtures/quiz-level-samples.json` kept whole) and
  `quiz-level-feel.test.mjs` (the feel table and its functions: which quiz, who may, RLS).

### Children who cannot read or write yet (owner's research review, 11 Dec 2026; `20261211220000_review_quiz_pre_readers.sql`)
The review found that levels 0 and 1 (Stars, Stars 2, Mars) still asked for gaps written from memory, a mistake to
fix and a short paragraph, from children of 4 to 6. The owner's rule: these levels **listen, point, match and trace
only; nothing is written from memory**. The formats and counts are the table in "Research: Teaching and games", Piece 3.
- **The floor** (`quiz-level.ts` `QuizFloor`, `FLOOR_TOP = 1`): level 0 = 6 questions (3 listen, 1 match, 1 trace,
  1 say); level 1 = 8 (4 listen, 2 of them words to circle, 1 match, 1 trace, 1 copy, 1 say). The floor belongs to
  the CLASS (its book and ages), not its scores: a class that starts at 0 or 1 never steps above 1, and a class that
  starts at 2 or more never steps below 2. The reason is in the level's `why`, which the teacher reads.
- **Five kinds**: `listen` (`heard` is said aloud; the child chooses from `options`, shown as photos, or as written
  words when `show` is "word"), `match` (three photos and their words; `answer` is the words in order, joined by one
  space, written by the app), `trace` and `copy` (`answer` is the word), `say` (`prompt` is the question the adult
  asks, `picture` the word whose photo is shown, `answer` a model answer).
- **Only real photos** (`src/lib/lessonQuizPictures.ts`): the first words' and the lesson decks' photos in
  `public/deck-photos`. The edge function cannot import from `src`, so the words are copied to
  `_lib/picture-words.ts` by `node scripts/quiz-picture-words.mjs`; the draft's evidence carries them as
  `quiz_pictures` for a class on the floor. `cleanQuiz` leaves out a photo question with a word that has no photo
  (these children cannot read the word instead), every written kind on the floor, and every floor kind above it.
  Where a level has no room for a kind it becomes the nearest one it has (copy is traced; a word to circle becomes
  photos when every word has one).
- **Marking** (SQL): listen as a choice, copy as a gap, match as an order. `trace` and `say` count once done (any
  answer sent): the adult beside the child is the judge, as with the microphone in the games. The child's side gains
  `heard`, `show`, `pictures` (a match's photos in order; its `options` come back shuffled), `word` and `picture`.
- **The child's screen** (`QuizFloorQuestion.tsx`): the device says the word (browser speech, nothing recorded); the
  line above each question tells the adult what to do, in English and Vietnamese. **The teacher's editor** has the
  five kinds, and warns under a question when a word has no real photo.
- **Paper** (`paper.ts`, `hec-docs` question-list `layout`): one block, "Listen and do", said aloud by the teacher:
  photos to circle, photos and words to join with a line, a pale word to trace, a word to copy, and a "Said it" box
  the teacher ticks. The key prints what to say and marks the right one. After changing the template or its styles
  run `npm run build:app` in `hec-docs`.
- Tests: `quiz-floor.test.mjs` (photos, every check, the player's rules, approval, the sheet and key through the real
  document engine), section I of `lesson-reports.test.mjs` (marking; the seven older kinds unchanged),
  `lesson-quiz-level.test.mjs` (the floor's levels and steps; Stars is on the floor, Mars moves to `BRIDGE`).
- Not done: no child has used it yet; whether 3 choices is right for age 4 and whether a tracing pad on a phone is
  worth having are for the first classes to show.

### First sentences: Look 1 bridge to Oxford Discover 1 (owner, 17 Dec 2026; `20261217020000_mars_first_sentences_bridge.sql`)
Mars (Look 1, grade-2 primary, transitioning to Oxford Discover 1) outgrew the pre-reader floor: tracing/copying
single words and tapping a single heard word were too easy, and the children need short, creative sentences and
gradual grammar structure built around context-based inquiry and activity-based learning.
- **The bridge** (`quiz-level.ts` `BRIDGE`, `BRIDGE_LEVEL = 1`, `BRIDGE_UP = 2`): a `Look` class at level 1 gets 10
  questions: `3 listen` + `1 say` + `2 warm` (`choice`/`gap`, `choice_max = 2`) + `1 fix` + `2 stretch` (`order` 4+
  words, `transform`, no `combine`) + `1 write` (`write_sentences = 3`, `write_words = 10`). It never drops back
  down to tracing/copying, and steps up to level 2 (Oxford Discover 1's quiz) only after two "too easy" signals.
  `Oxford phonics` classes stepped up to level 1 stay on the floor.
- **Harder listening and inquiry** (`cleanBridgeListen`, `mixOptions`): `listen` always speaks a whole sentence or
  question (4+ words, never one word): either an inquiry riddle (`show: "picture"`, clues without naming the answer),
  a grammar-contrast sentence (`show: "word"` with 3 sentences differing by one grammar detail), or a question-answer
  match (`show: "word"` with 3 short answers). `mixOptions` shifts answers away from position 0 so the child cannot
  always tap the first choice. `say` is an activity-based home detective task; `write` asks for 3 creative short
  sentences inside the story.
- **Player and paper**: `fixCopyText` (`src/lib/lessonQuiz.ts`) copies only the sentence after `:` on `fix` prompts
  such as `"Pip says: I can see a rice."`; `QuizFloorQuestion.tsx` renders multi-word `listen` options as left-aligned
  sentences; `paper.ts` renders sentence `listen` items as checkboxes (`options`) rather than 22pt `words`, and chips
  `"Listen and speak"` when the sheet also has writing.
- **Live data**: `20261217020000_mars_first_sentences_bridge.sql` upgrades Mars' latest approved report homework
  (`2026-12-14`, `ea1049c6`) and its pending draft (`2026-12-16`, `d705b185`, when still unapproved and on the floor).
