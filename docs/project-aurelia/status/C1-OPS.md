Where I am / next step: C1 OPS built and committed on aurelia/c1-ops (written, not run: no tsc, vite or suites on this shared machine). Next: the lead registers the fixtures, type-checks and renders the states below.

# C1 OPS: reception, admissions, operations

## What changed and why

| Finding | Change | File |
|---|---|---|
| Brief: reception leads with the next task | New "Next at the desk" section above the tabs: enrolment requests waiting (head count read from `enrollment_requests`, status pending; a failed read says "failed read, not an empty queue" with Try again), feedback the sender agreed to show and nobody approved (opens the Feedback tab: the tab strip is now controlled), access cards (way in to Data; no count: no queue exists to count), the visitor form | `src/components/admin/tabs/ReceptionTab.tsx` |
| Brief: open the feedback form from Reception > Screen | "Visitor feedback form" row at the top of The screen tab (new tab, what it is for); also in the queue and, as before, in Feedback | same |
| Brief: thank-you says what happens next | "What happens next" in English and Vietnamese, worded by whether the sender ticked the TV consent. Consent text, payload, failed-send keep-and-retry were already right and are unchanged | `src/pages/ReceptionFeedback.tsx` |
| Brief: decided request shows who/when | "Recently decided" (last 8): full name, class, approved / declined badge, decision date, "by an administrator" when `resolved_by` is set. Separate read; its failure never blocks the queue | `src/components/admin/EnrollmentRequestsManager.tsx` |
| R4 carried: wallet cash 0 while the read is paused offline | `cashQuery.data === undefined` (paused or not started) now shows "Cash not loaded yet" in English and Vietnamese, with a different sentence offline; no figure, no buttons | `src/components/student/StudentWallet.tsx` |

Already fixed by rounds 2-3 and checked against the code, no change needed: M3 / M4 (Automation shows the schedule function once; generator counts), M5 (real requests page heading), m2 (badge under the title below `sm`), m10 (`lang="vi"` on the form), repair tool retry state, sync card empty state. Child name and class are in both the table and the phone rows.

## Writes untouched

No `.insert`, `.update`, `.rpc`, `.delete` or `functions.invoke` was added, removed or edited. Two READS were added (head count of pending requests; last 8 decided requests). The feedback insert payload, the approve / decline order, the display token handling, the `reception-feed` contract and the public `/feedback` route are untouched.

## Preview URLs and clicks (fixtures: `preview/visual-ux/screens/c1ops.ts`)

1. `?screen=c1ops-reception` at 390 and 1280. Expect: "Next at the desk" with "2 families are waiting for a decision" + "Open the requests" (primary), "1 message the sender agreed to show on the screen, not approved yet" (the second fixture message has no consent and is not counted) + "Review the messages", "Open access cards", "Open the feedback form". Click "Review the messages": the Feedback tab opens. `&state=error`: the first row says "Could not be counted..." with Try again.
2. `?screen=c1ops-reception&rtab=The screen`: first block is "Visitor feedback form" with the button; it opens `/feedback` in a new tab.
3. `/feedback` signed out (screen `feedback`): tick consent, send; the thank-you shows "What happens next" with the "may be shown if approved" wording; "Send another" resets. Untick, send: "not shown on the reception screen" wording. With the network off: Send shows "Try again", the text stays.
4. `?screen=c1ops-requests-decided`: two waiting rows (the long Vietnamese name whole), then "Recently decided": approved with date, declined with the long name, one "Decision date not recorded". `&state=empty`: "No request is waiting". `&state=error`: ErrorState with Retry. Approve a waiting request: toast, it moves to Recently decided after the refetch.
5. Wallet: `?screen=student-home&economy=1`; open devtools > Network > Offline BEFORE loading: "Cash not loaded yet / Chưa tải được số tiền" with the offline sentence, no 0, no Withdraw/Deposit. Back online it loads on its own.

## Needs the lead

- Register the fixtures: in `preview/visual-ux/screens/index.ts` add `import { C1OPS_SCREENS } from "./c1ops";` and `...C1OPS_SCREENS,` in `SCREENS`.
- Type-check: `UnderlineTabs` controlled `value` / `onValueChange` (Reception), `StatusBadge` children as a ternary, `.order(..., { nullsFirst: false })` on a `as any` table read, `cashQuery.fetchStatus` (react-query v5).
- `docs/project-aurelia/PREVIEW_SCREENS.md` lists the new screen ids (`c1ops-reception`, `c1ops-requests-decided`).
- `Section.tsx` m1 (heading squeezed beside its action at 375): `basis-full sm:basis-auto` on the text block. Not mine.
- `SessionGeneratorConfirm.tsx` is imported by nothing (from the previous round).

## Needs backend / owner

- "Who" decided a request is an id (`resolved_by`); showing a name needs a read of that account's name (no policy was checked). Today it says "by an administrator".
- Access cards have no "to print" queue in the data, so the desk shows no count for them rather than invent one.

## Unfinished

- `src/components/admin/stars/*` (Stars Sync inner sections onto `Surface` / `StatusBadge`): the two files are 1,076 and 995 lines and the Stars Sync rules in AGENTS.md make them risky to restyle unseen; left as they are, still `hec-*` tokens.
- Pending-transactions count in the wallet still ignores a failed read (shows nothing, never a wrong number).
