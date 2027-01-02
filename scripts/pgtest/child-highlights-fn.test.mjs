// lesson-report-draft writing each child's part (owner, 11 Dec 2026: "it must contain real details from the class"):
// the REAL function bundled with esbuild, the Anthropic SDK and every Supabase client replaced by stand-ins that
// answer from made-up rows. Held here:
//   - a whole draft: the draft's own call and the children's second read side by side, the children's parts from
//     the lesson's own lines, what the run cost kept apart, and what is saved;
//   - a class too big for one call is read a few children at a time, side by side; one call failing, refusing or
//     running out of time costs only its own children (the fixed rules write for them) and never the draft;
//   - "Write the children's parts again" keeps the saved draft and makes no draft call;
//   - the switches (CHILD_HIGHLIGHTS, CLAUDE_CHILD_MODEL), a transcript nobody may read, lines that cannot be read;
//   - nothing of a child (name, id, words) is ever logged, and no child's database id goes to the model's second read.
// Every lesson, name and sentence below is made up.
import { build } from "esbuild";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const eq = (n, g, w) => { const a = JSON.stringify(canon(g)), b = JSON.stringify(canon(w)); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

// ---------------------------------------------------------------------------------------------- the made-up school
const U = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SESSION = U(900), CLASS_ID = U(901), TEACHER_ID = U(902), REPORT = U(903), LAST_REPORT = U(904);
const [MAI, ROCKET, BAO, AN, KIM, LINH] = [1, 2, 3, 4, 5, 6].map(U);
const T = {
  why: "Mai, why do plants need the sun?", because: "Because the plant make food from the sun light", read: "Rocket, read number two.",
  seed: "The seed need water and warm soil", home: "What can we plant at home?", beans: "We can plant the beans when the weather is warm",
  baoCall: "Bao Le, what do you think?", bao: "I think we should plant more flowers", forget: "If we forget the water the plant will be sad",
  weeds: "We should pull the weeds after the rain stops",
};
// [start s, end s, track, words, { T: the teacher's mic, g: voice group, own: [child, how the database ties it] }]
const GARDEN = [
  [10, 13, "teacher", "Today we talk about the school garden.", { T: 1 }],
  [14, 17, "teacher", T.why, { T: 1 }],
  [18, 22, "mic1", T.because, { g: "G1", own: [MAI, "named"] }],
  [40, 43, "teacher", T.read, { T: 1 }],
  [44, 47, "mic2", T.seed, { g: "G2", own: [ROCKET, "tapped"] }],
  [70, 73, "teacher", T.home, { T: 1 }],
  [74, 78, "mic1", T.beans, { g: "G1", own: [MAI, "named"] }],
  [79, 80.5, "teacher", T.baoCall, { T: 1 }],
  [81, 85, "mic3", T.bao, { own: [BAO, "seat"] }],
  [95, 99, "mic1", T.forget, { g: "G1", own: [MAI, "named"] }],
  [144, 148, "mic4", T.weeds, { own: [LINH, "seat"] }],
  [185, 187, "mic3", "It is very hot", { g: "G7" }],
];
const KIDS = [[MAI, "Mai  Tran"], [ROCKET, "Rocket"], [BAO, "Bao Le"], [AN, "An Vu"], [KIM, "Kim Do"], [LINH, "Linh Pham"]];
const lessonOf = (rows, mics = { teacher_worn: true, settings: {} }) => ({
  body: { lesson: { duration_s: 5400 }, mics, lines: rows.map(([t, e, src, text, x = {}]) => ({ t, e, text, src, ...(x.T ? { who: "T" } : {}), ...(x.g ? { g: x.g } : {}) })) },
  owned: rows.filter((r) => r[4]?.own).map(([t, e, , text, x]) => ({ student_id: x.own[0], t_start_ms: Math.round(t * 1000), t_end_ms: Math.round(e * 1000), text, how: x.own[1] })),
});
/** The rows each table answers with. A function gets the query, the caller's token, and whether the service key is asking. */
function garden() {
  const { body, owned } = lessonOf(GARDEN);
  return {
    run: 4, owned,
    tables: {
      sessions: [{ id: SESSION, class_id: CLASS_ID, date: "2026-12-10", start_time: "17:30:00", end_time: "19:00:00", status: "Held", teacher_id: TEACHER_ID,
        classes: { name: "Maple", curriculum: null, age_range: null } }],
      enrollments: KIDS.map(([student_id, full_name]) => ({ student_id, start_date: "2026-09-01", end_date: null, students: { id: student_id, full_name } })),
      attendance: [[MAI, "Present"], [ROCKET, "Present"], [BAO, "Late"], [AN, "Absent"], [LINH, "Present"]].map(([student_id, status]) => ({ student_id, status })),
      point_transactions: [[MAI, 10, "full sentence"], [MAI, 10, "full sentence"], [ROCKET, 10, null], [LINH, 5, "helping"]].map(([student_id, points, notes]) => ({ student_id, points, type: "participation", notes })),
      lesson_report_photos: [], homeworks: [], session_lesson_plans: [], class_recordings: [], class_transcripts: [], homework_submissions: [], lesson_quiz_feels: [],
      student_work: [{ id: U(700), student_id: MAI, ocr_text: "My plant is small. It need sun every day.", storage_path: null, mime_type: null, created_at: "2026-12-10T11:00:00Z", workflow: "classwork" }],
      lesson_monitor_targets: [{ words: ["soil", "seed"], structures: ["weather"] }],
      // Only the lesson's own teacher reads the lesson monitor's report and its voice questions (RLS).
      lesson_monitor_reports: (q, token, service) => (service || people.get(token)?.own ? [{ id: REPORT, body, recording_id: null }] : []),
      lesson_monitor_voice_groups: (q, token, service) => (service || people.get(token)?.own ? [["G1", "child"], ["G2", "child"], ["G7", null], ["G8", null]].map(([group_key, answer]) => ({ group_key, answer, report_id: REPORT })) : []),
      lesson_mic_seats: [[MAI, 2, "2026-12-10T10:31:00Z"], [MAI, 1, "2026-12-10T10:40:00Z"], [ROCKET, 2, "2026-12-10T10:41:00Z"], [BAO, 3, "2026-12-10T10:42:00Z"], [LINH, 4, "2026-12-10T10:43:00Z"]]
        .map(([student_id, mic, at]) => ({ student_id, mic, at })),
      lesson_reports: [{ id: LAST_REPORT, review_homework_id: null, staff_part: { gaps: [] }, sessions: { date: "2026-12-08" } }],
      lesson_report_students: [{ report_id: LAST_REPORT, student_id: MAI, part: { focus_next: "Add -s to the verb after he, she or it." } }],
      student_nicknames: [{ student_id: MAI, nickname: "Mai" }, { student_id: AN, nickname: "An" }],
      lesson_report_drafts: [],
      user_roles: () => [...people.values()].filter((p) => p.role).map((p) => ({ user_id: p.id, role: p.role })),
      teachers: (q, token) => (people.get(token)?.own ? [{ id: TEACHER_ID, user_id: people.get(token).id, full_name: "Teacher One" }] : []),
    },
  };
}

// ---------------------------------------------------------------------------------------------- Supabase, stood in for
const SERVICE_KEY = "service-key-for-tests", ANON_KEY = "anon-key-for-tests";
const people = new Map();
let world = garden();
const seen = { reads: [], rpc: [], finish: [], claim: [] };
function fakeClient(key, opts) {
  const token = String(opts?.global?.headers?.Authorization ?? "").replace(/^Bearer\s+/i, "");
  const from = (table) => {
    const q = { eq: [], calls: [], one: false };
    const exec = async () => {
      seen.reads.push({ table, service: key === SERVICE_KEY });
      const t = world.tables[table];
      if (t === undefined) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` } };
      const got = typeof t === "function" ? t(q, token, key === SERVICE_KEY) : t;
      if (!Array.isArray(got)) return { data: null, error: got?.error ?? { code: "XX000", message: "unreadable" } };
      const rows = got.filter((r) => q.eq.every(([c, v]) => !(c in r) || r[c] === v));
      return { data: q.one ? rows[0] ?? null : rows, error: null };
    };
    const b = new Proxy({}, { get(_, prop) {
      if (prop === "then") return (res, rej) => exec().then(res, rej);
      if (prop === "maybeSingle" || prop === "single") return () => { q.one = true; return b; };
      if (prop === "eq") return (c, v) => { q.eq.push([c, v]); return b; };
      return (...args) => { q.calls.push([String(prop), ...args]); return b; };
    } });
    return b;
  };
  return {
    from,
    auth: { getUser: async (t) => people.has(t) ? { data: { user: { id: people.get(t).id, email: null } }, error: null } : { data: { user: null }, error: { message: "invalid token" } } },
    rpc: (name, args = {}) => {
      let range = null;
      const exec = async () => {
        seen.rpc.push({ name, args, range });
        if (name === "lesson_report_claim") { seen.claim.push(args); return world.claimError ? { data: null, error: world.claimError } : { data: world.run, error: null }; }
        if (name === "lesson_report_finish") { seen.finish.push(args); return { data: true, error: null }; }
        if (name === "lesson_highlights_child_lines") {
          if (world.ownedError) return { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
          return { data: range ? world.owned.slice(range[0], range[1] + 1) : world.owned.slice(0, 1000), error: null };
        }
        return { data: null, error: { code: "PGRST202", message: `no function ${name}` } };
      };
      const b = { range(a, z) { range = [a, z]; return b; }, then(res, rej) { return exec().then(res, rej); } };
      return b;
    },
    storage: { from: () => ({ download: async () => ({ data: null, error: null }) }) },
  };
}
globalThis.__fakeCreateClient = (_url, key, opts) => fakeClient(key, opts);
let nextPerson = 100;
/** A fresh account each time (the function allows 12 drafts an hour per account). `own`: the lesson's own teacher. */
function person(role, own = false) {
  const id = U(nextPerson++), token = `jwt-${id}`;
  people.set(token, { id, role, own });
  return token;
}

// ---------------------------------------------------------------------------------------------- Claude, stood in for
const claude = { calls: [], main: null, child: null };
const isChild = (p) => p.output_config?.format?.type === "json_schema";
const answer = (p, data, usage) => ({ stop_reason: "end_turn", model: p.model, content: [{ type: "text", text: JSON.stringify(data) }], usage });
const promptOf = (p) => p.messages[0].content[0].text;
const kidsOf = (p) => promptOf(p).split("\n\nCHILDREN:\n")[1].split("\n\nLINES:\n")[0];
/** A model that follows the instructions: for each child in its list, one sentence quoting the first line that child may quote. */
function writeFor(p) {
  const children = [];
  let cur = null;
  for (const row of kidsOf(p).split("\n")) {
    const head = /^(C\d+) = /.exec(row);
    if (head) { cur = { id: head[1], highlight: [], focus: [] }; children.push(cur); continue; }
    const q = /^ {2}may quote, (?:sure|heard at the mic): L(\d+)/.exec(row);
    if (q && cur && !cur.highlight.length) cur.highlight.push({ en: "In the lesson {{NAME}} said {q1}.", vi: "Trong buổi học {{NAME}} đã nói {q1}.", quotes: [{ line: Number(q[1]), from: 0, to: -1 }], about: [], work: [], better: "" });
  }
  return { children };
}
const DRAFT_REPLY = () => ({
  lesson: { title: "In the garden", title_vi: "Trong vườn", summary: "We talked about what plants need.", summary_vi: "Cả lớp nói về những gì cây cần." },
  students: [
    { student_id: MAI, highlight: "Mai Tran earned 20 points for speaking in class today.", highlight_vi: "Mai Tran được 20 điểm.", focus_next: "Keep reading aloud at home.", focus_next_vi: "Tiếp tục đọc to ở nhà.", work_ids: [], name_moments: [] },
    { student_id: LINH, highlight: "Linh Pham earned 5 points for helping.", highlight_vi: "Linh Pham được 5 điểm vì giúp bạn.", focus_next: "", focus_next_vi: "", work_ids: [], name_moments: [] },
  ],
});
const reset = () => {
  claude.main = (p) => answer(p, DRAFT_REPLY(), { input_tokens: 9000, output_tokens: 4000 });
  claude.child = (p) => answer(p, writeFor(p), { input_tokens: 2100, output_tokens: 300 });
};
reset();
globalThis.__claude = async (p) => { claude.calls.push(p); return isChild(p) ? claude.child(p) : claude.main(p); };

// ---------------------------------------------------------------------------------------------- the real function
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: ANON_KEY, ANTHROPIC_API_KEY: "test-key" };
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
let E = null;
{
  const stubs = { name: "stubs", setup(b) {
    b.onResolve({ filter: /^(https?:\/\/|npm:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => a.path.includes("anthropic-ai/sdk")
      ? { contents: "export default class Anthropic { constructor(o) { this.o = o; this.beta = { messages: { create: (p) => globalThis.__claude(p) } }; } }", loader: "js" }
      : { contents: "export const createClient = (...args) => globalThis.__fakeCreateClient(...args);", loader: "js" });
  } };
  const dir = resolve(tmpdir(), `child-highlights-fn-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  for (const [entry, name] of [["supabase/functions/lesson-report-draft/index.ts", "fn.mjs"], ["supabase/functions/_lib/child-highlights.ts", "engine.mjs"]]) {
    const out = await build({ entryPoints: [resolve(repo, entry)], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent", plugins: [stubs] });
    writeFileSync(resolve(dir, name), out.outputFiles[0].text);
    const mod = await import(pathToFileURL(resolve(dir, name)).href);
    if (name === "engine.mjs") E = mod;
  }
}
ok("the function registers its handler", typeof handler === "function");

const logged = [];
/** One request, start to finish (no EdgeRuntime here, so the function finishes its work before it answers). */
async function call(token, payload) {
  for (const k of Object.keys(seen)) seen[k].length = 0;
  claude.calls.length = 0;
  logged.length = 0;
  const real = { log: console.log, error: console.error, warn: console.warn };
  for (const k of Object.keys(real)) console[k] = (...a) => { logged.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
  try {
    const headers = { "content-type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await handler(new Request("http://localhost/fn", { method: "POST", headers, body: JSON.stringify(payload) }));
    return { status: res.status, body: await res.json().catch(() => null) };
  } finally { Object.assign(console, real); }
}
const saved = () => seen.finish[0];
const student = (sid) => saved().p_body.students.find((s) => s.student_id === sid);
const by = () => saved().p_body.students.map((s) => s.evidence?.by ?? "-");
const childCalls = () => claude.calls.filter(isChild);
const mainCalls = () => claude.calls.filter((p) => !isChild(p));
const secret = () => [MAI, ROCKET, BAO, AN, KIM, LINH, "Mai", "Tran", "Rocket", "Bao Le", "Linh", "Kim Do", "plant", "seed", "flowers", "garden"];
const quiet = () => !logged.some((l) => secret().some((w) => l.includes(w)));

// ---------------------------------------------------------------------------------------------- who may ask
{
  eq("no sign-in: refused, nothing read or spent", [(await call(null, { session_id: SESSION })).status, claude.calls.length, seen.finish.length], [401, 0, 0]);
  eq("a family account: refused, nothing spent", [(await call(person("family"), { session_id: SESSION })).status, claude.calls.length, seen.claim.length], [403, 0, 0]);
  world.claimError = { code: "P0001", message: "A draft is being built for this lesson" };
  const busy = await call(person("teacher", true), { children_of: SESSION });
  eq("a run the database refuses (one is building, or six today) spends nothing", [busy.status, busy.body.error, claude.calls.length], [409, "A draft is being built for this lesson", 0]);
  world = garden();
  // "Write the children's parts again" names its lesson as children_of and sends no session_id: a copy of the function
  // from before that request then answers "session_id is required" and starts nothing (with a flag beside session_id
  // it would have rebuilt the whole draft). So this copy refuses the two together, and a children_of that is no id.
  const both = await call(person("teacher", true), { session_id: SESSION, children_of: SESSION });
  eq("children_of beside session_id is refused before anything is claimed, read or spent",
    [both.status, both.body.error, seen.claim.length, seen.finish.length, claude.calls.length], [400, "Send children_of without session_id", 0, 0, 0]);
  const odd = await call(person("teacher", true), { children_of: "the garden lesson" });
  eq("a children_of that is not a lesson's id is refused the same way", [odd.status, odd.body.error, seen.claim.length, claude.calls.length], [400, "children_of must be a lesson's id", 0, 0]);
  const none = await call(person("teacher", true), { redo: true });
  eq("a request that names no lesson is refused as before", [none.status, none.body.error, seen.claim.length], [400, "session_id is required", 0]);
}

// ---------------------------------------------------------------------------------------------- a whole draft
{
  const r = await call(person("teacher", true), { session_id: SESSION });
  eq("the lesson's teacher asks for a draft: it is building, under the claimed run", [r.status, r.body, seen.claim], [202, { status: "building", run: 4 }, [{ p_session: SESSION, p_redo: false }]]);
  eq("two calls to the model: the draft's own, and one for the children (two have words of their own)", [mainCalls().length, childCalls().length], [1, 1]);
  const c = childCalls()[0];
  eq("the children's call: the usual model, thinking on, medium effort, the reply held to the engine's shape, the refusal fallback on",
    [c.model, c.thinking, c.output_config.effort, c.output_config.format.schema, c.max_tokens, c.betas, c.fallbacks, c.system === E.CHILD_SYSTEM],
    ["claude-opus-5-5", { type: "adaptive" }, "medium", E.CHILD_JSON_SCHEMA, 16000, ["server-side-fallback-2026-07-01"], "default", true]);
  eq("the model is told who each child is by the official name, the class nickname, the register and the mic board's latest seat, never by database id", kidsOf(c), [
    "C1 = Mai Tran (also called: Mai). Present.", "  may quote, sure: L3, L7, L10", "  lines that name them: L2", "  work W1: My plant is small. It need sun every day.",
    "  praised in class for: full sentence (setting only)", "  last lesson's focus: Add -s to the verb after he, she or it.",
    "C2 = Rocket. Present.", "  may quote, sure: L5", "  lines that name them: L4",
    "Other codes in the lines are classmates. Write nothing for them.",
  ].join("\n"));
  ok("... with the lesson's lines, its targets and the warning that these mics hear the teacher; no child's id anywhere",
    promptOf(c).includes(`L3 0:18 C1: ${T.because}`) && promptOf(c).includes(`L11 2:24 C6?: ${T.weeds}`) && promptOf(c).includes("Target words and structures: soil, seed, weather")
      && promptOf(c).startsWith("LESSON: Maple, 2026-12-10.") && promptOf(c).includes("is often the teacher") && !KIDS.some(([k]) => JSON.stringify(c).includes(k)));
  ok("the draft's own call is unchanged: no children's lines by code, the old instructions", !promptOf(mainCalls()[0]).includes("may quote") && !mainCalls()[0].output_config.format);

  eq("saved under the run, with the draft's model", [saved().p_session, saved().p_run, saved().p_model, saved().p_error], [SESSION, 4, "claude-opus-5-5", null]);
  eq("each child's part: the two with sure lines quote their own words; unverified mic lines wait in maybe", by(), ["model", "model", "none", "none", "none", "none"]);
  eq("the quote is the child's line, copied; the name is the official one; Bao's unverified mic line is in maybe only",
    [student(MAI).highlight, student(MAI).highlight_vi, student(ROCKET).highlight, student(BAO).highlight, student(BAO).evidence.maybe],
    [`In the lesson Mai Tran said “${T.because}”.`, `Trong buổi học Mai Tran đã nói “${T.because}”.`, `In the lesson Rocket said “${T.seed}”.`, "", [{ t: 81, text: T.bao }]]);
  eq("the evidence beside it: the line's time, how it is tied, the question before it", student(MAI).evidence,
    { level: "rich", by: "model", focus_by: "", used: [{ t: 18, quote: T.because, how: "named", after: T.why }], maybe: [], note: "",
      recall: [{ t: 14, text: T.why, how: "teacher" }, { t: -1, text: "My plant is small. It need sun every day.", how: "work" }] });
  eq("the draft's own focus was checked by nobody, so it is not kept", student(MAI).focus_next, "");
  eq("a child with only an unbelieved mic line gets no line about points, and the line is offered to the teacher",
    [student(LINH).highlight, student(LINH).evidence.maybe, student(LINH).evidence.note],
    ["", [{ t: 144, text: T.weeds }],
      "Linh Pham had mic 4, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as Linh Pham's. 2 voices of this lesson are not named yet: name them, then write the children's parts again."]);
  eq("the register and the points are the records'", [student(AN).attendance, student(AN).evidence.level, student(KIM).attendance, student(MAI).points, student(BAO).attendance], ["Absent", "absent", "unknown", 20, "Late"]);
  const meta = saved().p_body.sources.children;
  ok("when the parts were written is kept", /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(meta.at));
  eq("how the run went is kept in the draft's sources: codes and counts", { ...meta, at: "" }, { engine: "hec-child-highlights/2", at: "", mode: "careful", lines: "ok", second_read: "ok", model: "claude-opus-5-5",
    calls: 1, calls_ok: 1, children: 6, by_model: 2, by_rules: 0, tapped: 0, records_only: 0, nothing: 3, sure_lines: 4, mic_lines: 0, mics_believed: false });
  eq("what the run cost: the draft's call, and the children's read kept apart", saved().p_usage,
    { input_tokens: 9000, output_tokens: 4000, children: { input_tokens: 2100, output_tokens: 300, model: "claude-opus-5-5", calls: 1 } });
  eq("the child lines are asked for as the caller, a thousand at a time, and the voice answers of this report only",
    [seen.rpc.filter((x) => x.name === "lesson_highlights_child_lines").map((x) => [x.args, x.range]), seen.reads.some((x) => x.table === "lesson_monitor_voice_groups" && !x.service),
      seen.reads.filter((x) => x.service).map((x) => x.table)],
    [[[{ p_session: SESSION }, [0, 999]]], true, ["user_roles"]]);
  ok("the log holds codes and counts only: no name, id or word of a child", logged.length === 1 && logged[0].startsWith("lesson-report-draft: saved") && logged[0]?.includes('"by_model":2') && quiet(), quiet() ? "" : "a child's name, id or word is in the log");
}

// ---------------------------------------------------------------------------------------------- the switches
{
  env.CHILD_HIGHLIGHTS = "off";
  await call(person("teacher", true), { session_id: SESSION });
  eq("switched off: no second call, the fixed rules copy each child's best lines, and the draft is saved",
    [childCalls().length, mainCalls().length, by(), student(MAI).highlight, saved().p_body.sources.children.second_read, "calls" in saved().p_body.sources.children, saved().p_usage],
    [0, 1, ["rules", "rules", "none", "none", "none", "none"],
      `In this lesson Mai Tran said: “${T.beans}” and “${T.forget}”.`, "off", false, { input_tokens: 9000, output_tokens: 4000 }]);
  env.CHILD_HIGHLIGHTS = "light";
  await call(person("teacher", true), { session_id: SESSION });
  eq("light: the children's call goes to the cheaper model, the draft's own call does not", [childCalls()[0].model, mainCalls()[0].model, saved().p_body.sources.children.mode, saved().p_usage.children.model, saved().p_model],
    ["claude-sonnet-5-5", "claude-opus-5-5", "light", "claude-sonnet-5-5", "claude-opus-5-5"]);
  env.CHILD_HIGHLIGHTS = "CAREFUL ";
  env.CLAUDE_CHILD_MODEL = "claude-haiku-5-5";
  await call(person("teacher", true), { session_id: SESSION });
  eq("a model named for the children's read is used for it alone", [childCalls()[0].model, mainCalls()[0].model, saved().p_body.sources.children.mode], ["claude-haiku-5-5", "claude-opus-5-5", "careful"]);
  delete env.CLAUDE_CHILD_MODEL;
  env.CHILD_HIGHLIGHTS = "something else";
  await call(person("teacher", true), { session_id: SESSION });
  eq("an unknown setting is the careful default", [childCalls().length, saved().p_body.sources.children.mode], [1, "careful"]);
  delete env.CHILD_HIGHLIGHTS;
}

// ---------------------------------------------------------------------------------------------- when the second read fails
{
  const failing = async (child) => { claude.child = child; await call(person("teacher", true), { session_id: SESSION }); reset(); };
  const outcome = () => [saved().p_error, saved().p_body.sources.children.second_read, saved().p_body.sources.children.calls_ok, by().slice(0, 3), "children" in saved().p_usage];
  await failing(() => { throw Object.assign(new Error("Mai Tran said the plant make food"), { status: 529 }); });
  eq("the service is down for the children's call: the draft is saved all the same, the fixed rules write, nothing is counted as spent on it",
    outcome(), [null, "failed", 0, ["rules", "rules", "none"], false]);
  ok("... and the log says a code, not the error's words", logged.some((l) => l === "lesson-report-draft: child read failed 529") && quiet());
  await failing((p) => ({ stop_reason: "refusal", stop_details: { category: "other" }, model: p.model, content: [], usage: { input_tokens: 5, output_tokens: 0 } }));
  eq("the model declines: the same", outcome(), [null, "failed", 0, ["rules", "rules", "none"], false]);
  await failing((p) => ({ stop_reason: "max_tokens", model: p.model, content: [{ type: "text", text: '{"children":[' }], usage: { input_tokens: 5, output_tokens: 16000 } }));
  eq("the reply is cut off: the same", outcome(), [null, "failed", 0, ["rules", "rules", "none"], false]);
  await failing((p) => answer(p, { children: [{ id: "C1", highlight: [{ en: "{{NAME}} was active and did a great job.", vi: "", quotes: [], about: [], work: [], better: "" }], focus: [] },
    { id: "C2", highlight: [{ en: "She said {q1}.", vi: "", quotes: [{ line: 5, from: 0, to: -1 }], about: [], work: [], better: "" }], focus: [] },
    { id: "C3", highlight: [{ en: "{{NAME}} said \"plant more flowers\".", vi: "", quotes: [], about: [], work: [], better: "" }], focus: [] }] }, { input_tokens: 2100, output_tokens: 90 }));
  eq("the model answers with empty praise, a guess at he or she, and a quote it typed itself: every sentence is dropped, the fixed rules write, and the call is still counted",
    [saved().p_body.sources.children.second_read, by().slice(0, 3), student(MAI).highlight.startsWith("In this lesson Mai Tran said: “"), student(BAO).highlight, saved().p_usage.children.calls],
    ["ok", ["rules", "rules", "none"], true, "", 1]);

  // Out of time: the deadline is counted from the request's start.
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, ms > 10_000 ? 25 : ms, ...a);   // the function's long wait, made short
  try { await failing((p) => new Promise((res) => realTimeout(() => res(answer(p, writeFor(p), { input_tokens: 1, output_tokens: 1 })), 250))); }
  finally { globalThis.setTimeout = realTimeout; }
  eq("the children's call is still writing at the deadline: it is left behind, the draft is saved, the fixed rules write", outcome(), [null, "timeout", 0, ["rules", "rules", "none"], false]);
  const realNow = Date.now;
  let ticks = 0;
  Date.now = () => realNow() + 200_000 * ticks++;   // every look at the clock is 200 s later: the draft's reads were slow
  try { await call(person("teacher", true), { session_id: SESSION }); } finally { Date.now = realNow; }
  eq("too little time left to start: no children's call is made at all", [childCalls().length, mainCalls().length, saved().p_body.sources.children.second_read, by().slice(0, 3)], [0, 1, "no_time", ["rules", "rules", "none"]]);

  claude.main = () => { throw Object.assign(new Error("overloaded"), { status: 529 }); };
  await call(person("teacher", true), { session_id: SESSION });
  eq("the draft's own call fails: the run is marked failed, as before, and no half draft is saved", [saved().p_body, saved().p_error, seen.finish.length], [null, "overloaded", 1]);
  reset();
  delete env.ANTHROPIC_API_KEY;
  await call(person("teacher", true), { session_id: SESSION });
  eq("no key: the run fails with the plain reason", [saved().p_body, saved().p_error, claude.calls.length], [null, "The AI service is not set up", 0]);
  env.ANTHROPIC_API_KEY = "test-key";
}

// ---------------------------------------------------------------------------------------------- a class too big for one call
{
  const NAMES = ["Hoa Bui", "Nam Cao", "Thu Dang", "Vy Dinh", "Khoa Duong", "Lan Giang", "Minh Ho", "Ngoc Kieu", "Phuc Lam", "Quynh Ly"];
  const THINGS = ["apple", "banana", "carrot", "lemon", "melon", "onion", "pepper", "potato", "pumpkin", "tomato"];
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const bigClass = (n, linesOf) => {
    const w = garden();
    const ids = NAMES.slice(0, n).map((_, i) => U(i + 1));
    const rows = [];
    let t = 10;
    ids.forEach((sid, i) => { for (let k = 0; k < linesOf(i); k++) { rows.push([t, t + 3, `mic${(i % 4) + 1}`, `I eat one ${THINGS[i]} on ${DAYS[k]}`, { g: `G${i + 1}`, own: [sid, "named"] }]); t += 40; } });
    const { body, owned } = lessonOf(rows);
    w.owned = owned;
    w.tables.enrollments = ids.map((student_id, i) => ({ student_id, start_date: "2026-09-01", end_date: null, students: { id: student_id, full_name: NAMES[i] } }));
    w.tables.attendance = ids.map((student_id) => ({ student_id, status: "Present" }));
    w.tables.lesson_monitor_reports = () => [{ id: REPORT, body, recording_id: null }];
    w.tables.lesson_monitor_voice_groups = () => ids.map((_, i) => ({ group_key: `G${i + 1}`, answer: "child" }));
    for (const k of ["point_transactions", "student_work", "lesson_mic_seats", "student_nicknames", "lesson_reports", "lesson_report_students"]) w.tables[k] = [];
    return { w, ids };
  };
  const codes = (p) => [...kidsOf(p).matchAll(/^(C\d+) = /gm)].map((m) => m[1]).join(",");
  const six = bigClass(6, (i) => 6 - i);
  world = six.w;
  claude.main = (p) => answer(p, { lesson: { title: "Food" }, students: [] }, { input_tokens: 9000, output_tokens: 4000 });
  await call(person("teacher", true), { session_id: SESSION });
  eq("six children with lines: two calls of three, side by side, each over the same lines and told the rest are classmates",
    [childCalls().map(codes).sort(), childCalls().every((p) => kidsOf(p).endsWith("Other codes in the lines are classmates. Write nothing for them.")),
      new Set(childCalls().map((p) => promptOf(p).split("\n\nLINES:\n")[1])).size, by()],
    [["C1,C3,C5", "C2,C4,C6"], true, 1, ["model", "model", "model", "model", "model", "model"]]);
  eq("... what both cost is added up, and the count of calls kept", [saved().p_usage.children, saved().p_body.sources.children.calls, saved().p_body.sources.children.calls_ok, saved().p_body.sources.children.second_read],
    [{ input_tokens: 4200, output_tokens: 600, model: "claude-opus-5-5", calls: 2 }, 2, 2, "ok"]);

  claude.child = (p) => { if (codes(p).startsWith("C2")) throw Object.assign(new Error("overloaded"), { status: 529 }); return answer(p, writeFor(p), { input_tokens: 2100, output_tokens: 300 }); };
  await call(person("teacher", true), { session_id: SESSION });
  eq("one call of the two fails: its three children get the fixed rules, the other three keep the model's words, and the draft says partly",
    [by(), saved().p_body.sources.children.second_read, saved().p_body.sources.children.calls_ok, saved().p_usage.children.calls, saved().p_error],
    [["model", "rules", "model", "rules", "model", "rules"], "partly", 1, 1, null]);

  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, ms > 10_000 ? 25 : ms, ...a);
  claude.child = (p) => codes(p).startsWith("C1") ? new Promise((res) => realTimeout(() => res(answer(p, writeFor(p), { input_tokens: 1, output_tokens: 1 })), 250)) : answer(p, writeFor(p), { input_tokens: 2100, output_tokens: 300 });
  try { await call(person("teacher", true), { session_id: SESSION }); } finally { globalThis.setTimeout = realTimeout; }
  eq("one call of the two is too slow: the same, and the fast one's children are not held back", [by(), saved().p_body.sources.children.second_read], [["rules", "model", "rules", "model", "rules", "model"], "partly"]);
  reset();
  claude.main = (p) => answer(p, { lesson: { title: "Food" }, students: [] }, { input_tokens: 9000, output_tokens: 4000 });

  const ten = bigClass(10, () => 1);
  world = ten.w;
  await call(person("teacher", true), { session_id: SESSION });
  eq("ten children: three calls, none with more than four", [childCalls().map(codes).sort(), by().filter((b) => b === "model").length, saved().p_usage.children.calls],
    [["C1,C4,C7,C10", "C2,C5,C8", "C3,C6,C9"], 10, 3]);

  // More than a thousand lines tied to children: read page by page.
  const many = bigClass(2, () => 7);
  many.w.owned = [...many.w.owned, ...Array.from({ length: 1200 }, (_, i) => ({ student_id: many.ids[0], t_start_ms: 900_000 + i * 1000, t_end_ms: 900_500 + i * 1000, text: `filler ${i}`, how: "seat" }))];
  world = many.w;
  await call(person("teacher", true), { session_id: SESSION });
  eq("over a thousand tied lines are read in pages, to the end", [seen.rpc.filter((x) => x.name === "lesson_highlights_child_lines").map((x) => x.range), saved().p_body.sources.children.sure_lines], [[[0, 999], [1000, 1999]], 14]);
  world = garden();
  reset();
}

// ---------------------------------------------------------------------------------------------- "Write the children's parts again"
{
  const keptDraft = { schema: "hec-lesson-report-draft/1", lesson: { title: "The teacher's own title" }, gaps: [{ issue: "kept" }], quiz: { title: "Kept quiz", questions: [{ id: "a" }] },
    students: [
      { student_id: MAI, highlight: "Mai Tran earned 20 points for speaking in class today.", highlight_vi: "", focus_next: "Keep reading aloud at home.", focus_next_vi: "", work_ids: [U(700)], points: 3, attendance: "unknown", name_moments: [] },
      { student_id: ROCKET, highlight: "In this lesson Rocket said: “An older line that is gone”.", highlight_vi: "", focus_next: "An old focus from an old line.", focus_next_vi: "", work_ids: [], points: 10, attendance: "Present", name_moments: [],
        evidence: { level: "some", by: "rules", focus_by: "model", used: [], maybe: [], note: "" } },
      { student_id: LINH, highlight: "Linh Pham earned 5 points for helping.", highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: [], points: 5, attendance: "Present", name_moments: [] },
      { student_id: U(77), highlight: "A child who has left the class.", points: 2, attendance: "Present" },
    ], sources: { transcript: "monitor", children: { engine: "hec-child-highlights/1", at: "2026-12-10T12:00:00.000Z", second_read: "ok" } } };
  world.tables.lesson_report_drafts = [{ session_id: SESSION, body: keptDraft, usage: { input_tokens: 9000, output_tokens: 4000, children: { input_tokens: 1, output_tokens: 1, model: "old", calls: 1 } } }];
  world.run = 5;
  claude.child = (p) => answer(p, { children: writeFor(p).children.map((c) => (c.id === "C2" ? { ...c, highlight: [] } : c)) }, { input_tokens: 2100, output_tokens: 300 });
  const r = await call(person("teacher", true), { children_of: SESSION, redo: true });
  eq("it builds under a new run, saying redo when the report was approved", [r.status, r.body, seen.claim], [202, { status: "building", run: 5 }, [{ p_session: SESSION, p_redo: true }]]);
  eq("no draft call is made: only the children's read", [mainCalls().length, childCalls().length], [0, 1]);
  const body = saved().p_body;
  eq("the rest of the draft is saved exactly as it was", [body.lesson, body.gaps, body.quiz, body.schema, body.sources.transcript, body.students[3]], [keptDraft.lesson, keptDraft.gaps, keptDraft.quiz, keptDraft.schema, "monitor", keptDraft.students[3]]);
  eq("each child's part is written again from the lines as they are now", [student(MAI).highlight, student(MAI).evidence.by, student(MAI).focus_next, student(BAO).highlight, student(BAO).evidence.maybe],
    [`In the lesson Mai Tran said “${T.because}”.`, "model", "Keep reading aloud at home.", "", [{ t: 81, text: T.bao }]]);
  eq("words an earlier run wrote do not outlive it: the rules' fresh line takes their place and a focus that stood on an old line goes",
    [student(ROCKET).highlight, student(ROCKET).evidence.by, student(ROCKET).focus_next, student(ROCKET).evidence.focus_by],
    [`In this lesson Rocket said: “${T.seed}”.`, "rules", "", ""]);
  eq("the register and the points are read again", [student(MAI).points, student(MAI).attendance, student(MAI).work_ids, student(LINH).highlight], [20, "Present", [U(700)], ""]);
  eq("a child of the class the saved draft did not hold gets a part too, after the ones it held",
    [body.students.map((s) => s.student_id), student(BAO).attendance, student(BAO).work_ids, student(AN).attendance, student(AN).evidence.level, student(KIM).evidence.by],
    [[MAI, ROCKET, LINH, U(77), BAO, AN, KIM], "Late", [], "Absent", "absent", "none"]);
  eq("the run is marked as a rewrite of the children's parts", [body.sources.children.refreshed, body.sources.children.second_read, body.sources.children.at !== keptDraft.sources.children.at], [true, "ok", true]);
  eq("the draft's model and cost stay as they were; the children's read is this run's", [saved().p_model, saved().p_usage],
    [null, { input_tokens: 9000, output_tokens: 4000, children: { input_tokens: 2100, output_tokens: 300, model: "claude-opus-5-5", calls: 1 } }]);
  ok("... and the log stays clean", logged.length === 1 && logged[0].includes('"children_only":true') && quiet());

  delete env.ANTHROPIC_API_KEY;
  await call(person("teacher", true), { children_of: SESSION });
  eq("with no AI service the parts are still written again, by the fixed rules, and the draft is kept",
    [saved().p_error, saved().p_body.sources.children.second_read, [MAI, ROCKET, BAO].map((k) => student(k).evidence.by), saved().p_body.quiz, saved().p_usage],
    [null, "no_key", ["rules", "rules", "none"], keptDraft.quiz, world.tables.lesson_report_drafts[0].usage]);
  env.ANTHROPIC_API_KEY = "test-key";
  reset();

  world.tables.lesson_report_drafts = [];
  await call(person("teacher", true), { children_of: SESSION });
  eq("with no draft to keep, the whole draft is built", [mainCalls().length, childCalls().length, saved().p_model, saved().p_body.lesson.title, saved().p_body.sources.children.refreshed], [1, 1, "claude-opus-5-5", "In the garden", undefined]);
  world = garden();
}

// ---------------------------------------------------------------------------------------------- lines nobody may read, or that cannot be read
{
  await call(person("admin"), { session_id: SESSION });
  eq("an admin who is not the lesson's teacher cannot read the transcript: the second read has the child's written work alone, and with no quote from it nothing is written",
    [childCalls().length, mainCalls().length, saved().p_body.sources.children.lines, saved().p_body.sources.children.second_read, by(), student(MAI).highlight, student(ROCKET).highlight, student(MAI).evidence.note],
    [1, 1, "none", "ok", ["none", "none", "none", "none", "none", "none"], "", "",
      "Nothing in the recording is tied to Mai Tran: no microphone on the board and no voice named as Mai Tran. Give Mai Tran a mic on the board next lesson, or tap Mai Tran while speaking."]);

  await call(person("admin"), { session_id: SESSION, from_monitor: true });
  eq("the school laptop's draft (an admin, asking right after the lesson monitor saved): the transcript and the voice answers are read with the service key for this lesson, and the children's parts are written",
    [saved().p_body.sources.children.lines, childCalls().length, by().slice(0, 3), seen.reads.filter((x) => x.service).map((x) => x.table).sort(),
      seen.rpc.filter((x) => x.name === "lesson_highlights_child_lines").length],
    ["ok", 1, ["model", "model", "none"], ["lesson_monitor_reports", "lesson_monitor_voice_groups", "user_roles"], 1]);

  world.ownedError = true;
  await call(person("teacher", true), { session_id: SESSION });
  eq("the child lines cannot be read (the database timed out): the draft is saved, its sources say the read failed, and no part quotes anyone",
    [saved().p_error, saved().p_body.sources.children.lines, saved().p_body.sources.children.second_read, childCalls().length, by().includes("model") || by().includes("rules")], [null, "failed", "ok", 1, false]);
  world = garden();

  world.tables.lesson_monitor_voice_groups = { error: { code: "42501", message: "permission denied" } };
  world.tables.lesson_mic_seats = { error: { code: "42501", message: "permission denied" } };
  delete world.tables.lesson_report_students;
  await call(person("teacher", true), { session_id: SESSION });
  eq("voice answers, the mic board or last lesson's report that cannot be read only make the engine more careful: the tied lines are still quoted",
    [saved().p_body.sources.children.lines, by().slice(0, 3), kidsOf(childCalls()[0]).includes("last lesson's focus"), student(KIM).evidence.note],
    ["ok", ["model", "model", "none"], false, "Nothing in the recording is tied to Kim Do: no microphone on the board and no voice named as Kim Do. Give Kim Do a mic on the board next lesson, or tap Kim Do while speaking."]);
  world = garden();

  world.tables.lesson_monitor_reports = (q, token) => (people.get(token)?.own ? [{ id: REPORT, body: { ...lessonOf(GARDEN).body, mics: { teacher_worn: true, settings: { teacher_ref: { ok: true, reason: "" } } } }, recording_id: null }] : []);
  await call(person("teacher", true), { session_id: SESSION });
  eq("even when the lesson monitor vouches for the teacher's mic, an unverified line heard at a child's mic is never auto-quoted and waits in maybe",
    [saved().p_body.sources.children.mics_believed, by(), student(LINH).highlight, student(LINH).evidence.maybe, promptOf(childCalls()[0]).includes("is often the teacher")],
    [false, ["model", "model", "none", "none", "none", "none"], "", [{ t: 144, text: T.weeds }], true]);
  world = garden();

  // Beginner class with an attending teaching assistant: age/band and TA context reach childPrompt, and main transcript marks unknown speakers `?:`.
  world.tables.sessions = [{ id: SESSION, class_id: CLASS_ID, date: "2026-12-10", start_time: "17:30:00", end_time: "19:00:00", status: "Held", teacher_id: TEACHER_ID,
    classes: { name: "Comet", curriculum: "Look 1", age_range: "5-6" } }];
  world.tables.session_participants = [{ session_id: SESSION, participant_type: "teaching_assistant" }];
  await call(person("teacher", true), { session_id: SESSION });
  ok("beginner class age/band and unmiked TA context are sent to childPrompt, and unverified lines render as ?: in main transcript",
    promptOf(childCalls()[0]).includes("Class level: ages 5-6") && promptOf(childCalls()[0]).includes("teaching assistant without a lapel microphone")
      && promptOf(mainCalls()[0]).includes("] ?: I think we should plant more flowers") && promptOf(mainCalls()[0]).includes("] S: Because the plant make food from the sun light"));
  world = garden();

  // The lesson monitor kept no line of this lesson, and the teacher pasted a transcript under it. A pasted text names
  // nobody, so nothing of it is tied to a child, and the monitor's report is not read for the children either.
  world.tables.lesson_monitor_reports = (q, token) => (people.get(token)?.own ? [{ id: REPORT, body: { lesson: { duration_s: 5400 }, mics: { teacher_worn: true, settings: {} }, lines: [] }, recording_id: null }] : []);
  world.tables.class_transcripts = [{ id: U(800), class_id: CLASS_ID, session_id: SESSION, transcript_date: "2026-12-10", status: "analyzed", analysis: {},
    raw_text: Array.from({ length: 6 }, (_, i) => `Teacher: What does a plant need, number ${i + 1}?\nStudent: It need water and the sun.`).join("\n") }];
  await call(person("teacher", true), { session_id: SESSION });
  eq("a transcript the teacher pasted names nobody: the draft reads it, and no line is tied to a child or quoted",
    [saved().p_body.sources.transcript_note, saved().p_body.sources.children.lines, childCalls().length, seen.rpc.filter((x) => x.name === "lesson_highlights_child_lines").length, by().includes("model") || by().includes("rules")],
    ["Pasted transcript (the teacher's own text; may have errors).", "none", 1, 0, false]);
  world = garden();
}

// ---------------------------------------------------------------------------------------------- the teacher's taps
{
  const B4 = U(910), B3 = U(911), OTHER = U(912);
  const tap = (session_id, student_id, position, chip, target = "") => ({ session_id, student_id, position, chip, target });
  const withTaps = () => {
    world = garden();
    world.tables.sessions.push({ id: B4, class_id: CLASS_ID, date: "2026-12-08", status: "Held" }, { id: B3, class_id: CLASS_ID, date: "2026-12-03", status: "Scheduled" },
      { id: OTHER, class_id: CLASS_ID, date: "2026-12-15", status: "Scheduled" });
    world.tables.lesson_child_taps = [tap(SESSION, KIM, 2, "helped_classmate"), tap(SESSION, KIM, 1, "full_sentences", "because"), tap(B4, KIM, 1, "next_speaking"),
      tap(SESSION, AN, 1, "read_aloud"), tap(SESSION, MAI, 1, "goal_met"), tap(OTHER, LINH, 1, "read_aloud")];
  };
  withTaps();
  await call(person("teacher", true), { session_id: SESSION });
  eq("a child nobody recorded has a part from the teacher's taps, in the order tapped, in both languages",
    [student(KIM).highlight, student(KIM).highlight_vi, student(KIM).evidence.by],
    ["Kim Do spoke in full sentences today, using “because”. Kim Do helped a classmate with the work today.",
      "Hôm nay Kim Do nói được câu đầy đủ, có dùng “because”. Hôm nay Kim Do giúp bạn làm bài.", "tap"]);
  eq("... with progress against the lesson before, and two minutes for home", [student(KIM).progress, student(KIM).home],
    ["Speaking was Kim Do's next step on 8/12, and today Kim Do did it.", "Two minutes at home: ask Kim Do to say two sentences with “because”."]);
  eq("last lesson's goal, reached", student(MAI).progress, "Mai Tran reached last lesson's goal: “Add -s to the verb after he, she or it.”");
  eq("a tap of another lesson is not this lesson's; an absent child's tap writes nothing", [student(LINH).highlight, student(LINH).taps, student(AN).highlight, student(AN).home], ["", [], "", ""]);
  eq("the earlier lessons, newest first, the lesson itself and later ones left out", student(KIM).tap_context.history.map((h) => [h.date, h.taps.length]), [["2026-12-08", 1], ["2026-12-03", 0]]);
  eq("counted in the draft's sources", saved().p_body.sources.children.tapped, 2);
  ok("the taps do not go to the model, and the log stays clean", !JSON.stringify(claude.calls ?? childCalls()).includes("helped_classmate") && quiet());

  // Written again: what the teacher typed stays, what the app wrote is written afresh.
  const first = structuredClone(saved().p_body);
  const edited = first.students.find((s) => s.student_id === KIM);
  edited.highlight = "Kim Do read the whole poem to the class."; edited.highlight_vi = "Kim Do đọc cả bài thơ.";
  withTaps();
  world.tables.lesson_report_drafts = [{ session_id: SESSION, body: first, usage: null }];
  world.tables.lesson_child_taps = [tap(SESSION, KIM, 1, "next_reading"), tap(SESSION, LINH, 1, "kept_trying")];
  await call(person("teacher", true), { children_of: SESSION });
  eq("written again after the taps changed: typed words stay; the untouched lines follow the new taps",
    [student(KIM).highlight, student(KIM).highlight_vi, student(KIM).progress, student(KIM).focus_next, student(KIM).evidence.by, student(LINH).highlight],
    ["Kim Do read the whole poem to the class.", "Kim Do đọc cả bài thơ.", "", "Read a short text aloud without stopping.", "records", "Linh Pham kept trying today until the answer was right."]);

  world = garden();
  delete world.tables.lesson_child_taps;
  await call(person("teacher", true), { session_id: SESSION });
  eq("a database without the taps yet: the draft is built as it would be without any", [saved().p_error, by().slice(0, 2), student(KIM).highlight, student(KIM).taps], [null, ["model", "model"], "", []]);
  world = garden();
}

console.log("=== a transcript longer than one draft reads ===");
{
  world = garden();
  const body = world.tables.lesson_monitor_reports(null, null, true)[0].body;
  const long = { ...body, lines: [...body.lines, ...Array.from({ length: 2600 }, (_, i) => ({ t: 200 + i, e: 201 + i, text: `line ${i}`, src: "room" }))] };
  world.tables.lesson_monitor_reports = [{ id: REPORT, body: long, recording_id: null }];
  claude.calls = [];
  await call(person("teacher", true), { session_id: SESSION });
  const note = saved().p_body.sources.transcript_note, n = long.lines.length.toLocaleString("en-US");
  eq("the draft says it read only the first 2,500 lines", [note, saved().p_body.sources.transcript_lines],
    [`The transcript is very long: only its first 2,500 of ${n} lines were read, so what happened after that is not in this draft.`, 2500]);
  eq("and so does what the model is given", promptOf(mainCalls()[0]).startsWith("NOTE: The transcript is very long"), true);
  world = garden();
  claude.calls = [];
  await call(person("teacher", true), { session_id: SESSION });
  eq("a lesson of the usual length says nothing", [saved().p_body.sources.transcript_note ?? null, promptOf(mainCalls()[0]).startsWith("EVIDENCE")], [null, true]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
