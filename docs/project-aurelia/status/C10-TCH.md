# C10-TCH: teacher portal, corrective round C10 (R13-TEACHER)

## Where I am / next step
Done: N3, N2, N1, N6, N4, N7, N8 (my part), N9, all committed on `aurelia/c10-tch` (cut from main `d038e267`). Diff self-reviewed hunk by hunk; parse check clean on every changed .ts/.tsx; suites pass: `register-draft` 201 (179 at C9; section 12 and rendered cases 4b and 6 new), `teacher-pages-c1` 165 (143 at C9), `teacher-payroll-totals` 20, `navigation-reachability` 120, `attendance-proof` 268, `journal-invitation` 15 (with its migration path), `money-format` 40, `money-write-paths` 20, `schedule-grid-c5adm` 38. Nothing was run in a browser (no dev server by rule). Next step: the lead integrates, type-checks, shoots the lines below, and takes the lead-only lines (N8's strip style, PREVIEW_SCREENS row).

## R13-TEACHER findings
| Id | State | What |
|---|---|---|
| N3 (data safety) | Fixed | `AttendanceDrawer.tsx`: the discard question is `open={confirmDiscard}`; an effect clears `confirmDiscard` whenever nothing is left to discard while it is up (a re-read where the server's marks win, the proof lock putting a kept mark back), focuses the first child's mark (the link that opened it is gone) and says "Nothing is left to discard: the marks are the ones the register holds." to a screen reader. Nothing is discarded or written. Rendered case 4b in `register-draft` (question open, re-read with the server holding the screen's marks: it closes by itself, focus on the first mark; the next mark tapped is one change and opens nothing; asked again on purpose it opens). Checked: the case fails on the old sheet (2 FAIL), passes on the new. |
| N2 | Fixed | `teacherDay.ts` `refusedByServer(status)`: a 4xx other than 401 / 408 / 429 is the server's decision. `saveError` reads it from the answer's Response (`error.context.status`) and the failed outcome carries `refused` and the marks it sent (`sent`, memory only; `registerDraft.ts` optional fields). After a refusal: the sentence is `REFUSED_SENTENCE` ("The server did not take these marks. They are still here; why is below.", plain, not bold); the alert (now `text-pretty`) sits in the reading column ABOVE "Discard changes" and Try again; Try again is kept but an outline (`data-register-send="refused"`) while the marks on screen are the refused ones, and the filled primary again once a mark is changed (a new try), also after the sheet is closed and opened again in the tab; the note above the list names no button. The attendance page's row (and Next lessons, the home) says "Open the register", sentence "The server did not take the save at 13:41: …". A fault (no answer, a 5xx) is unchanged: bold "Try again sends them again.", filled Try again, alert under it. One `role="alert"` element (`failureAlert`), placed by the bar. The save, its call, its batch and the proof lock are untouched (asserted). |
| N1 | Fixed | `liveChip.ts` owns `isHere` (Present / Late), the one rule the meter and the chips read (the HUD's own copy is gone). A child not marked yet is never amber: neutral, ring or soft dot, words "Not marked yet · no points yet this lesson" (or "· last engaged 3 min ago"); the sentence counts them ("· 2 not marked yet"). Cases in `teacher-pages-c1` (20 min in, attendance null, no point: not cold even if asked; Present, no point, behind the class: cold). |
| N6 | Fixed | Amber is relative to the class: `quietIds` marks quiet only a child here who has gone over 10 minutes without a point (or, with none, since the lesson started) while at most one in three of the children here have gone as long (ties decided together, never some of a tie). `chipOrder`: while a lesson runs, the longest without a point first (no point yet, then the oldest last point), then not marked, Absent, Excused; name order between lessons. `engagementSentence`: "3 of 12 children here engaged in the last 10 minutes · 9 with no point yet this lesson · 2 not marked yet". A key under the chips while a lesson runs (filled dot, ring, the amber swatch with its rule, "+N: points today", answering R13's "+4 beside a ring"). The meter is `bg-hec-chart-1` on `bg-hec-chart-track`, one data colour, never `hec-danger`. A quiet child's words add "quieter than most of the class". The HUD no longer memoises the counts on the rows alone (the 30 s clock now moves the meter). R13's frame (12 here, 9 without a point) now shows no amber: the class is quiet, said in the sentence. Cases in `teacher-pages-c1` (typical lesson: none; 2 of 12: exactly those; 4 vs 5 alike of 12; an early bird; order; sentence; the meter's tokens). |
| N4 | Fixed | `TeacherClassDetail.tsx`: the clear-of-fade step runs on mount and again on every size change of the tab list or any tab (ResizeObserver, resize fallback), so the Roster count arriving after the tabs no longer pushes Materials under the fade. Case in `teacher-pages-c1`. |
| N7 | Fixed (page) | `TeacherJournalViewEnhanced.tsx`: when `?student=` names a child the page cannot list (outside the teacher's classes), once the pickers have loaded and not after a failed read, the Student tab says "Not in your classes" / "This invitation is about a child who is not in your classes, so their journal is not listed here. Pick one of your students to read theirs." (`EmptyState kind="forbidden"`, tied to the picker by `aria-describedby`) in place of "Choose a student". The route is unchanged (lead's). Case in `teacher-pages-c1`. |
| N8 | Fixed my part | The journal kinds read "Students / Classes / Private" below sm (full names from sm, the class page's "Board" pattern), so none is cut at 375. Class tab: the picker and New entry share a grid row from sm (bottoms aligned), the link's note on its own row under the picker; on a phone picker, note, New entry. The two strips' looks (inset, weight, fade) are the lead's: lead line 2. Cases in `teacher-pages-c1`. |
| N9 | Fixed | `TeacherPayroll.tsx`: both "Figure unavailable" `dd`s are `shrink-0 whitespace-nowrap` (the label wraps instead), so 768 draws them one way. The month arrows and Export CSV share one row at every width (Export at the row's end on a phone), one full-width row less above Earned at 375. Shot at 375x812 and at 375x1100 (the whole statement). Cases in `teacher-pages-c1`. |
| N5, N10 | Not mine | The lead's (section strip vs reading pages, the crumb on a touch tablet; dialog and toast durations). |

Not changed, still open: the attendance page's "N changes not saved" is this device's count (R6 Minor 15, needs the server); "Hide the children" starts 12 px right of the heading when it wraps on a phone (R13 nit).

## Shot lines (`area name WxH query`, for `c14-shoot.mjs`)
New screens are in `preview/visual-ux/screens/c7tch.ts` (no index line): `c10-attendance-refused`, `c10-hud-few-quiet`, `c10-hud-register-not-taken`, `c10-journal-outside-child`.
```
teacher c10-attendance-1280 1280 screen=c1-attendance&reset=1
teacher c10-attendance-pointer-coarse-375x812 375x812 screen=c1-attendance&pointer=coarse&reset=1
teacher c10-attendance-pointer-coarse-768x1024 768x1024 screen=c1-attendance&pointer=coarse&reset=1
teacher c10-attendance-draft-1280 1280 screen=c1-attendance&draft=1&reset=1
teacher c10-attendance-refused-1280 1280 screen=c10-attendance-refused&reset=1
teacher c10-attendance-refused-pointer-coarse-375x812 375x812 screen=c10-attendance-refused&pointer=coarse&reset=1
teacher c10-register-refused-1280 1280 screen=c7-register-failed&fail=server&reset=1
teacher c10-register-refused-pointer-coarse-375x812 375x812 screen=c7-register-failed&fail=server&pointer=coarse&reset=1
teacher c10-register-refused-pointer-coarse-768x1024 768x1024 screen=c7-register-failed&fail=server&pointer=coarse&reset=1
teacher c10-register-refused-theme-dark-1280 1280 screen=c7-register-failed&fail=server&theme=dark&reset=1
teacher c10-register-failed-1280 1280 screen=c7-register-failed&reset=1
teacher c10-register-failed-blip-pointer-coarse-375x812 375x812 screen=c7-register-failed&read=ok&pointer=coarse&reset=1
teacher c10-register-discard-pointer-coarse-375x812 375x812 screen=c9-register-discard&pointer=coarse&reset=1
teacher c10-assignments-1280 1280 screen=teacher-assignments
teacher c10-assignments-pointer-coarse-390x844 390x844 screen=teacher-assignments&pointer=coarse
teacher c10-grading-1280 1280 screen=c1-grading
teacher c10-grading-pointer-coarse-390x844 390x844 screen=c1-grading&pointer=coarse
teacher c10-grading-pointer-coarse-768x1024 768x1024 screen=c1-grading&pointer=coarse
teacher c10-grading-submission-1280 1280 screen=c1-grading&submission=sub-c1-5
teacher c10-grading-twins-video-1280 1280 screen=c1-grading-twins
teacher c10-hud-typical-1280 1280 screen=c9-hud-quiet
teacher c10-hud-typical-pointer-coarse-390x844 390x844 screen=c9-hud-quiet&pointer=coarse
teacher c10-hud-few-quiet-1280 1280 screen=c10-hud-few-quiet
teacher c10-hud-few-quiet-theme-dark-1280 1280 screen=c10-hud-few-quiet&theme=dark
teacher c10-hud-few-quiet-pointer-coarse-390x1300 390x1300 screen=c10-hud-few-quiet&pointer=coarse
teacher c10-hud-register-not-taken-1280 1280 screen=c10-hud-register-not-taken
teacher c10-hud-register-not-taken-pointer-coarse-390x1300 390x1300 screen=c10-hud-register-not-taken&pointer=coarse
teacher c10-hud-between-1280 1280 screen=c8-hud-between
teacher c10-class-materials-pointer-coarse-390x844 390x844 screen=c6-class-materials&pointer=coarse
teacher c10-class-materials-pointer-coarse-375x812 375x812 screen=c6-class-materials&pointer=coarse
teacher c10-journal-class-note-1280 1280 screen=c6-journal-class-note
teacher c10-journal-class-note-pointer-coarse-375x812 375x812 screen=c6-journal-class-note&pointer=coarse
teacher c10-journal-class-note-pointer-coarse-390x844 390x844 screen=c6-journal-class-note&pointer=coarse
teacher c10-journal-outside-child-1280 1280 screen=c10-journal-outside-child
teacher c10-journal-outside-child-pointer-coarse-390x844 390x844 screen=c10-journal-outside-child&pointer=coarse
teacher c10-teacher-payroll-unavailable-1280 1280 screen=c7-teacher-payroll-unavailable
teacher c10-teacher-payroll-unavailable-pointer-coarse-375x812 375x812 screen=c7-teacher-payroll-unavailable&pointer=coarse
teacher c10-teacher-payroll-unavailable-pointer-coarse-375x1100 375x1100 screen=c7-teacher-payroll-unavailable&pointer=coarse
teacher c10-teacher-payroll-unavailable-pointer-coarse-768x1024 768x1024 screen=c7-teacher-payroll-unavailable&pointer=coarse
```
What each should show: `c10-register-refused-*` the alert "At HH:MM the server said: This lesson is more than a week old. Please ask an administrator to change it." above "Discard changes" and an OUTLINE Try again, the plain sentence "The server did not take these marks…"; `c10-register-failed-*` unchanged (bold sentence, filled Try again, alert under it). `c10-attendance-refused-*` the page with no sheet over it, the finished lesson's row "Not saved" with "Open the register". `c10-hud-typical-*` (R13's frame) no amber, chips with rings first, the sentence "2 of 12 … · 9 with no point yet this lesson", the key, the meter in ink blue. `c10-hud-few-quiet-*` three amber chips first (two rings: Phạm Đức Duy, Trịnh Thu Trang; one filled: Nguyễn Hoàng Phương Thảo Nguyên Khánh Linh, 18 min). `c10-hud-register-not-taken-*` neutral chips for the unmarked children after the ones here, "· 10 not marked yet" (counts depend on the fixture's enrolments). `c10-class-materials-*` Materials whole and clear of the fade. `c10-journal-class-note-*` "Students / Classes / Private" whole at 375 / 390; New entry level with the select at 1280. `c10-journal-outside-child-*` "Not in your classes". `c10-teacher-payroll-unavailable-*` Export CSV on the arrows' row; both "Figure unavailable" on one line at 768; Earned on the 375 frame (or at least on the 375x1100 one).

## For the lead (lead-only files; exact lines)
1. `docs/project-aurelia/PREVIEW_SCREENS.md`, the C7 / C8 / C9 TCH row: add `c10-attendance-refused`, `c10-hud-few-quiet`, `c10-hud-register-not-taken`, `c10-journal-outside-child` (C10 TCH, `screens/c7tch.ts`) and `status/C10-TCH.md`.
2. N8, one strip style (`src/components/SectionTabs.tsx`, `src/components/aurelia/UnderlineTabs.tsx`): the section strip's link is `px-4` with `gap-1` between items and inactive links at regular weight (`SectionTabs.tsx:52, 63, 69`); `UnderlineTabs`' trigger is `px-1` with `gap-x-6` and `font-medium` for every tab (`UnderlineTabs.tsx:143, 156`). R13 asks the section strip to match `UnderlineTabs` (label inset and weights), and for one "more this way" fade inside `UnderlineTabs` (only while there is more; what `TeacherClassDetail` draws by hand with `TAB_FADE_PX`). The Journal no longer needs the fade at 375 (its labels fit), but any other page's `UnderlineTabs` can still cut a label with no cue.
3. N7, the route (`src/lib/journalInvitationRoute.ts`, `NotificationBell.tsx`): unchanged. The page now says the case; routing the invitation by its journal (`?journal=<id>`, `journal_id` is on the notification) so the invitee can open the entry is still the lead's call. Suggested case for `scripts/pgtest/journal-invitation.test.mjs` (its page block): `ok("the journal page says when the invitation's child is not in the teacher's classes", /const linkStudentOutside =/.test(page) && /title="Not in your classes"/.test(page));`
4. Unchanged and still the lead's: N5 (strip vs reading-width pages; the crumb on a touch tablet), N10 (dialogs at 420 ms, the toast's height), "My classes" in the menu.

## Vietnamese drafts (not wired: the teacher pages carry no Vietnamese, `teacherDay.ts` header)
- "Open the register": "Mở sổ điểm danh"
- "The server did not take these marks. They are still here; why is below.": "Máy chủ không nhận các điểm danh này. Chúng vẫn còn ở đây; lý do ở bên dưới."
- "The server did not take the save at 13:41: … Your marks are kept on this device.": "Máy chủ không nhận lần lưu lúc 13:41: … Điểm danh của bạn vẫn được giữ trên thiết bị này."
- "Nothing is left to discard: the marks are the ones the register holds.": "Không còn gì để bỏ: điểm danh đã giống như trong sổ điểm danh."
- "Not marked yet · no points yet this lesson": "Chưa điểm danh · chưa có điểm nào trong buổi học này"
- "quieter than most of the class": "ít tham gia hơn phần lớn lớp"
- "3 of 12 children here engaged in the last 10 minutes · 9 with no point yet this lesson · 2 not marked yet": "3/12 học sinh có mặt đã tham gia trong 10 phút qua · 9 em chưa có điểm nào trong buổi này · 2 em chưa được điểm danh"
- "Took part this lesson" / "No point yet" / "+N: points today": "Đã tham gia trong buổi này" / "Chưa có điểm" / "+N: điểm hôm nay"
- "Amber: no point for over 10 minutes, while most of the class has had one more recently": "Màu hổ phách: hơn 10 phút chưa có điểm, trong khi phần lớn lớp đã có điểm gần đây hơn"
- "Students" / "Classes" / "Private": "Học sinh" / "Lớp" / "Riêng tư"
- "Not in your classes": "Không thuộc lớp của bạn"
- "This invitation is about a child who is not in your classes, so their journal is not listed here. Pick one of your students to read theirs.": "Lời mời này về một học sinh không thuộc lớp của bạn, nên nhật ký của em không có trong danh sách ở đây. Hãy chọn một học sinh của bạn để đọc nhật ký của em."

## Files touched
`src/components/admin/class/AttendanceDrawer.tsx` (shared with admin; N2, N3), `src/lib/copy/teacherDay.ts` (N2 words, `refusedByServer`, the row's action), `src/lib/registerDraft.ts` (two optional fields on the failed outcome), `src/components/teacher/liveChip.ts`, `src/components/teacher/LiveEngagementHUD.tsx` (N1, N6), `src/pages/TeacherClassDetail.tsx` (N4), `src/components/teacher/TeacherJournalViewEnhanced.tsx` (N7, N8), `src/pages/TeacherPayroll.tsx` (N9), `preview/visual-ux/screens/c7tch.ts` (four C10 screens), `scripts/pgtest/register-draft.test.mjs` (section 12, cases 4b and 6), `scripts/pgtest/teacher-pages-c1.test.mjs` (N1, N4, N6-N9), this file. No rpc, write, calculation, permission, migration or edge function changed; what marks a child present, the save call and the proof lock are untouched (the suites assert all three).
