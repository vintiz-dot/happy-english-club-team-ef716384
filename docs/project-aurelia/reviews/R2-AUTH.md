# R2-AUTH - second independent review of package AUTH (the front door)

Reviewer: independent, built nothing here. Read-only; no type-check, build, test run, server or network call. Code read at HEAD of `claude/project-aurelia-hec-transformation-6d741d` (4da6537d); the package files are identical between the round-2 merge `abe7d92e` and HEAD. Round code: `git diff abe7d92e^1 abe7d92e -- src`; package against base: `git diff a553c4d7 HEAD -- <package files>`; old behaviour from `git show a553c4d7:<file>`. Screenshots from `scratchpad/aurelia/review/r4/` (made-up data, reduced motion forced). Motion judged from code, not seen.

## 1. Verdicts

- Sign-in and sign-up (`/auth`): **82/100 - NEEDS REFINEMENT**
- Password reset and claim access (`/auth/reset-password`, `/claim`): **80/100 - NEEDS REFINEMENT**
- System screens (loader, offline, error boundary, not found): **80/100 - NEEDS REFINEMENT**

Every category now rates 4 or better (round 1 had five categories at 2-3), so the "no category under 4" condition is met on all three. None reaches 92: that needs most of the weight at 5, and nothing here is yet exceptional in craft, hierarchy or motion. One new Major (attacker-chosen text shown on the reset page as "the system's own message") must be fixed before this front door is called safe.

## 2. Scoring

### Sign-in and sign-up

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | One serif h1 with its Vietnamese small beneath, then tabs, fields at one rhythm (auth-1280.png x=768, y=50-560); but the brand side has a 230 px void between masthead and mark (y=110-335), the mark reads as a sound wave rather than handwriting, and the logo is still the green JPEG on a white disc, which glows in dark (auth-dark-1280.png x=64-112, y=64-110). |
| Information hierarchy and usability | 15 | 4 | 12.0 | The task is first at both widths (375: email at y≈310, Sign in at y≈545-610, auth-375.png); "Sign in" is no longer said three times as a heading; the Zalo / Facebook note is rendered last, after the demo (`AuthFrame.tsx:150`), where an in-app parent meets it only after failing. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Opacity only at `motionDur.tab`, not on first paint, none at level off (`Auth.tsx:248-254`); mark fades once, 600 ms, nothing loops (`AuthMark.tsx:17-28`). Competent and correct, nothing beyond that. |
| Functional completeness | 15 | 4 | 12.0 | Arrival from a claim fills the login and says the password is saved (`Auth.tsx:64-66,391-406`); errors mapped bilingually with the raw sentence kept (`authErrors.ts:47-65`); the arrival state is never cleared from history, and the "reset email sent" notice is born with its text and focus jumps away from it (`Auth.tsx:191-192,226-233`). |
| Navigation and discoverability | 10 | 5 | 10.0 | Every way in is one step away and routed with intent: forgot mode names the access card for a lost email, Reset's "Request a new link" opens this page in forgot mode (`Auth.tsx:57-59`), a claim lands here with the login filled and focus on the password. |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375, tab labels and button lines stack cleanly (auth-375.png); the demo and in-app note sit well below the fold, which is right. |
| Accessibility | 7 | 4 | 5.6 | Panels no longer tab stops (`Auth.tsx:449,452`), field error regions always mounted (`AuthField.tsx:116-136`), show/hide one name plus `aria-pressed` (`AuthField.tsx:160-162`); `role="status"` notices are still inserted together with their text (`AuthField.tsx:197-205`). |
| Performance | 5 | 4 | 4.0 | Lazy route, no new query; framer-motion and Radix tabs only. |
| Design consistency | 5 | 4 | 4.0 | Same frame, field recipe and BiLine on all three pages; but the public feedback form uses the gold HEC logo and pill choices (feedback-375.png y=30-110, y=670-800) where the front door uses the green favicon and boxed radios. |
| **Total** | | | **82.0** | |

### Password reset and claim access

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | Numbered discs, a 56 px code field, a disabled submit that no longer shouts (claim-1280.png y=730-800, auth-reset-1280.png y=596-666); the expired state is composed (auth-reset-expired-1280.png). At 375 the code helper still runs four lines (claim-375.png y=408-480). |
| Information hierarchy and usability | 15 | 4 | 12.0 | Every claim failure has its own sentence, field and next step (`ClaimAccess.tsx:123-177`); the expired link is named with one primary action. The heading block of Claim still costs 250 px at 375 before step 1 (claim-375.png y=95-290). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Nothing animates beyond the shared skeleton and colour transitions; live match / mismatch on step 3 waits until the second password is as long as the first (`ClaimAccess.tsx:274`), a considerate touch. |
| Functional completeness | 15 | 4 | 12.0 | The failure taxonomy is the best on the front door (rate limit with real minutes, unreachable with Try again, "earlier try may have gone through"); held back by the reset page printing any `error_description` from the address (Major below) and by the "saved, not signed in" link dropping the login it knows (`ClaimAccess.tsx:387-396`). |
| Navigation and discoverability | 10 | 4 | 8.0 | Request a new link, the card link from an expired reset, Already set up? Sign in, Lost the card; the "earlier try" line tells the parent to sign in but offers no link there (`ClaimAccess.tsx:135`, copy `auth.ts:322-326`). |
| Responsive behaviour | 8 | 4 | 6.4 | Placeholder, autofocus and icon tile gone, so the keyboard no longer rises unasked; "Set my password" is still below an 812 px fold (claim-375.png y≈838). |
| Accessibility | 7 | 4 | 5.6 | Claim errors now in their field's described-by region; reset success focuses its message (`ResetPassword.tsx:107-109,223`); expired state is `role="alert"` around an h1. |
| Performance | 5 | 4 | 4.0 | Same two calls, one `context.json()` read as before; no new query. |
| Design consistency | 5 | 4 | 4.0 | Claim and Reset now give the same live match feedback and the same disabled look; the 6 vs 8 password rule remains (owner's decision, stated truthfully on each screen). |
| **Total** | | | **80.0** | |

### System screens

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | 404 at 375 is quiet and well set: mark, eyebrow, serif h1, address in mono, one full-width primary (not-found-375.png); loader, offline and boundary share the disc + h1 pattern in code. |
| Information hierarchy and usability | 15 | 4 | 12.0 | Each says what happened and the one thing to do; 404 for a signed-out visitor says "Go to sign in" (not-found-375.png y=466-526). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Fake growing bar and spinner gone; but the replacement (a track with a brass segment at its start, `AppLoader.tsx:83-85`, `ErrorBoundary.tsx:70-72`) is the visual idiom of a progress bar stuck at 25 %. |
| Functional completeness | 15 | 4 | 12.0 | Offline cold start tells the truth and reloads on reconnect (`App.tsx:138-145`); boundary logging and chunk rule unchanged; the boundary's Back still calls `history.back()` unconditionally (`ErrorBoundary.tsx:122-129`), the bug fixed on 404. |
| Navigation and discoverability | 10 | 4 | 8.0 | 404 Back only with in-app history (`NotFound.tsx:200`); boundary home link hidden while recording. |
| Responsive behaviour | 8 | 4 | 6.4 | 404 at 375 fits with no overflow; loader, offline and boundary not captured at 375 (single column in code). |
| Accessibility | 7 | 4 | 5.6 | Boundary now h1; recorder sentences bilingual (`ErrorBoundary.tsx:89-97`); loader is a polite status whose text is present from mount, so it is not announced (harmless). |
| Performance | 5 | 4 | 4.0 | Loader keyed to three messages, no runtime cost; route fallback still replaces the whole shell (App.tsx, not this package). |
| Design consistency | 5 | 4 | 4.0 | One pattern across the four screens; `FOCUS` restated in OfflineFallback and ErrorBoundary (`OfflineFallback.tsx:107`, `ErrorBoundary.tsx:145`). |
| **Total** | | | **80.0** | |

## 3. Round-1 findings and their state

| R1 finding | State | Evidence |
|---|---|---|
| [Major] Claim: other server answers English-only, wrong next step | Fixed | `ClaimAccess.tsx:66-81,138-157`; copy `auth.ts:327-358` (rate limit with minutes from `retryAfter`, password refused tied to the password field) |
| [Major] Claim: network failure said as "code not valid" | Fixed | `readRedeemFailure` `ClaimAccess.tsx:93-111`; `FunctionsFetchError`/`RelayError`/offline/no `error` field -> `unreachable` with Try again (`:158-159,381-386`) |
| [Major] Claim: saved but sign-in failed strands the parent | Fixed, one gap | Router state `ClaimAccess.tsx:244-251`, notice and prefilled login `Auth.tsx:64-66,391-406`. Gap: the `savedNotSignedIn` link (`ClaimAccess.tsx:387-396`) goes to `/auth` without that state |
| [Major] Empty password fields look filled | Fixed | No placeholder on any password field (`Auth.tsx:295-307`, `ResetPassword.tsx:264-276,316-329`, `ClaimAccess.tsx:330-341`); auth-1280.png y=378-422, auth-reset-1280.png |
| [Major] Reset: expired link loads forever | Fixed | `ResetPassword.tsx:37-49,92-104,145-191`; auth-reset-expired-1280.png. New problem in the same block: Major 1 below |
| [Major] Sign-in heading block of four grey lines, "Sign in" said three times | Fixed | `AuthHeading` h1 at `text-hec-h1`, VI small (`AuthFrame.tsx:165-171`), no sub on sign-in/sign-up (`Auth.tsx:385-388`); auth-1280.png y=50-105 |
| Tab panel a tab stop; focus thrown | Fixed (focus move kept by ruling 7) | `Auth.tsx:449,452,226-233` |
| Field errors not announced | Fixed for fields | `AuthField.tsx:116-136`. Form-level notices still born with text (Minor 3) |
| Claim errors not tied to their field | Fixed | `ClaimAccess.tsx:271-278,295-372` |
| Stale error while retyping | Fixed | `Auth.tsx:236-238,274-277,299-302`; `ClaimAccess.tsx:282-285`; `ResetPassword.tsx:269,321` |
| Unknown error: Vietnamese not a translation | Fixed | `authErrors.ts:64`; `auth.ts:140-151` |
| "Fair" in red | Fixed | `ResetPassword.tsx:245` |
| Show/hide flips name and pressed | Fixed | `AuthField.tsx:160-162`. Leaves `field.hidePassword` (`auth.ts:41`) with no reader |
| Claim at 375: rule twice, submit below fold, keyboard first | Partly | Placeholder and autofocus gone; submit still below 812 (claim-375.png y≈838) |
| Disabled primary grey slab | Fixed | `SUBMIT_DISABLED` `ClaimAccess.tsx:191`, `ResetPassword.tsx:20`; claim-375.png y=838-900 |
| English-only strings | Mostly fixed | Toasts carry VI as description; demo and bootstrap bilingual. Left: bootstrap credentials toast (`Auth.tsx:114-117`), email placeholder (an example address; acceptable) |
| Loader fake progress | Fixed in substance, new idiom problem | `AppLoader.tsx:83-85` (Minor 5) |
| Loader translates unknown messages | Fixed | `AppLoader.tsx:30-42`; callers pass exactly those strings (`ProtectedRoute.tsx:57`, `StartupGuard.tsx:73`, `RouteFallback.tsx:15`) |
| 404 Back leaves app; "my home page" for a visitor | Fixed | `NotFound.tsx:200-201,229-246`; not-found-375.png (no Back on a fresh load, "Go to sign in") |
| Dead and stale code | Mostly fixed | `headingRef` and dead keys removed; new dead key `field.hidePassword`; `src/hooks/useNetworkStatus.tsx` still has no importer (not AUTH's file) |
| Brand mark reads as a growth chart | Fixed; logo part not done | Redrawn (`AuthMark.tsx`); logo still `/favicon.jpg` (Minor 6) |
| (R1 scoring notes) boundary h2 without h1; reloading spinner | Fixed | `ErrorBoundary.tsx:61-75,88-92` |

## 4. New findings (most severe first)

**[Major] 1. The reset page prints any text an attacker puts in the link, labelled "The system's own message"** - `ResetPassword.tsx:37-49` reads `error_description` from the hash or query of whatever address was opened, and `:158-163` renders it under the bilingual label `error.detailLabel` ("The system's own message:") beneath the heading "This reset link has expired or was already used". Any `error`, `error_code` or `error_description` parameter triggers it. So `https://<school domain>/auth/reset-password#error=x&error_description=<any sentence>` shows that sentence, unbounded, on the school's own domain, framed as an official message, to exactly the people who are signed out (parents arriving from Zalo). React escapes it, so it is not script injection, but it is content injection: "Your account is locked. Send the code on your card to 09xx..." would read as the school speaking. It is new in round 2; at a553c4d7 nothing in the address was displayed. Why it matters: the front door is where a family decides whom to trust, and the access-card code is a credential. Fix: do not render `error_description` at all; the heading and body already say everything a parent can act on. If the lead wants the provider's reason kept for the school office, show it only when it equals one of Supabase's known sentences (for example "Email link is invalid or has expired"), compared exactly, and never as free text. Also decide the expired wording from `error_code` (`otp_expired`) and show a neutral "This link could not be used" for any other code, so `error=server_error` is not called "expired". File: `src/pages/ResetPassword.tsx` (and drop `error.detailLabel` use there).

**[Minor] 2. The "saved, not signed in" path drops the login the page knows** - `ClaimAccess.tsx:256-264` sets `savedNotSignedIn` when something throws after `success: true`; its link (`:387-396`) is a plain `<Link to="/auth">`, and the copy (`auth.ts:387-391`) tells the parent to use "the login on your card". The page holds `data.email` at that moment. Why: the one family this path serves has lost its email; ruling 3 exists to hand it over. Fix: keep the email from the answer in a ref beside `saved`, and give this link `state={ { claimArrival: { saved: true, email } } }`, exactly like the `signInErr` branch; the sign-in page already renders it. File: `src/pages/ClaimAccess.tsx`.

**[Minor] 3. Notices are inserted together with their text, and focus is moved away from the one that matters** - `FormAlert` with `tone="notice"` is `role="status"` (`AuthField.tsx:197-205`) and is mounted only when it has text: "Reset email sent" (`Auth.tsx:191-192,432`) and the claim arrival notice (`:392-406`). After "Send reset link", `setMode("login")` also fires the focus effect (`:226-233`), which moves focus to the email field, so a screen-reader user hears "Email, edit" and not that the mail was sent. Fix: keep one always-mounted, empty `role="status"` region at the top of the form side and render notice text into it (as `AuthField` now does for field errors); after a successful reset request, focus the notice (`tabIndex={-1}`) instead of the email field; on claim arrival, add the notice's id to the password field's `aria-describedby`. Files: `src/components/auth/AuthField.tsx`, `src/pages/Auth.tsx`.

**[Minor] 4. The claimed login stays in the tab's history after use** - `Auth.tsx:64` reads `location.state.claimArrival` and never clears it; browser session history keeps `history.state` across reload and back/forward. On a shared family phone, after the parent signs in and later signs out, Back to that entry shows "Your login: <email>" again. Nothing is written to storage by the app, and the address is the family's own, so this is small. Fix: after reading it into state on mount, `navigate(location.pathname + location.search, { replace: true, state: null })` once (a navigation without arguments that matter to auth; ask the lead since it adds a router call). File: `src/pages/Auth.tsx`.

**[Minor] 5. The loader's still line reads as a progress bar stuck at a quarter** - `AppLoader.tsx:83-85` and `ErrorBoundary.tsx:70-72`: a 160 px track (`bg-hec-line`) with a 40 px brass fill at its left end. Track-plus-fill is the progress-bar idiom; on a slow connection it says "25 % and stuck". Fix: drop the track and keep one short brass rule (no background track), or the brass dot alone, centred under the words. Files: `src/components/AppLoader.tsx`, `src/components/ErrorBoundary.tsx`.

**[Minor] 6. Two school logos on the public pages; the front door's is off-palette and glows in dark** - `AuthFrame.tsx:73-85` and `AppLoader.tsx:68-74` use `/favicon.jpg` (green on white JPEG, a white disc on dark paper: auth-dark-1280.png x=64-112, y=64-110), while the public feedback form uses `/reception-tv/assets/logo-gold.png` (`ReceptionFeedback.tsx:54`, feedback-375.png y=30-110), which already matches the brass palette. Fix: one shared `SchoolMark` used by both, pointing at the brass logo (or an SVG from the owner); give it no white background disc in dark. Files: `src/components/auth/AuthFrame.tsx`, `src/components/AppLoader.tsx` (feedback page: tell its owner).

**[Minor] 7. Error boundary Back can leave the app** - `ErrorBoundary.tsx:122-129` calls `window.history.back()` whenever `resetKey` is set; the same bug was fixed on 404 in this round. Fix: show Back only when `window.history.state?.idx > 0` (React Router's index; the boundary may sit outside the router, so read it from `history.state`). File: `src/components/ErrorBoundary.tsx`.

**[Minor] 8. The in-app-browser note comes last** - `AuthFrame.tsx:150` renders `InAppBrowserNote` after the children, i.e. after the access card and the demo. The parents who need it (opened from Zalo) read it only after sign-in has already misbehaved. Fix: render it above the heading (or directly under the tabs) as one quiet line. File: `src/components/auth/AuthFrame.tsx`.

**[Minor] 9. Claim at 375: the submit is still below the fold** - claim-375.png: "Set my password" starts at y≈838 of an 812 viewport; the heading block (title, VI, two-sentence sub, VI) takes y=95-290 and the code helper four lines. Fix: shorten `claim.sub` to one sentence (the steps already say "code, then password"), and set `claim.codeHelp` to one line ("Capitals are added for you"). File: `src/lib/copy/auth.ts`.

**[Minor] 10. "Your earlier try may have gone through... try signing in with it first" gives no way to do that** - `ClaimAccess.tsx:135`, copy `auth.ts:322-326`. The only sign-in link is far below the form. Fix: render a "Sign in" link (with `claimArrival: { saved: false, email: null }` state, so the sign-in page shows "Use the address printed beside Your login") under that line. File: `src/pages/ClaimAccess.tsx`.

**[Minor] 11. Brand side: a 230 px void and a mark that reads as a waveform** - auth-1280.png: nothing between the masthead (y≈86) and the mark (y≈340); the brass stroke (`AuthMark.tsx:31-37`) is three peaks then a flat line, which reads as a heartbeat / sound meter more than handwriting. Fix: either move the mark and line up to sit on a visible baseline grid (masthead, then the editorial block at about 40 % height), or let the stroke be a continuous cursive-like loop of even height without peaks. File: `src/components/auth/AuthFrame.tsx`, `src/components/auth/AuthMark.tsx`.

**[Minor] 12. Code quality: repeated recipes and a missing space** - `LINK_BUTTON` twice (`Auth.tsx:51-54`, `ResetPassword.tsx:15-18`), `SUBMIT_DISABLED` twice (`ClaimAccess.tsx:191`, `ResetPassword.tsx:20`), the brass link class twice in Claim (`:388-393`, `:427-431`), `FOCUS` restated in `OfflineFallback.tsx:107` and `ErrorBoundary.tsx:145`; `ResetPassword.tsx:160` has `className="mb-1 block"viClassName=...` with no space between attributes (it should parse, but it is the kind of thing a formatter or a stricter parser rejects; the lead's type-check will say). `field.hidePassword` (`auth.ts:41`) has no reader. Fix: move the link, disabled and focus recipes into `components/auth/` (or `AuthField.tsx`) and import them; add the space; delete the dead key. Files as named.

**[Minor] 13. One failure said two ways** - sign-in's `error.network` says "the school's server" (`auth.ts:135-139`), Claim's `claim.error.unreachable` "the school's system" (`:360-364`). Fix: one wording in both. File: `src/lib/copy/auth.ts`.

**[Needs the lead, pre-existing] 14. Any ordinary session opens the new-password form** - `ResetPassword.tsx:81-87` treats any session from `getSession` as ready (identical at a553c4d7), and `:145` lets `ready` win over a URL error. On a shared phone signed in as account A, opening an expired reset link meant for account B shows "Choose a new password" and changes A's password, with no word about which account. Not a round-2 regression; record a ruling: either show the signed-in account's login above the form, or prefer the expired state when the address carries an error.

## Verified in code

**a. Auth calls: same arguments as a553c4d7. YES.**
- `Auth.tsx`: `manage-admin-users` `{ action: "checkAdmins" }` (`:94-96`) and `{ action: "bootstrap" }` (`:108-110`) with their result handling, unchanged; demo `signInWithPassword({ email: DEMO_STUDENT_EMAIL, password: demoPass })` (`:144-147`); `signInWithPassword({ email, password })` (`:169`); `resetPasswordForEmail(email, { redirectTo: \`${window.location.origin}/auth/reset-password\` })` (`:186-188`); `signUp({ email, password, options: { emailRedirectTo: redirectUrl, data: { role } } })` with the same `redirectUrl` rule (`:194-199`). Differences are presentational: toasts gained a Vietnamese `description`; the reset-sent toast is replaced by the inline notice; failures go to `setFormError`.
- `ResetPassword.tsx`: `onAuthStateChange` / `PASSWORD_RECOVERY` (`:71-77`), `getSession().then` (`:81-87`, one added line `setSessionChecked(true)`), `updateUser({ password })` (`:123`), the 2 s `navigate("/dashboard", { replace: true })` (`:130-132`). Same.
- `ClaimAccess.tsx`: `functions.invoke("redeem-access-code", { body: { code, new_password: password } })` (`:220-222`) and `signInWithPassword({ email: data.email, password })` (`:240-243`), the local checks and their order (`:207-214`). Same. Changed result handling (as the lead ruled): failures go to `setFailure` instead of `throw`, the body is read once by `readRedeemFailure`, and `navigate("/auth")` gains router state.

**b. YES.** `type UserRole = "family" | "student"` (`Auth.tsx:26`), default `student` (`:69`), two native radios from `(["student", "family"] as const)` (`:326-335`), value only in `options.data.role` (`:198`). `scripts/pgtest/signup-form.test.mjs:13-21` asserts the two-value list, no teacher/admin value, default or type, the exact metadata line, and the staff sentence. Read, not run.

**c. YES, with one note.** The email travels only as `navigate("/auth", { state: { claimArrival } })` (`ClaimAccess.tsx:247-250`), read by `readClaimArrival(location.state)` (`Auth.tsx:64`, `claimArrival.ts:18-27`); never in the URL; the app writes it to no storage. The browser itself keeps `history.state` for the tab, so it reappears on reload or Back (Minor 4).

**d. YES.** The `code` kind is exactly the server's one sentence (`ClaimAccess.tsx:76`), which the function returns for unknown, spent, expired, revoked, locked, staff, short code and any internal failure (`redeem-access-code/index.ts:106-108,126-129,137-144,153-165,221-225`). The 429 is decided before any code lookup (`index.ts:98-100`) and per IP, so "Too many tries" says nothing about a code. `unreachable` is decided from transport and body shape only (`ClaimAccess.tsx:93-111`); since every code outcome is a JSON 400, no code state can produce it. `passwordRefused` ("Your code was accepted, but this password was refused", `auth.ts:349-353`) words a sentence the function already returns only for a live code (`index.ts:168-176`); an attacker who reads the raw response learns nothing new from the page. Sign-in messages: same Supabase answers as the old toasts, mapped.

**e. YES for the form; NO for the text.** The expired state comes from `error` / `error_code` / `error_description` in the hash or query (`ResetPassword.tsx:37-49,145`), or from `getSession` answering with no session plus 2 s (`:92-97`); the slow state at 10 s with no answer (`:100-104`). The form renders only when `ready`, set by `PASSWORD_RECOVERY` or a session from `getSession` (`:73-84`); nothing in the URL can set it. Caveats: any session counts, not only a recovery one (pre-existing, item 14), and the URL's `error_description` is displayed (Major 1).

**f. YES.** No `localStorage`, `sessionStorage` or IndexedDB in any package file (only a comment in `AuthMark.tsx:10`); `chunkReload.ts`'s sessionStorage use is outside this diff and unchanged; `Welcome` (which stores) is not used.

**g. YES.** `oauthReturnPath` is unchanged (not in the diff) and still accepts only a same-origin path starting with one `/` (`src/lib/oauth-return-path.ts:1-11`); `afterAuth()` and the sign-up `redirectUrl` use it as before (`Auth.tsx:78-84,194`). The new router state (`mode`, `claimArrival`) carries no path.

## 5. Genuinely good - keep it

- The claim page now reads the answer instead of passing it through: every server answer is named, the rate limit tells the real wait from `retryAfter`, a lost connection is never "code not valid", and a code refusal after a lost try warns that the earlier try may have worked. This is the most careful failure handling in the app.
- Uniform answers are preserved: the page cannot tell, and does not try to tell, why a code failed.
- The expired reset link is named in plain words with one primary way on and the access card for school logins (auth-reset-expired-1280.png); the checking state is bounded.
- One h1 per screen, Vietnamese small and tight beneath; the brand side carries the only display serif.
- No placeholder dots; disabled submits look disabled, not loud.
- Field errors in always-mounted regions tied by `aria-describedby`; the show/hide control has one name and a pressed state.
- Cross-page routing by intent: Reset -> sign-in in forgot mode; Claim -> sign-in with the login filled and focus on the password.
- Motion discipline: opacity only, nothing loops, level Off honoured, no storage written by the front door.

## 6. Could not judge

- Motion: from code only (screenshots force reduced motion).
- Every failure and success state on screen: none was captured (the preview cannot press a button): the claim failures, the arrival notice on `/auth`, the sign-in errors, the reset "slow" state, reset success, the loader, the offline screen and the error boundary are judged from code.
- auth-375.png shows a blank paper-coloured rectangle over the access-card text at x=328-448, y=762-812. No fixed element in the package sits there and claim-375.png has none; I take it for a capture artifact, but the lead should look once on a real phone.
- System screens at 375 other than 404, and every system screen in dark mode.
- Whether supabase-js clears the hash before `linkErrorFromUrl` reads it on an error redirect (if it did, the "expired at once" path would fall back to the 2 s path; harmless either way).
- Vietnamese quality: mismatches flagged, the language not certified. All 113+ keys are still `draft: true`.

## 7. What it would take to reach the bar (92, no category under 4)

The three interfaces sit at 80-82 with every category at 4. Twelve more points means about three heavy categories at 5. Concretely:

- **All three, first:** fix Major 1 (no free text from the address on screen). Until then Functional completeness for Reset/Claim cannot rise.
- **Visual craftsmanship (20) to 5:** one brass school mark everywhere (Minor 6), the brand side composed on a visible grid with no dead band and a mark that reads as writing (Minor 11), Claim's heading block to two lines at 375 so the submit sits above the fold (Minor 9), the loader line without a track (Minor 5). Then capture the failure states and dark system screens so craft can be judged where parents actually suffer.
- **Information hierarchy (15) to 5:** the in-app-browser line before the form (Minor 8); the "earlier try" line with its own sign-in link (Minor 10); the saved-not-signed-in link carrying the login (Minor 2).
- **Functional completeness (15) to 5:** Major 1, Minor 2, Minor 4, and a ruling on item 14 (whose password the reset form changes).
- **Animation and interaction (15) to 5:** this is judged on purpose, not amount: a state change that keeps focus and announcement together (Minor 3) and a press response on the primary buttons (`Pressable`, `press` duration, off under Calm/Off) would make the interaction feel finished; nothing decorative is needed.
- **Accessibility (7) to 5:** Minor 3 (persistent status region, focus to the notice after a reset request).
- **Design consistency (5) to 5:** one logo and one role-choice style across `/auth` and `/feedback` (or a written reason they differ); one wording for "could not reach" (Minor 13); shared recipes instead of copies (Minor 12).
- **System screens specifically:** boundary Back guarded like 404 (Minor 7), loader idiom (Minor 5), and screenshots at 375 and dark.
