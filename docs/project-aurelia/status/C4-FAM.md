Where I am / next step: every R7-FAMILY finding that lives in family files is done and committed on `aurelia/c4-fam` (FM1, FM2, both R6 leftovers, header titles, Download invoice, PeriodPicker, the preview states). `family-child-switch.test.mjs` passes (31 cases). Nothing was type-checked, built or rendered here (rules of the round). Next: the lead runs the app type check, the code review fixes below are applied, then renders the c4fam URLs at 390 and 1280 px.

# C4 FAM: the family portal, corrective round 4 (R7-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Major FM1** "Viewing:" named another child over a left child's bill | `useViewingName` returns null where `drawsOwnChildControl(pathname, role)` (home, Tuition, a family's reports): a route rule, not a page special case. Hides it in the md+ row and in the phone More sheet (its switch hint too). | `family/FamilyNav.tsx` |
| **Major FM2** "Children who have left" said a bill "still holds a charge" | Neutral title line in both languages ("Their bills from the last twelve months." / "Hóa đơn của các con trong 12 tháng qua."), same in the "Why?" sentence. Each child now says "Still to pay · Còn phải đóng" (warn badge, with its word) or "Nothing left to pay · Đã đóng đủ" (neutral), from the NEWEST bill's trigger-maintained `carry_out_debt` (read with the bills, never computed; no amount shown). A bill whose column is not readable says "Could not be checked just now · Chưa kiểm tra được". Children with something to pay come first. A failed read shows the part with "We could not check ... Try again", never "nothing". `carry_out_debt` is one extra column on the existing invoices read: no new request, no rpc. | `family/childSelection.ts` (`LeftChild.owing`, `owingFromCarry`), `tuition/useLeftChildren.ts`, `tuition/LeftChildren.tsx`, `pages/Tuition.tsx`, `lib/copy/family.ts` |
| R6 leftover: "Held" in Vietnamese | **"Đã diễn ra"** ("took place"): it states that the lesson happened and says nothing about the child, so it cannot be read as "(the child) studied/attended" like "Đã học". It is also the word the home already uses (`att.unmarkedMany`), so the two pages agree. The marks-unchecked note follows. | `lib/copy/familyTuition.ts` |
| R6 leftover: a free place's lessons said the marks "could not be checked" | `lessonsToCheck`, `lessonsOf`, `sentAsPresent` take state `free` as well as `billed` (`taught()`), so a free lesson's mark is read and worded like any other; the note appears only when a read really failed. Prices untouched. | `family/tuitionLessonMarks.ts` |
| Header titles English only | The family header (`Layout.tsx`, family/student branch, sm+) says the page's name in both languages with the SAME words as the menu (`familyShellTitle`, from `FAMILY_NAV` + `navCopy`): the reports page is "Reports / Báo cáo" in the header and the menu (it was "Class reports"). Only for role family; null (the old English title) for a page outside the menu. | NEW `family/familyTitle.ts`, `components/Layout.tsx` (one line + one import: shared file, lead please look) |
| "Download Invoice" | "Download invoice · Tải hóa đơn" and the dialog's Print / Close, bilingual, through an optional `bilingual` prop only Tuition passes (staff screens unchanged). | `invoice/InvoiceDownloadButton.tsx`, `pages/Tuition.tsx` |
| PeriodPicker | For a family login (`useAuth().role === "family"`): each word with Vietnamese under it (Tuần, Tháng, Học kỳ, Mọi lúc), the radio group's and select's labels bilingual, 44 px targets. Staff keep the compact one. | `leaderboard/PeriodPicker.tsx` |
| R7 Minor 3 (focus after a left child) | A plain click on a left child's row scrolls to the top and focuses the page's h1. | `tuition/LeftChildren.tsx` |
| R7 Minor 6 (left read for a child's own login) | The read runs only for a family login; others get "ready, nobody" so a link never waits. | `pages/Tuition.tsx` |
| Not done | R7 Minor 4 (200 % zoom: month said twice), the "a bill is still to pay" line above the current child's figure (FM2 fix c), Minor 6 hold-the-age-line, RetryNote `role="status"` split, Install, assistant overlap (not mine). | - |

## 2. Reads, writes, money

- No rpc, write, calculation, permission or edge function changed. The invoices read of the left children selects one more column, `carry_out_debt`. Nothing is added up; no amount is shown for a left child.
- Test updated for an intentional change: `LeftChild` gains `owing`, so the existing deepEqual in `family-child-switch.test.mjs` has `owing: "unknown"` (its fixture's newest bill has no carry). Two new cases: still to pay / nothing left / could not be checked and owing first (and the newest bill decides, not an older one); a free place's lessons are read like any other.

## 3. Preview URLs (port 8091, `visual-ux-preview`; 390 and 1280 px). Fixtures: `preview/visual-ux/screens/c4fam.ts`, one line in `screens/index.ts`; `main.tsx` gains ONE line exposing the preview's query client (`window.__hecPreviewQueryClient`) so `roster=failnow` can ask the roster again at once. `fakeSupabase.ts` / `fixtures.ts` not touched.

All are `http://localhost:8091/?screen=...`:

1. `c4fam-tuition` : Khôi's statement; the part "Children who have left" has three rows: Lê Gia Huy "Still to pay" (warn), Lê Thu Hà "Nothing left to pay", Lê Quang Minh "Could not be checked just now". Scroll anchor `#left-children`.
2. `c4fam-tuition&left=owing` / `&left=clear` / `&left=unknown` : one child only.
3. `c4fam-tuition&left=none` : no part. `&left=fail` : the part with "We could not check for children who have left ... Try again".
4. `c4fam-tuition&link=left` : Lê Gia Huy's bill under his name; header and (390) the More sheet have NO "Viewing:". `&link=left&left=clear` shows Hà's.
5. Lesson list: `c4fam-tuition` at `#tuition-lessons`; `&marks=fail` : lessons read "Held · Đã diễn ra" with the note and Try again; `&marks=pending` : skeleton.
6. Free place: `c4fam-tuition&free=1` (Saturday Free Place, two lessons of state free, 0 đ, "Present · Có mặt", no unchecked note); `&free=1&marks=fail` : they read "Held" with the note (a real failure).
7. Reports: `c4fam-reports&roster=failnow` : the roster answers, 0.6 s after load it fails and is re-asked at once: the failed-after-load state (RetryNote on the page, the switcher's failed state in the header) without the 32 s wait. `c4fam-reports&link=left|other` as `family-reports`.
8. Replacing the two admin shots: `c3-family-two-owing` -> `?screen=c4fam-tuition&bill=due&bill2=overdue` (two children, both with something to pay); `c3-student-leaving` -> `?screen=c4fam-tuition&link=left`.
9. Header words: any family screen at 1280 px: "Tuition / Học phí" etc. under the logo.

## 4. Needs the lead

- `Layout.tsx` (family header title, one line) and `main.tsx` (preview, one line) are shared: please review those two.
- Run the app type check (`node scripts/pgtest/run.mjs`) and the bun suites: nothing here was type-checked.
- Vietnamese drafts (`draft: true`) need a reader: "Còn phải đóng", "Đã đóng đủ", "Chưa kiểm tra được", "Đã diễn ra".
- Not mine and still open: the Install control, the sidebar, the assistant button over amounts.
