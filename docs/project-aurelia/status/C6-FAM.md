Where I am / next step: every R9-FAMILY item that lives in family files is done and committed on `aurelia/c6-fam` (Major 1, Minors 1-8, the capturable states), reviewed (code-review medium, all six findings fixed). `family-child-switch.test.mjs` passes (41 cases), `month-roster`, `family-learning-navigation`, `lesson-monitor-view`, `navigation-reachability` pass (section 4). Nothing was type-checked, built or rendered here (rules of the round). Next: the lead integrates, runs the app type check (`node scripts/pgtest/run.mjs`) and renders the c6fam URLs below at 390 and 1280 px from the top. Major 2 (the bottom bar's "Class reports" label) is the lead's: lines in section 5.

# C6 FAM: the family portal, corrective round 6 (R9-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Major 1** the home tells an all-left family "No children are linked" and offers no way to their bills | With nobody studying now the home asks Tuition's own question (`useLeftChildren` with `monthsOffered(currentMonth)`, the same cache entry Tuition reads) for the logins Tuition asks for (`asksLeftChildren`: a family login, and, as on Tuition since R8 Minor 9, a login whose role could not be read once the sign-in settled; the review of this round found the two pages would otherwise answer such a login differently) and decides with Tuition's own rule (`emptyRosterState`): pending -> the portrait skeleton; allLeft -> "The children on this account have left the school" (one child: "{name} has left the school"), "Their bills from the last twelve months are on the Tuition page." and ONE link "See their bills · Xem hóa đơn của các con" to `/tuition` (one child: "See {name}'s bills" to `/tuition?student=<id>`, `leftBillsPath`); allLeftNoBills -> the office sentence (Minor 1); unchecked -> "We could not check this account's children just now ..." with Try again; noChildren -> today's empty state. The decision and Tuition's `soleLeftId` / `allLeft` now live in `childSelection.ts` (`leftReadOf`, `emptyRosterState`, `soleLeftChild`, `saysAllLeft`, `leftPartView`, `leftBillsPath`) and are tested. | `FamilyDashboard.tsx`, `childSelection.ts`, `AllLeftStates.tsx` (new), `Tuition.tsx`, `copy/family.ts`, `family-child-switch.test.mjs` |
| **Minor 1** Tuition says "No children are linked" when the left children have no bill with money in twelve months | "Is anyone linked" counts every child who has left that the read returned (`leftOnRecord` = `students.length`), not only those with such a bill. New state `allLeftNoBills`: "The children on this account have left the school" (one child: "{name} has left the school") / "There is no bill from the last twelve months here. For an older bill, ask the school office." Same component on Tuition and the home. Tested with `students: [huy], bills: []` and with an empty bill. | `childSelection.ts`, `AllLeftStates.tsx`, `Tuition.tsx`, `copy/family.ts` |
| **Minor 2** one failed read, two failure notes and two Try again buttons | `leftPartView`: the part's failure note is not drawn when the body already says it could not check (`bodySaysUnchecked`). One note, one Try again. Tested. | `childSelection.ts`, `Tuition.tsx` |
| **Minor 3** "See the list" hides the heading under the sticky header, focus stays on the link | The part has `scroll-mt-20 md:scroll-mt-44` (header about 61 px on a phone, about 146 px from md); after the jump focus moves to the part's heading (`tabIndex=-1`, as `goToPageTop` does for the h1). Modified clicks keep the browser's own behaviour. | `tuition/LeftChildren.tsx` |
| **Minor 4** the no-bill month names the child four times | The title is "No lessons in {month}, so there is no bill · Không có buổi học nào trong tháng {month}, nên không có hóa đơn"; the heading names the child. | `copy/familyTuition.ts`, `Tuition.tsx` |
| **Minor 5** the all-left page keeps a month picker that changes nothing | The picker is drawn only when a child is shown (`studentId`): not on the all-left page, nor while several children wait to be chosen above, nor when no child can be named (a month there changes nothing on screen). While the page cannot tell yet (the list of children, or with nobody studying now the read of children who have left, is still out) its place is held by a skeleton of its size, so the name does not move down when the picker arrives. | `Tuition.tsx` |
| **Minor 6** the lesson list's state words do not form a column | The date sits in a cell of at least `6.5em` (`whitespace-nowrap`, `tabular-nums`; em so the young scale's 18 px body still fits), so the badges start at one x; they wrap under the date only when the row cannot hold them. | `Tuition.tsx` |
| **Minor 7** 200 % zoom: no money in the first screen | The lead is ONE line ("Tuition statement" with "· Bảng kê học phí" after it in caption size; `TuitionBi inline`). `LeftOwingNote` is now one link with one short line per language ("Lê Gia Huy, who has left: a bill is still to pay" / "Lê Gia Huy, con đã nghỉ học: còn hóa đơn phải đóng" ›) instead of a sentence in each language and a 44 px link under them: about two lines above the figure instead of four plus 44 px. Not re-shot at 640 px here. | `Tuition.tsx`, `tuition/TuitionCopy.tsx`, `tuition/LeftChildren.tsx`, `copy/family.ts` |
| **Minor 8** render-time ref write | The age-line hold is state set from an effect (`holdReserve`); it only ever turns on, as before. | `FamilyDashboard.tsx` |
| Minor 8 `soleLeftId` / `allLeft` untested | Moved into `childSelection.ts` (`soleLeftChild`, `saysAllLeft`) and tested, with `leftReadOf` (the left read's state, built the same way on both pages). | `childSelection.ts`, test |
| Minor 8 the points picker's words in the tuition copy file | `period.*` moved to `copy/family.ts`; `PeriodPicker.tsx` reads `familyCopy`. Same words. | `copy/family.ts`, `copy/familyTuition.ts`, `leaderboard/PeriodPicker.tsx` |
| Minor 8 `left.owingMany` Vietnamese counted bills | Replaced by `left.owingLineMany`: "{n} children who have left: bills are still to pay" / "{n} con đã nghỉ học: còn hóa đơn phải đóng" ({n} children in both). | `copy/family.ts` |
| Minor 8 "See the bill" names no child | The link's own text is the line that names the child (one child) or the count (several), so a screen reader's list of links says whose bill. | `tuition/LeftChildren.tsx` |
| Minor 8 the all-left part lists the child on screen as a link to itself | `leftPartView`: the part is left out when it would list ONLY the child shown (the heading and its "has left" line say it). Tested. | `childSelection.ts`, `Tuition.tsx` |
| Minor 8 preview | New `c6fam.ts`: the all-left states from the top (never scrolled), `LeftOwingNote` in place, the home with no child studying now (every state), the header switcher's failed state for a family, dark mode by `&theme=dark`. | `preview/visual-ux/screens/c6fam.ts`, `screens/index.ts` (one line + import) |
| Not mine | **Major 2** (bottom bar label): lead's files, lines in section 5. Header on three lines, Install 36 px, the assistant over figures, English browser tab titles, the reports lead "Daily class reports", next lesson on the home, `weekSentence` test, the picker's month list in Vietnamese: unchanged (shell / student portal / not in this brief). | - |

## 2. Reads, writes, money

No rpc, write, calculation, permission, migration or edge function changed. The home makes the SAME three reads Tuition already makes for children who have left (`families` -> `students is_active = false` -> `invoices` of those children, months in Tuition's twelve-month window), as the caller, and only when the family login's home lists nobody studying now; a family with a child at the school makes no new request. No amount is shown on the home: the link goes to Tuition, whose figures are calculate-tuition's. `leftChildrenWithBills` and `billShownInMonth` are the same rules as on Tuition.

## 3. Capturable states (port 8091, `visual-ux-preview`; 390 and 1280 px; from the TOP, no `&at=`)

All URLs are `http://localhost:8091/?screen=...`. `c6fam-*` never scroll. Add `&theme=dark` to any of them for dark mode.

| State | URL |
|---|---|
| Home, every child has left, three with bills: sentence + "See their bills" | `c6fam-home&current=none` |
| Home, one child has left: "Lê Gia Huy has left the school", "See Lê Gia Huy's bills" (-> `/tuition?student=kid-left`) | `c6fam-home&current=none&left=owing` |
| Home, left but no bill in twelve months: the office sentence | `c6fam-home&current=none&left=nobills` |
| Home, nobody linked at all: "No children are linked" (today's state, unchanged) | `c6fam-home&current=none&left=nobody` |
| Home, the read of children who have left failed: "could not check", Try again | `c6fam-home&current=none&left=fail` |
| Home, that read still out: the portrait skeleton | `c6fam-home&current=none&left=pending` |
| Home as usual (two children) | `c6fam-home` |
| Tuition, all left, three bills: title, sentence, list, no month picker | `c6fam-tuition&current=none` |
| Tuition, all left, one bill: his statement opens directly, no part repeating him below | `c6fam-tuition&current=none&left=owing` |
| Tuition, all left, no bill in twelve months | `c6fam-tuition&current=none&left=nobills` |
| Tuition, nobody linked | `c6fam-tuition&current=none&left=nobody` |
| Tuition, all left, the read failed: ONE note, ONE Try again | `c6fam-tuition&current=none&left=fail&known=1` |
| Tuition, all left, the read still out: skeleton | `c6fam-tuition&current=none&left=pending` |
| `LeftOwingNote` in place under Khôi's name (one link naming Huy) | `c6fam-tuition&left=owing` (or the default `c6fam-tuition`) |
| A left child's month with no bill: "No lessons in ..., so there is no bill" | `c6fam-tuition&link=left&nobill=1` |
| The lesson list's state column | `c5fam-tuition&at=lessons` (scrolled to the list on purpose) |
| "See the list" target with several owing (needs a click; the part's heading lands under the header) | `c6fam-tuition` with two owing is not in the fixture; the scroll margin is in code (`LeftChildren.tsx` `ANCHORED`) |
| The header switcher's failed state for a family, on Homework | `c6fam-homework&roster=fail` |

## 4. Checks run here

- `node scripts/pgtest/family-child-switch.test.mjs`: 41 cases pass (7 new: `asksLeftChildren`, `leftReadOf`, `allLeftNoBills`, `soleLeftChild`, `saysAllLeft`, `leftPartView`, `leftBillsPath`).
- `node scripts/pgtest/family-learning-navigation.test.mjs`: pass.
- `node scripts/pgtest/month-roster.test.mjs`: 42 passed, 0 failed.
- `lesson-monitor-view.test.mjs` (reads `FamilyDashboard.tsx`): 48 passed; `navigation-reachability.test.mjs` (names `Tuition.tsx`): 113 passed.
- `code-review` (medium) on `641466b6..HEAD`: six findings, all fixed (one rule for who is asked, the picker's place while the left read is out, Check again asks both reads on both pages, the owing line keeps `role="note"`, the heading's `tabindex` removed on blur, the one-child sentence).
- Not run (rules of the round): `tsc`, vite, bun, `run.mjs`. `scripts/familyDashboardBatch.test.ts` (bun) reads the untouched `fetchChildren` region of `FamilyDashboard.tsx`.

## 5. Needs the lead

- **Major 2 (lead-only files).** Give the phone bar its own short label and keep the long name elsewhere:
  - `src/lib/copy/navigation.ts`, after line 16 (`family.reports`): `"family.reports.bar": { en: "Reports", vi: "Báo cáo", draft: true },`
  - `src/lib/navSections.ts`, `FamilyNavItem` (line ~299): add `/** The phone bar's own short label, when the full name would wrap there (DESIGN_SYSTEM s.15). */ barCopy?: NavCopyKey;` and on the reports entry (line 312) `barCopy: "family.reports.bar"`.
  - `src/components/family/FamilyNav.tsx`, the phone bar's link (line ~252): `<NavText k={item.barCopy ?? item.copy} />`; and in the two bar class strings (lines ~245 and ~265) `justify-start` instead of `justify-center`, so a label that ever wraps cannot lift its icon above its neighbours'. The desktop row, the header (`familyTitle.ts`), the More sheet and the browser tab keep "Class reports · Báo cáo buổi học".
- Run the app type check and render the c6fam URLs; nothing was type-checked or rendered here.
- New Vietnamese drafts (`draft: true`) for a reader: "{name}, con đã nghỉ học: còn hóa đơn phải đóng", "{n} con đã nghỉ học: còn hóa đơn phải đóng", "Các con trong tài khoản này đã nghỉ học", "{name} đã nghỉ học tại trung tâm", "Không có hóa đơn nào trong 12 tháng qua ở đây. Nếu cần hóa đơn cũ hơn, vui lòng hỏi văn phòng trung tâm.", "Hóa đơn của các con / của con trong 12 tháng qua ở trang Học phí.", "Xem hóa đơn của các con", "Xem hóa đơn của {name}", "Không có buổi học nào trong tháng {month}, nên không có hóa đơn".
- Removed keys (no reader left): `left.owingOne`, `left.owingMany`, `left.seeBill`, `left.seeList` (family.ts), `period.*` (familyTuition.ts, moved to family.ts).
