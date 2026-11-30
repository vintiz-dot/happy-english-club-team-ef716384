Where I am / next step: all three Majors, the two QA-ENGINEERING-2 draft items and 15 of the 18 Minors are done, code-reviewed (medium) with its findings fixed, and committed on `aurelia/c2-stu`, one commit per file. `node scripts/pgtest/student-homework.test.mjs` passes 49/49, and its new draft cases fail on the old module. Nothing was type-checked or rendered here (shared machine). Next: the lead type-checks, renders the URLs below and integrates.

# C2 STU: the student portal, corrective round (brief: R5-STUDENT.md)

Base: `b37387f6` (origin/main with C1). The homework upsert, the early-reward insert, the check-in insert and upsert, and every rpc and function call keep their arguments byte for byte. Nothing is awarded in the browser.

## One line per finding

- **M1** The hand-in moment is drawn above the sheet in every band. The card layer is at `z-[110]`, `pointer-events-none` and `aria-hidden`, has no scrim and never blocks input. Its words are a `role=status` line inside the sheet, because a modal keeps a reader out of anything outside it. The teen's Seal host (`fx/showSeal.tsx`, layer order only) moves from z-80 to z-110. Full motion springs, Calm fades, and Off shows the finished card at once for the same time. Because taps now pass through, the moment's end no longer closes a dialog the child is already editing in (from code review).
- **M2** `GradeCelebration` takes `paused` (HomeworkView passes `!!selectedHomework`). While paused it claims nothing and records nothing. It starts 320 ms after the sheet has closed, so it is recorded as seen only when it is on screen. A moment that is already up when a sheet opens steps out and comes back afterwards. `RewardMoment` ignores an Escape pressed before it appeared, and ignores a held Escape, and it runs its focus effect once per showing.
- **M3** On the schedule below `sm`, a cell holds only its number and icons and clips nothing. "Absent" is now said in full under the month, one line per day ("Absent · Mon 16 Nov", Vietnamese beneath), and the cell keeps the danger tint and the CircleAlert. "Today" is an inset brass ring plus a brass line under the number, and the day button's name includes "Today" and the day's marks (the old aria-label hid them). From `sm` the cell word prints as before.
- **QA-ENG-2 (1)** Once `clear()` has run, no later flush writes the sent answer back. This covers the debounce, the photo effect and the close during the early-bonus check. A draft starts again on a changed text or any new photo, including one that is also named `image.jpg`.
- **QA-ENG-2 (2)** A draft older than 14 days, or one with no time on it, is dropped on read. `pruneDrafts()` drops this child's drafts for homework no longer in their list. StudentAssignments calls it only after a successful read.
- **m1** The way back says where it goes. A Home link (hero, Also open, week path) carries `FROM_HOME` history state, so the sheet offers "Back to Home". From the list it offers "Back to my homework", which is the dialog's close. "See what's next" still goes Home.
- **m2** The sheet and the dialog open with focus on the title (`onOpenAutoFocus`, `tabIndex=-1`), not on the PDF button.
- **m3** "Next homework" moves focus to the new title.
- **m4** The saved result says "Handed in" once: a leaf tick and "Handed in Mon 30 Nov, 13:11". The badge beside it is gone.
- **m5** "Also open" uses `actionOrder` (oldest late first), the same order the hero and "Next homework" use.
- **m6** The check-in reads both `{ error }`s after both writes run, in the old order, and only then throws. Its toast now goes through sonner as `studentCopy["checkin.done"]` with Vietnamese and no emoji. The stale comment is removed.
- **m7** "Due today / tomorrow" on Home now shows the clock icon, as the cards and the sheet do.
- **m8** In this dialog only, the sheet and dialog enter and leave in `--hec-motion-overlay` (280 ms). With Off they are instant. The shared `ui/*` files are the lead's (see below).
- **m9** The My Classes tab has no CARD box and no hard-coded English heading. It uses the calendar's own `PageHeader` (`withHeader`).
- **m10** "Cô/thầy" is used throughout the homework journey's Vietnamese, plus Defend's "sent". The schedule popover, the attendance heatmap and three analytics tabs now print dates as "Mon 30 Nov" / "30 Nov". "Today" / "Tomorrow" are bilingual.
- **m11** Defend's failure toasts never print the server's message (it goes to the console). They say what to do instead: reload for a stuck send, sign in again when signed out, otherwise check the internet. Unanswered questions get their own line.
- **m12** HomeworkSubmission uses the shared `BUTTON` / `BUTTON_SECONDARY` recipes.
- **m13** New preview screen `student-homework-saved`: a homework handed in with text and a photo.
- **m14** The lessons subtitle no longer promises feedback. The lesson eyebrow is two plain lines (class, then date). Signing each URL only once is not done.
- **m15** WeekPath's week now comes from `nowBangkok()`, as the week strip's does.
- **m17** The grade moment has a quiet "See it" button that opens the marked homework. Pip's two hops are in fx, not done (see below).
- **m18** "Request to Join" in the class catalogue is an outline button.
- Not done: m16 (the shell's Install and assistant button) and the rest of m17 (PipImage hops). Both are outside my files.

## Preview (port 8091; on the phone frame, F5 is `document.getElementById('frame').contentWindow.location.reload()`)

1. **M1, each band at 390.** URL: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26born%3D2018`. Tap "Write my answer", type a line, then "Send to my teacher".
   - Expected for young (`born=2018`): Pip and "Sent to your teacher! / Đã gửi cho cô/thầy!" centred OVER the sheet for 1.2 s. The sheet shows underneath with no dark layer.
   - Then: "Handed in <ddd D MMM>, <HH:mm>" with a leaf tick and no badge beside it.
   - Repeat with `born=2020` (early, Pip 128 px), with no `born` (junior, InkCheck), and with `born=2009` (teen: the Seal card at the top, above the scrim, for 2.2 s).
   - Reduced motion: the card appears at once, for the same time.
   - Off: in the console, `localStorage.setItem('hec-motion:user-preview-1','off')`, then F5. Same as reduced motion.
2. **M2.** In a fresh tab: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26hw%3Dgrade-new`. The sheet opens on "Spelling list 12" with no grade moment behind it.
   - Press Escape once, or tap X. About 0.3 s after the sheet has gone, the grade moment for "Unit 6 speaking card" (A) appears, with "See it" and "Close". That same Escape does not dismiss it.
   - "See it" opens that homework's result.
   - F5 shows no moment again. In a fresh tab, opening and then leaving through "Back to my homework" shows the moment on the list, once.
3. **M3.** `http://localhost:8091/phone.html?w=390&h=844&q=screen%3Dstudent-schedule`, then `w=375`.
   - Every day number is inside its cell and no word is cut.
   - The absent day shows a red tint and the CircleAlert, and under the month: "Absent · <ddd D MMM>".
   - Today shows a brass ring inside its cell and a line under the number, with nothing over the row above.
   - At 1280 (`?screen=student-schedule`) the cell prints "Absent".
4. **Saved read-back (m13).**
   - Open `http://localhost:8091/phone.html?w=390&h=844&q=screen%3Dstudent-homework-saved`. Expected: "Reading log: read aloud" opens on its saved result, showing "Handed in <today>, <time>", "What you handed in", the sentence with **enormous**, a made-up picture and its "reading-log.jpg" button. At the foot: "Back to my homework" and "Next homework". Focus is on the title, with no ring on the PDF.
   - Then open `?screen=student-home&born=2009&persist=1` and choose "Open my homework". Expected: the foot says "Back to Home".
5. **Drafts.**
   - Open `?screen=student-homework&homework=hw-soon&persist=1`, type a line, choose a photo, and Send. While "Sending…" changes to the moment, tap X. Reopen the homework. Expected: the saved result, not the form, and no "choose the photo again".
   - In the console, run `Object.keys(localStorage).filter(k=>k.startsWith('hec-hw-draft'))`. Expected: no key for hw-soon.
6. **Check-in.** Expected: on the day's first visit to the homework page, one sonner toast "Today's sticker is on your week." with its Vietnamese line, and no emoji.

## Needs the lead

- **Type-check** (I could not). Watch for:
  - `onOpenAutoFocus={focusTitle}` (an `Event` handler), `SheetTitle` / `DialogTitle` refs and the `data-[state=*]:duration-[var(--hec-motion-overlay)]` classes, all in HomeworkDetailDialog.
  - `navigate(href, { state: FROM_HOME })` in StudentDashboard.
  - `data.byDate[d].marks` on the union return type in StudentScheduleCalendar (the same pattern as `nextClass`).
  - The `pruneDrafts` default storage cast.
  - RewardMoment's `action` prop.
- **Check in the render that the dialog now opens in 280 ms.** `data-[state=open]:duration-[var(--hec-motion-overlay)]` relies on tailwindcss-animate's `animation-duration` rule coming after the core `animate-hec-in` shorthand. If it does not, the dialog stays at 420 ms; the sheet's `duration-500` is replaced through tailwind-merge either way.
- **m8 for every screen:** in `ui/sheet.tsx` and `ui/dialog.tsx`, use `duration-hec-overlay` for open and close, and zero `--hec-motion-*` under `html[data-hec-motion="off"]` in `index.css`. Then the per-dialog classes here can go.
- A shared `z-hec-moment` token (110) for HandInMoment, showSeal and any later student moment, if you want one. Today both use the literal `z-[110]`.
- **m17:** `fx/PipImage.tsx` `cheer` makes three 0.5 s hops (1.5 s), longer than the moment's 1.2 s and the 700-1200 ms range. Two hops would fit.
- **m10:** `src/components/video-homework/{VideoProgressCard,ClassVideoWall}.tsx` print "MMM D" ("Nov 28"); "D MMM" would match. Also still US order: `StudentLedger.tsx`, `PointsBreakdownChart.tsx` (its label may double as a key, so I left it), and `AssignmentsList.tsx`. AssignmentsList is used only by `pages/Index.tsx` and shows "Past due" in danger red; is that page child-facing?
- **m16 (shell):** move the native Install element into the account menu below `sm`, and give student pages bottom padding equal to the assistant button plus a gap.
- `docs/project-aurelia/PREVIEW_SCREENS.md`: add `student-homework-saved`. It is already registered through `screens/student.ts`.
- **Pre-existing, found by the code review, not changed (it would change which writes run):** in `useLoginChallenge`, a failed `daily_login_rewards` insert still runs the streak upsert. With two visits at once (StrictMode, two tabs), the losing call can write `current_streak: 1` over a real streak. Fix: stop before the streak write on `rewardError`, or treat 23505 as already claimed. I need your or the owner's go.
- The check-in toast shows its Vietnamese line for every band, as every homework-journey toast has done since C1. If the teen should not see it, change them all together.
- `family-learning-navigation.test.mjs`: no change needed (HomeworkView is mocked there). `StudentAssignments` now also imports `pruneDrafts` (react only). A useful extra assertion: the list's push carries `hecHomeworkOpened`, a Home link carries `hecFromHome`.
- `EarlyHomework.tsx`'s prop comment (from C1) still says `late[0] ?? next[0]`.

## Vietnamese drafts to read (all `draft: true`)

`hwd.backList`, `grade.see`, `checkin.done` (student.ts); the "cô/thầy" changes in `grade.marked`, `grade.wrote`, `handin.sent*`, `defend.sent`, `hwd.handedLine`, `hwd.send`, `hwd.teacherSays`, `hwd.markedNoDate`, `hwd.thankSent`, `lk.myWork.emptyBody`, `lk.gallery.emptyBody`; `defend.toast.tryAgain`, `.stuck`, `.signedOut`, `.missing` (studentDefend.ts); `lessons.subtitle` (studentLessons.ts).
