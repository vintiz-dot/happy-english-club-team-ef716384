// Defend My Level's starter question bank (10 Dec 2026):
// supabase/migrations/20261210060000_defend_level_starter_bank.sql.
//
// The questions are words, and only a teacher can judge words; this holds
// what a machine can:
//   - the set is whole: 10 questions for each of 6 levels x 4 skills, and 3
//     writing tasks a level;
//   - each passes the same checks as a question a teacher types (cleanItem),
//     and starts at the difficulty the engine gives its level;
//   - the right answer's place is spread evenly, and it is not usually the
//     longest answer (two habits a child can learn instead of English);
//   - nothing is asked twice;
//   - a listening question never depends on telling the voices apart: the
//     device does not say "Tom:" and its voices are not a boy's or a girl's;
//   - in the database every row is a DRAFT nobody has checked, none is live,
//     no level becomes ready, and running the file twice adds nothing.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const FILE = "supabase/migrations/20261210060000_defend_level_starter_bank.sql";
const sql = readFileSync(FILE, "utf8");

const out = join(mkdtempSync(join(tmpdir(), "defend-starter-")), "bank.mjs");
await build({
  stdin: {
    contents: `export * from ${JSON.stringify(resolve("supabase/functions/_lib/defense-bank.ts"))};
               export * from ${JSON.stringify(resolve("supabase/functions/_lib/cat-engine.ts"))};
               export { bankReady } from ${JSON.stringify(resolve("supabase/functions/_lib/cat-test.ts"))};`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent",
});
const lib = await import(pathToFileURL(out).href);

let passed = 0;
const ok = (c, msg) => { assert.ok(c, msg); passed++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); passed++; };

const m = /\$bank\$([\s\S]*?)\$bank\$/.exec(sql);
ok(m, "the questions are one JSON block in the file");
const items = JSON.parse(m[1]);
const mcq = items.filter((i) => i.kind === "mcq");
const writing = items.filter((i) => i.kind === "writing");
const LEVELS = [...lib.CAT_LEVELS];
const SKILLS = ["grammar", "vocabulary", "reading", "listening"];

// ---- the set is whole ---------------------------------------------------------------
eq([items.length, mcq.length, writing.length], [258, 240, 18], "240 questions and 18 writing tasks");
for (const l of LEVELS) {
  for (const k of SKILLS) eq(mcq.filter((i) => i.cefr_level === l && i.skill === k).length, 10, `${l} ${k}: 10 questions`);
  eq(writing.filter((i) => i.cefr_level === l).length, 3, `${l}: 3 writing tasks`);
}

// ---- each is a question a teacher could have typed -------------------------------------
{
  let bad = [];
  for (const it of items) {
    const clean = lib.cleanItem(it);
    if (typeof clean === "string") { bad.push(`${it.cefr_level} ${it.skill} "${it.prompt}": ${clean}`); continue; }
    // cleanItem changes nothing: the file holds the words exactly as they will be stored.
    for (const f of ["kind", "skill", "cefr_level", "descriptor", "passage", "audio_script", "prompt", "options", "correct_index", "explanation", "expected_words"]) {
      if (JSON.stringify(clean[f]) !== JSON.stringify(it[f])) bad.push(`${it.cefr_level} ${it.skill} "${it.prompt}": ${f} would be stored differently`);
    }
  }
  eq(bad, [], "every question passes the checks a typed question does, unchanged");
}
{
  // The starting difficulty in the file is the engine's for that level.
  const rows = [...sql.matchAll(/\('(Pre-A1|A1|A2|B1|B2|C1)', (-?\d+\.\d+)\)/g)].map((r) => [r[1], Number(r[2])]);
  eq(rows, LEVELS.map((l) => [l, lib.priorDifficulty(l)]), "the file's starting difficulties are cat-engine's priorDifficulty");
}
{
  const plain = /^[\x20-\x7E]*$/;
  const odd = items.flatMap((it) => [it.prompt, it.passage, it.audio_script, it.explanation, it.descriptor, ...(it.options ?? [])]
    .filter((t) => t != null && !plain.test(t)).map((t) => `${it.cefr_level} ${it.skill}: ${t}`));
  eq(odd, [], "plain characters only: no emoji, no symbols a device may not show or say");
}
ok(mcq.filter((i) => i.skill === "grammar" || i.skill === "vocabulary").every((i) => i.prompt.split("___").length === 2), "a grammar or vocabulary question has exactly one gap");
ok(mcq.filter((i) => i.skill === "reading").every((i) => i.passage && !i.audio_script) && mcq.filter((i) => i.skill === "listening").every((i) => i.audio_script && !i.passage), "reading has a passage, listening has something to hear");
ok(writing.every((i) => i.expected_words >= 10 && i.expected_words <= 200), "every writing task says how much to write");

// ---- habits that are not English ----------------------------------------------------------
{
  const place = [0, 1, 2, 3].map((p) => mcq.filter((i) => i.correct_index === p).length);
  eq(place, [60, 60, 60, 60], "the right answer is in each place equally often");
  for (const l of LEVELS) {
    const mine = mcq.filter((i) => i.cefr_level === l);
    ok([0, 1, 2, 3].every((p) => mine.filter((i) => i.correct_index === p).length >= 5), `${l}: every place is the right one at least 5 times in 40`);
  }
  const longest = (set) => set.filter((i) => i.options.every((o, k) => k === i.correct_index || o.length < i.options[i.correct_index].length)).length / set.length;
  // By chance the right answer is the longest one time in four.
  ok(longest(mcq) <= 0.25, `the right answer is the longest no more often than chance (${longest(mcq).toFixed(3)})`);
  for (const k of ["reading", "listening"]) ok(longest(mcq.filter((i) => i.skill === k)) <= 0.25, `${k}: the right answer is the longest no more often than chance (${longest(mcq.filter((i) => i.skill === k)).toFixed(3)})`);
  ok(mcq.every((i) => !i.options.some((o) => /\b(all|none) of the above\b/i.test(o))), "no \"all of the above\"");
}

// ---- nothing twice ------------------------------------------------------------------------
{
  const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const seen = new Map();
  const dup = [];
  for (const it of items) {
    for (const [what, text] of [["question", it.passage || it.audio_script ? null : it.prompt], ["passage", it.passage], ["script", it.audio_script]]) {
      if (!text) continue;
      const key = `${what}:${norm(text)}`;
      if (seen.has(key)) dup.push(`${what} twice: ${text}`);
      seen.set(key, true);
    }
  }
  eq(dup, [], "no question, passage or script appears twice");
}

// ---- listening does not depend on the voices ---------------------------------------------
{
  const LABEL = /\b([A-Z][a-zA-Z]{1,15}):\s/g;
  const bad = [];
  for (const it of mcq.filter((i) => i.skill === "listening")) {
    const labels = [...new Set([...it.audio_script.matchAll(LABEL)].map((x) => x[1]))];
    if (!labels.length) continue;
    const spoken = it.audio_script.replace(LABEL, "");
    const asked = [it.prompt, ...it.options].join(" ");
    // A question must not ask about "the boy" when the only clue is a voice.
    if (/\b(the|a) (boy|girl|man|woman|first speaker|second speaker)\b/i.test(asked)) bad.push(`${it.cefr_level}: asks by voice: ${it.prompt}`);
    // Anyone the question names is named aloud.
    for (const name of labels) if (new RegExp(`\\b${name}\\b`).test(asked) && !new RegExp(`\\b${name}\\b`).test(spoken)) bad.push(`${it.cefr_level}: ${name} is never said aloud: ${it.prompt}`);
  }
  eq(bad, [], "every dialogue names aloud the person it asks about");
}

// ---- in the database: drafts, nothing live, safe twice --------------------------------------
{
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
    CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, linked_user_id uuid);
    CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULL::uuid $f$;
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
    CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  `);
  for (const f of ["supabase/migrations/20260730100000_cefr_level_defense.sql", "supabase/migrations/20261205150000_defend_level_adaptive_bank.sql"]) {
    await db.exec(readFileSync(f, "utf8"));
  }
  // A question a teacher already wrote, which the file must leave alone.
  await db.exec(`INSERT INTO public.defense_items (kind, skill, cefr_level, prompt, options, correct_index, difficulty, difficulty_prior, source)
                 VALUES ('mcq','grammar','A2','Mine: she ___ here.','["is","am","are","be"]',0,-1.405,-1.405,'teacher')`);
  await db.exec(sql);
  const count = async (where = "true") => Number((await db.query(`SELECT count(*)::int AS n FROM public.defense_items WHERE ${where}`)).rows[0].n);
  eq(await count(), 259, "258 rows go in beside the one already there");
  eq(await count("source = 'ai_draft' AND status = 'draft' AND reviewed_by IS NULL AND reviewed_at IS NULL AND NOT needs_review"), 258, "every one is a draft nobody has checked");
  eq(await count("status IN ('live','pretest')"), 0, "nothing is live or on trial");
  eq(await count("difficulty <> difficulty_prior OR calibration_n <> 0"), 0, "each starts at its level's difficulty, unmeasured");
  {
    const { rows } = await db.query(`SELECT cefr_level, min(difficulty)::float8 AS lo, max(difficulty)::float8 AS hi FROM public.defense_items WHERE source = 'ai_draft' GROUP BY 1`);
    ok(rows.length === 6 && rows.every((r) => r.lo === r.hi && r.lo === lib.priorDifficulty(r.cefr_level)), "the stored difficulty is the engine's for the level");
  }
  {
    const { rows } = await db.query(`SELECT prompt, options, correct_index, passage, audio_script FROM public.defense_items WHERE source = 'ai_draft' AND kind = 'mcq'`);
    const byPrompt = new Map(mcq.map((i) => [`${i.prompt}|${i.passage ?? ""}|${i.audio_script ?? ""}`, i]));
    ok(rows.length === 240 && rows.every((r) => {
      const src = byPrompt.get(`${r.prompt}|${r.passage ?? ""}|${r.audio_script ?? ""}`);
      return src && JSON.stringify(r.options) === JSON.stringify(src.options) && r.correct_index === src.correct_index;
    }), "the answers and the key are stored as written");
  }
  // No level is ready on drafts alone: children keep the staged test until a teacher approves.
  {
    const { rows } = await db.query(`SELECT cefr_level, count(*)::int AS n FROM public.defense_items WHERE kind = 'mcq' AND status = 'live' GROUP BY 1`);
    const live = Object.fromEntries(rows.map((r) => [r.cefr_level, r.n]));
    ok(LEVELS.every((l) => !lib.bankReady(live, l)), "no level is ready while the questions are drafts");
  }
  // The table's own rule: a draft cannot be made live without a reviewer.
  {
    let refused = null;
    try { await db.exec(`UPDATE public.defense_items SET status = 'live' WHERE source = 'ai_draft'`); } catch (e) { refused = e.message; }
    ok(refused && /defense_items_reviewed/.test(refused), "the table refuses to make them live without a teacher's review");
  }
  await db.exec(sql);
  eq(await count(), 259, "running the file again adds nothing");
  // Once a teacher has approved them all, every level is ready.
  await db.exec(`UPDATE public.defense_items SET status = 'live', reviewed_by = gen_random_uuid(), reviewed_at = now() WHERE source = 'ai_draft'`);
  {
    const { rows } = await db.query(`SELECT cefr_level, count(*)::int AS n FROM public.defense_items WHERE kind = 'mcq' AND status = 'live' GROUP BY 1`);
    const live = Object.fromEntries(rows.map((r) => [r.cefr_level, r.n]));
    ok(LEVELS.every((l) => lib.bankReady(live, l)), "approved, the set makes every level ready for the adaptive test");
  }
  await db.close();
}

console.log(`defend-starter-bank: ${passed} passed`);
