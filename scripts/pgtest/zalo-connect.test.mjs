// A parent connects Zalo with no code to copy: supabase/migrations/20270101020000_zalo_one_tap_connect.sql (owner,
// 1 Jan 2027: "one tap secure activation", "no parent can access a wrong student"). Holds:
//   - the list of classes starts with the five named, a second run keeps a later choice, an empty list is nobody;
//   - the child of the page and the Zalo that wrote are joined, with the child's brothers and sisters, nobody else;
//   - another child's ask, a link made before the ask, a stale half, a used half, a guess: nothing is connected;
//   - a page loaded twice says the same; a new link for the child kills an open ask; at most 6 Zalo per child;
//   - chatter from a connected parent gets no link; at most one link per 30 seconds and ten a day; none unless On;
//   - the browser can read neither table nor make an invite.
// Every child and class here is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FILES = process.argv.slice(2);
if (FILES.length !== 10) { console.log("usage: zalo-connect.test.mjs <its 10 migrations, in run.mjs>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const sib = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "zalo-homework-notices.test.mjs"), "utf8");
const from = sib.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sib.slice(from, sib.indexOf("\n`;", from)).replace(/\\`/g, "`") + `
  ALTER TABLE public.sessions ADD COLUMN status text NOT NULL DEFAULT 'Scheduled';
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, submitted_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111", TEACHER = "22222222-2222-2222-2222-222222222222";
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const id = async (s, p) => (await one(s, p)).id;
await db.exec(PRELUDE);
await q(`INSERT INTO public.user_roles VALUES ($1, 'admin'), ($2, 'teacher')`, [ADMIN, TEACHER]);
for (const f of FILES.slice(0, 7)) await db.exec(readFileSync(f, "utf8"));
const cls = {};
for (const n of ["Venus", "Jupiter", "Mars", "SKY 1", "Sun Class", "Stars"]) cls[n] = await id(`INSERT INTO public.classes (name) VALUES ($1) RETURNING id`, [n]);
await db.exec(readFileSync(FILES[7], "utf8"));
const sql = readFileSync(FILES[8], "utf8");
try { await db.exec(sql); ok("installs", true); } catch (e) { ok("installs", false, e.message); console.log(`${pass} passed, ${fail} failed`); process.exit(1); }

const fam = (n) => id(`INSERT INTO public.families (name) VALUES ($1) RETURNING id`, [n]);
const kid = async (name, c, family = null, active = true) => {
  const s = await id(`INSERT INTO public.students (full_name, family_id, is_active) VALUES ($1, $2, $3) RETURNING id`, [name, family, active]);
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, current_date - 30)`, [s, cls[c]]);
  return s;
};
const F = await fam("Tran"), G = await fam("Le");
const AN = await kid("An Tran", "Jupiter", F), BINH = await kid("Binh Tran", "Stars", F); await kid("Gone Tran", "Mars", F, false);
const CHI = await kid("Chi Le", "Mars", G), DUY = await kid("Duy", "Venus"), EM = await kid("Em", "Stars");
await q(`UPDATE public.zalo_bots SET token = '1234567890:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', secret = 'ssssssssssssssssssssssssssssssssssssssss' WHERE id = 1`);

const as = async (role, uid, text, p) => {
  await db.exec("BEGIN"); await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]); await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = (await db.query(text, p)).rows[0]?.j; await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); return `error: ${e.message}`; }
};
const anon = (t, p) => as("anon", null, t, p);
const tokenOf = async (s) => (await one(`SELECT public.report_parent_link_token($1) t`, [s])).t;
let n = 0;
const hex = () => (++n).toString(16).padStart(32, "a");
const ask = async (s, a = hex()) => ((await anon(`SELECT public.parent_zalo_ask($1, $2) j`, [await tokenOf(s), a])) === true ? a : null);
const write = async (chat, text = "chào") => {
  const r = (await one(`SELECT public.zalo_bot_message(1::smallint, $1, $2, $3) j`, [chat, `Zalo ${chat}`, text])).j;
  return (await one(`SELECT public.zalo_bot_invite(1::smallint, $1, $2) k`, [chat, r.reply])).k;
};
const finish = (a, k) => anon(`SELECT public.parent_zalo_finish($1, $2) j`, [a, k]);
const gets = async (chat) => (await q(`SELECT s.full_name n FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat JOIN public.students s ON s.id = l.student_id WHERE c.chat_id = $1 ORDER BY 1`, [chat])).map((r) => r.n);
const older = (t, col, mins) => q(`UPDATE public.${t} SET created_at = created_at - make_interval(mins => $1) WHERE ${col} IS NULL`, [mins]);
const NO = { ok: false, why: "expired" };

// ---- not On: nothing starts
eq("not On: the page cannot begin", await ask(AN), null);
eq("not On: the bot makes no link", await write("early"), null);
await q(`UPDATE public.zalo_bot_settings SET mode = 'on' WHERE id = 1`);

// ---- classes
const pilot = () => as("authenticated", ADMIN, `SELECT public.zalo_bot_pilot() AS j`);
eq("the five classes named by the owner", (await pilot()).classes.map((c) => c.name), ["Jupiter", "Mars", "SKY 1", "Sun Class", "Venus"]);
eq("a class that was not named cannot begin", await ask(EM), null);

// ---- the way it should go
const a1 = await ask(AN), k1 = await write("mum");
ok("the page begins and the bot answers with a key", !!a1 && /^[0-9a-f]{32}$/.test(k1 ?? ""));
eq("connected: the child and the active sibling, and it says which Zalo", await finish(a1, k1), { ok: true, who: "Zalo mum", names: ["An Tran", "Binh Tran"] });
eq("... exactly those two", await gets("mum"), ["An Tran", "Binh Tran"]);
eq("the page loaded again says the same", (await finish(a1, k1)).ok, true);

// ---- never a wrong child
const a2 = await ask(CHI);
eq("a used link with another child's page: nothing", await finish(a2, k1), NO);
eq("a used page secret with another Zalo's link: nothing", await finish(a1, await write("stranger")), NO);
eq("... the stranger gets no child", await gets("stranger"), []);
eq("a guessed page secret", await finish("f".repeat(32), await write("s2")), NO);
eq("a guessed link", await finish(a2, "f".repeat(32)), NO);
eq("half a secret, or none", [await finish(null, k1), await finish("abc", k1), await finish(a2, "")], [NO, NO, NO]);
const old = await write("s3");
const a3 = await ask(DUY);
eq("a link made BEFORE the parent's tap (sent by somebody else) connects nothing", await finish(a3, old), NO);
eq("... and the child has no Zalo", (await one(`SELECT count(*)::int c FROM public.zalo_bot_links WHERE student_id = $1`, [DUY])).c, 0);
ok("a wrong page token begins nothing", /Link not found/.test(await anon(`SELECT public.parent_zalo_ask($1, $2) j`, ["0".repeat(32), hex()])));
eq("one secret cannot be taken over for another child", await ask(DUY, a2), null);

// ---- time
const a4 = await ask(DUY), k4 = await write("dad");
await older("zalo_bot_invites", "ask_hash", 61); await older("zalo_bot_asks", "used_at", 61);
eq("the link is dead after an hour", await finish(a4, k4), NO);
const k5 = await write("dad");
await older("zalo_bot_asks", "used_at", 61);
eq("the page's secret is dead after two hours", await finish(a4, k5), NO);

// ---- a new link for the child
const a6 = await ask(DUY), k6 = await write("dad2");
await q(`UPDATE public.report_parent_links SET token = repeat('b', 32) WHERE student_id = $1`, [DUY]);
eq("a renewed child link kills what was begun from the old one", await finish(a6, k6), NO);

// ---- ... and the Zalo connected with the old one loses the whole family record, and nobody else
for (const f of [1, 2]) { // safe to run twice
  try { await db.exec(readFileSync(FILES[9], "utf8")); ok(`the renewal update installs (${f})`, true); } catch (e) { ok(`the renewal update installs (${f})`, false, e.message); }
}
const before = await q(`SELECT chat, student_id FROM public.zalo_bot_links`);
const chatId = async (c) => (await one(`SELECT id FROM public.zalo_bot_chats WHERE chat_id = $1`, [c])).id;
const put = async (c, ...kids) => { for (const k of kids) await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [await chatId(c), k]); };
const turn = (s, l) => q(`UPDATE public.report_parent_links SET token = repeat($2, 32) WHERE student_id = $1`, [s, l]);
await put("mum", CHI);           // a child of another family on the same Zalo
await put("stranger", BINH);     // only the brother
await put("dad", DUY, EM);       // two children with no family record
await put("s2", DUY);
await turn(AN, "c");
eq("renewed: that Zalo loses the child and the brother, keeps another family's child", await gets("mum"), ["Chi Le"]);
eq("... a Zalo that had only the brother keeps him", await gets("stranger"), ["Binh Tran"]);
eq("... children without a family are not touched", [await gets("dad"), await gets("s2")], [["Duy", "Em"], ["Duy"]]);
eq("... the old code is gone", (await one(`SELECT zalo_code c FROM public.report_parent_links WHERE student_id = $1`, [AN])).c, null);
await turn(AN, "d");
eq("renewed again: nothing more goes", [await gets("mum"), await gets("stranger"), await gets("dad")], [["Chi Le"], ["Binh Tran"], ["Duy", "Em"]]);
await turn(DUY, "e");
eq("a child without a family: only that child goes, from every Zalo", [await gets("dad"), await gets("s2")], [["Em"], []]);
await q(`UPDATE public.report_parent_links SET zalo_code = '12345678' WHERE student_id = $1`, [EM]);
await q(`UPDATE public.report_parent_links SET token = token WHERE student_id = $1`, [DUY]);
eq("the same link saved again changes nothing", await gets("dad"), ["Em"]);
eq("the chats stay", (await one(`SELECT count(*)::int c FROM public.zalo_bot_chats WHERE chat_id IN ('mum', 'dad', 's2')`)).c, 3);
const again1 = await ask(AN); await older("zalo_bot_invites", "ask_hash", 2);
const again2 = await write("mum");
eq("the family connects again with the new link", (await finish(again1, again2)).ok, true);
await q(`DELETE FROM public.zalo_bot_links`);
for (const l of before) await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2)`, [l.chat, l.student_id]);

// ---- a class taken off the list in between
const a7 = await ask(CHI), k7 = await write("le");
await as("authenticated", ADMIN, `SELECT public.zalo_bot_set_classes($1) AS j`, [[cls.Venus, cls.Jupiter]]);
eq("the class left the list: nothing", await finish(a7, k7), NO);

// ---- who may choose; nobody rather than everybody
ok("a teacher cannot change the classes", /Admins only/.test(await as("authenticated", TEACHER, `SELECT public.zalo_bot_set_classes(NULL) AS j`)));
await db.exec(sql);
eq("a second run keeps the later choice", (await pilot()).classes.map((c) => [c.name, c.children, c.connected]), [["Jupiter", 1, 1], ["Venus", 1, 0]]);
await as("authenticated", ADMIN, `SELECT public.zalo_bot_set_classes('{}') AS j`);
eq("an empty list: nobody", [await ask(AN), await ask(DUY)], [null, null]);
eq("the older screen's choice still works", (await as("authenticated", ADMIN, `SELECT public.zalo_bot_set_pilot($1) AS j`, [cls.Venus])).class_name, "Venus");
await as("authenticated", ADMIN, `SELECT public.zalo_bot_set_classes(NULL) AS j`);
ok("every class", !!(await ask(EM)));

// ---- chatter and limits
await q(`DELETE FROM public.zalo_bot_asks`);
eq("a connected parent's chatter gets no link", await write("mum", "cảm ơn cô"), null);
await ask(CHI);
ok("... but does when somebody has just begun for another child", !!(await write("mum")));
eq("three messages in a row: one link", [!!(await write("fast")), await write("fast"), await write("fast")], [true, null, null]);
let made = 0;
for (let i = 0; i < 14; i++) { await q(`UPDATE public.zalo_bot_invites SET created_at = created_at - interval '1 minute'`); if (await write("many")) made++; }
eq("at most ten links a day to one Zalo", made, 10);
for (let i = 0; i < 6; i++) { const a = await ask(CHI); await finish(a, await write(`six${i}`)); }
eq("a seventh Zalo for one child is refused", await finish(await ask(CHI), await write("seven")), { ok: false, why: "full" });
eq("... and gets nothing", await gets("seven"), []);

// ---- what a browser can reach
for (const role of ["anon", "authenticated"]) {
  for (const t of ["zalo_bot_asks", "zalo_bot_invites", "zalo_bot_classes"]) ok(`${role} cannot read ${t}`, /permission denied/.test(await as(role, ADMIN, `SELECT count(*) j FROM public.${t}`)));
  ok(`${role} cannot make a link`, /permission denied/.test(await as(role, ADMIN, `SELECT public.zalo_bot_invite(1::smallint, 'mum', 'help') j`)));
}
eq("no secret is kept as it is", (await one(`SELECT count(*)::int c FROM public.zalo_bot_asks a, public.zalo_bot_invites i WHERE length(a.ask_hash) <> 64 OR length(i.key_hash) <> 64`)).c, 0);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
