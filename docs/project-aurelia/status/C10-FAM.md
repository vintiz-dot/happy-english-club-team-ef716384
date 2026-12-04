Where I am / next step: R13-FAMILY Minors 1, 3, 4, my half of 5, and the section-5 items that lie in family files are done and committed on `aurelia/c10-fam` (from main `d038e267`). Self-reviewed (`git diff d038e267..HEAD`); `family-child-switch` 63 -> 73, the new `family-week-sentence` 13, and every named suite pass; every changed .ts/.tsx/.mjs parse-checks. Nothing was type-checked with tsc, built or rendered here (rules of the round). Next, for the lead: Minor 2's lines in `ProfilePicker.tsx` (section 5 below), the `run.mjs` line for the new suite, the PREVIEW_SCREENS row, then `node scripts/pgtest/run.mjs` and the shots in section 3.

# C10 FAM: the family portal, corrective round 10 (R13-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Minor 1** with a child shown, a family login's Homework and the four More pages speak to the child (English only from 9, "your teacher", "My videos") | **Language:** the band's one rule, `viBeneath`, is true for a family login (`useAgeBand.tsx`, one line): every `Bi`, `useCopy().beneath`, `BiText`, `LkText`, `readingLine` on a family's page shows the Vietnamese beneath, whatever the child's age; the child's own switch is left out for a family login (`LookChoice.tsx`: it would change nothing the parent sees). A child's own login is unchanged. **Voice:** a family branch only, from `useChildAudience()` (the list the rule trusts): new `childPage.*` words in `copy/family.ts` (English + Vietnamese draft). Homework: "Still to do" (not "Waiting for you"), "When a teacher sets homework, it appears here.", "Homework that has been handed in appears here.", the parent's failure words with "Try again · Thử lại", the plain finish line and no vocabulary-card offer, "Open" on every card (never "Start"), the grown-up page for every band (the early page is Pip and one big card for a Grade 1 child), the sentence under the title left out while the list is empty (the empty state says it; R13: "the same fact twice"), the Vietnamese under serif headings in the sans. Journal: "Khôi's journal / Nhật ký của Khôi", "Notes your child keeps, and the journals written with the teacher and the class.", tab "About your child". Videos: "Khôi's videos", the journey card ("Speaking journey", "3 videos checked by a teacher", "The latest videos scored higher ...", "Things to practise" bilingual), the wall ("Videos the class chose to share.", the child's own video under the child's name, never "You"), "A teacher checks every video". Class gallery: the class's "Class gallery" (never the young child's "Our class wall"), "Work from your child's class ...", "a teacher says yes". Resources: "Khôi's resources", "The teachers add things here when they share them.", "Try other words." without the child's "Con ... nhé". Each title without a name in the list falls back to the menu's name (tested equal to `navCopy`). | `useAgeBand.tsx`, `LookChoice.tsx`, `copy/family.ts`, `HomeworkView.tsx`, `HomeworkCard.tsx`, `StudentJournal.tsx` (component), `StudentVideos.tsx`, `VideoProgressCard.tsx`, `ClassVideoWall.tsx`, `StudentClassGallery.tsx`, `ClassWorkGallery.tsx`, `StudentResources.tsx` |
| **Minor 2** the picker opens with the first child ringed as if chosen; its way out reads as a caption | **Lead's file**: exact lines in section 5 (focus to the question, not a card; the way out a bordered secondary button with its arrow, set apart by a hairline). Nothing of it could live in a family component the picker renders (it renders none). | (`ProfilePicker.tsx`, lead) |
| **Minor 3** the portrait's class-note box disappears in dark | The "To do at home" box is a card surface with a hairline and the brass left rule (`border border-l-2 border-hec-line border-l-hec-brass bg-hec-surface`), tokens only, no `dark:`: light a white card on the linen page, dark one step above the paper with its edge. It carries `data-portrait-practice` so the preview can scroll to it (`c10fam-home&at=practice`). | `ChildPortrait.tsx`, `c7fam.ts` |
| **Minor 4** Tuition's no-lessons title splits "December / 2026" at 390; its Vietnamese in the serif | In the four titles that carry a month (no lessons, no tuition, bill could not be loaded, "Bill for ...") the English month is `monthTitle` (month and year joined by a no-break space) and the Vietnamese copy reads `tháng {month}`; `TuitionBi` takes a `viClassName` and those titles pass `font-sans text-hec-small`. Figures, reads and the statement otherwise untouched (PASS 92 kept). | `Tuition.tsx`, `TuitionCopy.tsx`, `copy/familyTuition.ts` |
| **Minor 5** (mine) Homework and the Schedule decide with their own copy of the logic | Both now draw by the hook's `view` (`childPageView`, already tested): Homework `view === "child" / "wait" / "family"`; the Schedule `view !== "wait"`, `view === "family"`, and the child's demo page `view === "own" && role === "student"`. Their copies of the conditions (`asksLeftChildren`, `authLoading`, `isHydrated`, `shown`) are gone. One function decides for all six pages. | `StudentAssignments.tsx`, `StudentDashboard.tsx`, `useRememberedChildShown.ts` (comment) |
| **Minor 5** the gallery's Vietnamese "của" twice | `page.what.gallery` vi "bài làm chung trong lớp": "Trang này chỉ hiển thị bài làm chung trong lớp của các con đang học ..." and "... bài làm chung trong lớp của con bạn chọn." (one "của" each, tested). | `copy/family.ts` |
| **Minor 5** two preview fixtures that cannot show their state | `&roster=failnow`: after the list fails the fixture opens the page again (an unknown address that main.tsx's `*` route sends straight back), so the header mounts afresh and says "Children could not be loaded", as the app does on the next page; it then checks the frame (that line AND "Khôi's homework" on screen: `data-preview-ready`, else `data-preview-error`, which the capture draws as a red band). `&current=two&remember=kid-left&picker=1`: the homework answer is now per child (`get_student_homeworks` by `p_student_id`): the departed child always has "Review quiz: last class", so a page that drew him would show it behind the dialog, and asking for his list at all sets `data-preview-error`. (A correct page still looks like the frame without him: that is the point; the plant and the error make a wrong one differ.) Also: with `&current=` Khôi has a speaking journey and a gallery piece, so the More pages with a child shown have something to draw. | `preview/visual-ux/screens/c7fam.ts` |
| Section 5, home: a `weekSentence` test | New suite `scripts/pgtest/family-week-sentence.test.mjs` (13 cases, esbuild bundle as the other family suites, nothing stubbed): every branch of the module's header in both languages, Late attended / Absent and Excused not, "shown" with the caveat whenever the register may be short, the caveat naming a failed read as one, a failed register read saying nothing, the given name never the full one, no English month or weekday in a Vietnamese line. Needs a line in `run.mjs` (section 5). | `scripts/pgtest/family-week-sentence.test.mjs` |
| Section 5, home + portrait: the Homework row carries the child | The row names him ("What Khôi has due and has handed in / Bài Khôi cần nộp và đã nộp") and, as it opens, selects him through the app's one selection (`setStudentId`, the setter the tabs and the switcher call; no new key) when he is not already selected, so the homework shown is the child the parent was reading, never the picker's question or a stale remembered child's. Homework reads no child from its address (and its query string is not mine to change), so the link itself cannot carry `?student=` as the reports and tuition rows do. | `ChildPortrait.tsx`, `FamilyDashboard.tsx`, `copy/family.ts` |
| Section 5, home + portrait: the reports chunk on demand | No fetch when the portrait mounts. The reports row fetches the page's code on the parent's intent (pointer over it, pressing it, focus) and, on the tap, the carry waits for that code (at most 1.5 s, then opens anyway), so C3's "the carry lands on nothing" stays fixed; a second tap while waiting does nothing. | `ChildPortrait.tsx` |
| Not done (not in my files, or a read) | A next-lesson line (home and portrait Hierarchy 5) needs a read of future lessons the home does not make: presentation-only round, so not added (section 5). The `Section` eyebrow slot (`components/aurelia`) and the points picker's month list (`components/leaderboard/PeriodPicker.tsx`, a do-not-touch folder) are the lead's / out of bounds. The Install floor and the MOTION_SYSTEM toast row are the lead's (brief). | - |

What the home and the portrait can reach with this round, by R13's own table: home 88.0 -> 94.0 (Functional 5 with the test, Navigation 5 with the row, Performance 5 with the chunk); the 95 needs the next-lesson line (Hierarchy 5: 97.0). Portrait 89.0 -> 96.0 (Visual 5 with Minor 3, Navigation 5, Performance 5); Consistency 5 needs the eyebrow slot and the month list (lead / leaderboard).

## 2. Reads, writes, money

No rpc, write, calculation, permission, migration or edge function changed. No amount anywhere. What changed in flow:
- The home's Homework row calls `setStudentId(child)` as it opens, only when that child is not already the selection (the same setter and storage the tabs use).
- The class reports' page code is fetched on intent instead of on mount (same module, same chunk); the tap waits for it, at most 1.5 s.
- The language rule for a family login (`viBeneath`) is presentation; the child's own switch is hidden for a family login only.
- Homework and the Schedule now take the hook's `view` (same decision as before: `childPageView` is what their copied conditions computed; the child's demo page condition `view === "own" && role === "student"` equals `isHydrated && role === "student"` with no child).

## 3. Captures (for the lead's `c14-shoot.mjs`; real time, fonts waited; `wait=` where a frame changes after load)

Lines are `area name WxH query [wait=ms]`. The failnow frames sit ~1.5 s after load (flip, then the page opened again), so `wait=10000` is generous.

```
c10fam homework-current-one-390 390x844 screen=c7fam-homework&current=one
c10fam homework-current-one-theme-dark-390 390x844 screen=c7fam-homework&current=one&theme=dark
c10fam homework-current-one-failnow-390 390x844 screen=c7fam-homework&current=one&roster=failnow wait=10000
c10fam homework-current-one-failnow-1280 1280x900 screen=c7fam-homework&current=one&roster=failnow wait=10000
c10fam homework-current-two-remember-kid-left-picker-1-390 390x844 screen=c7fam-homework&current=two&remember=kid-left&picker=1
c10fam homework-current-two-picker-1-390 390x844 screen=c7fam-homework&current=two&picker=1
c10fam homework-current-two-picker-1-1280 1280x900 screen=c7fam-homework&current=two&picker=1
c10fam homework-left-owing-remember-kid-left-390 390x844 screen=c7fam-homework&left=owing&remember=kid-left
c10fam schedule-left-owing-remember-kid-left-390 390x844 screen=c7fam-schedule&left=owing&remember=kid-left
c10fam journal-current-one-390 390x844 screen=c7fam-journal&current=one
c10fam journal-current-one-1280 1280x900 screen=c7fam-journal&current=one
c10fam videos-current-one-390 390x844 screen=c7fam-videos&current=one
c10fam videos-current-one-theme-dark-390 390x844 screen=c7fam-videos&current=one&theme=dark
c10fam gallery-current-one-390 390x844 screen=c7fam-gallery&current=one
c10fam gallery-left-owing-remember-kid-left-390 390x844 screen=c7fam-gallery&left=owing&remember=kid-left
c10fam resources-current-one-390 390x844 screen=c7fam-resources&current=one
c10fam home-practice-theme-dark-390 390x844 screen=c10fam-home&at=practice&theme=dark
c10fam home-practice-390 390x844 screen=c10fam-home&at=practice
c10fam home-1280 1280x900 screen=c10fam-home
c10fam home-theme-dark-1280 1280x900 screen=c10fam-home&theme=dark
c10fam tuition-bill-none-390 390x844 screen=c4fam-tuition&bill=none
c10fam tuition-bill-none-1280 1280x900 screen=c4fam-tuition&bill=none
c10fam tuition-link-left-nobill-390 390x844 screen=c4fam-tuition&link=left&nobill=1
c10fam student-homework-390 390x844 screen=student-homework
c10fam student-videos-390 390x844 screen=student-videos
```

What each should show:
- `homework-current-one*`: "Khôi's homework / Bài tập của Khôi" (Vietnamese in the sans), NO sentence under the title, "No homework yet / Chưa có bài tập", "When a teacher sets homework, it appears here. / Khi thầy cô giao bài tập, ...".
- `homework-current-one-failnow-*`: the header's "Children could not be loaded · Try again" (the page opened again), "Khôi's homework", "One thing is open. The next is due ..." with its Vietnamese, tabs "To do / Cần làm", "Coming up / Sắp tới", the card's badge and date line in both languages, its action "Open / Mở" (never "Start"), the streak card's family words. A red band means the fixture's own check failed.
- `homework-current-two-remember-kid-left-picker-1-390`: the picker over "Choose a child at the top" and NO "Review quiz: last class" behind it; a red band if the departed child's list was asked for. (Same as the frame without him, by design.)
- `homework-current-two-picker-1-*`: after the lead's Minor 2 lines: no card ringed on open, the way out a bordered button with an arrow under a hairline.
- `*-left-owing-remember-kid-left-390` (Homework, Schedule): unchanged from R13 (the `view` change is a regression check).
- `journal-current-one-*`: "Khôi's journal / Nhật ký của Khôi", "Notes your child keeps, ...", tab "About your child / Về con", every tab label with its Vietnamese.
- `videos-current-one*`: "Khôi's videos / Video của Khôi", "Speaking journey / Hành trình nói", "3 videos checked by a teacher", "The latest videos scored higher than the first ones.", "Things to practise · Những điều cần luyện tập", the foot "A teacher checks every video ...".
- `gallery-current-one-390`: "Class gallery / Góc của lớp", "Work from your child's class ...", the piece "Poster: my school".
- `gallery-left-owing-remember-kid-left-390`: "... bài làm chung trong lớp của các con đang học ..." (one "của").
- `resources-current-one-390`: "Khôi's resources / Tài liệu của Khôi", "Nothing here yet. The teachers add things here when they share them." in both languages.
- `home-practice-*`: the "To do at home" box whole, a card with its edge in dark and in light. `home-1280`: the Homework row "What Khôi has due and has handed in".
- `tuition-*`: "No lessons in December 2026, so there is no bill" with "December 2026" on one line at 390; the Vietnamese "... trong tháng 12/2026 ..." whole and in the sans.
- `student-*`: a child's own login, words unchanged (regression).

## 4. Checks run here

- `node scripts/pgtest/family-child-switch.test.mjs`: 73 cases pass (10 new, R13): the family login's `viBeneath` and the hidden switch; the `childPage.*` words (English with a Vietnamese draft, never "your teacher" / "My" / "You", never the child's "nhé"; titles name the child, no-name titles equal the menu's); Homework's family branch (each family word replaces the child's only for the parent, the empty sentence left out, the grown-up page, "Open"); the More pages (titles, words, hooks above every early return); Homework and the Schedule on `view` with no copied conditions; the gallery's one "của"; the portrait box; Tuition's titles; the Homework row and the reports on demand; the preview fixtures (per-child homework with its error, the failnow page opened again and checked, `c10fam-home`).
- `node scripts/pgtest/family-week-sentence.test.mjs`: 13 pass (new).
- `family-learning-navigation` pass; `month-roster` 42, `lesson-monitor-view` 48, `navigation-reachability` 120, `remembered-child` 9, `student-band-portals` 136: pass.
- Parse check (`c10-parse-check.mjs`) on every changed .ts/.tsx/.mjs: ok.
- Not run (rules of the round): `tsc`, vite, bun (`familyDashboardBatch.test.ts` reads only the untouched `fetchChildren` region), `run.mjs`, a browser render.

## 5. Needs the lead

### Minor 2: `src/components/ProfilePicker.tsx` (yours), exact lines

1. Imports: add `import { ArrowLeft } from "lucide-react";` (`useRef` is already imported).
2. In the component, beside the other refs: `const titleRef = useRef<HTMLHeadingElement>(null);`
3. On `<DialogPrimitive.Content ...>`, beside `onEscapeKeyDown` (the app's own pattern, as the payment dialogs' `onOpenAutoFocus` + `<DialogTitle ref tabIndex={-1}>`):

```tsx
          // C10 FAM (R13-FAMILY Minor 2): open with nothing ringed. Radix focused the first child's card, and its focus ring
          // read as "chosen" before the parent chose (a family arriving from Zalo or the home-screen icon has had no
          // pointer input, so Chrome draws :focus-visible). Focus goes to the question itself (a screen reader reads it);
          // Tab reaches the first child as before, its ring then plainly a focus ring.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            titleRef.current?.focus();
          }}
```

4. The title line becomes:

```tsx
            <DialogPrimitive.Title ref={titleRef} tabIndex={-1} className="font-display text-hec-h2 font-medium text-hec-ink outline-none">
```

5. The way out (the whole `{canLeave && (...)}` block) becomes:

```tsx
          {canLeave && (
            // C10 FAM (R13-FAMILY Minor 2): the one way out is an action, not a caption: a bordered secondary button with
            // its arrow, set apart from the children by a hairline, full width on a phone.
            <div className="border-t border-hec-line pt-4">
              <button
                type="button"
                onClick={leave}
                className="inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-surface px-4 py-2 text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring sm:w-auto"
              >
                <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden />
                <PickerWords entry={shellCopy["picker.back"]} viClassName="text-hec-caption text-hec-ink-soft" />
              </button>
            </div>
          )}
```

6. The comment above the dialog ("Radix focuses the first child on open (the way out comes after the list) and keeps focus inside.") becomes "Focus opens on the question (C10 FAM, R13 Minor 2); Tab reaches the first child, then the way out; focus stays inside." `onInteractOutside` stays prevented (a tap on the dim page leaving the page by accident would surprise more than it helps; the button is now plain). `remembered-child.test.mjs` reads only the load and the clear, so it is unaffected.

### `scripts/pgtest/run.mjs` (yours): the new suite, beside "family child switch"

```js
  { name: "family week sentence", file: "family-week-sentence.test.mjs", migrations: [] },
```

### `docs/project-aurelia/PREVIEW_SCREENS.md`: replace the `c7fam` row (line 95) with

```
| `c7fam-reports`, `c7fam-homework`, `c7fam-schedule`, `c7fam-journal`, `c7fam-videos`, `c7fam-gallery`, `c7fam-resources` (C7 / C8 / C9 / C10 FAM), `c10fam-home` (C10 FAM) | family | `/student/lesson-reports`, `/student/assignments`, `/student/dashboard?tab=schedule`, `/student/journal`, `/student/videos`, `/student/class-gallery`, `/student/resources`; `/family/dashboard` | `&left=owing\|clear\|unknown\|nobills\|nobody\|fail\|pending`, `&roster=fail\|pending\|failnow` (failnow: Homework with `&current=one`; C10: the page is opened again so the header says the failure, and the frame checks itself), `&current=one\|two` (C10: the child studying now has a speaking journey and a gallery piece), and (any family screen) `&remember=<id>`, `&picker=1`; the homework answer is per child (the departed child's quiz is always planted; asking for it sets `data-preview-error`); `c10fam-home`: the family-portrait flags, `&at=practice` scrolls to the portrait's "To do at home" box | `StudentLessonReports.tsx`, the four More pages, `HomeworkView.tsx`, `FamilyNoChildShown.tsx`, `AllLeftStates.tsx`, `useRememberedChildShown.ts`, `childSelection.ts`, `familyAudience.ts`, `ChildPortrait.tsx` | Class reports, Homework, the Schedule and the More sheet's pages with nobody studying now or with a child shown (the parent's words); a remembered child who has left (never that child's pages); the picker; the portrait's box in dark. Lists: `status/C7-FAM.md`, `status/C8-FAM.md`, `status/C9-FAM.md`, `status/C10-FAM.md` |
```

### Decisions and notes

- **The next-lesson line** (home and portrait Hierarchy 5; the home's only path to 95 by R13's table) needs a read the home does not make: future `sessions` (`id, date, start_time, class_id`, status Scheduled, date >= today on the Hanoi clock) for the classes the child is enrolled in on that date (the home already reads the enrolments with their dates). It is a new query, so not added in a presentation round. If you say yes, it is one `useQuery` in `FamilyDashboard.tsx` keyed by child (not inside `fetchChildren`, so `familyDashboardBatch.test.ts` stays as it is) and one line under the band's week sentence, with its four states; the preview's `family-portrait` fixture would need a `sessions` row.
- **The `Section` eyebrow slot** (portrait Consistency 5): the portrait still puts its eyebrow above `Section` (`ChildPortrait.tsx` `Part`), because `components/aurelia/Section.tsx` has no `eyebrow` prop. An optional `eyebrow?: ReactNode` drawn above the heading (the `PageHeader` EYEBROW recipe) would let `Part` pass it.
- **The points picker's month list** (portrait Consistency 5) is `components/leaderboard/PeriodPicker.tsx`, a do-not-touch folder (DESIGN_CONTRACT rule 9): English month names in the list; needs its owner.
- **A parent can write in the child's journal** (R13 section 7): the Journal component still offers "Personal" and "Collaborate" to a family login, and the editor saves as the signed-in parent. Not changed (a permission question, not presentation); worth your look or the owner's.
- **STU rebase note** (files in the student portal I touched, family branch only): `useAgeBand.tsx` (one line: `|| role === "family"` in `viBeneath`), `LookChoice.tsx` (the switch hidden for a family login), `HomeworkView.tsx` (`forParent` branches; `Heading` takes `label` / `viClassName`; `PagedCards` and `HomeworkCard` take `forParent`), `HomeworkCard.tsx` (`forParent`: "Open" for "Start"), `StudentJournal.tsx` component, `StudentVideos.tsx`, `VideoProgressCard.tsx` and `ClassVideoWall.tsx` (`forParent`), `StudentClassGallery.tsx`, `ClassWorkGallery.tsx` (`forParent`), `StudentResources.tsx`, `StudentAssignments.tsx` and `StudentDashboard.tsx` (draw by `view`). Every child's own string is unchanged (tested for three of them).
- **Vietnamese drafts added** (`draft: true`, for the owner's reader): `copy/family.ts` `childPage.*` (33 entries: Homework 7, Journal 4, Videos 15, Class gallery 2, Resources 5, listed in the file under "C10 FAM (R13 Minor 1)"), `links.homeworkNoteNamed` "Bài {name} cần nộp và đã nộp"; changed: `page.what.gallery` "bài làm chung trong lớp" (was "bài làm của lớp"); `copy/familyTuition.ts`: `tuition.noBill.title`, `tuition.none.title`, `tuition.failed.title`, `tuition.documents` now join "tháng" and the month with a no-break space (words unchanged).
