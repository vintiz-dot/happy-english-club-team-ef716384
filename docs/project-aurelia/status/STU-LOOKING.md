Where I am / next step: all planned work written and committed on `aurelia/stu-looking` (written, not run: no tsc, vite or tests on this machine). Next: the lead type-checks, renders each page at 375 and 1280, and sends corrections.

# STU-LOOKING (student "looking" pages; A5 package S4)

## 1. Screens

| Screen | What was wrong | What changed | Load | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|---|
| Lessons (`StudentLessons`) | stacked cards, spinner, a failed read showed a bare sentence | `Page` reading + `PageHeader`; dated `Timeline` (date, title, class, summary, materials, homework chip, "Open the lesson" with Carry kept) | yes | yes (Pip for early/young) | yes, Retry | yes | yes | teacher name and published date: needs backend |
| Lesson (`StudentLessonDetail`) | six cards, a spinner, unavailable and failed read looked alike | one reading-width article: eyebrow class and date, serif title, level badge, hairline `Section`s, `StatRow` for how you did, quote block for the teacher's words, `PictureGrid` + lightbox | yes | yes | yes, Retry | yes | yes | |
| Class reports (`StudentLessonReports`, `LessonReports`) | boxed cards, attendance chip hidden inside the expanded part, spinner, failed read a sentence | articles divided by hairlines; header = date, time, class, title, attendance chip (icon + English + Vietnamese, every band; Absent red with its word), summary; same sections inside; photos in fixed boxes with a single-picture lightbox | yes | yes | yes, Retry | yes | yes | |
| My work (`StudentMyWork`, `MyWorkGallery`) | failed read = "nothing yet"; fixed-height images; images opened in a new tab | workspace `Page`; stable 4:3 boxes; lightbox over all pictures in drawn order (teen portfolio keeps month groups, now `Section`s); skeleton tiles; share/withdraw writes untouched | yes | yes | yes, Retry | yes | yes | |
| Class gallery (`StudentClassGallery`, `ClassWorkGallery`) | same | same frame; lightbox (one picture, caption keeps the classmate's full name); alt = title + names; a failed file shows a word, not a spinner forever | yes | yes | yes, Retry | yes | yes | |
| Videos (`StudentVideos`) | no child chosen = empty header; failed classes read dropped the walls silently | workspace `Page`; pick-a-child state; `ErrorState` for the classes read. `VideoProgressCard` and `ClassVideoWall` are the video package's and unchanged | yes | yes | yes, Retry | yes | yes | |
| Journal (`StudentJournal` page + component) | own h1, segmented box | reading `Page`; `PageHeader` with the Personal / Collaborate actions; the three journals as `UnderlineTabs`; editor, lists, viewer unchanged | lists' own | lists' own | lists' own | yes | yes | clear dates and states inside `components/journal/*` (not mine) |
| Resources (`StudentResources`) | emoji card grid, failed read = empty sentence | workspace `Page`; `FilterBar` (search, live count, class chips with `aria-pressed`); rows (`looking/ResourceRow`): lucide type icon + the type in words, title in full, classes and tags as one line, Open / Download / Link + File through `openHttpUrl` and the same signed-link call | yes | none and filtered | yes, Retry | yes | yes | |
| Picture reader (`StudentPictureReader`) | frame only | `Page` reading + `PageHeader`; states; "Tap a picture to hear its word"; strips via `PictureStrip` as before; ARASAAC `ATTRIBUTION` line kept under the list and the reader | yes | yes | yes, Retry | yes | yes | |
| Schedule tab (`StudentScheduleCalendar`) | emoji everywhere, red "Missed", no loading/error, XP chart on raw hsl vars | icons + words (and sr-only words in cells); homework state in neutral ink; skeleton, `ErrorState`; XP chart in `ChartFrame` + `chartTheme()` + `DataReveal`; query unchanged | yes | n/a (calendar) | yes, Retry | yes | yes | |
| Class table (`StudentClassLeaderboard`) | blank text states | skeleton rows, `EmptyState` (no term / before joined), `ErrorState` + Retry. Rows, order and period picker untouched (they are `StyledClassBoard`'s) | yes | yes | yes | yes | as the board | own row marked with a word: needs the lead |
| Recent lessons (`LessonOverviewsCard`) | card of cards; vanished on error | titled `Section`, hairline rows that open in place | yes | hidden as before | yes, Retry | yes | yes | |
| Analytics pop-up (`StudentAnalyticsModal`, tabs) | legacy `iv()` ternaries, sparkles, gradients, hex chart colours, red low-score text | Ivory tokens only (the ternaries are gone; no sparkle loop, no glow); radar in `ChartFrame` with chart tokens, legend, `summary` sentence, `DataReveal`, empty state; figures tabular; errors on each tab's main read | yes | yes | yes | yes | yes | |
| Level ring (`LevelProgressRing`) | glow, orbiting sparkles in the default branch | Ivory branch now draws the fx `LivingRing` (leaf arc, brass only when complete, draws once from the last shown value); `ivory` now defaults to true; props and figures unchanged; the old branch stays for `ivory={false}` (no caller) | n/a | n/a | n/a | yes | yes | |
| Exam reports tab | failed read = empty sentence, raw shadcn text colours | list of articles: title, class, exam and posted dates, Read online (open by default) / Preview PDF / Download PDF (logic unchanged) | yes | yes | yes, Retry | yes | yes | teacher name: needs backend |

## 2. Defect fixes (lead's two findings, each its own commit)

- `src/components/student/StudentScheduleCalendar.tsx` homework chip (was around line 389-397): before, a red "❌ Missed" pill and emoji as icons; after, "Not handed in" in ink-soft with a lucide icon (graded stays leaf, "Handed in", "Waiting", "To do" neutral). Attendance is untouched: in class is a green chip with its word. Commit "schedule tab: homework not handed in reads neutral".
- `src/components/student/analytics/QuestLogTab.tsx` (was line 48): before, a red "Missing" badge and a red-tinted row; after, "Not handed in" neutral, no red row. Attendance Absent keeps red with its word. Commit "quest log: homework not handed in reads neutral".
- Failed reads that read as emptiness, now `ErrorState` + Retry (the query's own `refetch`): lessons, lesson, reports, my work, class gallery, videos classes, resources, picture reader, exam reports, schedule, class board, recent lessons, analytics tabs.
- Lesson page: negative points and corrected-answer lines were red; now ink, with the minus sign and sr-only words ("You said:", "Better:").
- Radar tab: "Declining" in red is now "Down on last month" in ink; "Leading in N skills!" lost its exclamation.

## 3. Statements about what is NOT shown

- Class reports: `LessonReportView` carries no per-child speaking figures and none is rendered. Staff-only fields are never read. The page does not name an approver (the row has none); the page line says only "Each report was checked by a teacher before it appeared here." (the RPC returns approved reports only).
- Lesson page: it still shows `transcript_speaker_metrics` fields (times you spoke, questions, share of class talk, contribution, teacher feedback, recommendation) exactly as before; they reach the child only after a teacher approves (migration 20261117100000). The owner should confirm "Share of class talk" is acceptable for a child (hidden for the early band as before). Lark per-child seconds are not on any page here.
- No "From <teacher>, <date>" anywhere: `lesson_overviews` has no teacher and no published date; exam reports and work notes carry no teacher name either.

## 4. Strings added (`src/lib/copy/student.ts`, `lk.*`, all `draft: true`)

lk.loadFailed "This could not be loaded." / "Không tải được nội dung này."; lk.loadFailedBody "Nothing was changed. Check the connection and try again." / "Không có gì bị thay đổi. Hãy kiểm tra kết nối và thử lại."; lk.loading "Loading" / "Đang tải"; lk.close "Close" / "Đóng"; lk.prevPicture "Previous picture" / "Hình trước"; lk.nextPicture "Next picture" / "Hình sau"; lk.pictureOf "Picture {n} of {total}" / "Hình {n} trên {total}"; lk.openPicture "Open the picture bigger" / "Mở hình lớn hơn"; lk.pictureMissing "Picture not available" / "Chưa có hình"; lk.lesson.materials "Used in class" / "Dùng trong lớp"; lk.reports.sub "Each report was checked by a teacher before it appeared here." / "Mỗi báo cáo đều được giáo viên kiểm tra trước khi hiện ở đây."; lk.reports.pickChild; lk.emptyTitle; lk.myWork.emptyBody; lk.gallery.emptyBody; lk.myWork.errorTitle; lk.gallery.errorTitle; lk.videos.pick; lk.journal.title / sub / personal / collab / aboutMe / class; lk.res.errorTitle / open / download / link / file / fileFailed / noMatchBody / clear; lk.reader.safe; lk.exam.errorTitle / emptyTitle / emptyBody / read / hide / preview / download / posted / examDate; lk.schedule.errorTitle / streak / best / xpTitle; lk.analytics.rangeEmpty (see the file for every Vietnamese draft). Add them to `docs/VIETNAMESE_DRAFTS.md`. Hard-coded English remains in places that were English before (lesson page section titles, analytics tabs, schedule popover).

## 5. Needs the lead

- `src/components/leaderboard/StyledClassBoard.tsx`: the child's own row should carry the word "You" as well as its tint (not mine). Until then the wrapper only keeps the existing "Nth of N in the whole school" line.
- Shell gutters: pages pass `LOOK_FIT` (`src/components/student/looking/frame.ts`, the same fit as `HOME_PAGE_FIT`); delete its use if the shell drops its gutters.
- `StudentDashboard` frames the exam-reports and schedule tabs with its own `h1`; I only changed their contents.
- `InactiveStudentLanding` is the only user of `LevelProgressRing`; it passes no `ivory`, so it now gets the Ivory ring (intended).
- Preview fixtures: lessons list empty / failed / 60 rows; lesson with and without metrics, resources, work links; reports with Present, Late, Absent, Excused and one without a child part; my work with a broken image url, with only links, teen month groups; gallery with two classes; resources with link-only, file-only, both, none; schedule with an unsubmitted past homework; radar with and without class figures.

## 6. Needs backend

- Teacher name and published date on a lesson overview, an exam report and a work note ("From <teacher>, <date>").
- A real approval line on class reports ("Approved by <name>, <date>"): the RPC row has neither.

## 7. Files deleted

None. `src/components/student/lessons/Rise.tsx` now has no importer (Grep over `src/` finds only its own definition); left in place for the lead to remove. New files, all in `src/components/student/looking/`: `frame.ts`, `LkText.tsx`, `Media.tsx`, `Lightbox.tsx`, `PictureGrid.tsx`, `ResourceRow.tsx`.
