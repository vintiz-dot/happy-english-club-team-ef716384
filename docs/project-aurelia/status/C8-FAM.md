Where I am / next step: every R11-FAMILY item in family files is done and committed on `aurelia/c8-fam` (from main `58633df9`), self-reviewed (diff `58633df9..HEAD`) and checked: `family-child-switch` 55 (8 new), the named suites pass, and a scratch jsdom run of the REAL Homework and Schedule pages with a departed child remembered passes 9 of 9 (and fails, as it should, against the pre-C8 behaviour). Nothing was type-checked with tsc, built or rendered in a browser here (rules of the round). Next: the lead integrates, runs `node scripts/pgtest/run.mjs`, renders the URLs in section 3 at 390 and 1280 from the top, and takes the lines in section 5.

# C8 FAM: the family portal, corrective round 8 (R11-FAMILY)

## 1. One line per finding

| Finding | Done | Files |
|---|---|---|
| **Major 1, the pages' half**: Homework and the Schedule draw a departed child's pages when the device remembers him | ONE pure rule, `rememberedChildShown` (`childSelection.ts`), wired by ONE hook, `useRememberedChildShown`, that both pages now take their child from (never `useStudentProfile().studentId` on its own). For a family login (or one whose role could not be read, `asksLeftChildren`): the remembered child is drawn only when the shell's live list holds him; a COMPLETE list that does not (a list of nobody included) gives no child, so `FamilyNoChildShown` says what is true (has left with the way to the bills, choose at the top, nobody linked); the list still out, or the sign-in still settling: the page's skeleton and no read of the child at all (no flash of his page before the answer); the list failed: only a child this login's last complete answer named (`known`, the R5 Major 1 rule the reports and Tuition already keep), else the failure with Try again. A child's own login and staff: the remembered child, unchanged. On a complete list the rule agrees with the lead's `keepRememberedChild` case for case (suite). On the Schedule every read below the guard takes the id the rule gives, so nothing of the departed child is read. `FamilyNoChildShown` now chooses the one child studying now also when the device remembers a departed one (was: only when nothing was remembered, which would have left the skeleton up). The home's comment on ProfilePicker clearing a stale choice now says what is true. | `childSelection.ts`, `useRememberedChildShown.ts` (new), `StudentAssignments.tsx`, `StudentDashboard.tsx`, `FamilyNoChildShown.tsx`, `FamilyDashboard.tsx` (comment) |
| Major 1: preview | `&remember=<id>` (main.tsx) starts any family screen with that child remembered on the device. `c7fam-homework` / `c7fam-schedule` `&remember=kid-left`: the departed child remembered; the fixture then gives his class a homework, so a page that drew his list would show it. `&current=one\|two` on `c7fam-homework`: children studying now beside the ones who have left ("choose at the top", and the remembered departed child beside them). | `preview/visual-ux/main.tsx`, `preview/visual-ux/screens/c7fam.ts` |
| Major 1: suite | `family-child-switch.test.mjs` 47 -> 55: the rule's cases (all left, one or two studying, listed, pending, failed with and without `known`, nothing remembered), the settling and child's-own-login cases, agreement with `keepRememberedChild` on every complete list, and a source check that Homework and the Schedule take their child through the hook, draw the skeleton on "wait", and that the one-child choice counts an unlisted remembered child as none chosen. | `scripts/pgtest/family-child-switch.test.mjs` |
| **Minor 2** the roster failure said twice in two wordings | One wording, the header's: the page's title is `switcher.failed` ("Children could not be loaded · Chưa tải được danh sách các con"), in the primitive for a failed read (`ErrorState`), with the page's OWN Try again (`family.retry`, the same read), so it no longer points at a Try again the header draws only when the failed read left no rows. Body: "Nothing about a child is shown until the list has loaded." (was "... until it is. Use Try again at the top of the page."). `noChild.rosterFailed` (the second wording) removed. | `FamilyNoChildShown.tsx`, `copy/family.ts` |
| **Minor 3** what to do comes third | The has-left states now read: title, the money line ("A bill is still to pay."), where the bills are, then the page's rule ("This page shows ... only for children studying at the school now.") LAST as a caption in both languages, then the button. Same order in the no-bill state. This also removes the 1280 rag (Minor 4, third point): the rule is a caption now. | `AllLeftStates.tsx` |
| **Minor 4** the reports' layout jump | The teacher-checked description is left out from the render the roster answers with nobody (`empty.state !== null`), the read of children who have left still out included; every state that read can end in leaves it out, so nothing moves up when it answers. | `StudentLessonReports.tsx` |
| Minor 4 `StateFrame` duplicates `EmptyState` | Kept for now (the primitive is the lead's). The exact lines are in section 5; with them `StateFrame` becomes `<EmptyState as="h2" icon={...}/>` one for one (same container, heading and action classes). | (lead) |
| Minor 4 preview shot list | Section 3 lists every frame R11 asked for, each from the URL alone. | - |
| Minor 5 the toast lift | Done by the lead in `58633df9` (toasts at the top). Nothing in family files. | - |
| **Minor 1** a departed child's reports cannot be reached | NOT decided (owner's call): section 6. | - |
| Not mine / not done | Header three lines at 1280, Install 36 px, the assistant over content, English browser tab titles (`Layout.tsx`), the next-lesson line, the `weekSentence` test, the Homework row carrying the child, the picker's month list in Vietnamese: carried items, lead's files or outside R11's Minors. | - |

## 2. Reads, writes, money

No rpc, write, calculation, permission, migration or edge function changed. The rule reads nothing new: the roster is the shell's cached `shellStudentsQuery` (`useFamilyRoster`), observed by the hook only while a child is remembered and the login is a family's or still settling; a child's own login and staff do not observe it. What changed is WHEN the two pages read: for a family whose remembered child the list does not hold, the departed child's homework, profile, enrolments, points and timetable are no longer read at all; for any login on a cold load, the page waits for the role read (or the roster, whichever answers first) before reading the remembered child, instead of reading him at once (STU note in section 5). No amount anywhere; the money line is the trigger-kept carry as before.

## 3. Capturable states (port 8091, `visual-ux-preview`; 390 and 1280 px; from the TOP, no `&at=`)

All URLs are `http://localhost:8091/?screen=...`. Add `&theme=dark` to any.

| State | URL |
|---|---|
| **Homework, every child has left, the device remembers Lê Gia Huy** (one child, a bill to pay): "Lê Gia Huy has left the school", "A bill is still to pay.", where, the rule as a caption, "See Lê Gia Huy's bill"; never "Review quiz: last class" | `c7fam-homework&left=owing&remember=kid-left` |
| Homework, the same with three children who have left (remembered Huy) | `c7fam-homework&remember=kid-left` |
| **The Schedule, every child has left, the device remembers Huy** | `c7fam-schedule&left=owing&remember=kid-left`, `c7fam-schedule&remember=kid-left` |
| Homework, two children study now, the device remembers Huy who has left: "Choose a child at the top of the page", never his homework | `c7fam-homework&current=two&remember=kid-left` |
| Homework, one child studies now, the device remembers Huy: Khôi is chosen ("Khôi's homework"), never Huy's | `c7fam-homework&current=one&remember=kid-left` |
| Homework, "choose at the top" (two studying, nothing remembered) | `c7fam-homework&current=two` |
| The remembered child's wait (the list never answers): the skeleton, nothing of his | `c7fam-homework&remember=kid-left&roster=pending` |
| Homework, the list of children failed: the header and the page in ONE wording, the page's own Try again | `c7fam-homework&roster=fail` (and `&remember=kid-left&roster=fail`: the same, nothing of Huy's) |
| Several children who have left | `c7fam-reports`, `c7fam-homework`, `c7fam-schedule`, `c6fam-home&current=none`, `c6fam-tuition&current=none` |
| Pending states | `c7fam-reports&left=pending` (no description: Minor 4), `c6fam-home&current=none&left=pending`, `c6fam-tuition&current=none&left=pending`, `c7fam-homework&roster=pending` |
| The has-left order on Class reports (money, where, the rule as a caption) | `c7fam-reports&left=owing` (390 and 1280), `c7fam-reports&left=clear`, `c7fam-reports&left=nobills` |
| Tuition's badge "Part paid · Đã thanh toán một phần" (Huy's statement opens on his part-paid month: the fixture's calculate-tuition answers `part` for him) | `c6fam-tuition&current=none&left=owing` |
| One dark frame: the has-left state with a remembered child, and the portrait | `c7fam-homework&left=owing&remember=kid-left&theme=dark`, `family-portrait&theme=dark` |

## 4. Checks run here

- `node scripts/pgtest/family-child-switch.test.mjs`: 55 cases pass (8 new, listed in section 1).
- `family-learning-navigation` (bundles the real Class reports, Homework and switcher; a family with a child remembered who is listed): pass. `month-roster` 42, `lesson-monitor-view` 48, `navigation-reachability` 115, `remembered-child` 9, `schedule-grid-c6adm` 63 (reads `screens/index.ts`): pass.
- Parse check (`c10-parse-check.mjs`) on every changed .ts/.tsx/.mjs: ok.
- Scratch jsdom runs (my scratchpad, outside the repo; bundles removed after): the REAL `StudentAssignments` against a fake client: all left with Huy remembered (the has-left state, no homework read), one studying + Huy remembered (Khôi chosen and read, never Huy), two studying + Huy remembered (choose at the top, no read), remembered and listed (his homework, as before), the list failing (one wording, own Try again; after Try again the has-left state), a child's own login (drawn at once), the sign-in settling (skeleton, no read; then has-left): 7 of 7. The REAL `StudentDashboard ?tab=schedule`: all left with Huy remembered (has-left with "A bill is still to pay.", no read naming Huy), one studying (Khôi chosen, nothing of Huy's read): 2 of 2. Negative control: with the pages' old behaviour stubbed back in, both runs fail on the first case ("homework of kid-left"; the Schedule drew Huy's page).
- Not run (rules of the round): `tsc`, vite, bun, `run.mjs`, a browser render.

## 5. Needs the lead

- Run the app type check and render the URLs in section 3.
- `docs/project-aurelia/PREVIEW_SCREENS.md`: the C7 row was never added (C7-FAM section 5). After the c6fam row (line 87), this row:

```
| `c7fam-reports`, `c7fam-homework`, `c7fam-schedule` (C7 FAM, C8 FAM) | family | `/student/lesson-reports`, `/student/assignments`, `/student/dashboard?tab=schedule` | `&left=owing\|clear\|unknown\|nobills\|nobody\|fail\|pending`, `&roster=fail\|pending` (Homework, Schedule), `&remember=<id>` (any family screen: that child remembered on the device; `kid-left` has left), `&current=one\|two` (Homework); any with `&theme=dark` | `StudentLessonReports.tsx`, `StudentAssignments.tsx`, `StudentDashboard.tsx`, `FamilyNoChildShown.tsx`, `AllLeftStates.tsx`, `useEmptyRoster.ts`, `useRememberedChildShown.ts` | R10/R11-FAMILY: nobody studying now on the bar's other pages, from the TOP; a departed child remembered on the device; the roster failing on Homework and the Schedule. List: `status/C8-FAM.md` |
```

- Lead's primitive `src/components/aurelia/EmptyState.tsx`, so `StateFrame` folds back (R11 Minor 4; same as C7-FAM, restated exactly):
  - in `EmptyStateProps` add: `/** Overrides the kind's icon (a has-left state: DoorOpen); null draws none. */ icon?: LucideIcon | null;` (`LucideIcon` is already imported there);
  - destructure it: `({ kind = "none", title, body, action, icon, as = "h3", compact = false, className, ...rest }, ref)`;
  - replace `const Icon = spec.icon;` with `const Icon = icon === undefined ? spec.icon : icon;` and wrap the icon `<span ...>` as `{Icon ? (<span ...><Icon className="h-5 w-5" /></span>) : null}`;
  - the body `div`: `className="min-w-0 space-y-2 text-pretty text-hec-small text-hec-ink-soft"` (no orphan word; several paragraphs spaced, as the has-left bodies are; one child is unaffected by `space-y-2`).
  - Then I replace `StateFrame` in `AllLeftStates.tsx` / `FamilyNoChildShown.tsx` with `<EmptyState as="h2" icon={DoorOpen | User} title body action />` and Tuition's no-lessons month (`Tuition.tsx`, `EmptyState kind="none"`) stops drawing the inbox.
- `src/components/ProfileSwitcher.tsx` (shell): its "Children could not be loaded · Try again" keeps its own `failed` state and re-reads only on its own button, so after the page's Try again succeeds the header can still say the list failed until the next page. Suggested: drop the local `failed` / `attempt` state and read the same `useQuery({ ...shellStudentsQuery(user.id), enabled: !!user })` (failed = `isError || (data && !data.complete && !(data.students?.length))`, retry = `refetch()`), so the header and every page follow one answer. Not done: not my file.
- `StudentAssignments.tsx` and `StudentDashboard.tsx` are the student portal's pages. My change in each: the child id comes from `useRememberedChildShown()` (the remembered child for a child's own login, as before), and the no-child branch waits on `"wait"`. One timing change on the student path: on a cold load (reload, deep link) the remembered child is drawn once the role is read (or the roster answers), not before; in-app navigation is unchanged (the sign-in has settled). Rebase note for the STU builder.
- Vietnamese drafts changed (`draft: true`): "Trang chưa hiển thị thông tin của con nào cho đến khi tải được danh sách." (shortened). English changed: "Nothing about a child is shown until the list has loaded." Removed key: `noChild.rosterFailed` (the page uses `switcher.failed`, the header's words).

## 6. For the owner (not decided)

A child who has left cannot reach his class reports from Class reports: the page says it shows reports only for children studying now and offers only the bills (R11-FAMILY Minor 1). Approved reports a parent could read the day before the office's Deactivate click (often weeks after the last lesson) disappear from the family's view. Do families keep reading a departed child's approved reports?
- If yes: the reports page resolves a departed child as Tuition does (the left read passed to `resolveChild`), the has-left state links "Lê Gia Huy's class reports" beside the bills, and his reports show read-only under his full name with "has left the school". First check that RLS returns `lesson_reports` for an inactive child.
- If no: the state says where they are instead ("Ask the school office for Huy's reports").
