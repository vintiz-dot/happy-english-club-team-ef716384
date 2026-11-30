// The public "Join the club" form must not offer a staff role (audit F-01).
//
// The database decides what a new account holds; this is the other half: the
// form does not invite a visitor to ask for teacher or admin. Reads the
// source of src/pages/Auth.tsx - there is no browser here.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const src = readFileSync(new URL("../../src/pages/Auth.tsx", import.meta.url), "utf8");
// Aurelia, 29 Nov 2026: the picker is a pair of radio buttons drawn from one literal list (was two <SelectItem>s).
const roleList = src.match(/\{\(\[([^\]]+)\] as const\)\.map\(\(value\) => \([\s\S]{0,200}?name="signup-role"/);
const offered = roleList ? [...roleList[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort() : [];
ok("the sign-up picker offers exactly Family and Student", JSON.stringify(offered) === JSON.stringify(["family", "student"]), JSON.stringify(offered));
ok("no option, default or type in the form names teacher or admin as a choice",
  !/value="(teacher|admin)"/.test(src) && !/useState<UserRole>\("(teacher|admin)"\)/.test(src) && /type UserRole = "family" \| "student";/.test(src));
ok("the form still sends the choice as sign-up metadata (a note for the school, not an authority)", /options: \{ emailRedirectTo: redirectUrl, data: \{ role \} \}/.test(src));
// The sentence moved into the bilingual copy module; the form must still render it.
const copy = readFileSync(new URL("../../src/lib/copy/auth.ts", import.meta.url), "utf8");
ok("and tells staff that the school creates their login", /"role\.staffHelp": \{\s*en: "[^"]*the school creates your login/.test(copy) && /k="role\.staffHelp"/.test(src));

// Aurelia C2 (R5 Major 5): the reset page. No browser here, so the source is read: the order of the decision and
// the words are what keep a signed-in session from turning a failed link into "Choose a new password".
const reset = readFileSync(new URL("../../src/pages/ResetPassword.tsx", import.meta.url), "utf8");
ok("reset: a link the provider reported failed wins over any session",
  /const linkState: "expired" \| "slow" \| null = urlError \? "expired" : ready \? null : gaveUp;/.test(reset));
ok("reset: the URL's error text is never shown (only that it failed)", /return \{ present: true \}/.test(reset) && !/\{description\}|\{error\}/.test(reset));
// C3 (R6 Minor 2): one line names the account; the way out waits behind "Not your account?".
ok("reset: the form names the account the session holds, in one line", /k="reset\.forAccountShort" vars=\{\{ email: account \}\}/.test(reset) && /k="reset\.forThisDeviceShort"/.test(reset)
  && !/rounded-hec-md border border-hec-line bg-hec-sunken p-3/.test(reset));
// C3 (QA-ENGINEERING-3 Minor 4): every event's session names the account; getSession only fills in when none has.
ok("reset: the account is read from the sessions the existing calls already return, on every event",
  /setFromRecovery\(true\);\s*\}\s*\/\/[^\n]*\n[^\n]*\n\s*take\(session\);/.test(reset) && /if \(!identityRef\.current\) take\(data\.session\);/.test(reset)
  && /setAccount\(next\?\.email \?\? null\);/.test(reset));
ok("reset: 'Not your account?' waits behind a toggle (offered unless the session is the link's own), and a failed link on a signed-in device says the way on",
  /k="reset\.notYouToggle"/.test(reset) && /k="reset\.notYouSteps"/.test(reset) && /\{!fromRecovery \|\| accountChange \?/.test(reset)
  && /aria-expanded=\{notYouOpen\}/.test(reset) && /const signedInHere = expired && ready;/.test(reset) && /k="reset\.expiredSignedIn"/.test(reset));
ok("reset: an account change while the form is open clears the typed passwords and is said",
  /if \(change\) \{\s*\/\/[^\n]*\n\s*setPassword\(""\);\s*setConfirmPassword\(""\);/.test(reset) && /k="reset\.accountChanged" vars=\{\{ email: accountChange\.email \}\}/.test(reset)
  && /k="reset\.accountSignedOut"/.test(reset) && /const open = ready && !success && !urlError;/.test(reset)
  && /if \(open && !formOpenRef\.current\) openedAsRef\.current = identityRef\.current;/.test(reset)
  && /if \(formOpenRef\.current\) setAccountChange\(accountNoticeOf\(openedAsRef\.current, next\)\);/.test(reset));
ok("reset: nothing is sent while no account is signed in", /accountChange\?\.kind !== "signedOut"/.test(reset));
ok("reset: the auth calls are the same three, once each, and nothing signs anyone out",
  (reset.match(/supabase\.auth\.updateUser\(\{ password \}\)/g) ?? []).length === 1
  && (reset.match(/supabase\.auth\.onAuthStateChange\(/g) ?? []).length === 1
  && (reset.match(/supabase\.auth\.getSession\(\)/g) ?? []).length === 1
  && !/signOut/.test(reset));
ok("reset: every new sentence is in the copy with its Vietnamese and the e-mail slot",
  ["reset.forAccount", "reset.expiredSignedIn", "reset.forAccountShort", "reset.accountChanged"].every((k) => new RegExp(`"${k.replace(".", "\\.")}": \\{\\s*en: "[^"]*\\{email\\}[^"]*",\\s*vi: "[^"]*\\{email\\}`).test(copy))
  && ["reset.forThisDevice", "reset.notYou", "reset.expiredSignedInNoEmail", "reset.forThisDeviceShort", "reset.notYouToggle", "reset.notYouSteps", "reset.accountChangedNoEmail", "reset.accountSignedOut"]
    .every((k) => new RegExp(`"${k.replace(".", "\\.")}": \\{\\s*en: "[^"]+",\\s*vi: "[^"]+"`).test(copy)));

// C3 (QA-ENGINEERING-3 Minor 4): the account rule itself, run as it is (pure, imports nothing).
{
  const src = readFileSync(new URL("../../src/components/auth/resetAccount.ts", import.meta.url), "utf8");
  ok("resetAccount imports nothing", !/^\s*import\s/m.test(src));
  const dir = mkdtempSync(join(tmpdir(), "c3-reset-account-"));
  const file = join(dir, "resetAccount.mjs");
  writeFileSync(file, (await transform(src, { loader: "ts", format: "esm" })).code);
  const R = await import(pathToFileURL(file).href);
  const A = { id: "u-a", email: "a@example.invalid" }, A2 = { id: "u-a", email: "a@example.invalid" }, B = { id: "u-b", email: "b@example.invalid" };
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  ok("identityOf reads the session's own user, or none", same(R.identityOf({ user: { id: "u-a", email: "a@example.invalid" } }), A) && R.identityOf(null) === null && R.identityOf({ user: null }) === null);
  ok("the first answer only sets who it is", R.accountChangeOf(undefined, B, true) === null);
  ok("before the form is open nothing is said", R.accountChangeOf(A, B, false) === null && R.accountChangeOf(null, A, false) === null);
  ok("the same person again (a refreshed token, this page's own save) is no change", R.accountChangeOf(A, A2, true) === null);
  ok("another person while the form is open is said, with their e-mail", same(R.accountChangeOf(A, B, true), { kind: "changed", email: "b@example.invalid" }));
  ok("signed out while the form is open is said", same(R.accountChangeOf(A, null, true), { kind: "signedOut" }));
  ok("signed in again as someone after a sign-out is a change", same(R.accountChangeOf(null, B, true), { kind: "changed", email: "b@example.invalid" }));
  // The notice is said against the person the form opened for (review finding): it goes when they are back.
  ok("notice: another person than the form opened for is said", same(R.accountNoticeOf(A, B), { kind: "changed", email: "b@example.invalid" }));
  ok("notice: no session is said as signed out", same(R.accountNoticeOf(A, null), { kind: "signedOut" }));
  ok("notice: signed out and back in as the same person says nothing", R.accountNoticeOf(A, A2) === null);
  ok("notice: before the form opened for anyone, nothing", R.accountNoticeOf(undefined, B) === null);
}

// Aurelia C2 (R5 Minor 15): the public feedback form on the front door's patterns; its insert unchanged.
const fb = readFileSync(new URL("../../src/pages/ReceptionFeedback.tsx", import.meta.url), "utf8");
ok("feedback: the school's one lockup, not its own logo file", /<SchoolName/.test(fb) && !/logo-gold\.png/.test(fb));
ok("feedback: a <main> landmark", /<main[\s>]/.test(fb));
ok("feedback: the question is a label above the field, not only a placeholder", /what is going well, and what could be better\?/i.test(fb) && !/placeholder="What is going well/.test(fb));
ok("feedback: no '·'-joined bilingual sentences", !/ · /.test(fb));
ok("feedback: the message is marked invalid when it is why Send refused", /aria-invalid=\{messageInvalid \|\| undefined\}/.test(fb));
ok("feedback: the chosen relation is an outline with a check, not the action fill", /on \? "border-2 border-hec-ink/.test(fb) && !/border-hec-action bg-hec-action text-hec-on-action"/.test(fb));
ok("feedback: no looping spinner on Send", !/animate-spin/.test(fb));
// C3 (R6 Minor 8): nothing chosen for the visitor; Send asks in place; a real radio group.
ok("feedback: 'I am a...' starts with nothing chosen and goes back to nothing", /const \[relation, setRelation\] = useState\(""\);/.test(fb) && /setRelation\(""\);/.test(fb) && !/setRelation\("parent"\)/.test(fb));
ok("feedback: with nothing chosen, Send asks in place before any insert",
  /if \(!RELATIONS\.some\(\(r\) => r\.value === relation\)\) \{ setSendFailed\(false\); setError\(WORDS\.chooseRelation\); return; \}/.test(fb)
  && fb.indexOf("WORDS.chooseRelation); return;") < fb.indexOf('from("reception_feedback").insert('));
ok("feedback: the choice is a radio group, not pressed toggles", /type="radio" name="fb-relation"/.test(fb) && !/aria-pressed=\{on\}/.test(fb));
ok("feedback: after Send, focus goes to the thank-you", /if \(sent\) doneRef\.current\?\.focus\(\);/.test(fb));
ok("feedback: the insert is the same row, with no read-back",
  /from\("reception_feedback"\)\.insert\(\{\s*name: name\.trim\(\) \|\| null, relation, rating: rating \|\| null, message: message\.trim\(\)\.slice\(0, 1000\),\s*contact: contact\.trim\(\) \|\| null, may_show: mayShow,\s*\}\)/.test(fb) && !/\}\)\s*\.select\(/.test(fb));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
