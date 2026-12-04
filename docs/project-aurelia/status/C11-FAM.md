Where I am / next step: R14-FAMILY Major 1 (with the lead's note: whose entries, the author on every entry), Minors 1-5 and Minor 7's journey states are done and committed on `aurelia/c11-fam` (from main `acb2f5a6`). Self-reviewed (`git diff acb2f5a6..HEAD`). `family-child-switch` 73 -> 80 (the journal page is now RENDERED for a family login and a child's own), `family-week-sentence` 13 -> 14, the six other named suites pass, the app type-check (`tsc --noEmit -p tsconfig.app.json`) is clean, every changed file parse-checks. Next, for the lead: Minor 6's lines in `ProfileSwitcher.tsx` (section 5), the PREVIEW_SCREENS row (section 5), then `node scripts/pgtest/run.mjs` and the shots in section 3. No new suite, so no `run.mjs` line.

# C11 FAM: the family portal, corrective round 11 (R14-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Major 1** "Khôi's journal" showed lists that are not Khôi's, said "Notes your child keeps", and its filled "Collaborate" wrote as the parent with no child attached | **R14's interim fix, for a family login only.** The page draws ONE list, the "student" journals of the child shown (the only list filtered by the child), under a line that says whose entries they are: "What the teachers write about Khôi. / Những gì thầy cô viết về Khôi." No Personal tab (it was the parent's own notes: RLS owner only), no Class tab (every class the login can read), no "+ Personal", no "Collaborate", and the family branch returns BEFORE the editor, so no write can open for a family login. Every note names its author (lead's note): "Written by a teacher / Do thầy cô viết", or "Written on this account / Viết từ tài khoản này" for a note saved on the account signed in now (see section 4 for why that is all the page can truthfully say without a new read). The list, for a parent: the date in both forms (Hanoi's day), no kind word, Read in both languages, nothing to edit, delete or leave, the failure in place with Try again (no second English toast), search, count and clear in both languages. Empty: "No notes to show about Khôi yet / Chưa có ghi chép nào về Khôi để hiển thị" ("to show": a family login whose account is the family's `primary_user_id` reads none, section 4), one sentence, and one action, "Open the class reports", to THIS child's reports. A child's own login: unchanged (tested by render). | `StudentJournal.tsx`, `JournalList.tsx` (family branch, `forParent`), `copy/family.ts` |
| **Minor 1** English-only and child-voiced lines on Journal, Videos, Resources | Journal: section above. Videos (`forParent`): the grade words with their Vietnamese ("Great job · Làm rất tốt", all six grades), each video's date in the family's form ("Thu 3 Dec · T5 03/12", `dayEn` / `dayVi`), "In 2 videos · Trong 2 video" for "came up 2×", the wall's spoken name and each play button's ("Play An's video · Xem video của An") and each wall video's date in both languages, the wall title's Vietnamese in the sans. Resources: the search's label, its count, reset and clear, the class filter's name and Try again in both languages. | `VideoProgressCard.tsx`, `ClassVideoWall.tsx`, `StudentResources.tsx`, `copy/family.ts` |
| **Minor 2** emoji in the parent's Videos headings, sitting on the Vietnamese line | For a family login no emoji on the journey's heading, before a thing to practise, or before the wall's title. The child's own page keeps them. | `VideoProgressCard.tsx`, `ClassVideoWall.tsx` |
| **Minor 3** Resources says it is empty three times | For a family login, while the list holds nothing: no "0 things to explore", no search or class filter (the FilterBar is `hidden`, so the child's markup is untouched), and the empty state is a title, "Nothing shared yet / Chưa có tài liệu nào", and one sentence, "The teachers add things here when they share them." (was a two-sentence serif title with the primitive's English default under it). A filter that matched nothing: the title "Nothing found", its sentence the page's own. | `StudentResources.tsx`, `copy/family.ts` |
| **Minor 4** the week sentence breaks "Wed / 2 Dec." at 1280 | `familyDates.ts`: `dayEn`, `dayVi`, `longEn`, `shortEn` join their parts with U+00A0, so every family date is one unit at once (the band's week sentence, the register's rows, the lesson fact, the level's date, the points dialog). The line still breaks before or after the date. Case in `family-week-sentence`. | `familyDates.ts`, `family-week-sentence.test.mjs` |
| **Minor 5** the portrait's reports row waits silently up to 1.5 s on a timer never cleared | When the reports' code is already here the tap carries at once. Otherwise the row is drawn busy while it waits (`aria-busy`, the pressed surface, `RotateCw` turning under `motion-safe` in place of the chevron), a second tap does nothing, and the wait's timer is kept and cleared, and the wait called off, when the portrait unmounts, the address changes (the parent tapped elsewhere) or the child shown changes. A late answer can no longer carry the parent to the reports. | `ChildPortrait.tsx` |
| **Minor 6** the header's failure line splits "Try / again" at 1280 | **Lead's file** (`ProfileSwitcher.tsx`): exact lines in section 5. | (lead) |
| **Minor 7** (part) `VideoProgressCard` drew nothing while loading and its failure had no Try again | For a family login: a `SkeletonCard` while it loads, and its failure is an `ErrorState` with Try again (the read's own `refetch`) in both languages; "The speaking journey could not be loaded" is now that failure's title. The wall shows a skeleton while it loads. The child's own page is unchanged. | `VideoProgressCard.tsx`, `ClassVideoWall.tsx` |
| Preview | `c7fam-journal` with a child shown holds one teacher's note about Khôi and three journals that are NOT his (the parent's own personal note, a class journal, a "Collaborate" one), and checks its frame (plan, then ready; error when a journal that is not the child's or a write button is on the page). `&journal=fail\|pending`. `c7fam-videos` with Khôi shown: his class and its wall (an enrolment of this screen only), a self-check that no heading carries an emoji, `&at=wall`, `&journey=fail\|pending`. `c7fam-resources`: `&res=some\|fail`. | `preview/visual-ux/screens/c7fam.ts` |

Not done, and why:
- Minor 7's other points: Tuition's sibling row (Tuition PASSES at 92; not in this round's task), Journal's "Class Journals" casing (the family login no longer sees that tab; the child's own login is to stay unchanged), the Homework row on a modified click (left as it is on purpose: a ctrl-click opens a new tab, which reads the stored choice, so setting it shows that tab the child the parent clicked; middle-click never fires `onClick`).
- The journal's viewer (`components/journal/JournalViewer.tsx`, the dialog behind "Read") still writes its date and "edited" in English. It is the journal package's and not in this round's file list; a `forParent` prop with `longEn` / `longVi` would fix it.
- The next-lesson line (home and portrait Hierarchy 5): a new read, carried from C10 (C10-FAM section 5).

## 2. Reads, writes, money

No rpc, write, calculation, permission, migration or edge function changed, and no read added. No amount anywhere. What changed in flow:
- A family login is no longer offered the journal's "+ Personal" and "Collaborate" (presentation: the write buttons are hidden for that login; the editor cannot open for it). Its list is the "About your child" list as before (same query, `type = student`, `student_id` = the child shown); the Personal and Class lists are not drawn for it, so those two reads no longer run for a family login.
- The parent's list no longer offers Edit, Delete or Leave (they showed only to an owner or a teacher member; a family login is neither for a "student" journal).
- The reports row carries at once when its code is loaded, and a pending wait is cancelled on leaving.
- Resources hides its search for a family login while the list holds nothing.

## 3. Captures (for the lead's `c14-shoot.mjs`; the page's clock pinned to Wed 2 Dec 2026 15:00 Hanoi)

Lines are `area name WxH query [wait=ms]`. The journal and Videos frames with Khôi shown announce a plan (`data-preview-plan`) and set `-ready` or `-error` themselves.

```
c11fam journal-current-one-390 390x844 screen=c7fam-journal&current=one
c11fam journal-current-one-theme-dark-390 390x844 screen=c7fam-journal&current=one&theme=dark
c11fam journal-current-one-1280 1280x900 screen=c7fam-journal&current=one
c11fam journal-current-two-remember-kid-khoi-390 390x844 screen=c7fam-journal&current=two&remember=kid-khoi
c11fam journal-current-two-remember-kid-chau-390 390x844 screen=c7fam-journal&current=two&remember=kid-chau
c11fam journal-current-two-remember-kid-chau-1280 1280x900 screen=c7fam-journal&current=two&remember=kid-chau
c11fam journal-current-one-journal-fail-390 390x844 screen=c7fam-journal&current=one&journal=fail
c11fam journal-current-one-journal-pending-390 390x844 screen=c7fam-journal&current=one&journal=pending
c11fam journal-current-two-390 390x844 screen=c7fam-journal&current=two
c11fam videos-current-one-390 390x844 screen=c7fam-videos&current=one
c11fam videos-current-one-theme-dark-390 390x844 screen=c7fam-videos&current=one&theme=dark
c11fam videos-current-one-1280 1280x900 screen=c7fam-videos&current=one
c11fam videos-current-one-at-wall-390 390x844 screen=c7fam-videos&current=one&at=wall
c11fam videos-current-one-at-wall-1280 1280x900 screen=c7fam-videos&current=one&at=wall
c11fam videos-current-one-journey-fail-390 390x844 screen=c7fam-videos&current=one&journey=fail
c11fam videos-current-one-journey-pending-390 390x844 screen=c7fam-videos&current=one&journey=pending
c11fam resources-current-one-390 390x844 screen=c7fam-resources&current=one
c11fam resources-current-one-1280 1280x900 screen=c7fam-resources&current=one
c11fam resources-current-one-res-some-390 390x844 screen=c7fam-resources&current=one&res=some
c11fam resources-current-one-res-fail-390 390x844 screen=c7fam-resources&current=one&res=fail
c11fam home-1280 1280x900 screen=c10fam-home
c11fam home-theme-dark-1280 1280x900 screen=c10fam-home&theme=dark
c11fam home-390 390x844 screen=c10fam-home
c11fam homework-current-one-failnow-1280 1280x900 screen=c7fam-homework&current=one&roster=failnow wait=10000
c11fam tuition-bill-none-390 390x844 screen=c4fam-tuition&bill=none
c11fam student-videos-390 390x844 screen=student-videos
c11fam student-resources-390 390x844 screen=student-resources
```

What each should show:
- `journal-current-one-*`, `journal-current-two-remember-kid-khoi-390`: "Khôi's journal / Nhật ký của Khôi" (Vietnamese in the sans), "What the teachers write about Khôi." with its Vietnamese, NO tabs and NO "+ Personal" / "Collaborate", one note "Khôi's week: speaking in full sentences" whose line reads "1 December 2026 · 01/12/2026 · Written by a teacher · Do thầy cô viết", "Read · Đọc". Never "Parent's own note", "Class journal: Starters Stars" or "Written with the teacher" (planted; their presence sets the red band).
- `journal-current-two-remember-kid-chau-*`: "Châu's journal", "What the teachers write about Châu.", the empty state "No notes to show about Châu yet / Chưa có ghi chép nào về Châu để hiển thị", its sentence about the class reports with its Vietnamese, the outline button "Open the class reports / Mở báo cáo buổi học". Never Khôi's note. Side by side with the Khôi frame: the two children's pages differ.
- `journal-current-one-journal-fail-390`: "The notes could not be loaded / Chưa tải được ghi chép", "Nothing was changed. ..." with its Vietnamese, "Try again · Thử lại"; no toast. `-pending`: the list's skeleton under the title and the line.
- `journal-current-two-390`: unchanged (choose a child at the top).
- `videos-current-one*`: "Speaking journey / Hành trình nói" with NO 🎥; each video on a phone: its title, then "Thu 3 Dec · T5 03/12" and the grade badge "Good try · Đã cố gắng tốt" (or its grade) under it; at 1280 beside it; "Things to practise", "present simple" with NO 🧩 and the badge "In 2 videos · Trong 2 video". `-at-wall-*`: the wall "Starters Stars (Mon/Wed) videos / Video lớp Starters Stars (Mon/Wed)" with NO 🌟, Khôi's own video under "Khôi" (never "You"), the dates "Wed 2 Dec · T4 02/12" (Khôi) and "Tue 1 Dec · T3 01/12" (An). A red band means a heading carries an emoji or the wall was not drawn. `-journey-fail`: the journey card with "The speaking journey could not be loaded", "Nothing was changed.", "Try again · Thử lại". `-journey-pending`: a card-shaped skeleton.
- `resources-current-one-*`: "Khôi's resources / Tài liệu của Khôi", NO count line, NO search box, the empty state "Nothing shared yet / Chưa có tài liệu nào" with ONE sentence (both languages) and no English default under it. `-res-some-390`: "2 things to explore" with its Vietnamese, the search labelled "Search resources · Tìm tài liệu", two rows. `-res-fail-390`: the failure with "Try again · Thử lại", no count and no search over it.
- `home-*`: the band's sentence keeps its date whole: "... attended the lesson on" may end a line, "Wed 2 Dec." never splits (the frame's child and week depend on the portrait fixture).
- `homework-current-one-failnow-1280`: after the lead's Minor 6 lines, "Children could not be loaded · Try again" on one line with its Vietnamese under it; the header two lines (border near y 68, not 113).
- `tuition-bill-none-390`, `student-*`: regression (Tuition PASS kept; a child's own Videos and Resources unchanged, emoji and all).
- Not capturable without a tap: the reports row's busy state (it shows only while the reports' code is still downloading). Judged from code and the case.

## 4. For the owner and the lead (decisions and backend)

**Where a parent acts as the child (R14 section 4).** One decision covers three places; this round changes only the first:
1. **Journal** (`StudentJournal.tsx`): "+ Personal" and "Collaborate" wrote as the parent, with no child attached. **Hidden for a family login now** (interim, until the owner decides).
2. **Hearts on classmates' videos** (`ClassVideoWall.tsx`, `toggle_video_heart` with `p_student` = the child shown): a parent's heart is sent as the child. **Not changed** (owner's decision).
3. **Homework's "Open"** (`HomeworkView.tsx`, `HomeworkDetailDialog.tsx`): opens the child's full answer box, "Write my answer" included. **Not changed** (owner's decision).

**What a child-preserving journal save would need (the owner's expected behaviour: "The page identifies the actual author and whose entries are visible. A child-specific action preserves the selected child through save and retrieval.")**
- Decide first: may a parent write ABOUT the child (author = the parent, shown as such) or AS the child (never recommended: nothing should be saved under a child's name that the child did not write)? And who reads it: the child's teachers, the child's own login, the other parent?
- Save: `JournalEditor` takes the selected child (`studentId` prop) and writes `student_id` on every type it creates from a child's page; today it sets `student_id` only for type `student` chosen from its own list (`JournalEditor.tsx:139-144`). A family note is either type `student` with that child, or a new type (`family_note`) so it is never mistaken for a teacher's note.
- Permission (migration): `student_journal_insert` lets only a teacher's role or the child's linked login insert a `student` journal; a family login that is the family's `primary_user_id` / `secondary_user_id` needs `is_family_student(auth.uid(), student_id)` (20261113130000). `collab_student_teacher` has no child rule at all today.
- Retrieval (query + RLS): `student_journal_view` reads by `students.linked_user_id = auth.uid()` only, so **a family login that is the family's primary or secondary user reads NO notes about its child today, whatever the teachers wrote** (R14 "could not judge"; the page therefore says "No notes to show", never "none written"). It needs `can_view_student` / `is_family_student`. The class journals would need filtering by the child's classes (`class_id` in the child's current enrolments), a query change with its own test. Every list on the page filters by the child shown.
- Author: each entry names its author. Today the page can say only "Written by a teacher" / "Written on this account" (the insert rule above makes that true); the teacher's NAME needs a read: `teachers.full_name` by `user_id` through `can_view_teacher`, or an rpc that returns a display name per journal (RLS must let the family see it; a teacher who no longer teaches the child must still be named, or the line falls back to "a teacher").
- Notifications: `notify_journal_post` and `notify_journal_collaboration` would need to name the parent as the author to the teacher.
- Tests: `journal-invitation.test.mjs`-style SQL cases for the insert and view rules per login (child, family primary, family secondary, another family), and the render case in `family-child-switch` extended to the write.

**Backend gap seen (not changed):** the one above, `student_journal_view` by `linked_user_id` only. For the lead to verify on live which family logins are `linked_user_id` vs `primary_user_id`.

## 5. Needs the lead

### Minor 6: `src/components/ProfileSwitcher.tsx` (yours), exact lines

In the failure button (the `{familyCopy["switcher.failed"].en} · {retryWord.en}` span, about lines 124-131), replace the inner span with:

```tsx
        <span className={cn(ivory && "whitespace-normal break-words text-left")}>
          {/* C11 FAM (R14-FAMILY Minor 6): "Try again" is one unit, and from lg the English is one line, so the header
              stays two lines while the list is failing (it split "Try / again" and grew the header by 45 px at 1280) */}
          <span className={cn(ivory && "lg:whitespace-nowrap")}>
            {familyCopy["switcher.failed"].en} · <span className="whitespace-nowrap">{retryWord.en}</span>
          </span>
          {ivory ? (
            <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">
              {familyCopy["switcher.failed"].vi} · <span className="whitespace-nowrap">{retryWord.vi}</span>
            </span>
          ) : null}
        </span>
```

Nothing else changes (the Button, its classes, the icon). Shot: `homework-current-one-failnow-1280` above.

### `docs/project-aurelia/PREVIEW_SCREENS.md`: replace the `c7fam` row (line 96) with

```
| `c7fam-reports`, `c7fam-homework`, `c7fam-schedule`, `c7fam-journal`, `c7fam-videos`, `c7fam-gallery`, `c7fam-resources` (C7 / C8 / C9 / C10 / C11 FAM), `c10fam-home` (C10 FAM) | family | `/student/lesson-reports`, `/student/assignments`, `/student/dashboard?tab=schedule`, `/student/journal`, `/student/videos`, `/student/class-gallery`, `/student/resources`; `/family/dashboard` | `&left=owing\|clear\|unknown\|nobills\|nobody\|fail\|pending`, `&roster=fail\|pending\|failnow` (failnow: Homework with `&current=one`; C10: the page is opened again so the header says the failure, and the frame checks itself), `&current=one\|two` (C10: the child studying now has a speaking journey and a gallery piece), and (any family screen) `&remember=<id>`, `&picker=1`; the homework answer is per child (the departed child's quiz is always planted; asking for it sets `data-preview-error`); C11: `c7fam-journal` with a child shown (`&current=one`, or `&current=two&remember=kid-khoi\|kid-chau`) holds a teacher's note about Khôi and three journals that are not his, and checks its frame; `&journal=fail\|pending`; `c7fam-videos` with Khôi shown has his class wall and checks no heading carries an emoji, `&at=wall`, `&journey=fail\|pending`; `c7fam-resources` `&res=some\|fail`; `c10fam-home`: the family-portrait flags, `&at=practice` scrolls to the portrait's "To do at home" box | `StudentLessonReports.tsx`, the four More pages, `HomeworkView.tsx`, `FamilyNoChildShown.tsx`, `AllLeftStates.tsx`, `useRememberedChildShown.ts`, `childSelection.ts`, `familyAudience.ts`, `ChildPortrait.tsx`, `StudentJournal.tsx`, `JournalList.tsx`, `VideoProgressCard.tsx`, `ClassVideoWall.tsx` | Class reports, Homework, the Schedule and the More sheet's pages with nobody studying now or with a child shown (the parent's words); a remembered child who has left (never that child's pages); the picker; the portrait's box in dark; the family journal as one list about the child shown with no write (C11). Lists: `status/C7-FAM.md` .. `status/C11-FAM.md` |
```

### Rebase notes (files shared with STU)

`StudentJournal.tsx` (a family branch returned before the editor; the child's branch only lost its `family ?` conditions, its words unchanged), `JournalList.tsx` (`forParent` and the parent's empty slots; every child/staff path unchanged), `VideoProgressCard.tsx` and `ClassVideoWall.tsx` (`forParent` branches; the hearts untouched), `StudentResources.tsx` (family branch; `hidden` on the FilterBar for a family login only, so no re-indentation). `familyDates.ts` is the family's; its callers in `components/student/PointsHistoryDialog.tsx` get the no-break spaces too (same words).

## 6. Checks run here

- `node scripts/pgtest/family-child-switch.test.mjs`: 80 pass (7 new, and the R13 checks moved with the keys and the one clean-up effect). New: the journal page RENDERED with react-dom/server (its data parts stubbed: who is signed in, the band's language rule, the journal package's list, editor and viewer) for a family login (one list, `student` journals of the child shown, for a parent, no tab and no button, every visible line English with its Vietnamese beneath, the link to THIS child's class reports), for another child (another list, another name), with no name yet (the menu's name and "your child"), and for a child's own login (three tabs, both writes, its own words); the source rules (the family branch before the editor; the parent's list edits, deletes and toasts nothing; every note names its author, and the RLS insert rule that line rests on); every video grade has the parent's words; no emoji for a parent; the journey's loading and Try again; Resources' empty state said once; the reports row's busy state and its clean-up.
- `node scripts/pgtest/family-week-sentence.test.mjs`: 14 pass (1 new: no breakable space inside any family date, either language, from a zoned timestamp too; the words unchanged; the sentence ends "on Wed 2 Dec." with no-break spaces).
- `family-learning-navigation` pass; `month-roster` 42, `lesson-monitor-view` 49, `navigation-reachability` 120, `remembered-child` 9, `student-band-portals` 192: pass.
- `node E:/hec-work/node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json`: clean (exit 0, no output, 3 min). Run once, at `5a294353`; the commits after it touch the preview fixture (outside `tsconfig.app.json`), this file and, in `6c4f42fc` and `6f39b621`, `family.ts` (three keys added) and two `FamilyBi` uses in `JournalList.tsx` (`k={a ? "childPage.journal.byThisAccount" : "childPage.journal.byTeacher"}` and `body={forParent ? <FamilyBi k="childPage.journal.noMatchBody" ... /> : undefined}`) (both keys exist in `family.ts`; `user` was already destructured there). Every prop used in the changed components is destructured (`busy` in `PageRow`; `forParent`, `emptyTitle`, `emptyBody`, `emptyAction` in `JournalList`).
- Parse check (`c10-parse-check.mjs`) on every changed .ts/.tsx/.mjs: ok.
- Not run (rules of the round): vite, bun, `run.mjs`, a browser render of the app.

## 7. Vietnamese drafts added (`draft: true`, for the owner's reader)

`copy/family.ts`: Journal `childPage.journal.sub` (now "Những gì thầy cô viết về con."), `.subNamed`, `.emptyTitle`, `.emptyTitleNoName`, `.emptyBody`, `.openReports`, `.loading`, `.errorTitle`, `.errorBody`, `.search`, `.searchHint`, `.countOne`, `.countMany`, `.noMatch`, `.noMatchBody`, `.clearSearch`, `.read`, `.edited`, `.byTeacher`, `.byThisAccount`; Videos `childPage.videos.grade.Superstar` "Xuất sắc", `.Amazing` "Tuyệt vời", `.GreatJob` "Làm rất tốt", `.GoodTry` "Đã cố gắng tốt", `.KeepTrying` "Cố gắng thêm", `.NeedsHelp` "Cần luyện thêm", `.inVideos`, `.play`, `.journeyLoading`, `.journeyError` (now a title); Resources `childPage.res.emptyNoneTitle`, `.emptyNoneBody`, `.emptyNoMatch` (now "Không tìm thấy gì"), `.classes`. Removed: `childPage.journal.aboutChild` (no tab), `childPage.res.emptyNone` (split in two).
