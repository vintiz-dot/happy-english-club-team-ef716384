# C7-TCH: teacher portal, corrective round C7 (R10-TEACHER)

## Where I am / next step
All assigned items done and committed on `aurelia/c7-tch` (from main `208b345d`). Diff self-reviewed; parse check clean on every changed .ts/.tsx; suites `register-draft` (116), `teacher-pages-c1` (117), `teacher-payroll-totals` (20), `navigation-reachability` (115), `schedule-grid-c5adm` (38), `money-format`, `money-write-paths` all pass. Nothing was run in a browser (no dev server by rule): recapture with the URLs below. Next step: the lead integrates, type-checks and captures.

## R10 findings
| Id | State | What |
|---|---|---|
| N1 (Major) | Fixed | `AttendanceDrawer.tsx` `onError`: `toast.error` only when the sheet is no longer mounted (the success path's rule), titled "Register not saved · <class>, <time> lesson" with the reason as its description. While the sheet is open the footer alone says it (badge, sentence, the one `role="alert"` line, Try again). New: when the register's re-read after a failed save fails too (a dropped connection takes both; `retry: 1`, so after about 1 s), the list and its Save bar are replaced by the read's error, which now says the save's failure ("Not saved, and the register could not be read again" + the failure line) and takes the focus; before, only the toast said it. Cases in `register-draft.test.mjs` section 9. |
| N2 | Fixed | The NOW card always carries FOUR quiet links (`src/components/teacher/day/quietLinks.ts`, `heroLessonLinks`): Class roster, Lesson deck, Resources (Leaderboard in its place while the lesson runs), Homework to grade. Grid `grid-cols-2` below xl (2 + 2 = R9's two rows at 1024), `xl:grid-cols-[repeat(4,auto)]` one row from xl. The daily voice reading is its own line under the grid, never a cell. The suite reads the grid class back (`columnsAt`) and counts links per row at 390 / 768 / 1024 / 1280 / 1440 ([2,2] ×3, [4] ×2), no row of one anywhere from 320 to 1920, and no more than R9's two rows at 1024; the source-regex check is gone. |
| N3 | Lead | `AdminTopBar.tsx` (lines below). |
| N4 | Fixed | "the server said" only for the function's own sentence (`body.error` / `body.message` as sent): `saveFailureOf` + `failureLine` in `src/lib/copy/teacherDay.ts`; the failed outcome carries `fromServer?` (`registerDraft.ts`, optional). Otherwise "At 14:32 the save did not go through: …" (the rows' wording). A request with no answer (`FunctionsFetchError`) says "No answer came back from the server. Check the connection." A refusal the app words from a code, and the browser's cancelled-lesson check, are the app's words. |
| N5 | Fixed | `LiveEngagementHUD.tsx` chips through `src/components/teacher/liveChip.ts`: between lessons every chip that is not Absent/Excused is neutral, no recency dot, its words the day's points ("12 points today", "No points today"); engagement (hot/warm/cold/none, "No activity yet this lesson") only while a lesson runs. `today` is `todayKey()` and "now" the school's clock (`dayjs().tz()`), as Next lessons. |
| N6 | Fixed | Absent: the register's danger tone with × and its word; Excused: neutral sunken with ⊖ and its word. Nothing struck through; the name stays in ink. |
| N7 | Fixed | The register header's cards `minmax(11.5rem,1fr)`: three fit one row of the 672 px sheet (and from 640 px); comment updated. |
| N8 | Fixed | Materials tab: no `EmptyState`; one clause ("Each opens on this class, except Language support, where you choose the class.") and three named, left-aligned lists under the menu's words: Teaching materials (Lesson decks, Class book, Resources, Language support), Homework and notes (Assignments, Journal), Student work (Smart upload, Vocabulary audit). Same hrefs. |
| N9 | Fixed (my side) | The phone tab strip's fade is a fixed 2rem, not the last 20 %, and a layout effect in `TeacherClassDetail.tsx` scrolls the selected tab clear of it (phone only, no animation, the strip's own scroll). `UnderlineTabs` untouched. |
| N10 | Fixed | Journal: the class note has no button; a usable link's class is said under the picker ("Chosen by the link to your lesson on …" / "… that opened this page", tied by `aria-describedby`); an unusable link is still said in its tab. |
| N11 | Fixed | Payroll: "Lessons held", "Hours", "Earned", "Projected for the month", "Lost income", "Lesson details", "Your lessons in …", "No lessons scheduled…"; Lost income is a plain ink-soft row under a hairline with "N lessons cancelled (h), not part of your pay"; no warn card, no icon. CSV column names unchanged. One sentence is FIN's: see lead lines. |
| N12 | Fixed (captures) | `preview/visual-ux/screens/c7tch.ts`, registered by one line in `screens/index.ts` (URLs below). |
| N13 | Lead | `Layout.tsx` SectionTabs inset. |
| R7 carry-over: register focus after a `?session=` sheet | Fixed | `TeacherAttendance.tsx`: on close, if focus fell to the body, the lesson's row (`data-register-row`, `TodayRegisterList.tsx`) takes it. A row-opened sheet keeps Radix's own return. |

Rules kept: no rpc, write, calculation, permission, migration or edge function changed; the save call, the proof lock and what marks a child present are untouched (`register-draft` holds them). The HUD's read now uses the school's date and clock (`todayKey`, as Next lessons; the reviewer's N5 fix): the same tables and filters, only the date value, which differed from the UTC date before 07:00 in Hanoi.

## Capturable states (no click; at phone width `/phone.html?w=390&h=844&q=screen%3D<id>`)
- `?screen=c7-register-failed` (the register, two kept marks sent, the save fails with no answer: footer only, no toast; the app's toaster is mounted). `&fail=server` for the function's own sentence ("the server said: This lesson is more than a week old…"), `&fail=refusal` for the old made-up 503. Capture at 375×812 and 1280.
- `?screen=c7-class-next-failed` (class page: opens the calendar's register, Save fails, then X → "Close without saving": Next lessons' row says "Not saved" and "Open and try again", the sheet closed). 390 and 1280.
- `?screen=c7-class-uuid` (class page under `00000000-7107-4000-8000-000000000001`, so the phone bar's level-above-a-record rule applies). 390.
- `?screen=c7-teacher-payroll-unavailable` (calculate-payroll sends no earned total: "Figure unavailable" at body size; `&earned=sent` keeps it). 375 and 1280. The same screen at a normal month shows the new labels and the plain Lost income row.
- `?screen=c7-home-links-before` (four links, Resources) and `?screen=c7-home-links-during` (four links, Leaderboard): 390, 768, 1024, 1280.
- `?screen=voice-now` (voice session's): the daily reading on its own line under the grid, 390 / 1024 / 1280.
- `?screen=c6-class-between` then "Show the children": the still chips between lessons; `?screen=c6-class-materials` for N8 at 1280 and 390.

## For the lead (lead-only files; exact lines)
1. `src/components/ui/sonner.tsx` (R10 N1 second half, R9 N5): give the Toaster an offset so no toast can sit on a sheet's footer or the tools tab, e.g. in `<Sonner … {...props} />` add `offset={72}` before `{...props}` (sonner 1.7.4: number of px from the edges).
2. `src/components/AdminTopBar.tsx` (R10 N3): in the crumbs map, replace the `BreadcrumbPage` branch for a crumb that is not last:
   ```tsx
   ) : isLast ? (
     <BreadcrumbPage className={ivory ? "text-hec-small font-semibold text-hec-ink" : "font-semibold text-foreground"}>{c.label}</BreadcrumbPage>
   ) : (
     <span className={ivory ? "text-hec-small text-hec-ink-soft" : "text-muted-foreground"}>{c.label}</span>
   )}
   ```
   and a case: exactly one `aria-current` per trail.
3. `src/components/Layout.tsx` (R10 N13): render `SectionTabs` inside the page's content column (the `Page` container's `px-4 sm:px-6 lg:px-8` and max width), so its left edge matches the page's.
4. `src/lib/copy/payrollReports.ts` (FIN's): `WITHHELD.teacher` ends "Amount Earned is what was paid."; the teacher's statement now says "Earned". Suggest "Earned is what was paid." (only `TeacherPayroll.tsx` reads `WITHHELD.teacher`).
5. `docs/project-aurelia/PREVIEW_SCREENS.md`: a row for `c7-register-failed`, `c7-class-next-failed`, `c7-class-uuid`, `c7-teacher-payroll-unavailable`, `c7-home-links-before`, `c7-home-links-during` (C7 TCH), list here.
6. `src/components/aurelia/UnderlineTabs.tsx` (optional, N9): a `revealMargin` prop would let every strip with a fade do what the class page now does itself.

## Files touched
`src/components/admin/class/AttendanceDrawer.tsx` (shared with admin; N1, N4, N7), `src/lib/copy/teacherDay.ts`, `src/lib/registerDraft.ts` (optional field), `src/components/teacher/day/quietLinks.ts` (new), `NowNext.tsx`, `src/pages/TeacherDashboard.tsx`, `src/components/teacher/liveChip.ts` (new), `LiveEngagementHUD.tsx`, `src/pages/TeacherClassDetail.tsx`, `TeacherJournalViewEnhanced.tsx`, `src/pages/TeacherPayroll.tsx`, `src/pages/TeacherAttendance.tsx`, `TodayRegisterList.tsx`, `preview/visual-ux/screens/c7tch.ts` (new), `screens/index.ts` (one import, one line), `scripts/pgtest/register-draft.test.mjs`, `scripts/pgtest/teacher-pages-c1.test.mjs`.
