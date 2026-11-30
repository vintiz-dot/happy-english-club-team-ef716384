# QA-ENGINEERING-2: independent engineering review of Aurelia continuation round C1

- Base `0cce513d`, head `52772d4b` (branch `aurelia/cont`). Diff `git diff 0cce513d..HEAD -- src preview scripts`: 241 files, +17,860 / -3,135. I left out the files that came in through "Merge origin/main" from other sessions (Lark, lesson monitor, recorder: `RecordedInClass.tsx`, `LarkLeftOutFiles.tsx`, `useLarkLeftOutFiles.ts`, `larkLeftOutFiles.ts`, `recordedLessonState.ts`, `scripts/lesson-monitor/*`, the recorder and Lark suites).
- Read-only. I ran git read commands, Grep and Read, and two pure suites (`register-draft.test.mjs` 63 passed, `family-child-switch.test.mjs` 15 cases passed). I did not run tsc, vite, `run.mjs` or anything that touches a database or the network. I wrote no file except this one.
- Rule books: `AGENTS.md` (root), `DESIGN_CONTRACT.md` s.6, `QA-ENGINEERING-1.md` (format), the ledger's four "Aurelia review ready" C1 entries.

## Verdict

**Changes requested: 0 Blocker, 1 Major, 8 Minor.**

The money, payroll and register write paths are mechanically unchanged where the lead says so: same tables, columns, arguments, keys and compare-and-set. Several changes make them safer: payroll drift and Carry wait for both reads, Close waits for the snapshot check, and payment outcomes are said in the form. One change does weaken a safeguard. On the "Do it alone" approval, the stale-figures check can now be passed by pressing the same button a second time. Two write paths change when or what they write, and the ledger does not declare it. The rest are privacy and robustness points on the new client storage and URL state, plus claims that go further than the code.

---

## Findings (most severe first)

### [Major] "Do it alone" approval: a second press after "Something changed" goes through with fresh figures the admin has not seen

- **Evidence.** `src/components/admin/approvals/ApprovalInbox.tsx:240` now opens a confirmation instead of acting: `onClick={() => setConfirmFor("release")}`. The confirmation sends the token that is current when the button is pressed, not the one current when the dialog opened (`:291`): `onConfirm={() => confirmed(() => releaseOwnRequest(row.request_id, look?.token), ...)}`. On a refusal inside the dialog, `act(..., inDialog = true)` refetches the preview (`:156 void refetch();`) and keeps the dialog open (`:157`; `ConfirmDestructiveDialog.tsx:71`, button `:105` enabled again). The server's stale refusal is `token_stale` / HC011, worded in `src/lib/approvals.ts:131-133`: "Something changed since this was opened. Open it again and look at the fresh figures."
- **Why it matters.** The release token exists so that a change made without a second administrator matches the figures that administrator looked at. Here is what happens now:
  1. The admin presses "Make the change alone".
  2. The server refuses: the figures moved.
  3. The preview refetches behind the modal and the token is replaced.
  4. The same button is still enabled in the dialog. A second press sends the new token and the money change is applied.
  The admin never saw the new figures (families reached, amount recorded): they sit behind the modal's scrim. Before C1 the button acted inline and the refreshed preview, with its `look.stale` banner, was in view.
- **Fix** (`ApprovalInbox.tsx`):
  - Capture the token when the dialog opens, e.g. `setConfirmFor({ kind: "release", token: look.token })`, and send that token.
  - On a `token_stale` / HC011 refusal, close the dialog, or disable its action until it is opened again, so the admin reads the fresh preview first.
  - Add a case for this in the approvals suite (`approvals-lib` or a new UI test).

### [Minor] Homework draft written again after a successful hand-in with a photo, so reopening asks for the photo again instead of showing the saved result

- **Evidence.**
  - `HomeworkSubmission.tsx:356`: `draft.clear()` runs inside `mutationFn` after the upsert. The early-bonus reads and insert follow (`:359` onward). The phase stays `"form"` until `onSuccess`.
  - `homeworkDraft.ts:178`: an unmount flushes `() => flush()`, and `:156` skips the write only when `!p`: `if (sentText.current !== null && t === sentText.current && !p) return;`.
  - So if the dialog is closed (or the child is switched) while the bonus check is still running, and a photo was attached, `flush` writes `{ text, photoName }` again. Its `savedAt` is later than the `submitted_at` just saved.
- **Why it matters.** On the next open, `useInitialDraft` restores that draft and `editing` starts true (`HomeworkSubmission.tsx`, `useState(!isSent || !!restored)`). The child sees the form with "draft restored" and is asked to choose the photo again for homework already handed in. No data is lost (a re-send keeps the stored `storage_key`), but it contradicts the "result after reload" journey.
- **Fix** (`homeworkDraft.ts`): make `clear()` set a `done` flag that `flush` honours whatever the photo, cleared only by a new edit. Or call `draft.clear()` after the bonus block and before returning, with the flag.

### [Minor] Drafts on shared devices: no expiry, not cleared on sign-out, register draft not tied to the person

- **Evidence.**
  - `src/lib/homeworkDraft.ts`: the key `hec-hw-draft:v1:<student>:<homework>` lives in localStorage with no age limit. It is removed only after a hand-in, or when it is older than a later submission. A draft for homework that was graded, or never sent, stays for good. It holds the child's written answer and the photo's file name.
  - `src/lib/registerDraft.ts:20,46`: the key `hec-register-draft:v1:<sessionId>` holds no user id. sessionStorage survives a sign-out and a sign-in in the same tab.
  - Nothing in the sign-out path clears either key (searched `src` for `localStorage.clear`, `sessionStorage.clear`, `startsWith("hec-`: none).
- **Why it matters.** On a reception or classroom PC, or a family phone, a child's unsent answer stays on the device indefinitely. If a teacher leaves marks unsaved and an admin then signs in on the same tab, the admin's register opens with "N marks kept on this device from earlier" (`AttendanceDrawer.tsx`, the `restoredCount` line). Those are someone else's marks, one press from being saved under the admin's name.
- **Fix.**
  - Give the homework draft a max age, as `registerDraft` has (`DRAFT_MAX_AGE_MS`).
  - Drop drafts for homework that is graded.
  - Put the user id in the register draft key, or store it in the value and check it in `parseDraft`.
  - Clear `hec-hw-draft:*` and `hec-register-draft:*` in the sign-out path (`clearShellCache` or the auth hook).

### [Minor] Family register now downloads staff free-text `attendance.notes` to the family's browser

- **Evidence.** `src/pages/FamilyDashboard.tsx:231`: `const ATT_COLUMNS = "status, marked_by, notes, sessions!inner(date, status)";`, used only to tell an untouched seed apart (`isUnmarkedSeed`, `:174`). No other family or student read selects `notes` (`StudentScheduleCalendar.tsx:121`, `AttendanceHeatmap.tsx:62,81` read `session_id, status`).
- **Why it matters.** RLS already lets a family read its own child's rows, so no permission widens. But this is the first screen that ships teachers' attendance notes and the evidence summaries ("Auto-marked from evidence: ...") into a parent's browser. They are readable in devtools although never shown. That goes against the minimal-read habit in AGENTS.md ("A family reads rows about its own children only"; a note-bearing table gets no wider read).
- **Fix.** Return a boolean from SQL instead: a small STABLE function or view `attendance_is_seed(...)`, or a generated column `has_note`. Or narrow the rule to `marked_by IS NULL AND marked_at = created_at`, if the writers allow it. File: `FamilyDashboard.tsx`, plus a migration if you take the SQL route.

### [Minor] The teacher home's "N to grade" still differs from the grading list (the ledger says they match)

- **Evidence.**
  - The home (`src/pages/TeacherDashboard.tsx:213-236`) counts submissions of homeworks in `teacherClasses`: `useTeacherClasses` → `fetchAccessibleClasses`, i.e. roster classes plus cover classes (`src/lib/teacherAccess.ts:94-126`). It leaves out video homework.
  - The list (`HomeworkGradingList.tsx:128-163`, `fetchGradingClassIds`) uses every class the teacher ever had a session in (`sessions.teacher_id`, one read capped at 1000 rows). Its "To grade (N)" tab (`:761`) counts video work too (`videoWaiting`, `:291,800`).
- **Why it matters.** A teacher who covered a class, left a class or has video homework sees "3 to grade" on Home and "To grade 4", or another number, on the list. That is exactly the R1/R2 complaint this round closed in the ledger ("grading count matches the grading list").
- **Fix.** Use one class source for both (export `fetchGradingClassIds`, or use `fetchAccessibleClasses` in the list), and either drop video from the tab's count or add it to Home's wording. Files: `TeacherDashboard.tsx`, `HomeworkGradingList.tsx`.

### [Minor] Two write paths change when or what they write, and the ledger does not declare it

- **Evidence.**
  - (a) Home's hero, "Also open" and week-path stops now navigate to `/student/assignments?homework=` (`StudentDashboard.tsx:532`, `NextThing.tsx`, `HomeSections.tsx`). That page records the daily check-in on mount (`StudentAssignments.tsx:92`: `if (recordVisit) recordHomeworkVisit();`), which inserts `daily_login_rewards`; since `20261130090000` that insert pays +1 point by trigger. Before C1, opening homework from Home used a dialog on the home and did not record a visit.
  - (b) `useLoginChallenge.ts:25`: the check-in's `reward_date` and `last_login_date` are now the Hanoi day (`todayKey()`), not the device's day.
- **Why it matters.** Both are defensible: Home's homework is a homework visit, and Hanoi is the school's day. But DESIGN_CONTRACT s.6.1 lets a portal agent change a write only when it is named, and the ledger's checkpoint 1 says the writes are the same. A point-paying insert now runs on a new path, and its date can move by a day for a device on another clock.
- **Fix.** Record both as deliberate rule changes in the ledger's "Rules changed on purpose" and in `status/C1-STU-HW.md`. Pin (a) in `student-homework-journey.test.mjs`: one check-in per Hanoi day whichever way the page is reached.

### [Minor] LedgerBalanceInspector: a late answer for the previous student can show that student's accounts under the new name

- **Evidence.** `src/components/admin/LedgerBalanceInspector.tsx:86-118`. The effect clears state and calls `loadAccounts()` for the new student. `loadAccounts` then does `if (data) setAccounts(data);` with no check that the answer is still for `selectedStudent`. The C1 comment above it (`:86-88`) says the previous student's accounts "never sit under the new name, nor can one of their payments be reversed from it".
- **Why it matters.** Pick A, then B quickly. If A's read answers last, A's accounts fill B's selector. Choosing one lists A's ledger under B's name, with "Reverse" (delete-payment) live on A's payments. The race predates C1, but the round's comment claims it is fixed.
- **Fix.** Keep a request counter, or compare a captured `studentId` with the current one before `setAccounts`, and the same for `setEntries` and the account. Or move the reads to react-query keyed by student and account. Correct the comment.

### [Minor] Children's names now go into addresses and `?from=` links

- **Evidence.**
  - `src/components/admin/people/useDirectoryParams.ts`: Students, Families and Teachers search is now `?q=` in the URL. At base none of the three kept `q` in the address (checked `git show 0cce513d:src/pages/Students.tsx`).
  - `profile/returnPath.ts` `profileHref` copies that search into `?from=/students?q=<name>`.
  - The grading list's search, "Child, homework or class", is `?q=` (`src/lib/teacherPageContext.ts` header).
  - The round's own rule in `ClassCalendarEnhanced.tsx` says the opposite: "The child search stays on this page only: a child's name is never put in an address."
- **Why it matters.** Staff-only pages, but the names now sit in browser history and the address bar on shared school PCs, in shared links, and in Cloudflare's request log on a reload.
- **Fix.** Pick one rule and write it in AGENTS.md or DESIGN_CONTRACT. If names stay out of addresses, keep `q` in sessionStorage, as the classes directory memory does (`class/returnPath.ts`), and keep `from` for filters only.

### [Minor] Tuition tells a family its own child who left is "not for this account"

- **Evidence.** `src/pages/Tuition.tsx:232` shows `link.notThisAccount` whenever `?student=` is not in the roster. The roster is `useShellQueries` with `.eq("is_active", true)` (`src/hooks/useShellQueries.ts:59,68`).
- **Why it matters.** A parent following an older link, or a statement link for a child who has left, is told the child is not theirs. That is untrue and alarming. The ledger lists the roster gap ("Family Tuition lists active children only"), but this wording is new in C1.
- **Fix.** Until the roster includes children with a bill, word the fallback neutrally ("This child's statement cannot be opened here") and do not claim ownership either way. Files: `Tuition.tsx`, `src/lib/copy/family.ts`.

---

## Verified as correct

- **Write tokens.** Comparing every `.insert/.update/.upsert/.delete/.rpc`, `functions.invoke`, `storage.from` and `files.upload/remove` token in `src`, base against head, only `.rpc` (+5), `functions.invoke` (+1) and `.delete(` (+28) moved. The new rpc/invoke lines are in other sessions' Lark and monitor files (`RecordedInClass.tsx` from 19659c4d, `useLarkLeftOutFiles.ts`). Every new `.delete(` is `URLSearchParams.delete` or `Set/Map.delete`.
- **Homework hand-in.** The `homework_submissions` upsert is identical column for column (`HomeworkSubmission.tsx:340-351`, base `:158-169`). The upload path is unchanged: `submissions/<hw>/<student>/<time>-<name>`. The early-bonus select and insert are the same; the toast now waits for `!bonusInsertError`. The send-time `get_student_homeworks` read is kept for `assignment_instructions`. Re-use of an already-uploaded file on retry is keyed on the same `File` object.
- **Grading save.** `homework_submissions.update` and `award_homework_points` are identical (`HomeworkGradingList.tsx:457-490` vs base `:295-328`). The early-bonus reversal is unchanged.
- **Register.** The `mark-attendance` call and its batch are untouched. The draft is storage only. `restoreDraft` restores a mark only for a child still in a SUCCESSFUL read whose server mark still equals the base, and never a proof-locked Absent/Excused; the `proof.map` effect re-applies the lock to marks restored early. Save is disabled while any save of that register from this tab is in flight (`saving = isPending || outcome.kind === "saving"`), so a retry cannot double-send. "Saved" is set only in `onSuccess`. Suite: 63 passed.
- **Payments** (RecordPayment, QuickPay, RecordedPaymentManager, SmartFamily, BatchFamily). Only display state was added beside the existing toasts. The keys are still `createPaymentKeyStore` (`recordPayment.ts:102-150`), keyed on child, month, kind and amount. "Duplicate = an earlier try was recorded" matches `settle`. Smart family payment still has no key (existing, already in the ledger).
- **Payroll.** PayrollMonthLock shows drift and offers Carry only when the period, `payroll_lines` and carried reads all succeeded (`driftReady`). Before, a failed `payroll_lines` read gave an empty list, so every person showed as moved by their whole pay. Close and Reopen need a known state. PayrollTab's `?month=` is restricted to the picker's six months, and the queries get the same value. No `formatVND` argument or sum changed in PayrollTab, TeacherPayroll or TeacherProfilePayroll.
- **Finance.** `?month=` is validated: `MONTH_RE`, 2000-01 up to two months ahead, and not before the earliest month (`FinanceTab.tsx`). CloseMonthDialog disables Close while either count is unknown. `snapshotFailed` is additive in `useFinanceOverview.ts`, and the figure definitions in `src/lib/copy/finance.ts` match the hook's sums (`useFinanceOverview.ts:130-167`).
- **Admin balances.** `admin_balances_to_check()` (`20261130110000`) is SECURITY DEFINER, STABLE, gated by `has_role(auth.uid(),'admin')`, with anon revoked. `mapBalanceRows` shows amounts as returned, in the server's order. Its links resolve: `/families/:id`, and `/students/:id?tab=tuition` and `?tab=attendance` are both in `STUDENT_TABS` (`StudentDetail.tsx:59`).
- **Redirects.** `?next=`: Auth and ClaimAccess pass on only `oauthReturnPath(...)` output (same-origin path; rejects `//`, backslash and control characters; `src/lib/oauth-return-path.ts`). `?from=`: `returnLink` accepts only the directory's own path plus a query, with no `//`, backslash or control character. Class `returnTo` is read from history state through `safeInternalHref`. I found no open redirect.
- **Family child selection.** `resolveChild` never shows a child outside the roster, shows nothing until the roster answers, and `answerIsFor` drops a late answer for another child or month (suite 15 cases). The header switch writes the address before the selection, in one batched handler, so there is no ping-pong with Tuition's sync effect.
- **"Attended" rule.** It matches the writers. `mark-attendance` always sets `marked_by: user.id` (`supabase/functions/mark-attendance/index.ts:238`). `auto-mark-attendance` seeds `marked_by: null` with no note (`index.ts:105`). Evidence writes put a note on the row (`20261123100000:538,765,787`). Columns exist (`types.ts:281-283`).
- **Moments.** GradeCelebration and LevelGate record "seen" as they show (same keys), and nothing awards from the browser.
- **Lesson workspace.** The "opened" mark is the same `useReport` rpc under the same condition (`visible && view !== "report"`, base `:183`). The body is now read once.
- **Video review** matches the child by `student_id`. Per-child speaking time appears only in staff files (`lessonWorkspace.ts`).
- **No case-only file pairs** at head (`git ls-tree` lower-cased: only `App.css` / `App.tsx`).
- **No existing suite was weakened.** `student-homework` and `family-learning-navigation` lock the new rules, `money-write-paths` only adds pins, and the reachability change loosens the check from "no `?date=`" to "only `?date=`".

## What I could not check

- Type-check, build and the full `run.mjs` regression. I relied on the lead's recorded runs.
- Any signed-in behaviour on the deploy, real RLS answers, or whether `admin_balances_to_check` matches the old browser figure on live data.
- Browser behaviour of history, Back and portals: the `?session=` push/Back pairs in GlobalCalendar and ClassCalendarEnhanced, the `navigate(-1)` inside `setTimeout`, and the Finance panels portalled out of a `hidden` container. Read only.
- The preview harness files (`preview/visual-ux/*`), beyond confirming that nothing in `src` imports them.
- The other sessions' Lark, monitor and recorder changes that arrived through the `origin/main` merges.
