// The public "Join the club" form must not offer a staff role (audit F-01).
//
// The database decides what a new account holds; this is the other half: the
// form does not invite a visitor to ask for teacher or admin. Reads the
// source of src/pages/Auth.tsx - there is no browser here.
import { readFileSync } from "node:fs";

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
ok("reset: the form names the account the session holds", /k="reset\.forAccount" vars=\{\{ email: account \}\}/.test(reset) && /k="reset\.forThisDevice"/.test(reset));
ok("reset: the account is read from the sessions the existing calls already return",
  /setAccount\(session\?\.user\?\.email \?\? null\)/.test(reset) && /setAccount\(\(a\) => a \?\? data\.session\?\.user\?\.email \?\? null\)/.test(reset));
ok("reset: 'Not your account?' is said, and a failed link on a signed-in device says the way on",
  /k="reset\.notYou"/.test(reset) && /const signedInHere = expired && ready;/.test(reset) && /k="reset\.expiredSignedIn"/.test(reset));
ok("reset: the auth calls are the same three, once each, and nothing signs anyone out",
  (reset.match(/supabase\.auth\.updateUser\(\{ password \}\)/g) ?? []).length === 1
  && (reset.match(/supabase\.auth\.onAuthStateChange\(/g) ?? []).length === 1
  && (reset.match(/supabase\.auth\.getSession\(\)/g) ?? []).length === 1
  && !/signOut/.test(reset));
ok("reset: every new sentence is in the copy with its Vietnamese and the e-mail slot",
  ["reset.forAccount", "reset.expiredSignedIn"].every((k) => new RegExp(`"${k.replace(".", "\\.")}": \\{\\s*en: "[^"]*\\{email\\}[^"]*",\\s*vi: "[^"]*\\{email\\}`).test(copy))
  && ["reset.forThisDevice", "reset.notYou", "reset.expiredSignedInNoEmail"].every((k) => new RegExp(`"${k.replace(".", "\\.")}": \\{\\s*en: "[^"]+",\\s*vi: "[^"]+"`).test(copy)));

// Aurelia C2 (R5 Minor 15): the public feedback form on the front door's patterns; its insert unchanged.
const fb = readFileSync(new URL("../../src/pages/ReceptionFeedback.tsx", import.meta.url), "utf8");
ok("feedback: the school's one lockup, not its own logo file", /<SchoolName/.test(fb) && !/logo-gold\.png/.test(fb));
ok("feedback: a <main> landmark", /<main[\s>]/.test(fb));
ok("feedback: the question is a label above the field, not only a placeholder", /what is going well, and what could be better\?/i.test(fb) && !/placeholder="What is going well/.test(fb));
ok("feedback: no '·'-joined bilingual sentences", !/ · /.test(fb));
ok("feedback: the message is marked invalid when it is why Send refused", /aria-invalid=\{messageInvalid \|\| undefined\}/.test(fb));
ok("feedback: the chosen relation is an outline with a check, not the action fill", /on \? "border-2 border-hec-ink/.test(fb) && !/border-hec-action bg-hec-action text-hec-on-action"/.test(fb));
ok("feedback: no looping spinner on Send", !/animate-spin/.test(fb));
ok("feedback: the insert is the same row, with no read-back",
  /from\("reception_feedback"\)\.insert\(\{\s*name: name\.trim\(\) \|\| null, relation, rating: rating \|\| null, message: message\.trim\(\)\.slice\(0, 1000\),\s*contact: contact\.trim\(\) \|\| null, may_show: mayShow,\s*\}\)/.test(fb) && !/\}\)\s*\.select\(/.test(fb));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
