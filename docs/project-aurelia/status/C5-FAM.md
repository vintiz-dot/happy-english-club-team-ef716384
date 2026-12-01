Where I am / next step: every item of the C5 FAM brief that lives in family files is done and committed on `aurelia/c5-fam` (R8 Major 1, FM2 part c, the R8 Minors, the capturable states). `family-child-switch.test.mjs` passes (34 cases). Nothing was type-checked, built or rendered here (rules of the round). Next: the lead runs the app type check, then renders the c5fam URLs below at 390 and 1280 px; Install control and the assistant button are the lead's.

# C5 FAM: the family portal, corrective round 5 (R8-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Major 1** all children have left: "No children are linked" above a bill still to pay | `emptyRosterState` (pure, tested): "noChildren" only when the left read answered with nobody (or was never asked); "allLeft" says "The children on this account have left the school. Their bills are below. / Các con trong tài khoản này đã nghỉ học. Hóa đơn của các con ở bên dưới." and the list of their bills leads the page; ONE left child opens its bill directly (no address needed); "pending" shows the page skeleton (never a guess); a failed left read says it could not check, with Try again, never "no children are linked". Not said twice when the single left child is already on screen under its own "has left" line. | `Tuition.tsx`, `childSelection.ts`, `copy/family.ts` |
| **FM2 part (c)** the left child's "Still to pay" near the figure | `LeftOwingNote` under the name: "A bill for {name}, who has left, is still to pay. / Hóa đơn của {name}, con đã nghỉ học, vẫn còn phải đóng." with "See the bill" (opens that child's bill), or for several "Bills for {n} children ... See the list" (scrolls to `#left-children`). From the NEWEST bill's carry (`owing`), no amount. | `tuition/LeftChildren.tsx`, `Tuition.tsx` |
| Minor 1 opening a left child moves the page to the old month | The row links the child only (`leftChildSearch` drops `month`); the page opens a left child on its newest money month (`leftChildMonth`, tested). Tabs back to a current child land on the current month. A month the parent picks while on a left child is written to the address. | `LeftChildren.tsx`, `Tuition.tsx`, `childSelection.ts` |
| Minor 2 a left child's month with no bill offers a download | When calculate-tuition answers `noBill` (read through `useStudentMonthFinance` as an optional `noBill`), the page says "{name} had no lessons in {month}, so there is no bill / ... nên không có hóa đơn" and offers no download; the `openEarlier` / credit lines stay. | `Tuition.tsx`, `hooks/useStudentMonthFinance.ts` (one optional field), `copy/familyTuition.ts` |
| Minor 3 left child's brass underline floating | `li` is `flex` and the link `self-stretch`, so the rule sits on the row's line; a left child's tab has a second line "Has left · Đã nghỉ học" in place of the age. | `SiblingLinks.tsx` |
| Minor 4 "Download invoice" toasts English only | Toasts, dialog buttons and the failure are bilingual for Tuition (`bilingual` prop); the failure is a plain sentence ("The bill could not be made just now"), never the raw error. Staff screens keep their English and their error text. All strings in `copy/familyTuition.ts` (`draft: true`). | `InvoiceDownloadButton.tsx`, `copy/familyTuition.ts` |
| Minor 5 200 % zoom shows the month twice | The line above the name no longer says the month ("Tuition statement · Bảng kê học phí"); the month picker and the statement's own titles say it, and the h1 keeps it for a screen reader. | `Tuition.tsx`, `copy/familyTuition.ts` |
| Minor 6 age line on the home while the roster loads | Once the age line's place has been held it stays held for the visit, so the tabs never shrink by a line when the roster answers with no date of birth. | `FamilyDashboard.tsx` |
| Minor 5 (R8) the left part's failure note for every family | Said only to a login for which this session already found a child who left (`leftKnownFor`, memory, ids only); otherwise silent. "so nothing is said about them" dropped. | `useLeftChildren.ts`, `Tuition.tsx`, `copy/family.ts` |
| Minor 6 (R8) bilingual outside the copy files | PeriodPicker's Vietnamese and labels moved to `copy/familyTuition.ts` (`draft: true`); "All time" is "Tất cả" (was "Mọi lúc"). The picker's month list stays English (the month names come from the engine; not changed). | `PeriodPicker.tsx` |
| Minor 7 (R8) two names for the class reports | The family menu and header say "Class reports · Báo cáo buổi học" (was "Reports"), the same as the browser tab. The lead still says "Daily class reports" (`studentLessons.ts` is also the student portal's: not changed). | `copy/navigation.ts` |
| Minor 9 (R8) | Left read for a login whose role could not be read follows the family rule (`role === null` once auth settled); the reports description has `text-pretty` (the "đây." widow); `RetryNote`'s `role="status"` is on the words only, not around the button. | `Tuition.tsx`, `ChildPageStates.tsx` |
| Not done | Install control and the assistant button over figures (lead). Header on two lines (shell). Browser tab titles stay English (`Layout.tsx`, shared). Reports lead name (student portal's copy). Picker's month list in Vietnamese. | - |

## 2. Reads, writes, money

No rpc, write, calculation, permission or edge function changed. One optional field (`noBill`) is passed through from calculate-tuition's answer, as given. Every figure is still calculate-tuition's through `formatVND`; the left child's "still to pay" is the same trigger-kept `carry_out_debt` of the newest bill as before, shown as words only.

## 3. Capturable states (port 8091, `visual-ux-preview`; 390 and 1280 px)

New screens file `preview/visual-ux/screens/c5fam.ts`, registered by one line in `screens/index.ts`. `c4fam.ts` is fixed (failnow, no-bill answers, all-left). All URLs are `http://localhost:8091/?screen=...`. The page is scrolled to the state once it is drawn (and again 0.5 s later), so the state is in the first screen; `&at=left|lessons|bill` chooses the part, and without it the flags choose (`&left=` / `&current=none` -> the left part, `&marks=` / `&free=1` -> the lesson list).

| State | URL |
|---|---|
| The left part with three rows (owing, nothing left, could not be checked) | `c5fam-tuition&at=left` |
| Left part, one child only | `c5fam-tuition&left=owing` / `&left=clear` / `&left=unknown` (+ the line "A bill for Lê Gia Huy ... is still to pay" under Khôi's name for owing) |
| Several left children owing | default `c5fam-tuition` (Huy owes: one line, "See the bill") |
| Left child's own month WITH its bill | `c5fam-tuition&link=left` (no month in the address; also `&link=left&left=clear` = Hà) |
| Left child's month with no bill | `c5fam-tuition&link=left&nobill=1` |
| Every child has left, three bills | `c5fam-tuition&current=none` |
| Every child has left, one bill (opens directly) | `c5fam-tuition&current=none&left=owing` |
| All left, the read failed | `c5fam-tuition&current=none&left=fail&known=1` (never "No children are linked") |
| Failed left part under Khôi's statement | `c5fam-tuition&left=fail&known=1` (without `&known=1` it is silent, by design) |
| Lesson list | `c5fam-tuition&at=lessons` ; `&marks=fail` ; `&marks=pending` ; `&free=1` ; `&free=1&marks=fail` |
| The figure | `c5fam-tuition&at=bill` ; two owing: `&bill=due&bill2=overdue` |
| Roster failed after load (RetryNote on the page) | `c5fam-reports&roster=failnow` (the cache entry is set to the failed answer 0.6 s after load; the switcher's failed state is not drawn on this page by design: use `student-homework&roster=failafter`, `family-reports` flags) |
| Family home (the id `family-home` does not exist) | `c5fam-home` = `family-portrait` at `/family/dashboard` (`&kids=1`, `&alike=1`, `&long=1`) |

Why failnow never showed: invalidating the shell root made FamilyNav's own loader run `loadMyStudents`, which deletes an incomplete answer from the cache, so the page's roster flickered between pending and failed and settled on neither. The fixture now writes the failed answer into the cache directly and leaves the shell alone.

## 4. Needs the lead

- Run the app type check (`node scripts/pgtest/run.mjs`) and render the c5fam URLs: nothing was type-checked or rendered here.
- Vietnamese drafts (`draft: true`) need a reader: "Đã nghỉ học" (tab note), "Còn phải đóng" (carried), "Hóa đơn của {name}, con đã nghỉ học, vẫn còn phải đóng", "Bảng kê học phí", "không có hóa đơn", "Tất cả", "Chưa tạo được hóa đơn".
- `useStudentMonthFinance.ts` (shared with admin) gained one optional field, `noBill`. `copy/navigation.ts` changed one family key.
