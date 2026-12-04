Where I am / next step: done and committed on `aurelia/c11-stu` (base `acb2f5a6`). B1-B7 fixed; the lesson pages (m14, one band rule, bilingual day / link / Try again, one bilingual renderer for the five components) and the other pages (a bilingual page-level Try again, PageError) raised; the teen and junior ring now draws once a day. Suites run directly, all green; app type-check clean (exit 0); parse check clean on every changed file. Next, for the lead: shoot the lines below with `c14-shoot.mjs`, add the PREVIEW_SCREENS row, take the lead-only lines (S9 above all), integrate.

# C11 STU: the student portal, corrective round 11 (brief: R14-STUDENT.md)

Presentation and flow only. No rpc, write, storage path, upload, edge-function call, migration, calculation or permission changed. The lesson page's reads are the same reads with the same filters; only their order (two run together) and the picture links (one request per bucket instead of one per picture) changed. Every new prop is optional; staff screens are unchanged.

## One line per finding

- **B1, the Record page with no recorder had no primary.** `VideoRecorder` (inline branch, idle): "Choose a video / Chọn video" is the filled primary when nothing can record (`canRecord` false), as the sheet's foot already made it; beside a working "Open camera" it stays the soft second. One rule: the way that works is the primary.
- **B2, the young bottom bar at 320.** `StudentNavBar`: items start at the top (`justify-start`; the early band's small Grown-ups keeps its centre), so a two-line label can no longer lift its icon; every label line is `whitespace-nowrap` ("Trang chủ", "Quay video", and "Grown-ups" not broken at its hyphen); below 370 px the cells lose their 4 px side padding and the Vietnamese line takes 12 px (the widest, "Quay video", about 59 px of a 64 px cell at 320; the bar holds five at most in every band). The bar is a student file (STU rounds own it), so this is not a lead line.
- **B3, the sheet's foot at 200 % text.** `HomeworkDetailDialog`: at 150 % text or more (the moment's `BIG_TEXT`, read once from the root's font size as the sheet opens) the way back ("Back to my homework" / "Back to Home") is the LAST thing on the scrolling page, as wide as its words on the content's edge, its Vietnamese balanced ("Về danh sách / bài tập", never "bài / tập"); the foot holds the one primary alone (and the answer box's secondary, e.g. "Try the camera again", when there is one). At 100 % nothing changes. Data attribute `data-hec-way-back="page" | "foot"`.
- **B4, "for" alone.** `VideoHomeworkSubmission`: the rubric toggle's `Bi` is `text-balance` in both languages ("What your teacher / looks for").
- **B5, Try again 12 px right when it wraps.** `FileOpenFailed`: the quiet Try again takes back its 12 px (`-my-1 -ml-3 shrink-0`, FailPanel's warn note's rule) and the row's gap is 12 px, so wrapped it starts on the icon's column and beside the sentence its padding is the gap.
- **B6 (a), one form for a graded day.** The grade moment (`GradeMoment.markedDate`) and the sheet's result box (`HomeworkSubmission`) write the day with the list card's pair, `shortDate` / `shortDateVi`: "Graded Wed 2 Dec / Đã chấm 2/12" (the year only when it is not this year). The read-only staff view's "Handed in 4 Dec at 10:35 AM" (R14 code nit) is now "Handed in Fri 4 Dec, 10:35 AM". **(b)** `HomeworkPdfDownload` chunky (only the child's homework card uses it): with `child` the button is named by its words (no English-only `aria-label`), `aria-busy` while making; the card passes "PDF" (visible, the same in both languages) with "Homework sheet (PDF)" in the child's languages for a screen reader, and "Open sheet / Mở phiếu" once made (short, and not the card's own "Open" of a handed-in card). Not capturable (a made PDF).
- **B7, tab counts between two lines.** `HomeworkView`: the To do / Done tabs no longer pass `count` to `UnderlineTabs`; their label (`TabWords`) puts the count after the English word on the first line, the Vietnamese beneath, in the strip's own quiet figure style. The shared primitive is unchanged (lead line below for other screens).
- **Lessons and class reports (R14 2.4):**
  - m14 (performance): `StudentLessonDetail` runs its first two reads together (the child's row, the lesson); each bucket's picture links are asked for ONCE for all its paths (`createSignedUrls` for `lesson-resources`, `files.signedUrls` for `student-work`), the two buckets together, instead of one request per picture; the query is kept ten minutes (`staleTime`), so a tab brought back does not sign every picture again (links last an hour). Same reads, same filters, same failure rules (a picture without a link shows without one; a failed student-work signing still fails the page).
  - The five bilingual components (R2 m12): `BiLines` in `band/Bi.tsx` is now the ONE renderer (the rule `viBeneath || always`, the `lang="vi"` block, its type); `Bi`, `band/BiText`, `walls/BiText`, `lessons/BiText` and `looking/LkText` are only lookups that draw through it (none has a `lang="vi"` span or reads the band itself any more). Their outer classes are as they were, so nothing moves.
  - My lessons: every line follows the band rule (`BiText` for the description, the reports link, the empty body, the homework badge; the young and early bands keep their shorter words). A junior or teen with the Vietnamese switch on no longer reads a bilingual title over English-only lines. Each lesson's day is the portal's one day line with "2/12" beneath; its link is "Open the lesson / Mở bài học"; "Used in class" is a label line of its own (the ": " used to follow the Vietnamese).
  - A lesson: its day carries "2/12/2026" beneath for the bands that read Vietnamese; "Team work / Bài làm nhóm".
  - Class reports: each report's day in the one day line ("Thu 3 Dec", was "Thu 3 Dec 2026"); its failure's Try again in both languages like the rest of that page (`always`). The page stays bilingual for every reader by design (the teacher writes its content in both languages; a parent reads it): left as it is.
- **The other pages (R14 2.5): the page-level Try again in English only (carried since R8).** New `src/components/student/looking/PageError.tsx`: the Aurelia `ErrorState` (same alert, panel, title, body, refetch) whose Try again, where the band reads Vietnamese (or `always`), is the student FailPanel's own button under the words: "Try again / Thử lại", "Trying… / Đang thử…" while it reads. Elsewhere (teen, staff) the primitive unchanged, with the caller's own English words. Used on: My lessons, a lesson, class reports, Record, the class catalogue, My work, Defend my level (3), Picture reader, the home's next thing, week, badges, classmates, early home and progress ring, the schedule calendar, the analytics tabs (4), the review deck, the not-in-a-class landing, lesson overviews, the class leaderboard, and the homework list's child branch. Left on the primitive on purpose: `PointsBreakdownChart` (the admin's; `schedule-grid-c8adm` reads its ErrorState) and `PointsHistoryDialog` (the family's); and the pages R14-FAMILY names that I did not otherwise touch (StudentDashboard, StudentResources, StudentVideos, ClassWorkGallery, StudentJournal), to keep out of the family round's files.
- **The teen and junior home (R14 2.1, carried since R5: "the teen ring per page load").** `ProgressPanel`: the ring and the journey's line are inside `DrawOncePerDay` (per signed-in person and child, the fx kit's first-arrival record), as the young ribbon's ring is: they draw on the day's first arrival only; a reload later that day shows them drawn; a ring that grows while the page is open still moves.
- Left: S9 (the assistant's bubble, the lead's shell, below), Install at 56 px for the young (shell header), V8 (the lead's go), the Newsreader preload (index.html, lead), "Opening…" for a download (R13 nit), Pip at 200 % text, the answer box waiting on two lookups, the 90-day streak on the device day, shell nav as buttons, the talk share in the child bands (owner), the video hand-in's early bonus and sharing by default (owner).

## Shot lines (c14-shoot.mjs: `area name WxH query [zoom]`)

Every c11stu id and every id with `&show=` sets `<html data-preview-plan>` at once and `data-preview-ready` (or `data-preview-error`) once its state is in view. The legacy `student-*` screens set no plan; they are ready at the fixed settle. Checked by loading the REAL preview (`preview/visual-ux/main.tsx`, esbuild + jsdom, my scratchpad `c11stu-preview-render-check.mjs`): the seven c11stu-planned ids (with `&born=2009` and `&text=200` variants) reached ready in 2-4 s; the c8stu-c10stu ids are C10's, checked there; the legacy `student-lessons / -lesson / -reports` render their pages with the new words (text dumped, no exception).

```
# B1: Record, no recorder: Choose a video is the filled primary (and B2: the young bar at 320)
student c11stu-record-no-recorder-young-320x640 320x640 screen=c10stu-record-no-recorder-young
student c11stu-record-no-recorder-young-375x812 375x812 screen=c10stu-record-no-recorder-young
# B2: the young bar at 320 on the list (icons on one line, "Trang chủ" and "Quay video" whole), and the early bar
student c11stu-list-young-top-320x640 320x640 screen=c11stu-list-young-top
student c11stu-bar-early-320x640 320x640 screen=student-lessons&born=2020
# B3: 200 % text: the box in view with the foot holding the primary alone; the end of the page with the way back
student c11stu-no-recorder-box-young-text-200-375x812 375x812 screen=c10stu-no-recorder-box-young&text=200
student c11stu-video-sheet-young-200-375x812 375x812 screen=c11stu-video-sheet-young-200
student c11stu-sheet-young-200-375x812 375x812 screen=c11stu-sheet-young-200
student c11stu-sheet-young-200-top-375x812 375x812 screen=c9stu-sheet-young&text=200
# B4: "What your teacher / looks for" at 320
student c11stu-no-recorder-box-young-320x640 320x640 screen=c10stu-no-recorder-box-young
# B5: the child's own file line, Try again on its line's columns (320 forces the wrap)
student c11stu-own-file-fail-young-375x812 375x812 screen=c9stu-own-file-fail-young
student c11stu-own-file-fail-young-320x640 320x640 screen=c9stu-own-file-fail-young
# B6: "Graded Wed 2 Dec / Đã chấm 2/12" in the moment and in the sheet's result box
student c11stu-grade-early-375x812 375x812 screen=c9stu-grade-early
student c11stu-sheet-graded-young-375x812 375x812 screen=c9stu-sheet-graded-young
# B7 and the list's sentence (R14 could not see it): the young list from its top
student c11stu-list-young-top-375x812 375x812 screen=c11stu-list-young-top
# Lessons, a lesson, class reports (R14 2.4; the young scale R14 asked for)
student c11stu-lessons-young-375x812 375x812 screen=student-lessons&born=2018
student c11stu-lessons-teen-390x844 390x844 screen=student-lessons&born=2009
student c11stu-lessons-1280 1280 screen=student-lessons
student c11stu-lesson-young-375x812 375x812 screen=student-lesson&born=2018
student c11stu-lesson-teen-390x844 390x844 screen=student-lesson&born=2009
student c11stu-lesson-checked-390x844 390x844 screen=student-lesson-checked
student c11stu-reports-young-375x812 375x812 screen=student-reports&born=2018
student c11stu-reports-teen-390x844 390x844 screen=student-reports&born=2009
# PageError: a failed read's Try again / Thử lại (young), and the teen's primitive for comparison
student c11stu-lessons-fail-young-375x812 375x812 screen=c11stu-lessons-fail-young
student c11stu-lesson-fail-young-375x812 375x812 screen=c11stu-lesson-fail-young
student c11stu-record-fail-young-375x812 375x812 screen=c11stu-record-fail-young
student c11stu-lessons-fail-teen-390x844 390x844 screen=c11stu-lessons-fail-young&born=2009
# R14 could not judge these: the teen and dark grade moments (first-frame rule in every band)
student c11stu-grade-long-teen-390x844 390x844 screen=c8stu-grade-long-teen
student c11stu-grade-long-teen-195x422 195x422 screen=c8stu-grade-long-teen
student c11stu-grade-long-teen-200-390x844 390x844 screen=c8stu-grade-long-teen-200
student c11stu-grade-long-dark-375x844 375x844 screen=c9stu-grade-long-dark
student c11stu-grade-long-teen-dark-390x844 390x844 screen=c9stu-grade-long-teen-dark
student c11stu-grade-long-early-open-375x844 375x844 screen=c9stu-grade-long-early-open
student c11stu-grade-long-early-200-375x667 375x667 screen=c9stu-grade-long-early-200
# ...the young list's other cards
student c11stu-list-young-tomorrow-375x812 375x812 screen=c10stu-list-young-tomorrow
student c11stu-list-young-todo-375x812 375x812 screen=c10stu-list-young-todo
student c11stu-list-young-handed-375x812 375x812 screen=c10stu-list-young-handed
student c11stu-list-young-graded-375x812 375x812 screen=c10stu-list-young-graded
# ...and c7stu-camera-fail-young (now &show=camerafail: the line in the middle; the foot's Choose a video and Try the camera again)
student c11stu-camera-fail-young-375x844 375x844 screen=c7stu-camera-fail-young
student c11stu-camera-fail-young-320x640 320x640 screen=c7stu-camera-fail-young
# The teen and junior home (the ring now draws once a day: a fresh context draws it, as before)
student c11stu-home-teen-390x844 390x844 screen=student-home&born=2009
# The other pages at 390 (R14 2.8 asked for these): resources, the catalogue ready, waiting on a request, loading
student c11stu-resources-390x844 390x844 screen=student-resources&born=2009
student c11stu-catalog-teen-390x844 390x844 screen=c9stu-catalog-teen
student c11stu-catalog-pending-390x844 390x844 screen=c4stu-catalog&born=2009&req=pending
student c11stu-catalog-loading-390x844 390x844 screen=c4stu-catalog&born=2009&req=loading
```

New `&show=` targets (c10stu.ts): `pagehead` (the page's h1, nothing scrolled), `wayback` (the sheet's way back at the end of the page), `pageerror` (the first alert in `<main>`, in the middle), `camerafail` (the line under the camera box in the sheet).

## Lead-only lines

- **S9, the assistant's bubble at rest (shell: `AssistantLauncher` in Layout).** Seen by R14 over two controls: on the Record page at 375 x 812 the bubble (x 385-431, y 668-713 in the image) covers the knob of "Share with my class" (y 660-680), so the switch's state cannot be read (`c9stu-record-camera-fail-young-375x812`); at 320 x 640 it covers the right end of "Choose a video" (y 449-505), the page's only action, at x 357-403, y 478-523 (`c10stu-record-no-recorder-young-320x640`). Also over "ready" on the young list (y 686-700) and beside Listen on the young home's next-thing card. A student page cannot keep its controls clear of a fixed bubble it does not own; the shell can (for example: on a student page, sit the bubble above the bottom bar's right cell only while the page is scrolled, or give `<main>` a bottom padding of the bubble's height plus its gap so the last control can always be scrolled clear, or collapse it to the menu on phones below 400 px).
- **Install at 56 px for the young** (shell header, R13/R14 N9): every young picture shows Install at y 14-57 (44 px) against the young scale's 56 px targets.
- **UnderlineTabs** (`src/components/aurelia/UnderlineTabs.tsx`, R14 B7): the trigger is `items-center`, so a `count` beside a two-line label sits halfway between its lines. The homework list now puts its count inside its label (`TabWords`) and passes none; for any other screen that gives a bilingual label AND a count, `items-baseline` on the trigger (or `self-start` on the count) would put it on the first line app-wide.
- **ErrorState** (`src/components/aurelia/ErrorState.tsx`): `retryLabel?: string`. A `ReactNode` there would let a page pass "Try again" with its Vietnamese beneath directly; `PageError` draws its own button until then.
- **index.html**, carried: preload the Newsreader Vietnamese subset (`<link rel="preload" as="font" type="font/woff2" href="/fonts/newsreader/newsreader-vietnamese-wght-normal.woff2" crossorigin>`).
- **V8**, carried: the video Try again uploads into a new folder (VideoHomeworkSubmission, `Date.now()` per try); needs your go.
- **`docs/project-aurelia/PREVIEW_SCREENS.md`** row:
  ```
  | `c11stu-*` (6 ids, C11 STU) and `&show=pagehead | wayback | pageerror | camerafail` | student | /student/assignments, /student/lessons, /student/lessons/les-1, /student/record | none needed (each id implies its flags; `&born=`, `&text=` still win) | `student/HomeworkDetailDialog.tsx`, `student/homework/HomeworkView.tsx`, `student/looking/PageError.tsx`, `pages/StudentLessons.tsx`, `pages/StudentLessonDetail.tsx`, `pages/StudentRecord.tsx` | R14-STUDENT: the list from its top (the sentence, B7's tabs), the sheets at 200 % text at their end (B3), three failed pages with the bilingual Try again, c7stu-camera-fail-young said ready. List: `status/C11-STU.md`; `screens/c11stu.ts` |
  ```
- **Overlap with the family round (R14-FAMILY names these files):** I changed `HomeworkView.tsx` (B7's `TabWords`, the child branch's `PageError`; the family branch untouched), `HomeworkDetailDialog.tsx` (B3), `HomeworkSubmission.tsx` (B6, the graded day only), `HomeworkCard.tsx` (B6, the PDF button's words; `forParent` untouched). Keep both sides on a conflict.

## Vietnamese drafts to read (`draft: true`)

- New: `hwd.pdfOpenCard` "Mở phiếu" (student.ts); `lessons.open` "Mở bài học", `lesson.teamWork` "Bài làm nhóm" (studentLessons.ts).
- Reused in a new place: `hwd.retry` "Thử lại" / `next.retrying` "Đang thử…" under every page-level failure (PageError); the dates' "2/12" forms (`shortDateVi`) on the lessons list, a lesson ("2/12/2026") and the grade moment.

## Type-check watch list

- `band/Bi.tsx`: new `BiLines({ en, vi: ReactNode; always?; className?; viClassName? })`, `VI_BENEATH`; the four lookups import it.
- `looking/PageError.tsx`: `Pick<ErrorStateProps, "title" | "body" | "onRetry" | "retrying" | "retryLabel" | "retryingLabel" | "as" | "className"> & { always?: boolean }` (`ErrorStateProps` from `@/components/aurelia`).
- `StudentLessonDetail.tsx`: `Promise.all([supabase.from("students")...maybeSingle(), (supabase as any)...])`; `overviewRes as { data: any; error: unknown }`; `supabase.storage.from(...).createSignedUrls(paths, 3600).then(({ data }) => ...)`; `fileStore.signedUrls(...)` returns `Record<string, string>`.
- `HomeworkCard.tsx`: `import type { StudentCopyKey }`; `PdfWord`. `HomeworkPdfDownload.tsx`: the chunky branch reads `child.making / open / label` (already `ReactNode`).
- `HomeworkDetailDialog.tsx`: `textScaleOf`, `BIG_TEXT` from `./momentLayout`; `shortDate` from homeworkLook.
- `preview/visual-ux/screens/c11stu.ts`: `DbPart.fail` merged as `string[]`.

## Checks

- Suites (run directly from this folder): `student-band-portals` 225/225 (192 at C10; 33 new: B1-B7, PageError young and teen, the lesson pages, one bilingual line, the ring once a day; two C10 cases updated for B6), `student-homework` 57/57, `student-homework-journey` 29/29 (with its two migrations), `family-learning-navigation` PASS, `family-child-switch` 73 PASS, `navigation-reachability` 120/120, `nav-sections` 39/39, `lesson-report-navigation` 4/4, `lesson-workspace` 817/817, `lesson-monitor-view` 49/49, `lesson-monitor-voices-view` 28/28, `csp-headers` 12/12, `schedule-grid-c6adm` 63/63, `-c8adm` 75/75 (it reads PointsBreakdownChart's ErrorState: that file is back as it was), `-c9adm` 81/81, `-c10adm` 66/66, `language-support-lib` 49/49, `finance-reception-navigation` 2/2 (`node --test`).
- App type-check (`node E:/hec-work/node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json`, once, on the final code): exit 0, no errors. `student-band-portals`, `family-learning-navigation` and `family-child-switch` rerun after the last change (the homework list's PageError): 225/225, PASS, 73 PASS.
- Parse check (`c10-parse-check.mjs`) clean on every changed .ts/.tsx/.mjs.

## Files

New: `src/components/student/looking/PageError.tsx`, `preview/visual-ux/screens/c11stu.ts`, this file. Changed: `src/components/video-homework/{VideoRecorder,VideoHomeworkSubmission}.tsx`, `src/components/student/{StudentNavBar,HomeworkDetailDialog,GradeMoment,HomeworkSubmission,LessonReports,ClassCatalog,MyWorkGallery,StudentScheduleCalendar,SrsReviewDeck,InactiveStudentLanding,LessonOverviewsCard,StudentClassLeaderboard}.tsx`, `src/components/student/homework/{FileOpen,HomeworkCard,HomeworkView}.tsx`, `src/components/student/band/{Bi,BiText}.tsx`, `src/components/student/{lessons,walls}/BiText.tsx`, `src/components/student/looking/LkText.tsx`, `src/components/student/home/{ProgressPanel,BadgeShelf,Classmates,EarlyHome,NextThing,WeekStrip}.tsx`, `src/components/student/analytics/{PerformanceHeatmapTab,PointHistoryTab,QuestLogTab,RadarChartTab}.tsx`, `src/components/homework/HomeworkPdfDownload.tsx` (the chunky branch only), `src/pages/{StudentLessons,StudentLessonDetail,StudentRecord,StudentDefendLevel,StudentPictureReader}.tsx`, `src/lib/copy/{student,studentLessons}.ts`, `preview/visual-ux/screens/c10stu.ts`, `scripts/pgtest/student-band-portals.test.mjs`. No lead-only file.
