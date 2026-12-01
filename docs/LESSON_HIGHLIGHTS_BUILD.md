# Lesson highlights: build brief (owner, 1 Dec 2026)

**Goal.** While a lesson is being recorded, the teacher marks who is speaking and great moments from the recording bar, on any page (a deck in full screen included). During the lesson the lesson monitor server transcribes just those moments. When the lesson ends, the AI picks at most one English sentence per child, the teacher approves the set with one tap, and the reception TV shows the lesson's highlights to parents at pick-up. The teacher's only extra work: optional taps during the lesson, and one tap after it.

Every agent reads, before anything else: the root `AGENTS.md` (especially "Working alongside other agents", "Deploying", "Checking a change"), `supabase/AGENTS.md` for database or function work, and this file.

## 1. Decisions (defaults; change them here before starting)

| # | Question | Decision |
|---|---|---|
| D1 | Which screen | Reception TV: in the pick-up window (15 min after the lesson ends) and again at the class's next drop-off as "Last lesson in X". Classroom board: not in v1. |
| D2 | Who approves | Any staff of the lesson (`lesson_report_staff_can`: teacher, TA, admin), one tap "Show all on TV", x to drop a card. No card with a child's words reaches the TV unapproved. Cards A and D (below) hold no child's words and need no approval. |
| D3 | How many | At most ONE card per child per lesson; aim for every present child who spoke. Never a ranking, never "did not speak". |
| D4 | Voice | Text only. No child's audio is kept, played or shown anywhere new. |
| D5 | Full screen | The who's-speaking strip starts collapsed in full screen (the projector shows it); expanded/collapsed is remembered per device. |
| D6 | Judge model | `claude-sonnet-5-5`, effort low. `claude-haiku-5-5` is tried with the dry run (section 7) before any switch. |

## 2. What the TV shows

| Card | Content | Source | Approval |
|---|---|---|---|
| A. Today we learned | Lesson name, up to 5 new words, the grammar point, "Ask your child: ..." (EN + VI) | `session_lesson_plans` -> `curriculum_lessons` | none (no child data) |
| B. Star sentences | Photo, first name, the child's own English sentence, VI translation, a tag ("used today's word enormous", "asked a great question", "teacher's star") | lesson monitor server + judge | staff, one tap |
| C. Our class today | Class-level only: children who spoke English, English sentences found, target words used | the judge's run stats | rides with B |
| D. Stars of the lesson | Points each child earned in this lesson, with skill labels | `point_transactions` (session_id, points > 0) | none (the TV already shows points) |

Pick-up (leave mode): class card -> A -> B (2-3 cards a scene, rotating) -> C -> D -> the existing scenes. Drop-off (arrive mode): the class's last lesson's approved B cards, if still within `show_until`.

## 3. Rules this feature keeps (from AGENTS.md; non-negotiable)

- Nothing about a child reaches families or the public before a person approves it.
- `students.reception_video_opt_out = true` -> no card is drafted, approved or shown for that child. Checked by the judge, by the decide RPC and by reception-feed (each one independently).
- The quote is the child's own words. The model returns word indices into the transcript; code copies the words and removes only a fixed list of fillers ("um", "uh", "er", "ah", "hmm"). The model never writes the English line. The Vietnamese line is a translation.
- Only words that BOTH transcription engines (Groq and Cloudflare) agreed on may appear in a quote.
- No per-child talk time or counts on the TV (per-child speaking seconds are staff-only). Card C is class-level.
- A speaker tap naming one child is attendance PROOF, so chips show only children marked Present/Late (as now). A star mark is NOT proof: do not add `lesson_highlight_marks` to `attendance_proof_rows`.
- Audio lives only in the VM's tmpfs; consent and the class switch are asked before EVERY upload; no new audio vendor. Only text goes to Claude.
- Every function that calls a paid vendor starts with `requireSpender` and is listed in `ai-gate.test.mjs`.
- New tables: explicit `GRANT ... TO authenticated` and `GRANT ALL ... TO service_role`; plain UNIQUE indexes only for any ON CONFLICT target.
- Reception TV: ES5 only (`npx acorn@8.14.0 --ecma5 --silent public/reception-tv/app.js`). The feed sends names, photos, class, quote, translation, tag; never ids, scores, families, contact details or money.
- Logs on the VM carry codes and counts, never a child's name or words.

## 4. How it fits together

```
DURING THE LESSON
 teacher (any page) -- bar strip: tap a child / Teacher / Everyone --> lesson_speaker_marks   (exists)
                    '- * Great moment -------------------------------> lesson_highlight_marks (new)
 points / voice awards (exist) ---------------------------------------> point_transactions     (exists)
 recorder: a 30-second audio piece every 30 s ------------------------> class_recording_chunks + R2 (exists)

 lesson monitor server, NEW service hec-lesson-highlights (every 30 s):
   marks + awards -> candidate windows (child, from-to)
   window's audio pieces confirmed -> consent ok? -> Groq + Cloudflare -> words with "both agree" flags

AT THE END (recording complete)
   candidates -> edge function lesson-highlights-judge (admin caller)
                 measures (code) -> Claude Sonnet 5.5, effort low (judges, picks word spans, translates)
                 -> picks in code: one per child -> lesson_highlight_cards (draft) + lesson_highlight_runs (ready)
                 -> bell notification + "Highlights ready" on the bar

 teacher: /teacher/lesson-highlights/:sessionId -> "Show all on TV" (lesson_highlights_decide)

 reception-feed -> TV pick-up window: A, B, C, D        (about 3-5 min after the lesson ends)
```

## 5. Models and effort for building it

| Who | Model | Effort | Why |
|---|---|---|---|
| Lead session (WP0, shared files, reviews, shipping) | Opus 5.5 | high | Migration, RLS, privacy rules, merges; mistakes here are the expensive ones |
| WP1 bar strip + star | Sonnet 5.5 | high | Copies existing patterns; Opus code review before push (the bar sits on the recorder) |
| WP2 teacher review page | Sonnet 5.5 | high | A plain page over a fixed contract |
| WP3 reception TV + feed | Sonnet 5.5 | high | ES5 and an existing scene system to follow |
| WP4 judge edge function | Opus 5.5 | high | Prompt, safety, deterministic picking, the quote-copying guarantee |
| WP5 live transcription on the VM | Opus 5.5 | high | Python, a second service, consent, rotating sign-in tokens, quotas |
| Code search inside any session | Haiku 5.5 | (default) | Spawn Explore subagents with model: haiku for "where is X" sweeps; they never write files |
| Review before each push | Opus 5.5 (the lead) | /code-review high | Not max |
| Runtime judge (inside the feature) | Sonnet 5.5 | low | Haiku 5.5 trial via dry run before switching (section 7) |

Fable 5.2 is not needed anywhere. In Claude Code, pick the model and effort for each session in the model picker (/model) before pasting its prompt.

## 6. Sessions and order

```
Session A  (lead, Opus 5.5 high)   WP0 -> push -> owner pastes migration -+-> reviews, shared files, WP6 ship
Session B  (Sonnet 5.5 high)                     WP1 ---------------------+
Session C  (Sonnet 5.5 high)                     WP2, then WP3 -----------+
Session D  (Opus 5.5 high)                       WP4 ---------------------+
Session E  (Opus 5.5 high)                       WP5 (against WP4's contract)
```

B-E start once WP0 is on main (the contract is the migration). They own disjoint files. Shared files (section 9) are edited by Session A only; another session that needs one asks A (SendMessage) with the exact change. Each session: rebase on main before every push, run the checks (section 10), push to main, deploy what it touched, tell the others what it pushed.

## 7. Work packages

### WP0. Database contract (Session A, Opus 5.5 high)

Owns: `supabase/migrations/<ts>_lesson_highlights.sql` (list `supabase/migrations/` on the latest main and pick a timestamp later than every file; today the latest is 20261201090000), `scripts/pgtest/lesson-highlights-db.test.mjs`; as lead, the suite entry in `scripts/pgtest/run.mjs` and the additive tables in `src/integrations/supabase/types.ts`.

Read first: `20261121140000_lesson_speaker_marks.sql` (the fill trigger that stamps at, recording_id, offset_ms; the `lesson_report_staff_can` policies), `20261129090000_class_highlights.sql` (enrolment check, approval trigger), `20261127100000_lesson_report_ready_notice.sql` (notifications), the definitions of `lesson_monitor_may_continue` and `lesson_monitor_begin`, and `scripts/pgtest/voice-roll-call.test.mjs` as a test template.

Build:

- `lesson_highlight_marks`: id, session_id -> sessions, class_id, recording_id -> class_recordings (SET NULL), at (server), offset_ms (server, same rule as speaker marks), client_at, student_ids uuid[] default '{}' (empty = whoever the speaker marks say was speaking at `at`), made_by (server), created_at. Children named must be enrolled in the class. Policies on `lesson_report_staff_can(session_id)`: select, insert; delete only your own row.
- `lesson_highlight_runs`: one row per session (plain UNIQUE on session_id), class_id, recording_id, status in (live, judging, ready, failed, skipped), reason, stats jsonb (class-level only: children_spoke, english_lines, target_words_used text[]), model, usage jsonb, timestamps. Staff of the lesson read; admin / service_role write.
- `lesson_highlight_cards`: id, session_id, class_id, student_id, quote_en (3-220 chars), quote_vi (<= 300), tag in (target_word, full_sentence, question, own_idea, long_answer, teacher_star), tag_word, source in (tap, star, award), t_start_ms, t_end_ms, why jsonb (staff-only: measures and the model's evidence), status in (draft, approved, removed) default draft, decided_by / decided_at (trigger-set from auth.uid(), never the client), show_until date (lesson date + 7), created_at. Plain UNIQUE (session_id, student_id). Staff of the lesson read. No UPDATE policy for authenticated: decisions go through the RPC.
- `lesson_highlights_decide(p_session uuid, p_approve uuid[], p_remove uuid[])`, SECURITY DEFINER: caller must pass `lesson_report_staff_can(p_session)`; never approves an opted-out child or a child no longer enrolled (those are set removed and reported back); returns counts.
- `lesson_highlights_live_queue()`, admin only: today's recordings that are recording or just finished (use the real status names from 20261112100000) with recording_id, session_id, class_id, started_at, pre_start_ms, status, the lesson's end time.
- `lesson_highlights_may_continue(p_recording uuid)`, admin only: the SAME consent + class-switch answer as `lesson_monitor_may_continue`, without opening or touching a `lesson_monitor_runs` row (the nightly job must still take the lesson as before). Reuse the existing internal check if one exists; do not restate the rule.
- When a run turns ready with at least one draft card: one notifications row per teacher of the lesson (type `lesson_highlights_ready`, link `/teacher/lesson-highlights/<session_id>`), replacing an earlier one for the same lesson.
- Explicit grants on every new table and function.

Test (`lesson-highlights-db.test.mjs`): the lesson's staff add and undo a star, another class's teacher cannot, a family/student reads nothing; offset_ms is stamped by the server; decide approves/removes and refuses another class's teacher; an opted-out child is never approved; one card per child; the notification is written once; the live queue and may-continue are admin-only and may-continue opens no monitor run.

Done when: the suite passes in `node scripts/pgtest/run.mjs`, the migration is on main, and the owner has the file name to paste.

### WP1. Who's speaking and star in the recording bar (Session B, Sonnet 5.5 high)

Owns: `src/components/recorder/session.ts` (bar parts only), new `src/components/speakers/SpeakerBarStrip.tsx`, new `src/hooks/useSpeakerMarks.ts` (extracted from `SpeakerTapPanel.tsx`, which then uses it with unchanged behaviour), `src/components/speakers/SpeakerTapPanel.tsx`, `src/lib/speakerMarks.ts` (add pure `keyToTile`), `src/components/recorder/RecorderBoot.tsx` (mount the strip), `scripts/recorder/screens.test.mjs`, `scripts/pgtest/speaker-board.test.mjs`.

Build:

- `floatingBarModel` gains `speakers: { sessionId } | null`, set while the state is recording or stalled and the lesson being captured is known. Take the session id from the day state / the engine's recording, never from the label. The recorder screen keeps its own embedded panel (the bar is not drawn there unless full screen).
- `redraw()` rebuilds the bar's children every call. Give the strip a host node that SURVIVES redraw (kept and re-attached, moved into the full-screen element with the bar and back), and a way for React to learn when it appears or moves. RecorderBoot (inside the auth provider) renders SpeakerBarStrip through a portal into it.
- Collapsed: "Minh speaking" + [Who's speaking] + [star]. Expanded: chips Teacher, Everyone, each present child (first name + avatar, from presentChildren), Nobody, Undo. Tap = tapOne, hold 450 ms = tap (conversation), written to `lesson_speaker_marks` exactly as SpeakerTapPanel does. At most about 30 % of the screen height.
- Star "Great moment": inserts `lesson_highlight_marks { session_id }`. If nobody is marked speaking, the chips open in "who was it?" mode for 5 s and the pick goes in student_ids. Toast "Saved" with Undo (deletes the own row). Hidden while the table does not exist yet (42P01 / schema cache), so this can ship before the migration is pasted.
- Keys, opt-in ("Keys" toggle in the strip): 1-9 = the chips' children in order (numbers shown on the chips), T teacher, E everyone, 0 nobody, S star, Z undo. Ignored while typing (input, textarea, select, contenteditable), while a modal dialog is open, and with Ctrl/Alt/Meta. The deck player uses arrows, Space, PageUp/PageDown, Escape: no clash.
- Full screen: collapsed by default; collapsed/expanded and Keys on/off in localStorage under the user id (booleans only, never names).
- After Stop: for 20 minutes the bar can say "Highlights ready (6) - check them" when that lesson's `lesson_highlight_runs.status = 'ready'` (poll every 30 s, only for the lesson just stopped), linking to `/teacher/lesson-highlights/<session_id>`.
- The strip never calls a recorder API. Its own error boundary hides it on any error; capture, Stop and "Start recording now" behave exactly as before.

Tests: `screens.test.mjs`: the model offers speakers only while recording/stalled with a session; the host node survives redraw and full-screen moves; Stop/Start-now unchanged. `speaker-board`: keyToTile mapping; keys ignored while typing.

Done when: in a recorded lesson with a deck in full screen, a chip tap writes a speaker mark with offset_ms, the star writes a highlight mark, and the recorder suites still pass.

### WP2. Teacher review page (Session C, Sonnet 5.5 high)

Owns: new `src/pages/LessonHighlightsReview.tsx`, new `src/lib/lessonHighlights.ts` (pure, imports nothing: tag sentences EN/VI, card order, run-state wording), new `scripts/pgtest/lesson-highlights-view.test.mjs`. Session A adds the route in `src/App.tsx` and the suite in `run.mjs`.

Build: `/teacher/lesson-highlights/:sessionId`, phone-first (the teacher may approve from the bell on a phone). Header "Today's highlights - Jupiter, 17:10". Run state: live ("Listening: 4 moments so far"), judging, ready, failed or skipped with the reason in plain words. Each card large: avatar, name, quote, Vietnamese under it, tag; x removes, undo restores. One primary button "Show all on TV" (approves every card not removed) through `lesson_highlights_decide`. After approval: "On the reception TV until HH:MM, and at the next drop-off". A collapsed "Why this one" per card for staff (from `why`). Refetch every 15 s while live/judging.

Done when: a teacher of the lesson approves or drops cards in two taps; another class's teacher sees nothing.

### WP3. Reception TV and feed (Session C after WP2, Sonnet 5.5 high)

Owns: `supabase/functions/reception-feed/index.ts`, new `supabase/functions/_lib/reception-lesson-cards.ts` (pure, imports nothing), `public/reception-tv/app.js`, `public/reception-tv/styles.css`, `public/reception-tv/demo-feed.js`, `src/components/admin/tabs/ReceptionTab.tsx` (SECTIONS: add `lesson_highlights`, "Lesson highlights at pick-up"), `src/components/admin/reception/HighlightsReview.tsx` (a list of today's approved lesson cards, each with Remove through the decide RPC as admin), `scripts/pgtest/reception-display.test.mjs`, new `scripts/pgtest/reception-lesson-cards.test.mjs`.

Build (feed): for each of today's sessions in `today_sessions`, add optional fields (an older TV ignores them): `recap` (A: lesson name, up to 5 vocabulary words, grammar, ask line from big_question, else "What does '<word>' mean?", with a fixed Vietnamese wrapper), `cards` (B: approved, show_until >= today, child still enrolled and not opted out: name, photo, quote_en, quote_vi, tag, tag_word; NO ids), `numbers` (C: the run's stats, only when at least one card is approved), `stars` (D: per child the session's positive point_transactions, with skill labels; never the free-text notes). For arrive mode, the class's most recent earlier lesson's approved cards within show_until.

Build (TV): in buildFocus, leave mode: class card -> A -> B (2-3 a scene, rotating) -> C -> D; arrive mode: "Last lesson in X / Buổi trước lớp X" B cards. Each only when `on("lesson_highlights")`. Bilingual titles like the existing scenes; quotes wrap at most 3 lines at TV size. ES5 only. `demo-feed.js` gets made-up sample data.

Tests: the pure lib (no ids leave it, opt-outs dropped, unapproved never sent, notes never sent); reception-display cases for the new fields; the acorn ES5 check.

Deploy: reception-feed.

### WP4. Judge edge function (Session D, Opus 5.5 high)

Owns: new `supabase/functions/lesson-highlights-judge/index.ts`, new `supabase/functions/_lib/lesson-highlights.ts` (pure, imports nothing: measures, filler list, eligibility, span checks, pickCards), `supabase/functions/_lib/claude-json.ts` (ADDITIVE only: an optional model option, default unchanged), new `scripts/pgtest/lesson-highlights-judge.test.mjs`, `scripts/pgtest/ai-gate.test.mjs` (add the function). Session A adds `[functions.lesson-highlights-judge] verify_jwt = true` to `supabase/config.toml` and the suites to `run.mjs`.

Contract (WP5 builds against this):

```
POST /functions/v1/lesson-highlights-judge        (admin caller: the lesson monitor's job account)
{ session_id, recording_id, final: true,
  candidates: [{ key, student_id, source: "tap"|"star"|"award", t_start_ms, t_end_ms,
                 words: [{ w: "giraffe", agree: true }, ...] }],
  dry_run?: boolean,                               // returns the picks, writes nothing
  model?: "claude-haiku-5-5"|"claude-sonnet-5-5" } // honoured only with dry_run
-> { status: "ready"|"failed"|"skipped", reason?, cards: n, picks?: [...] (dry_run) }
```

Build:

- `requireSpender`, then admin only.
- Load the lesson's facts itself; never trust the caller for who may be shown: class, children marked Present/Late, opt-outs, current enrolment, targets from `session_lesson_plans` -> `curriculum_lessons`.
- Measure in code, on agreed words only: word count, English share, full-sentence heuristic, target words and grammar hit, question. Drop: fewer than 4 agreed words, mostly not English, not present, opted out. Keep the best 3 per child.
- One Claude call: `askClaudeJson` with model from env `HIGHLIGHTS_MODEL` (default `claude-sonnet-5-5`), effort low, strict schema, max_tokens about 4000. Per candidate it returns: `span: [i, j]` (indices into the agreed words), `own_words`, `answers_or_asks`, `own_idea`, `reading_aloud_or_chorus`, `safe_for_public_screen`, `vi` (Vietnamese translation of exactly that span, natural for parents), `evidence` (short, staff-only). The prompt says these are children aged about 6-12 learning English, the transcript may be imperfect, it chooses and judges but never rewrites, and `safe_for_public_screen` is false for anything personal (address, phone, family matters), negative, about another child, rude, or unclear.
- In code: reject a span outside the agreed words, copy the words, strip the fixed fillers, reject unsafe or reading-aloud, score with fixed weights (a teacher's star first), one per child, at most 10 a lesson. Tag: target_word > question > own_idea > long_answer > full_sentence; teacher_star when a star chose it and nothing more specific applies.
- Write drafts and the run (ready with stats, or failed with a plain reason). Idempotent: a rerun replaces drafts nobody decided and never touches approved or removed cards. A refusal or a reply that breaks the schema = failed, no cards.

Tests: the real function bundled with Claude stubbed (follow an existing bundled-function suite): the quote is copied verbatim from the agreed words; an out-of-range span is rejected; a model that "corrects" the child cannot change the quote; opted-out and absent children get nothing; one card per child; dry_run writes nothing; a non-admin is refused.

Deploy: lesson-highlights-judge, AND (AGENTS.md: a changed `_lib` import) every function importing `_lib/claude-json.ts`: list them with `grep -l "claude-json" supabase/functions/*/index.ts`.

### WP5. Live transcription on the lesson monitor server (Session E, Opus 5.5 high)

Owns: new `scripts/lesson-monitor/highlights_live.py`, new `scripts/lesson-monitor/highlight_windows.py` (pure), new `scripts/lesson-monitor/tests/test_highlights_live.py`, new `scripts/lesson-monitor/server/hec-lesson-highlights.service`, additive steps in `scripts/lesson-monitor/server/setup_oracle_vm.sh` (`signin-highlights`, `enable-highlights`) and `scripts/lesson-monitor/server/README.md`. Does NOT edit `nightly.py` (import its helpers; ask the owner of a change there).

Build:

- A SEPARATE service. The nightly watch loop works one lesson at a time and can be busy for over an hour (the four-mic pilot took 75 minutes); highlights must not queue behind it.
- Its OWN sign-in. Refresh tokens rotate (`supa.py`), so two processes sharing the sealed token sign each other out. `signin-highlights` seals a second session of the same job account in its own file.
- Its OWN quota state file (`providers/quota.py` persists to a path) and a smaller share of the Groq limits (`limits.json`), so the nightly job keeps its budget.
- Every 30 s: `lesson_highlights_live_queue()`. Per recording, build windows (`highlight_windows.py`):
  - tap naming one child = [mark, next mark], clipped to 2-60 s; conversation marks (2+ children) skipped;
  - star = [at - 30 s, at + 2 s] for the named child, else whoever was marked speaking then;
  - award = [at - 25 s, at + 3 s] for a positive award to ONE child (an "award to many" is excluded: same person, other children within 2 s, as in the attendance-proof rule);
  - overlapping windows of one child merged.
- When a window's pieces are confirmed (`class_recording_chunks.confirmed_at`; track room, else teacher): `lesson_highlights_may_continue` must answer ok, then fetch as nightly does (R2 first), decode and slice in RAM (tmpfs), transcribe with Groq + Cloudflare (`providers/`), reconcile word by word. No local beam-5 re-check: disagreement = agree: false. Nothing is written to disk outside tmpfs.
- Set the run live at the first window and judging just before the call; call the judge once, when the recording is complete (or 3 minutes after the lesson's end with no new pieces). Retry a failed call twice, then leave the run failed with the reason.
- Logs: codes and counts only.

Tests (synthetic audio only, never a real child's voice): windows from marks; award-to-many excluded; an unconfirmed piece waits; a consent refusal stops all uploads; the two sign-ins are separate files; the judge payload holds words and agree flags, no audio.

Owner steps afterwards: section 11.

## 8. Prompts to paste (one per session, after setting the model and effort)

Session A (Opus 5.5, high):

> You are the lead for docs/LESSON_HIGHLIGHTS_BUILD.md. Read AGENTS.md, supabase/AGENTS.md and that brief. Build WP0 now, run the checks, push to main, and give me the migration file name to paste. Then stay as lead: you alone edit the shared files in section 9 for the other sessions, review each session's diff with /code-review high before it is pushed, and run WP6. Use Explore subagents with model haiku for code searches.

Session B (Sonnet 5.5, high):

> Build WP1 of docs/LESSON_HIGHLIGHTS_BUILD.md. Read AGENTS.md and the brief first. Edit only the files WP1 owns; ask the lead session for any shared-file change. Run the checks in section 10, rebase on main, push, and say what you pushed.

Session C (Sonnet 5.5, high):

> Build WP2, then WP3, of docs/LESSON_HIGHLIGHTS_BUILD.md. Read AGENTS.md and the brief first. Edit only the files those packages own; ask the lead for shared-file changes (route, run.mjs). Run the checks, push each package when it passes, and deploy reception-feed after WP3.

Session D (Opus 5.5, high):

> Build WP4 of docs/LESSON_HIGHLIGHTS_BUILD.md. Read AGENTS.md, supabase/AGENTS.md and the brief first. Keep the contract in WP4 exactly; WP5 is built against it. Run the checks, push, and deploy lesson-highlights-judge and every function that imports _lib/claude-json.ts, then confirm each boots (401 without a token).

Session E (Opus 5.5, high):

> Build WP5 of docs/LESSON_HIGHLIGHTS_BUILD.md. Read AGENTS.md, scripts/lesson-monitor/server/README.md and the brief first. Build against WP4's contract (stub it in tests). Do not edit nightly.py. Run the Python tests, push, and write the owner's VM steps into server/README.md.

## 9. Shared files: Session A only

`scripts/pgtest/run.mjs` (new suites), `src/integrations/supabase/types.ts` (additive), `supabase/config.toml` (the judge's verify_jwt = true), `src/App.tsx` (the review route), `AGENTS.md` (a short "Lesson highlights" section once shipped: the rules in section 3 and where each part lives).

## 10. Checks before every push

```
node scripts/pgtest/run.mjs
npm run test:bun
npx acorn@8.14.0 --ecma5 --silent public/reception-tv/app.js
cd scripts/lesson-monitor && python -m pytest tests -q
```

`run.mjs` also runs the app type-check (`tsc --noEmit -p tsconfig.app.json`). Rebase on main first, rerun on the combined code, never force-push main.

## 11. WP6: ship and roll out (Session A, then the owner)

1. Pushes reach main in this order: WP0, then WP1-WP5 as each passes. Cloudflare builds the site from main.
2. Edge functions deployed by the sessions: lesson-highlights-judge, reception-feed, every importer of `_lib/claude-json.ts`. Check each version went up and each answers 401 without a token.
3. Owner: paste `<ts>_lesson_highlights.sql` in the Supabase SQL editor.
4. Owner, on the VM: push the code (`push_to_vm.ps1`), then (with `$S` set as in `server/README.md`) `sudo bash $S signin-highlights` (the job account again; a second, separate session) and `sudo bash $S enable-highlights`. Groq Zero Data Retention stays ON.
5. Trial, TV section OFF: 2-3 real lessons. Read the drafts with the teacher: are the quotes the child's real words, are the translations right, did every present child who spoke get a chance? Then run the judge's dry_run with `model: "claude-haiku-5-5"` on the same lessons; if it picks the same lines and translations read right, set the secret `HIGHLIGHTS_MODEL=claude-haiku-5-5`.
6. Owner: Admin > Reception > Screen: switch on "Lesson highlights at pick-up". Tell the teachers about the star, the Keys toggle and the one tap after class.

## 12. Running cost (estimates)

Judge: about 15,000 tokens in and 3,000 out per lesson: Sonnet 5.5 about $0.06, Haiku 5.5 about $0.003. Transcription of the windows on Groq: a few cents per lesson. Nothing else is new.

## 13. Not in v1

The child's voice with subtitles; the same cards on the classroom board or the family page; Azure pronunciation scores; letting the nightly report reuse the live transcripts.
