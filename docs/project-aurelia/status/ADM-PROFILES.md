Where I am / next step: all files in the package are written and committed on `aurelia/adm-profiles` (base 16c38248); nothing has been type-checked, built or rendered (written, not run). Next: the lead type-checks, renders the three profiles at 375 / 768 / 1280 and sends corrections.

# ADM-PROFILES: student, teacher and family profiles

## Tab ids (for `?tab=<id>`)

The active tab is mirrored in the URL (`useTabParam` in `src/components/admin/profile/profileKit.tsx`): read on load, written with `replace`, unknown or missing value falls back to the default tab, other query parameters kept. `/students/:id` with no parameter behaves as before.

| Page | Tab ids, in order | Default |
|---|---|---|
| `/students/:id` | `overview`, `enrollments`, `tuition`, `attendance`, `reports`, `discounts`, `account` | `overview` |
| `/teachers/:id` | `overview`, `schedule`, `classes`, `payroll`, `profile`, `files`, `audit`, `diagnostics` | `overview` |
| `/families/:id` | none (a single page) | n/a |

"Open the bill" can point at `/students/:id?tab=tuition`.

## Screens, tabs and dialogs

States: L = loading, E = empty, X = failed, R = ready. Phone = a form that works at 375 px without sideways scroll.

| Screen | Was wrong | Changed | L / E / X / R | Phone | Left |
|---|---|---|---|---|---|
| StudentDetail | Card-less but plain header, "not found" also on a network error, tabs not in the URL | `Page` + `PageHeader` (name in serif inside a `carry` span, `StatusBadge`, meta: current classes as links, family as link, login e-mail; actions: AI report as it was, link button quiet), `UnderlineTabs` with `?tab=`, skeleton / `ErrorState` + Retry / `EmptyState` "not found" with link back | yes / n/a / yes / yes | yes (tab strip scrolls inside its own row) | the Overview still stacks the AI/CEFR cards (not mine) |
| StudentOverviewTab | Cards in cards, student-voiced "My Classes", siblings as inert badges, 22 non-token sizes | `Section`s, class facts as definition list, class title links to the class, siblings and family are links, enrolments as `Table` / `RowList`, `Money` for rates | yes / yes / yes (classes, family) / yes | yes | class leaderboard still shows twice (class block and "Class rankings" in StudentDetail): kept, it is content, not layout |
| StudentEnrollmentsTab | Cards, no loading or error, "Enroll in Class" primary kept | `Section`s, `Table` + `RowList`, past enrolments table, pause history list, errors from the existing reads | yes / yes / yes / yes | yes | none |
| StudentAttendanceTab | `Loading attendance...` text, calendar cells cramped on a phone, legend in a card, paper-coloured text on the "scheduled" dot | `UnderlineTabs` for heatmap / calendar, legend list, calendar grid tighter on phones, each lesson dot has a spoken label, loading skeleton and `ErrorState` | yes / n/a / yes / yes | yes (7 columns, 32 px dots) | heatmap content is `AttendanceHeatmap` (not mine) |
| StudentAccountInfo | Three cards, icons, 160 lines of markup | three `Section`s with definition lists, skeleton, `ErrorState`; bank details failure says so on its own | yes / n/a / yes / yes | yes | none |
| TeacherProfile | Header in a card, eight tabs overflow at 375 px, "not found" also on failure, `Last updated` in locale format | `Page` + `PageHeader` (status badge; meta: classes led as links, e-mail, phone, pay rate, login, updated date), primary "Edit teacher", "Manage link / Connect to user" quiet, `UnderlineTabs` scrolling inside its strip with `?tab=`, three states | yes / n/a / yes / yes | yes | `window.location.reload()` after linking kept (a write path's follow-up, not named) |
| TeacherProfileOverview | Zero tiles while loading or failed | `StatRow` of four figures, month select kept, monthly summary as facts, skeleton and `ErrorState` (read: calculate-payroll, unchanged) | yes / n/a / yes / yes | yes | none |
| TeacherProfileSchedule | Card around the calendar | `Section` | n/a (the calendar owns its states) | calendar is `GlobalCalendar` (not mine) | none |
| TeacherProfileClasses | Cards, no loading or error | `Section`s, table + row list, class links; the read is now `useTeacherClassRoles` (same query key and body) so the header can show the classes without a second fetch | yes / yes / yes / yes | yes | none |
| TeacherProfileFilesNotes | "Notes saved successfully" was shown though nothing is stored | see Defects; sections, labels tied to fields | n/a / yes / n/a / yes | yes | no table behind it (Needs backend) |
| TeacherProfileAudit | `<Table>` scrolling sideways, raw JSON in `text-xs` | `Table` + `RowList`, diff in a wrapped block, action as `StatusBadge` | yes / yes / yes / yes | yes | actor is still an 8-character id (Needs backend) |
| FamilyDetail | Not-found conflated with failure, emoji icons, "View Details" by `window.location.href`, no header facts | `Page` + `PageHeader` (children's names as links, contact, login), family information as facts, members as table / row list with "View details" (router `Link`, same URL) and "Remove from family" (destructive-quiet, opens the existing confirm), three states | yes / yes / yes / yes | yes | no money on the page (Needs backend) |
| FamilyMembersManager | Card, bare "Loading", search error invisible | `Section`, `FilterBar` with live count, `RowList`, skeleton, `ErrorState`, filtered vs none empty | yes / yes / yes / yes | yes | search still refetches per keystroke (unchanged read) |
| StudentLinkDialog / TeacherLinkDialog / FamilyLinkDialog | Three different titles, labels, button words and layouts | one pattern: title "Connect {name} to a user account", description, "Currently linked user" block (`LinkedUserPanel`, Unlink as destructive-quiet), field "User account", note, footer "Cancel" + "Link student / teacher / family". Logic, queries, writes, files untouched | student: yes for users read / others: loading in the select | yes | the three confirmations differ (student: alert dialog, teacher and family: `window.confirm`): not changed |
| StudentEditDrawer, TeacherEditDrawer | Different titles and labels | same title pattern ("Edit student / teacher"), description, label case, "Save changes", archive button destructive-quiet, danger token on the confirm action | n/a | yes | `StudentProfileEdit` (Account tab, other package) remains a second edit surface |
| EnrollStudentDialog | Bare labels, class read failure silent | labels tied to fields, "Enroll student", a line when the class list fails; the enrol call is untouched | yes / yes / yes / yes | yes | none |
| ModifyEnrollmentModal | Pill tabs, `text-sm text-muted-foreground`, red "Confirm End Enrollment" | `UnderlineTabs`, labels tied to fields, sentence-case verbs ("Confirm transfer", "Confirm pause", "End enrollment" as destructive-quiet, "Save settings"), token text classes; every call, date rule and money-guard hook untouched | n/a | yes | none |

## Defect fixes

| Fix | File:line (approx.) | Before | After |
|---|---|---|---|
| A failed read and a missing record were one message | `StudentDetail.tsx` (`isError && !isNoRow`), `TeacherProfile.tsx`, `FamilyDetail.tsx` | "... not found" for any failure | failure: `ErrorState` with Retry; a PostgREST "no row" (PGRST116: absent or hidden by RLS): `EmptyState` with a link back to the list |
| Family "View Details" reloaded the whole app | `FamilyDetail.tsx` `viewButton` | `window.location.href = /students/:id` | router `Link` to the same `/students/:id` |
| Teacher notes claimed a save | `TeacherProfileFilesNotes.tsx` `handleSave` | toast "Success / Notes saved successfully" though nothing is written | toast "Notes are not stored yet" and a visible note; behaviour otherwise unchanged (no write was ever made) |
| Eight teacher tabs overflowed a phone | `TeacherProfile.tsx` | `TabsList w-full` with no scroll | `UnderlineTabs` scrolls inside its own strip |
| "Scheduled" calendar dot had paper-coloured text on a sunken fill | `StudentAttendanceTab.tsx` | unreadable hour | ink text on that state |
| Zero figures shown while the payroll read was loading or had failed | `TeacherProfileOverview.tsx` | "0" tiles | skeleton, or `ErrorState` with Retry |

## Strings added (English / Vietnamese draft)

These are staff-facing screens and are English only today, as before; no `src/lib/copy/` file was touched. Drafts for the day they are translated:

| English | Vietnamese draft |
|---|---|
| This student / teacher / family was not found | Không tìm thấy học viên / giáo viên / gia đình này |
| It may have been removed, or you may not be allowed to see it. | Có thể hồ sơ đã bị xóa, hoặc bạn không có quyền xem. |
| The student / teacher / family could not be loaded | Không tải được hồ sơ học viên / giáo viên / gia đình |
| Connect {name} to a user account | Kết nối {name} với tài khoản người dùng |
| Currently linked user | Tài khoản đang liên kết |
| Notes are not stored yet | Ghi chú chưa được lưu |

## Needs the lead

- Type-check (`tsc -p tsconfig.app.json`) and render. Things most likely to need a correction: `Button asChild` around a router `Link` (used in `profileKit.tsx`, `FamilyDetail.tsx`, `TeacherProfileClasses.tsx`); `Th` / `Td` with `className`; `Section` given a node as `action`.
- Preview: `/students/<id>`, `/students/<id>?tab=enrollments`, `/teachers/<id>?tab=classes`, `/families/<id>` at 375 / 768 / 1280; a bad id (not found) and an offline reload (failed). The preview needs a fixture where a read errors with a non-PGRST116 code to see the failed state.
- `StudentEnrollmentsTab` and `StudentOverviewTab` are mounted only from `StudentDetail`; `StudentAttendanceTab` and `StudentAccountInfo` likewise (grep of `src/`, `scripts/`, `preview/`), so changing them does not touch the student portal.
- `scripts/pgtest/money-write-paths.test.mjs` counts writes per file (`FamilyLinkDialog.tsx families update: 1`): the count is unchanged, no write was added or removed.

## Needs backend (not built)

- The profile pages call `manage-admin-users {action:'listUsers'}` (every user) to find one e-mail (`StudentDetail`, `TeacherProfile`, `FamilyDetail`) and the three link dialogs call it again. A one-user lookup is wanted. Not changed.
- Teacher admin notes and document links have no table: the tab cannot save.
- Audit log rows show an 8-character actor id; a name needs a join the read does not make.
- Family page shows no money (balance, latest bill): needs the tuition summary hook from the finance package.
- Student header "last attendance" and "balance state" (from the inventory) need data the page does not load; not shown.

## Files deleted

None.

## New files (mine)

- `src/components/admin/profile/profileKit.tsx` (tab param hook, skeleton / failed / not-found states, `Fact`, `FactList`, small formatters)
- `src/components/admin/profile/LinkedUserPanel.tsx` (the shared "Currently linked user" block of the link dialogs)

# Round 2 (branch aurelia/adm-people-classes-r2, base 2c24c2d7; written, not run)

Where I am / next step: committed; the lead renders /students/:id, /teachers/:id, /families/:id at 375 and 1280, and /students/:id?tab=nonsense.

- Ruling 7 `TeacherProfileOverview.tsx`: each figure is shown only when the response sent a finite number, else "Figure unavailable" (in a tile at body size so it wraps); completion and average duration divide only when both figures arrived. Read unchanged.
- Ruling 8: none of the three profiles draws its own breadcrumb (the shell does). `useTabParam` (`profileKit.tsx`) now also removes an unknown `?tab=` from the address with replace. The tab label "Enrolments" matches the shell crumb.
- Student Overview (`StudentOverviewTab.tsx`): `Split` with classes now and enrolments in the main column, profile and family in the aside (one-column facts at lg), points charts and leaderboards last under "Points and rankings". Reads and block contents unchanged.
- `StudentDetail.tsx`: the class rankings board no longer gets `currentStudentId` (it printed "(you)" for the child on an admin page, minor 13); bottom padding on phones for the floating tools button (minor 14).
- Family page: children rows follow the directory recipe (name links to the profile, "Remove from family..." in More, same confirm and money guard); candidate rows' "Add to family" is an outline button naming the child, "Adding..." on the running row.

## Needs the lead / owner
- `ClassLeaderboardShared` has no way to highlight a child without calling them "(you)": a `highlightLabel` prop would bring the highlight back on admin pages.
- `UnderlineTabs` (aurelia): the strip is cut mid-word at 375 with no scroll cue (`admin-student-375.png`); a fade edge, or the active tab scrolled into view.
- The student Overview still has no attendance, bill or "needs a decision" line: that needs a read the page does not make.
- `breadcrumbs.ts` prettifies ids as "Detail"; naming the person or class there needs data the shell does not hold.

# Round 3 (ADM-PC-R3, branch aurelia/adm-pc-r3, base d6a3f30e; written, not run)

Where I am / next step: committed; the lead renders /students/:id (Overview), /teachers/:id (Overview), /families/:id at 375 and 1280.

| Finding | State | Where |
|---|---|---|
| M4 Overview repeats the header | done: no second avatar, no "Full name", no "Status" in the Overview; the aside is "Details" (email, phone, date of birth, notes) and "Family" (siblings only; the family's name is in the header; "Not in a family yet" when none). Each enrolment is said once: open enrolments inside their class under "In class now" (Enrolled since, Session rate, Discount added to that class's facts), enrolments with an end date under "Ended or ending" (only when there are any). The class names remain as the headings of their own facts (they are the detail the header's list links to) | `student/StudentOverviewTab.tsx` |
| M4 one filled action | done: "Edit details" (filled, small) on the Details section. Why: every fact the Overview shows that an admin can change (contact, date of birth, notes, family) is changed in that drawer, and the page's other two buttons ("Edit", "Change family") opened the same drawer; "Change family" stays outline | `StudentOverviewTab.tsx` |
| M4 "Edit profile picture" | done: a quiet "Change photo" button under the header's avatar (`ProfilePictureUpload variant="quiet"`, same upload to `update-student-avatar`); the header re-reads the student after a save (`onUploaded` -> `refetch`). The full variant is unchanged for `StudentProfileEdit` | `pages/StudentDetail.tsx`, `student/ProfilePictureUpload.tsx` |
| M4 columns start and end together | done: the aside's first section has no top rule (like the main's), and "Points and rankings" moved into the main column | `StudentOverviewTab.tsx` |
| Finding 9 / R1 #14 padding | done: `pb-24 sm:pb-16` on all three profiles (the student's `sm:pb-0` removed the page padding) | `StudentDetail.tsx`, `TeacherProfile.tsx`, `FamilyDetail.tsx` |
| Finding 12 family page | done: e-mail and phone said once (Family information); the header's Login only when it is a different address (else "Login: The same address" in the facts); description "Contact details"; children table "Status" | `pages/FamilyDetail.tsx` |
| Finding 13 candidates | done: when the 20-row cap is reached the count line says "Showing the first N - type a name to narrow"; a child in another family gets "Move to this family..." with a confirm "Move {child} from {family}?" / "Keep {child} in {family}" / "Moving...", then the same `family_link / set_family` write (and its reason dialog when the server asks) | `admin/FamilyMembersManager.tsx` |
| Finding 19 teacher Overview | done: one line "Figures for {month}, from the payroll calculation." beside the month picker; no per-figure period; the six figures in one StatRow (3 columns, 2 on a phone); "Figure unavailable" kept | `admin/teacher/TeacherProfileOverview.tsx` |
| Consistency: header-action weight | done: teacher's "Edit teacher" is outline (no filled button in any profile header); teacher Login shown only when it differs from the e-mail | `pages/TeacherProfile.tsx` |
| Tab strip cut at 375, scroll cue | not done: `UnderlineTabs` (foundation) | Needs the lead |
| A "needs a decision" line, `listUsers` for one e-mail | not done (needs backend) | - |
| Disclosure on long aside sections | not done (the aside is now two short sections) | - |

## Reads changed (before -> after)
- `FamilyMembersManager` candidates: the same `students` select, filters, order and `.limit(20)`; the query function now returns `{ rows, capped }` (rows filtered as before; `capped` = 20 rows came back) instead of the bare array. Key unchanged (`["family-candidates", familyId, search]`); its only other user is an invalidation.
- No other read changed.

## Writes
`git diff d6a3f30e -- src` read: the avatar upload is the same `fetch(.../update-student-avatar)` with the same form data, now also from the header; the family link is the same `money.run(family_link, set_family, {student_id, family_id})`, behind a confirm when the child is in another family. Nothing else.

## Needs the lead
- Fixtures: a student with one open enrolment (with a percent discount) and one ended enrolment; a student with no family; a family whose `linkedUserEmail` equals its `email` and one where it differs; a teacher whose calculate-payroll response lacks `totalHoursActual`; a family-candidates answer of exactly 20 rows with one child in "Tran family".
- Student Tuition tab (finance's, not edited): the review asked whether "Tuition by Class" subtracts the sibling discount twice. From the code it does not: `classBreakdown[].amount_vnd` is the class's base (`calculate-tuition/index.ts:611` "lessons x price"), and `StudentTuitionTab.tsx:408` shows base - sibling. But "= final" ignores the enrolment's own discounts (`net_amount_vnd`, `:612`), so it can disagree with the statement total when a child has both. Finance's call.
- `UnderlineTabs` at 375: the active tab should be scrolled into view, or a fade edge shown (foundation).
