# QA-ENGINEERING-3: independent engineering review of Aurelia corrective round C2 (checkpoint 6)

- **Range.** Base `a9920a2f` (checkpoint 5), head `800907af` (`Merge aurelia/c2-adm`), branch `aurelia/cont`. I reviewed `git diff a9920a2f..800907af -- src preview scripts`: 152 files, +6,589 / -1,823, from six merges (`c2-stu`, `c2-tch`, `c2-fam`, `c2-li-auth`, `c2-fin`, `c2-adm`) and the lead's commits. No file under `supabase/` changed in the range.
- **How.** Read-only. I used git read commands, Grep and Read, and ran seven pure suites directly. I did not run tsc, vite, `run.mjs`, servers, or anything that touches a database or the network. I wrote no file except this one.
- **Rule books.** `AGENTS.md` (root), `DESIGN_CONTRACT.md` s.6, `QA-ENGINEERING-2.md`, the ledger's "C2 checkpoint 6", and the builders' accounts in `status/C2-*.md`.

## Verdict

**Approved with changes requested at Minor level: 0 Blocker, 0 Major, 7 Minor.**

What the lead claims about the round's own code holds:

- **Writes and money.** Every insert, upsert, rpc, invoke and argument is the same as at base. Three handlers change how they handle an answer, and none of them changes the request:
  - the daily check-in raises a refused write;
  - batch record payment keeps the dialog open on a partial run;
  - month close offers Try again.
- **Payroll.** The new `paidAtClose` only renames a figure `calculate-payroll` already decided. `PayrollMonthLock` is still fed `live`.
- **Family child resolution.** It cannot show another family's child.
- **Previous review.** All nine QA-ENGINEERING-2 findings are fixed or mostly fixed.

The defects that remain are at the edges:

- Batch family payment treats a 400 as proof that nothing was written, but the edge function also answers 400 when it lost its own database answer.
- Payroll's new "any month" address also opens booking and closing to any month, and the ledger declares only the reading.
- The teacher home's grading count now spans every class the teacher ever taught, through a read that does not scale.
- The reset page fixes the account name at its first read.
- One write bug a builder raised (the check-in streak reset) was dropped from the open list. So were two other "Needs the lead" items.
- The full regression run is claimed but not recorded, although the round is live.

---

## Findings (most severe first)

### [Minor] Batch family payment: a 400 is said as "Not recorded", but smart-family-payment also answers 400 when its own database answer was lost

- **Evidence.**
  - `src/components/admin/BatchFamilyPaymentModal.tsx:391`:
    `outcome: (status !== null && status >= 400 && status < 500) || /Nothing (more )?was recorded/.test(message) ? "refused" : "unknown"`
  - The comment at `:385-389` gives the reason: "the one write is a single database call, so an error answer wrote nothing".
  - In `supabase/functions/smart-family-payment/index.ts:306-321`, any `recordError` from `supabase.rpc('record_family_payment', ...)` is rethrown with " Nothing was recorded." appended. The catch-all at `:345-350` returns it as **400**.
  - supabase-js also returns `{ error }` when the fetch to PostgREST fails, for example a connection dropped after the transaction committed. That error has no SQLSTATE `code`.
- **Why it matters.**
  - In that case the family's payment IS recorded. The dialog draws a red X, counts it under "Not recorded", sets no no-answer guard, and lets the admin send it again.
  - smart-family-payment takes no retry key (carried in the ledger). A second send records the family's money twice.
  - Before C2 the row said "Failed", which was ambiguous. It now says, wrongly, that nothing was written, on the one path the round set out to make safe (R5 Major 5).
  - Rare, but it is money.
- **Fix.**
  - In `smart-family-payment/index.ts`: when `recordError` has no `code` (transport, not a refusal), return 502 "No answer from the database: it may have been recorded" without "Nothing was recorded". Redeploy.
  - In `BatchFamilyPaymentModal.tsx`: classify as "refused" only 4xx answers that are not 400, or a 400 whose body has a refusal the function writes itself. Everything else is "unknown".
  - While there: the guard's sessionStorage values hold family names (`next.set(unconfirmedKey(...), r.familyName)`, `:411`) that are never read. Store `true`.

### [Minor] Payroll now offers Close and "Add to Expenditures" for any month from 2000-01 on, one click, and the ledger declares only the reading

- **Evidence.**
  - `src/components/admin/tabs/PayrollTab.tsx:87-91` (`readPayrollMonth`) accepts any month from 2000-01 to two months ahead. Finance's "Payroll for <Month>" (`FinanceSummary.tsx:140`) and the teacher profile (`TeacherProfilePayroll.tsx:84-90`) link to it for any month their pickers reach.
  - On that page, "Add to Expenditures" (`:380`) has no confirmation. It runs `expenditures.upsert(rows, { onConflict: "source_kind,source_key", ignoreDuplicates: false })` (`:180`) with today's figures for the month in the address.
  - `source_key` exists only since `20261021092000` (comment at `:170-174`). Payroll booked for an older month carries NULL keys, so booking it again adds a second set of payroll costs instead of updating the first.
  - `PayrollMonthLock`'s "Close <month>…" is offered for any open month with earnings.
  - QA-ENGINEERING-2 listed "PayrollTab's `?month=` is restricted to the picker's six months" as a verified safeguard. The ledger's line on writes says nothing about this.
- **Why it matters.** One click on a historic month can rewrite or duplicate booked payroll costs, and change that month's Net in Finance, months after the fact. Reading the month was the request (R5). Booking it was not.
- **Fix** (`PayrollTab.tsx`):
  - Keep reading any month.
  - Offer "Add to Expenditures" and Close only for this month and the five before it, or behind a confirmation that names the month and says how many payroll expenditure rows already sit on it (one read of `expenditures` by month and category).
  - Record the change under "Rules changed on purpose".

### [Minor] Teacher home "N to grade" now spans every class ever taught, through a read that does not scale

- **Evidence.**
  - `src/pages/TeacherDashboard.tsx:227-229` now takes `classIds` from `useGradingClassIds()`: every class the teacher ever had a session in (now paged, `HomeworkGradingClasses.tsx:42-55`). It was the active roster and cover classes.
  - The count still reads every non-video homework of those classes in one unpaged select (`:237-242`, capped at PostgREST's 1,000 rows). It then sends all their ids in a GET: `.in("homework_id", homeworkIds)` (`:251`), about 37 characters per id.
  - The list counts the same thing from `homework_submissions` with `.in("homeworks.class_id", classIds)` (`HomeworkGradingList.tsx:213-221`), which does not grow with history.
- **Why it matters.**
  - A teacher whose classes hold a few hundred homeworks over time gets a URL past the gateway's limit. The home then shows "Homework to grade: … could not be counted" on every visit.
  - Past 1,000 homeworks the count silently leaves out the rest. The home can then say "No homework waiting to be graded" with the "All graded" Seal (`:508`) while the list shows work waiting.
  - The round removed the "list may be incomplete" note (`classListIncomplete`) because the class read is now complete. This read is not.
- **Fix** (`TeacherDashboard.tsx`): count the way the list reads, with one head count:
  `from("homework_submissions").select("id, homeworks!inner(class_id, submission_type)", { count: "exact", head: true })`, then
  - `.in("homeworks.class_id", classIds)`
  - `.not("submitted_at", "is", null)`
  - `.or("grade.is.null,grade.eq.")`
  - `.or("submission_type.is.null,submission_type.neq.video", { referencedTable: "homeworks" })`

  Then add a case to `teacher-pages-c1.test.mjs` that pins the shape.

### [Minor] Reset page: the account named is fixed at the first read and does not follow a later change of session

- **Evidence.**
  - `src/pages/ResetPassword.tsx:77-82` sets `account` only on `PASSWORD_RECOVERY`.
  - `:88-92` sets it from `getSession()` only when it is still null: `setAccount((a) => a ?? data.session?.user?.email ?? null)`.
  - `SIGNED_IN`, `USER_UPDATED`, `TOKEN_REFRESHED` and `SIGNED_OUT` are ignored.
  - `handleSubmit` (`:129-131`) changes the password of whatever session the client holds at submit (`supabase.auth.updateUser`).
- **Why it matters.**
  - supabase-js shares one session across the browser's tabs.
  - Take a shared family phone. The parent opens the reset link and gets the form: "You are signed in as a@… The new password is for this account." The other parent then signs in in another tab.
  - The form still names a@…, while Save now changes b@…'s password. The round's fix (R5 Major 5) was to name the account the form changes.
- **Fix** (`ResetPassword.tsx`):
  - Set `account` from every auth event that carries a session.
  - On `SIGNED_OUT`, drop `ready` and show the expired state.
  - Or keep the user id read at load and, at submit, refuse with a sentence when `(await supabase.auth.getUser()).data.user?.id` differs.

### [Minor] Check-in: the round touched the code and left the known streak reset; the builder's flag is not carried anywhere

- **Evidence.**
  - `src/hooks/useLoginChallenge.ts:121-163`. When the `daily_login_rewards` insert is refused, as a duplicate when two visits overlap (two tabs, or Home and the homework page quickly), the code still reads the streak and upserts `current_streak: 1` over a real streak (`:149-158`). Only then does it throw `rewardError`.
  - C2-STU's builder reported this and asked for a go (`status/C2-STU.md:73`).
  - It is not in the ledger's "Open, carried to the owner" (line 181), not in `KNOWN_ISSUES.md` and not in `HANDOFF.md`.
  - `onError` also refreshes `login-streak` but not `student-total-points`. When the reward went in and the streak write failed, the child's points stay stale.
- **Why it matters.** A child's streak is the reward the student home is built around, and it can silently drop to 1 on a day the child did check in. The round changed exactly this function, but under DESIGN_CONTRACT s.6.1 the write order could not change without a ruling, and the ruling was never asked for.
- **Fix.**
  - Carry it to the owner.
  - With a go: in `useLoginChallenge.ts`, return `{ alreadyClaimed: true }` on a 23505 from the reward insert before the streak upsert, or stop before the streak write on any `rewardError`.
  - Also invalidate `student-total-points` in `onError`.

### [Minor] The full regression run is claimed but not recorded, and the round is live

- **Evidence.**
  - The ledger's command table (line 178) says `node scripts/pgtest/run.mjs (full) | 800907af | running; result in TEST_MATRIX.md`.
  - `TEST_MATRIX.md` has no entry after `8af2d61e` (C1 checkpoint 3). Its last commit is `8cb9002d`.
  - `node scripts/run-bun-tests.mjs` was recorded at `4a3b7027`, before the C2-LI-AUTH, C2-FIN and C2-ADM merges.
  - The ledger says the round is deployed (immutable deployment, source `800907a`).
  - AGENTS.md: "Run `node scripts/pgtest/run.mjs` after touching any of it" (payroll). `src/lib/payrollRows.ts` changed in this round.
- **Why it matters.**
  - The suites I could run pass (below).
  - `run.mjs` also holds the app type-check assertion, the edge-function type-check, the mirror pairs and the suites that run real migrations. None of these is recorded for the code that is live.
- **Fix.** Run `run.mjs` and the bun suites on `800907af` (or the current main) and record the counts in `TEST_MATRIX.md`. Until then the ledger line should say "not run".

### [Minor] Three "Needs the lead" items with consequences were dropped from the open list

- **Evidence.**
  - `status/C2-FIN.md` "Needs the lead 2": `useFinanceOverview.ts:242-245` calls a month closed when the snapshot count is at least the count of PRICED live rows. A month whose closing copy lacks a child who could not be priced therefore reads "Closed" and shows the copy's figures. C2's own partial close (CloseMonthDialog) now reaches this state from the dialog. The Summary names the child and withholds Net, but the header and the figures still say Closed.
  - `status/C2-TCH.md` "Needs the lead 4": a person with a `teachers` row is never read as a TA. Their assisted classes are in neither the list nor the home count.
  - `status/C2-TCH.md` "Needs the lead 5": the register's save outcome is kept per tab, not per user.
  - None of the three is in the ledger's line 181, `KNOWN_ISSUES.md` or `HANDOFF.md`.
- **Why it matters.** The first decides whether a month that is missing a frozen record is presented as closed. AGENTS.md says such a gap is permanent ("the frozen record is what audits read years later").
- **Fix.**
  - Add the three to "Open, carried to the owner" and to `KNOWN_ISSUES.md`.
  - For the first, compare with `enrolledIds.length` in `useFinanceOverview.ts`, as the builder proposed, after the owner's ruling. It changes which figures the Summary shows.

---

## QA-ENGINEERING-2 finding -> state

| QA-ENGINEERING-2 finding | State at `800907af` |
|---|---|
| **Major** "Do it alone": a second press after "Something changed" went through with unseen figures | **Fixed** (`acb94164`, in checkpoint 5; untouched in C2). The token is captured when the confirmation opens (`ApprovalInbox.tsx:276`, `setReleaseToken(look?.token)`), sent from that capture (`:328`), and a stale refusal closes the dialog (`:330-335`). |
| Minor: homework draft written again after a hand-in with a photo | **Fixed.** `useHomeworkDraft`'s `sent` ref (`homeworkDraft.ts:217-240`): no flush writes the sent text and photo back until the child edits. `student-homework` suite 49/49. |
| Minor: drafts on shared devices (no expiry, not cleared on sign-out, register not tied to a person) | **Mostly fixed.** The homework draft expires after 14 days and `pruneDrafts` runs after a good list read (`StudentAssignments.tsx:128-131`). The register draft is `v2:<user>:<session>`, `parseDraft` refuses another user's, and v1 keys are removed (`registerDraft.ts`). Still not done: nothing clears either kind on sign-out, and the save-outcome memory is per tab (C2-TCH item 5). |
| Minor: family register downloaded staff `attendance.notes` | **Fixed.** `ATT_COLUMNS` no longer names `notes`. Seeds are found by a second read that filters `notes is null` and selects only the lesson (`FamilyDashboard.tsx:259-262`, `:281-291`, `:353-364`). A failed seed read reports the register as not read. |
| Minor: home "N to grade" differed from the list | **Fixed in rule:** same classes, video left out on both (`HomeworkGradingClasses.tsx`, `HomeworkGradingList.tsx:251-253`). **New residual:** the home's read does not scale (finding 3). |
| Minor: two write paths changed when or what they write, undeclared | **Fixed** (declared in the ledger, line 153). |
| Minor: LedgerBalanceInspector late answer under another student | **Fixed.** Answers are kept only for the student and account still selected, and accounts, entries and Reverse are drawn only for what was read for them (`LedgerBalanceInspector.tsx:80-183`, `:359-406`). |
| Minor: children's names in addresses and `?from=` | **Fixed.** The directory search lives in sessionStorage and history state (`useDirectoryParams.ts`, `returnPath.ts`). Profiles open the plain address. Old `?q=` and `?from=` are read once and removed with replace (`useProfileReturn.ts`). The grading list's search is component state, and an old `?q=` is removed (`HomeworkGradingList.tsx:146-160`). The remaining `q=` writers are class names (`ClassesList`, `TeacherClassReports`) or a function body (`ActivityTab`). |
| Minor: Tuition called a family's own child who left "not on this account" | **Fixed.** `link.notShown` / `link.notShownNone` (`copy/family.ts`) say what the page lists and who is shown, true for both cases. |

## Verified as correct

- **Write tokens.** Grepping every changed line for `.insert/.update/.upsert/.delete/.rpc`, `functions.invoke`, `storage.from`, `files.*` and `mutate*` finds only:
  - CloseMonthDialog's `runClose`, the same `mutateAsync`;
  - the register's `saveAllMutation.mutateAsync(attendance)`, now reading its return value;
  - `URLSearchParams` / `Set` / `Map` deletes.

  No request, argument or key changed.
- **Batch record payment** (`BatchPaymentDialog.tsx:174-201`).
  - Saved rows and "identical to an earlier no-answer try" rows leave the form; conflicts, refusals and no-answers keep their amounts.
  - A resend goes through `paymentKeys.keyFor(attempt)`: the same key while `pending`, and `settle` keeps a duplicate's key (`recordPayment.ts:132-150`).
  - `expectedRecorded` comes from `items`, which `setQueryData` and the refetch refresh.
- **Batch family payment.**
  - The guard is a `disabled` and an explanation only. The body sent is unchanged.
  - 429, 401 and every refusal before the rpc are real "nothing written" cases. The only exception is the transport case in finding 1.
- **Month close** (`CloseMonthDialog.tsx`, `snapshot-monthly-finance/index.ts:151-210`).
  - Try again is the same mutation.
  - A failed student `continue`s before the supersede, so in a re-close the old copy stays, as the panel says.
  - A plain retry is skipped server-side for students who already have a copy.
  - `["monthly-snapshots", month]` is invalidated, so the counts follow.
- **`paidAtClose`** (`payrollRows.ts:204-210`).
  - It is `num(row.totalAmountActual)` only when `live` or `liveTotalAmountActual` is present. `calculate-payroll` sets both only when the period is locked and the person has a line (`calculate-payroll/index.ts:1104-1119`), so it is the frozen `payroll_lines` total.
  - No pricing and no new query. `totalEarned` still comes from `live`, so `PayrollMonthLock`'s drift check is unchanged.
  - The screen's "Paid at the close" total is the sum of the lines, and its hint names the people with no line, which is exactly the gap to `grandTotalActual` (Finance's Teacher Salary).
  - `payroll-rows` suite: 79/79, including the closed-month, old-deploy and zero-line cases.
- **Family child resolution** (`childSelection.ts`, `useFamilyRoster.ts`).
  - When the roster read fails, a child is named only from THIS login's last complete answer. That answer is held in memory (not persisted; no query persister exists) under `["shell", "students-confirmed", <userId>]`.
  - `clearShellCache` removes it on `SIGNED_OUT` and when there is no user (`ProfilePicker.tsx:39-41,84-87`, `ProfileSwitcher.tsx`). Another login's key differs.
  - A link naming a child that answer does not list gives `unconfirmed`. A stored choice (localStorage) counts only if it is in that answer.
  - No tuition or report read starts until the child has a name (`Tuition.tsx` `studentId = childName ? shownId : undefined`; `StudentLessonReports.tsx` `familyChildId`).
  - I found no path that shows another family's child, or a child from before a sign-out. `family-child-switch` suite: 21 cases pass.
- **Family register.** No note text is selected anywhere in a family read (`grep notes` over the family and student pages). Blank-string notes now count as marks, which the file's comment declares.
- **Register draft v2.** Keyed and checked by user. Written only when someone is signed in. The proof lock is re-applied to restored marks. "Kept from earlier" is said only on the first read for the right person. `register-draft` suite: 91/91.
- **Homework history.**
  - `?homework=` drives the open sheet from the URL and list, in the same render.
  - `FROM_HOME` lives in history state, so "Back to Home" appears only for a child who came from Home.
  - The grade moment is held while the sheet is open. It mounts already held when a `?homework=` link opens the sheet, because `useState(paused)` sees the derived selection on its first render.
- **Lesson audio** (`useLessonAudio.ts`).
  - A callback ref keeps the element in state, and listeners are bound and removed per element.
  - The player's own pauses set the status before `pause()`, so their `pause` events change nothing.
  - Part switches are told apart by `inFlight === token`. Seeks, cues and pauses advance the token, so a late download never plays.
  - `playFrom` resumes or reloads correctly after the last part ends.
  - `RecordingPanel` is the only consumer of `ref`. The preview page uses the hook, not a RefObject.
- **Reset page.** A provider error in the hash or query now wins over any session, so an existing session never turns a failed link into a form. No new auth call is made.
- **Regressions.**
  - Removed exports have no remaining callers: `unpaidWords` is pinned absent by `admin-balances`; `isChangedDirectory`; the old `returnLink` / `profileHref` signatures.
  - The preview's `c1tchday.ts` uses the new `draftKey(user, session)`.
  - No case-only path pairs at `800907af` (lower-cased `git ls-tree`).
  - Four new files, none renamed or deleted.
- **Suites I ran on this tree.** All pass:

  | Suite | Result |
  |---|---|
  | `payroll-rows` | 79 |
  | `admin-balances` | 60 |
  | `register-draft` | 91 |
  | `family-child-switch` | 21 cases |
  | `student-homework` | 49 |
  | `teacher-pages-c1` | 72 |
  | `money-write-paths` | 20 |

## What I could not check

- Type-check, build, `run.mjs` and the bun suites (see finding 6). I relied on the lead's `tsc` record.
- Live data:
  - how many homeworks the longest-serving teacher's classes hold, which decides whether finding 3 bites now;
  - whether payroll for months before `20261021092000` was booked through the app, which decides finding 2's blast radius;
  - the gateway's URL limit.
- Browser behaviour I can only read:
  - the media element's event order across devices (headset pause, iOS lock screen);
  - Radix focus on `onOpenAutoFocus`;
  - `history.back()` from the monitor reader;
  - the cross-tab session swap described in finding 4.
- `preview/visual-ux/*` beyond the files that import changed modules. `tsconfig.app.json` includes `src` only, so the preview is not type-checked.
- Other sessions' Lark, monitor and recorder files.
