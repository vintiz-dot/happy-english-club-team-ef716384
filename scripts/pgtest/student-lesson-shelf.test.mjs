// Lesson slides on the student Resources page (owner, 5 Dec 2026): src/lib/lessonDecks/studentShelf.ts,
// src/components/student/lessonSlides/LessonSlidesShelf.tsx and 20261205131000_student_class_deck_now.sql.
//
// What it holds: each class's book label finds its units, in unit order, and nothing for a book with no decks;
// Sun Class lists a debate topic for every lesson of Year 1, each lesson with a deck pointing at that deck's own
// debate slide and motion; what the viewer renders (the student copy, as the screen builds it) carries no teacher
// note, no listening script and no answer; and the function returns the deck only for a child the caller may see,
// in a class the child is enrolled in now.
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const STUBS = {
  "@/lib/hecDocs": "export const tryMakeDocument = async () => null; export const downloadBlob = () => {};",
  "@/integrations/supabase/client": "export const supabase = {};",
};
const alias = { name: "alias", setup(b) {
  b.onResolve({ filter: /^@\/(lib\/hecDocs|integrations\/supabase\/client)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUBS[a.path], loader: "js" }));
  b.onResolve({ filter: /^@\// }, (a) => {
    const base = resolve(repo, "src", a.path.slice(2));
    for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
      try { if (statSync(base + ext).isFile()) return { path: base + ext }; } catch {}
    }
    return { path: base };
  });
} };
let n = 0;
async function load(entry) {
  const out = resolve(repo, "node_modules", ".cache", "lesson-decks", `shelf-${n++}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, entry)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", plugins: [alias], jsx: "automatic", packages: "external" });
  return import(pathToFileURL(out).href);
}

const S = await load("src/lib/lessonDecks/studentShelf.ts");
const V = await load("src/lib/lessonDecks/views.ts");
const A = await load("src/lib/lessonDecks/audience.ts");
const N = await load("src/lib/lessonDecks/names.ts");
const SV = await load("src/components/lessonDecks/SlideView.tsx");
const { UNITS } = await load("src/content/lessonDecks/index.ts");
const { LESSONS, TERMS } = await load("src/content/lessonDecks/hec-ielts/programme.ts");

console.log("which units a class sees");
const shelf = (label) => S.shelfUnits(UNITS, V.classBook(label));
for (const [label, min] of [
  ["Oxford Discover 2nd edition, Level 1", 18], ["Oxford Discover 2nd edition, Level 2", 18], ["Oxford Discover 2nd edition, Level 3", 18],
  ["Reach Higher, Level 3", 8], ["HEC IELTS Speaking & Listening, Year 1", 4],
]) {
  const us = shelf(label);
  ok(`${label}: ${us.length} units`, us.length >= min);
  ok(`${label}: in unit order`, us.every((u, i) => i === 0 || us[i - 1].unit < u.unit));
  ok(`${label}: only its own book`, us.every((u) => u.curriculum === V.classBook(label).curriculum && u.level === V.classBook(label).level));
}
eq("a book with no decks (Look 1)", shelf("Look 1").length, 0);
eq("no label", shelf(null).length, 0);
const sky = shelf("Oxford Discover 2nd edition, Level 3");
eq("findDeck locates SKY 1's deck", S.findDeck(sky, "od2e-l3-u12-l2"), { unit: sky.findIndex((u) => u.unit === 12), deck: 1 });
eq("findDeck: unknown id", S.findDeck(sky, "nope"), null);

console.log("Sun Class debate topics");
const sun = shelf("HEC IELTS Speaking & Listening, Year 1");
const topics = S.debateTopics(LESSONS, TERMS, sun, 1);
const year1 = LESSONS.filter((l) => l.year === 1).length;
eq("one topic per Year 1 lesson", topics.length, year1);
ok("in lesson order", topics.every((t, i) => t.n === i + 1));
ok("every lesson has a motion", topics.every((t) => t.motion), topics.filter((t) => !t.motion).map((t) => t.n).join(","));
const decked = topics.filter((t) => t.deckId);
eq("every Year 1 lesson with a deck is linked", decked.length, sun.reduce((a, u) => a + u.decks.length, 0));
for (const t of decked) {
  const deck = sun.flatMap((u) => u.decks).find((d) => d.id === t.deckId);
  const slide = deck?.slides[t.slide];
  if (!(slide?.kind === "debate" && slide.motion === t.motion)) { ok(`lesson ${t.n} points at its deck's debate`, false, `${t.deckId} ${t.slide}`); }
}
ok("each linked topic is its deck's own debate slide and motion", true);
// Owner, 5 Dec 2026: "make sure no two lessons have the same motion" (both years of the pacing guide).
const motions = LESSONS.map((l) => (l.motion ?? "").trim().toLowerCase()).filter((m) => m && !/^chosen by|^no debate/.test(m));
const dupes = motions.filter((m, i) => motions.indexOf(m) !== i);
eq("no two lessons share a motion (all 100)", dupes, []);
const t2l1 = topics.find((t) => t.deckId === "hec-ielts-y1-t2-l1");
eq("term 2 lesson 1 is programme lesson 13", t2l1?.n, TERMS.find((x) => x.term === 2).from);

console.log("what the viewer shows is the student copy");
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
let notes = 0, scripts = 0, answers = 0, rendered = 0;
for (const u of UNITS.filter((x) => ["hec-ielts-sl", "reach-higher"].includes(x.curriculum) || (x.level === 3 && x.unit === 12))) {
  const su = A.studentUnit(u);
  for (const d of u.decks) {
    const sd = A.studentDeck(d);
    const html = sd.slides.map((s, i) => {
      const slide = N.castSlide(s, [], `${sd.id}:${i}`).slide;
      return renderToStaticMarkup(createElement(SV.SlideContext.Provider, { value: { unit: su, deck: sd, audience: "student" } }, createElement(SV.SlideView, { slide })));
    }).join(" ");
    const t = text(html);
    rendered++;
    for (const s of d.slides) {
      if (s.teacherNote && s.teacherNote.length >= 20 && t.includes(s.teacherNote)) notes++;
      if (s.kind === "listening") for (const l of s.script) if (l.text?.length >= 30 && t.includes(l.text)) scripts++;
      // An answer can also be printed as an option ("B. ..."), so the data is checked, not the page text.
      if (s.kind === "exam") answers += sd.slides.filter((x) => x.kind === "exam").flatMap((x) => x.items).filter((i) => i.answer || i.why).length;
    }
  }
}
ok(`rendered ${rendered} decks as students see them`, rendered > 50);
eq("no teacher note", notes, 0);
eq("no listening script line", scripts, 0);
eq("no exam answer or explanation in the data shown", answers, 0);

console.log("student_class_deck_now");
const MIG = process.argv.slice(2).find((f) => f.includes("student_class_deck_now")) ?? resolve(repo, "supabase/migrations/20261205131000_student_class_deck_now.sql");
const db = new PGlite();
await db.exec(`
  CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  CREATE TABLE public.students (id uuid PRIMARY KEY, linked_user_id uuid);
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS
    $$ SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.linked_user_id = user_id) $$;
  CREATE TABLE public.classes (id uuid PRIMARY KEY);
  CREATE TABLE public.enrollments (student_id uuid, class_id uuid, start_date date, end_date date);
  CREATE TABLE public.class_deck_state (class_id uuid PRIMARY KEY, deck_id text, interests jsonb DEFAULT '{}'::jsonb);
`);
const SQL = readFileSync(MIG, "utf8");
await db.exec(SQL);
let again = null; try { await db.exec(SQL); } catch (e) { again = e.message; }
ok("applies, and applies a second time", again === null, again ?? "");
const U = (k) => `${String(k).repeat(8)}-0000-4000-8000-000000000000`;
const KID = U(1), KID_LOGIN = U(2), OTHER_LOGIN = U(3), SUN = U(4), SKY = U(5), OLD = U(6), OTHER_KID = U(7);
await db.exec(`
  INSERT INTO public.students VALUES ('${KID}', '${KID_LOGIN}'), ('${OTHER_KID}', '${OTHER_LOGIN}');
  INSERT INTO public.classes VALUES ('${SUN}'), ('${SKY}'), ('${OLD}');
  INSERT INTO public.enrollments VALUES ('${KID}', '${SUN}', current_date - 30, NULL), ('${KID}', '${OLD}', current_date - 300, current_date - 10),
    ('${KID}', '${SKY}', current_date + 7, NULL), ('${OTHER_KID}', '${SKY}', current_date - 30, NULL);
  INSERT INTO public.class_deck_state VALUES ('${SUN}', 'hec-ielts-y1-t1-l1'), ('${SKY}', 'od2e-l3-u12-l2'), ('${OLD}', 'od2e-l2-u01-l1');
`);
const as = async (uid, kid) => {
  await db.exec(`SELECT set_config('test.uid', '${uid}', false)`);
  return (await db.query(`SELECT class_id, deck_id FROM public.student_class_deck_now($1) ORDER BY deck_id`, [kid])).rows;
};
eq("the child: only the class enrolled in now", await as(KID_LOGIN, KID), [{ class_id: SUN, deck_id: "hec-ielts-y1-t1-l1" }]);
eq("another family's login: nothing", await as(OTHER_LOGIN, KID), []);
eq("the other child: their own class", await as(OTHER_LOGIN, OTHER_KID), [{ class_id: SKY, deck_id: "od2e-l3-u12-l2" }]);
const cols = (await db.query(`SELECT string_agg(parameter_name, ',') AS c FROM information_schema.parameters WHERE specific_name LIKE 'student_class_deck_now%' AND parameter_mode = 'OUT'`)).rows[0]?.c;
eq("returns only the class and the deck", cols, "class_id,deck_id");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
