# Security review

What this is: the security and data-safety state of the Aurelia branch against the code before it (`a553c4d7`), from the independent engineering review (`reviews/QA-ENGINEERING-1.md`, head `ba64bcf6`) and the lead's own diff reading of every corrective round merged after it. It was done by reading code and diffs. Nothing here was tested against the live system, and nothing in this project has been deployed.

## What did not change

Verified by diff in `QA-ENGINEERING-1.md` sections 1, 2, 4 and 5:

- Nothing under `supabase/` (migrations, policies, edge functions), `drizzle/`, `hec-docs/`, `hec-files/`, `public/reception-tv/`, `src/integrations/`, `src/content/`, `src/components/leaderboard/`, `package.json` or the lockfiles. No migration was written or applied. No function was deployed.
- No write call was added. Every changed write keeps its table, arguments and filters. The only removed writes were in deleted files that nothing imported.
- No money arithmetic is new. Money lines that changed were moved unchanged or are display only. The pricing module, the payroll function and the payment functions are untouched.
- `ProtectedRoute` and `useAuth` are unchanged. No route was removed or given a wider guard. Sign-in, sign-up, password reset and access-code redemption make the same calls with the same arguments (compared call by call in `status/AUTH.md`, rounds 1 and 2).
- Voice: no threshold, attribution rule or enrolment step changed; no voiceprint is read, stored or sent anywhere new (`status/VOICE.md`, `reviews/R1-LESSON-INTELLIGENCE.md` section 4).
- Preview screens use made-up names and rows only; the fake database client refuses any table, column or function the real schema does not have.

## What changed that touches access or safety

| Change | Why | Effect |
|---|---|---|
| The "Use Test Admin" button and its hard-coded e-mail and password were removed from the create-administrator form | A password in source is a password in the public site bundle | The shortcut is gone from the branch. **The password is still in the live site and in git history, and the account existed in production (migration of Oct 2025). The owner must delete that account or change its password.** |
| A review file quoted that password | Found by the engineering review | Replaced with "[removed]" in the file. It remains in this branch's unpushed history of that one file; the same string is already in the repository's history through the source file. |
| `/feedback` added to the public paths | A signed-out visitor scanning the reception QR code was sent to sign-in; the form and its anonymous insert were built to be public (migration `20261116090000`) | A signed-out person can open the feedback form. Nothing else became public. |
| One admin route added: `/admin/enrollment-requests` | The approval queue had no page of its own | Guarded `allowedRole="admin"`, so the admin unlock gate applies. |
| The admin menu links eight pages that had no visible entry | Zero-manual-URL rule | Every one already admitted an admin by address. Four of them are teacher-or-admin pages that do not ask for the admin unlock prompt; the menu now makes that visible. Whether those four should require the unlock for an admin is the owner's decision. |
| Going offline no longer replaces the app with an offline screen | A running lesson recording or unsaved work was lost on every drop | Saves made while offline fail and each screen must say so. Every write read by the engineering review reports its error. |
| The shared destructive-confirm dialog stays open and shows the failure when its action fails | It used to close whatever happened | A failed delete or reversal is no longer silent. |
| Early-bonus reversal stops at the first failed step | Before, a failed "mark as reversed" was ignored and the minus 5 points were still written, so a retry could take the points twice | Same two writes, same arguments. Approved by the lead as a fix (30 Nov). |
| Reads that used to treat a failure as "nothing" now fail visibly (family attendance, the grading list, the register, class settings, bank details, the student streak, assignment analytics) | A failed read could show zeros, "all present" or blank fields that Save would then write | No read gained a table, a column outside its own table's, or a wider filter. Each is named in `IMPLEMENTATION_LEDGER.md`. |
| The class page counts "enrolled today" with its own dated head-count on `enrollments` | It borrowed a cache two components filled differently | One new read, as the signed-in admin, count only. |

## Open findings

| # | Finding | State |
|---|---|---|
| S1 | The test-admin account may still exist with a known password | Owner: delete it or change the password. Not something this project can or should do. |
| S2 | `fetchAccessibleClasses` ignores the error of its four reads, so a teacher can silently lose a class from "My classes" and the grading count | Being fixed in the teacher pages corrective round (throw on error). |
| S3 | A model-written line is shown to a child as "Your teacher says", beside machine-made speaking figures, on the student's lesson page. Live today, older than this project | The label is being corrected on the branch. Whether a child should see these at all is the owner's decision (`KNOWN_ISSUES.md`). |
| S4 | A teaching assistant is told "nothing was recorded" when row-level security hides the recording | Being fixed in the Lesson Intelligence corrective round. No data leaks; the sentence is untrue. |
| S5 | Video homework could be graded through the text panel, skipping the approval function that writes the grade, points and report in one transaction | Being fixed in the teacher pages corrective round. Introduced by this project's "To grade" queue; not shipped. |
| S6 | Retry after a failed points award could award twice | Being fixed in the teacher pages corrective round (no blind retry). Not shipped. |
| S7 | Privacy sentences on recorder screens ("never leaves the school laptop", "kept 3 hours") may not match the server pipeline | Not touched: the wording is the owner's. Every sentence is listed with file and line in `reviews/R1-LESSON-INTELLIGENCE.md`, answer (h). |
| S8 | Password length rules differ between screens (6 and 8) | Unchanged; each screen states its own rule. Owner decides one rule. |

## Not done

- No penetration test, no test of row-level security against a real database, no check of the live site.
- No dependency audit; no dependency was added or upgraded.
- The preview harness (`preview/visual-ux/`) has its own Vite config and the site's `vite.config.ts` does not mention it, so it should not be in the site build. That is read from the config, not proven by a production build, which has not been run.
