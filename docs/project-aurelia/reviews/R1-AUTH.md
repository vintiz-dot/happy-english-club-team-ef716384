# R1-AUTH - independent review of package AUTH (the front door)

Reviewer: independent, built nothing here. Read-only; no database or network service queried. Code read at HEAD of `claude/project-aurelia-hec-transformation-6d741d` (AUTH merged, plus T11 r2 `ecd7b3f7` for offline). Old behaviour from `git show a553c4d7:<file>`; builder's diff `git diff 3469247a aurelia/auth -- src/` (no auth file differs between a553c4d7 and 3469247a). Screenshots from `scratchpad/aurelia/review/w/`. Motion judged from code, not seen.

## 1. Verdicts

- Sign-in and sign-up (`/auth`): **72/100 - NEEDS REFINEMENT**
- Password reset and claim access (`/auth/reset-password`, `/claim`): **63/100 - NEEDS REFINEMENT**
- System screens (loader, offline, error boundary, not found): **77/100 - NEEDS REFINEMENT**

## 2. Scoring

### Sign-in and sign-up

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12.0 | Calm, token-true two-part page (auth-1280.png), but the form column opens with four stacked grey lines ("Welcome back / Chào mừng... / Sign in with... / Đăng nhập...") before the tabs, "Sign in" is said three times (sub, tab, button), two display serifs compete (hero `<p>` left, `h1` right), and the password field shows a fake typed value (placeholder dots). |
| Information hierarchy and usability | 15 | 3 | 9.0 | The task (email, password, Sign in) is above the fold at 375 and 1280, but the heading block and tab strip say the same thing twice; stale errors stay while the person retypes (`Auth.tsx:254-255`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Opacity-only fades at `motionDur.tab`, none on first paint, none at level off (`Auth.tsx:230-236`); mark fades once per mount, 600 ms (`AuthMark.tsx:23-25`); nothing loops. Focus is pulled off a tab the person just activated (`Auth.tsx:214-220`). |
| Functional completeness | 15 | 4 | 12.0 | Form paints at once; every failure that was a toast is now in place; nothing swallowed. Unrecognised server errors get a Vietnamese line that is not a translation of the English shown (`authErrors.ts:20`). |
| Navigation and discoverability | 10 | 4 | 8.0 | Forgot, Back to sign in, access card and demo all reachable; the card is named in forgot mode where it matters. |
| Responsive behaviour | 8 | 4 | 6.4 | 375: brand row 40 px, Sign in button ends at about y=665 of 812 (auth-375.png); no overflow. |
| Accessibility | 7 | 3 | 4.2 | Labels above fields, radios native, show/hide named. But the tab panel is an extra tab stop (`UnderlineTabs.tsx:115`, Radix Content tabIndex 0), the email field error is `aria-live` on a node inserted with its text (`AuthField.tsx:46`), and show/hide flips both its name and `aria-pressed`. |
| Performance | 5 | 4 | 4.0 | Lazy route; adds framer-motion, Radix tabs and the copy module to the chunk, nothing heavy (`kidVideo.ts` imports nothing). |
| Design consistency | 5 | 4 | 4.0 | Same frame, field recipe and BiLine across the three pages; uses `UnderlineTabs` rather than a new tab component. |
| **Total** | | | **71.6** | |

### Password reset and claim access

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12.0 | Clear numbered steps and a big code field (claim-375.png), but the disabled submit is a flat grey slab that is the loudest thing on both pages (auth-reset-1280.png y=700-768, claim-375.png y=905-972), and reset's empty fields again look filled (placeholder dots). |
| Information hierarchy and usability | 15 | 3 | 9.0 | Claim states the 8-character rule twice (placeholder and helper, `ClaimAccess.tsx:151,158`); reset's "checking" state can sit forever on a skeleton that promises a form (`ResetPassword.tsx:83-111`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | No motion added beyond shared skeleton; nothing loops. |
| Functional completeness | 15 | 2 | 6.0 | For a locked-out parent the failure paths are the product, and three of them mislead: a rate limit or a refused password is shown in English only with "check the code" advice; a network failure reads as "That code is not valid"; a successful claim whose sign-in fails sends the parent to `/auth` with an English toast and no login email. Expired reset links are never named. |
| Navigation and discoverability | 10 | 4 | 8.0 | "Request a new link", "Back to sign in", "Already set up? Sign in" and "Lost the card?" are all present. |
| Responsive behaviour | 8 | 3 | 4.8 | Claim at 375 puts "Set my password" below an 812 px fold, and `autoFocus` on the code field raises the keyboard before the parent has read step 1. |
| Accessibility | 7 | 3 | 4.2 | Claim field errors set `aria-invalid` but the message is not tied to the field (`ClaimAccess.tsx:126-146`); after reset succeeds focus falls to `body` (the form unmounts). |
| Performance | 5 | 4 | 4.0 | No new queries; same calls. |
| Design consistency | 5 | 3 | 3.0 | Reset gives live strength and match feedback; claim, the harder flow, gives none; two password rules on one front door. |
| **Total** | | | **63.0** | |

### System screens

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | 404 is quiet and well set: eyebrow, serif title, address in mono, one primary (not-found-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12.0 | Each screen says what happened and what to do; error boundary leads with Reload. |
| Animation and interaction (code) | 15 | 3 | 9.0 | The loader's brass line is a progress bar that measures nothing: it grows to 90 % over 6 s and waits (`AppLoader.tsx:229-236`); error "reloading" still spins (`ErrorBoundary.tsx:65`, motion-safe only, ignores level Calm/Off). |
| Functional completeness | 15 | 4 | 12.0 | Offline no longer unmounts (`App.tsx:133-145`); cold start shows the full screen and reloads on reconnect; boundary logging and chunk rules unchanged. Unknown loader messages get the Vietnamese "Đang tải" under any English (`AppLoader.tsx:180`). |
| Navigation and discoverability | 10 | 4 | 8.0 | 404 has home and back; error boundary has a way home (hidden while recording). |
| Responsive behaviour | 8 | 4 | 6.4 | Layouts are single-column and wrap; no system screen was captured at 375 (see section 5). |
| Accessibility | 7 | 4 | 5.6 | Live regions present on loader, offline notice (always mounted) and fallback. Error boundary title is `h2` with no `h1` on the page; recorder-busy sentences are English only. |
| Performance | 5 | 4 | 4.0 | Route fallback delays words 200 ms but still swaps the whole screen (shell included) for blank paper, because Suspense sits above every route (`App.tsx:169`). |
| Design consistency | 5 | 4 | 4.0 | Same paper, mark and BiLine pattern as the front door. |
| **Total** | | | **77.0** | |

No interface reaches 90 and each has categories under 4.

## 3. Findings (most severe first)

**[Major] Claim: any server answer other than the uniform one is English-only and comes with the wrong next step** - `ClaimAccess.tsx:45` returns `{ en: error, vi: "" }` plus `claim.error.next` ("Check the code on the card and try again"). The function's other answers are `Rate limit exceeded. Please try again later.` (`_lib/rate-limit.ts:85`, status 429) and `Could not set that password. Please try another.` (`redeem-access-code/index.ts:176`). Why: a Vietnamese parent who is rate-limited is told, in English, to keep retrying the code, which feeds the IP limit and the per-code lock; a parent whose code was accepted but password refused is told the code is the problem. Fix: in `claimErrorWords`, match those two exact sentences (add `claim.error.rateLimited` and `claim.error.passwordRefused` to `src/lib/copy/auth.ts` with their own Vietnamese and next steps: "Wait about 15 minutes, then try once more" / "Choose a different password; your code still works"), set `field: "password"` for the second, and for any other unknown message show Vietnamese "Đã có lỗi" plus a neutral next step that does not blame the code. Presentation only; `submit` stays byte-identical. Files: `src/pages/ClaimAccess.tsx`, `src/lib/copy/auth.ts`.

**[Major] Claim: a network failure tells the parent their code is invalid** - `ClaimAccess.tsx:77-84` (unchanged from a553c4d7): when `invoke` fails to reach the server, `fnErr.context.json` is absent, so `detail` stays the uniform "That code is not valid ... ask the school for a new one". Why: a parent on weak mobile data is sent back to the front desk for a new card they do not need. Fix (needs the lead's ruling, because it touches the byte-identical block): before the uniform fallback, if `!navigator.onLine` or `fnErr.name === "FunctionsFetchError"`, throw the `error.network` sentence instead; alternatively, keep the block and, in `claimErrorWords`, show the uniform sentence with an added line "If you are offline, connect and try again before asking the school" whenever `navigator.onLine === false`. File: `src/pages/ClaimAccess.tsx`.

**[Major] Claim: success whose automatic sign-in fails strands the parent without their login** - `ClaimAccess.tsx:93-97`: on `signInErr` it toasts, in English only, "Password set - please sign in with your new password." and navigates to `/auth`, which does not show or prefill `data.email`. The page's own header says these families have lost both password and email. Why: the parent now has a working password and no idea which email to type, on a page in a language they may not read. Fix (ruling needed; the navigate arguments are in the byte-identical list): pass `{ state: { email: data.email, claimed: true } }` and let `/auth` prefill the email and show a bilingual `role="status"` notice "Your password is set. Your login is <email>. Sign in below." Until ruled, at least record it under "Needs the lead". Files: `src/pages/ClaimAccess.tsx`, `src/pages/Auth.tsx`.

**[Major] Empty password fields look already filled** - `Auth.tsx:275`, `ResetPassword.tsx:158,213` `placeholder="••••••••"`; seen in auth-1280.png, auth-375.png, auth-dark-1280.png (password field) and auth-reset-1280.png (both fields, with the button still disabled and no strength meter, proving they are empty). Why: a parent believes the browser saved the password, presses Sign in and gets "do not match"; on reset the disabled button has no visible reason. Fix: remove the bullet placeholders (the label and the rule helper already say what to type); no placeholder on password fields. Files: `src/pages/Auth.tsx`, `src/pages/ResetPassword.tsx`.

**[Major] Reset: an expired or used link shows a loading skeleton forever** - `ResetPassword.tsx:83-111`: `ready` turns true only on `PASSWORD_RECOVERY` or an existing session; nothing ever ends the checking state, and the hash Supabase returns for a bad link (`#error=access_denied&error_code=otp_expired&error_description=...`) is never read. The skeleton promises a form that will not come; "If this takes more than a few seconds, the link may have expired" is the only hint. Why: the expired link is the commonest reset failure and the page never says it plainly. Fix: on mount, read `window.location.hash` (presentation only, no new call) and if it carries `error_code`, render a failed state: "This reset link has expired or was already used" (bilingual) with a primary "Request a new link" (to `/auth`, forgot mode) and the access-card link; also after 8 s without `ready`, swap the skeleton for the same failed state. Listener and `getSession` stay as they are. Files: `src/pages/ResetPassword.tsx`, `src/lib/copy/auth.ts`.

**[Major] Sign-in heading block is a stack of four similar grey lines and repeats "Sign in"** - auth-1280.png y=50-195 and auth-375.png y=95-220: title, its Vietnamese at body size, the sub, its Vietnamese, then a tab "Sign in", then a button "Sign in". The Vietnamese title (`viClassName="mt-2 font-sans text-hec-body"`, `Auth.tsx:359`) is the same size and colour as the English sub below it, so the eye reads four sentences, not a heading. Meanwhile the brand side carries a `text-hec-hero` line, so two display serifs compete at 1280 (DESIGN_CONTRACT: one hero per landing page). Why: this is what makes it read as a styled form rather than a premium front door. Fix: drop `login.sub` in login mode (the tab and button already say it) or merge it under the title; set the title's Vietnamese at `text-hec-small` tight under the serif; on `lg` reduce the form `h1` to `text-hec-h1` so the brand hero is the single display line. Files: `src/pages/Auth.tsx`, `src/components/auth/AuthFrame.tsx`.

**[Minor] Sign-in tab panel is an extra tab stop, and activating a tab throws focus away from it** - `UnderlineTabs.tsx:115` (Radix `TabsContent` is `tabIndex=0`) and `Auth.tsx:214-220`. Keyboard path: tab, panel (nothing to read), email. Pressing Enter on "Create account" moves focus to Email, so the new heading "Join Happy English Club" is never announced. Fix: pass `tabIndex={-1}` on the two `UnderlineTabsContent` in `Auth.tsx` (the shared component stays untouched), and only move focus to the email field when the change came from the forgot / back links, not from the tab list. File: `src/pages/Auth.tsx`.

**[Minor] Field errors may not be announced** - `AuthField.tsx:46` puts `aria-live="polite"` on a `<p>` that is inserted together with its text; most screen readers do not announce a live region born with content. Affects the school-login refusal (the one field error on `/auth`) and reset's mismatch. Fix: keep an always-mounted, empty `aria-live` container per field and render the error text into it, or move focus to the field with the error on submit. File: `src/components/auth/AuthField.tsx`.

**[Minor] Claim errors are not tied to their field** - `ClaimAccess.tsx:126-179`: `aria-invalid` is set on code / password, but the sentence is only in the form-level alert, so the field's description does not carry it. Fix: pass `error={codeError ? words.text : null}` (and the password equivalent) into `AuthField`, keep the form alert only for `field: null`. File: `src/pages/ClaimAccess.tsx`.

**[Minor] Stale error stays while the person retypes** - `formError` clears only on submit or mode switch (`Auth.tsx:155,225`); the school-login refusal keeps `aria-invalid` on the email field after it has been corrected. Fix: clear `formError` in the email / password `onChange`. File: `src/pages/Auth.tsx`.

**[Minor] Unknown error: Vietnamese line is not a translation of the English line** - `authErrors.ts:20` pairs the raw server English with `error.genericNext.vi` ("Đã có lỗi. Hãy thử lại...") whose English is never shown; a reader comparing the two lines sees two different messages. Fix: render the raw English, then the full `error.genericNext` pair (en + vi) as the `next` line, as Claim does. Files: `src/components/auth/authErrors.ts`, `src/pages/Auth.tsx`.

**[Minor] Strength meter says "Fair" in red** - `ResetPassword.tsx:130-137,174-182`: 6-7 characters label "Fair" while the bars are `bg-hec-danger-fill`. Fix: danger only for "Too short"; warn for "Fair". File: `src/pages/ResetPassword.tsx`.

**[Minor] Show / hide button changes both its name and `aria-pressed`** - `AuthField.tsx:74-75`: read as "Hide password, toggle button, pressed". Fix: keep a fixed `aria-label="Show password"` with `aria-pressed`, or keep the changing label and drop `aria-pressed`. File: `src/components/auth/AuthField.tsx`.

**[Minor] Claim at 375: rule said twice, submit below the fold, keyboard up before reading** - claim-375.png y=660-750 (placeholder "At least 8 characters" above helper "At least 8 characters."); button at y=905; `autoFocus` at `ClaimAccess.tsx:134`. Fix: drop the placeholder; drop `autoFocus` below `sm` (or drop it); tighten the heading block (icon tile + title + 3-line intro uses 350 px). File: `src/pages/ClaimAccess.tsx`.

**[Minor] Disabled primary is a flat grey slab** - `ui/button.tsx` `disabled:opacity-50` on navy over paper (auth-reset-1280.png, claim-375.png). It is the heaviest shape on both pages before anything is typed. Fix (local): give the two submit buttons a disabled look in tokens (`disabled:bg-hec-sunken disabled:text-hec-ink-faint disabled:opacity-100`) and say why beside it only when the person tries. Files: `src/pages/ResetPassword.tsx`, `src/pages/ClaimAccess.tsx`.

**[Minor] English-only visible strings on the front door** - `Auth.tsx:458,459,471` (demo password, Enter student demo), `:377` (Create first admin), all success toasts kept byte-identical (`Auth.tsx:162,181,192`, `ResetPassword.tsx:68`, `ClaimAccess.tsx:94,99`), `ClaimAccess.tsx:158` placeholder, `ErrorBoundary.tsx:91,103` (recorder sentences). Also "Reset email sent" is announced twice (toast and `role="status"` notice, `Auth.tsx:181-183`). Fix: demo and bootstrap lines through `BiLine`; ask the lead whether the toasts may be dropped where an inline status now says the same. Files as named.

**[Minor] Loader line is a fake progress bar** - `AppLoader.tsx:229-236`: grows from 8 % to 90 % over 6 s and stops, a measurement the app does not have (DESIGN_CONTRACT rule 4, no fabricated success). Fix: a static hairline with the brass mark, or an indeterminate shimmer that does not reach "almost done". File: `src/components/AppLoader.tsx`.

**[Minor] Loader translates unknown messages as "Loading"** - `AppLoader.tsx:180` gives any other caller's English the Vietnamese "Đang tải". Fix: only three callers exist (`ProtectedRoute`, `StartupGuard`, `RouteFallback`); make `message` a key of the three, so a new one has to bring its Vietnamese. File: `src/components/AppLoader.tsx`.

**[Minor] 404 "Go back" can leave the app; "my home page" for a signed-out visitor** - `NotFound.tsx:281` uses `history.length > 1`, true when the previous entry is another site, so `navigate(-1)` leaves HEC; "Go to my home page" sends a visitor to sign-in. Fix: show Back only when `location.key !== "default"`; for a signed-out visitor label the primary "Go to sign in". File: `src/pages/NotFound.tsx`.

**[Minor] Dead and stale code** - `AuthHeading`'s `headingRef` has no caller (`AuthFrame.tsx:121-131`); `reset.failed` copy key unused; `src/hooks/useNetworkStatus.tsx` has no importer now; `OfflineFallback.tsx:5` still says useNetworkStatus does the reload (App.tsx:141 does). Fix: remove or correct. Files as named (the hook is not AUTH's file: tell its owner).

**[Minor] Brand mark reads as a growth chart** - auth-1280.png x=70-300 y=170-315: axes, gridlines and three rising curves with a dot at the peak; on a school's front door it says "metrics", not "exercise book". The HEC logo (`/favicon.jpg`, green on white, JPEG) also sits off-palette at 48 px. Fix: redraw `AuthMark` without the vertical axis (ruled lines and one margin arc only), and ask the owner for an SVG of the logo. File: `src/components/auth/AuthMark.tsx`.

## Verified in code

**a. Authentication calls byte-identical to a553c4d7: YES, with only the presentational edits below.** Compared `git show a553c4d7:<file>` with HEAD.
- `Auth.tsx`: `signInWithPassword({ email, password })`, `resetPasswordForEmail(email, { redirectTo: \`${window.location.origin}/auth/reset-password\` })`, `signUp({ email, password, options: { emailRedirectTo: redirectUrl, data: { role } } })` with the same `redirectUrl` rule, `navigate(afterAuth())`, the signed-in redirect effect, `checkForAdmins`, `handleBootstrap` and `handleDemoLogin` (`DEMO_STUDENT_EMAIL`, its toasts, `navigate("/student/dashboard")`) are identical. Differences: `setFormError(null); setNotice(null);` before `setLoading(true)` (`:155-156`); the school-login `toast.error(title, {description})` became `setFormError({ text: authText("error.schoolHandle"), field: "email" })` (`:174`), still before any call; `setNotice(...)` after `setMode("login")` (`:183`); the catch's `toast.error(message)` became `setFormError({ text: describeAuthError(message) })` (`:197`). Order of calls unchanged. Also new: the form is remounted per mode (`key={mode}`), state stays lifted, and the early full-screen return on `checkingAdmins` is gone.
- `ResetPassword.tsx`: listener, `getSession`, unsubscribe, `updateUser({ password })`, toast and the 2 s `navigate("/dashboard", { replace: true })` identical; added `setFailure(null)`; catch's toast became `setFailure(describeAuthError(...))`. No handling of the recovery hash was added or removed.
- `ClaimAccess.tsx`: `submit` (both local checks, `invoke("redeem-access-code", { body: { code, new_password: password } })`, uniform-message read, `signInWithPassword({ email: data.email, password })`, toasts, navigations, `setError(e.message)`) identical line for line; the code input still upper-cases in `onChange`; added attributes `autoCapitalize`, `aria-*` only.
- `OAuthConsent.tsx`: logic lines identical; only markup changed.
- No passkey or device gate exists on these pages (the admin unlock gate lives elsewhere and is not in this diff).

**b. YES.** The picker is `(["student", "family"] as const)` native radios (`Auth.tsx:301`), `type UserRole = "family" | "student"`, default `student`; the value goes only into `options.data.role`. No file in this package reads `user_metadata` / `raw_user_meta_data` (the one hit in `src/` is `StudentDashboard.tsx:347`, a display name). `signup-form.test.mjs` asserts the list, the absence of teacher/admin and the metadata line.

**c.** The form renders on the first frame: no early return remains. `checkForAdmins` runs in a mount effect; until it answers `checkingAdmins` is true and nothing depends on it. When it answers: `error` set (500) or a thrown call, the notice stays hidden; `{ hasAdmins: true }` hides it; `{ hasAdmins: false }` (or a 200 with `count` null, `manage-admin-users/index.ts:40`) shows "System setup required" ABOVE the tabs (`Auth.tsx:365`). Same condition as before, so an ordinary visitor sees it only when the server says there is no admin; nothing can hide the form. New side effect: if it ever appears, it is inserted above a form the person may already be typing in, pushing it down (layout shift); acceptable since production has admins.

**d.** Nothing previously shown is swallowed: every failure toast of sign-in, sign-up, forgot and reset is now an inline alert carrying the same message (mapped or raw); bootstrap and demo failures are still toasts. Enumeration: no more than before. `error.invalidCredentials` is neutral; `alreadyRegistered` and `notConfirmed` only restate what the Supabase message already said in the old toast; the school-handle check is a pure string test. Tied and announced: email field error via `aria-describedby` + `aria-invalid`, but `aria-live` on an inserted node (finding above); form-level errors `role="alert"` (reliable); claim errors not tied to fields; reset mismatch tied.

**e.** 6 characters: sign-up `minLength={6}` (`Auth.tsx:279`, browser validation; also applied in login mode, unchanged) and stated by `field.passwordRule6` in sign-up only; reset `password.length >= 6` gating the button (`ResetPassword.tsx:53-55`), `minLength={6}` (`:162,:217`), stated as helper; server side is Supabase Auth's own minimum (not checked, no network). 8 characters: claim `MIN_PASSWORD = 8` (`ClaimAccess.tsx:34`) and `redeem-access-code/index.ts` (same sentence, `:114`), stated by helper and placeholder. Every stated rule matches its enforcement; none is false. The inconsistency (8 on claim, 6 later via reset or Change password) is recorded by the builder as Needs the lead 1 and still open.

**f.** Going offline no longer unmounts or reloads: `AppContent` keeps the same tree and only renders `OfflineNotice` (fixed, dismissible, always-mounted live region) (`App.tsx:133-150`, `OfflineNotice.tsx`). `useNetworkStatus` is no longer imported anywhere. A recording or a typed form survives. Cold start offline (`navigator.onLine === false` at first render): the full `OfflineFallback` replaces the app (nothing was mounted, nothing lost); "Try again" stays put while still offline and says so; the app reloads once the `online` event fires (`App.tsx:140-142`). A connection that reports online but cannot reach the server is not detected (unchanged).

**g.** Every visible label, helper, heading, button and inline error on Auth, Reset and Claim has a Vietnamese line, except: demo password placeholder and "Enter student demo", "Create first admin", the email placeholder, the claim password placeholder, every success / demo / bootstrap toast (kept for byte identity), unknown server messages (English raw; Vietnamese is a generic line, not a translation; on Claim, empty). Keys for a native reader (all `draft: true` in `src/lib/copy/auth.ts`): all 113, with priority on `brand.line`, `brand.body` ("staff" rendered as "giáo viên"), `role.family` (EN "A family" vs VI "Phụ huynh / gia đình"), `demo.*` ("bản thử" vs "bản dùng thử"), `error.genericNext` (VI adds "Đã có lỗi" not in EN), `error.schoolHandle`, `claim.error.*`, `offline.*`, `notFound.*`. At 375 nothing collides or is cut (auth-375.png, claim-375.png): tab labels fit, button lines stack cleanly; the claim code helper wraps to four lines.

**h.** Tab order on `/auth`: Sign in tab, Create account tab (arrow keys; manual activation), the panel itself (extra stop, `UnderlineTabs.tsx:115`), Email, Password, Show password, Forgot password?, Sign in, access card link, demo summary. Focus moves to Email on every mode change after the first render (`Auth.tsx:214-220`), including tab activation (pulls focus off the tab). Show / hide: `aria-label` switches Show/Hide and `aria-pressed` is set, both (double signal). Reset: `autoFocus` on the new password; on success focus falls to body. Claim: `autoFocus` on the code. Focus rings: `FOCUS` on links and buttons, `peer-focus-visible` on the role radios.

## 4. Genuinely good - keep it

- The form paints at once; the admin check is truly in the background and changes nothing but its own notice.
- Errors said in place, in words, with what to do next; the school-login refusal sits under the email field.
- Auth calls untouched, and the builder's call-range table in `status/AUTH.md` is accurate.
- Role choice as two native radios with the "school creates staff logins" line kept; the role is only a note.
- Offline no longer destroys work; the cold-start screen tells the truth and does not reload into the browser's offline page.
- Error boundary keeps the recorder's protection (no home link while recording, chunk rule unchanged) and drops the stack trace from the screen.
- Motion discipline: opacity only, no loops, level Off honoured, no localStorage written by the front door.
- 404 shows the address asked for and offers an in-app way home.

## 5. Could not judge

- Motion: judged from code only (screenshots forced reduced motion).
- Any failure state on screen: none of the screenshots shows one. `claim-bad-1280.png` shows the empty claim form with a disabled button, not a bad code; no screenshot of the inline login error, the school-login field error, reset failure, the offline notice or fallback, the error boundary or the loader. Their look is judged from code.
- System screens at 375 and in dark: not captured.
- Supabase Auth's server-side password minimum and the actual messages this project returns (no network allowed); enumeration judged on the messages in code.
- Vietnamese quality: I can flag mismatches, not certify the language.
