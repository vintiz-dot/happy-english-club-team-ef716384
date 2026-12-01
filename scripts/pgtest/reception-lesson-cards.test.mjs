// Reception TV, lesson highlights at pick-up (owner, 1 Dec 2026; docs/LESSON_HIGHLIGHTS_BUILD.md, WP3).
//
// Part 1 runs supabase/functions/_lib/reception-lesson-cards.ts (pure): nothing but an approved, unexpired card
// of a child who is still in the class and not opted out leaves it; no id, `why`, score or note leaves it; the
// arrive-mode pick is the class's most recent EARLIER lesson with a card the screen may show.
// Part 2 bundles the real supabase/functions/reception-feed/index.ts with its remote imports stubbed and runs
// it against a small fake database: with the section off, or the tables missing, the answer is today's; with
// it on, the new fields appear and nothing private does.
// Part 3 checks the TV files (ES5, opt-in section, quote lines) and the admin screen's wiring.
import { transform, build } from "esbuild";
import * as acorn from "acorn";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const read = (p) => readFileSync(resolve(repo, p), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const tmp = mkdtempSync(join(tmpdir(), "reception-lesson-cards-"));
const libOut = join(tmp, "lib.mjs");
writeFileSync(libOut, (await transform(read("supabase/functions/_lib/reception-lesson-cards.ts"), { loader: "ts", format: "esm" })).code);
const L = await import(pathToFileURL(libOut).href);

const TODAY = "2026-12-01";
const ids = { ann: "id-ann", ben: "id-ben", cat: "id-cat", dan: "id-dan", eve: "id-eve" };
const kids = new Map([
  [ids.ann, { name: "Demo Ann", photo: "https://x/ann.jpg" }], [ids.ben, { name: "Demo Ben", photo: null }],
  [ids.cat, { name: "Demo Cat", photo: null }], [ids.dan, { name: "Demo Dan", photo: null }], [ids.eve, { name: "Demo Eve", photo: null }],
]);
// Dan has left Jupiter; Cat is still in it but her family said no.
const roster = new Map([["jup", new Set([ids.ann, ids.ben, ids.cat])], ["sky", new Set([ids.eve])]]);
const card = (over) => ({ session_id: "s-jup", class_id: "jup", student_id: ids.ann, quote_en: "The giraffe is enormous.", quote_vi: "Hươu cao cổ rất to.",
  tag: "target_word", tag_word: "enormous", status: "approved", show_until: "2026-12-07",
  why: { evidence: "SECRET-WHY" }, source: "tap", t_start_ms: 1, t_end_ms: 2, id: "card-1", ...over });
const base = (over = {}) => ({ today: TODAY, sessions: [{ id: "s-jup", class_id: "jup", date: TODAY, start_time: "17:10:00" }, { id: "s-sky", class_id: "sky", date: TODAY, start_time: "18:45:00" }],
  roster, kids, optedOut: new Set([ids.cat]), cards: [], ...over });

console.log("=== cards (B) ===");
{
  const rows = [
    card({ student_id: ids.ann }),
    card({ student_id: ids.ben, quote_en: "  Why   do penguins live in the cold?  ", tag: "question", tag_word: null }),
    card({ student_id: ids.cat }),                                   // family said no
    card({ student_id: ids.dan }),                                   // left the class
    card({ student_id: "id-ghost" }),                                // unknown child
  ];
  const f = L.lessonFieldsForToday(base({ cards: rows })).get("s-jup");
  eq("only the children still in the class and not opted out, by given name (the last word)", f.cards.map((c) => c.name), ["Ann", "Ben"]);
  eq("a card carries name, photo, words, translation, tag and tag word only",
    Object.keys(f.cards[0]).sort(), ["name", "photo", "quote_en", "quote_vi", "tag", "tag_word"]);
  const one = (name) => L.publicCard(card({ student_id: "k" }), { today: TODAY, roster: new Map([["jup", new Set(["k"])]]), kids: new Map([["k", { name, photo: null }]]), optedOut: new Set() }).name;
  eq("a Vietnamese full name shows its given name: the last word", one("Nguyễn  Minh Anh "), "Anh");
  eq("a one-word name stays as it is", one("Pip"), "Pip");
  eq("the quote is the child's words, spaces tidied", f.cards[1].quote_en, "Why do penguins live in the cold?");
  eq("a card without a tag word has none", f.cards[1].tag_word, null);
  ok("no id, why, source or timing anywhere in the answer", !/id-|SECRET|card-1|t_start|source/.test(JSON.stringify([...L.lessonFieldsForToday(base({ cards: rows })).values()])));
  eq("a draft is never sent", L.lessonFieldsForToday(base({ cards: [card({ status: "draft" })] })).get("s-jup").cards, undefined);
  eq("a removed card is never sent", L.lessonFieldsForToday(base({ cards: [card({ status: "removed" })] })).get("s-jup").cards, undefined);
  eq("an expired card is never sent", L.lessonFieldsForToday(base({ cards: [card({ show_until: "2026-11-30" })] })).get("s-jup").cards, undefined);
  eq("a card with no show_until is never sent", L.lessonFieldsForToday(base({ cards: [card({ show_until: null })] })).get("s-jup").cards, undefined);
  eq("a card shown until today still shows", L.lessonFieldsForToday(base({ cards: [card({ show_until: TODAY })] })).get("s-jup").cards.length, 1);
  eq("an unknown tag is never sent", L.lessonFieldsForToday(base({ cards: [card({ tag: "best_in_class" })] })).get("s-jup").cards, undefined);
  eq("a card with no words is never sent", L.lessonFieldsForToday(base({ cards: [card({ quote_en: "  ok " })] })).get("s-jup").cards, undefined);
  eq("when the opt-outs cannot be read, no child is shown", L.lessonFieldsForToday(base({ cards: rows, optedOut: null })).get("s-jup").cards, undefined);
  eq("a card of another class does not appear on this lesson", L.lessonFieldsForToday(base({ cards: [card({ class_id: "sky" })] })).get("s-jup").cards, undefined);
  eq("one card per child", L.lessonFieldsForToday(base({ cards: [card({ quote_en: "First sentence here." }), card({ quote_en: "Second sentence here." })] })).get("s-jup").cards.length, 1);
  const many = Array.from({ length: 20 }, (_, i) => card({ student_id: `k${i}` }));
  const bigRoster = new Map([["jup", new Set(many.map((c) => c.student_id))]]);
  const bigKids = new Map(many.map((c, i) => [c.student_id, { name: `Kid ${String(i).padStart(2, "0")}`, photo: null }]));
  eq("at most 12 cards a lesson", L.lessonFieldsForToday(base({ cards: many, roster: bigRoster, kids: bigKids })).get("s-jup").cards.length, 12);
}

console.log("=== recap (A) ===");
{
  const plan = { session_id: "s-jup", position: 1, lesson: { lesson: "Read", unit_from: 3, unit_to: 3, vocabulary: ["enormous", "creature", "habitat"],
    words_in_context: ["survive", "protect", "enormous", "extra"], grammar: "Comparatives", big_question: "How do animals survive?" } };
  const r = L.lessonFieldsForToday(base({ plans: [plan] })).get("s-jup").recap;
  eq("lesson name with its unit", r.lesson, "Read (Unit 3)");
  eq("up to 5 words, each once, vocabulary first", r.words, ["enormous", "creature", "habitat", "survive", "protect"]);
  eq("grammar", r.grammar, "Comparatives");
  eq("the ask line is the lesson's big question, with a fixed Vietnamese wrapper", [r.ask_en, r.ask_vi],
    ["How do animals survive?", "Ba mẹ hỏi con bằng tiếng Anh: “How do animals survive?”"]);
  const noQ = L.lessonFieldsForToday(base({ plans: [{ ...plan, lesson: { ...plan.lesson, big_question: "  " } }] })).get("s-jup").recap;
  eq("with no big question the ask is 'What does ... mean?'", [noQ.ask_en, noQ.ask_vi], ["What does 'enormous' mean?", "Ba mẹ hỏi con: “enormous” nghĩa là gì?"]);
  const embedded = L.lessonFieldsForToday(base({ plans: [{ session_id: "s-jup", lesson: [plan.lesson] }] })).get("s-jup").recap;
  eq("an embedded list of one lesson reads the same", embedded.lesson, "Read (Unit 3)");
  eq("no plan: no recap", L.lessonFieldsForToday(base({})).get("s-jup").recap, undefined);
  eq("a plan of another lesson is not used", L.lessonFieldsForToday(base({ plans: [{ ...plan, session_id: "s-sky" }] })).get("s-jup").recap, undefined);
  eq("a plan with nothing to say gives no recap", L.lessonFieldsForToday(base({ plans: [{ session_id: "s-jup", lesson: { vocabulary: [] } }] })).get("s-jup").recap, undefined);
  ok("a recap holds no child's data", !/id-|Demo/.test(JSON.stringify(r)));
}

console.log("=== numbers (C) ===");
{
  const run = { session_id: "s-jup", status: "ready", stats: { children_spoke: 3, english_lines: 11, target_words_used: ["enormous", "habitat"], secret: "SECRET" } };
  const withCard = L.lessonFieldsForToday(base({ cards: [card()], runs: [run] })).get("s-jup");
  eq("numbers ride with an approved card", withCard.numbers, { children_spoke: 3, english_lines: 11, words_count: 2, words: ["enormous", "habitat"] });
  const ten = Array.from({ length: 10 }, (_, i) => `word${i}`);
  const tenN = L.lessonFieldsForToday(base({ cards: [card()], runs: [{ ...run, stats: { ...run.stats, target_words_used: ten } }] })).get("s-jup").numbers;
  eq("the real count of words is sent, and only the chips are capped at six", [tenN.words_count, tenN.words.length], [10, 6]);
  ok("only the class-level figures are copied", !/SECRET/.test(JSON.stringify(withCard)));
  eq("no approved card shown: no numbers", L.lessonFieldsForToday(base({ cards: [card({ status: "draft" })], runs: [run] })).get("s-jup").numbers, undefined);
  eq("a card that was dropped (opted out) does not make numbers", L.lessonFieldsForToday(base({ cards: [card({ student_id: ids.cat })], runs: [run] })).get("s-jup").numbers, undefined);
  eq("a run that is not ready: no numbers", L.lessonFieldsForToday(base({ cards: [card()], runs: [{ ...run, status: "judging" }] })).get("s-jup").numbers, undefined);
  eq("no run: no numbers", L.lessonFieldsForToday(base({ cards: [card()] })).get("s-jup").numbers, undefined);
  eq("junk figures are refused", L.lessonFieldsForToday(base({ cards: [card()], runs: [{ ...run, stats: { children_spoke: "3", english_lines: -4 } }] })).get("s-jup").numbers, undefined);
}

console.log("=== stars (D) ===");
{
  const pts = (over) => ({ session_id: "s-jup", student_id: ids.ann, points: 3, type: "participation", notes: "SECRET-NOTE", ...over });
  const input = base({
    points: [pts(), pts({ student_id: ids.ben, points: 2, type: "homework" }), pts({ student_id: ids.cat, points: 5 }), pts({ student_id: ids.dan, points: 1 }),
      pts({ points: -1, type: "correction" }), pts({ session_id: "s-sky", student_id: ids.ann, points: 9 }), pts({ points: 2, type: "participation" })],
    // a skill score is never read: a low mark must not read as praise
    skills: [{ session_id: "s-jup", student_id: ids.ben, skill: "focus", score: 1 }],
  });
  const st = L.lessonFieldsForToday(input).get("s-jup").stars;
  eq("net points of the lesson (deductions included); opted-out and departed children dropped; another lesson's points not counted",
    st.map((k) => [k.name, k.points]), [["Demo Ann", 4], ["Demo Ben", 2]]);
  eq("labelled by the kind of award", st.map((k) => k.skills.map((x) => x.en)), [["Class participation"], ["Homework"]]);
  ok("a skill score never labels a star", !/Focus/.test(JSON.stringify(st)));
  eq("stars keep the full name, as the points scenes do", st[0].name, "Demo Ann");
  eq("a child whose net is 0 or below is not listed", L.lessonFieldsForToday({ ...input, points: [pts({ points: 3 }), pts({ points: -3, type: "correction" }), pts({ student_id: ids.ben, points: 2, type: "homework" }), pts({ student_id: ids.ben, points: -5, type: "correction" })] })
    .get("s-jup").stars, undefined);
  eq("a correction does not label, but its deduction counts", L.lessonFieldsForToday({ ...input, points: [pts({ points: 5 }), pts({ points: -2, type: "correction" })] }).get("s-jup").stars.map((k) => [k.points, k.skills.map((x) => x.en)]), [[3, ["Class participation"]]]);
  ok("the notes and the scores never leave", !/SECRET|score|notes/.test(JSON.stringify(st)));
  eq("a star is a name, photo, points and labels only", Object.keys(st[0]).sort(), ["name", "photo", "points", "skills"]);
  eq("when opt-outs cannot be read, no stars", L.lessonFieldsForToday({ ...input, optedOut: null }).get("s-jup").stars, undefined);
  const order = L.lessonFieldsForToday({ ...input, points: [pts({ student_id: ids.ben, points: 9, type: "homework" }), pts({ points: 1 })] }).get("s-jup").stars.map((k) => k.name);
  eq("alphabetical, never ranked by points", order, ["Demo Ann", "Demo Ben"]);
}

console.log("=== arrive mode: last lesson ===");
{
  const old = (id, date, start, cls = "jup") => ({ id, class_id: cls, date, start_time: start });
  const input = base({
    otherSessions: [old("s-old1", "2026-11-26", "17:10:00"), old("s-old2", "2026-11-29", "17:10:00"), old("s-sky-old", "2026-11-28", "18:45:00", "sky"),
      old("s-jup-later", "2026-12-03", "17:10:00")],
    cards: [card({ session_id: "s-old1", student_id: ids.ann, quote_en: "Old sentence from the 26th." }),
      card({ session_id: "s-old2", student_id: ids.ben, quote_en: "Newer sentence from the 29th." }),
      card({ session_id: "s-sky-old", class_id: "sky", student_id: ids.eve, quote_en: "Sky sentence here." }),
      card({ session_id: "s-jup-later", student_id: ids.ann, quote_en: "From a later lesson." })],
  });
  const m = L.lessonFieldsForToday(input);
  eq("the class's most recent earlier lesson", [m.get("s-jup").last.lesson_date, m.get("s-jup").last.cards.map((c) => c.quote_en)], ["2026-11-29", ["Newer sentence from the 29th."]]);
  eq("another class's lesson is not used", m.get("s-sky").last.cards.map((c) => c.quote_en), ["Sky sentence here."]);
  ok("a later lesson is never 'the last lesson'", !JSON.stringify(m.get("s-jup")).includes("later lesson"));
  // when the newest earlier lesson has nothing the screen may show, the one before it is used
  const input2 = { ...input, optedOut: new Set([ids.ben, ids.cat]) };
  eq("an earlier lesson whose cards are all dropped is skipped", L.lessonFieldsForToday(input2).get("s-jup").last.cards.map((c) => c.quote_en), ["Old sentence from the 26th."]);
  eq("an earlier lesson's expired cards are not shown", L.lessonFieldsForToday({ ...input, cards: input.cards.map((c) => ({ ...c, show_until: "2026-11-30" })) }).get("s-jup").last, undefined);
  eq("the lesson's own cards are never its 'last lesson'", L.lessonFieldsForToday(base({ cards: [card()] })).get("s-jup").last, undefined);
  // two lessons the same day: the earlier one is the later one's last lesson
  const twice = L.lessonFieldsForToday(base({
    sessions: [{ id: "a", class_id: "jup", date: TODAY, start_time: "09:00:00" }, { id: "b", class_id: "jup", date: TODAY, start_time: "17:10:00" }],
    cards: [card({ session_id: "a", quote_en: "Morning sentence here." })] }));
  eq("same day: the 17:10 lesson looks back to the 09:00 one", twice.get("b").last.cards.map((c) => c.quote_en), ["Morning sentence here."]);
  eq("and the 09:00 lesson has no last lesson", twice.get("a").last, undefined);
  ok("a session with no data carries no fields", Object.keys(L.lessonFieldsForToday(base({})).get("s-sky")).length === 0);
}

// ------------------------------------------------------------------------------------------------ the real feed
console.log("=== reception-feed (the real function, a fake database) ===");

const TOKEN = "ab".repeat(24);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const kid = (id, name) => ({ id, full_name: name, avatar_url: null, is_active: true, family_id: `fam-${id}` });
const enr = (sid, cls, name) => ({ student_id: sid, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null, students: kid(sid, name) });

function world(over = {}) {
  const w = {
    tables: {
      reception_settings: [{ id: true, display_token: TOKEN, scene_seconds: 14, sections: { lesson_highlights: true }, feedback_url: null, zalo_url: null, google_review_url: null }],
      classes: [{ id: "cJ", name: "Jupiter", curriculum: "Reach Higher", age_range: "8-9", description: "", max_students: 12, is_active: true },
        { id: "cS", name: "SKY 1", curriculum: "Oxford", age_range: "10-11", description: "", max_students: 12, is_active: true }],
      enrollments: [enr("ann", "cJ", "Demo Ann"), enr("ben", "cJ", "Demo Ben"), enr("cat", "cJ", "Demo Cat"), enr("eve", "cS", "Demo Eve")],
      student_points: [], monthly_leaders: [], reception_items: [], reception_feedback: [], homework_submissions: [], attendance: [], class_highlights: [],
      sessions: [
        { id: "sJ", class_id: "cJ", date: today, start_time: "17:10:00", end_time: "18:40:00", status: "Scheduled" },
        { id: "sS", class_id: "cS", date: today, start_time: "18:45:00", end_time: "20:15:00", status: "Scheduled" },
        { id: "sJold", class_id: "cJ", date: addDays(today, -3), start_time: "17:10:00", end_time: "18:40:00", status: "Held" },
        { id: "sSold", class_id: "cS", date: addDays(today, -2), start_time: "18:45:00", end_time: "20:15:00", status: "Held" },
      ],
      students: [{ id: "ann", reception_video_opt_out: false }, { id: "ben", reception_video_opt_out: false }, { id: "cat", reception_video_opt_out: true },
        { id: "dan", reception_video_opt_out: false }, { id: "eve", reception_video_opt_out: false }],
      lesson_highlight_cards: [
        c("sJ", "cJ", "ann", "The giraffe is enormous.", "target_word", "enormous"),
        c("sJ", "cJ", "ben", "Why do penguins live in the cold?", "question", null),
        c("sJ", "cJ", "cat", "I like the big tree.", "full_sentence", null),                 // family said no
        c("sJ", "cJ", "dan", "My dog is very funny.", "full_sentence", null),                 // left the class
        c("sJ", "cJ", "eve", "A draft nobody approved.", "own_idea", null, { status: "draft" }),
        c("sJold", "cJ", "ann", "Last time I drew a lion.", "own_idea", null),
        c("sSold", "cS", "eve", "My favourite season is summer.", "full_sentence", null),
      ],
      lesson_highlight_runs: [{ session_id: "sJ", status: "ready", stats: { children_spoke: 3, english_lines: 11, target_words_used: ["enormous"] } }],
      session_lesson_plans: [{ session_id: "sJ", position: 1, lesson: { lesson: "Read", unit_from: 3, unit_to: 3, vocabulary: ["enormous", "creature"],
        words_in_context: ["habitat"], grammar: "Comparatives", big_question: "How do animals survive?" } }],
      point_transactions: [
        { session_id: "sJ", student_id: "ann", points: 3, type: "participation", notes: "SECRET-NOTE-ann", homework_title: "SECRET-HW" },
        { session_id: "sJ", student_id: "cat", points: 4, type: "participation", notes: "SECRET-NOTE-cat" },
        { session_id: "sJ", student_id: "ann", points: -1, type: "correction", notes: "SECRET-NOTE-ann2" },
        { session_id: "sJ", student_id: "ben", points: -2, type: "correction", notes: "SECRET-NOTE-ben" },
      ],
      skill_assessments: [{ session_id: "sJ", student_id: "ann", skill: "speaking", score: 4, teacher_comment: "SECRET-COMMENT" }],
    },
    queries: [], sloppy: false, ...over,
  };
  return w;
  function c(session_id, class_id, student_id, quote_en, tag, tag_word, extra = {}) {
    return { id: `row-${session_id}-${student_id}`, session_id, class_id, student_id, quote_en, quote_vi: "Dịch " + quote_en, tag, tag_word, status: "approved",
      show_until: addDays(today, 5), why: { evidence: "SECRET-WHY" }, source: "tap", t_start_ms: 10, t_end_ms: 20, decided_by: "SECRET-USER", ...extra };
  }
}

let W = null;
const MISSING = { code: "PGRST205", message: "Could not find the table in the schema cache" };
function project(rows, select) {
  if (!select || select === "*" || /[()*]/.test(select)) return rows;
  const cols = select.split(",").map((x) => x.trim());
  return rows.map((r) => Object.fromEntries(cols.map((k) => [k, r[k]])));
}
function fromTable(name) {
  const q = { select: null, filters: [], head: false };
  const api = {
    select(cols, opts) { q.select = cols; q.head = !!opts?.head; return api; },
    eq(c, v) { if (!(W.sloppy && name === "lesson_highlight_cards" && (c === "status"))) q.filters.push((r) => r[c] === v); return api; },
    neq(c, v) { q.filters.push((r) => r[c] !== v); return api; },
    in(c, a) { q.filters.push((r) => a.includes(r[c])); return api; },
    gte(c, v) { if (!(W.sloppy && name === "lesson_highlight_cards")) q.filters.push((r) => r[c] != null && r[c] >= v); return api; },
    gt(c, v) { q.filters.push((r) => r[c] != null && r[c] > v); return api; },
    lte(c, v) { q.filters.push((r) => r[c] != null && r[c] <= v); return api; },
    lt(c, v) { q.filters.push((r) => r[c] != null && r[c] < v); return api; },
    or() { return api; }, not() { return api; }, order() { return api; }, limit() { return api; }, update() { return api; },
    maybeSingle() { q.single = true; return api; },
    then(res, rej) {
      W.queries.push({ table: name, select: q.select });
      const rows = W.tables[name];
      let out;
      if (rows === undefined || (W.missing && W.missing.includes(name))) out = { data: null, error: MISSING, count: null };
      else if (W.failing && W.failing.includes(name)) out = { data: null, error: { code: "XX000", message: "boom" }, count: null };
      else {
        const hit = rows.filter((r) => q.filters.every((f) => f(r)));
        out = { data: q.head ? null : q.single ? (project(hit, q.select)[0] ?? null) : project(hit, q.select), error: null, count: hit.length };
      }
      return Promise.resolve(out).then(res, rej);
    },
  };
  return api;
}
globalThis.__fakeCreateClient = () => ({ from: fromTable, rpc: async () => ({ data: null, error: { message: "no leaderboard" } }) });
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
const bundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/reception-feed/index.ts")],
  bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
  plugins: [{
    name: "remote-imports",
    setup(b) {
      b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ loader: "js",
        contents: /supabase-js/.test(a.path) ? "export const createClient = (...a) => globalThis.__fakeCreateClient(...a);"
          : "export default { toString: async () => '<svg/>' };" }));
    },
  }],
});
const bundlePath = join(tmp, "reception-feed.mjs");
writeFileSync(bundlePath, bundled.outputFiles[0].text);
await import(pathToFileURL(bundlePath).href);
ok("the feed registered its handler", typeof handler === "function");

const realErr = console.error, realWarn = console.warn;
async function feed(body = { token: TOKEN }) {
  console.error = () => {}; console.warn = () => {};
  try {
    const res = await handler(new Request("https://example.supabase.co/functions/v1/reception-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  } finally { console.error = realErr; console.warn = realWarn; }
}
const sess = (r, name) => r.body.today_sessions.find((s) => s.class_name === name);
const OLD_KEYS = ["class_name", "end", "highlight_ids", "start"];

{
  W = world(); // section on, all data
  const r = await feed();
  eq("a wrong token is refused", (await feed({ token: "cd".repeat(24) })).status, 401);
  eq("no token is refused", (await feed({})).status, 401);
  eq("the feed answers", r.status, 200);
  const j = sess(r, "Jupiter");
  eq("Jupiter's recap", [j.recap.lesson, j.recap.words, j.recap.grammar, j.recap.ask_en], ["Read (Unit 3)", ["enormous", "creature", "habitat"], "Comparatives", "How do animals survive?"]);
  eq("Jupiter's cards: approved, still enrolled, not opted out (given names)", j.cards.map((c) => c.name), ["Ann", "Ben"]);
  eq("Jupiter's numbers", j.numbers, { children_spoke: 3, english_lines: 11, words_count: 1, words: ["enormous"] });
  eq("Jupiter's stars: net of the deduction; Cat (family said no) is dropped; Ben (net below 0) is not listed", j.stars.map((s) => [s.name, s.points, s.skills.map((k) => k.en)]), [["Demo Ann", 2, ["Class participation"]]]);
  eq("Jupiter's last lesson is not shown to itself except as earlier cards", [j.last.lesson_date, j.last.cards.map((c) => c.quote_en)], [addDays(today, -3), ["Last time I drew a lion."]]);
  const s = sess(r, "SKY 1");
  eq("SKY 1 has no cards today but shows its last lesson", [s.cards, s.last.cards.map((c) => c.quote_en)], [undefined, ["My favourite season is summer."]]);
  const all = JSON.stringify(r.body);
  ok("no why, note, comment or user id anywhere in the answer", !/SECRET|teacher_comment|decided_by|homework_title/.test(all), (all.match(/SECRET[\w-]*/) || [""])[0]);
  ok("no score key in any lesson's fields", !/"score"|_score/.test(JSON.stringify(r.body.today_sessions)));
  ok("no session or card id leaves", !/"sJ"|"sS"|row-s|"session_id"|"student_id"/.test(JSON.stringify(r.body.today_sessions)));
  ok("no child id in the lesson fields", !/"ann"|"ben"|"cat"|"eve"|"dan"/.test(JSON.stringify(r.body.today_sessions)));
  ok("the opted-out child's words and the departed child's words are not in the answer", !/big tree|very funny/.test(all));
  ok("the draft is not in the answer", !/nobody approved/.test(all));
  const cardQ = W.queries.find((q) => q.table === "lesson_highlight_cards");
  ok("the cards are read without `why`", cardQ && !/\bwhy\b/.test(cardQ.select) && !/decided_by/.test(cardQ.select), cardQ?.select);
  const ptsQ = W.queries.find((q) => q.table === "point_transactions");
  ok("points are read without `notes`", ptsQ && !/notes|homework_title/.test(ptsQ.select), ptsQ?.select);
  ok("skill scores are not read at all", !W.queries.some((q) => q.table === "skill_assessments"));
}
{
  W = world({ sloppy: true }); // the database's own status / expiry filters are not trusted
  W.tables.lesson_highlight_cards.push({ ...W.tables.lesson_highlight_cards[0], student_id: "ben", session_id: "sJ", status: "removed", quote_en: "A removed sentence here." },
    { ...W.tables.lesson_highlight_cards[0], student_id: "eve", class_id: "cJ", session_id: "sJ", show_until: addDays(today, -1), quote_en: "An expired sentence here." });
  const r = await feed();
  const all = JSON.stringify(r.body);
  ok("a draft, a removed and an expired card are dropped by the feed itself", !/nobody approved|removed sentence|expired sentence/.test(all));
  eq("and the good cards remain", sess(r, "Jupiter").cards.map((c) => c.name), ["Ann", "Ben"]);
}
{
  W = world({ missing: ["students"] }); // the opt-outs cannot be read
  const r = await feed();
  const j = sess(r, "Jupiter");
  eq("when the opt-out list cannot be read no child's card or star is shown", [j.cards, j.stars, j.numbers, sess(r, "SKY 1").last], [undefined, undefined, undefined, undefined]);
  eq("the lesson's recap, which names no child, still is", j.recap.lesson, "Read (Unit 3)");
}
{
  W = world();
  W.tables.sessions = W.tables.sessions.map((s) => s.id === "sJ" ? { ...s, status: "Canceled" } : s);
  const r = await feed();
  eq("a cancelled lesson is not in today's list (as before)", r.body.today_sessions.map((x) => x.class_name), ["SKY 1"]);
}
{
  W = world({ missing: ["lesson_highlight_cards", "lesson_highlight_runs"] }); // the migration is not pasted yet
  const r = await feed();
  eq("the answer is 200", r.status, 200);
  const j = sess(r, "Jupiter");
  eq("no cards, numbers or last lesson without the tables", [j.cards, j.numbers, j.last], [undefined, undefined, undefined]);
  eq("the recap and the stars use older tables and still work", [!!j.recap, !!j.stars], [true, true]);
}
{
  W = world({ failing: ["lesson_highlight_cards"] }); // a broken read is no cards, not a broken screen
  eq("a failing card read does not break the feed", (await feed()).status, 200);
}
{
  W = world();
  W.tables.reception_settings[0].sections = { welcome: true }; // the section was never switched on
  const r = await feed();
  eq("section off (never set): today's answer, with the old keys only", r.body.today_sessions.map((s) => Object.keys(s).sort()), [OLD_KEYS, OLD_KEYS]);
  ok("and none of the new tables were read", !W.queries.some((q) => /lesson_highlight|session_lesson_plans|point_transactions|skill_assessments/.test(q.table)));
  W = world();
  W.tables.reception_settings[0].sections = { lesson_highlights: false };
  eq("a different key (plural, wrong) does not switch it on", Object.keys(sess(await feed(), "Jupiter")).sort(), OLD_KEYS);
  W = world();
  W.tables.reception_settings[0].sections = { lesson_highlight: "yes" };
  eq("a value that is not exactly true does not switch it on", Object.keys(sess(await feed(), "Jupiter")).sort(), OLD_KEYS);
}

// ------------------------------------------------------------------------------------------------ the TV and the admin screen
console.log("=== the TV files and the admin screen ===");
const appJs = read("public/reception-tv/app.js");
let es5 = null;
for (const f of ["app.js", "demo-feed.js"]) { try { acorn.parse(read(`public/reception-tv/${f}`), { ecmaVersion: 5 }); } catch (e) { es5 = `${f}: ${e.message}`; break; } }
ok("app.js and demo-feed.js are ES5", es5 === null, es5 ?? "");
ok("the section is opt-in on the TV (exactly true)", /sections\.lesson_highlights === true/.test(appJs));
ok("the TV builds the lesson scenes only when the section is on", /var ls = lhOn\(\) \? lessonOf\(f, c\) : null/.test(appJs));
ok("pick-up scenes: recap, cards, numbers, stars", /Today we learned/.test(appJs) && /Star sentences/.test(appJs) && /Our class today/.test(appJs) && /Stars of the lesson/.test(appJs));
ok("drop-off scenes: 'Last lesson in X' / 'Buổi trước lớp X'", /"Last lesson in " \+ c\.class_name, "Buổi trước lớp " \+ c\.class_name/.test(appJs));
ok("the number cards do not touch", /\.lh-nums \.bignum \{ margin: 0 16px/.test(read("public/reception-tv/styles.css")) && /bignums lh-nums/.test(appJs));
ok("the TV shows the real word count", /n\.words_count/.test(appJs));
ok("the tag sits beside a truncating name, not inside it", /class="lh-nm"/.test(appJs) && /\.lh-nm \{[^}]*text-overflow: ellipsis/.test(read("public/reception-tv/styles.css")) && /\.lh-tag \{[^}]*flex-shrink: 0/.test(read("public/reception-tv/styles.css")));
ok("a quote is cut at three lines", /-webkit-line-clamp: 3/.test(read("public/reception-tv/styles.css")) && /max-height:" \+ line \* 3/.test(appJs));

// run the TV's own sizing and grouping in Node: pull the pure helpers out of app.js
{
  // \r?: a Windows checkout (core.autocrlf) has CRLF line ends.
  const grab = (name) => { const m = appJs.match(new RegExp(`  function ${name}\\([\\s\\S]*?\\r?\\n  }\\r?\\n`)); return m ? m[0] : ""; };
  const box = {};
  vm.runInNewContext(`${grab("quoteSize")}\n${grab("groupsOf")}\nresult = { quoteSize: quoteSize, groupsOf: groupsOf };`, box);
  const { quoteSize, groupsOf } = box.result;
  const sizes = [[10, 1], [70, 3], [120, 3], [170, 3], [220, 3], [220, 1]].map(([len, n]) => quoteSize(len, n));
  ok("a card alone gets the largest type, two the next, three the least", quoteSize(100, 1) > quoteSize(100, 2) && quoteSize(100, 2) > quoteSize(100, 3), [1, 2, 3].map((n) => quoteSize(100, n)).join(","));
  ok("type shrinks as a quote lengthens", sizes[1] > sizes[2] && sizes[2] > sizes[3] && sizes[3] > sizes[4], sizes.join(","));
  // Three lines of the text column (1792 px less the photo and margins) of Playfair italic, about 0.55 em a character
  const width = { 1: 1522, 2: 1542, 3: 1500 };
  ok("the longest quote fits in three lines at TV size, whatever the number of cards",
    [1, 2, 3].every((n) => [70, 120, 170, 220].every((len) => len * 0.55 * quoteSize(len, n) <= 3 * width[n])),
    [1, 2, 3].map((n) => quoteSize(220, n)).join(","));
  eq("2-3 cards a scene", [1, 2, 3, 4, 5, 6].map((n) => groupsOf(Array.from({ length: n }, (_, i) => i)).map((g) => g.length)),
    [[1], [2], [3], [2, 2], [3, 2], [3, 3]]);
}
// the TV's whole feed -> scenes path, in a fake page
{
  const demo = {}; vm.runInNewContext(read("public/reception-tv/demo-feed.js"), { window: demo });
  const feedJson = demo.HEC_DEMO_FEED;
  ok("the demo feed carries made-up lesson cards and no ids", feedJson.today_sessions[0].cards.length >= 3 && !/"(student_id|session_id|why|notes)"/.test(JSON.stringify(feedJson.today_sessions)));
  ok("the demo feed switches the section on", feedJson.settings.sections.lesson_highlights === true);
}
const tab = read("src/components/admin/tabs/ReceptionTab.tsx");
ok("Admin > Reception > Screen lists 'Lesson highlights at pick-up' and it starts off", /key: "lesson_highlights", label: "Lesson highlights at pick-up", optIn: true/.test(tab) && /!s\.optIn/.test(tab) && /s\.optIn \? f\.sections\[s\.key\] === true/.test(tab));
const review = read("src/components/admin/reception/HighlightsReview.tsx");
ok("the admin list removes a card through lesson_highlights_decide", /lesson_highlights_decide/.test(review) && /p_remove: \[c\.id\]/.test(review) && /p_approve: \[\]/.test(review));
ok("the admin list marks cards the feed would not show, and refreshes with the page", /Not shown: \{c\.hidden\}/.test(review) && /reception_video_opt_out/.test(review) && /queryKey: \["hl-lesson-cards"\] \}\); \};/.test(review));
ok("the admin list shows approved cards still within show_until", /\.eq\("status", "approved"\)\.gte\("show_until"/.test(review));
const feedSrc = read("supabase/functions/reception-feed/index.ts");
ok("the feed switches on the section only when exactly true", /settings\.sections\?\.lesson_highlights === true/.test(feedSrc));
ok("the lib imports nothing", !/^\s*import\s/m.test(read("supabase/functions/_lib/reception-lesson-cards.ts")));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
