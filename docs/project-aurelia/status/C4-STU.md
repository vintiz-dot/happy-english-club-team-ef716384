Where I am / next step: done and committed on `aurelia/c4-stu`. R7-STUDENT S1 (Major), S2, S3, S4, S6, S7, S8 and S10 are fixed in my files. So are the open R6 items given to me: N4 in the video flow, N11 (Pip), the sonner surface and the videos' dates. Every state built or touched has a preview URL that needs no click (list below). Code review ran at medium, and its findings in my commits are fixed. Suites: student-homework 49/49, student-homework-journey 29/29 (run alone with its two migrations), family-learning-navigation PASS, navigation-reachability 113/113, finance-reception-navigation 2/2 (it bundles the fake client I touched). Nothing was type-checked or rendered here (shared machine). An esbuild syntax pass of every changed file is clean. Next, for the lead: type-check (watch list below), then shoot the URLs below at 375 / 390 / 1280 with reduced motion, then integrate.

# C4 STU: the student portal, corrective round 4 (brief: R7-STUDENT.md)

Base: `1bc496e1` (aurelia/cont with R7). Presentation and flow only. The written homework upsert, the early-bonus select and insert, the video uploads, the homework_submissions and video_submissions writes, the `analyze-video-submission` call, the clean-up of the earlier take, the share toggle, the enrolment-request insert and every rpc keep their arguments byte for byte (the video mutation's calls were diffed against the old file). Nothing is awarded in the browser.

Three reads behave differently:
- The catalogue's pending-requests read now throws its error. Its query is unchanged.
- The schedule adds ONE new read, and only when this month has no lesson left. It reads `sessions` with the month read's columns and filters, from the 1st of next month to today + 14 days.
- The video tidy-up after the row is saved is wrapped in try/catch, so it only logs. Its calls are unchanged.

## One line per finding

- **S1 (Major), video homework through the homework journey.** `VideoHomeworkSubmission.tsx` is rewritten around the same states as the written hand-in.
  - **Form.** "Your teacher is looking for" (an icon, no emoji), the teacher's note, and the recorder of the child's band. The easy Grade 1-3 recorder is for young and early only. `HomeworkSubmission` and `StudentRecord` no longer pass `kid`; the component keeps its own `kid || early || young` rule.
  - **Sending.** The recorder's "Sending…", the progress bar, and "Sending your video. Keep this page open."
  - **Failed.** "Your video was not sent." / "Your recording is still here. Check the internet and try again.", with Try again. Try again re-sends the SAME take, so nothing is recorded twice. It never sends an older take than the one on screen: the recorder's new optional `onTakeChange` clears the panel when the take changes. `console.error` keeps the server's words; the toast says the same short line, with Vietnamese for `viBeneath` only.
  - **Moment.** `HandInMoment` inside the sheet, every band, after the server answers. There is no emoji toast, no "!", no "cô giáo", and no Seal of the component's own. The teen's Seal comes from HandInMoment (aria-hidden as in C3) and now carries the Vietnamese when the child reads it.
  - **Waiting.** "Handed in" and a skeleton while the new video is read back, or "It is handed in, but it could not be shown yet." with Try again.
  - **Result.** "Handed in Mon 30 Nov, 17:42" (Hanoi, from the shared `homework/handedWhen.ts`), "Your teacher will watch it soon. You can record it again until your teacher has checked it.", WHAT YOU HANDED IN with the player, Record again, and the share switch with its two lines in the copy.
  - **Graded.** The approved report, as before.
  - **The sheet's foot.** The component reports its phase (`onPhaseChange`). HomeworkSubmission maps the recorder to "other", which leaves only the way back at the foot. Waiting and the result get "Next homework" / "See what's next" as for written work.
  - **Closing.** In the live sheet a video hand-in no longer closes the sheet. A page holding a copy (QuestLogTab) still closes after the moment.
  - **Other states.** A failed first read shows an ErrorState with Retry, not an empty space.
  - **Props.** They stay backward compatible: `onSuccess` and `kid` remain. `onSuccess` now runs after the moment and only when given. `VideoRecorder` gains only an optional prop.
  - **VideoRecorder's messages.** They lose their emoji and "!" ("That was very short. Try telling us a bit more."). In the easy layout they carry Vietnamese (the short-take, too-big and too-long toasts, the cue card label, the practise line). The camera, recording, frames and file pick are unchanged.
- **S2, early bonus.** The bonus is no longer a toast fired inside the send. The send returns what it wrote, and the saved result says one quiet line: "Handed in early: 5 bonus points." before the due DAY, "Handed in on time: 5 bonus points." on the day itself. Both use the device clock the bonus rule already uses, so the word and the bonus never disagree. Vietnamese is beneath for the bands that read it. When the saved result is not shown (a page that closes after the moment, or the child already pressed "Change my answer"), the line is a toast after the moment, never over it. The row, its 5 points and its rule are unchanged; `streak.earlyBird` is no longer used.
- **S3, toasts.** Every toast in the written answer box gives the Vietnamese only to the bands that read it (`sayLine`, as ClassCatalog and the check-in do).
- **S4, schedule.** "Your next class" no longer says "No more classes this month." when the next class is two days away. Once this month has no lesson left, a look-ahead reads the next two weeks and shows that class as today's line does. While it reads, the line is a one-line skeleton ("Looking for your next class"). If it finds nothing, the line is "No class is planned in the next two weeks." If it fails, the month's own sentence stays (it is still true). The look-ahead's key includes the enrolments it filters by. The month read now also returns the enrolments it already read.
- **S6, catalogue.** The pending-requests read throws its error. Until it has answered once, every "Request to join" waits (disabled). If it never answered, a note sits above the cards: "We couldn't check your requests." / "Asking to join waits until they load, so nothing is sent twice." with Try again. A failed background refetch keeps the answer it had. "Sending…" in the dialog is `Bi` (cat.sending).
- **S7, due words.** `dateLine` gives the date for today and tomorrow too ("Due Tue 1 Dec"). The badge keeps "Due today" / "Due tomorrow", so the card and the sheet header no longer say it twice.
- **S8, school mark.** The home greeting no longer draws the school mark; the shell header shows it at every width just above. The `Welcome` brings in the lines alone.
- **S10, the way back.** It gets `-ml-3 sm:ml-0`: on a phone its words start on the content's edge, and the target keeps 44 px.
- **R7's missing 1280 dialog.** The dialog was there. `--dump-dom` of `?screen=student-homework&born=2009&homework=hw-late` at 1280, against the lead's running preview, holds `role="dialog" data-state="open"`. A fresh two-run capture with the shoot script's flags showed the list alone on the cold first run and the dialog on the second. R7's shot was a cold or racing frame: the dialog mounts at the `hec-in` keyframe's starting opacity and waits for an animation frame to begin even a 0 s animation. The fix: with motion Off (the device's reduced-motion request included) the sheet and the dialog get `!animate-none`, so their first frame is the finished one. Still shoot each URL twice, as the script does.
- **N4 (R6), video flow.** No server words: "Upload failed: …" never reaches the child, and the share toggle's failure is a copy line.
- **N11 (R6/R7), Pip.** The cheer is two hops of 0.45 s (0.9 s), so it ends inside the 1.2 s hand-in card (`fx/PipImage.tsx`, shared fx file, one commit).
- **Sonner (R6/R7).** Toasts are on the Aurelia surface: raised paper, line, radius and shadow tokens, ink and ink-soft words, sans small. There is no glass and no extra slide, no transition when the person's motion is Off, and action and cancel buttons are 44 px with the focus ring (`ui/sonner.tsx`, shared, one commit: drop it if you style toasts elsewhere).
- **Videos' dates (R6/R7).** The speaking journey and the class video wall print `shortDate` ("Sat 28 Nov", the year only when it is not this year) for every band. The wall's timestamp is on the school's day.

## Not done / the lead's

- **Shell, the lead's:** S5 (shell and page left edges at desktop), S9 (the assistant button over a row at 768) and the floating button on the young hero.
- **Already done by the lead in `4d6966a4`, so not touched here:** N9 (install control) and N6 (`breadcrumbs.ts` "My classes" / "Reports").
- **Needs your go (a read argument):** the schedule's 90-day streak read still uses the device's day (`dayjs()` in the month queryFn), carried from C3.
- **Not attempted (carried, performance):**
  - m14: StudentLessonDetail's sequential reads and a signed URL per item.
  - The answer box still waits for the video and quiz lookups before drawing the written form.
- **Not changed, shared with teacher screens:**
  - `SignedVideo`'s English "This browser can't play this recording…" line (the teacher review panel uses it too).
  - `VideoReport`'s English labels.
  - `KID_STEPS` emoji (pictures first, young bands only) in `lib/video/kidVideo.ts`.
  - The videos' heading emoji, which `Emoji` already hides from teens (brief G5).
- **Type-check watch list:**
  - `HomeworkSubmission`'s `onVideoPhase` (`p === "form" ? "other" : p` narrowed to `SubmissionPhase`).
  - `StudentScheduleCalendar`: `nextClass` is a union of the month IIFE and the look-ahead shape; `data?.enrollments` on the union return; `first.class as any`; `.order("date").order("start_time")`.
  - `VideoHomeworkSubmission`: `Progress aria-label`, `Label` children, and `ErrorState` / `SkeletonText` from `@/components/aurelia`.
  - `ClassCatalog`'s `ErrorState className`.
  - `preview/visual-ux/screens/c4stu.ts` types.
- **Preview harness, additive and minimal:**
  - `fakeSupabase.ts`: `&vupload=hang|fail|fail-first` on `supabase.storage` uploads, and `c4stuVideoUrl(p)` asked first in `createSignedUrl`. It returns a silent 2 s WAV blob for a video path on the `c4stu-*` screens only, so the player shows instead of the "can't play" line. Without those parameters and screens nothing changes.
  - `screens/index.ts`: one import and one spread.
  - `fixtures.ts`: not touched.
- **PREVIEW_SCREENS.md:** add the `c4stu-*` screens and `&drive=send`, `&vupload=`, `&video=`, `&req=`, `&next=` (list below).

## Preview URLs (lead's preview on port 8094; phone frame `phone.html?w=<w>&h=<h>&q=<url-encoded query>`)

Shoot each twice (the first cold run can come out before the page's last frame). Reduced motion forced. `drive=send` hands in by itself (it picks a made-up file and presses the send button). Give it up to about 8 s of virtual time with `vupload=fail`.

**S1, the video sheet (teen, then young and early)**
1. `phone.html?w=375&h=812&q=screen%3Dc4stu-video%26born%3D2009`. The sheet open on "Say hello to your class (video)". Step 3 "Your answer": "Your teacher is looking for" with a star icon and three bullets. The PLAIN recorder: no 1-2-3 step pills, and the cue card "Your video is about" with no 🎬. "Open camera" (where the browser can record) and "Choose a video". The share switch with "Show my video to my class after my teacher checks it" and "Only your classmates and their families. Never your score." The foot holds only "Back to my homework", its words on the content's left edge.
2. The same with `%26born%3D2018` (young) and `%26born%3D2020` (early), at 375 and 390. The easy recorder: "1. Look / Xem", "2. Record / Quay", "3. Send / Gửi". Big buttons with the Vietnamese under, "Listen · Nghe". Every hand-in line has its Vietnamese beneath.
3. Sending: `q=screen%3Dc4stu-video%26born%3D2009%26drive%3Dsend%26vupload%3Dhang`. The recorder's review player, "Record again" and "Sending…" both disabled. Under them a progress bar and "Sending your video. Keep this page open.". No toast.
4. Failed, with Try again: `q=screen%3Dc4stu-video%26born%3D2018%26drive%3Dsend%26vupload%3Dfail`. The recorder still holds the take. A red-tinted panel: "Your video was not sent." / "Your recording is still here. Check the internet and try again." (Vietnamese beneath for young) and "Try again". A toast with the same first line. The words "Upload failed" or "preview: the upload failed" appear nowhere on the page (they are in the console only).
5. Try again goes through on the same recording (one click): `…%26vupload%3Dfail-first`, then press Try again. The moment, then the saved result (as 6).
6. Just handed in: `q=screen%3Dc4stu-video%26born%3D2009%26drive%3Dsend`. Teen: the Seal "Handed in" at the top for about 1 s, no toast. Then the saved result:
   - a leaf box "Handed in <ddd D MMM>, <HH:mm>" and "Your teacher will watch it soon. You can record it again until your teacher has checked it."
   - WHAT YOU HANDED IN, with a player (a made-up silent clip)
   - "Record again" and the share switch
   - the foot: "Back to my homework" above a full-width "Next homework"

   With `%26born%3D2018`: Pip's card "Sent to your teacher!" with "Đã gửi cho cô/thầy!", then the same result with Vietnamese beneath.
7. Saved result on open, no click: `q=screen%3Dc4stu-video%26born%3D2009%26video%3Dsent`. As 6, the time two hours ago.
8. `…%26video%3Dreturned`. "A note from your teacher", "Lovely smile. Please say your age too, then send it again.", and the recorder.
9. `…%26video%3Dapproved`. The teacher's report (stars per part), the player, the family share button and the switch. The foot holds only the way back.
10. Desktop: `?screen=c4stu-video&born=2009` and `?screen=c4stu-video&born=2009&video=sent` at 1280. The dialog with a one-row foot: the way back at the left, "Next homework" at the right for `video=sent`.
11. Record my video: `q=screen%3Dc4stu-record%26born%3D2009`. The page opens the one video homework straight away with the plain recorder (`%26born%3D2018`: the easy one). With `%26drive%3Dsend`: the moment, then the same saved result on the page. With `%26video%3Dsent`: the list, the video under "Sent" with "With your teacher".

**S2 / S3, the written hand-in**
12. `phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend`. The moment with no toast at the foot, then the saved result: "Handed in <ddd D MMM>, <HH:mm>", the line, and "★ Handed in early: 5 bonus points.". What you handed in: my-answer.pdf. "Next homework" at the foot.
13. On time: `q=screen%3Dstudent-homework%26hw%3Dtoday%26homework%3Dhw-today%26drive%3Dsend`. "Handed in on time: 5 bonus points.".
14. S3: `q=screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend%26upload%3Dfail`. The in-sheet panel "The photo did not upload." and a toast with that line and NO Vietnamese under it at the default (junior) band; with `%26born%3D2018` the toast carries "Ảnh chưa tải lên được.".

**S7 / S10, the sheet's header and foot; R7's unseen young and early foot**
15. `phone.html?w=375&h=812&q=screen%3Dstudent-homework%26homework%3Dhw-soon`. Header: the badge "Due tomorrow" and the line "Due <ddd D MMM>" (not "Due tomorrow" twice). The list card for Spelling list 12 is the same. Foot: "Back to my homework" starts on the content's left edge, the same x as "Write my answer" under it.
16. The same with `%26born%3D2018` and `%26born%3D2020`, at 375 and 390. Each foot button: English on one line, Vietnamese centred beneath, no word broken.
17. R7's desktop dialog: `?screen=student-homework&born=2009&homework=hw-late` at 1280. The dialog over the scrim, "Back to my homework" at the left and "Write my answer" at the right of one row.

**S4, the schedule after the month's last lesson**
18. `phone.html?w=390&h=844&q=screen%3Dc4stu-schedule-later`. Every lesson of this month is before today. In the last 14 days of a month, "Your next class" names Starters Stars (Mon/Wed) on the first Mon or Wed of next month, "<dddd D MMMM> · 17:30 – 19:00". Earlier in a month, "No more classes this month." (true: the next lesson is more than two weeks away). With `%26next%3Dnone`, in the last 14 days of a month: "No class is planned in the next two weeks.". Today (1 Dec) the page shows "No more classes this month.".

**S6, the catalogue**
19. `phone.html?w=390&h=844&q=screen%3Dc4stu-catalog%26req%3Dfailed`. Above the two class cards, a danger panel: "We couldn't check your requests." / "Asking to join waits until they load, so nothing is sent twice." with "Try again". Both "Request to join" buttons are disabled.
20. `…%26req%3Dpending`. Movers Sparks says "Request sent" with a leaf tick; Flyers Comets offers "Request to join".
21. `…%26req%3Dloading`. Both request buttons wait (disabled), with no note.
22. Dialog: on 19 without `req`, press "Request to join", then "Send request". "Sending…" with "Đang gửi…" beneath at `%26born%3D2018` (two clicks; the write answers after 250 ms).

**S8, Home**
23. `phone.html?w=390&h=844&q=screen%3Dstudent-home%26born%3D2009` and at 1280. Under the shell header (with its school mark), the greeting starts with the date line. There is no second mark; with `%26born%3D2015` (junior), Pip beside the greeting and one mark in all.

**Sonner, the videos' dates**
24. Any toast, for example 14 at 1280 (`?screen=student-homework&homework=hw-soon&drive=send&upload=fail`). The toast bottom-right on the raised paper, a hairline border, the card shadow, ink words, no blur. Same in `&theme=dark`.
25. `phone.html?w=390&h=844&q=screen%3Dstudent-videos`. The speaking journey's dates and the class wall's dates read "Sat 28 Nov", not "Nov 28".

**N11** is motion only and cannot be seen under reduced motion. In full motion (no reduced-motion flag), in 6 with `born=2018`: Pip hops twice and lands before the card leaves.

## Vietnamese drafts to read (all `draft: true` in the copy files)

- `student.ts`:
  - `vhw.loading`, `vhw.lookingFor`, `vhw.teacherNote`, `vhw.sending`, `vhw.failTitle`, `vhw.failBody`, `vhw.waiting`, `vhw.handedLine`, `vhw.recordAgain`, `vhw.share`, `vhw.shareHelp`, `vhw.shareFailed`
  - `hwd.bonusEarly`, `hwd.bonusOnTime`
  - `cat.requestsFailed`, `cat.requestsFailedBody`
- `studentPages.ts`: `sched.noNextSoon`, `sched.nextLoading`.
- Written inline in `VideoRecorder.tsx` (easy layout only, the file's existing way):
  - "Video hơi ngắn. Con hãy nói thêm một chút nhé."
  - "Video này quá lớn (trên 100 MB). Hãy chọn video ngắn hơn, hoặc quay ngay tại đây."
  - "Video này dài hơn N phút. Hãy chọn video ngắn hơn."
  - "Video của con nói về"
  - "Con có thể tập và quay lại bao nhiêu lần cũng được."
