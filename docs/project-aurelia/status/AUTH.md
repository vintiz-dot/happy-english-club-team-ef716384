Where I am / next step: round 3 (HOMES-R5, R2-AUTH corrections) committed on `aurelia/homes-r5` from `d6a3f30e`, see "Round 3" at the end; waiting for the lead's type-check, render and a real reset-link test. Written, not run.

# AUTH - sign-in, reset, claim, consent, loading, offline, error, not found

## 1. Screens

| Screen | What was wrong | What changed | Loading | Empty | Failed | Ready | Phone form | Left |
|---|---|---|---|---|---|---|---|---|
| Sign-in / sign-up / forgot (`src/pages/Auth.tsx`) | Whole form hidden behind a full-screen "Loading..." until `checkAdmins` answered; errors only as toasts; English only; "Join the club", "Start your learning quest today.", "Secure authentication powered by Supabase"; role as a dropdown; no show/hide password | Composed two-part page from `lg` (`AuthFrame`: brand side on `bg-hec-sunken` with the school mark, name, the kept welcome line "Your school day starts here." in the serif at hero size, what the app is for, a still SVG line mark that fades in once); one column on a phone with a 40 px brand row only. Sign in / Create account as `UnderlineTabs` (manual activation, tabpanels); forgot as its own state with "Back to sign in". Labels above 16 px fields, show/hide password with `aria-label` + `aria-pressed`, "Forgot password?" right under the password, role as a two-button radio group (native radios, same two values), role helper text kept. Errors in words in place: school-login error under the email field (`aria-describedby`, `aria-invalid`), every other error form-level `role="alert"`; "Reset email sent" also as an inline `role="status"`. Submit says its verb and "Signing in..." / "Creating account..." / "Sending..." while pending. State changes fade (opacity only, `motionDur.tab`, not on first paint, none under motion off) and move focus to the email field. Vietnamese beneath every label, helper, error and button. Trust line removed; footer moved into the frame | n/a (form paints at once) | n/a | yes (inline, bilingual) | yes | yes | - |
| Reset password (`src/pages/ResetPassword.tsx`) | Spinner card while the recovery link was checked; failure only a toast; English only | Same frame. Checking state: heading in words + a shaped skeleton of the form (no spinner) + "Request a new link". Form: labels above, show/hide on both fields, the rule "At least 6 characters." stated, strength bars kept with the word (bilingual, never colour alone), mismatch as a field error, match as a helper. Failure inline `role="alert"` with what to do next. Success: leaf check, "Password updated", "Taking you to your home page..." (`role="status"`) | yes | n/a | yes | yes | yes | - |
| Claim access (`src/pages/ClaimAccess.tsx`) | A default card; English only apart from one line | Same frame, wider column. Three numbered steps ("1. The code on your card", "2. Choose a password", "3. Type the password again"), big mono code field (56 px, `text-hec-h2`), password rule "At least 8 characters." stated. Every failure in words with the next step: the two local checks and the uniform "code not valid" sentence are matched exactly and shown in both languages; any other server message is shown as it came with "Check the code on the card and try again. If it still does not work, ask the school for a new card." beneath (bilingual). "Lost the card?" line, privacy line and "Already set up? Sign in" bilingual | n/a | n/a | yes | yes | yes | - |
| OAuth consent (`src/pages/OAuthConsent.tsx`) | Default card, bare "Loading..." | Front-door paper, school mark, serif heading, one quiet panel, shaped skeleton while loading. Strings, scopes text, decisions untouched | yes | n/a | yes (unchanged) | yes | yes | - |
| Not found (`src/pages/NotFound.tsx`) | "Oops! Page not found", hard reload to `/` | Designed page: school mark, "404" eyebrow, "This page does not exist" (serif, bilingual), what it means, the address asked for, "Go to my home page" (`Link` to `/dashboard`, which routes by role) and "Go back" when there is history | n/a | n/a | n/a | yes | yes | - |
| App loader (`src/components/AppLoader.tsx`) | `bg-background`, the word "Loading" | Paper, round school mark, name in the serif, the caller's message in plain words ("Opening the app", "Checking your access", "Loading", English + Vietnamese), one thin brass line that grows once (6 s, then waits; never loops; still under motion off). Fixed-size centred block: no layout shift. New optional `delayMs` (paper at once, words later). Carries `data-hec-theme="ivory"` because it can render before the scope | yes | n/a | n/a | n/a | yes | - |
| Route fallback (`src/components/RouteFallback.tsx`) | Full loader on every lazy page, even a fast one | Same loader with `delayMs={200}`: a fast page never flashes a loader; `navProgress` calls unchanged | yes | n/a | n/a | n/a | yes | - |
| Offline (`src/components/OfflineFallback.tsx`) | `bg-muted`, shadcn button, English; "Retry" reloaded even while offline (into the browser's own offline page) | Says what is true: the device is offline and the page reloads by itself at the same address when the connection returns (that is what `useNetworkStatus` does). "Try again" reloads only when the browser reports a connection; while still offline it says so (`role="status"`) and stays. Bilingual; tokens; theme attribute on its own root (it renders outside the router and the theme scope). It cannot keep in-page work: see Needs the lead 2 | n/a | n/a | n/a | yes | yes | App.tsx swap |
| Error boundary (`src/components/ErrorBoundary.tsx`) | `bg-background`/`bg-primary`, 40 px buttons, English | Human words in both languages, danger mark, 44 px actions: "Reload this page" (primary), "Try again" (not for a stale chunk), "Back" (route boundary), "Go to my home page" (`/dashboard`, a link the person chooses; hidden while a lesson records). No stack trace on screen; `componentDidCatch` logging, chunk reload and reset rules unchanged; recorder sentences kept word for word | yes (reloading) | n/a | yes | n/a | yes | - |
| PWA install button (`src/components/PWAInstallButton.tsx`) | Legacy branch drew a bouncing blue icon (raw palette) | One still brass icon in every scope, `aria-hidden`. Install prompt handling untouched | n/a | n/a | n/a | yes | n/a | - |

New presentational files under `src/components/auth/`: `AuthFrame.tsx` (frame, `SchoolMark`, `SchoolName`, `AuthHeading`), `AuthMark.tsx` (the SVG line mark, one fade), `AuthField.tsx` (`AuthField`, `PasswordInput`, `FormAlert`), `BiLine.tsx` (English with Vietnamese beneath; `authEn`, `authText`), `InAppBrowserNote.tsx`, `authErrors.ts` (`describeAuthError`, words for a returned message; no call). New copy: `src/lib/copy/auth.ts`.

Motion: one arrival on the sign-in brand side (the mark's single 600 ms fade); opacity-only 200 ms fades on a state change; the loader line grows once. Nothing loops. Motion level "off" turns all three off; "calm" keeps only opacity (they are opacity already). `Welcome` from fx was NOT used: it records the day's first arrival in localStorage (`hec-arrived:signed-out:<scope>`), and this package may not change what is stored.

## 2. Defect fixes

- (a) Form behind the admin check. Before: `Auth.tsx` (base 3469247a) lines 193-204 returned a full-screen "Loading..." while `checkingAdmins` was true, so on a slow connection the email field waited for the `manage-admin-users` `checkAdmins` function. After: that early return is gone; the form paints on the first frame. `checkForAdmins` and its effect are unchanged (now lines 83-124); the only thing that depends on its answer, the "System setup required" notice, renders when `!checkingAdmins && showBootstrap` (`Auth.tsx:365`). The form's content does not depend on the answer, so no skeleton was needed.
- (b) Password minimums differ. No rule changed. Each screen now states its own rule truthfully: sign-up "At least 6 characters." (`Auth.tsx:279` `minLength={6}`; the helper shows in sign-up only), reset "At least 6 characters." (`ResetPassword.tsx:53` `password.length >= 6`, `:162` and `:217` `minLength={6}`), claim "At least 8 characters." (`ClaimAccess.tsx:34` `MIN_PASSWORD = 8`). Mismatch recorded under Needs the lead 1.
- Errors were toasts only (inventory AUTH-001). The failure toasts of sign-in, sign-up, forgot and reset are now inline messages with the same information (`role="alert"`, or tied to the email field for the school-login refusal). Success toasts are kept as they were. The demo path's toasts are untouched (it is in the byte-identical list).

## Auth calls untouched

`git diff 3469247a -- <file>` was run and read for each edited file; a script compared the ranges line by line (`aurelia-auth-callcheck.py` in the session scratchpad). In every range below, the call, its arguments, the metadata it sends, its redirect targets, the return-path handling and the order of calls are byte-identical to the base. Lines are the new file's.

| File | Range (new) | What | Diff inside |
|---|---|---|---|
| `src/pages/Auth.tsx` | 69-151 | `oauthReturnPath(next)`, `afterAuth`, the signed-in redirect effect, `checkForAdmins` (`manage-admin-users` checkAdmins), `handleBootstrap` (bootstrap, its toasts), the mount effect, `handleDemoLogin` (`signInWithPassword` with `DEMO_STUDENT_EMAIL`, toasts, navigate) | none (identical to base 61-143) |
| `src/pages/Auth.tsx` | 153-201 | `handleSubmit`: `signInWithPassword({ email, password })`, `isSchoolIssuedHandle` refusal before any call, `resetPasswordForEmail(email, { redirectTo: origin + "/auth/reset-password" })`, `signUp({ email, password, options: { emailRedirectTo: redirectUrl, data: { role } } })`, success toasts and `navigate(afterAuth())` | the call lines are identical. Added: `setFormError(null); setNotice(null);` before `setLoading(true)`; `setNotice(...)` after `setMode("login")`; the school-login `toast.error` and the catch's `toast.error` replaced by `setFormError(...)` with the same message. No call added, removed, reordered or given other arguments |
| `src/pages/ResetPassword.tsx` | 28-56 | `onAuthStateChange` PASSWORD_RECOVERY listener, `getSession`, unsubscribe, the validation helpers (`>= 6`, match) | none |
| `src/pages/ResetPassword.tsx` | 57-80 | `handleSubmit`: `updateUser({ password })`, success toast, 2 s `navigate("/dashboard", { replace: true })` | call lines identical; added `setFailure(null)` before `setLoading(true)`; the catch's `toast.error` replaced by `setFailure(...)` |
| `src/pages/ClaimAccess.tsx` | 56-106 | `submit`: both local checks and their sentences, `functions.invoke("redeem-access-code", { body: { code, new_password: password } })`, the uniform-message read, `signInWithPassword({ email: data.email, password })`, both toasts and navigations, `setError(e.message)` | none (identical to base 36-86) |
| `src/pages/OAuthConsent.tsx` | 1-69 | `getSession`, the `/auth?next=` redirect, `getAuthorizationDetails`, immediate redirect, `decide` (approve / deny, redirect), `scopeLabel` texts | none (identical to base lines 7-69; only the card import changed) |

The code input still upper-cases in `onChange` exactly as before; `autoComplete`, `inputMode` and `autoCapitalize` attributes were added to fields (no required field added, removed or reordered). No localStorage or sessionStorage key is read or written by anything new.

## 4. Strings added

All in `src/lib/copy/auth.ts`, every one `draft: true` (Vietnamese drafted by the developer, to be read by a Vietnamese speaker). 113 entries, grouped in the file: brand panel, sign-in page (states, fields, role choice, buttons and their busy forms, notices, access card, demo, bootstrap), sign-in errors, in-app browser note, reset page, claim page, loader, offline, error boundary, not found. The file is the list; the English of `claim.error.short`, `claim.error.mismatch` and `claim.error.code` is exactly the sentence ClaimAccess sets, so the screen can find the Vietnamese. The claim intro keeps the Vietnamese that was already on the page.

## 5. Needs the lead

1. Password minimum mismatch (no rule changed here): 6 in `src/pages/Auth.tsx:279` (`minLength={6}`), `src/pages/ResetPassword.tsx:53` (`password.length >= 6`, also `:162`, `:217`) and `src/components/auth/ChangePassword.tsx:23` (`newPassword.length < 6`); 8 in `src/pages/ClaimAccess.tsx:34` (`MIN_PASSWORD = 8`). A family that claims with 8 can later change to 6. Owner decides one rule; the helper texts then change in `src/lib/copy/auth.ts` (`field.passwordRule6`, `claim.passwordRule8`).
2. `src/App.tsx:143-145` returns `<OfflineFallback />` INSTEAD of the app when offline, outside every provider: the router, the recorder boot and every page unmount, so homework being typed, an unsent form and a lesson being recorded are lost, and `useNetworkStatus` then reloads on reconnect. Proposed: always render the app and show the offline message as a non-blocking banner (the same component can be given a `banner` form), and let the recorder keep its own offline handling. Not done: App.tsx and `src/hooks/useNetworkStatus.ts` are not mine.
3. `src/lib/utils.ts` (tailwind-merge config) does not register `hec-hero` (or `hec-figure`) as a font size, so `cn("text-hec-hero", "text-hec-ink")` drops the size. I used `text-hec-hero` only in a plain className string (`AuthFrame.tsx`); the foundation thread should add both to the `font-size` group.
4. `index.html` title is still "Education Manager - Happy English Club" and `theme-color` #1e3a8a for a first-time visitor; the front door would read better as "Happy English Club" with the paper colour.
5. AUTH-004 (`src/pages/Dashboard.tsx`, not mine): a role-less account still sees a blank page; it needs a "Your account is waiting for the school to set it up" state.
6. Preview: the sign-in page needs no fixture to render signed out. To see the bootstrap notice, the fake client's `functions.invoke("manage-admin-users", {action:"checkAdmins"})` must return `{ hasAdmins: false }`; to see the in-app note, a Zalo or Facebook user agent (`FBAV` / `Zalo` in the UA string); to see the reset form, the fake `onAuthStateChange` must fire `PASSWORD_RECOVERY` (or `getSession` return a session); claim errors need `functions.invoke("redeem-access-code")` to return an error body.

## 6. Needs backend

- None for these screens. (A per-screen Vietnamese version of the server's own error messages from `redeem-access-code` and Supabase Auth would let the page drop the generic "what to do next" line; not built.)

## 7. Files deleted

None.

# Round 2 (branch `aurelia/auth-r2`, base b90e4e91)

Where I am / next step: every R1-AUTH Major and the lead's eight rulings written and committed. Written, not run: the lead type-checks, renders the failure states below and reviews.

## Rulings

| # | Ruling | State | Where |
|---|---|---|---|
| 1 | Claim: every server answer named, bilingual, own next step | done | `ClaimAccess.tsx` `ClaimFailure`, `classifyServerSentence`, `failureWords`; keys `claim.error.*` |
| 2 | Claim: a failed connection is never "code not valid" | done | `readRedeemFailure` |
| 3 | Claim saved, sign-in failed: told the truth on `/auth` | done | router state `claimArrival` (`components/auth/claimArrival.ts`), `Auth.tsx` notice + prefilled email |
| 4 | No placeholder on password fields | done | Auth, Reset (both), Claim, demo field (now a labelled field) |
| 5 | Reset: expired / used link named, never an endless loader | done | `ResetPassword.tsx` `linkErrorFromUrl`, grace and ceiling |
| 6 | One serif per region; one heading on the form side | done | `AuthHeading` (h1 at `text-hec-h1`, VI small), no sub on sign-in / sign-up, brand side recomposed |
| 7 | Tab panels not tab stops; focus to the new form's first field | done | `tabIndex={-1}` on both `UnderlineTabsContent`; focus effect kept for tab changes |
| 8 | English-only strings and Minors | done, except as listed below | |

## What redeem-access-code can answer, and what the page says

| Answer (status, `error`) | Kind | Said (EN; VI in `auth.ts`) | Next step | Field |
|---|---|---|---|---|
| 400 "That code is not valid. ... ask the school for a new one." (unknown, used, expired, revoked, locked at 5 tries, staff account, code under 6 chars, internal failure: one sentence by design) | `code` | the same sentence | "Check the code ... ask the school for a new card." + after an earlier lost try: "Your earlier try may have gone through ... try signing in with it first." | code |
| 400 "Please choose a password of at least 8 characters." (server and local check) | `short` | same sentence | rule helper beneath | password |
| 400 "Could not set that password. Please try another." (code accepted, `updateUserById` refused; attempts +1) | `passwordRefused` | "Your code was accepted, but this password was refused." | "Choose a different password: longer ... Each try counts against the card ... ask the school office for a new card." | password |
| 429 "Rate limit exceeded. Please try again later." + `retryAfter` seconds (10 per IP per 10 min) | `rateLimited` | "Too many tries from this connection. Wait N minutes, then try once more." (N = ceil(retryAfter/60); a 1-minute form; "about 10 minutes" when no `retryAfter`) | "Waiting does not use up your code. Before the next try, check each character against the card." | form |
| `FunctionsFetchError`, `FunctionsRelayError`, `navigator.onLine === false`, non-2xx with no JSON `error` (5xx page, BOOT_ERROR `{code,message}`, empty body), 2xx `success:false` with no sentence, any throw before a success answer | `unreachable` | "We could not reach the school's system. Check your connection and try again." | "Everything you typed is still here. Press Try again when the connection is back." + a Try again button (the same submit) | form |
| any other sentence | `unknown` | "The school's system answered with a message this page does not recognise." | "Try again in a few minutes. If it happens again, show the message below to the school office." + the sentence beneath, mono, faint | form |
| 200 `{success:true,email}`, sign-in refused | navigate `/auth` with state | on `/auth`: "Your new password is saved. Sign in with it now." + "Your login: <email>" (prefilled; focus on the password) | | |
| 200 but `success !== true` (not the function's shape), sign-in refused | navigate `/auth`, `saved:false` | "We could not confirm that your new password was saved. Try signing in with it ..." + "Use the address printed beside "Your login" on your card." when no email | | |
| a throw after `success:true` | `savedNotSignedIn` | "Your new password is saved, but we could not sign you in automatically." | link to sign in | form |

What the page can and cannot tell apart: it can tell "no answer" (fetch failed, relay error, unreadable or `error`-less body) from "the function's sentence". It cannot tell whether a lost request reached the function and used the code (hence the "earlier try may have gone through" line on a later code refusal), cannot tell a timeout from being offline, and cannot tell the uniform sentence's causes apart (by design, including the function's own internal failure).

Result handling, before and after (`ClaimAccess.tsx`, inside `submit`):

Before:
```ts
if (fnErr) {
  let detail = "That code is not valid. It may have been used already or expired — ask the school for a new one.";
  try { const b = await (fnErr as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* keep the uniform message */ }
  throw new Error(detail);
}
if (data?.success === false) throw new Error(data.error);
// ... catch (e: any) { setError(e.message); }   on signInErr: toast.success("Password set — ..."); navigate("/auth");
```
After:
```ts
if (fnErr) {
  const read = await readRedeemFailure(fnErr);          // name, status, the same single context.json() read
  if (read.kind === "unreachable") lostEarlier.current = true;
  setFailure(read);
  return;
}
if (data?.success === false) {
  setFailure(typeof data.error === "string" && data.error ? classifyServerSentence(data.error) : { kind: "unreachable" });
  return;
}
saved = data?.success === true;
// ... on signInErr: navigate("/auth", { state: { claimArrival: { saved, email } } });   catch: saved ? savedNotSignedIn : unreachable
```
The two calls (`functions.invoke("redeem-access-code", { body: { code, new_password: password } })`, `auth.signInWithPassword({ email: data.email, password })`), the local checks' conditions, their order and `navigate("/dashboard")` are unchanged; `git diff b90e4e91 -- src/pages/ClaimAccess.tsx` shows no removed line on either call. The one change to a navigation is the router state on `navigate("/auth", ...)` (ruling 3). The English toast on that path is gone (the sign-in page says it, bilingual); "You're all set!" keeps its English and gains the Vietnamese as its description.

## Reset

- An expired or used link is named: "This reset link has expired or was already used" + "A reset link works once ..." (bilingual), the provider's `error_description` beneath (faint), one primary "Request a new link" (`navigate("/auth", { state: { mode: "forgot" } })`: the sign-in page opens in its existing "Reset your password" state) and the access-card line.
- When: at once when the address carries `error` / `error_code` / `error_description` (hash or query); else 2 s after `getSession` answered without a session (getSession waits for the client to finish reading the link, so a good link has produced its session or PASSWORD_RECOVERY by then); else at 10 s with no answer at all, said as "taking too long to open" with Reload and Request a new link (it cannot know the link expired). If the recovery arrives later, the form replaces either state.
- Calls unchanged: the listener, `getSession().then` (one added line inside: `setSessionChecked(true)`, a read), `updateUser({ password })`, the 2 s navigate. Success focuses the message (focus was falling to `body`).

## Minors

| Minor | State |
|---|---|
| Tab panel extra tab stop / focus thrown | panel `tabIndex=-1`; focus moves to the first field (ruling 7 keeps it on tab change) |
| Field errors not announced | `AuthField` keeps an always-mounted empty live region per field; the text is rendered into it |
| Claim errors not tied to fields | code / password / confirm failures render in their field (`aria-describedby`); the form alert only for form-level ones |
| Stale error while retyping | Auth clears on email / password input; Claim clears the field's own failure; Reset clears on input |
| Unknown error: Vietnamese not a translation | bilingual "does not recognise" line + the full `error.genericNext` pair + the raw sentence beneath (`authErrors.ts`); `genericNext.vi` fixed. Also mapped now: same password, too short, weak password, "Auth session missing" (reset after the link ran out) |
| "Fair" in red | danger only under 6; warn for 6-7; leaf from 8 |
| Show/hide flips name and pressed | fixed name "Show password" + `aria-pressed` |
| Claim at 375 | placeholder removed, `autoFocus` removed, icon tile removed, heading tightened; steps drawn as numbered discs; live match / mismatch feedback on step 3 as on Reset |
| Disabled primary grey slab | Claim and Reset submit: `disabled:bg-hec-sunken disabled:text-hec-ink-faint disabled:border-hec-line disabled:opacity-100` |
| English-only strings | demo field labelled, button bilingual; "Create first admin" bilingual; success toasts keep their English and carry the Vietnamese as `description`; the "Reset email sent" toast dropped (the inline notice says it, bilingual); recorder sentences bilingual. Not done: the email placeholder `you@example.com` (an example address, no words); the bootstrap credentials toast (admin set-up showing credentials, left as it was) |
| Loader fake progress | a still hairline with a brass mark at its start |
| Loader translates unknown messages | `message` is now the union of the three callers' strings |
| 404 Back leaves the app; "my home page" for a visitor | Back only when `location.key !== "default"`; signed-out label "Go to sign in" |
| Dead code | `AuthHeading` `headingRef` removed; `reset.failed`, `login.sub`, `signup.sub`, `brand.offer.*` keys removed (Grep: no other reader); OfflineFallback comment corrected. `src/hooks/useNetworkStatus.tsx` has no importer: not mine, for its owner |
| Brand mark reads as a growth chart | redrawn: three ruled lines, one brass line of handwriting, no axis, nothing rising |
| Error boundary h2 without h1; reloading spinner | h1 at `text-hec-h1`; the spinner replaced by the still hairline |
| Password rule 6 vs 8 | unchanged (owner's decision, Needs the lead 1 above); each screen states its own true rule |

## Craft pass

- Brand side (lg+): masthead at the top; the drawn mark, the one display line and one body line anchored low on the same left edge; hairline footer. Sticky, one screen tall, so the line never scrolls away when the form side is longer. The three-item offer list (it repeated the body line) is gone.
- Form side: one h1 (`text-hec-h1`, its VI small and tight), the tabs, the fields at one rhythm (`space-y-6`), the button the only other "Sign in". At 375 the email field sits about 300 px down.
- System screens share one pattern: 48 px disc, h1 at `text-hec-h1` with the VI small beneath, body, 44 px actions; the loader and the boundary's reloading state share the still hairline.

## Needs the lead (preview fixtures for the failure states)

- `/claim`, fake `functions.invoke("redeem-access-code")` returning `{ data: null, error }` with:
  - code: `{ name: "FunctionsHttpError", context: { status: 400, json: async () => ({ success: false, error: "That code is not valid. It may have been used already or expired — ask the school for a new one." }) } }`
  - password refused: the same with `error: "Could not set that password. Please try another."`
  - rate limit: `{ name: "FunctionsHttpError", context: { status: 429, json: async () => ({ error: "Rate limit exceeded. Please try again later.", retryAfter: 420 }) } }` (says 7 minutes)
  - unknown: `{ name: "FunctionsHttpError", context: { status: 400, json: async () => ({ error: "Something new" }) } }`
  - unreachable: `{ name: "FunctionsFetchError", context: new TypeError("Failed to fetch") }`, or a 503 whose `json` throws
  - then a code refusal after an unreachable one shows the "earlier try may have gone through" line.
- Saved but not signed in: invoke `{ data: { success: true, email: "family@example.com" }, error: null }` and `auth.signInWithPassword` answering `{ error: { message: "Invalid login credentials" } }`: lands on `/auth` with the notice and the email filled.
- Reset expired: `/auth/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired` (at once), or `/auth/reset-password` with `getSession` returning no session (after 2 s); slow: `getSession` never resolving (after 10 s).
- 404 signed out and signed in; the error boundary with `recorderBusy()` true; the loader at 375 and dark.

## Needs backend

- None. (The function's uniform sentence also covers its own internal failure; the page says "not valid" there because the server does.)

## Round 3 (HOMES-R5, corrective, branch `aurelia/homes-r5` from `d6a3f30e`; R2-AUTH) - written, not run

Already done by the lead before this round: the reset page shows no text from the address (Major 1).

| Finding | State | Where |
|---|---|---|
| G2 / item 14: any ordinary session opens the new-password form | **Done without changing an auth call.** The form opens only for a RECOVERY session: the `PASSWORD_RECOVERY` event of this visit, or a session whose access token's `amr` claim says `recovery` within the last hour (the page already holds the token from `getSession`; the payload is only read, nothing is called or sent). Why not the event alone: the page is lazy-loaded and the client usually handles the link (fires the event, clears the hash) before the page's listener exists, which is why the page always also asked `getSession`. An ordinary session (or a recovery older than an hour) gets "You are already signed in": the account's login, the app's own Change password (the `ChangePassword` dialog the account menu opens, rendered here; its own call unchanged) and "Go to my home page". An error in the address now wins over any session except this visit's recovery event (expired state). The form names the account ("Account · Tài khoản" + login). If the `amr` reading were ever wrong, a real reset lands on the signed-in panel, whose Change password still sets the password. | `ResetPassword.tsx` (`isRecoverySession`, `AccountLine`) |
| Minor 2: "saved, not signed in" link drops the login | **Done.** The login from the answer is kept in a ref when the password is saved; the link carries `state.claimArrival { saved: true, email }`. | `ClaimAccess.tsx` |
| Minor 3: notices born with their text; focus moved away | **Done.** One always-mounted `role="status"` region (tabIndex -1) holds the arrival and reset-sent notices (`FormAlert live={false}`); after "Send reset link" focus goes to it, not the email field; the arrival notice's id is in the password field's `aria-describedby`. | `Auth.tsx`, `AuthField.tsx` (`FormAlert` `id`, `live`) |
| Minor 4 / G1: claimed login stays in history | **Done.** After reading it, `navigate(location.pathname + location.search, { replace: true, state: null })` once (also for the "forgot" mode state). | `Auth.tsx` |
| Minor 5: loader idiom | **Done.** One short brass rule, no track (loader and boundary). | `AppLoader.tsx`, `ErrorBoundary.tsx` |
| Minor 6: two logos | **Not done.** One brass mark needs an asset outside these files (`public/`), and the shell's header uses the same favicon; a front-door-only change would split it from the shell. Lead / owner. | - |
| Minor 7: boundary Back leaves the app | **Done.** Back only when `history.state.idx > 0`. | `ErrorBoundary.tsx` |
| Minor 8: in-app note last | **Done.** Rendered above the form (under the compact brand row). | `AuthFrame.tsx` |
| Minor 9: claim submit below the fold | **Done (copy).** `claim.sub` "Use the code on the card the school gave you."; `claim.codeHelp` "Capitals are added for you." Not measured. | `auth.ts` |
| Minor 10: "earlier try" gives no way to sign in | **Done.** A "Sign in now" link right under the code field when that line shows, with `claimArrival { saved: false, email: null }` (the sign-in page says to use the login on the card). | `ClaimAccess.tsx` |
| Minor 11: brand side void, waveform mark | **Half.** The editorial block is centred between masthead and footer (`my-auto`). The mark's stroke is not redrawn. | `AuthFrame.tsx` |
| Minor 12: repeated recipes, dead key | **Done.** `components/auth/recipes.ts` (`LINK_BUTTON`, `SUBMIT_DISABLED`, `BRASS_LINK`) used by Auth, Reset and Claim; OfflineFallback and ErrorBoundary import the one `FOCUS`; `field.hidePassword` removed (no reader). The missing space at the old ResetPassword:160 went with the lead's Major 1 fix. | as named |
| Minor 13: one failure said two ways | **Done.** `claim.error.unreachable` now has `error.network`'s words. | `auth.ts` |

### Reads changed (before -> after)
None. (The reset page reads the `amr` claim out of the token `getSession` / `onAuthStateChange` already return.)

### Writes and auth calls
`git diff d6a3f30e -- src` read in full: every `signInWithPassword`, `signUp`, `resetPasswordForEmail`, `updateUser`, `functions.invoke` and `onAuthStateChange` / `getSession` keeps its arguments; none added or removed. New: (1) `ResetPassword` renders the existing `ChangePassword` component (its own `updateUser({ password })`, unchanged) in the signed-in state; (2) one `navigate(..., { replace: true, state: null })` on the sign-in page; (3) router state on two more `Link`s to `/auth` in ClaimAccess (never the URL). No storage written.

### Strings added / changed (English / Vietnamese draft)
Added `reset.signedInTitle`, `reset.signedInBody`, `reset.account`, `reset.toHome`, `claim.signInNow`; changed `claim.sub`, `claim.codeHelp`, `claim.error.unreachable`; removed `field.hidePassword`. All `draft: true`.

### Owner decisions
- One school mark across the public pages (brass logo vs the green favicon) and whether the shell follows (Minor 6).

### Needs the lead
- Confirm on a real reset (implicit flow and, if used, PKCE) that the session's token carries `amr: [{ method: "recovery" }]`; if not, the reset lands on the signed-in panel (still able to set the password through Change password).
- `ChangePassword`'s own dialog is English-only with a 6-character rule (unchanged component).
- Preview fixtures: (a) `/auth/reset-password` with an ordinary session (signed-in panel, account named); (b) with a recovery token (form, account named); (c) with `#error=...` while signed in (expired state wins); (d) `/auth` arriving with `claimArrival` (notice, password focused, Back does not bring it back); (e) "Send reset link" success (focus on the notice); (f) Claim with the "earlier try" line (Sign in now link) and the saved-not-signed-in notice; (g) the loader and the error boundary (short rule), the boundary on a fresh tab (no Back); (h) `/auth` in a Zalo user agent (note above the form).
