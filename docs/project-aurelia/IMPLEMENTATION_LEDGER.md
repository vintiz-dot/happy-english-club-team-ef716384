Aurelia final review ready: integrated candidate `e8309358` (4 Dec 2026, https://35a5d4ae.happy-class-mate.pages.dev), checkpoint 15 = the owner's checkpoint 13 review, the R14 reviews, round C11 and sign-in's first paint (checkpoints 14 and 15). Earlier candidates below for history.

## Aurelia final review ready: the integrated candidate `e8309358` (4 Dec 2026), checkpoint 15 = the owner's checkpoint 13 review + R14 reviews + round C11 + sign-in's first paint (checkpoint 14, `5a2b1c8b`) + the app's code after the sign-in screen

- **Base SHA** `85d896b2` (main: checkpoint 13 and the Now on the TV fix). Checkpoint 14 (`5a2b1c8b`, https://e1305c9d.happy-class-mate.pages.dev) went live on the way and had no ledger entry of its own; this entry covers both. **Implementation SHA** `e8309358` on main, deployed at **https://35a5d4ae.happy-class-mate.pages.dev** (Cloudflare Pages, Production). The commit has four check runs on GitHub, all `success`: Cloudflare's own `Cloudflare Pages` ("Deployed successfully", naming that URL), and three from GitHub's built-in `pages build and deployment` workflow (`build`, `deploy`, `report-build-status`), which builds the repository's GitHub Pages site, not the app. (Corrected 7 Dec 2026: this line first counted all four as the deploy.) On 4 Dec 2026 https://happy-class-mate.pages.dev served the same entry (`index-uTSe24Ks.js`); later pushes by other sessions have replaced it there since, so test the immutable URL above.
- **To check the deploy without opening it** (public, no sign-in; added 7 Dec 2026 because the independent inspection found the commit-status endpoint and push-only workflow runs empty):
  - https://api.github.com/repos/vintiz-dot/happy-english-club-team-ef716384/commits/e83093585c929aef223a75f30cf935814d37168d/check-runs : `total_count` 4, every `conclusion` `success`. The `Cloudflare Pages` run's `output.title` is "Deployed successfully" and its summary names `e830935` and https://35a5d4ae.happy-class-mate.pages.dev (page: https://github.com/vintiz-dot/happy-english-club-team-ef716384/runs/145091824297).
  - The commit-status endpoint (`/commits/<sha>/status`) is empty (`total_count` 0, `state` "pending") for every commit here: Cloudflare and GitHub Actions report through the Checks API above, not the Status API.
  - `/actions/runs?head_sha=e83093585c929aef223a75f30cf935814d37168d` lists one run, event `dynamic`, not `push` (https://github.com/vintiz-dot/happy-english-club-team-ef716384/actions/runs/47347463114). It is the GitHub Pages workflow; the app has no push workflow of its own.
  - Focused diffs: checkpoint 15 is `git diff 5a2b1c8b e8309358` (12 files); checkpoint 14 is `git diff 85d896b2 5a2b1c8b` (167 files, every first-parent commit Aurelia's: the six `aurelia/c11-*` merges and the lead's commits). `83678438..e8309358` (1,664 commits) also holds every other session's work on main since the brief.
- **Deployed content checks** (all 413 chunks reachable from the entry read): "I have checked the new balance" in `SmartFamilyPaymentModal-CuDLK82b.js`; "Approving again was refused" in `lessonWorkspace-DeuCqbGz.js`; "You stay on this page." in `boot-NJEvSHoE.js`; "Unknown account" in `TeacherProfile-DaZ0dNNO.js`; "took part in the last" in `TeacherClassDetail-zC75F8bd.js`; "Bài làm nhóm" in `BiText-DSRQ0RVM.js`; the copy's press listener (`data-hec-submit`, `isComposing`) in the entry (6 kB as built, 3 kB as sent) `index-uTSe24Ks.js` and `requestSubmit` in `Auth-DTv0Q27w.js`; `/auth`'s HTML holds the copy without `inert`, with no form, one Sign in that takes a press and its 5 other buttons out of the tab order, and the three preload lists; the mark is `image/webp`, 14,816 bytes; the Motion Off rule in `index-B0ZFObDt.css`. A control string never shipped was not found.
- **No edge function and no migration** (`git diff 85d896b2 e8309358 -- supabase/` is empty). Nothing to paste.
- **The owner's production permission check, read again (4 Dec 2026, read-only catalog query):** `authenticated` has no EXECUTE on `approve_lesson_report`; `approve_lesson_report_if_unchanged` raises PT409 when the approval moved. The browser now calls only the guarded function (C11-LI item 2).

### Signed-in run on a test copy of the backend (7 Dec 2026)

The owner asked for it on 7 Dec 2026 ("Go ahead create and sign in yourself and test"), after the independent inspection marked the signed-in journeys unverified.

- **The test environment** (deleted afterwards, the same day):
  - A free Supabase project, `blrsfkhsrfsgauafpumc` ("aurelia-signed-in-test", $0), built from main's 366 migrations.
  - Test-copy-only changes to make the chain build: one bootstrap table, `homework_submissions`, which no migration creates (shape from `types.ts`); five duplicate migration timestamps renumbered; three cron URLs pointed at the test project.
  - Its 7 cron jobs switched off. 82 edge functions deployed: all but the generated `mcp`, which names production.
  - A made-up school: an admin, a teacher, a TA, a parent with two children, one child's own login, and a third child in another family. One class at 150,000 ₫ a lesson, 10 lessons (Held with marks before today, Scheduled after) and two homeworks. All accounts `@example.com`, random passwords kept outside the repo and deleted with the project.
  - Production was not written to. Production's structure was not copied: a read through a temporary CLI login was refused by the session's safety check, and the test database was built from the repository instead.
- **The app:** main `a19c1c9c` (this candidate `e8309358` plus 67 later app files from other sessions), built against the test project, served on localhost:8110, driven by headless Chrome.
  - Every production host (the database, the file Worker, the printer, the live site) was blocked in the browser; no request tried to reach one.
  - Each role signed in through the real sign-in form; the admin also set and used the admin passcode lock.

| Role (width) | Journey | Result |
|---|---|---|
| Student (390) | Home, "Open my homework" -> `/student/assignments?homework=<id>` -> wrote an answer -> "Send to my teacher" -> the saved answer in the dialog after 1.3 s, with the way on -> reload: the same address, the same saved answer | Pass |
| Family (390) | Home lists the family's two children and never the other family's. Tuition names the child in the address; reload and Back keep it; a link to the other family's child shows the family's own child. Figures: Bảo Anh 1,200,000 ₫ (8 lessons x 150,000); Minh Khoa 1,050,000 less a 5 % sibling discount of 52,500 = 997,500 ₫ (the discount on the child where it costs least, as the rule says). The journal: "Thử's journal / What the teachers write about Thử", no writing control. `/admin` sends the parent home | Pass |
| Teacher (390) | Today -> "Mark attendance" on the lesson that had ended -> Minh Khoa Absent -> "Save the register" -> "Saved at 08:24", the lesson moves to Done today as "Lesson held" -> reload -> "Check marks": still Absent. Grading lists Bảo Anh's handed-in homework | Pass |
| TA (390) | "Check marks" -> Bảo Anh Excused (the register offers no Late) -> saved -> reload keeps it. In the database: the lesson Held, the teacher's Absent kept, the TA as marker. The TA's pay page shows neither the teacher's name nor rate; `/admin` sends the TA to the teacher home | Pass |
| Admin (1280) | Finance at `?tab=finance&month=2026-12` -> "Record a family payment", 500,000, Record pressed twice at once -> one payment. A second tab records 200,000 for the same family. The first tab's Record then sends nothing ("Nothing was sent: the balance fell...") and reads "Record is off until Recorded is checked", disabled. The database holds exactly two payments, 700,000, highest debt first; Bảo Anh's bill had already dropped to 1,050,000 ₫ after the TA's Excused mark | Pass |

- **Failed calls** to the test project across every journey: one, `POST /rest/v1/daily_login_rewards` 400, with its console line "Daily check-in not recorded". It is KNOWN_ISSUES A45: the check-in trigger writes a points type the points table refuses. That is not Aurelia's code. Production shows the same state (a read-only catalog and count query on 7 Dec 2026: the trigger installed, the type missing, no check-in rows after 29 Nov).
- **Times seen, not measured:** after a full page load, a family statement drew in 7.7 s and the family journal in 11.3 s. This is a free project with cold functions, so it says nothing about production speed.
- **Not covered:** the deployed site signed in (the run used a local build of main against the test project). Also uploads and printing (the file Worker and the printer point at production and were blocked on purpose), AI features, a real phone, a screen reader and a Vietnamese reader.
- **Evidence:** screenshots and the scripts are in `aurelia-cont-scratch\c18-copy` on the lead's PC (`shots\smoke-*`, `j1-*` to `j5-*`; `c18-j-*.mjs`).

### The owner's review of checkpoint 13, one by one

| Severity | Finding | What changed | Evidence |
|---|---|---|---|
| High (money) | After "Nothing was sent: the balance changed", a second Record press sent the same amount | At the press, `familyBalanceMove(shown, fresh)` (pure) says which way the balance moved. **Fell** (the family, or any one child, owes less; what a payment recorded elsewhere does): nothing is sent, the family and month are held exactly as after a press with no answer, and Record reads "Record is off until Recorded is checked" until the box's Recorded link is used (it lifts the hold and closes the dialog); when the fall equals the amount pressed, the box says the payment is very likely already recorded. **Rose, or the children changed:** nothing is sent and Record stays off until "I have checked the new balance"; the next press reads the balance again. A balance that did not move sends as before. No rpc, payload, amount or key changed; the only changes are new refusals and a new hold. | `family-payment-guard` 684 (sections 59-63 new; every earlier assertion changed on purpose is marked); preview step 1 below |
| Major | A family's journal showed lists that were not the child's, said "Notes your child keeps", and its filled "Collaborate" wrote as the parent | Interim (R14's fix), for a family login only: one list, the shown child's journal, under "What the teachers write about Khôi. / Những gì thầy cô viết về Khôi."; every note names its author ("Written by a teacher" or "Written on this account"); no Personal or Class tab, no "+ Personal", no "Collaborate", no Edit / Delete / Leave, and the editor cannot open for a family login. The same query as before. The child's own login is unchanged. A family's primary login reads no notes there (RLS), so the empty state says "to show". Whether a parent may ever write there is decision 4. | `family-child-switch` 80 (the page is rendered for a family login and fails on a list that is not the child's or on a write button); preview step 2 |
| Medium | Transcript lines that may not be speech at 4.39:1, their caption 2.97:1 light / 3.98:1 dark | No opacity on any transcript line (Recording region, What was recorded, the pilot reader): the uncertain line is italic in `text-hec-ink-soft` (`FADED_LINE_CLASS`), its caption the same colour. 16 pairs measured in both themes, lowest 5.14:1. | `lesson-workspace` 832; preview step 3 |
| Medium | Mobile sign-in: median Lighthouse 84, LCP 2.93 s | Checkpoint 14: the sign-in page is in `index.html` as HTML rendered at build time from the real page, shown before the app's JavaScript and replaced by the page when it mounts; the audio context and a time-zone lookup are gone from startup; the school mark is a 15 KB WebP (was 60 KB). Deployed it measured a median 89, LCP 2.80 s on this PC (runs 1.46 to 4.01 s): Lighthouse estimates LCP from every file that finished before the paint it saw, and the 200 kB entry often finished first. Checkpoint 15: the entry is 4 kB; on the sign-in screen it waits for the browser's first-contentful-paint report, then preloads sign-in's chunks and imports the app (`src/boot.tsx`); every other page preloads the app at once from the head, as before; the service worker's install waits 5 s when the app arrives after the load event. Because the real page now arrives later on a slow line, the copy can be typed in: its fields, labels, links and Sign in work, what is typed and the cursor carry into the real page, and a press of Sign in made on the copy is sent once the page is there (the button shows busy meanwhile); the app's file is fetched before sign-in's chunks. | Deployed Lighthouse below; `PERFORMANCE_REPORT.md` 6.4 and 6.5; `sign-in-first-paint` 98 (the typing cases run the real module on the real copy in jsdom), `preload-sign-in` 53; typing driven in headless Chrome (below) |

Deployed Lighthouse (12.8.2, mobile, default simulated throttling, performance only, signed out, on this PC; it scores the revision the owner measured at 84 / 2.93 s as 56 / 4.13 s, so it is the harsher of the two): alternated with checkpoint 14 on the same PC within the same half hour.

| Address | Revision | Runs: score (LCP ms) | Median score | Median LCP |
|---|---|---|---|---|
| `/auth` | `5a2b1c8b` (checkpoint 14) | 75 (3,913), 73 (4,202), 78 (4,189), 90 (2,777), 87 (2,823) | 78 | 3,913 ms |
| `/auth` | `e8309358` (checkpoint 15) | 96 (1,742), 93 (2,409), 96 (2,113), 89 (2,457), 93 (2,454) | **93** | **2,409 ms** |
| `/` signed out | `5a2b1c8b` | 74 (4,324), 75 (4,311), 79 (4,149) | 75 | 4,311 ms |
| `/` signed out | `e8309358` | 96 (1,471), 83 (2,590), 94 (2,279) | 94 | 2,279 ms |

Blocking time 165 to 313 ms on `/auth` (500 ms in the one `/` run that scored 83); no layout shift; the LCP element is the access-card line in every run. Checkpoint 14 measured 89 / 2.80 s alone on its own day and 78 / 3.91 s here, so the PC was harsher today: the alternated pairs are the comparison.

On the slowed phone profile (CPU 4x, 1.6 Mb/s, alternated with checkpoint 14): local builds, 5 loads each: the screen at 1.18 s on `/auth` and 1.03 s on `/` (checkpoint 14: 1.12 and 1.33 s), the real page at 5.11 and 4.47 s (3.44 and 3.67 s); until then the copy takes typing. On Cloudflare, `/` signed out, 15 loads each alternated: every load of both builds reached sign-in; median first paint 1.27 s (1.43 s), real page 4.69 s (4.12 s); three loads of each build took 12 to 18 s while the connection to Cloudflare stalled for 11 to 14 s (`PERFORMANCE_REPORT.md` 6.5).

Typing on the copy in headless Chrome on that profile (every supabase.co request answered on the PC): typed into the copy by 1.34 s, Sign in pressed at 1.38 s (busy, still /auth); the real page arrived at 3.97 s with both fields, sent exactly one sign-in with them and showed the wrong-password message. Enter: the same. No press: fields and cursor carried, nothing sent.

### R14 findings (six reviews), by area

- **Finance (R14 Major 1 is the High above):** the box's words; Batch's Retry fixture presses it; the payroll close dialog whole at 1280 ("Keep it open"); a dead Record shows no figure; Batch on a phone scrolls as a whole; the tuition Close hint only when something is closed; a month not yet ended says so with its scheduled lessons; the re-read reads every child again after a wait.
- **Family:** the journal (above); bilingual Journal, Videos and Resources lines for a parent, no emoji on the parent's headings; Resources says "Nothing shared yet" once; family dates as one unit (no "Wed / 2 Dec."); the reports row busy while it waits; the speaking journey's loading and failure states; the header's "Try again" kept whole (lead).
- **Lesson reports and system screens:** Lesson reports, the Lesson monitor and a report share one workspace frame; the dead PGRST202 fallback removed; the error page centred with its actions by role; "Check every line before approving." only where an approval can follow; the approver's name read before the stopped dialog closes; the database's refusal behind "Details".
- **Admin:** a decision row's detail on its own row; the Ended table's class column; the phone chart's half-month axis; the month's line drawn from rows in the month; a "↓" pill to a cancelled lesson struck through; the key takes the days in view only after a swipe stops; numbers only for numbered classes, 1, 2, 3 with no gap; the audit's "Changed by" names the account; the house toast on 20 admin files.
- **Teacher:** the register list's focus ring inside its row; the row's action under the text below 36rem; one 10-minute window for the live chips and the small-class amber rule; the refusal counts the marks kept; payroll captions under their figures; "Not in your classes" with the entries the teacher may read; "Show class" at the top of the list it filters; grading filters in two rows at 768; the grade dialog's fade.
- **Student:** "Choose a video" filled where nothing can record; the young bar's labels on one line at 320; the way back last at 200 % text; one form for a graded day; tab counts on the first line; the lesson page's reads together and one link request per bucket; one bilingual renderer; a bilingual Try again on every page; the teen ring once a day.

### Click-through (preview: `node ../node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts --port 8094` from the repo; on the deploy only the sign-in page, signed out)

1. `?screen=fin-periods&sub=summary&month=2026-11&open=family&balance=moved`: press Record; the balance fell, nothing is sent, "Record is off until Recorded is checked"; pressing Record again sends nothing; the Recorded link lifts the hold. With `&balance=exact` the box says the payment is very likely already recorded.
2. `?screen=c7fam-journal` (as a family, a child shown): one list under "What the teachers write about Khôi.", each note with its author; no "+ Personal" or "Collaborate" (the screen marks itself failed if a journal that is not the child's, or a write button, is on the page).
3. `?screen=c11li-transcript-low&theme=dark` (and without `&theme=dark`): the lines that may not be speech in italic, readable, none faded.
4. On the deploy, a phone in a private window: https://35a5d4ae.happy-class-mate.pages.dev/auth : the sign-in form appears at once; type your email and password straight away and press Sign in (it shows busy); when the real page is there, nothing moves and it signs you in. Reload and type without pressing: the fields keep what you typed and the cursor stays where it was. Then Lighthouse (mobile) on the same address. Then https://35a5d4ae.happy-class-mate.pages.dev/ (signed out): the same form, then the address becomes /auth.
5. `?screen=c11stu-lessons-fail-young` at 375: the page's failure says Try again / Thử lại.
6. `?screen=c8adm-schedule-phone-crowded` at 390: the key numbers 1, 2 with no gap.

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | `c1858bff` (C11 merged) | 37,249 assertions across 184 suites, 0 failed |
| `node scripts/pgtest/run.mjs` (full) | `6343b067` (+ sign-in first paint) | 37,249 assertions across 185 suites, 0 failed |
| `node scripts/run-bun-tests.mjs` | `6343b067` | 309 pass, 0 fail |
| `tsc --noEmit -p tsconfig.app.json` | `6343b067` | exit 0 |
| `design-tokens-check.mjs` | `6343b067` | PASS, 80 pairs x 2 themes |
| `design-rollout-inventory.mjs` vs `85d896b2` | `6343b067` | no file rose; totals equal (palette 709, hex 139, rgb 51, `dark:` 205, cuts 55) |
| `vite build` | `852eac7b` | built (the after-build measured in `PERFORMANCE_REPORT.md` 6.4) |
| `node scripts/pgtest/run.mjs` (full) | `e8309358` | 37,249 assertions across 185 suites, 0 failed (the app type-check included) |
| eslint on the six changed source files | `e8309358` | no new problem: `Auth.tsx` keeps the 3 `no-explicit-any` errors and 2 hook warnings it had at `5a2b1c8b`; the other five clean |
| `vite build` + Lighthouse x5 on the local build | `561ea11c` (the app after the paint) | entry 4.9 kB; 91, 92, 91, 98, 96 (median 92), LCP 2,189 to 2,232 ms |
| `vite build` + Lighthouse x5 on the local build | `e8309358` | 98, 97, 95, 98, 97 (median 97), LCP 2,171 to 2,245 ms (`PERFORMANCE_REPORT.md` 6.5) |
| Typing on the copy (`c17-typing.mjs`, headless Chrome, slowed profile, Supabase answered locally) | `e8309358` | press, Enter, no press: as above |
| Cloudflare + GitHub checks | `e8309358` | 4 of 4 success; https://35a5d4ae.happy-class-mate.pages.dev and https://happy-class-mate.pages.dev serve `index-uTSe24Ks.js`; both inline scripts' sha256 are in the live CSP header |

- **Waiting on the owner:** `HANDOFF.md` "Open decisions" (24 items; 23 reworded: the sign-in form shows first and takes typing; 24 new: the icons, A44).
- **Edge functions and migrations:** none in this candidate. Migrations to paste: none (checked 4 Dec 2026).
- **Still unverified:** signed-in journeys on the deployed site (they passed on 7 Dec 2026 on a local build of main against a deleted test copy of the backend, section above), signed-in performance and field INP, a keyboard and screen-reader pass by a person, a native Vietnamese reader, a real iPhone (motion, 200 % zoom, the Zalo browser).
- **Rollback:** the speed change alone: Cloudflare Pages "Rollback" to https://e1305c9d.happy-class-mate.pages.dev (`5a2b1c8b`), or `git revert e8309358`. All of checkpoints 14 and 15: https://0da176e1.happy-class-mate.pages.dev (`85d896b2`), or `git revert -m 1` of the six `aurelia/c11-*` merges and the lead's commits. Nothing server side to roll back.

## (superseded by checkpoint 15) Aurelia final review ready: the integrated candidate `f20ac6f3` (4 Dec 2026), checkpoint 13 = R13 reviews + round C10

- **Base SHA** `d038e267` (the R13 reviews on main). **Implementation SHA** `f20ac6f3` on main, deployed at **https://c59d6481.happy-class-mate.pages.dev** (Cloudflare Production; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`: 4 of 4 success). https://happy-class-mate.pages.dev serves the same entry (`index-Cus7yKaz.js`).
- **Deployed content checks** (all 410 chunks reachable from the entry read): "Not in your classes" in `TeacherJournal-By7kTFt_.js`; "Asked to wait" and "Read the balances again" in `SmartFamilyPaymentModal-Ey188Xug.js`; "Numbered boxes on the days in view" in `GlobalCalendar-CmGqEnv0.js`; the Motion Off rule in `index-CiUzJGXC.css`. A control string never shipped was not found.
- **No edge function and no migration of this round** (the two server files since `d038e267` are another session's Reception TV commit `c40b8b10`, already on main). The lesson report migration `20261202160000` is **live** (checked 4 Dec 2026 in production's catalog: `approve_lesson_report` is not executable by `authenticated`; the guard answers PT409).
- **Paused and resumed:** the owner paused the session on 2 Dec with the student and family builders stopped; on 4 Dec the student builder's uncommitted status file was committed, both branches' suites run green on their own, then merged.

### The R13 Majors, one by one

| Interface | R13 Major | What changed | Evidence |
|---|---|---|---|
| Payment dialogs (money) | Record a family payment sent against the balance read when the family was chosen, so a partial payment recorded in another tab could be recorded twice | the press re-reads the family's children and balances with the same reads (no new call); one await, then the stop, the holds and `familyBalanceSince` all synchronous; anything but "same" sends nothing, keeps the typed amount and shows then / now with the Recorded link; the payload is built after the check from the press's values; a second press is refused while the read runs | `family-payment-guard` 641 (section 54 counts the awaits; 7 of its 8 checks fail on the old file); money gate told |
| Homework journey | A1: the idle camera box kept 16:9 without its clip, so its mark and words spilled out at 375 and 320 | the box grows to its content while idle; the mark and every word inside at 320 and at 200 % text | `student-band-portals` 192 |
| Homework journey | A2: the young grade moment depended on a measurement after first paint | fold and Pip size decided from what is known at first render (`momentLayout.ts`: window height, text scale, band, comment length); the measurement only corrects | same suite; R13's 667 frame was the old capture tool's |
| Class workspace and Schedule | S19: on a phone the key of numbered boxes showed only its first entry | the phone key wraps like the desktop one, counted in the box's header; with more than 3 numbered classes it names only those on the days in view | `schedule-grid-c10adm` 66 |

### The Minors (all six reviews) and the lead's fixes

- **Teacher:** the discard question cannot re-arm (N3); a refusal leads with the server's step and Try again is not the filled button (N2); one rule for who counts in the live chips and amber relative to the class (N1, N6); the selected tab never under the fade (N4); "Not in your classes" for a journal invitation about another class's child (N7); one tab strip style (N8, with the lead's `SectionTabs`); payroll's figures on one line (N9). `register-draft` 201, `teacher-pages-c1` 165.
- **Admin:** P11 running total, H10 Today's long names, P12 a title kept with its name (`personTitle.ts`), S20 the cue's name skips cancelled lessons, D2/D3 audit times and named "View"s; every preview screen reports `data-preview-error` when its state is not in place.
- **Family:** with a child shown, a family's Homework and More pages speak to the parent in both languages; the picker opens with nothing ringed and a real way out (lead's `ProfilePicker.tsx`); the portrait's box holds in dark; Tuition's no-lessons month kept whole; one rule (`childPageView`) for all six pages. `family-child-switch` 73, `family-week-sentence` 13 (new).
- **Lesson reports and system screens:** the approval time said once per strip; the check failing over an approval on record says what is true; the live region atomic with the approver's name; one tablet bar line; the talk-time and playhead sentences; the error page with one filled action per case. `lesson-workspace` 817.
- **Finance Minors:** a "Not sent by this run" tile; one filled button; every wait says when it ends; "may" for a balance moved for another reason; the clock-moved run's release time named.
- **Student Minors:** the level-up title in Vietnamese; the PDF button's child words and no toast over Close; one due-date form.
- **Lead:** the section strip takes the page's measured column (`Page.tsx` publishes it; measured: tab and h1 at x 331 on Lesson reports at 1280, 541 at 1700); the strip's fade follows its labels and fonts; the crumb centred on touch; dialogs on 280 ms, toasts' height at once; no press shrink at Motion Off (kit and student buttons); a fix after merge in `ChildPortrait.tsx` (two props declared and never read: the family home threw at render; found by the full run's type-check).
- **Process:** a new capture tool (`aurelia-cont-scratch/c14-shoot.mjs`, CDP): real time, fonts awaited, a screen's `data-preview-plan` / `-ready` / `-error` honoured, a failed check drawn as a red band, and (C15) a near-empty page or an uncaught exception reported, never a quiet "ok".

### Click-through (preview: `node ../node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts --port 8094` from the repo; the deploy signed out only)

1. `?screen=fin-periods&sub=summary&month=2026-11&open=family&balance=moved`: Record finds the balance moved, sends nothing, shows then / now and "Read the balances again".
2. Phone frame `screen=c8adm-schedule-phone-crowded` (390): every numbered box in view named by the key, no sideways scroll.
3. Phone frame `screen=c7stu-no-recorder-young` at 320 x 640: the camera box holds its mark and words.
4. `?screen=c7fam-homework&current=two&picker=1` (390): "Who is this for?" with no child ringed, the way out a bordered button.
5. `?screen=c10-attendance-refused`: the server's reason first, Try again not filled.
6. `?screen=c9li-list` at 1280: the section strip and the h1 on one left edge.

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | `161de724` (all merges and main) | 37,072 assertions across 183 suites; 1 failed: `app typecheck` (TS2304 x4 in `ChildPortrait.tsx`), fixed in `f20ac6f3` |
| `tsc --noEmit -p tsconfig.app.json` | `f20ac6f3` | exit 0 |
| `family-child-switch` after the fix | `f20ac6f3` | 73 pass |
| `design-tokens-check.mjs` | `7fbfc57a` | PASS |
| Cloudflare + GitHub checks | `f20ac6f3` | success (4 of 4) |

- **Waiting on the owner:** two decisions from the family round: a next-lesson line on the family home (a new read; the home's path to its bar) and whether a parent signed in as the family may write in the child's journal (it saves as the parent today). B8 (the tools tab over a phone's last 12 px).
- **Still unverified:** authenticated journeys on the deploy (no staging login), authenticated performance, a screen reader and keyboard pass by a person, a native Vietnamese reader, motion at normal speed, a real iPhone. The R14 screenshots (204, `aurelia-cont-shots/r14`) are for the R14 reviews.
- **Rollback:** Cloudflare Pages "Rollback" to https://2aff4651.happy-class-mate.pages.dev (`d8889138`), or `git revert -m 1` of the six `aurelia/c10-*` merges and the lead's commits. Nothing server side to roll back.

## (superseded by checkpoint 13) Aurelia final review ready: the integrated candidate `d8889138` (2 Dec 2026), checkpoint 12 = R12 reviews + round C9

- **Base SHA** `ac9a0740` (after checkpoint 11 and the second migration file). **Implementation SHA** `d8889138` on main, deployed at **https://2aff4651.happy-class-mate.pages.dev** (Cloudflare Production; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`: 4 of 4 success). https://happy-class-mate.pages.dev serves the same entry (`index-XAfxWeqn.js`).
- **Deployed content checks** (all 409 chunks reachable from the entry read): "Keep my changes" in `AttendanceDrawer-DDE6lhmL.js`; "Rebuilt: approving replaces the approved report" in `lessonWorkspace-DkDF45N0.js`; "waiting payments again" in `SmartFamilyPaymentModal-DmQOAWjq.js`; "No points yet this lesson" in `TeacherClassDetail-ZZ827udy.js`; the Motion Off spinner rule in `index-B9dW-O_a.css`. A control string never shipped was not found.
- **No edge function and no migration changed in this checkpoint** (`git diff ac9a0740 d8889138 -- supabase/functions supabase/migrations` is empty). The one migration still to paste is from checkpoint 11's follow-up: `docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql`.
- **What it holds**, in `git log --first-parent ac9a0740..d8889138`:
  - six corrective builders (`aurelia/c9-{fam,tch,adm,li,fin,stu}`, accounts in `status/C9-*.md`), from the R12 reviews (`reviews/R12-*.md`);
  - the lead's R12 fixes (below);
  - other sessions' main: Lark imports outliving their page (`b23cf08b`, `409d5d74`) and the Lark step's R12 Minor 11 fixes (`ebfe6b3a`, the three findings passed on from R12-LI-AUTH).

### The R12 Majors, one by one

| Interface | R12 Major | What changed | Evidence |
|---|---|---|---|
| Homework journey | in the young and early bands the grade moment's "Read all" sat half under the card's foot, and the opened comment stayed hidden below it | a long comment folds at three lines in those bands; Pip stands beside the medallion while it folds (88 px); "Read all" scrolls the words to their top inside the card; a fade in the card's colour where the words continue; the foot's line is the strong line token. A reward moment may use 100dvh (the lead's call, `docs/DESIGN_SYSTEM.md` section 12) | `student-band-portals` 136 (53 new; 35 fail on the old files) |
| Class workspace and Schedule | after the page scroll the week box needs, the key of numbered boxes was always off screen | the key sits in the box's sticky header with the day row and is counted in its height; a "↓ Today 17:30" button scrolls the page to today's first lesson on press (the page never scrolls by itself); the after-scroll capture now keeps production's box height | `schedule-grid-c9adm` 85 |

### The Minors (all six reviews)

- **Family:** the More sheet's four pages hold the remembered-child rule (never a departed child's journal, videos, class work or resources; Resources no longer finds one through `linked_user_id` for a family); Homework names the child from the list the rule trusts when the list fails mid-visit; `StateFrame` folded into `EmptyState`; a failed list is said once, with one Try again (the lead: the header steps aside where the page says it, `drawsOwnRosterFailure`). `family-child-switch` 63.
- **Teacher:** "Discard changes" asks first, naming the count, with "Keep my changes" focused and 16 px from Try again; an unchanged saved register has no filled Save; the dropped connection said once; the live chip fair to a child who took part early; payroll names only the amounts missing; the phone header keeps the time with its date; the bell's routes clicked in jsdom (`bell-routes-render.mjs`). `register-draft` 179, `teacher-pages-c1` 143, `navigation-reachability` 120.
- **Admin:** P9 Points and rankings (a day axis, dots only on days with points, Try again re-reads the months); P10 the board's heading level; D1 the audit log's dates on the school's clock with View on the row's line (`src/lib/schoolDateTime.ts`).
- **Lesson reports:** approved somewhere else closes the dialog and says who and when, nothing sent; the header chip says it could not check; one "See why" on a phone; one loss sentence; the rebuilt bar inside a 375 x 667 screen; a polite live sentence for an approval picked up meanwhile; a refusal stands only while the approval it was refused against is current; PT409 read like 40001. `lesson-workspace` 803, `lesson-report-approval` 71.
- **Finance (money gate notified):** Batch re-reads each family's balance (the same calculate-tuition read Configure makes) just before sending it and sends nothing when the children, a debt or a credit moved or the read fails, never changing an amount; a heartbeat more than 2 minutes ahead is no longer live (clearable after checking Recorded) and a run whose record is cleared stops; both Retries pace their key lookup on 429; waits shown as waits, "Send the N waiting payments again" with the same bodies and keys; families left out mid-run listed with the Recorded link; "check Recorded" said once. `family-payment-guard` 607, `family-payment-retry-key` 81, `family-payment-tx` 26, `money-write-paths` 20.
- **Student:** Z2 the header says Handed in while the hand-in is read back; Z3/Z4 the camera boxes keep their marks and words; Z5 "Choose a video" leads after the camera fails; Z6/Z7 a teacher's or the child's own file opens through `FileOpen` ("Opening…", a failure line with Try again); Z8 at 200 % text "See it" moves into the words.

### The lead's own changes in this checkpoint

- Family shell: Install a 44 px target (measured over CDP; Chrome keeps the control content-box), a two-line header at 1280, the tab titled in both languages.
- Motion Off is honoured in CSS: every `--hec-motion-*` to zero, spinners still, the shell's colour transition and CSS entrances at once, no press compression (`index.css`, `ui/button.tsx`); toasts on the 200 ms token, not sonner's 400 ms; `MOTION_SYSTEM.md` rows for sign-in's fade and the Web Animations exception.
- Kit: `EmptyState`'s disc raised in dark; `TextLink` draws the `ArrowRight` icon (one arrow form); `PageHeader` `actionsPlacement="title"` (Voices' Refresh on the title's line).
- Shell: the teacher's section strip in the page's column (first tab and h1 both at x 288 at 1280, 418 at 1700); the menu's reveal shows the current group's heading whole.
- A child's journal invitation opens that child's journal (`journalInvitationPath`) and is shown in the teacher's bell (the class filter hid it; found by C9-TCH).
- Tests: `csp-headers` (12) recomputes all four CSP script hashes from their files; `aurelia-thead-sticky` (7) renders the table head's two sticky rules.

### Click-through (preview: `node ../node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts --port 8094` from the repo; the deploy signed out only)

1. Preview phone frame `phone.html?w=375&h=844&q=screen%3Dc9stu-grade-long-early-open`: the young grade moment, "Read all" pressed, the comment at the top of the words, Close in the foot.
2. `?screen=c8adm-schedule-week-scrolled` at 1024 x 768: the key of numbered boxes above the day row after the scroll; `?screen=c8adm-schedule-week` at 1280 x 720: the "↓ Today" button on the first screen.
3. `phone.html?w=375&h=812&q=screen%3Dc9-register-discard%26pointer%3Dcoarse%26reset%3D1`: "Discard your 2 changes?" with "Keep my changes" focused.
4. `?screen=fin-periods&sub=summary&month=2026-11&open=batch&balance=moved`: Results list Trần as not sent because its balance moved, with the Recorded link.
5. `?screen=c9li-stale-approved`: approved elsewhere, the strip says who and when, nothing sent.
6. Phone frame `screen=c7fam-journal&roster=fail` (390): one "Children could not be loaded" with one Try again, nothing in the header.
7. Deploy: https://2aff4651.happy-class-mate.pages.dev/auth answers the sign-in page with the preload meta and script; the policy header carries the four hashes `csp-headers` checks.

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | `55fc3d60` (all six merges and main) | **36,854 assertions across 180 suites, 0 failed**, the app type-check and the edge functions type-check included |
| `lesson-workspace`, `lesson-report-approval`, `lark-left-out-files` after main's Lark fixes | `d8889138` | 803, 71, 54: pass |
| `tsc --noEmit -p tsconfig.app.json` | `d8889138` | exit 0 |
| `design-tokens-check.mjs` | lead commits | PASS |
| Cloudflare + GitHub checks | `d8889138` | success (4 of 4) |

- **Waiting on the owner:** paste `docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql` (a stale approval answers 409 and the unguarded approval is closed to signed-in accounts; the page already handles both answers). The money gate session has the finance changes in its queue (offline).
- **Still unverified:** authenticated journeys on the deploy (no staging login), authenticated performance and INP, a screen reader and keyboard pass by a person, a native Vietnamese reader (new drafts listed in each `status/C9-*.md`), motion at normal speed, a real iPhone. The R13 screenshots (172, `aurelia-cont-shots/r13`) are for the R13 reviews.
- **Rollback:** Cloudflare Pages "Rollback" to https://85532396.happy-class-mate.pages.dev (`20e68685`), or `git revert -m 1` of the six `aurelia/c9-*` merges and the lead's commits above. Nothing server side to roll back.

## (superseded by checkpoint 12) Aurelia final review ready: the integrated candidate `20e68685` (2 Dec 2026), checkpoint 11 = R11 reviews + round C8

- **Base SHA** `4677a6ca` (checkpoint 10). **Implementation SHA** `20e68685` on main, deployed at **https://85532396.happy-class-mate.pages.dev** (Cloudflare Production; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`: success). https://happy-class-mate.pages.dev serves the same entry (`index-C8P1kYLz.js`).
- **Deployed content checks:** `SmartFamilyPaymentModal-*.js` holds "Not sent yet: the run will send it" and "checked and forgotten in another tab"; `AttendanceDrawer-*.js` holds "are kept on this device"; `useLessonReport-*.js` calls `approve_lesson_report_if_unchanged`.
- **At their bars after R11** (scores in `QUALITY_SCORECARD.md`, round C7): the family tuition statement (92/90), the teacher home (97/95), the class page with its tools (93.4/90).
- **What it holds**, in `git log --first-parent 4677a6ca..20e68685`:
  - the R11 independent reviews (`reviews/R11-*.md`) and the lead's R11 fixes (`58633df9`: toasts at the top under the header, a sticky table head in its own scroll box, the remembered child forgotten on a complete read);
  - smart-family-payment **v12** deployed on the owner's yes (`7f5dc180`; KNOWN_ISSUES A43);
  - six corrective builders (`aurelia/c8-{fin,stu,fam,tch,adm,li}`, status `status/C8-*.md`);
  - the lead's follow-ups (`useAttendanceProof` keeps its last answer, `EmptyState` icon, the bell's journal link, the switcher follows the page's retry) and integration fixes;
  - two migrations written and tested, NOT applied (the owner pastes them): `20261202130000_lesson_report_approval_guard`, `20261202130100_journal_invitation_names_its_journal`, both in `docs/sql/PASTE-2026-12-02-approval-guard-and-journal-invitations.sql`;
  - other sessions' main: class highlights background uploads (`80db1a10`), the Lark import's "Stopped" step (`8c9f1101`).

### The R11 Majors, one by one

| Interface | R11 Major | What changed | Evidence |
|---|---|---|---|
| Payment dialogs | a family a live Batch run in another tab had not reached held nothing | while a run's heartbeat is fresh, every family it has not answered holds Record ("queued" included), with words that say the run will send it; Batch re-reads every hold before EACH family and sends no held family; a run paused 1:45 stops before its next family | `family-payment-guard` 533 (sections 42-46) |
| Payment dialogs | a payment forgotten in one tab could be sent again from another tab's open dialog | Send again and both Retries re-read the kept store just before sending and send nothing when the key is gone ("checked and forgotten in another tab"); the hold stays | same suite; deployed string |
| Register sheet | on a classroom Wi-Fi with no internet a failed save AND a failed re-read replaced every mark with an error | with rows held, the list, marks, search and Save bar stay, with one note that the marks are kept on this device; only a first read with no rows shows the full error; the words name the button by its real label | `register-draft` 157 (a rendered case fails on the old file) |
| Homework journey | the grade moment could not scroll, so Close could leave the screen | the layer is capped at `100dvh` within the safe areas, the card's words scroll, Close sits in a foot that never scrolls; a long comment folds to four lines with "Read all" | `student-band-portals` 83 (31 new cases fail on the old files) |
| Family navigation | a remembered child who had left kept showing Homework and the Schedule | the shell forgets it on a complete read (`rememberedChild.ts`, lead); the pages draw a remembered child only if the live list holds it (`useRememberedChildShown`) | `remembered-child` 9, `family-child-switch` 55 |
| Lesson workspace | a page opened before someone else approved overwrote that approval without warning | the approval is read again on focus and BEFORE any dialog; approved elsewhere: the danger dialog names who and when, or no dialog when nothing is new; a failed check withdraws Approve; the guarded database call (`approve_lesson_report_if_unchanged`, falling back while the migration is not pasted) refuses a stale approval in the database itself | `lesson-workspace` 781, `lesson-report-approval` 68, `lesson-reports` section G 16 |
| Directories and profiles | "Points and rankings" off the design system, a failed read shown as "Total Points 0" | skeleton, empty, `ErrorState` with Try again, `Stat`s, `ChartFrame` with the chart tokens, no recharts animation | `schedule-grid-c8adm` 75 and the admin suites |
| Class workspace and Schedule | below about 900 px tall the week grid was a 240 px box showing two hours | a window-sized box on short screens and phones (7 to 11 hours after one page scroll); the opening rule unchanged. Trade-off: at 1024 x 768 today's evening lessons appear after the first page scroll | `schedule-grid-c8adm` 75 |

Also in the round: a homework sheet that rebuilt itself into an empty form when the list read failed after a hand-in (a real bug, found by the student builder); enrolment dates pre-filled with Hanoi's day (`school-month-stamps` now scans every file in `src/`).

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | the C8 merge before main's last commits | 36,345 assertions across 175 suites; 3 failed, then fixed: `money write paths` (the approval calls were behind constants), `journal invitation` (a Windows exit abort), `tuition bill check` (fixed on main by the money session) |
| `ONLY=` 14 suites on the combined code | `20e68685` | 2,158 assertions, 0 failed, the type-check, `tuition bill check` 107, `highlight uploads` 153 and `lesson workspace` 781 included |
| `tsc --noEmit -p tsconfig.app.json` | `20e68685` | exit 0 |
| Cloudflare + GitHub checks | `20e68685` | success (4 of 4) |

- **Waiting on the owner:** paste `docs/sql/PASTE-2026-12-02-approval-guard-and-journal-invitations.sql` (the page already uses the guarded approval and falls back until it is live; the bell opens the invitation's class once it is).
- **Still unverified:** authenticated journeys on the deploy (no staging login; a production login was offered and declined), authenticated performance and INP, a screen-reader and keyboard pass by a person, a native Vietnamese reader, motion at normal speed, 200 % zoom on every portal, a real iPhone.
- **Rollback:** Cloudflare Pages "Rollback" to https://ccd98aa1.happy-class-mate.pages.dev (`4677a6ca`), or `git revert -m 1` of the six `aurelia/c8-*` merges and the lead's commits above. smart-family-payment v12 rolls back by redeploying v11's source (`204e72c2`).


## (superseded by checkpoint 11) Aurelia final review ready: the integrated candidate `4677a6ca` (2 Dec 2026), checkpoint 10 = R10 reviews + round C7

- **Base SHA** `ecd01f44` (checkpoint 9). **Implementation SHA** `4677a6ca` on main, deployed at **https://ccd98aa1.happy-class-mate.pages.dev** (Cloudflare Production; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`). https://happy-class-mate.pages.dev serves the same entry.
- **The first interface at its bar:** the family tuition statement, 91 against 90 (R10-FAMILY). Every other interface is still below; scores in `QUALITY_SCORECARD.md` (round C6).
- **What it holds**, in `git log --first-parent ecd01f44..4677a6ca`:
  - the R10 independent reviews (`reviews/R10-*.md`);
  - the lead's R10 shell fixes (`18605fb7`, live and checked before the round merged);
  - six corrective builders (`aurelia/c7-{stu,fam,fin,adm,li,tch}`, status `status/C7-*.md`) and the lead's integration lines (`4ba8817d`).

### The R10 Majors, one by one

| Interface | R10 Major | What changed | Evidence |
|---|---|---|---|
| Sign-in | the preload's inline script missing from the Content-Security-Policy | the script is the same text in every build (it reads this build's files from `<meta name="hec-sign-in-preload">`); its sha256 is pinned in `public/_headers` | `preload-sign-in` 34 (fails if the hash and the script differ); live: the served script's sha256 equals the pinned one in the live header (`18605fb7`) |
| Lesson workspace | an approved report pinned a filled "Approve again" that would replace families' version, corrections included, with the AI draft | "nothing new" (approved, not rebuilt, not edited, not refused) offers Approve nowhere and `onApprove` refuses; Approve again only with something new, and then the bar, strip, section and a danger-tone dialog ("Replace the report families see?") say the corrections are not in this draft; the approval read loading or failed is its own state with every Approve disabled | `lesson-workspace` 707 |
| Homework journey | the grade and level-up moments under the floating assistant | `RewardMoment` portalled to `<body>` at `z-[110]`; while any moment is up `<body>` carries `data-hec-moment` and the assistant hides (its conversation kept) | `student-band-portals` 36 (6 new cases fail on the old files) |
| Class reports (family) | "No children are linked" to an all-left family | one hook (`useEmptyRoster`) and one switch (`NobodyStudying`) for the home and Class reports; the sentence drawn by one component only in the `noChildren` state, and a suite case fails if any other file draws it | `family-child-switch` 47 |
| Register sheet | a failed save's toast over Try again, the failure said twice | the failure is a toast only once the sheet has closed; while open, the footer's one `role="alert"` says it; "the server said" only for the server's own words; the Toaster sits clear of the tools tab | `register-draft` 116 |
| Directories and profiles | an ended class's dates drawn over its rate on a phone | From / To as two fields; `RowItem`'s numeric values wrap at their spaces, never over the next field | `schedule-grid-c7adm` 43 and the admin suites |

Minors fixed in the same round are in each `status/C7-*.md`. Among them: the receipt date and discount dates pre-filled with Hanoi's day (`school-month-stamps` section 4 scans every finance file); a payment cut mid-run listed once; the NOW card's links counted per row (no orphan from 320 to 1920 px); the Schedule's "earlier" cue in its own line inside the day row; one details disclosure instead of three; sticky table heads below the shell's top bar (`--hec-sticky-top`); one list of public pages (the OAuth consent link keeps its request).

### Click-through (preview: `node ../node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts --port 8094` from the repo; deploy: signed out only)

1. https://ccd98aa1.happy-class-mate.pages.dev/auth: view the source: one `<meta name="hec-sign-in-preload">` and one `<script data-hec-preload="sign-in">`; the response's policy header carries `'sha256-3QJhw2FG7X1PHP6S40P2z7WjFEdPwIn2eQBhW9nD0jM='`.
2. Preview `?screen=c7li-phone-first-approved` in the phone frame: "Approved <date>" and no Approve; `c7li-report-replace-dialog`: the danger-tone dialog naming the lost corrections.
3. `?screen=c7stu-grade-young` (375): the grade moment above everything, no assistant button.
4. `?screen=c7fam-reports&left=owing` (390): "The children on this account have left the school", the bill still to pay.
5. `?screen=c7-register-failed`: the footer says it once; no toast over Try again.
6. `?screen=c7adm-student-ended` (390): From / To and the rate readable.
7. `?screen=fin-periods&sub=summary&month=2026-11&open=family&pending=notrecorded`: the panel first and focused; the receipt date shows today in Hanoi.

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | `4677a6ca` | 36,044 assertions across 172 suites; 1 failed: `tuition bill check` (date-bound, 1-5 Dec, the money session's) |
| `tsc --noEmit -p tsconfig.app.json` | five branches merged (`4ba8817d` + c7-fin), then in the full run at `4677a6ca` | exit 0 |
| The lead's shell fixes | `18605fb7` | app typecheck, nav sections 39, preload sign in 34, public paths 27, breadcrumbs 29, navigation reachability 115, family learning navigation, register draft 96, teacher pages c1 84, lesson workspace 651 |
| Builders (each on its branch, parse check on every changed file) | branch heads | student-band-portals 36, student-homework 57, family-child-switch 47, register-draft 116, teacher-pages-c1 117, family-payment-guard 472, school-month-stamps 32, schedule-grid-c7adm 43, lesson-workspace 707, voice-admin 157 |
| Cloudflare + GitHub checks | `4677a6ca` | success (4 of 4); the deploy and the main address serve the same entry (`index-BHfaQiOC.js`); `TeacherLessonReportReview-*.js` holds "Nothing here needs approving" and "Replace the report families see?", `family-*.js` "have left the school" |

- **Deployed on the owner's yes (2 Dec 2026, after this checkpoint):** smart-family-payment **v12**, the wait answer (KNOWN_ISSUES A43; judged safe by R10 and R11 finance). `list_edge_functions` shows v12 ACTIVE with verify_jwt true; a POST without a token answers 401, OPTIONS 200. Deployed from main `58633df9` (`index.ts` and `_lib/rate-limit.ts`).
- **Screenshots, R11 set:** `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r11\<area>\` (96 states of C7).
- **Still unverified:** authenticated journeys on the deploy (no test login), authenticated performance and INP, a screen-reader and keyboard pass by a person, a native Vietnamese reader, motion at normal speed, 200 % zoom on every portal, a real iPhone.
- **Rollback:** Cloudflare Pages "Rollback" to https://3fd63c03.happy-class-mate.pages.dev (`ecd01f44`), or `git revert -m 1` of the six `aurelia/c7-*` merges and `18605fb7` / `4ba8817d`. No migration and no deployed function changed.


## (superseded by checkpoint 10) Aurelia final review ready: the integrated candidate `ecd01f44` (2 Dec 2026), checkpoint 9 = R9 reviews + round C6

- **Base SHA** `194632c6` (checkpoint 8). **Implementation SHA** `ecd01f44` on main, deployed at **https://3fd63c03.happy-class-mate.pages.dev** (Cloudflare Production; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`: success). https://happy-class-mate.pages.dev serves the same entry (`index-BGtBPVuP.js`).
- **Deployed content checks:** `/auth` carries the sign-in preload script (`data-hec-preload="sign-in"`); `TeacherLessonReportReview-*.js` holds "Go to Approve"; `family-*.js` holds "See their bills"; `SmartFamilyPaymentModal-*.js` holds the kept-run store; the staff Layout chunk holds `overflow-x-clip` (checked on `81ca7578`'s deploy, unchanged since).
- **What it holds**, in `git log --first-parent 194632c6..ecd01f44`:
  - the R9 independent reviews of C5 (`reviews/R9-*.md`; scores in `QUALITY_SCORECARD.md`, round C5);
  - six corrective builders on the R9 findings (`aurelia/c6-{stu,fam,fin,adm,li,tch}`, status `status/C6-*.md`), merged by the lead with one integration fix each where needed;
  - the lead's own: the month stamps on the school's clock (A40, `641466b6`), sign-in's critical path (A41, `04fc0a96`), the R9 shell fixes (`e6aa6000`), the phone top bar's title, the family hub's `taskShown`;
  - other sessions' main (voice daily reading and its R9 fixes, lesson highlights, Smart upload, the recorder's upload lanes), merged as they landed.

### The R9 Majors, one by one

| Interface | R9 Major | What changed | Evidence |
|---|---|---|---|
| Homework journey | the young scale never reached the homework sheet or the hand-in moment (portalled outside the band) | `BandScope` (`useAgeBand.tsx`) also sets `data-hec-band` / `data-hec-scale` on `<body>`, where every portal renders, in a layout effect; the newest scope wins; removed with the last scope | new `student-band-portals` 17/17 (renders the real provider, Sheet, Dialog and HandInMoment; 7 of 17 fail on the old file) |
| Family home | an all-left family reads "No children are linked", no way to the bills | the home asks Tuition's question and decides with the same rule (`childSelection.ts` `emptyRosterState`, new `allLeftNoBills`); "See their bills · Xem hóa đơn" to `/tuition` | `family-child-switch` 41 (7 new); deployed string |
| Family navigation | "Class reports · Báo cáo buổi học" broke the phone bottom bar | the bar has its own one-word label ("Reports · Báo cáo", `barCopy`); items anchor to the top | `nav-sections` 39 (one-word rule for every bar item) |
| Class workspace and Schedule | the week grid opened cut across afternoon lessons, the "earlier" cue over them | `openingPlan` (`gridLayout.ts`) picks a reachable opening with no box cut at the top and no cue over a box; the cue hides over a box at any scroll | new `schedule-grid-c6adm` 68/68 (every view height 60-800 px) |
| Payment dialogs | the safety panel opened out of view, focus on the month field | first focus on the warning heading or the title, scrolled to the top; a later warning scrolled into view without stealing a field's focus; `overflow-anchor: none`; on a phone the family, amount, month and answer come before any button. Also: a cut-short Batch run remembered and held; another admin's payment held | `family-payment-guard` 427, `retry-key` 81, `tx` 26 |
| Lesson workspace | the phone approval bar never pinned | the shell's staff `<main>` is `overflow-x-clip`, not `overflow-auto` (it was a scroll container that never scrolls); the report's bar and a quiet "Go to Approve" (`ReportReadiness.tsx`) | measured in the preview at 390: the bar at y 775-844 after scrolling 1,200 px; `lesson-workspace` 651; the highlights session confirmed its own bar pins |
| Lesson reports list | "teach the laptop" (the voice session's file) | reworded by the voice session ("the voice engine") | `539537d0` |

Minors fixed in the same round, per area, are in each `status/C6-*.md` (student W2-W10, family Minors 1-8, finance Minors 1-9, admin S3b/S10/H8/P5 and carried items, lesson report Minors 1-10, teacher N1-N8 and R8 N3).

### The lead's own changes in this checkpoint

- **Months on the school's clock (A40, fixed):** ParticipationPoints, ClassSettings and EnrollmentRateEditor use `monthKey()` / `todayKey()`; `school-month-stamps` 21 fails on any new UTC month stamp in `src/`.
- **Sign-in's critical path (A41, improved, gates still missed):** no framer-motion on the sign-in path (UnderlineTabs' underline is a Web Animations FLIP, Auth's fade too, the mascot lazy and only from `lg`); sign-in's chunks preloaded with the entry on `/auth` and on `/` signed out. 13 % less JavaScript before sign-in runs; numbers in `PERFORMANCE_REPORT.md` 6.3.
- **Shell (R9):** public pages keep a signed-out person where they are, other pages replace to `/auth` (`publicPaths.ts`, `public-paths` 25); the sidebar re-reveals its current entry while the menu settles; a teacher's "Classes" crumb is plain text; the phone top bar names the level above a record instead of repeating its name (records only).

### Click-through on the deploy (signed out) and in the preview

1. https://3fd63c03.happy-class-mate.pages.dev/auth on a phone: sign-in paints; Sign in / Create account: the brass underline slides between them.
2. Preview, phone frame `?screen=c6li-phone-bar`: scroll the draft: the approval bar stays pinned at the bottom; `c6li-go-to-approve`: "Go to Approve" moves to the Approve section.
3. `?screen=c6fam-home&current=none&left=owing` (390): "The children on this account have left the school", "See their bills".
4. `?screen=c5fam-home` at 390: the bottom bar reads Home · Schedule · Homework · Reports · More on one line each.
5. `?screen=c6adm-schedule-week-2` at 1024 / 1280 / 1440: today's lessons whole on the first screen, no cue over a box.
6. `?screen=fin-periods&sub=summary&month=2026-11&open=family&pending=notrecorded` (390 and 1280): the panel is the first thing in view, its heading focused.
7. `?screen=c4stu-video&born=2018`: the young child's sheet with 56 px controls and the larger title.

### Commands

| Command | Commit | Result |
|---|---|---|
| `node scripts/pgtest/run.mjs` (full) | the C6 merge (`c4a45165`'s parent) | 35,753 assertions across 169 suites; 2 failed: `tuition bill check` (date-bound, 1-5 Dec, the money session's; clears on 6 Dec) and `app typecheck` (a comment inside a JSX expression in `NowNext.tsx`, fixed in `c4a45165`) |
| `tsc --noEmit -p tsconfig.app.json` | `ecd01f44`'s tree (after merging main's recorder commits) | exit 0, no errors |
| Targeted suites on the lead's changes | `e6aa6000` | 893 assertions, 0 failed (typecheck, nav sections 39, breadcrumbs 28, public paths 25, navigation reachability 113, preload sign in 26, signup form 43, teacher pages c1 84, family learning navigation, register draft 96, lesson workspace 610, school month stamps 21) |
| Builders' suites (each in its worktree) | each branch head | student-homework 57, student-band-portals 17, family-child-switch 41, month-roster 42, family-payment-guard 427, retry-key 81, money-write-paths 20, invoice-status 264, schedule-grid-c6adm 68, schedule-grid-c5adm 38, lesson-workspace 650 (+1 after the shell fix), voice-admin 157, lesson-report-approval 55, teacher-pages-c1 84, register-draft 96 |
| Sign-in timing, before / after | `641466b6` without / with | `PERFORMANCE_REPORT.md` 6.3 |
| Cloudflare + GitHub checks | `ecd01f44` | success (4 of 4) |

- **Not deployed, on purpose:** `smart-family-payment`'s wait answer (R9-FINANCE Minor 8: calculate-tuition's 429 becomes its own 429 "still being calculated", before anything is written; `retry-key` section 11). It waits for the owner's or the money-gate session's yes. Until then the live v11 refuses that case with "could not be read", which the screens show as a refusal.
- **Screenshots, R10 set:** `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r10\<area>\` (78 states of C6, made-up data, reduced motion).
- **Still unverified:** authenticated journeys on the deploy (no test login), authenticated performance and INP, a screen-reader and keyboard pass by a person, a native Vietnamese reader, motion watched at normal speed, 200 % zoom on every portal, a real iPhone.
- **Rollback:** Cloudflare Pages "Rollback" to https://087b05de.happy-class-mate.pages.dev (`194632c6`), or `git revert -m 1` of the six `aurelia/c6-*` merges and the lead's commits listed above. No migration changed; no deployed function changed in this checkpoint.


## (superseded by checkpoint 9) Aurelia final review ready: the integrated candidate `194632c6` (1 Dec 2026), checkpoint 8 = round C5 + the checkpoint 7 review fixes

- **Base SHA** `b1a6ee8e` (checkpoint 7). **Implementation SHA** `194632c6` on main, deployed at **https://087b05de.happy-class-mate.pages.dev** (Cloudflare Production, source `194632c`; GitHub `Cloudflare Pages`, `build`, `deploy`, `report-build-status`: success).
- **Deployed content checks:**
  - the entry `index-yuR-TItg.js` is 626,877 bytes, holding no framer-motion (it was 863 kB);
  - `GlobalCalendar-DDWhAsM5.js` holds "Numbered boxes";
  - `SmartFamilyPaymentModal-PHpSjIlN.js` holds "Check Recorded payments for";
  - `homeworkDraft-z5e1uFyj.js` holds the `pagehide` flush.
- **What it holds**, in `git log --first-parent b1a6ee8e..194632c6`:
  - the R8 reviews (`reviews/R8-*.md`, scores in `QUALITY_SCORECARD.md`);
  - six corrective builders (`aurelia/c5-{tch,fam,stu,adm,fin,li}`, status `status/C5-*.md`);
  - the lead's code review of the round, which fixed one important finding: signing out no longer forgets unresolved family payments (`f4bad720`);
  - the page arrival animation no longer leaves a transform that captured fixed children (`index.css`);
  - the checkpoint 7 review fixes on `aurelia/c6-lead`;
  - merges of other sessions' main (materials entry `892f69f9`, Flipbooks tools button `5b00111d`, the analysis test fix `cd438999`).

### The checkpoint 7 review, finding by finding

| Severity | Finding | What changed | Evidence |
|---|---|---|---|
| High | A homework draft lost its last sentence on a reload within 400 ms | `homeworkDraft.ts`: `pagehide` / `beforeunload` / `visibilitychange` (hidden) flush the pending draft at once (localStorage writes are synchronous there) | `student-homework` 53/53, new case: a second sentence typed and reloaded inside the debounce comes back (`09d7b27d`) |
| Medium | Admin > teacher > Payroll opened November at 00:30 on 1 Dec | the month defaults follow Hanoi (`monthKey()`), not UTC, in TeacherProfile, TAProfileDrawer, InvoiceStatusManager, ManualTuitionRecalc and PointsBreakdownChart; the month option lists in TeacherProfileOverview and TAProfileDrawer use `nowBangkok()` and no longer overflow on the 31st. Two places that WRITE a month (ParticipationPoints, ClassSettings) keep UTC for now (KNOWN_ISSUES A40) | type-check; the deployed bundle |
| Medium | The transcript's speaker key: 4.39:1 and 2.97:1 text, eight wrongly grouped dt/dd | `speakerKinds.tsx`: each group is one `<dt>` (the mark inside it) and one `<dd>`; the meanings, the counts and the line under the key are in full ink (15:1). The lead could not reproduce the two ratios: every text in the key measured ≥ 7.5:1 light and ≥ 9.6:1 dark in the preview, so the reviewer's elements are worth naming if they remain | `lesson-workspace` 610/610 (`9ed40bd7`) |
| Medium | Mobile sign-in: Lighthouse 79, LCP 3.51 s (gates 90 and 2.5 s) | **Improved, not met.** framer-motion left the entry: it came only from one 240 ms fade in `useAgeBand`, now Web Animations. The profile picker (with the family and student copy), the announcements and the recorder's boot mount only after a first sign-in. The admin unlock gate loads only on an admin route. The entry went from 863 kB to 626 kB raw (−27 %). Local production builds, throttled phone profile, a busy machine: bare address LCP 7.6 → 4.2 s, sign-in FCP 3.6 → 2.5 s, JS 1,015 → 837 kB. Sign-in's LCP is the access-card line, painted after the Auth chunk; reaching 2.5 s needs a sign-in that paints before the app's JavaScript (a prerendered form) or a much smaller shell (KNOWN_ISSUES A41) | `PERFORMANCE_REPORT.md` section 6 |
| Medium | Recovery: signing out while the reset form was open landed on sign-in, and the explanation disappeared | Fixed in `9b4b961c` (pushed after `b1a6ee8e`): the SIGNED_OUT redirect skips `/auth/reset-password`, so the page shows its own "no longer signed in" notice with the way on | `navigation-reachability`, `breadcrumbs` |
| Low | The pending-payment fixture seeded sessionStorage while the dialog read localStorage | Fixed in C5-FIN: the fixture seeds the in-flight store, owned by the preview's admin; `&pending=recorded,notrecorded,unknown,aged,legacy,other`, `&keep=1`, `&batchrun=going`, `&big=1` | `family-payment-guard` 340/340; capture `r9/finance/pending-notrec-1280.png` shows the panel with Check Recorded as the primary and Send again second |
| - | Two regression checks fail on `b1a6ee8e` | `analysis claude fallback`: fixed on main by the phone-upload session (`cd438999`). `tuition bill check`: a date-bound test (1-5 Dec the hourly run logs two months; the test counts the whole run log), clears on 6 Dec; its owner (the money-gate session, offline) has the diagnosis. Neither is a data exposure | - |

### Round C5 (from the R8 reviews), the Majors

- **Finance:**
  - A payment kept in flight belongs to the admin who sent it. "Send again" is offered only within 30 minutes. An entry is dropped after 3 days. Opening Recorded forgets nothing. An entry goes only by its own key or by "I have checked". "Check Recorded payments" is the primary action, and the wording no longer promises the money cannot be recorded twice. Sign-out keeps the entries: the lead's review fix.
  - Batch stops before the next family when its dialog closes or on Back. It runs once per tab and never over kept entries.
  - Batch's total is never cut.
  - The single-payment paths refresh the admin home's balances.
- **Admin:**
  - The Schedule at 1024 opens at today's first lesson, with today's lessons in the first screen (seen in `r9/admin/week2-1024.png`).
  - The class page's Next lessons follows the register and opens the sheet in place.
  - The admin home's register state refreshes after a save.
- **Student:** the video sheet has one primary that follows the recorder ("Record my video" … "Send this one" / "Try again"). Failures show once, in a panel. Vietnamese follows the band everywhere.
- **Family:** a family whose children have all left sees their bills with a plain sentence, never "No children are linked". A left child still to pay is pointed to beside the current child.
- **Lesson report:** the Report region opens with its readiness: "N things to fix · Show me the first", "Ready to approve", "Approved … / Changed since". On a phone, Rebuild is no longer the first control. The privacy sentences show only where they apply.
- **Teacher:** the classroom-tools tab is 44 px with no 1.5 s polling. The home links sit on one line where they fit.

### Commands

| Command | Commit | Result |
|---|---|---|
| `tsc --noEmit -p tsconfig.app.json` | `194632c6` | exit 0 (a type error after the C5-LI merge was fixed in `c6-lead`) |
| `node scripts/pgtest/run.mjs` (full) | the C5 merge, before the review fixes | 34,355 assertions across 156 suites. 2 failed: `tuition bill check` (the date, above) and `app typecheck` (the C5-LI type error, since fixed) |
| `ONLY=` the 14 suites the review fixes touch | `08257796` | 1,363 assertions, 0 failed: app typecheck, student homework 53, journey 29, lesson workspace 610, family learning navigation, navigation reachability 113, teacher pages c1 84, register draft 96, family payment guard 340, retry key 72, teacher payroll totals 20, schedule grid c5adm, breadcrumbs 27, nav sections 26; `finance-reception-navigation` 2/2 |
| `ONLY=` the suites shared with the materials push | `194632c6` | 257 assertions, 0 failed, with `materials entry` 18 |
| `node scripts/run-bun-tests.mjs` | C5 | 286 pass, 1 fail: `familyDashboardBatch` calls a plain `git show`, which the FAT32 E: drive refuses; environment only (287/287 on C:) |
| `vite build` | `08257796` tree | built in 8 min 57 s |
| `design-tokens-check` | `08257796` | PASS |
| Lead code review (`code-review` medium) of the C5 diff | `cbca4e58` | 1 important finding (sign-out forgot unresolved payments), fixed in `f4bad720`; 1 nit (the 3-day drop), kept as the R8 brief asked |

- **Screenshots, R9 set:** 85 under `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r9\<area>\`. The finance rows were retaken with their `screen=` parameter. Four pages that scroll themselves on arrival came out blank in headless Chrome: `c5fam-tuition-left-1280`, `c5li-report-refused-approve-1280`, `c5li-record-jump-1280`, `home-today-1024`.
- **Deployed on the owner's yes (1 Dec 2026):** `smart-family-payment` **v11** refuses a payment when any child's balance cannot be read (R8-FINANCE Minor 8; `family-payment-retry-key` section 10). `list_edge_functions` shows v11 ACTIVE with verify_jwt true; a POST without a token answers 401, OPTIONS 200. Deployed from `204e72c2` (`index.ts` and `_lib/rate-limit.ts`, its only relative import).
- **Still unverified:** authenticated journeys on the deploy (no test login), authenticated performance and INP, a screen-reader and keyboard pass by a person, a native Vietnamese reader, motion watched at normal speed, and 200 % zoom on every portal.
- **Rollback:** Cloudflare Pages "Rollback" to https://abdbffd0.happy-class-mate.pages.dev (`b1a6ee8e`), or `git revert -m 1` of the six `aurelia/c5-*` merges and `aurelia/c6-lead`. No migration and no deployed function changed.

## Aurelia review ready: checkpoint 7, round C4 from the R7 reviews (1 Dec 2026)

- **Base SHA** `60ace62e` (the integrated candidate below). **Implementation SHA** `b1a6ee8e` on main, deployed at **https://abdbffd0.happy-class-mate.pages.dev** (Cloudflare Production, source `b1a6ee8`). GitHub check-runs at `b1a6ee8e`: `Cloudflare Pages`, `build`, `deploy` and `report-build-status` success. Deployed content: `GlobalCalendar-mKguLbCj.js` holds "Class names for the numbered boxes" (the new week grid), `SmartFamilyPaymentModal-CtuBOUwm.js` holds `hec.family-payment.in-flight`, and `Index-BE5EOn2m.js` is 2,213 bytes (the bare address's chunk; it had 110 dependencies).
- **The work arrived in this order:**
  1. The family-payment retry key A35, with its own session: `smart-family-payment` v10 deployed 1 Dec; screens in `fefafc49`.
  2. The lead's fixes: `0f46f44c`, `73c01218`, `50dafda4`, `4d6966a4` and the shell commit after it.
  3. The independent R7 reviews (`reviews/R7-*.md`, scores in `QUALITY_SCORECARD.md`): 0 Blockers, 11 Majors.
  4. Six corrective builders, one per portal. Branches `aurelia/c4-{stu,fin,adm,fam,li,tch}`, merged with `--no-ff`; status files `status/C4-*.md`.
  5. Lead fixes after the merges: `04363938`, `e2a7d72f`, `114c0384` and the register-draft suite update.
  `git log --first-parent 60ace62e..b1a6ee8e` lists all of it.
- **Where the work ran:** on E:, after C: filled up (`E:\hec-work\aurelia-cont`, a GitHub clone; one shared `node_modules` above the clones).
- **What a person meets (fixture-only: the preview harness, made-up data; every state opens by its address with no click, `PREVIEW_SCREENS.md`):**
  - **Student:**
    - Video homework hands in like written homework, inside the sheet. The easy recorder is for the young bands only. The hand-in moment and a saved result ("Handed in" with the time) are followed by Next homework and Back to Home.
    - A failed upload is a calm bilingual line with Try again, which resends the same take.
    - Routes: `?screen=c4stu-video&born=2009`, `&video=sent`, `&born=2018&drive=send&vupload=fail`.
    - The desktop title says "My classes" / "Reports", as the page does.
    - The shell and the page share one left edge (`?screen=student-home&born=2009` at 1440).
  - **Family:**
    - A left child's bill no longer says "Viewing:" another child.
    - Each left child says "Still to pay", "Nothing left to pay" or "Could not be checked", read from `carry_out_debt`, with no amount.
    - "Held" in Vietnamese is "Đã diễn ra".
    - The header titles are bilingual.
    - Routes: `?screen=c4fam-tuition`, `&link=left`, `&left=owing`, `&free=1`; `?screen=c4fam-reports&roster=failnow`.
  - **Teacher:**
    - A register saved from a calendar or the tools says "Register saved · <class> <time>", only after the server.
    - The classroom-tools button is an edge tab that rises above bottom bars, moves off links and peeks on money pages.
    - The class page leads with its next lessons and their times.
    - The home's grading count is visible in the preview.
    - Routes: `?screen=c4-register-saved&reset=1`, `c4-register-failed&reset=1`, `c4-class`, `c4-home-grading`, `c4-tools-bar` (390).
  - **Admin:**
    - The week grid shows a class name whole or a number with a key above the grid ("Class names for the numbered boxes"). A box is exactly as tall as its lesson, with no "…" and no growing box.
    - Day counts say "(1 cancelled)".
    - The home at 1024 stacks Today under the decisions, and the register badge never wraps inside its pill.
    - The student Overview shows the child's own rate ("Free place" at 0) beside the class fee.
    - Routes: `?screen=c4adm-schedule-week-2` (1024 / 1280), `c4adm-schedule-week-3`, `c4adm-home-register` (1024), `c4adm-student-own-rate`, `c4adm-student-free-place`.
  - **Finance:**
    - The Finance title holds at 1024 (buttons below it).
    - A failed balance read is "Balance not read" with the reason and Read again, never 0 or Settled. Record stays off until every child is read, and Batch lists every family it leaves out and why.
    - Reads go three at a time and wait on a 429, saying so.
    - A payment is kept in localStorage BEFORE it is sent. When a dialog reopens, in any tab, it is looked up by its key and offered as "Send again" with the same key.
    - The admin home's balances refresh after a payment.
    - The fixture's months are pinned, so a closed October shows on any date.
    - Routes: `?screen=fin-periods&sub=summary&month=2026-10&closed=1` (390 / 768 / 1024 / 1280), `...&month=2026-11&open=family&family=nguyen&read=fail`, `&read=limit`, `&pending=notrecorded`, `&open=batch&step=results&read=fail`, plus 20 URLs in `status/C4-FIN.md`.
  - **Lesson Intelligence and sign-in:**
    - The privacy line says only what AGENTS.md states: a cloud server within minutes, audio sent to Groq and Cloudflare, deletion 3 h after the report, waiting for a Lark hold. It is one constant, `MONITOR_PRIVACY`.
    - The approve and delete dialogs show their own busy words and are announced.
    - "Ready to approve" appears only when it is true; a failed class list has Try again.
    - Stale Voices figures are neutral, never green.
    - The feedback rating is a radio group.
    - Routes: `?screen=c4li-report`, `c4li-approve-busy`, `c4li-approve-failed`, `c4li-classlist-failed`, `c4li-voices-stale`, `c4li-reset-failedlink` (390).
  - **Everyone:**
    - The bare address, signed out, downloads 1,016 kB in 27 files instead of 1,892 kB in 120. The old hubs moved, unrouted, to `pages/legacyHubs.tsx`.
    - The browser's Install control takes the theme.
    - The staff menu keeps the current entry in view.
- **Screenshots (R8 set, made-up data, reduced motion forced):** 80 under `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r8\<area>\`, plus `li/c4li-classlist-failed-1280-pane.jpg`, taken in the browser pane. Two class-list states render in a browser but not in a headless capture (the page scrolls itself on arrival).
- **Commands on `b1a6ee8e`** (lead, this machine, on E:):

| Command | Result |
|---|---|
| `node ../node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | exit 0, no output (one type error after the C4-FIN merge fixed in `04363938`) |
| `node scripts/pgtest/run.mjs` (full) | 34,205 assertions across 155 suites; 3 failed. `register draft`: the lead's own refused-Held change; suite updated, **96/96**. `tuition bill check` and `analysis claude fallback`: **these fail on main without this round** (rerun at `1bc496e1`), after other sessions' commits `d2859e4a` / `6442ce28`; reported to that session. |
| `node scripts/run-bun-tests.mjs` | 286 pass, 1 fail. `familyDashboardBatch.test.ts` runs a plain `git show`, which git refuses on the FAT32 E: drive without `safe.directory`. It is an environment failure, not code: the file is unchanged and passed 287/287 on C: |
| Suites per merge | family child switch 31, family learning navigation, navigation reachability 113, register draft 96, teacher pages c1 81, teacher payroll totals 20, family payment guard 249, family payment retry key 55, money write paths 20, family payment transaction 26, recorded payment guard 25, invoice status 264, breadcrumbs 27, nav sections 26: all pass |
| `node scripts/design-tokens-check.mjs` | PASS, 80 pairs x 2 themes |
| `node scripts/design-rollout-inventory.mjs` | totals since `e332df72`: palette 721 -> 709, `dark:` 206 -> 203, hex 139, rgb 51, cuts 52 (none rose) |
| eslint on the 101 `src` files changed this round | 283 `no-explicit-any`, no other error |
| `vite build` | built in 6 min 13 s (on E:), only the chunk-size advice |
| Page loads (`PERFORMANCE_REPORT.md` section 6) | bare address after the fix: 1,016 kB / 27 files (was 1,892 / 120); LCP 5.5 s on a busy machine, the same as before within the noise |

- **Money and authority:**
  - No rpc, write, argument, price, sum, permission or migration was changed by C4. `smart-family-payment` v10 (A35) was deployed by its own session on the owner's "Deploy now".
  - C4's family-payment changes are client-side. What changed: when a payment is kept and looked up, a failed read is never 0, and the pacing.
  - The money-gate session ("Tuition function with discounts") was sent a note and is offline. The push went ahead because nothing in C4 alters a money figure, a calculation or a write.
- **Open defects:**

| Defect | Severity | Owner | State |
|---|---|---|---|
| No signed-in run on the deploy | gate | owner (a test login) | open |
| `tuition bill check` and `analysis claude fallback` fail on main | regression on main (not Aurelia) | the phone-upload / lesson-report session | reported 1 Dec |
| The privacy sentences and about 60 new Vietnamese drafts need the owner's reading | content | owner | open (HANDOFF decision 5) |
| The reset page's "no longer signed in" notice is replaced at once by the sign-in redirect (`useAuth.tsx:52-56`) | Minor | lead / owner | open |
| Not re-reviewed: C4 | evidence | next reviewer (R8) | open |

- **Rollback:** Cloudflare Pages "Rollback" to https://607bee0c.happy-class-mate.pages.dev (`60ace62e`), or `git revert -m 1` of the six `aurelia/c4-*` merges. The function v10 stays: it accepts requests without a key.

## (Superseded by `194632c6` above) Aurelia final review ready: the integrated candidate of 30 Nov 2026

- **Base SHA** `0cce513d` (live before this continuation; the brief's baseline `c13b75c8` is its ancestor). **Implementation SHA (integrated candidate)** `60ace62e`, deployed at **https://607bee0c.happy-class-mate.pages.dev** (Cloudflare Production, source `60ace62`; deployed content: `UnderlineTabs-BJBr_zXS.js` contains `countSuffix`, `Admin-7j7QWI5M.js` contains `countSuffix:"unread"`). GitHub check-runs at `60ace62e`: `Cloudflare Pages` success, `deploy` success, `report-build-status` success.
- **How it got there:** the three rounds were first integrated as `e332df72` (https://5fe246f0.happy-class-mate.pages.dev; `TeacherLessonReportReview-CQzgeHQp.js` contains "Approve and share", `AttendanceDrawer-DHiceDDU.js` contains `hec-register-draft:v2`). Its full regression run had one failed suite, `finance and reception navigation`: C3-ADM (`96bd41a9`) had put "· N unread" inside the Reception Feedback tab's label, so the suite could no longer find a tab named "Feedback". `e8139a2c` keeps the label plain and puts "N unread" in the tab's count (a new optional `countSuffix` on `UnderlineTabs`; the words on screen are unchanged). After it, only merges of other sessions' work from `origin/main` (`44a571bb`: class-highlight clips made 1080p in the browser, reception TV music bundled in the TV app; `60ace62e`: recorder re-arms a lesson armed but never started after a reload), plus docs: `8229d79b` (escapes two quoted JSX lines that broke GitHub Pages' Jekyll since checkpoint 5: Pages `build` failure at `a9920a2f`..`e332df72`, success from `8229d79b`; the app never depended on it), `797b7c54` (scorecard R6), then this entry.
- **What the candidate holds:** three building rounds on every portal: C1 (13 builders, checkpoints 1-4), C2 (6 corrective builders from the R5 reviews, checkpoint 6), C3 (5 corrective builders from the R6 reviews, plus lead fixes), integrated and pushed together as `e332df72`. Every checkpoint's own entry below gives its SHA, deployment, routes through visible controls, fixtures, commands and defects; they are the review units. C3 (from `800907af` to `e332df72`): `git log --first-parent 800907af..e332df72`; builders' accounts `status/C3-{STU,FAM,ADM,FIN,LI}.md`.
- **C3 in one line per portal (fixture-only unless said; full routes in each status file):**
  - Student: the sheet's foot never wraps at 375 px (two rows below `sm`; lead's capture `scratchpad/aurelia-cont-shots/final/student/stu-homework-dialog-375.png`); the class catalogue for a child with no class has loading, failed and empty states; the check-in toast waits for the sheet; no server words reach a child; the grade moment also on Home; one spelling of "My classes".
  - Family: Tuition never calls a lesson nobody marked "Present" (reads `marked_by` and the placeholder filter, no note text); children who have left with a bill holding money are listed on Tuition and open by name; the last two ways to an unnamed child page closed.
  - Teacher (lead): no Seal after a register save; the "homework submitted" notification opens that submission on its class in grading; the teacher home's to-grade count is one counted read; the classroom-tools button steps aside on money pages on a phone.
  - Admin: "In class now" agrees with the header; the family balance first on a phone and in "Needs a decision"; the Schedule and the teacher class calendar open with today's lessons in the first screen (capture `final/admin/adm-schedule-week-1280.png`); Reception's messages brought into view.
  - Finance: a closed month says what moved since the close in words; one family-payment guard for Single and Batch (an unclear answer, including a 400 after the payment may have been saved, holds the family and month until Recorded payments is opened); Close and booking only for this month and the five before it; no "Closed" when closing is not known.
  - Lesson Intelligence and sign-in: the Report editor rebuilt (Absent red with its word, named confirmations that stay open, approving drawn as a confirmation not a deletion, server words behind "Details"); the reset page's submit in the first screen, the named account kept in step with every auth event; Voices sections never hidden until scrolled.
- **Commands on the integrated candidate** (lead, this machine):

| Command | Commit | Result |
|---|---|---|
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | `e332df72`, `44a571bb`, `60ace62e` | exit 0, no output each time (two type errors after the C3-LI merge fixed in `ff549c3a`) |
| `node scripts/pgtest/run.mjs` | `e332df72` | 33,855 assertions across 152 suites, **1 suite failed**: `finance and reception navigation` ("No tab: Feedback", cause above); every other suite passed |
| `node scripts/finance-reception-navigation.test.mjs`, then `ONLY="finance and reception navigation,reception music,class highlights,reception display" node scripts/pgtest/run.mjs` | `e8139a2c`, `44a571bb` | 2/2 pass; the four suites ok (136 assertions), 0 failed |
| `node scripts/pgtest/run.mjs` (full, again) | `60ace62e` | **33,878 assertions across 152 suites, 0 failed** (30 min 29 s) |
| `node scripts/run-bun-tests.mjs` | `e332df72` | 287 pass, 0 fail (19 files) |
| `node scripts/run-bun-tests.mjs` (again) | `60ace62e` | 287 pass, 0 fail (19 files) |
| `node scripts/design-tokens-check.mjs` | `e332df72`, `e8139a2c` | PASS, 80 pairs x 2 themes |
| `node scripts/design-rollout-inventory.mjs` vs `0cce513d` | `e332df72` | totals palette 726 -> 721, hex 139 -> 139, rgb 53 -> 51, `dark:` 207 -> 206, cuts 55 -> 52, files in scope 143 -> 136; one file rose, `ReceptionMusic.tsx` cuts 0 -> 2, another session's new reception file (9a75093c), not this round's |
| `node node_modules/eslint/bin/eslint.js` on every `src` file changed since checkpoint 6 (111) | `e332df72` | no new error: the only non-`any` errors are 5 in `TuitionBulkDownload.tsx` lines dated 2025 (`git blame`); 296 `no-explicit-any`. No whole-repo lint baseline exists (never run before this project) |
| `node node_modules/vite/bin/vite.js build --emptyOutDir` | `e332df72`, `44a571bb` | built (1 min 55 s; 2 min 54 s), only the chunk-size advice |
| eslint on the two files `e8139a2c` changes | `e8139a2c` | `UnderlineTabs.tsx` clean; `ReceptionTab.tsx` 16 `no-explicit-any`, the same 16 as before the change |
| GitHub check-runs | `8229d79b`, `60ace62e` | `build` success (8229d79b), `deploy` success, `report-build-status` success, `Cloudflare Pages` success (both) |

- **Independent reviews:** R5 (of checkpoints 1-4) and R6 (of checkpoint 6) for every portal, QA-ENGINEERING-2 and -3; scores in `QUALITY_SCORECARD.md`. Latest independent scores (R6): student 76-87, family 80-85, teacher 80-89.4, admin 77-85, finance 76-79, Lesson Intelligence and sign-in 79-85. **No interface has reached its bar (90 / 92 / 95).** No Blocker anywhere; QA-ENGINEERING-3 found 0 Majors in C2. **C3 has NOT been independently reviewed:** it was checked by the suites, the type-check, the build and the lead's reading of every changed line near a write, a money figure or an auth call. The next reviewer should score C3 against `R6-*.md`.
- **Gates and their state:**

| Gate (brief §7) | State | Evidence or what closes it |
|---|---|---|
| Visual / rubric bars | **not met** | R6 scores above; C3 not re-scored |
| Reachability of inventoried features | met for the routes the suites list | `navigation-reachability` 113/113, `nav-sections` 26, `breadcrumbs` 27; `FEATURE_REGISTRY.json` not regenerated this round |
| Failed save, retry and reload where a workflow persists | met in the preview (fixture-only) and at the database level for homework | ledger checkpoints 1-3 and 6; `student homework journey` (real migrations, RLS) |
| A signed-in run on the deploy | **unverified** | no fictional test login exists; the owner creates one (or says the lead may) |
| Responsive 375-1440 (+1920), dark, EN/VI, 200 % zoom | partly | captures at 375 / 390 / 1280 and dark for the homes; 768, 1024, 1440, 1920 and 200 % zoom not captured; Vietnamese drafts unread by a native speaker |
| Accessibility (WCAG 2.2 AA) | partly | focus order, labels and live regions fixed where reviewed; no screen-reader or keyboard-only pass by a person |
| Performance (LCP, CLS, INP, Lighthouse) | **not measured this round** | `PERFORMANCE_REPORT.md` is from before C1; a cold-cache run on the same device profile is still to be done |
| Motion watched | **not done** | every review judged motion from code with reduced motion forced; no normal-speed clip captured |
| Data and authority | met as far as read | no rpc, write, argument, retry key, price, sum, permission or route changed except the named, reviewed ones; no migration applied; no edge function changed by this round |

- **Open defects (most harm first):**

| Defect | Severity | User impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| No signed-in run on the deploy | gate | the link, read and save together on the real backend unproven in a browser | - | the checkpoint routes on `607bee0c` as a fictional user | none | owner (test login) | open |
| `smart-family-payment` has no retry key | Major (backend, existed before) | a resend after a lost answer can record a family's payment twice; the screens now hold it and say so | `KNOWN_ISSUES.md` A35 | a server idempotency key | code | owner / backend | open |
| Two lessons in one slot squeeze class names to one letter per line in the Schedule's week grid at 1280 | Minor (craft; names-whole rule) | names read "Star ters Star s" when lessons overlap | `?screen=c1-schedule-week` | names wrap at word boundaries or the event shows a short name with the full name on hover and in the sheet | `scratchpad/aurelia-cont-shots/final/admin/adm-schedule-week-1280.png` | next admin round | open |
| `admin_balances_to_check()` cannot tell months still unpaid | Minor (wording removed) | the home shows the amount, not how long | `KNOWN_ISSUES.md` A36 | the SQL in `status/C2-ADM.md` | code | owner (migration) | open |
| The daily check-in can overwrite a real streak with 1 | Minor (existed before) | a child's streak resets | A34 | a guarded upsert | code | owner's go | open |
| A missing payroll total would read 0 | Minor (not reachable today) | - | A38 | "figure unavailable" | code | next finance round | open |
| States built in C2/C3 not captured (paid at the close, unpriced child, partial close, batch no-answer, player across parts, failed record read, reset with a failed link) | evidence | reviewers judged them from code | - | captures | - | lead / next reviewer | open |

- **Production prerequisites and owner decisions:** `HANDOFF.md` "Decisions waiting on the owner" (several closed since: the overdue figure now reads `admin_balances_to_check()`; a parent's Homework visit no longer counts), `KNOWN_ISSUES.md` A34-A38, the proposed balances SQL (`status/C2-ADM.md`), the reset page's recovery-only gate (needs a real recovery link to prove), a fictional test login.
- **Rollback:** Cloudflare Pages "Rollback" to any earlier deployment in the ledger (first integration: `5fe246f0`; checkpoint 6: `6cc93fbc`; before this continuation: `c368b5c7`), or `git revert -m 1` of the merges listed in each checkpoint entry. No migration and no edge function was changed by this continuation, so a front-end rollback is complete.

## Continuation round C1 (Claude, from 30 Nov 2026): review entries for Codex

Lead: Claude (Opus 5.5) in worktree `.claude/worktrees/aurelia-cont`, branch `aurelia/cont`, pushed to `main` per checkpoint. Builders: background agents in their own worktrees (Opus for C1 STU-HW, FIN, ADM-PROFILES, ADM-CLASSES, LI, FAM, TCH-DAY, TCH-PAGES, AUTH-HOME, FIN-PAY-REP; Sonnet for STU-PAGES, OPS, ADM-SYS). No Fable supervisor was used: the lead session supervises and integrates. Builders edit and commit only; the lead merges, reads every changed line near a write, a money figure, an auth call or a route, and runs the checks. Each builder's status file is `status/C1-<UNIT>.md`.

Evidence labels used below: **deployed** (read from the immutable Cloudflare URL), **isolated authenticated (database)** (real migrations in pglite, fictional users, RLS on), **fixture-only** (the preview harness: real pages over a fake client with made-up data), **source-only** (read in the code).

### Aurelia review ready: C1 checkpoint 1, the student homework journey (plus student pages, admin profiles, lead navigation fixes)

- **Base SHA** `0cce513d` (live before this round). **Implementation SHA** `eb378077` (merge of `origin/main` 19659c4d into `aurelia/cont`; the units are the merges `e9c01400` STU-PAGES, `6f24dcc2` ADM-PROFILES, `28b08000` STU-HW, and lead commits `dff36325`, `7fe50e90`, `1addef3b`, `7f656df3`, `097b8e37`, `b3ea044a`; `git log --first-parent 0cce513d..eb378077`). **Immutable deployment** https://19a57cd4.happy-class-mate.pages.dev (Cloudflare Production, source `eb37807`). Baseline for comparison: https://c368b5c7.happy-class-mate.pages.dev (`0cce513`).
- **Portals:** student (home in four bands, homework, lesson page, analytics, record, videos, vocabulary deck, inactive landing), administrator (student / teacher / family profiles and their directories), shell (breadcrumbs, menu lighting, command palette).
- **Changed paths:** `src/components/student/{HomeworkSubmission,HomeworkDetailDialog,GradeCelebration,InactiveStudentLanding,SrsReviewDeck,StudentAnalyticsModal,StudentClassLeaderboard,StudentOverviewTab}.tsx`, `src/components/student/home/{NextThing,HomeSections,LevelGate}.tsx`, `src/components/student/homework/HomeworkView.tsx`, `src/components/student/analytics/*`, `src/components/video-homework/VideoProgressCard.tsx`, `src/pages/{StudentAssignments,StudentDashboard,StudentLessonDetail,StudentRecord,StudentDetail,TeacherProfile,FamilyDetail,Students}.tsx`, `src/components/admin/{profile/*,people/useDirectoryParams.ts,FamiliesList,FamilyMembersManager,StudentsList,StudentsPageFilters,TeachersList}.tsx`, `src/lib/{homeworkDraft,momentGate,studentHomework,breadcrumbs,navSections}.ts`, `src/hooks/useLoginChallenge.ts`, `src/lib/copy/{student,studentPages,studentWalls,studentLessons}.ts`, `src/components/AdminTopBar.tsx`, `preview/visual-ux/{fakeSupabase,fakeFiles,fixtures}.ts`, `preview/visual-ux/screens/{c1stupages,c1profiles,index}.ts`, `scripts/pgtest/{student-homework-journey (new),student-homework,family-learning-navigation,breadcrumbs,run}.mjs`.
- **What a person meets (student, from Home):**
  1. Sign in as a student (fixture: `?screen=student-home&born=2009&persist=1`, child "Nguyễn Hoàng Phương Quỳnh Trâm Anh", teen band). Home shows "The next thing": the earliest late homework ("Unit 5 reading log", class "Starters Stars (Mon/Wed)", "Due Sat 28 Nov") and one verb, "Open my homework".
  2. Press it. Expected and observed (fixture-only): the address becomes `/student/assignments?homework=hw-late`, the sheet opens on that homework; the PDF is a quiet secondary; the one filled button is pinned at the foot ("Write my answer", then "Send to my teacher"), beside "Back to Home".
  3. Type an answer, press Send. Observed (corrected after review R5-STUDENT M1): the sheet stays on "Handed in Mon 30 Nov, 12:09" and "What you handed in: I read pages 42 and 43 aloud to my mum.", with "Change my answer", "Next homework", "Back to Home". The lead read the sheet's text, not a screenshot, so the hand-in moment itself was NOT seen: the independent review found it is drawn under the sheet (z-index), which the C2 student round fixes.
  4. Reload. Observed: the same homework reopens on the same saved result (the preview keeps its writes with `&persist=1`; on the real site the read-back is `get_student_homeworks`, proven against the real rules below).
  5. Failed upload: `?screen=student-homework&born=2009&homework=hw-soon&upload=fail-once`, type, choose a photo, Send. Observed: "The photo did not upload. / Ảnh chưa tải lên được." with both the text and the photo still there; Try again: handed in, one upload recorded (`window.__previewUploads` length 1). A failed SAVE after a good upload reuses the uploaded file (`&save=fail-once`, documented in `status/C1-STU-HW.md` B3).
  6. Earned moment: `?screen=student-homework&hw=grade-new` in a fresh tab: "Your teacher marked your homework. Grade: A" appears once; reload: no moment (it is marked seen as it is shown, `celebration_seen_<id>`); nothing is awarded from the browser.
  7. Return path: "Back to Home" in the sheet; closing the sheet removes `?homework=` (Back when this page added it).
- **What a person meets (admin, from Home > Students):** `?screen=c1-students-filtered` (search "Thảo", sort Z-A) -> "Nguyễn Hoàng Phương Thảo Nguyên" -> one header (full name, "Active · In 1 class now", one filled "Edit details") and "Needs a decision (2)" built only from rows the page read -> "Back to students (filtered)" returns to the same search. Teacher and family the same (`?screen=c1-teacher-new`, `c1-family-three`); full list of steps in `status/C1-ADM-PROFILES.md`.
- **Screenshots** (same fixture, same width, reduced motion forced; made-up data): before `screenshots/c1/before/` (base `0cce513d`), after `screenshots/c1/after/`: `stu-home-teen-390`, `stu-home-early-390`, `stu-homework-dialog-390` (before: "Download PDF" was the dark primary and Send below the fold; after: one pinned primary), `stu-homework-saved-390`, `stu-home-teen-1280`, `adm-student-profile-390/1280`. Normal-motion clips: not captured (open gap, B2).
- **Commands and results** (lead, on `aurelia/cont`):

| Command | Commit | Result |
|---|---|---|
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | `097b8e37` | exit 0 (6 min 47 s) |
| `ONLY="student homework journey,homework for present" node scripts/pgtest/run.mjs` | `097b8e37` | 29 + 28 passed, 0 failed (isolated authenticated, database: a fictional child hands in the form's exact row and reads it back through `get_student_homeworks`; another child can neither read it nor hand in homework not theirs) |
| `node scripts/pgtest/{student-homework,family-learning-navigation,breadcrumbs,nav-sections,navigation-reachability}.test.mjs` | `097b8e37` | 31, PASS, 27, 25, 113 passed; 0 failed |
| `node scripts/design-tokens-check.mjs` | `097b8e37` | PASS, 80 pairs x 2 themes |
| `node scripts/design-rollout-inventory.mjs` vs the base | `097b8e37` vs `0cce513d` | no file rose; totals palette 726 -> 726, hex 139 -> 139, `cut` 55 -> 54, files in scope 143 -> 142 |
| `node node_modules/eslint/bin/eslint.js` on the 44 changed `src` files | `b3ea044a` | 0 new non-`any` errors after two fixes (`b3ea044a`); 145 `no-explicit-any` errors and 4 `react-refresh` warnings remain, not compared line by line with the base (the repo has no lint baseline) |
| `node node_modules/vite/bin/vite.js build` | `097b8e37` | built in 6 min 33 s, no errors |
| Deployed bundle check | `eb378077` | `assets/StudentAssignments-DxNK1V9i.js` contains `hecHomeworkOpened`; `HomeworkSubmission-C9gZLP97.js` contains `hec-hw-draft:v1` |

- **Rules changed on purpose (brief §4):** the home's first task is now the OLDEST late homework within the existing 30-day window (was the most recently missed); `student-homework.test.mjs` locks the new rule. `?homework=<id>` now stays in the address while the sheet is open (was removed on open); `family-learning-navigation.test.mjs` locks it.
- **Writes:** the `homework_submissions` upsert and the `early_submission_rewards` insert have the same columns and arguments as before (lead read both; the new suite reads the upsert's columns out of the form and fails if they change). Reads per hand-in: 3-4 -> 2.

| Defect | Severity | Impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| Signed-in run on the deploy not done | gate | the link, read and save together on the real backend are unproven in a browser | needs a fictional student login | journey 1-7 on `19a57cd4` | no test account exists | owner (create a test student, or say the lead may) | open |
| "Install" sits over the phone header | Minor | covers part of the header at 390 px | `stu-home-teen-390` after | no overlap | screenshot | lead (shell, `Layout`/`PWAInstallButton`) | open |
| The PDF button takes the first focus ring when the sheet opens | Minor | looks selected | `stu-homework-dialog-390` after | focus on the sheet's title or the answer | screenshot | C1 STU-HW follow-up | open |
| A photo uploaded before a failed save stays in storage if the child gives up | Minor | an unused file | `&save=fail` then close | nothing left behind | source-only | backend (a cleanup job) | open |
| The young band's WeekPath week still starts by the device's day | Minor | on a Sunday the path and the strip disagree | source | Hanoi ISO week | `status/C1-STU-HW.md` | lead | open |

- **Rollback:** Cloudflare Pages "Rollback" to deployment `c368b5c7` (production before this round), or `git revert -m 1 28b08000 6f24dcc2 e9c01400` plus the lead commits; no migration and no edge function changed in this checkpoint.

### Aurelia review ready: C1 checkpoint 2, finance periods, family child switch, Lesson Intelligence, classes and schedule, reception, approvals

- **Base SHA** `77a492a7` (checkpoint 1 plus its ledger entry). **Implementation SHA** `1b55f99c` (`git log --first-parent 77a492a7..1b55f99c`: merges `d979aca6` LI, `13ee57d7` FAM, `39616432` FIN, `b77418da` ADM-CLASSES, `bc8992cd` OPS, `2e15dcae` ADM-SYS, lead `79bd778a`, `2fae70b5`, and `origin/main` b5d021d4 (another session's Lark file decisions, not this round's)). **Immutable deployment** https://0c7ffa6b.happy-class-mate.pages.dev (Cloudflare Production, source `1b55f99`; deployed: the live `assets/Admin-B2CRFsSK.js` contains the new Finance state "the latest read failed").
- **Portals:** administrator (Finance, classes, Schedule, reception desk, approvals, Level Defence, Voices), teacher (lesson reports list, lesson workspace, lesson monitor), family (Tuition, class reports, home portrait, child switcher), public (feedback form thank-you), student (wallet).
- **Changed paths:** finance `src/components/admin/{tabs/FinanceTab,FinanceSummary,CloseMonthDialog,TuitionBulkDownload,LedgerBalanceInspector,QuickPayPanel,RecordPaymentDialog,RecordedPaymentManager,SmartFamilyPaymentModal,BatchFamilyPaymentModal}.tsx`, `src/hooks/useFinanceOverview.ts`, `src/lib/{tuitionStatus.tsx,copy/finance.ts}`; family `src/pages/{Tuition,FamilyDashboard,StudentLessonReports}.tsx`, `src/components/family/{childSelection.ts,useChildSwitched.ts,SiblingLinks.tsx,portrait/*}`, `src/components/{ProfilePicker,ProfileSwitcher}.tsx`, `src/components/student/LessonReports.tsx`, `src/lib/copy/{family,familyTuition}.ts`; Lesson Intelligence `src/components/lessonWorkspace/*`, `src/components/lessonReports/LessonRecord.tsx`, `src/hooks/{useLessonWorkspace,useLessonAudio}.ts`, `src/lib/{lessonWorkspace,voiceAdmin}.ts`, `src/components/admin/voice/*`, `src/pages/{TeacherClassReports,TeacherLessonReportReview,TeacherLessonReports}.tsx`; classes `src/pages/{ClassDetail,Classes,Schedule}.tsx`, `src/components/{calendar/*,schedule/GlobalCalendar.tsx,admin/class/*,admin/ClassesList.tsx,admin/people/ClassesDirectory.tsx,admin/tabs/ClassesTab.tsx}`, `src/lib/classColors.ts`; operations `src/components/admin/{tabs/ReceptionTab,EnrollmentRequestsManager}.tsx`, `src/pages/ReceptionFeedback.tsx`, `src/components/student/StudentWallet.tsx`; approvals `src/components/admin/{approvals/ApprovalInbox,tabs/LevelDefenseTab}.tsx`; preview `preview/visual-ux/screens/{c1li,c1classes,c1fin,c1ops,c1admsys,family,index}.ts`, `fakeFiles.ts`; tests `scripts/pgtest/{family-child-switch (new),lesson-workspace,voice-admin,navigation-reachability,run}.mjs`.
- **Routes through visible controls (all fixture-only unless said):**
  1. **Finance, admin** (`?screen=fin-periods&sub=summary&month=2026-10`; made-up October and November with different totals): Home > Finance > Summary shows "Summary, October 2026"; each figure carries "October 2026", a one-line definition taken from the code and a link. Press "The recorded payments" under Total Collected (13.760.000 ₫): observed `sub=recorded&month=2026-10`, Recorded's "Total recorded 13.760.000 ₫" (the same figure). Back returns to the Summary for October; a reload keeps the month (it is in the address). Billed links to Bulk Download for October (`sub=bulk&month=2026-10`, files named 2026-10); the header's "Close Oct 2026" targets the same month. States: `&closed=1` (frozen figures, "Show live"), `&snap=fail` ("Could not check whether October 2026 is closed", Close disabled), `&refetch=fail` ("Shown as read at HH:MM; the latest read failed"), `&pay=flaky|lost|refuse` (the three payment outcomes said in the form). Full list: `status/C1-FIN.md` steps 1-13.
  2. **Family, parent with two children** (`?screen=family-tuition&slow=first`): Tuition opens on Lê Minh Khôi with `?student=kid-khoi`; press "Lê Bảo Châu" while Khôi's answer is still pending (4 s): observed the heading and every figure are Châu's ("Nothing to pay now", 1.995.000 ₫ paid) and stay Châu's after Khôi's late answer arrives; Back: Khôi again, `?student=kid-khoi`. `&link=other` (a link naming another family's child) shows the selected child and says the link was not for this account. `&kids=1` shows no switcher. Reports (`?screen=family-reports`) keep the child across a switch, a quiz and Back.
  3. **Lesson Intelligence, teacher** (`?screen=c1li-lesson`): Class notes & reports > Lesson reports > a linked lesson > Recording: press the transcript line "0:06" (pointer, or Enter): observed `?t=6` in the address, that line marked current, the audio playing from the 5-second part that holds 0:06 (preview audio is synthetic silence). Speakers are four kinds in words and patterns, not colour alone ("Named by you", "Computer's guess", "At a mic, not named", "Several voices"). `?screen=c1li-monitor` (the pilot reader): an unlinked recording keeps its own actions; Back returns to the list it came from. `?screen=c1li-voices`: six sections, each with sample size, last update, and "classroom validation".
  4. **Classes and Schedule, admin** (`?screen=c1-classes-search`): Classes searched "Tiếng Anh" -> the long class -> Enrolments -> "Open Enrolment changes" -> "Back to <class>" -> a lesson (`?session=` pushed) -> Back closes it and keeps the month -> "Back to Classes" returns to the same search. `?screen=c1-schedule-week` opens the week scrolled to today's first lesson, not 08:00; `c1-schedule-past` shows past lessons on a sunken surface with full-contrast text and an icon per state. Full list: `status/C1-ADM-CLASSES.md`.
  5. **Reception, admin** (`?screen=c1ops-reception`): "Next at the desk" lists waiting enrolment requests and feedback awaiting approval, each opening its place; the visitor form opens `/feedback` in a new tab. The public form's thank-you says what happens next in English and Vietnamese, worded by the TV consent the visitor gave.
  6. **Approvals, admin** (`?screen=` in `status/C1-ADM-SYS.md`): Reject, "Do it alone" and Withdraw open a named confirmation that stays open and shows the server's refusal.
- **Screenshots** (reduced motion forced, made-up data): `screenshots/c1/after-c2/` (`fin-summary-oct-390/1280`, `fam-tuition-390`, `li-lesson-1280`, `schedule-week-1280`, `reception-1280`, `voices-390`). The baseline for the same pages is the earlier audit set in `screenshots/before/` (`admin-tuition-1280`, `family-1280`); the new fixtures (`fin-periods`, `c1li-*`, `c1-schedule-*`) do not exist at the base, so no same-fixture before shot exists for them.
- **Commands and results** (lead):

| Command | Commit | Result |
|---|---|---|
| `tsc --noEmit -p tsconfig.app.json` | `79bd778a` | exit 0 (5 min 13 s) |
| `node scripts/pgtest/{money-write-paths,family-child-switch,lesson-workspace,voice-admin,approvals-lib,navigation-reachability,breadcrumbs,nav-sections,student-homework,family-learning-navigation,reception-focus}.test.mjs`, `node scripts/finance-reception-navigation.test.mjs` | `1b55f99c` | 20, 15 cases, 456, 135, 50, 113, 27, 25, 31, PASS, 17, 2 passed; 0 failed |
| `node scripts/design-tokens-check.mjs` | `79bd778a` | PASS |
| `node scripts/design-rollout-inventory.mjs` vs `0cce513d` | `79bd778a` | no file rose; `cut` 55 -> 53; files in scope 143 -> 141 |
| eslint on the 76 changed `src` files | `79bd778a` | every non-`any` error is in lines older than this round (`git blame`: 2025-11 and 29 Nov 2026); 167 `no-explicit-any`, 21 `react-refresh` and 14 `exhaustive-deps` warnings not compared line by line |
| `vite build` | `1b55f99c` | built in 4 min 30 s, no errors |

- **Lead's reading of writes and money:** no rpc, write, argument, compare-and-set, sum or key changed in any unit (lead read every changed line around a write in FIN, ADM-SYS, ADM-CLASSES, FAM). Reads added: the family register now also reads `marked_by, notes` (a Present row nobody marked and with no note is not counted as attended; the evidence auto-mark writes a note, so it still counts); reception reads a head count of waiting requests and the last 8 decided; the Schedule's first read asks for the dates shown; `calculate-payroll` on the class page now runs only after "Show". Reads removed: the lesson report body is read once (was twice).

| Defect | Severity | Impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| Signed-in run on the deploy not done | gate | as checkpoint 1 | - | - | no test login | owner | open |
| Finance on a phone opens with three large buttons before any figure | Minor | the figures start below the first screen | `fin-summary-oct-390` | the month's figures in the first viewport, actions after | screenshot | next finance round | open |
| Lesson report shows an ISO date and "Rebuild" as the filled button beside Play | Minor | hierarchy: the main action reads as rebuild | `li-lesson-1280` | a written date; Play the primary on Recording | screenshot | next LI round | open |
| `smart-family-payment` has no retry key, so a retry after "no answer" may record twice | Major (existing, backend) | possible double payment after a lost answer | `&pay=lost` | the form says so (it now does); a server-side key would prevent it | `status/C1-FIN.md` | backend / owner | open |
| Family Tuition lists active children only, so a child who left cannot be opened there | Minor (existing) | a past bill of a child who left is reachable only from other pages | - | the roster includes children with a bill | `status/C1-FAM.md` | backend | open |

- **Rollback:** Cloudflare Pages rollback to checkpoint 1's deployment `19a57cd4`, or `git revert -m 1` of the six unit merges listed above; no migration and no edge function changed.

### Aurelia review ready: C1 checkpoint 3, Teacher's Day and the register, teacher pages, the admin home's top exception, sign-in and system screens

- **Base SHA** `747fb1a8`. **Implementation SHA** `01960fb2` (`git log --first-parent 747fb1a8..01960fb2`: merges `9391d318` TCH-DAY, `c5d3e6ea` AUTH-HOME, `b55b5721` TCH-PAGES; lead `8af2d61e`, `574160b4`, `c0cfed91`, `01960fb2`). **Immutable deployment** https://b1d6eb3d.happy-class-mate.pages.dev (Cloudflare Production, source `01960fb`; deployed: live `assets/AttendanceDrawer-CFOXV1TO.js` contains `hec-register-draft:v1`, `assets/Admin-jLgqKDv8.js` contains `admin_balances_to_check`).
- **Portals:** teacher and TA (home, attendance page, register sheet, grading, video review, assignments, leaderboard, smart upload, vocabulary audit, journal, resources), administrator (home), signed-out (sign-in, claim, reset, not found, offline and error screens).
- **Changed paths:** `src/pages/{TeacherDashboard,TeacherAttendance,TeacherAssignments,TeacherLeaderboards,TeacherSmartUpload,TeacherVocabularyAudit,TeacherJournal,TeacherResources,Admin,Auth,ClaimAccess,NotFound}.tsx`, `src/components/teacher/day/*`, `src/components/admin/class/AttendanceDrawer.tsx`, `src/components/classroom-tools/AttendanceTool.tsx`, `src/hooks/useTodayLessons.ts`, `src/lib/{registerDraft.ts,copy/teacherDay.ts,adminBalances.ts}`, `src/components/teacher/HomeworkGrading*.tsx`, `src/components/video-homework/VideoReviewQueue.tsx`, `src/components/resources/*`, `src/components/admin/{AdminAlerts.tsx,home/LeadException.tsx,home/leadChoice.ts,tabs/OverviewTab.tsx}`, `src/components/auth/{AuthFrame,ChangePassword,SchoolMark}.tsx`, `src/components/{AppLoader,ErrorBoundary,OfflineFallback}.tsx`, `src/hooks/useIdentity.ts`, `src/lib/copy/{auth,shell}.ts`, `src/components/calendar/lib/calendarStatus.ts`, `public/images/hec-mark-gold.png`; preview `screens/{c1tchday,c1tchpages,c1authhome,auth,index}.ts`, `schema.generated.ts`; tests `scripts/pgtest/{register-draft,teacher-pages-c1,admin-balances} (new),run}.mjs`.
- **Routes through visible controls (fixture-only):**
  1. **Teacher, Today -> roster -> save -> reload** (`?screen=c1-home&reset=1`): the hero "Now · Starlight Readers" and "Needs you: 2 registers waiting · 3 to grade" (video work no longer counted). Sunflowers row "Mark attendance" -> attendance page with the register open; Absent on Vũ Ngọc Hà shows "Not saved" and "1 change not saved"; Save: "Saving", then "Saved at HH:MM" only after the answer, the row moves to Done today as "Lesson held"; reload: still "Lesson held", Vũ Ngọc Hà Absent.
  2. **Failed save and retry** (`?screen=c1-register&save=failonce&reset=1`), observed by the lead: change one mark, Save -> badge "Not saved", alert "Not saved at 12:53: The server did not answer in time. Nothing was saved.", the change kept, button "Try again"; press it -> the sheet closes, the row reads "Saved at 12:53" and "Lesson held". Slow save (`&save=slow`): "Still saving" after 3 s, controls usable. Back with unsaved marks: the home row says "2 changes not saved" and reopening restores them as not saved (`?screen=c1-attendance&draft=1`). A failed register read (`&read=fail`): "The register could not be loaded", no list, no Save.
  3. **TA** (`?screen=c1-home&login=ta`): today's assisted lessons only, the same register actions as before, no new links.
  4. **Grading returns to its filter** (`?screen=c1-grading`): filter, search "nguyen" (finds Nguyễn), open a piece (`?submission=` pushed) -> "Back to grading" or browser Back returns to the same filtered list. Two children with the same full name (`c1-grading-twins`): only the right child's video is marked ("This child").
  5. **Admin home** (`?screen=c1-admin-home`): "Start here" under the greeting names the record (full name), the reason and one action opening that exact record (`/families/<id>` or `/students/<id>?tab=tuition`); balances come from `admin_balances_to_check()` as returned; a failed read says "The balances to check could not be read ... not an all-clear" (observed on `?screen=admin-overview`, whose fixture has no rpc answer).
  6. **Sign-in and system screens** (`?screen=auth`, `auth-reset`, `claim`, `not-found`): one gold HEC mark; claim says "Password saved. Signing you in…" apart from failures; `?next=` kept through the access-card page, only as the existing same-origin path (`oauthReturnPath`).
- **Commands and results** (lead):

| Command | Commit | Result |
|---|---|---|
| `tsc --noEmit -p tsconfig.app.json` | `01960fb2` | exit 0, no output (3 min 4 s) |
| `node scripts/pgtest/{register-draft,teacher-pages-c1,admin-balances,signup-form,navigation-reachability,breadcrumbs,nav-sections,money-write-paths}.test.mjs` | `01960fb2` | 63, 62, 38, 4, 113, 27, 25, 20 passed; 0 failed |
| `node scripts/design-tokens-check.mjs` | `01960fb2` | PASS |
| `node scripts/design-rollout-inventory.mjs` vs `0cce513d` | `01960fb2` | no file rose; palette 726 -> 722, rgb 53 -> 51, `dark:` 207 -> 206, `cut` 55 -> 53 |
| eslint on the 56 changed `src` files | `01960fb2` | no error other than `no-explicit-any` (138); 21 `react-refresh`, 7 `exhaustive-deps` warnings |
| `vite build --emptyOutDir` | `01960fb2` | built in 2 min 33 s, no errors |

- **Lead's reading of writes, auth and money:** the register's `mark-attendance` call and batch are unchanged (only a sessionStorage copy and a status store were added around it); the teacher home's grading count reads the same two tables with the grading list's own "to grade" filters (handed in, no grade) and leaves out video homework; the video queue's select gains `student_id`; the admin home now calls `admin_balances_to_check()` (live, confirmed by probe on 30 Nov: anon is refused with 42501, i.e. it exists) instead of reading every past bill and family; sign-in, claim and change-password calls and their checks are unchanged (`updateUser` with the same 6-character rule; `?next=` through the existing `oauthReturnPath`). A file pair differing only in case (`LeadException.tsx` / `leadException.ts`) broke the module on Windows; renamed (`c0cfed91`) before the push.

| Defect | Severity | Impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| Signed-in run on the deploy not done | gate | as before | - | - | no test login | owner | open |
| The school mark is 60 KB (was a 37 KB favicon) on the loader and sign-in | Minor | about 24 KB more on the first screen | - | a small copy (~5 KB) | `public/images/hec-mark-gold.png` | lead (needs an image tool) | open |
| The shell (`Layout.tsx`, the student greeting) still draws `/favicon.jpg`, so the mark differs between the front door and the app | Minor | two marks | open any signed-in page | one mark | source | lead | open |
| Resources, Exam reports and Language support take no class context | Minor | a teacher picks the class again | - | the class carried | `status/C1-TCH-PAGES.md` | next teacher round | open |

- **Rollback:** Cloudflare Pages rollback to `0c7ffa6b` (checkpoint 2), or `git revert -m 1 b55b5721 c5d3e6ea 9391d318` and the lead commits; no migration and no edge function changed.

### Aurelia review ready: C1 checkpoint 4, payroll and Reports / Checks, and the admin home's figures (owner's question)

- **Base SHA** `6b651afb`. **Implementation SHA** `c7ddc520` (merge `981fb3bf` FIN-PAY-REP, lead `c7ddc520`). **Immutable deployment** https://df3cb393.happy-class-mate.pages.dev (Cloudflare Production, source `c7ddc52`).
- **Owner's question, 30 Nov 2026: "why are the school's figures empty?"** Cause: since an earlier Aurelia round the figures on the admin home read only after the admin scrolled within 200 px of them (`WhenNear`), and then stayed invisible until 30 % of the block was on screen (`DataReveal`). Until both happened the section showed a grey placeholder that reads as empty, and a page in a background tab could keep it there. Fix (`c7ddc520`): the figures read when the page opens and are never behind a scroll reveal (the block holds the Collected money figure, which the contract says is never animated). Verified in the preview without scrolling: "Collected 2.400.000 ₫ ... Students 6, Teachers 2, Classes 4, Lessons ahead 2", nothing at opacity 0. The same reads as before (five counts and the month's finance summary), now made on arrival.
- **Portals:** administrator (Payroll and its month lock, Reports: Executive, Operational, Forensic, Checks; the admin's view of one teacher's pay; the home's figures), teacher (own payroll page).
- **Changed paths:** `src/components/admin/{tabs/PayrollTab,tabs/ReportsTab}.tsx`, `src/components/admin/payroll/*`, `src/components/admin/reports/*` (incl. new `ReportFrame`), the Checks components, `src/pages/TeacherPayroll.tsx`, `src/components/teacher/TeacherPayrollCalendar.tsx`, `src/components/admin/teacher/TeacherProfilePayroll.tsx`, `src/lib/copy/payrollReports.ts`, `src/components/admin/{tabs/OverviewTab,OverviewStats}.tsx`, `preview/visual-ux/screens/{c1finpayrep,index}.ts`.
- **Routes (fixture-only; full list in `status/C1-FIN-PAY-REP.md`):** Home > Payroll (`?screen=c1-payroll-months`) lands on `/admin?tab=payroll&month=<this month>`; change month, reload: the month stays. Each total says its month and what it adds up; each teacher row links to that teacher's pay. Month lock: Open / Closed / Not known / Checking; `?screen=c1-payroll-period-unknown`: "Could not check whether this month is closed", no Close button, CSV still available; `c1-payroll-lines-failed`: no drift, no Carry, "What was paid at the close could not be read". Teacher's own page (`c1-teacher-payroll`) and the admin's view (`c1-teacher-profile-payroll`): withheld per-lesson amounts explained in a sentence, "withheld" instead of a bare dash. Reports > Checks (`?screen=admin-reports&view=checks`): one numbered list in `buildProblems`' order, one filled button; `c1-checks-cannot-run`: "One check could not run, so this is not a full answer" with Check again, never "Nothing needs you".
- **Commands and results** (lead):

| Command | Commit | Result |
|---|---|---|
| `tsc --noEmit -p tsconfig.app.json` | `c7ddc520` | exit 0, no output (6 min 21 s) |
| `node scripts/pgtest/{payroll-rows,money-write-paths,admin-balances,navigation-reachability}.test.mjs` | `c7ddc520` | 69, 20, 38, 113 passed; 0 failed |
| `vite build --emptyOutDir` | `c7ddc520` | built in 5 min 15 s; one CSS warning, traced to `src/lib/recorder/larkImport.ts:199` (a regex Tailwind reads as a class; another session's file, already on main, reported to it) |

- **Lead's reading of money lines:** every `formatVND` expression and every query, mutation, CSV line and sum in the payroll files is unchanged (`git diff` of the value expressions shows the same arguments); changes are when the drift block, Carry, Close and Reopen are drawn (only after both reads succeeded), labels and layout. A proposed "Paid at the close" column was removed by the builder because it needed a second query (AGENTS.md: a new payroll column is a new field in calculate-payroll's response).

| Defect | Severity | Impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| Signed-in run on the deploy not done | gate | as before | - | - | no test login | owner | open |
| Finance Summary's Payroll link says "(choose <month> there)" instead of carrying `&month=` | Minor | one extra click | Finance > Summary > Payroll | lands on that month | `status/C1-FIN-PAY-REP.md` | lead | open |
| The teacher profile's payroll tab starts from the UTC month, not Hanoi's | Minor | on the 1st before 07:00 it shows last month | - | Hanoi month | `status/C1-FIN-PAY-REP.md` | next round | open |

- **Rollback:** Cloudflare Pages rollback to `b1d6eb3d` (checkpoint 3), or `git revert -m 1 981fb3bf` and `git revert c7ddc520`; no migration and no edge function changed.

### Aurelia review ready: C1 checkpoint 5, lead fixes from the R5 and engineering reviews

- **Base SHA** `9650495d`. **Implementation SHA** `a9920a2f` (lead commits `52772d4b`, `acb94164`, `4ddd7818`; docs `15202f8b`, `8cb9002d`, `b638596b`, `b2241f9c`; merges of other sessions' `b37387f6`, `10cf17c8`, `bd1a13a2`). **Immutable deployment** https://ca0a590b.happy-class-mate.pages.dev (Cloudflare Production, source `a9920a2`).
- **Approvals (QA-ENGINEERING-2 Major), admin:** Automation > approvals, a request of your own with "Do it alone": the confirmation now sends the token of the figures that were on screen when it opened (`ApprovalInbox.tsx`, `releaseToken`); when the server refuses because the figures changed (`token_stale` / HC011) the dialog closes so the fresh figures are read before anything is confirmed again. Before, a second press after a stale refusal sent the newer token and made the change on figures the admin had not seen. The rpc and its arguments are otherwise the same; `approvals-lib` 50/50.
- **Teacher menu (R5-LI-AUTH Major 4):** Class notes & reports > Lesson reports with a search or class filter, the lesson monitor with `?report=`, and the teacher pages that now read `?class=` (Journal, Resources, Leaderboard, Smart upload, Vocabulary audit, Exam reports, My student works, Video homework) keep their menu entry lit and their section's tab strip (`navSections.ts` `alsoOn`); `nav-sections` 26/26 with the new case.
- **Finance > Summary > "Payroll for <month>"** opens Payroll on that month (`FinanceSummary.tsx`, `/admin?tab=payroll&month=YYYY-MM`). R5-FINANCE Major 2 found Payroll drops a month outside its six-month list; the C2 finance builder fixes that side.
- **Docs:** the R5 reviews and QA-ENGINEERING-2 in `reviews/`; `QUALITY_SCORECARD.md` with every R5 score; `TEST_MATRIX.md` with this round's runs (full regression 33,351 / 145 suites / 0 failed); the checkpoint 1 entry corrected (the hand-in moment was not seen; it is drawn under the sheet).
- **Commands:** `tsc --noEmit -p tsconfig.app.json` at `7d213ecb`: exit 0, no output; `vite build`: built in 2 min 50 s, no warning (the CSS warning is gone with b37387f6); `approvals-lib` 50, `nav-sections` 26, `navigation-reachability` 113, `money-write-paths` 20 passed.
- **Declared by the engineering review (not defects, recorded here):** opening homework from Home now goes to the homework page, which records the day's homework visit (the check-in) as that page always did, so a child who used Home -> homework now gets the day's sticker; and the check-in's day is Hanoi's (was the device's), per R4-STUDENT-HOME Major 1.
- **Rollback:** Cloudflare Pages rollback to `df3cb393` (checkpoint 4), or revert the three lead commits.

### Aurelia review ready: C2 checkpoint 6, the corrective round from the R5 reviews (every portal)

- **Base SHA** `a9920a2f` (checkpoint 5). **Implementation SHA** `800907af`. Merges: `cffd1f89` C2-STU, `ff04e949` C2-TCH, `87842e24` C2-FAM, `6c81e2ef` C2-LI-AUTH, `952e6fef` C2-FIN, `800907af` C2-ADM; lead `bb75675c` (install control on the phone header line), `4a3b7027` (tests follow C2-FAM), `a84f0f41` (the class-report reader names failed reads), `70e15eb0` (type fix). **Immutable deployment** https://6cc93fbc.happy-class-mate.pages.dev (Cloudflare Production, source `800907a`; deployed: live `TeacherLessonReportReview-DfNHR_tT.js` contains "computer's guess", `AttendanceDrawer-CqzkISp-.js` contains `hec-register-draft:v2`).
- **Briefs:** `reviews/R5-*.md` and `QA-ENGINEERING-2.md`; each builder's account in `status/C2-<UNIT>.md` (one line per finding, preview URLs and clicks).
- **What a person now meets, by portal (fixture-only unless said):**
  - **Student:** Send -> the hand-in moment is drawn above the sheet in every band (z-110, no scrim, never blocks a tap); a grade moment waits until the sheet closes and is marked seen only when it was visible; the schedule at 390 px keeps every word and number in its cell (lead's capture `scratchpad/aurelia-cont-shots/c2/stu-schedule-390.png`); a hand-in's draft is never written back after the save, drafts expire after 14 days; "Back to Home" only when the child came from Home; focus on the sheet's title.
  - **Teacher:** the register opens with focus on the first child's mark (never the search), about 7-8 children per 390 px screen (was 2.5; lead's capture `c2/tch-register-390.png`), the home and class page pass the class and lesson to the roster, assignments, resources, journal and leaderboard; grading on a phone shows a submission first; the register draft is keyed by the signed-in user (`v2:<user>:<session>`), the grading search stays out of the address, one "to grade" count.
  - **Family:** a child's figures and reports appear only under that child's full name, even when the list of children fails (named from this login's last complete list, or nothing shown with Try again); Tuition and reports switch by the same rule; the pressed sibling link keeps focus; unmarked lessons are dated; no teacher note text is downloaded to a family's browser.
  - **Admin:** no "unpaid in N months" claim (the server function cannot tell paid months; SQL proposed in `status/C2-ADM.md` for the owner); the family page shows its balance; balances are read again on arrival and focus ("As read at HH:MM"); long names keep the width (`PageHeader actionsPlacement="below"`); class lessons and the Schedule's lessons visible without scrolling (key folded); "Open access cards" opens Data > Users; reception times in Hanoi; no child's name in an address (old `?q=` / `?from=` links still open, then are removed).
  - **Finance and payroll:** Summary and Recorded name each figure by its base and point at each other; every Recorded tile has its month; Payroll opens any month from the address; a closed month shows "Paid at the close" (`payrollRows.paidAtClose`, mapped from the response, 10 new cases); batch family payment says Recorded / Not recorded / No answer and does not resend a no-answer family until Recorded payments was opened; a partial month close stays open and names who was not saved; children whose price failed are named and Net is withheld; Executive says it adds up saved bills; on a phone the figures come first.
  - **Lesson Intelligence and sign-in:** the player continues into the next part after a cold load or reload; a voice guess reads "Maybe <name> (computer's guess)", the lapel alone "Teacher (lapel, not confirmed)"; "What was recorded" says "could not be read" with Retry for a failed read; the reset page names the account it changes and shows a failed link as expired whatever the session (the recovery-only gate is still NOT built: it needs a real recovery link to prove).
- **Commands and results** (lead):

| Command | Commit | Result |
|---|---|---|
| `tsc --noEmit -p tsconfig.app.json` | `800907af` | exit 0, no output (one type error after the C2-LI merge fixed in `70e15eb0`) |
| `node scripts/run-bun-tests.mjs` | `4a3b7027` | 287 pass, 0 fail (19 files) |
| pure suites | `800907af` | `student-homework` 49, `family-child-switch` 21 cases, `family-learning-navigation` PASS (focus kept), `register-draft` 91, `teacher-pages-c1` 72, `lesson-workspace` 526, `voice-admin` 146, `signup-form` 19, `lesson-report-navigation` 3, `session-class-report` 73, `payroll-rows` 79, `admin-balances` 60, `approvals-lib` 50, `navigation-reachability` 113, `nav-sections` 26, `breadcrumbs` 27, `money-write-paths` 20, finance navigation 2 |
| `design-tokens-check` | `800907af` | PASS |
| `design-rollout-inventory` vs `0cce513d` | `800907af` | no file rose; palette 722, hex 139, rgb 51, `dark:` 206, cuts 53 (base 726 / 139 / 53 / 207 / 55) |
| eslint on the 129 changed `src` files | `800907af` | no error but `no-explicit-any` (370, mostly in lines that predate the round) |
| `vite build --emptyOutDir` | `800907af` | built in 2 min 38 s, no warning |
| `node scripts/pgtest/run.mjs` (full) | `800907af` | running; result in `TEST_MATRIX.md` |

- **Lead's reading of writes and money:** every rpc, insert, upsert, invoke and argument is unchanged across the six merges (grep of changed lines near writes found none), except: the daily check-in now raises a refused write after both writes ran (no success toast when the server refused; nothing shown to the child); batch payments remove recorded rows from the form so a second press can only resend the others under their same key; the month close's Try again reuses the same call. New reads: names of unpriced children (Finance Summary, month close), the family register's placeholder filter (no note text), the family page's balance from the home's same rpc and key.
- **Open, carried to the owner:** the H1 SQL for `admin_balances_to_check()` (`status/C2-ADM.md`); `smart-family-payment` has no retry key (backend); a family roster that includes children who left; the reset page's recovery-only gate; a fictional test login for a signed-in run.
- **Rollback:** Cloudflare Pages rollback to `ca0a590b` (checkpoint 5), or `git revert -m 1` of the six C2 merges.

The inventories proposed packages portal by portal; several files appeared in two proposals. This table is the resolved ownership: one writer per file. States: Merged; awaiting independent review, Merged; awaiting independent review, Merged; awaiting independent review, Awaiting integration, Awaiting independent review, Needs refinement, Passed, Externally blocked.

## Foundations

| Id | Thread | Model | Branch | State | Evidence |
|---|---|---|---|---|---|
| T02 | Design system | Opus | `aurelia/design-system` | Awaiting independent review | merged ac073925; token check PASS (80 pairs x 2 themes); app type-check clean; kit showcase rendered and judged by the lead (`?screen=aurelia-kit`) |
| T03 | Motion | Opus | `aurelia/motion` | Awaiting independent review | merged 07040161; type-check clean; showcase rendered (`?screen=aurelia-motion`); `scripts/aureliaMotion.test.ts` not yet run |
| T11 | Navigation and reachability (the shell's only writer) | Opus | `aurelia/navigation` | Merged; awaiting independent review | - |

## Ownership rules that settle the overlaps

- **Shell (T11 only):** `App.tsx`, `Layout.tsx`, `navSections.ts`, `breadcrumbs.ts`, `CommandPalette.tsx`, `NotificationBell.tsx`, `StartupGuard.tsx`, `SectionTabs.tsx`, `StudentNavBar.tsx`, `AdminTopBar.tsx`, `theme/UserMenu.tsx`, `pages/Index.tsx`, `pages/Dashboard.tsx`, `navIcons.ts`, new `components/family/FamilyNav.tsx`.
- `admin/class/AttendanceDrawer.tsx` belongs to TCH-DAILY (the register is the teacher's daily tool; admin uses the same file).
- `AdminAlerts.tsx` belongs to ADM-HOME. The money checks (`TuitionBillCheck`, `PendingChangeBills`, `ClosedMonthChanges`, `SiblingSwaps`, `PaymentDetailsTable`, `reports/*`, `ReportsTab`) belong to FIN-REPORTS.
- `pages/Tuition.tsx` and `components/family/tuition/*` belong to FIN-TUITION (admin and family read the same page).
- Class economy (`StudentWallet`, `DepositModal`, `WithdrawModal`, `StudentLedger`, `shared/EconomyActions`, `teacher/ClassEconomySettings`), `ReceptionFeedback`, `EnrollmentRequestsManager`, `DemoAccessManager`, Stars Sync, `AutomationTab`, `AttendanceRepairTool` belong to OPS.
- `ClaimAccess.tsx` belongs to AUTH. `PastAttendanceEditor.tsx` belongs to ADM-CLASSES.
- Dead-file removal that touches money (`FamilyPaymentModal`, `FamilyPaymentEditModal`, `StudentTuitionOverview`, `PayrollManager`, `pages/Finance.tsx`) is done by the lead after the suites that mention them are updated.
- Excluded from every package: display boards, reception TV app, recorder capture screens (token swaps at most, by the recorder's own session), lesson decks and flipbooks (another session edits them daily).

## Portal packages

States as of 30 Nov 2026, after the second corrective wave. Scores are the independent reviewers' (bars: homes and flagship 95, others 90, sign-in 92); `QUALITY_SCORECARD.md` has every interface.

| Id | Scope (inventory section) | Model | State | Independent review |
|---|---|---|---|---|
| ADM-HOME | Admin home: overview, alerts, agenda, points, activity, AI actions (A2 P2) | Opus | merged, rounds 1-4 | R1 63, R2 75, R3 81; round 4 not yet re-reviewed |
| TCH-DAILY | Teacher home, attendance, register, class list hook (A4 P1) | Opus | merged, rounds 1-3; round 4 running | R1 67/64/62, R2 79/70/77, R3 83/70/80 (home / attendance page / register) |
| FAM-HOME | Family home, child portrait, parent videos (A5 F1 less the shell, plus ParentVideos) | Opus | merged, rounds 1-4 | R1 57/59, R2 77/74, R3 80/78 (home / portrait); round 4 not yet re-reviewed |
| STU-HOME | Student home in four bands, onboarding, achievements (A5 S2 plus S1 less the nav bar) | Opus | merged, rounds 1-4 | R1 70/67/74, R2 76/76/77, R3 76/77/81 (teen-junior / young-early / journey); round 4 not yet re-reviewed |
| FIN-PAY | Payments, ledgers, expenditures, discounts, documents (A3 P2) | Opus | merged, rounds 1-2 | R1 70; round 2 not yet re-reviewed |
| FIN-TUITION | Finance overview, tuition lists, the Tuition page for admin and family (A3 P1 + F2 tuition) | Opus | merged, rounds 1-2 | R1 80 (family statement), 68 (lists); round 2 not yet re-reviewed |
| FIN-PAYROLL | Payroll screens (A3 P4) | Opus | merged, rounds 1-2 | R1 77 / 77; round 2 not yet re-reviewed |
| FIN-REPORTS | Reports and Checks (A3 P3 less AdminAlerts) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 73 (checks), 76 (reports); round 2 not yet re-reviewed |
| ADM-PEOPLE | Students, teachers, families lists and create flows (A2 P3 less OPS files) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 64; round 2 not yet re-reviewed |
| ADM-PROFILES | Student, teacher, family profiles (A2 P4) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 62; round 2 not yet re-reviewed |
| ADM-CLASSES | Class detail, schedule, session dialogs (A2 P5 less AttendanceDrawer) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 61 (class), 62 (schedule); round 2 not yet re-reviewed |
| ADM-TEACHING | Assignments overview, journal, exam reports, level defence, student work (A2 P6 less the money checks) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 55; round 2 not yet re-reviewed |
| ADM-SYSTEM | Data, account, users, XP settings, announcements, approvals (A2 P7 less OPS files) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 75; round 2 not yet re-reviewed |
| OPS | Reception, admissions, access cards, Stars Sync, automation, class economy (A3 P5 less ClaimAccess) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 70 / 70; round 2 not yet re-reviewed |
| FAM-SHELL | Child picker, announcements, assistant labelling (A5 F3 less NotificationBell) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 70; round 2 not yet re-reviewed |
| AUTH | Sign-in, reset, claim, loaders, offline, error screens (A5 A1 less the shell) | Opus | merged, rounds 1-2 | R1 72 / 63 / 77; round 2 not yet re-reviewed |
| TCH-GRADING | Assignments, grading, video review (A4 P2) | Opus | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 69 |
| TCH-CLASSROOM | Class page, live grid, classroom tools, points dialogs (A4 P4 less economy) | Sonnet | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 67 |
| TCH-MATERIALS | Smart Upload, student works, resources, language support, vocabulary audit, journal, exam reports (A4 P5) | Sonnet | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 68 |
| STU-DOING | Homework, hand-in, record, defend, vocabulary (A5 S3) | Sonnet | merged, round 1; round 2 running (STU-PAGES-R2) | R1 71 (homework), 69 (defend, record, vocabulary) |
| STU-LOOKING | Lessons, reports, work, gallery, videos, journal, resources, reader, analytics (A5 S4 less economy) | Sonnet | merged, round 1; round 2 running (STU-PAGES-R2) | R1 69 (lessons), 58 (work, gallery and the rest), 73 (not in a class) |
| LI-WORKSPACE | Lesson workspace data and recording panels, new files only (A6 P1 + P2) | Opus | merged, round 1; round 2 running (LI-R2) | R1 67 |
| LI-INTEGRATION | Mount the workspace in the one lesson report page, retire the pilot reader to a redirect (A6 P3) | Opus | merged, round 1; round 2 running (LI-R2) | R1 62 (reports list) |
| VOICE | Voice Intelligence admin: curve, ground truth, privacy panel (A6 P4) | Opus | merged, round 1; round 2 running (LI-R2) | R1 77 |
| NAV-R2 | Shell round 2: admin sidebar regrouping, one name per page, offline never unmounts the app, review findings | Opus | merged | admin 83, family 77, student 80, teacher 80 (navigation sections of the R3 home reviews) |
| QA-HARNESS | Preview screens and fixtures for every rebuilt page and state; the fake fails loudly on unknown names | Opus | merged; extended by the lead as reviews ask | not scored (a tool) |
| QA-ENGINEERING-1 | Independent engineering review of the whole change against the base | Opus | done: 0 blockers, 2 majors, both acted on | `reviews/QA-ENGINEERING-1.md` |
| CLEANUP | Dead files and the consolidation register's approved merges | lead | not started | - |

## Integration log

| When | What | Checks |
|---|---|---|
| 29 Nov | merged `aurelia/motion`, `aurelia/design-system`; registered the two showcases in the preview | token check PASS; `tsc -p tsconfig.app.json` clean (12 min on a busy machine) |
| 29 Nov | merged `aurelia/navigation`; nav tests updated; reachability test registered | nav suites pass; `tsc` clean |
| 29 Nov | merged Wave C1: `fam-home`, `adm-home` (one conflict in AdminAlerts.tsx resolved: new layout, navigation thread's link), `tch-daily`, `stu-home`, `li-workspace`, `fin-pay` (the lead read every changed line around a write: same handlers and arguments) | one type error fixed (TeacherAttendance setter); `lesson-workspace.test.mjs` 136 passed; full type-check and suites of the batch: see TEST_MATRIX.md |
| 29 Nov | baseline before any change: `node scripts/pgtest/run.mjs` | 31,956 assertions across 129 suites, 0 failed |
| 29 Nov | merged C2 and part of C3: `adm-people`, `adm-profiles`, `adm-classes`, `stu-doing`, `tch-grading` (lead restored the old meaning of "not graded" in the new query), `fin-tuition`, `fin-payroll` (lead read the changed lines around every server call and calculation in both: moved, not altered), `adm-system`, `auth` | type-check clean through `tch-grading`; `signup-form.test.mjs` updated to the new picker and passing (4/4); full regression run on the combined code: see TEST_MATRIX.md |
| 29 Nov | reviews R1 (independent, Opus): admin home 63, admin navigation 64, teacher home 67, attendance page 64, register 62, family home 57, child portrait 59, family navigation 75, student home teen/junior 70, young/early 67, journey and ring 74, student navigation 73. None passes. Files in `reviews/` | corrective round 2 launched for the four homes; navigation findings batched for one navigation correction |
| 29-30 Nov | merged `stu-looking` (copy file conflict: both sides kept), `li-integration`, round 2 of the four homes (`adm-home-r2`, `fam-home-r2`, `tch-daily-r2`, `stu-home-r2`), `ops`, `tch-classroom`, `fin-reports` (lead read the changed money lines), `adm-teaching`; lead fixes: ConfirmDestructiveDialog stays open and says so when the action fails; a challenge's wording matched to its rule; the pinned RPC list lost one name whose only caller was a deleted dead component; preview family fixtures in the real table shape | type-check clean through `stu-home-r2` (e90cdd0f); `lesson-workspace` 147 passed, `navigation-reachability` 101, `signup-form` 4, `money-write-paths` 20; the long regression run reported one type-check failure with no text while files were mid-merge: to be rerun on a quiet tree |
| 30 Nov | full regression and unit suites on the combined code at `8714200e` (every first-round package merged) | 32,253 assertions across 131 suites, 0 failed; bun 286/286 |
| 30 Nov | merged third rounds of the four homes, `adm-home-r4`, `fin-payroll-reports-r2`; reviews R3 of admin, family and student homes filed | `tsc` clean at `51a79a6c`; navigation suites pass |
| 30 Nov | merged the second corrective wave: `auth-r2`, `adm-teaching-r2`, `fin-tuition-pay-r2` (lead read the changed read, write and figure lines: display only; `tuitionStatus` unpaid is a warning tone), `adm-sys-ops-r2`, `fam-home-r4`, `stu-home-r4`, `adm-people-classes-r2`. No conflicts | one type error fixed by the lead (DataTab narrowing); `tsc` clean at `849cd873`; navigation, sign-up and reachability suites pass; full regression run 4 started |
| 30 Nov | reviews filed: R3 teacher daily (83 / 70 / 80, navigation 80), R1 Lesson Intelligence (67 / 62 / 77), R1 teacher pages (69 / 67 / 68), R1 student pages (71 / 69 / 69 / 58 / 73), QA-ENGINEERING-1 (0 blockers, 2 majors). None passes | corrective rounds launched: LI-R2, STU-PAGES-R2, TCH-PAGES-R2, TCH-DAILY-R4 |
| 30 Nov | lead fixes: register sheet wide enough for one-line rows; teacher menu stays lit on an address with a query; calendar names wrap and a phone's week opens at today; assignment analytics fails on a failed read; check-in toast no longer promises a point; classes readers get their own cache keys; class page counts enrolled children by date; a password quoted in a review file redacted; preview fixtures for the claim page's failures and the attendance page's day | covered by the `tsc` and regression runs above |
| 30 Nov | lead approvals of changes the engineering review asked to be recorded: the early-bonus reversal stops at the first failed step (same two writes, same arguments; before, a failed mark was ignored and the minus 5 was still written); `ConfirmDestructiveDialog` stays open on failure; ADM-HOME r4's edit of `navSections.ts` and STU-HOME r3's edit of `fx/JourneyPath.tsx` (small, compatible, outside their packages) | read by the lead |
| 30 Nov | documents: `QUALITY_SCORECARD.md`, `TEST_MATRIX.md`, `KNOWN_ISSUES.md`, `SECURITY_REVIEW.md`, `FEATURE_REGISTRY.json` (generated by `registry/build-feature-registry.mjs`: 273 features, 217 touched by a merged package, 223 of 224 pages offered from a menu, a named control, another page that serves them, or public) | - |
