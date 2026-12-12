// lesson-highlights-judge (docs/LESSON_HIGHLIGHTS_BUILD.md, WP4): the REAL function bundled with esbuild, Claude
// stubbed, every Supabase client a small stand-in for PostgREST over pglite running the real migrations
// (the lesson highlights contract 20261201180000 and the chain under it, plus the lesson plans 20261121150000).
// Held here: only an admin gets through the gate; the quote is the child's own agreed words, copied, fillers out;
// a span out of range or over a word the engines did not agree on is refused; a model that "corrects" the child
// cannot change the quote; opted-out, absent, not-enrolled and other classes' children get nothing; one card per
// child (every child present may have one), tag precedence; dry_run writes nothing and only it honours `model`; a refusal or a
// reply of the wrong shape fails the run with no cards; a rerun keeps approved and removed cards; missing tables
// answer `failed`, not a crash. Also the pure rules in _lib/lesson-highlights.ts. Everything below is made up.
import { PGlite } from "@electric-sql/pglite";
import { build, transform } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121150000_curriculum_lessons", "20261129090000_class_highlights",
  "20261130140000_transcribe_stopped_late_recordings", "20261201180000_lesson_highlights",
  // The fill-in (owner, 7 Dec 2026) and verified-only guard (17 Dec 2026): only verified lines (named voice / tap).
  "20261124120000_lesson_monitor_voiceprints", "20261205140000_speaking_journey", "20261128090000_lesson_mic_seats",
  "20261207090000_learning_journey", "20261207120000_learning_journey", "20261207150000_learning_journey",
  "20261217033000_prevent_teacher_speech_student_attribution"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: lesson-highlights-judge.test.mjs <its 17 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// The same stand-in schema as lesson-highlights-db.test.mjs (copied, not imported: that file runs on import).
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text,
    default_teacher_id uuid, schedule_template jsonb);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, teacher_id uuid,
    date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled');
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid,
    title text, body text, due_date date, created_by uuid, created_at timestamptz DEFAULT now(),
    submission_type text NOT NULL DEFAULT 'standard', video_max_seconds int,
    CONSTRAINT homeworks_submission_type_check CHECK (submission_type IN ('standard','video')));
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE, student_id uuid NOT NULL,
    submission_text text, grade text, teacher_feedback text, status text DEFAULT 'submitted',
    submitted_at timestamptz DEFAULT now(), graded_at timestamptz, UNIQUE (homework_id, student_id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant',
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id) ON DELETE CASCADE,
    teacher_id uuid, created_by uuid, UNIQUE (session_id, teaching_assistant_id));
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, avatar_url text,
    date_of_birth date);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('Present','Absent','Excused','Late')), marked_by uuid, UNIQUE (session_id, student_id));
  CREATE TABLE public.family_students (user_id uuid, student_id uuid);
  CREATE FUNCTION public.can_view_student(p_student uuid, p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT public.has_role(p_user, 'admin') OR EXISTS (SELECT 1 FROM public.family_students f
         WHERE f.user_id = p_user AND f.student_id = p_student) $f$;
  CREATE TABLE public.point_awards (student_id uuid, homework_id uuid, points int, note text);
  CREATE FUNCTION public.award_homework_points(p_student uuid, p_homework uuid, p_points integer, p_note text)
    RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
    $f$ DELETE FROM public.point_awards WHERE student_id = p_student AND homework_id = p_homework;
        INSERT INTO public.point_awards VALUES (p_student, p_homework, p_points, p_note) $f$;
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    journal_id uuid, type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
  ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
  CREATE POLICY own ON public.notifications FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text, name text, owner uuid, metadata jsonb);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS
    $f$ SELECT (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $f$;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
  CREATE TABLE public.class_transcripts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), raw_text text,
    source_format text, CONSTRAINT class_transcripts_source_format_check CHECK (source_format IN ('vtt','srt','txt','paste')));
  GRANT SELECT ON public.teachers, public.teaching_assistants, public.classes, public.sessions,
    public.homeworks, public.homework_submissions, public.session_participants, public.students,
    public.enrollments, public.attendance TO authenticated;
  GRANT SELECT, UPDATE ON public.notifications TO authenticated;
`;

// 20261130140000 patches functions earlier migrations installed; only its lesson_monitor__readable is needed here.
const readableOnly = (sql) => {
  const from = sql.indexOf("CREATE OR REPLACE FUNCTION public.lesson_monitor__readable");
  const to = sql.indexOf("GRANT EXECUTE ON FUNCTION public.lesson_monitor__readable(uuid)");
  if (from < 0 || to < 0) throw new Error("lesson_monitor__readable not found in 20261130140000");
  return sql.slice(from, sql.indexOf(";", to) + 1);
};

// ---------------------------------------------------------------------------------------------- the pure rules
const libJs = (await transform(readFileSync(resolve(repo, "supabase/functions/_lib/lesson-highlights.ts"), "utf8"),
  { loader: "ts", format: "esm" })).code;
const L = await import("data:text/javascript;base64," + Buffer.from(libJs).toString("base64"));
{
  const fill = ["um", "Um,", "uh.", "er", "ah", "hmm", "Hmmm", "umm", "UHH"];
  ok("the fixed fillers are fillers", fill.every(L.isFiller), fill.filter((w) => !L.isFiller(w)).join(","));
  const not = ["summer", "her", "aha", "ahead", "hum", "umbrella", "err0r", "I"];
  ok("words that only look like them are not", not.every((w) => !L.isFiller(w)), not.filter(L.isFiller).join(","));
  const W = (s) => s.split(" ").map((w) => w.startsWith("~") ? { w: w.slice(1), agree: false } : { w, agree: true });
  const q1 = L.quoteOf(W("um I uh like hmm cats"), [0, 5]);
  eq("fillers are taken out of a quote, nothing else changes", q1.ok && q1.quote, "I like cats");
  eq("a span past the last word is refused", L.quoteOf(W("I like cats"), [0, 3]), { ok: false, reason: "span_out_of_range" });
  eq("a negative span is refused", L.quoteOf(W("I like cats"), [-1, 2]), { ok: false, reason: "span_out_of_range" });
  eq("a span backwards is refused", L.quoteOf(W("I like cats"), [2, 1]), { ok: false, reason: "span_out_of_range" });
  eq("a span of three numbers is refused", L.quoteOf(W("I like cats"), [0, 1, 2]), { ok: false, reason: "span_not_two_numbers" });
  eq("a span over a word the engines did not agree on is refused", L.quoteOf(W("I ~like cats"), [0, 2]), { ok: false, reason: "span_covers_unagreed_word" });
  eq("a span over a word spoken on the teacher's lapel is refused",
    L.quoteOf([{ w: "Good", agree: true, teacher: true }, { w: "I", agree: true }, { w: "like", agree: true }, { w: "cats", agree: true }], [0, 3]),
    { ok: false, reason: "span_covers_teacher_speech" });
  eq("a child span right after teacher-lapel words is copied cleanly",
    L.quoteOf([{ w: "Good", agree: true, teacher: true }, { w: "I", agree: true }, { w: "like", agree: true }, { w: "cats", agree: true }], [1, 3]),
    { ok: true, quote: "I like cats", words: ["I", "like", "cats"] });
  const m = L.measure(["Can", "you", "see", "the", "giraffes?"], ["giraffe", "ice cream"]);
  ok("a question is seen (first word, question mark) and a plural target counts", m.question && m.target_word === "giraffe", JSON.stringify(m));
  ok("a phrase target counts only word for word", L.targetsIn(["i", "like", "ice", "creams"], ["ice cream"]).length === 1
    && L.targetsIn(["ice", "is", "cream"], ["ice cream"]).length === 0);
  eq("target terms lose notes in brackets and repeats", L.targetTerms(["enormous (adj.)", "Giraffe"], ["giraffe", 3, ""]), ["enormous", "Giraffe"]);
  ok("Vietnamese words are not English", L.measure(["con", "thích", "ăn", "phở", "lắm"], []).english_share < 0.7);

  const facts = { present: new Set(["a", "b"]), enrolled: new Set(["a", "b"]), optedOut: new Set(), decided: new Set() };
  const cand = (key, sid, source, text) => ({ key, student_id: sid, source, t_start_ms: 0, t_end_ms: 1000, words: W(text) });
  const verdict = (over = {}) => ({ usable: true, span: [0, 0], own_words: true, answers_or_asks: false, own_idea: false,
    reading_aloud_or_chorus: false, uses_target_grammar: false, safe_for_public_screen: true, vi: "x", evidence: "e", ...over });
  const tagOf = (text, source = "tap", over = {}, targets = ["giraffe"]) => {
    const T = { words: targets, grammar: null, bigQuestion: null };
    const { prepared } = L.prepare([cand("k", "a", source, text)], facts, T);
    if (!prepared.length) return "not prepared";
    const n = prepared[0].cand.words.length;
    const vs = new Map([[prepared[0].mkey, { key: prepared[0].mkey, ...verdict({ span: [0, n - 1], ...over }) }]]);
    const r = L.pickCards(prepared, vs, T);
    return r.picks[0]?.tag ?? r.rejected[0]?.reason;
  };
  eq("tag: a target word beats a question", tagOf("can you see the giraffe?", "star", { own_idea: true }), "target_word");
  eq("tag: a question beats an own idea", tagOf("why do birds sing so early", "star", { own_idea: true }), "question");
  eq("tag: an own idea beats a long answer", tagOf("I think my little sister likes red apples more than green ones", "tap", { own_idea: true }), "own_idea");
  eq("tag: a long answer beats a full sentence", tagOf("my brother and I play football in the park every sunday", "tap"), "long_answer");
  eq("tag: a full sentence", tagOf("I like red apples", "tap"), "full_sentence");
  eq("tag: a teacher's star when nothing more specific applies", tagOf("big red shiny apples", "star"), "teacher_star");
  eq("no tag, no card: a short phrase nobody starred", tagOf("big red shiny apples", "tap"), "nothing_to_show");
  ok("a reply with a field of the model's own is a broken shape",
    !L.readVerdicts({ moments: [{ key: "m1", ...verdict(), quote_en: "He went." }] }).ok && L.readVerdicts({ moments: [{ key: "m1", ...verdict() }] }).ok);
}

{
  // Inflected targets: "d" only after an e.
  for (const [word, target] of [["find", "fin"], ["card", "car"], ["wind", "win"], ["band", "ban"]]) {
    eq(`"${word}" is not a form of "${target}"`, L.targetsIn([word], [target]), []);
  }
  for (const [word, target] of [["danced", "dance"], ["dancing", "dance"], ["played", "play"], ["fins", "fin"], ["cars", "car"]]) {
    eq(`"${word}" is a form of "${target}"`, L.targetsIn([word], [target]), [target]);
  }
  const Q = (s) => { const raw = s.split(" "); return L.isQuestion(raw, raw.map(L.normToken)); };
  for (const s of ["What I like is pizza", "When I grow up I want to be a doctor", "Have a nice day", "Do it now",
    "Do the dishes please", "Is", "Where my bag is"]) ok(`not a question: "${s}"`, !Q(s));
  for (const s of ["can you swim", "is the dog big", "what is your name", "where do you live", "do you like cats",
    "did he win", "should we go now", "it is big?", "Are elephants grey"]) ok(`a question: "${s}"`, Q(s));
  const full = (s) => L.measure(s.split(" "), []).full_sentence;
  ok("a possessive is not a verb: 'my mom's red bag' is not a sentence", !full("my mom's red bag"));
  ok("a pronoun's 's is: 'it's a big dog' is a sentence", full("it's a big dog"));
  ok("an -ed adjective is not a verb: 'a very tired puppy'", !full("a very tired puppy"));
  ok("short -ed words are not verbs: 'the red shed roof'", !full("the red shed roof"));
  ok("a past tense is: 'the dog walked home'", full("the dog walked home"));
}

// ---------------------------------------------------------------------------------------------- the database
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2, 8)) {
  try { await db.exec(readFileSync(f, "utf8")); } catch (e) { ok(`applies ${f.split(/[\\/]/).pop()}`, false, e.message); }
}
await db.exec(readableOnly(readFileSync(CHAIN[8], "utf8")));

// One query at a time, each in its own transaction as the person (the function reads in parallel).
let queue = Promise.resolve();
function as(uid, role, sql, params = []) {
  const run = async () => {
    await db.exec("BEGIN");
    try {
      await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
      if (role) await db.exec(`SET LOCAL ROLE ${role}`);
      const r = await db.query(sql, params);
      await db.exec("COMMIT");
      return r;
    } catch (e) { await db.exec("ROLLBACK"); throw e; }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

// ---------------------------------------------------------------------------------------------- stand-in for PostgREST
const SERVICE_KEY = "service-role-key", ANON_KEY = "anon-key";
const jwts = new Map();
const log = { writes: [], reads: [] };
const pgErr = (e) => ({ code: e.code, message: e.message, details: e.detail ?? null });
function fakeClient(key, opts) {
  const header = opts?.global?.headers?.Authorization || null;
  const token = header ? header.replace(/^Bearer\s+/i, "") : null;
  const uid = token ? jwts.get(token) ?? null : null;
  const who = header ? (uid ? "user" : "anon") : key === SERVICE_KEY ? "service" : "anon";
  const run = (sql, params) => who === "service" ? as(null, null, sql, params)
    : who === "user" ? as(uid, "authenticated", sql, params) : as(null, "anon", sql, params);
  const from = (table) => {
    const qq = { op: "select", cols: "*", values: null, filters: [], one: null, ret: false, onConflict: null };
    const where = (params) => qq.filters.length === 0 ? "" : " WHERE " + qq.filters.map((f) => {
      if (f.op === "notnull") return `${f.c} IS NOT NULL`;
      params.push(f.v);
      return f.op === "in" ? `${f.c}::text = ANY($${params.length}::text[])` : `${f.c} = $${params.length}`;
    }).join(" AND ");
    const val = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
    const exec = async () => {
      const params = [];
      let sql;
      if (qq.op === "select") sql = `SELECT to_jsonb(t) j FROM (SELECT ${qq.cols} FROM public.${table}${where(params)}) t`;
      else if (qq.op === "delete") sql = `DELETE FROM public.${table} t${where(params)} RETURNING to_jsonb(t) j`;
      else if (qq.op === "update") {
        const ks = Object.keys(qq.values).filter((k) => qq.values[k] !== undefined);
        const sets = ks.map((k) => { params.push(val(qq.values[k])); return `${k} = $${params.length}`; });
        sql = `UPDATE public.${table} t SET ${sets.join(", ")}${where(params)} RETURNING to_jsonb(t) j`;
      } else {
        const rows = Array.isArray(qq.values) ? qq.values : [qq.values];
        const ks = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))];
        const tuples = rows.map((r) => `(${ks.map((k) => { params.push(r[k] === undefined ? null : val(r[k])); return `$${params.length}`; }).join(", ")})`);
        const keyCols = qq.onConflict ? qq.onConflict.split(",").map((c) => c.trim()) : [];
        const onC = qq.op === "upsert" && qq.onConflict
          ? ` ON CONFLICT (${qq.onConflict}) DO UPDATE SET ${ks.filter((k) => !keyCols.includes(k)).map((k) => `${k} = EXCLUDED.${k}`).join(", ")}` : "";
        sql = `INSERT INTO public.${table} AS t (${ks.join(", ")}) VALUES ${tuples.join(", ")}${onC} RETURNING to_jsonb(t) j`;
      }
      (qq.op === "select" ? log.reads : log.writes).push({ table, op: qq.op, who, uid });
      try {
        const rows = (await run(sql, params)).rows.map((r) => r.j);
        if (qq.one === "single") return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { code: "PGRST116", message: "not one row" } };
        if (qq.one === "maybe") return { data: rows[0] ?? null, error: null };
        return { data: qq.op === "select" || qq.ret ? rows : null, error: null };
      } catch (e) {
        if (e.code === "42P01") return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` } };
        return { data: null, error: pgErr(e) };
      }
    };
    const b = {
      select(cols = "*") { if (qq.op !== "select") qq.ret = true; else qq.cols = cols; return b; },
      insert(v) { qq.op = "insert"; qq.values = v; return b; },
      upsert(v, o) { qq.op = "upsert"; qq.values = v; qq.onConflict = o?.onConflict ?? null; return b; },
      update(v) { qq.op = "update"; qq.values = v; return b; },
      delete() { qq.op = "delete"; return b; },
      eq(c, v) { qq.filters.push({ op: "eq", c, v }); return b; },
      in(c, v) { qq.filters.push({ op: "in", c, v }); return b; },
      not(c, op, v) { if (op !== "is" || v !== null) throw new Error("only .not(column, 'is', null)"); qq.filters.push({ op: "notnull", c }); return b; },
      order() { return b; },
      limit() { return b; },
      single() { qq.one = "single"; return b; },
      maybeSingle() { qq.one = "maybe"; return b; },
      then(res, rej) { return exec().then(res, rej); },
    };
    return b;
  };
  return {
    from,
    auth: { getUser: async (t) => jwts.has(t) ? { data: { user: { id: jwts.get(t), email: null } }, error: null }
      : { data: { user: null }, error: { message: "invalid token" } } },
    // PostgREST's rpc: named arguments; a function returning a set gives rows, a scalar gives its value.
    rpc: async (name, args = {}) => {
      const ks = Object.keys(args);
      const params = ks.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
      const sql = `SELECT to_jsonb(t) j FROM (SELECT * FROM public.${name}(${ks.map((k, i) => `${k} => $${i + 1}`).join(", ")})) t`;
      try {
        const rows = (await run(sql, params)).rows.map((x) => x.j);
        const scalar = rows.length === 1 && Object.keys(rows[0]).length === 1 && name in rows[0];
        return { data: scalar ? rows[0][name] : rows, error: null };
      } catch (e) { return { data: null, error: pgErr(e) }; }
    },
  };
}
globalThis.__fakeCreateClient = (_url, key, opts) => fakeClient(key, opts);

// ---------------------------------------------------------------------------------------------- Claude, stubbed
const claude = { calls: [], next: null, tweak: null };
const parseMoments = (text) => {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^key=(m\d+) marked by: (\w+)$/.exec(lines[i]);
    if (!m) continue;
    const ws = lines[i + 1].split(" ").map((t) => {
      const x = /^(\d+):(.*)$/.exec(t);
      const unsure = x[2].startsWith("(?") && x[2].endsWith(")");
      return { i: Number(x[1]), w: unsure ? x[2].slice(2, -1) : x[2], agree: !unsure };
    });
    out.push({ key: m[1], source: m[2], words: ws, line: lines[i + 1] });
  }
  return out;
};
const defaultVerdicts = (text) => parseMoments(text).map((mo) => {
  const first = mo.words.findIndex((w) => w.agree);
  let last = first;
  while (last + 1 < mo.words.length && mo.words[last + 1].agree) last++;
  const v = { key: mo.key, usable: true, span: [first, last], own_words: true, answers_or_asks: true, own_idea: false,
    reading_aloud_or_chorus: false, uses_target_grammar: false, safe_for_public_screen: true,
    vi: "Bản dịch tiếng Việt", evidence: "A clear answer." };
  return claude.tweak ? { ...v, ...(claude.tweak(mo) ?? {}) } : v;
});
const replyWith = (p, data) => ({ stop_reason: "end_turn", model: p.model, content: [{ type: "text", text: JSON.stringify(data) }],
  usage: { input_tokens: 1200, output_tokens: 300 } });
globalThis.__claude = async (p) => {
  claude.calls.push(p);
  if (claude.next) return claude.next(p);
  return replyWith(p, { moments: defaultVerdicts(p.messages[0].content[0].text) });
};
const promptOf = (p) => p.messages[0].content[0].text;

// ---------------------------------------------------------------------------------------------- the real function
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: ANON_KEY,
  ANTHROPIC_API_KEY: "test-key" };
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
{
  const out = await build({
    entryPoints: [resolve(repo, "supabase/functions/lesson-highlights-judge/index.ts")],
    bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
    plugins: [{
      name: "stubs",
      setup(b) {
        b.onResolve({ filter: /^(https?:\/\/|npm:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => a.path.includes("anthropic-ai/sdk")
          ? { contents: "export default class Anthropic { constructor(o) { this.o = o; this.beta = { messages: { create: (p) => globalThis.__claude(p) } }; } }", loader: "js" }
          : { contents: "export const createClient = (...args) => globalThis.__fakeCreateClient(...args);", loader: "js" });
      },
    }],
  });
  const dir = resolve(tmpdir(), `hl-wp4-judge-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  const p = resolve(dir, "lesson-highlights-judge.bundle.mjs");
  writeFileSync(p, out.outputFiles[0].text);
  await import(pathToFileURL(p).href);
}
ok("the function registers its handler", typeof handler === "function");
async function call(token, payload) {
  const headers = { "content-type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await handler(new Request("http://localhost/fn", { method: "POST", headers, body: JSON.stringify(payload) }));
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, body: json };
}
const U = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function person(role, id) {
  const tok = `jwt-${id}`;
  jwts.set(tok, id);
  await q(`INSERT INTO auth.users (id) VALUES ($1) ON CONFLICT DO NOTHING`, [id]);
  if (role) await q(`INSERT INTO public.user_roles VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, role]);
  return tok;
}
let adminN = 900;
const newAdmin = () => person("admin", U(++adminN));   // a fresh account per scenario keeps each under the limit

// ---------------------------------------------------------------------------------------------- the school
const VICTOR = U(2), OTHER = U(3), PARENT = U(5), NOROLE = U(7);
const tokVictor = await person("teacher", VICTOR), tokParent = await person("family", PARENT), tokNoRole = await person(null, NOROLE);
await person("teacher", OTHER);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tVictor])).id;
const SUN = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Sun', $1) RETURNING id`, [tOther])).id;
const TODAY = (await one(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`)).d;
const kid = async (name, cls, endDate = null) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  if (cls) await q(`INSERT INTO public.enrollments (student_id, class_id, end_date) VALUES ($1,$2,$3)`, [id, cls, endDate]);
  return id;
};
const K = {};
for (const n of ["ANNA", "BINH", "CHI", "DUNG", "GIA", "HAI", "KHOA", "LAN", "MAI", "NAM", "OANH"]) K[n] = await kid(n, VENUS);
K.EVA = await kid("EVA", VENUS, (await one(`SELECT ($1::date - 1)::text d`, [TODAY])).d);   // left Venus yesterday
K.PHU = await kid("PHU", PLUTO);
await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [K.CHI]);
const lesson = async (cls, status = "Scheduled") => (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
  VALUES ($1,$2,$3,'16:15','17:45',$4) RETURNING id`, [cls, tVictor, TODAY, status])).id;
const mark = (sess, ids, status = "Present") => q(`INSERT INTO public.attendance (session_id, student_id, status, marked_by) SELECT $1, unnest($2::uuid[]), $3, $4 ON CONFLICT (session_id, student_id) DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by`, [sess, ids, status, VICTOR]);
const LESSON = await lesson(VENUS);
await mark(LESSON, ["ANNA", "BINH", "CHI", "EVA", "GIA", "HAI", "LAN", "MAI", "NAM", "OANH"].map((n) => K[n]));
await mark(LESSON, [K.KHOA], "Late");
await mark(LESSON, [K.DUNG], "Absent");
// The lesson plan: words and grammar from the course book row.
const CL = (await one(`INSERT INTO public.curriculum_lessons (curriculum, level, unit_from, unit_to, lesson, vocabulary, words_in_context, grammar, big_question)
  VALUES ('test-course', 3, 2, 2, 'Read', ARRAY['giraffe','enormous (adj.)'], ARRAY['swim'], 'can / can''t for ability', 'What can animals do?') RETURNING id`)).id;
await q(`INSERT INTO public.session_lesson_plans (session_id, lesson_id, set_by) VALUES ($1,$2,$3)`, [LESSON, CL, VICTOR]);
await db.exec(`SET session_replication_role = replica`);
const recording = async (sess, cls) => (await one(`INSERT INTO public.class_recordings (class_id,
  session_id, armed_session_id, session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status,
  format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
  delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,$3::date, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
  'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $4, now() + interval '30 days', now() - interval '60 s', 1500) RETURNING id`,
  [cls, sess, TODAY, VICTOR])).id;
const REC = await recording(LESSON, VENUS);
await db.exec(`SET session_replication_role = origin`);

const words = (s) => s.split(" ").map((w) => w.startsWith("~") ? { w: w.slice(1), agree: false } : { w, agree: true });
let nKey = 0;
const C = (student, source, text, t = 1000) => ({ key: `c${++nKey}`, student_id: student, source, t_start_ms: t, t_end_ms: t + 4000, words: words(text) });
const MAIN = [
  C(K.ANNA, "star", "um I think the giraffe is enormous", 60000),
  C(K.ANNA, "tap", "I like the giraffe very much because it is tall and kind", 90000),
  C(K.BINH, "tap", "he go to school yesterday"),
  C(K.CHI, "star", "my secret zebra stripes are lovely today"),
  C(K.DUNG, "tap", "the dolphin jumps out of the water"),
  C(K.EVA, "tap", "the penguin cannot fly at all"),
  C(K.PHU, "star", "the kangaroo has a pocket for its baby"),
  C(K.GIA, "tap", "elephants have very big ears"),
  C(K.HAI, "tap", "I can ~swim very fast"),
  C(K.KHOA, "award", "can you swim in the sea?"),
  C(K.LAN, "tap", "my address is twelve market street"),
  C(K.MAI, "tap", "twinkle twinkle little star how I wonder"),
  C(K.NAM, "tap", "con thích ăn phở lắm nhé"),
  C(K.OANH, "tap", "yes yes"),
];
const mainTweak = (mo) => {
  if (mo.line.includes("elephants")) return { span: [2, 40] };
  if (mo.line.includes("fast")) return { span: [0, 4] };
  if (mo.line.includes("address")) return { safe_for_public_screen: false };
  if (mo.line.includes("twinkle")) return { reading_aloud_or_chorus: true };
  if (mo.line.includes("school")) return { vi: "Hôm qua bạn ấy đã đi học.", evidence: 'Should be "He went to school yesterday."' };
  return null;
};
const cardsOf = (sess) => q(`SELECT * FROM public.lesson_highlight_cards WHERE session_id = $1 ORDER BY student_id`, [sess]);
const runOf = (sess) => one(`SELECT * FROM public.lesson_highlight_runs WHERE session_id = $1`, [sess]);
const body = (sess, candidates, extra = {}) => ({ session_id: sess, recording_id: REC, final: true, candidates, ...extra });

// ---------------------------------------------------------------------------------------------- 1. the gate
{
  const before = claude.calls.length;
  eq("no token: 401", (await call(null, body(LESSON, MAIN))).status, 401);
  eq("the public key alone: 401", (await call(ANON_KEY, body(LESSON, MAIN))).status, 401);
  eq("the service key: 403 (no internal caller spends through this function)", (await call(SERVICE_KEY, body(LESSON, MAIN))).status, 403);
  eq("the lesson's own teacher: 403 (admin only)", (await call(tokVictor, body(LESSON, MAIN))).status, 403);
  eq("a parent: 403", (await call(tokParent, body(LESSON, MAIN))).status, 403);
  eq("an account with no role: 403", (await call(tokNoRole, body(LESSON, MAIN))).status, 403);
  eq("none of them reached the model", claude.calls.length - before, 0);
  eq("none of them wrote anything", log.writes.length, 0);
  const a = await newAdmin();
  const codes = [];
  for (let i = 0; i < 31; i++) codes.push((await call(a, { session_id: "nope" })).status);
  ok("an admin: 30 calls in ten minutes, then 429", codes.slice(0, 30).every((c) => c === 400) && codes[30] === 429, codes.slice(28).join(","));
  const src = readFileSync(resolve(repo, "supabase/functions/lesson-highlights-judge/index.ts"), "utf8");
  ok("the gate is the first thing the handler does", src.indexOf("requireSpender(req") > 0 && src.indexOf("requireSpender(req") < src.indexOf("req.text()"));
  ok("the gate lets admins and teachers in, a teacher only to the fill-in, never the service key",
    /roles: \["admin", "teacher"\], limit: 30, windowMs: 10 \* 60_000 \}/.test(src) && !/serviceLimit/.test(src)
      && /if \(!fill && !spender\.roles\.has\("admin"\)\) return json\(\{ error: "Not permitted" \}, 403\);/.test(src));
  ok("no service key in the function: reads and writes are the caller's", !/SERVICE_ROLE_KEY|serviceClient/.test(src));
}
{
  const a = await newAdmin();
  eq("a lesson id that is not one: 400", (await call(a, { ...body(LESSON, MAIN), session_id: "x" })).status, 400);
  eq("final missing: 400", (await call(a, { ...body(LESSON, MAIN), final: undefined })).status, 400);
  eq("candidates not a list: 400", (await call(a, { ...body(LESSON, MAIN), candidates: {} })).status, 400);
  eq("no such lesson: 404, failed", (await call(a, body(U(4242), MAIN))).body?.status, "failed");
}

// ---------------------------------------------------------------------------------------------- 2. before the migration is pasted
{
  const a = await newAdmin();
  const before = claude.calls.length;
  const r = await call(a, body(LESSON, MAIN));
  ok("tables missing: answered 200 failed with a plain reason, not a crash",
    r.status === 200 && r.body?.status === "failed" && /not installed yet/.test(r.body?.reason ?? "") && r.body?.cards === 0, JSON.stringify(r));
  eq("and the model was not asked", claude.calls.length - before, 0);
}
{
  let err = null;
  try { await db.exec(readFileSync(CHAIN[9], "utf8")); } catch (e) { err = e.message; }
  ok("the lesson highlights migration applies on top", err === null, err ?? "");
  for (const f of CHAIN.slice(10)) {
    let e2 = null;
    try { await db.exec(readFileSync(f, "utf8")); } catch (e) { e2 = e.message; }
    ok(`applies ${f.split(/[\\/]/).pop()}`, e2 === null, e2 ?? "");
  }
}

// ---------------------------------------------------------------------------------------------- 3. a lesson judged
{
  const a = await newAdmin();
  claude.tweak = mainTweak;
  const before = claude.calls.length;
  log.writes.length = 0;
  const r = await call(a, body(LESSON, MAIN));
  claude.tweak = null;
  ok("ready, three cards", r.status === 200 && r.body?.status === "ready" && r.body?.cards === 3, JSON.stringify(r.body));
  eq("one call to the model", claude.calls.length - before, 1);
  const p = claude.calls[claude.calls.length - 1];
  ok("Sonnet, effort low, a strict JSON schema, adaptive thinking",
    p.model === "claude-sonnet-5-5" && p.output_config?.effort === "low" && p.output_config?.format?.type === "json_schema"
    && p.thinking?.type === "adaptive" && p.max_tokens === 20000, JSON.stringify({ model: p.model, oc: p.output_config?.effort, mt: p.max_tokens }));
  const text = promptOf(p);
  ok("the prompt carries the lesson's targets", /giraffe, enormous, swim/.test(text) && /can \/ can't for ability/.test(text));
  for (const [who, w] of [["an opted-out child", "zebra"], ["an absent child", "dolphin"], ["a child who left the class", "penguin"],
    ["another class's child", "kangaroo"], ["a moment mostly not in English", "phở"], ["a moment of two words", "0:yes 1:yes"]]) {
    ok(`${who}'s words never reach the model`, !text.includes(w));
  }
  ok("no id reaches the model", !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(text) && !/\bc\d+\b/.test(text));
  const cards = await cardsOf(LESSON);
  const by = Object.fromEntries(cards.map((c) => [Object.keys(K).find((n) => K[n] === c.student_id), c]));
  eq("cards only for Anna, Binh and Khoa", Object.keys(by).sort(), ["ANNA", "BINH", "KHOA"]);
  eq("every card is a draft", cards.map((c) => c.status), ["draft", "draft", "draft"]);
  eq("Anna: her starred line, copied from her words with the filler out", [by.ANNA?.quote_en, by.ANNA?.source], ["I think the giraffe is enormous", "star"]);
  eq("Anna: one card although she had two moments", cards.filter((c) => c.student_id === K.ANNA).length, 1);
  eq("Anna: today's word", [by.ANNA?.tag, by.ANNA?.tag_word], ["target_word", "giraffe"]);
  eq("Binh: the model 'corrected' him in its notes, the card keeps his words", by.BINH?.quote_en, "he go to school yesterday");
  eq("Binh: the Vietnamese line is the model's translation", by.BINH?.quote_vi, "Hôm qua bạn ấy đã đi học.");
  eq("Khoa: a target word beats a question", [by.KHOA?.tag, by.KHOA?.tag_word, by.KHOA?.quote_en], ["target_word", "swim", "can you swim in the sea?"]);
  ok("every quote is a stretch of that child's agreed words, exactly", cards.length > 0 && cards.every((c) =>
    MAIN.some((m) => m.student_id === c.student_id && m.words.filter((w) => w.agree && !L.isFiller(w.w)).map((w) => w.w).join(" ").includes(c.quote_en))));
  ok("why holds the measures and the model's evidence (staff-only)", !!by.BINH?.why?.judge?.evidence?.includes("went") && typeof by.ANNA?.why?.measures?.words === "number");
  const run = await runOf(LESSON);
  eq("the run: ready, with the recording and the model", [run?.status, run?.recording_id, run?.model, run?.moments], ["ready", REC, "claude-sonnet-5-5", MAIN.length]);
  eq("the run's figures are class-level only",
    [Object.keys(run?.stats ?? {}).sort(), run?.stats?.children_spoke, run?.stats?.english_lines, [...(run?.stats?.target_words_used ?? [])].sort()],
    [["children_spoke", "english_lines", "target_words_used"], 7, 8, ["enormous", "giraffe", "swim"]]);
  ok("usage is kept", run?.usage?.input_tokens === 1200);
  ok("every write was the admin's own (no service key)", log.writes.length > 0 && log.writes.every((w) => w.who === "user"), JSON.stringify(log.writes.map((w) => w.who)));
  eq("the teacher's bell rang once", (await q(`SELECT count(*)::int n FROM public.notifications WHERE user_id = $1 AND type = 'lesson_highlights_ready'`, [VICTOR]))[0].n, 1);
}
{
  // Rejections, read from a dry run's own report.
  const a = await newAdmin();
  claude.tweak = mainTweak;
  const r = await call(a, body(LESSON, MAIN, { dry_run: true }));
  claude.tweak = null;
  const reasonOf = (student) => r.body?.rejected?.find((x) => MAIN.find((m) => m.key === x.key)?.student_id === student)?.reason;
  eq("a span past the last word is refused", reasonOf(K.GIA), "span_out_of_range");
  eq("a span over a word the engines did not agree on is refused", reasonOf(K.HAI), "span_covers_unagreed_word");
  eq("a line the model calls unsafe for the screen is refused", reasonOf(K.LAN), "not_safe_for_public_screen");
  eq("reading aloud is refused", reasonOf(K.MAI), "reading_aloud_or_chorus");
}

// ---------------------------------------------------------------------------------------------- 4. a rerun keeps decisions
{
  const cards = await cardsOf(LESSON);
  const anna = cards.find((c) => c.student_id === K.ANNA), binh = cards.find((c) => c.student_id === K.BINH), khoa = cards.find((c) => c.student_id === K.KHOA);
  await as(VICTOR, "authenticated", `SELECT public.lesson_highlights_decide($1, $2::uuid[], $3::uuid[])`, [LESSON, [anna.id], [binh.id]]);
  const bellBefore = await q(`SELECT message FROM public.notifications WHERE user_id = $1 AND type = 'lesson_highlights_ready'`, [VICTOR]);
  const a = await newAdmin();
  claude.tweak = mainTweak;
  const r = await call(a, body(LESSON, MAIN, { recording_id: null }));
  claude.tweak = null;
  ok("the rerun is ready with one new draft", r.body?.status === "ready" && r.body?.cards === 1, JSON.stringify(r.body));
  eq("a rerun without a recording keeps the one stored", (await runOf(LESSON))?.recording_id, REC);
  const bellAfter = await q(`SELECT message FROM public.notifications WHERE user_id = $1 AND type = 'lesson_highlights_ready'`, [VICTOR]);
  ok("the rerun of a ready lesson replaces the teacher's bell with the new count (judging, then ready)",
    bellBefore.length === 1 && /3 highlights are/.test(bellBefore[0].message) && bellAfter.length === 1 && /1 highlight is/.test(bellAfter[0].message),
    JSON.stringify([bellBefore, bellAfter]));
  const after = await cardsOf(LESSON);
  const a2 = after.find((c) => c.id === anna.id), b2 = after.find((c) => c.id === binh.id);
  eq("Anna's approved card is untouched", [a2?.status, a2?.quote_en], ["approved", anna.quote_en]);
  eq("Binh's removed card is untouched", [b2?.status, b2?.quote_en], ["removed", binh.quote_en]);
  eq("one card per child still", after.length, 3);
  const k2 = after.find((c) => c.student_id === K.KHOA);
  ok("Khoa's undecided draft was replaced", !!k2 && k2.status === "draft" && k2.id !== khoa.id);
}

// ---------------------------------------------------------------------------------------------- 5. one per child present (owner, 7 Dec 2026)
const SUNNY = [];
for (let i = 1; i <= 12; i++) SUNNY.push(await kid(`S${i}`, SUN));
const L2 = await lesson(SUN);
await mark(L2, SUNNY);
const MANY = SUNNY.map((s, i) => C(s, "tap", `I like to play football with my friends number ${i + 1}`))
  .concat([C(SUNNY[11], "star", "I think dogs are the best pets"), C(SUNNY[0], "tap", "my favourite colour is blue"), C(SUNNY[0], "tap", "I have a cat at home")]);
{
  const a = await newAdmin();
  const r = await call(a, body(L2, MANY));
  const cards = await cardsOf(L2);
  ok("twelve children spoke: twelve cards", r.body?.cards === 12 && cards.length === 12, JSON.stringify(r.body));
  ok("one per child", new Set(cards.map((c) => c.student_id)).size === 12);
  ok("the starred child is among them, with the starred line", cards.some((c) => c.student_id === SUNNY[11] && c.source === "star"));
  eq("a recording of another lesson is not stored on the run", (await runOf(L2))?.recording_id, null);
}

// ---------------------------------------------------------------------------------------------- 6. refusals and broken replies
{
  const a = await newAdmin();
  claude.next = (p) => ({ stop_reason: "refusal", stop_details: { category: "general_harms" }, model: p.model, content: [], usage: { input_tokens: 10, output_tokens: 0 } });
  const r = await call(a, body(L2, MANY));
  claude.next = null;
  ok("a refusal: failed, no card", r.body?.status === "failed" && r.body?.cards === 0 && /declined/.test(r.body?.reason ?? ""), JSON.stringify(r.body));
  const run = await runOf(L2);
  ok("the run says failed with the reason, and no child's words", run?.status === "failed" && /declined/.test(run?.reason ?? "") && !/football/.test(run?.reason ?? ""));
  eq("the earlier drafts are left as they were", (await cardsOf(L2)).length, 12);
}
const L3 = await lesson(SUN);
await mark(L3, SUNNY);
for (const [name, data] of [
  ["a reply missing its fields", () => ({ moments: [{ key: "m1", usable: true }] })],
  ["a reply with an English line of the model's own", (p) => ({ moments: defaultVerdicts(promptOf(p)).map((v) => ({ ...v, quote_en: "I like playing football." })) })],
  ["a reply whose span is not numbers", (p) => ({ moments: defaultVerdicts(promptOf(p)).map((v) => ({ ...v, span: ["0", "3"] })) })],
  ["a reply that is not an object of moments", () => ["nothing"]],
]) {
  const a = await newAdmin();
  claude.next = (p) => replyWith(p, data(p));
  const r = await call(a, body(L3, MANY));
  claude.next = null;
  ok(`${name}: failed, no card`, r.body?.status === "failed" && r.body?.cards === 0 && (await cardsOf(L3)).length === 0, JSON.stringify(r.body));
}
eq("the run of a broken reply is failed", (await runOf(L3))?.status, "failed");
{
  const a = await newAdmin();
  claude.next = (p) => ({ stop_reason: "end_turn", model: p.model, content: [{ type: "text", text: "{ not json" }], usage: {} });
  const r = await call(a, body(L3, MANY));
  claude.next = null;
  ok("a reply that is not JSON: failed, no card", r.body?.status === "failed" && (await cardsOf(L3)).length === 0, JSON.stringify(r.body));
}

// ---------------------------------------------------------------------------------------------- 7. dry run and the model
const L4 = await lesson(SUN);
await mark(L4, SUNNY);
{
  const a = await newAdmin();
  log.writes.length = 0;
  const r = await call(a, body(L4, MANY, { dry_run: true, model: "claude-haiku-5-5" }));
  const p = claude.calls[claude.calls.length - 1];
  ok("dry run: the picks come back", r.body?.status === "ready" && r.body?.picks?.length === 12 && r.body.picks.every((x) => typeof x.quote_en === "string"), JSON.stringify(r.body?.status));
  eq("dry run: the model asked for is used", [p.model, r.body?.model], ["claude-haiku-5-5", "claude-haiku-5-5"]);
  eq("dry run: nothing is written", log.writes.length, 0);
  eq("dry run: no run row, no card", [(await runOf(L4)) ?? null, (await cardsOf(L4)).length], [null, 0]);
  await call(a, body(L4, MANY, { dry_run: true, model: "gpt-something" }));
  eq("dry run: a model not on the list is ignored", claude.calls[claude.calls.length - 1].model, "claude-sonnet-5-5");
  await call(a, body(L4, MANY, { model: "claude-haiku-5-5" }));
  eq("a live run ignores model", claude.calls[claude.calls.length - 1].model, "claude-sonnet-5-5");
  eq("and writes", (await cardsOf(L4)).length, 12);
  env.HIGHLIGHTS_MODEL = "claude-haiku-5-5";
  await call(a, body(L4, MANY));
  delete env.HIGHLIGHTS_MODEL;
  eq("a live run takes the model from HIGHLIGHTS_MODEL", [claude.calls[claude.calls.length - 1].model, (await runOf(L4))?.model], ["claude-haiku-5-5", "claude-haiku-5-5"]);
}

// ---------------------------------------------------------------------------------------------- 8. nothing to judge
{
  const a = await newAdmin();
  const L5 = await lesson(SUN, "Canceled");
  const before = claude.calls.length;
  const r = await call(a, body(L5, MANY));
  ok("a cancelled lesson: skipped, the model not asked", r.body?.status === "skipped" && claude.calls.length === before && (await runOf(L5))?.status === "skipped", JSON.stringify(r.body));
  const L6 = await lesson(SUN);
  await mark(L6, [SUNNY[1]]);
  const r2 = await call(a, body(L6, []));
  ok("no moments: skipped with a plain reason", r2.body?.status === "skipped" && /No moments/.test(r2.body?.reason ?? "") && (await runOf(L6))?.status === "skipped");
  const r3 = await call(a, body(L6, [C(SUNNY[0], "tap", "I like dogs a lot")]));
  ok("a child not marked present: skipped, nothing drafted", r3.body?.status === "skipped" && (await cardsOf(L6)).length === 0 && claude.calls.length === before, JSON.stringify(r3.body));
}

// ---------------------------------------------------------------------------------------------- 9. before the register is taken
{
  const a = await newAdmin();
  const L7 = await lesson(SUN);
  // The rows every lesson is made with, a month ahead: "Present", and nobody in marked_by.
  await q(`INSERT INTO public.attendance (session_id, student_id, status) SELECT $1, unnest($2::uuid[]), 'Present' ON CONFLICT DO NOTHING`, [L7, SUNNY]);
  const before = claude.calls.length;
  const r = await call(a, body(L7, MANY));
  eq("no register yet: 200, failed, retry, a plain reason, no card",
    [r.status, r.body?.status, r.body?.retry, r.body?.reason, r.body?.cards], [200, "failed", true, "The register has not been taken yet.", 0]);
  eq("the run goes back to live with the code, nothing is drafted, the model is not asked",
    [(await runOf(L7))?.status, (await runOf(L7))?.reason, (await cardsOf(L7)).length, claude.calls.length - before], ["live", "register_not_taken", 0, 0]);
  const d = await call(a, body(L7, MANY, { dry_run: true }));
  eq("a dry run answers the same", [d.body?.status, d.body?.retry], ["failed", true]);
  await mark(L7, SUNNY.slice(0, 3));
  await mark(L7, SUNNY.slice(3), "Absent");
  const r2 = await call(a, body(L7, MANY));
  ok("once the register is taken the same call drafts the present children", r2.body?.status === "ready" && r2.body?.cards === 3
    && (await runOf(L7))?.status === "ready" && (await runOf(L7))?.reason === null, JSON.stringify(r2.body));
}

// ---------------------------------------------------------------------------------------------- 10. the database refuses a card
await db.exec(`CREATE TABLE public.wp4_refuse (student_id uuid PRIMARY KEY);
  CREATE FUNCTION public.wp4_refuse_card() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  BEGIN
    IF EXISTS (SELECT 1 FROM public.wp4_refuse WHERE student_id = NEW.student_id) THEN
      RAISE EXCEPTION 'test refusal' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END $f$;
  CREATE TRIGGER wp4_refuse_card BEFORE INSERT ON public.lesson_highlight_cards FOR EACH ROW EXECUTE FUNCTION public.wp4_refuse_card();`);
{
  const a = await newAdmin();
  const L8 = await lesson(SUN);
  await mark(L8, SUNNY.slice(0, 4));
  await q(`INSERT INTO public.wp4_refuse SELECT unnest($1::uuid[])`, [SUNNY.slice(0, 2)]);
  const r = await call(a, body(L8, MANY));
  ok("two of four refused: ready with the two, and the count in the reason", r.body?.status === "ready" && r.body?.cards === 2
    && (await runOf(L8))?.reason === "2 cards were refused by the database.", JSON.stringify([r.body, (await runOf(L8))?.reason]));
  await q(`INSERT INTO public.wp4_refuse SELECT unnest($1::uuid[]) ON CONFLICT DO NOTHING`, [SUNNY.slice(0, 4)]);
  const r2 = await call(a, body(L8, MANY));
  ok("all refused: failed, the count only", r2.body?.status === "failed" && r2.body?.reason === "4 cards were refused by the database."
    && (await runOf(L8))?.status === "failed", JSON.stringify(r2.body));
  await db.exec(`DROP TRIGGER wp4_refuse_card ON public.lesson_highlight_cards`);
}

// ---------------------------------------------------------------------------------------------- 12. the fill-in
{
  const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
  const F = {};
  for (const n of ["STAR", "SEAT", "NAMED", "SHY", "NOPE", "SHORT"]) F[n] = await kid(`F${n}`, MARS);
  await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [F.NOPE]);
  const LF = await lesson(MARS);
  await mark(LF, Object.values(F));
  await db.exec(`SET session_replication_role = replica`);
  const RF = await recording(LF, MARS);
  const REP = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
    teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,$4::date,$5,$5,'test',$6::jsonb) RETURNING id`,
    [RF, MARS, LF, TODAY, VICTOR, JSON.stringify({ lesson: { duration_s: 5400 }, mics: { teacher_worn: true }, lines: [
      { t: 5, e: 9, text: "My brother can swim very fast.", src: "mic1" },
      { t: 12, e: 16, text: "I think the giraffe is enormous.", m: F.NAMED },
      { t: 20, e: 24, text: "The star child says this line too.", m: F.STAR },
      { t: 30, e: 33, text: "I do not want to go home.", m: F.NOPE },
      { t: 40, e: 41, text: "Yes.", m: F.SHORT },
    ] })])).id;
  await q(`INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, at, set_by) VALUES ($1,$2,$3,1,now(),$4)`, [LF, MARS, F.SEAT, VICTOR]);
  await db.exec(`SET session_replication_role = origin`);
  await q(`SELECT public.speaking_journey__refresh($1)`, [REP]);
  await q(`INSERT INTO public.lesson_highlight_cards (session_id, student_id, quote_en, tag, source) VALUES ($1,$2,'I like big red stars a lot','teacher_star','star')`, [LF, F.STAR]);

  const tokOther = await person("teacher", OTHER);
  const fillBody = { session_id: LF, final: true, mode: "fill" };
  eq("a parent cannot ask for the fill-in", (await call(tokParent, fillBody)).status, 403);
  eq("nor a teacher of another class", (await call(tokOther, fillBody)).status, 403);
  eq("a teacher cannot run the live judge", (await call(tokVictor, body(LF, []))).status, 403);
  let seatErr = null;
  try {
    await as(VICTOR, "authenticated", `SELECT public.lesson_highlights_add_line_draft($1,$2,5000,'My brother can swim very fast','Anh trai con bơi rất nhanh.','full_sentence',NULL,'{}'::jsonb)`, [LF, F.SEAT]);
  } catch (e) { seatErr = e.message; }
  ok("the database refuses a Reception TV card from an unverified mic-seat line", !!seatErr && /verified line/.test(seatErr), seatErr ?? "");
  const before = claude.calls.length;
  const r1 = await call(tokVictor, fillBody);
  ok("the lesson's teacher fills in: only the verified (tapped) child gets a draft, never the unverified mic-seat line", r1.body?.status === "ready" && r1.body?.cards === 1, JSON.stringify(r1.body));
  eq("one model call", claude.calls.length - before, 1);
  const text = promptOf(claude.calls[claude.calls.length - 1]);
  ok("only verified lines of children with no card reach the model: never an unverified seat line, a starred child, an opted-out family, or a line under four words",
    !/swim/.test(text) && /giraffe/.test(text) && !/star/.test(text) && !/home/.test(text) && !/Yes/.test(text), text);
  ok("the prompt names no child", !Object.values(F).some((id) => text.includes(id)) && !/FSEAT|FNAMED/.test(text));
  const cards = await cardsOf(LF);
  const by = Object.fromEntries(cards.map((c) => [c.student_id, c]));
  ok("no card was drafted for the unverified seated child", !by[F.SEAT]);
  eq("the tapped child's draft is their own words, from a verified line", [by[F.NAMED]?.source, by[F.NAMED]?.why?.attributed], ["line", "tapped"]);
  eq("the starred child's card is untouched", by[F.STAR]?.quote_en, "I like big red stars a lot");
  ok("no card for the child whose family said no, or the child with only a short line", !by[F.NOPE] && !by[F.SHORT]);
  eq("the lesson now has a ready run", (await runOf(LF))?.status, "ready");
  const r2 = await call(tokVictor, fillBody);
  ok("asking again adds nothing", r2.body?.status === "skipped" && r2.body?.cards === 0 && (await cardsOf(LF)).length === 2, JSON.stringify(r2.body));
}

// ---------------------------------------------------------------------------------------------- 11. size
{
  const a = await newAdmin();
  const big = "é".repeat(1_100_000);   // 1.1 million characters, 2.2 MB as UTF-8
  const res = await handler(new Request("http://localhost/fn", { method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${a}` },
    body: JSON.stringify({ ...body(LESSON, []), pad: big }) }));
  eq("a body over 2 MB in bytes is refused (counted in bytes, not characters)", res.status, 413);
  const src = readFileSync(resolve(repo, "supabase/functions/lesson-highlights-judge/index.ts"), "utf8");
  ok("Content-Length is checked before the body is read", src.indexOf('get("Content-Length")') > 0 && src.indexOf('get("Content-Length")') < src.indexOf("req.text()"));
  ok("max_tokens is 20000", /const MAX_TOKENS = 20000;/.test(src));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
