Where I am / next step: all six regions written and committed on `aurelia/voice`; nothing has been run. Next: the lead runs `node scripts/pgtest/voice-admin.test.mjs` and the app type-check, then looks at `/admin?tab=voices` with the fixtures listed under "Needs the lead".

# VOICE status (written, not run)

Package VOICE: Admin > Voices (`/admin?tab=voices`) as "The Voice Observatory". Branch `aurelia/voice` from `431c410d`.

The page still makes exactly one read, `lesson_monitor_voice_overview()` (admin only, `20261126090000`; health part `20261128190000`), with the same query key, `retry: false` and `staleTime`. Nothing on the page writes. No threshold, rule, model choice or enrolment logic changed; `VOICE_RULES` is read only. Nothing is linked from or rendered for a teacher, family or child (the tab is still mounted only by `src/pages/Admin.tsx`).

## 1. Screens and regions

| Region | What was wrong | What I changed | Data | 4 states | Phone | Left |
|---|---|---|---|---|---|---|
| Frame (`voice/VoiceObservatory.tsx`, mounted by `tabs/VoicesTab.tsx`) | Bare spinner text, a card for the error, `h1` + four KPI tiles, cards in a column | `Page` (workspace, `enter={false}`: Admin cross-fades tabs) + `PageHeader` ("Voices", says admin only), freshness in `meta` with a worded badge when out of date or unpublished, Refresh button (label changes, nothing spins); skeletons shaped like the regions; `ErrorState` with Retry keeping the migration hint and the database's message | real | yes / n.a. / yes / yes | yes | - |
| 1. Is it meeting its bar? (`voice/ReliabilitySection.tsx`) | Precision mixed into the "Lark health" card; shown as a percentage even on "all answers" | Verdict in words ("Meets the bar" / "Does not meet the bar" / "Bar not met on the answers so far" / "Not enough answers yet" / "Not reported"); `StatRow` of wrong among named (seconds wrong of seconds named), coverage it buys, threshold; a `ChartFrame` bar chart of wrong among named by length of speech with the 2 % bar as a dashed labelled `ReferenceLine`, in `DataReveal` once; the same figures as a table / `RowList` | **real** (`stats.health.precision`) when the basis is blind; an honest "not enough answers yet" when it is not; "not reported" when the snapshot has no health part | yes / yes / via frame / yes | yes | Blind-group count not published (Needs backend 1) |
| 2. What teachers have confirmed (`voice/VerificationSection.tsx`) | Four tiles; `by_week` never rendered | One sentence that answers are the ground truth; `StatRow`s: made, answered (with the four answer kinds), waiting, learned from; shown with a suggestion vs with none (worded as "blind and no-guess together: the database does not record which"); shown-guess match as a gated rate with its sample and a note that it can be led by the guess; `ChartFrame` of groups made and answered by week (12 weeks, `DataReveal` once); by class as table / `RowList` | **real** (database counts) | yes / yes / via frame / yes | yes | - |
| 3. Consent and enrolment (`voice/EnrolmentSection.tsx`) | Progress bars to 60 s and a sort by seconds (reads as a ranking); names in a fixed `w-48` | Four counts (granted, enrolled, waiting for voice, withdrawn) with one-line definitions; "Not reported", never 0, before the first publish; children by NAME (`childTableRows`), full name never cut; `FilterBar` (name search ignoring case and Vietnamese marks, a state select) with a live "N children" count; table / `RowList`: consent badge + date recorded, voice on file in seconds, samples, enrolment state in words | **real** (consent list + published enrolment seconds and samples) | yes / yes (none + filtered) / via frame / yes | yes | Class and last answered per child not in the data (Needs backend 3, 4) |
| 4. Models (`voice/ModelsSection.tsx`) | Rates shown at any sample size; "Wrong" was of all answered without saying so | Table / `RowList` of every model the snapshot reports: answers, would name (gated, with sample), wrong of those named (gated, with sample), threshold, the existing verdict in words and the existing safer-threshold hint; a line when only one model is reported; "measured on teachers' answers in recorded lessons, no synthetic-test figure published"; the existing ready-to-choose sentence; `ChartFrame` line chart of wrong among named by threshold from each model's `sweep` (models with 30+ answers, at most five; points with fewer than 5 named left out; 2 % bar as a reference line; `DataReveal` once); shown-vs-blind agreement for the shown model (gated); the settings the lesson monitor reported, read only; a note that the four-mic engine publishes precision for one model only | **real** (`stats.accuracy`, `stats.settings`) | yes / yes / via frame / yes | yes | Per-engine, per-model precision figures (Needs backend 5) |
| 5. Recording and processing health (`voice/HealthSection.tsx`) | Mic residuals as red/grey badges; nothing said what was not reported | One row each with a worded badge: figures published (or out of date / not published), speaker engine, last lesson processed, mic alignment (rejected and over-12-ms counts of all mic tracks), processing time, and **"Not reported"** for failed or refused runs, swapped mics and missing recordings; recent lessons as table / `RowList` with each mic in words ("rejected (claps off the line)", "15.2 ms, worse than 12 ms"); the existing setup checklist with "Done" / "Not yet" in words | **real** where `stats.health` and the snapshot date carry it; **"Not reported"** for the three rows the data lacks | yes / yes / via frame / yes | yes | Needs backend 6, 7, 8 |
| 6. What this page reads (`voice/PrivacySection.tsx`) | Header claimed "no voiceprint leaves the school laptop" (a location claim A6 finding 4 says may be stale) | Static panel built only from the code: the one read and that it is admin only; what comes from the database and what from the published figures; what is never shown (voiceprints, embeddings, audio, transcripts, per-group guesses, which groups were blind); what the database refuses to accept | **static, from code** (`20261126090000`, `20261128190000`) | n.a. | yes | Owner's wording on processing location and retention (below) |

Shared: `voice/voiceKit.tsx` (gated-rate wording, date and seconds formatting, `Note`, `Definition`).

### Honesty rules as built
- Every rate is a `Gate` (`gatedRate` in `voiceAdmin.ts`): `rate` with its numerator and sample, `too-few` (below `VOICE_RULES.fewAnswers` = 30) shown as "Not enough yet" with "n of the 30 answers needed", or `none` ("No answers yet"), never 0 %.
- The reliability figure is shown only on basis `blind` (the engine's own rule: 30+ blind groups). On basis `all` the percentage is withheld and the page says why.
- Synthetic-test figures are not in this page's data; the page says so in regions 1 and 4. Real-classroom figures are labelled "teachers' answers to voice groups in recorded lessons".
- "Unknown" states: "Not reported" (no snapshot / no health part / not in the data), "None yet", "nothing named", "Not published yet". None is drawn green.
- Children are listed by name; no bar, no sort by seconds, nothing about how often a child is recognised.
- The only green (`success`) badges: "Meets the bar" (the chosen threshold's wrong share is at or under 2 % on blind answers), a model's existing "Usable" verdict, and "All within 12 ms" when every reported mic residual is at or under the limit.

## 2. Existing exports I rely on (shapes assumed; unchanged)
From `src/lib/voiceAdmin.ts`:
- `Overview` { children: {student_id, name, status: "granted"|"withdrawn", recorded_at}[]; reports {total, with_voice_groups}; groups {total, answered, child, several, teacher, unknown, suggested, suggested_answered_child, suggested_right, learned, waiting_to_learn}; by_class {class_id, class_name, groups, answered, suggested_answered_child, suggested_right, last_lesson}[]; by_week {week, groups, answered}[]; snapshot {published_at, stats {health?, accuracy?, enrolment?, settings?}} | null }.
- `ModelAccuracy` {n, threshold, named_correct, named_wrong, sweep?: {threshold, named, wrong}[], shown_vs_blind?: {shown|blind: {n, agreed, agreed_pct}}}.
- `Health` / `Tally` {seconds, named_s, right_s, wrong_s, precision, coverage}; `precision` {basis, model, chosen (Tally + threshold) | null, buckets, best, min_precision}.
- `VOICE_RULES` {enrolMinS, enrolGoodS, judgeAfter, fewAnswers, wrongPctLimit, staleHours, residualMsLimit}; `pct`.
- `headline(o)` {consented, withdrawn, known, ...}; `childRows(o)` -> {id, name, state, seconds (null before a publish), samples, fraction, recordedAt}; `ChildState`.
- `modelRows(o)` -> {model, shown, n, threshold, verdict, sweep, saferThreshold}; `Verdict`; `readyToChoose(o)` {ready, answers, best}.
- `healthView(o)` -> {engine, lastRun, lessons[{date, tracks, residuals[{mic, ms, rejected, bad}], minutes}], precision} | null; `snapshotAge(o, now)` {hours, stale}; `nextSteps(o)` -> {done, text}[].

Added (pure, appended, nothing above changed): `Gate`, `gatedRate`, `reliabilityView`, `verificationView`, `enrolmentView`, `childTableRows`, `filterChildRows`, `modelComparison`, `sweepChart`, `shownVsBlindView`, `healthSummary` and their types. Cases added to `scripts/pgtest/voice-admin.test.mjs` (every existing case kept).

`tabs/VoicesTab.tsx`: `useOverview` is byte-for-byte the same; the old body (tiles, cards, `LarkHealth`, `Tile`, the `VERDICT` / `STATE` maps) is removed and the default export mounts `VoiceObservatory`. On a rebase, take this side and re-apply any new FIELD the other side started reading as a reader in `voiceAdmin.ts`.

## 3. Defect fixes
- `VoicesTab.tsx` (old 77-78): the Lark precision was shown as a percentage on basis "all" (fewer than 30 blind groups). Now withheld with the reason (`ReliabilitySection`).
- Old 231-235: model rates were shown for any n (2 answers gave "50.0%"). Now gated at 30 answers.
- Old 279: `w-48` name column could crowd a long Vietnamese name; names now wrap and are never cut.
- Old 282: per-child progress bars plus a sort by seconds read as a ranking; replaced by a table in name order.
- Old 161-162 header: "no voiceprint leaves the school laptop" removed (location claim under owner review); the panel says only what the page reads.

## 4. Strings added
Admin-only English page; no Vietnamese (the Admin tab has none). Main new sentences: the region titles ("Is it meeting its bar?", "What teachers have confirmed", "Consent and enrolment", "Models", "Recording and processing health", "What this page reads"), the verdict words above, the four consent definitions, the "Not reported" detail lines, and the notes on blind answers and synthetic figures. All in the files named above.

## 5. Needs the lead
- Run `node scripts/pgtest/voice-admin.test.mjs` (new cases: gated rates, reliability states, verification, enrolment, filter with Vietnamese marks, models, sweep, shown vs blind, health summary) and the app type-check.
- Preview with the fake client (`preview-admin-with-fake-client`) answering `lesson_monitor_voice_overview` with: (a) `snapshot: null`; (b) a snapshot without `health`; (c) `health.precision.basis = "all"`; (d) basis "blind", `chosen: null`; (e) basis "blind" with `chosen` and `buckets` (the test file's figures work); (f) `accuracy` with one model, and with three (one under 30 answers); (g) `groups.total = 0`; (h) a 12-week `by_week`. Look at 375 / 768 / 1280 px.
- Owner wording (NOT on screen; a place kept here): where lesson audio is processed, and how long audio and voiceprints are kept. A6 finding 4 says the old "school laptop, never leaves it" sentences may be stale (Oracle VM, Groq and Cloudflare transcription; retention per `20261127140000`). Proposed slot: a third paragraph in `PrivacySection`, owner's text verbatim.
- The existing `nextSteps` strings (unchanged export, rendered in region 5) still say "the laptop"; changing them is a change to an existing export, so I left them. Same owner review.

## 6. Needs backend (not built)
1. **Blind-group and segment counts behind the reliability figure.** `voice_admin.py precision_report` computes `blind_groups` and per-model `segments`; `health()` drops them. Minimum aggregate: two integers in `health.precision` (`blind_groups`, `segments`). Then "n of 30" can be shown exactly on basis "all". Privacy: counts only; the DB's name/voice-data check already allows them. Question: none beyond keeping it a count (never which groups).
2. **A period for the figures.** Accuracy and precision are cumulative with no start date. Minimum: the earliest and latest answer date in each part. Privacy: none.
3. **Class per consented child.** Minimum: class names a consented child is enrolled in now, in `children[]`. Privacy question: ties the biometric consent list to classes on one screen (admins already read both separately); owner to confirm.
4. **Last answered per child.** Minimum: date of the latest teacher answer naming the child. Privacy question: it is a per-child recognition-activity trace; the brief forbids judging a child by recognition, so the owner should decide whether a date is acceptable at all.
5. **Per-model precision on the four-mic engine.** `precision_report` has `chosen` for every model; only the shown model's goes out. Minimum: per model {threshold, named_s, wrong_s, seconds} in `health.precision`. Privacy: none (numbers).
6. **Run outcomes.** `lesson_monitor_runs` (admin read) is not in this page's read: counts of `report_made` / `refused` / `failed` with reason codes over the last N days, as an overview key. Privacy: none (no child data).
7. **Swapped mics.** `mics.swaps` lives in the teacher-only report body. Minimum: a per-lesson count in `health.lessons[]`. Privacy: none if a count.
8. **Missing recordings.** Lessons of monitor classes with no recording or no report, counted per week. Privacy: none.
9. **Synthetic-test figures**, if they should appear, as a separately labelled key that the publish function would have to accept (it refuses unknown keys today). Privacy: none (synthetic audio), but they must never be merged with classroom figures.
10. **Weekly reliability trend.** Not computed anywhere; would need per-week tallies in `precision_report`. Privacy: none.

## 7. Files deleted
None.

---

# Round 2 (LI-R2, branch `aurelia/li-r2` from `90c3af78`)

Run: `node scripts/pgtest/voice-admin.test.mjs`, 102 passed, 0 failed (86 before; 16 added). Not run: tsc, vite, the pgtest runner, a preview.

| Ruling / finding | State | Where |
|---|---|---|
| 9: enough answers, no sweep | done | `ModelsSection.tsx` `SweepCurve`: when the most answers >= 30 and nothing is drawn, "The lesson monitor published no threshold sweep for these models, so no curve is drawn." (title "No threshold sweep was published for these models") |
| 17: rates over small denominators | done | `voiceAdmin.ts` `modelComparison`: `wrongAmongNamed` = `gatedRate(wrong, named)` once the answers reach 30 (a shortfall on the named below 30 named); `reliabilityView` bands: a wrong share only with `named_s >= BUCKET_MIN_NAMED_S` (60, new export). `ModelsSection` sample words follow the denominator ("n of the 30 groups named needed"); `ReliabilitySection` says "under 60 s named" instead of "nothing named" for such a band |
| 18: empty weeks | done | `voiceAdmin.ts` `mondayOf`, `fillWeeks`, `verificationView(o, now?)` (+ `weeksWithGroups`); `VerificationSection` passes `new Date()`; period "a week with no voice groups shows as zero" |
| Hierarchy note | done | `ReliabilitySection.tsx`: when Region 1 has no verdict (not reported / too few blind) and models are scored: "The Models part below gives each model its own verdict, on every answer so far with shown and blind together; this bar is judged on blind answers only, so the two can differ." No verdict added |

Sentences changed (before -> after): sweep summary "No model has 30 answers yet (the most is 48 of 30), so no curve is drawn." -> the no-sweep sentence above (only when >= 30); band cell "nothing named" -> "under 60 s named" where something was named; band chart empty "Nothing named in any length band yet" -> "No length band has 60 s named yet"; week chart "In N weeks with voice groups, ... The latest, the week of D, ..." -> "Over the last 12 weeks, N had voice groups: ... The latest with any, the week of D, ..."; period "...is left out" -> "...shows as zero".

Reads and writes: unchanged. `lesson_monitor_voice_overview()` stays the only read; nothing writes. No threshold, rule or model choice touched (`VOICE_RULES` unchanged; `BUCKET_MIN_NAMED_S` is display gating only).

Needs the lead (fixtures for `lesson_monitor_voice_overview`): (a) `accuracy: { ecapa: { n: 48, ..., sweep: [] } }` for the no-sweep sentence; (b) a model with n 100 and 10 named for the named shortfall; (c) `health.precision.basis "blind"` with a band `named_s: 40` and one `named_s: 400`; (d) `by_week` with two weeks a month apart (the chart shows 12 bars, zeros between); (e) no health part plus a scored `accuracy` for the Region 1 pointer.

Privacy sentences untouched: `EnrolmentSection.tsx` :91, :123; `VoiceObservatory.tsx` :98; `voiceAdmin.ts` `nextSteps` (the laptop lines); `PrivacySection.tsx` :21-31.
