Where I am / next step: built and committed on `aurelia/c1-auth-home`; code review and the two pure suites run (see the end). Next: the lead registers the preview screen, regenerates the preview schema, adds the suite to run.mjs, type-checks and renders (lists below).

# C1 AUTH-HOME: the admin home's top exception, the server balances, sign-in and system screens

Branch `aurelia/c1-auth-home` from `19659c4d`. Written on a shared machine: no tsc, vite, bun, npm or run.mjs here. `node scripts/pgtest/admin-balances.test.mjs` (new, pure) and `node scripts/pgtest/signup-form.test.mjs` (pure) were run and pass.

## What changed and why (one line per finding)

### Admin home
| Finding | Change | Where |
|---|---|---|
| A15 / R4 Major: overdue priced in the browser from every past bill, carried credit ignored, "may be overdue" | Replaced by `public.admin_balances_to_check()` (live, migration 20261130110000), read as the signed-in admin through a narrow typed wrapper (`readBalancesToCheck`, `(supabase.rpc as any)(fn)`, still a method call). Rows shown in the server's order with the server's amount through `Money` (nothing added, netted, rounded or re-sorted in the browser). "May be overdue" and the browser caveat are gone; the badge says "Unpaid" (icon + word). | `src/lib/adminBalances.ts`, `AdminAlerts.tsx` (`useBalancesToCheck`, `balanceRow`, `balanceRowsOf`) |
| States for the balances | Loading: the list's skeleton (and the Start here skeleton). Failed: `ErrorState` "The balances to check could not be read" + Retry (only that read is retried), never "no balances"; the header says "Some of what needs a decision could not be read, so this is not an all-clear" and gives no total. Empty: a quiet "No balances to check" line in Money ("No family, and no child without a family, owes money from bills before <month>"), or the all-clear if nothing else waits. A non-list answer throws (failed read). A 1,000-row answer (PostgREST cap) adds "Not every balance may be listed" (count unknown, so no total). A row with no name / record / amount is counted ("1 balance could not be shown"), never dropped quietly. | `AdminAlerts.tsx`, `adminBalances.ts` |
| Period and definition in words | Each row: "<amount> owed from bills before November 2026[, for the family]", "Unpaid in 3 past months, the oldest August 2026", the owing children (full names). Once beside the Money caption: "Worked out by the server from bills before November 2026: what each family, or child without a family, still owes after every payment recorded on those bills, with a brother's or sister's credit counted against a debt. This month's bills are not included." | `adminBalances.ts` (`owedPeriod`, `unpaidWords`, `balancesDefinition`) |
| Reads removed | `invoices` (every past bill with `students(full_name, family_id)`, paged) and `families` (every family): they existed only for the overdue sum. Kept: ungraded count, held sessions, enrolments, the month's Present marks (paged), the four queue counts, Reports > Checks. | `AdminAlerts.tsx` |
| Brief s.4: lead with the top verified exception, its record, reason and action | New "Start here" block directly under the greeting (first thing on the page on a phone and a desktop): eyebrow "Start here · Money", the record's full name (serif h2), the figure for a queue, the badge, the reason lines, and one primary action (44 px) opening the exact record. Chosen by `chooseLead`: the first VERIFIED row in the list's order of importance (biggest balance, Reports > Checks, bills needing review, open audit items, enrolment requests, ungraded/attendance, reception feedback); a read still running above the first candidate shows the block's skeleton (the lead never jumps from a lesser item to a bigger one); a FAILED read above it is named ("Put first without the balances to check: it could not be read, so something more urgent may be missing"). The list leaves the lead out (said once); each group's number counts the rows under it, so lead + groups = the header's total. | `home/leadException.ts`, `home/LeadException.tsx`, `AdminAlerts.tsx` (`lead`, `leadShownAbove`), `OverviewTab.tsx` |
| Exact record from home | Balance of a family -> `/families/<id>`; of a child with no family -> `/students/<id>?tab=tuition` ("Open the bills"); a single child's low attendance -> `/students/<id>?tab=attendance` ("Open attendance"), its title now the child's full name with the reason in the detail. Queues and agenda rows unchanged (already their own pages / the class / the register). | `adminBalances.ts` (`balanceLink`), `AdminAlerts.tsx` |
| Motion (HEC Welcome, Executive Pulse) | The greeting is the shared `Welcome` (scope `admin-home`, once a Hanoi day, within 600 ms; calm: fade; off: at once). The Start here block's brass left rule draws down once a day (`motionDur.data`, scope `admin-home-lead`; calm: fade; off: at once): the quiet shift of emphasis. Nothing else moves; words, amount and action are usable from the first frame; money never animates. | `OverviewTab.tsx`, `home/LeadException.tsx` |
| R4 minor: Admin tab change waits for the exit (`mode="wait"`, legacy `dur`) | No `AnimatePresence`: the old tab is replaced at once, the new one fades in over `motionDur.page` (opacity only in the system) and only when the tab CHANGES (first load shows at once; `initial` applies on mount only, so nothing replays). Level off: at once. Audit clips keeps its rise. | `src/pages/Admin.tsx` |
| R4 minor: initials take "Cô"/"Thầy" and punctuation | `initialsOf` drops a bracketed note, non-letters, and a leading word of address (Cô, Thầy, Chị, Bà, Ông, Bác, Chú, Dì, Cậu, Mợ, Mr/Mrs/Ms/Miss/Mx/Dr/Teacher) when a name follows; NFC, Vietnamese marks kept. "Cô Nguyễn Thị Lan (admin)" -> "NL", "Thầy Phạm Văn Sơn" -> "PS". "Anh" and "Em" are NOT skipped (also common names). | `src/hooks/useIdentity.ts` (initials only) |
| A26 paged reads | The every-past-bill read is gone (server rpc); the two remaining long reads were already paged (round 5). | - |

### Sign-in and system screens
| Finding | Change | Where |
|---|---|---|
| R2 Minor 6: two logos (`/favicon.jpg` in a white disc vs the gold HEC mark) | One `SchoolMark`: the gold HEC logo (the feedback form's, transparent, no disc), fixed size, hides itself (keeps its space) if the picture cannot load. Used by the sign-in frame (via `AuthFrame` re-export), reset, claim, not found, the loader, and now the offline and error screens (which had no school identity). | `src/components/auth/SchoolMark.tsx`, `AuthFrame.tsx`, `AppLoader.tsx`, `OfflineFallback.tsx`, `ErrorBoundary.tsx` |
| Return destinations | The app's one return destination is `?next=` (OAuth consent -> `/auth?next=`); the owner's rule is that sign-in otherwise lands on the dashboard (Auth.tsx comment, 22 Nov 2026), so no general "from" was added. `?next=` now survives the access-card detour: `/auth` passes the already-checked path (`oauthReturnPath`: same-origin path only) to `/claim`, every "Sign in" link and the post-claim navigation to `/auth` carry it back, and a successful claim lands on it (else `/dashboard` as before). | `Auth.tsx`, `ClaimAccess.tsx` |
| A4: claim success vs claim failure vs network failure | Failures already had their own sentences (code not valid; server not reached + Try again; rate limit; password refused). Success is now said as what happened: the button and an always-mounted polite status say "Setting up..." then "Password saved. Signing you in..."; the toast says "Your password is saved and you are signed in." (EN/VI). | `ClaimAccess.tsx`, `copy/auth.ts` |
| EN/VI on every instruction, failure and next step | First-admin toasts get their Vietnamese; the change-password dialog is bilingual (title, instruction, labels, rule, failures in place tied to their field, success toast); the not-found page says the next step in words; the error screen says what to do when Retry and Reload do not help. | `Auth.tsx`, `ChangePassword.tsx`, `NotFound.tsx`, `copy/auth.ts`, `copy/shell.ts` |
| A31 reset recovery-only gate | NOT built here (needs a real recovery link to prove). `ResetPassword.tsx` is untouched. | - |
| A17 password rules | Unchanged: sign-up, reset, claim and change-password keep the 6 characters each states. | - |

## Auth calls, rpc calls, writes, money

- `Auth.tsx`: `signInWithPassword`, `signUp` (with `data: { role }`), `resetPasswordForEmail`, both `manage-admin-users` invokes, `afterAuth`: unchanged. Changed lines: `:89` `nextSearch` (from the already-checked `oauthNext`, "/" not carried), `:134` and `:143` a `description` on two toasts, `:504` the card link's `to`.
- `ClaimAccess.tsx`: `functions.invoke("redeem-access-code", { body: { code, new_password } })` and `signInWithPassword({ email: data.email, password })` unchanged, same order, same checks. Changed: `:237`/`:259` `setPhase` (label only); `:273` `navigate(signInTo, { state })` = `/auth` plus the checked `?next=` when one came; `:278` toast text; `:279` `navigate(oauthNext ?? "/dashboard")` (identical to before when there is no usable `?next=`); `:442` the submit's stable `aria-label`.
- `ChangePassword.tsx`: `updateUser({ password: newPassword })` unchanged; the two local checks unchanged in order and rule, said in place instead of as toasts; the never-shown `currentPassword` state removed.
- `AdminAlerts.tsx`: the ONE named data change. Added `rpc("admin_balances_to_check")` (no arguments, STABLE, admin-guarded on the server). Removed the past-bills and families reads and the browser arithmetic. No write anywhere in this unit.
- No role check, route permission, migration, edge function or storage key changed. New localStorage keys: none (Welcome's and the lead's once-a-day records use the existing `useFirstArrival` key pattern `hec-arrived:<user>:<scope>`, scopes `admin-home` and `admin-home-lead`).

## Preview: URLs, clicks, expected

Registration and schema first (Needs the lead 1-2). Admin home over the made-up school, `screen=c1-admin-home`:

1. `?screen=c1-admin-home` (390 and 1280): under "Good morning/afternoon/evening" and the sentence "N items are waiting for a decision: 3 balances to check and M more.", the Start here block: "START HERE · MONEY", "Gia đình Hoàng", Unpaid badge, "4.200.000 ₫ owed from bills before <this month>, for the family", "Unpaid in 3 past months, the oldest <3 months ago>", "Nguyễn Hoàng Phương Thảo Nguyên", button "Open the family". Money group below lists Trần Minh Quân (1.350.000 ₫, "Open the bills") then Nguyễn family (850.000 ₫), the definition beside MONEY. Click "Open the family" -> `/families/fam-2`; Back -> home. Click Trần Minh Quân -> `/students/stu-quan?tab=tuition` (Tuition tab open).
2. `&balances=none`: Money shows "No balances to check" (leaf tick, no figure); once the checks have finished (Start here shows its skeleton until then), Start here is "Problems in Reports > Checks" with the same figure as the menu's Reports badge -> `/admin?tab=reports&view=checks`. Add `&problems=0`: Start here becomes the first non-empty queue (or teaching row) of the world's data.
3. `&balances=failed`: ErrorState "The balances to check could not be read" with Retry at the top of the list; header "Some of what needs a decision could not be read, so this is not an all-clear."; Start here (if another row qualifies) says "Put first without the balances to check: it could not be read...". No "no balances" anywhere.
4. `&balances=cut`: 1,000 made-up families listed (largest first), plus "Not every balance may be listed" (muted, Open Finance); the header gives no total.
5. `&balances=odd`: three balances plus "1 balance could not be shown".
6. `&balances=loading`: list skeleton and the Start here skeleton ("Finding what needs a decision first" for screen readers); nothing claims zero.
7. `&state=error`: every read fails: both ErrorStates, no lead, no total. `&state=empty`: all-clear EmptyState naming "No balances to check from bills before <month>".
8. Motion (not reduced): first visit of the day the greeting line rises in and the brass rule draws down the Start here block once; reload: both simply there. Admin menu: Home -> Finance -> Home: the new tab appears at once and fades in (320 ms) with no wait for the old one.
9. Account initials in the header for "Cô Nguyễn Thị Lan (admin)": "NL".

Sign-in and system screens (`preview/visual-ux/screens/auth.ts`):

10. `?screen=auth` 390/1280, light and dark: gold HEC mark beside "Happy English Club" (no white disc). `&next=/oauth/consent?client=preview`: the "Use my access code" card links to `/claim?next=%2Foauth%2Fconsent%3Fclient%3Dpreview`.
11. `?screen=claim&claim=ok&next=/oauth/consent`: submit a code and two equal 6+ character passwords: button "Setting up..." then "Password saved. Signing you in..."; success toast "Your password is saved and you are signed in." (+ VI); lands on `/oauth/consent`. Without `&next`: lands on `/dashboard`. `&claim=bad`: "That code is not valid..." under the code. `&claim=nonet`: "We could not reach the school's server..." with Try again (three different sentences). `&claim=ok&login=bad`: `/auth` with the saved notice, `?next=` kept.
12. `?screen=claim&next=https://example.invalid` (or `//x`): the helper refuses it, so nothing is carried: every Sign in link is plain `/auth` and a successful claim lands on `/dashboard`. Never off-site.
13. `?screen=not-found` signed out: mark, "This page does not exist", the address, "Sign in first: your home page then shows everything you can open." (+ VI), "Go to sign in".
14. Loader, offline and error screens: the same mark and name at the top (offline and error) / centred (loader). Error screen body ends "If it keeps happening, go to your home page and open it again from there." (+ VI).
15. Change password (account menu, any signed-in screen): bilingual dialog; mismatched entries -> "The two passwords do not match." under the second field; 5 characters -> "This password is too short..." under the first.

## Needs the lead

1. Register the screen: in `preview/visual-ux/screens/index.ts` add `import { C1_AUTH_HOME_SCREENS } from "./c1authhome";` and `...C1_AUTH_HOME_SCREENS,` in `SCREENS`.
2. Regenerate the preview schema so the fake client knows the rpc: `node preview/visual-ux/build-schema.mjs` (schema.generated.ts predates migration 20261130110000; until then every variant shows the failed state, "unknown rpc").
3. `scripts/pgtest/run.mjs`: add `{ name: "admin balances", file: "admin-balances.test.mjs", migrations: [] }`.
4. `src/integrations/supabase/types.ts`, `Database["public"]["Functions"]`: add
   ```ts
   admin_balances_to_check: {
     Args: Record<PropertyKey, never>
     Returns: {
       family_id: string | null
       student_id: string | null
       display_name: string
       child_names: string | null
       payable_vnd: number
       months_unpaid: number
       oldest_unpaid_month: string | null
     }[]
   }
   ```
   then the wrapper can drop `as any` (`AdminAlerts.tsx` `useBalancesToCheck`).
5. One mark app-wide: `Layout.tsx:213,292,299` and `student/home/HomeGreeting.tsx:67` still use `/favicon.jpg`; use `SchoolMark` from `@/components/auth/SchoolMark` (or the same constant) so the shell matches the front door.
6. Asset: `SCHOOL_MARK_SRC` points at the reception display's copy (`/reception-tv/assets/logo-gold.png`, 480 x 424, 60 KB). Copy it to `public/images/hec-mark-gold.png` (ideally a 128 px wide copy, a few KB, for the loader) and change that one constant.
7. `navigation-reachability.test.mjs` / `breadcrumbs.test.mjs` read in-app links: the home now links `/students/<id>?tab=tuition` and `?tab=attendance` (both existing StudentDetail tabs) and `/families/<id>`. Run them.
8. Type-check items to look at: `Admin.tsx` (`ease` tuple in a framer `transition`, as Welcome does), `LeadException.tsx` (`Button asChild` + `Link`), `ChangePassword.tsx` (`React.FormEvent` without a React import, as Auth.tsx does), `useIdentity.ts` (`\p{L}` with the `u` flag, ES2020 target).

## Needs backend / owner

- None blocking (the function is live). Small, later: the function could also return the month it counted "before" (e.g. a `before_month` column); the screen names the month from the Hanoi day on the device, which on a device with a wrong clock, at the very turn of a month, could name a different month than the server used.
- Owner: whether the admin's "Start here" order (balances before Reports > Checks) is the one wanted.

## Code review (medium) and what was done

| Finding | Done |
|---|---|
| Important: when the only balance is the Start here row, the definition of a balance was shown nowhere | Start here shows it when it is the only balance; the list shows it beside Money otherwise (once on the page). |
| ChangePassword: a late answer after closing could put an old error / busy state into the reopened dialog | A per-try counter: closing starts afresh; a late failure is said once as a toast, a late success still toasts (the password did change). |
| A refused `?next=` became "/" and was carried, so a claim ended on "/" instead of the dashboard | A refused value is no destination on the claim page and is not carried by sign-in (sign-in's own `afterAuth` is unchanged). |
| Audit clips lost its rise on first load | Restored: outside the system it rises on every mount as before. |
| Not-found said the signed-in sentence while the session was still loading | The next-step line waits for the session. |
| Claim steps announced twice (button name + status region) | The submit keeps one name (`aria-label`, `aria-busy`); the status region says each step. |
| Month named from the device's Hanoi day, the server's `now()` counts | Not changed (needs the function to return its month): above. |
| The new suite is not in run.mjs | Needs the lead 3. |
- A31 (reset gate) stays for a session that can test a real recovery link.

## Unfinished

- Nothing rendered or type-checked here (shared machine). Vietnamese drafts added: `toast.allSet` (changed), `toast.bootstrapDone`, `toast.bootstrapFailed`, `toast.passwordChanged`, `claim.signingIn`, `notFound.next`, `notFound.nextSignedOut`, `change.*` (7), `error.body` (shell, changed): all `draft: true`, for the B6 reader list.
