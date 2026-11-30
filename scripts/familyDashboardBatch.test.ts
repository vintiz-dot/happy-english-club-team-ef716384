// The family home's reads (src/pages/FamilyDashboard.tsx, the fetchChildren region).
//
// A3.3: the batched read must return exactly what the per-child read returns. Until Aurelia FAM-HOME round 2 the
// "before" was the original queryFn at commit 6f0af6e; that original filtered `attendance` on a `date` column the
// table does not have, and this test's fake gave attendance rows a `date`, so the failure was never seen. The fake
// rows now have the REAL shape (types.ts `attendance`: no date; the lesson's date and status come embedded through
// `sessions!inner(date, status)`), and:
//   - batched == per-child, byte for byte, symbol-carried extras included;
//   - the fields the register fix did not touch (names, avatars, points) still equal the original's;
//   - the learning profile (an AI summary families may not read) is no longer requested (round 3): cefr and journey
//     leave fetchChildren as null (withApprovedLevels sets the approved level);
//   - only a HELD lesson's mark counts (round 3): a scheduled lesson (today or past, seeded "Present") never does;
//   - the attendance select names only real columns (types.ts), so a missing column cannot pass again (round 3);
//   - a failed register read is reported as failed (null on the extras), never as 0 of 0;
//   - a note from a class the child has left, or dated before they joined, is not "the latest lesson".
import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ORIGINAL_REF = "6f0af6e";
const FILE = "src/pages/FamilyDashboard.tsx";
const EXTRA = Symbol.for("hec.family.portraitExtra");
const transpiler = new Bun.Transpiler({ loader: "ts" });

function compile(code: string, param: string): any {
  const js = transpiler.transformSync(`async function __f(${param}: any): Promise<any> {${code}
}`);
  return new Function(`${js}
return __f;`)();
}

function loadBefore(): (supabase: any) => Promise<any> {
  const src = execFileSync("git", ["show", `${ORIGINAL_REF}:${FILE}`], { encoding: "utf8" }).replace(/\r\n/g, "\n");
  const a = src.indexOf("queryFn: async () => {") + "queryFn: async () => {".length;
  const b = src.indexOf("\n    },\n  });\n}\n\nexport default");
  return compile(src.slice(a, b), "supabase");
}

type Region = {
  fetchChildren: (client: any, now?: number) => Promise<any[]>;
  fetchChildrenPerChild: (client: any, kids: any[], since: string, today: string) => Promise<any[]>;
  fetchChildrenBatched: (client: any, kids: any[], since: string, today: string) => Promise<any[] | null>;
  hanoiDay: (now: number, back: number) => string;
};

function loadRegion(): Region {
  const src = readFileSync(FILE, "utf8").replace(/\r\n/g, "\n");
  const a = src.indexOf("// BEGIN fetchChildren");
  const b = src.indexOf("// END fetchChildren");
  const body = src.slice(a, b).replace("export async function fetchChildren", "async function fetchChildren");
  return new Function(`${transpiler.transformSync(body)}
return { fetchChildren, fetchChildrenPerChild, fetchChildrenBatched, hanoiDay };`)();
}

function loadAfter(): (client: any) => Promise<any> {
  const r = loadRegion();
  return (client: any) => r.fetchChildren(client, NOW);
}

type Db = Record<string, any[]>;
let requests: { table: string; filters: string; select: string }[] = [];

/** "sessions.date" reads r.sessions.date, as PostgREST filters an embedded resource. */
const pick = (r: any, c: string) => c.split(".").reduce((o, k) => (o == null ? undefined : o[k]), r);

function fakeClient(db: Db, opts: { errorOn?: string } = {}) {
  class Q {
    f: any[] = []; one = false; lim: number | null = null; ord: any[] = []; sel = "";
    constructor(public t: string) {}
    select(s?: string) { this.sel = String(s ?? ""); return this; }
    eq(c: string, v: any) { this.f.push((r: any) => pick(r, c) === v); return this; }
    neq(c: string, v: any) { this.f.push((r: any) => pick(r, c) !== v); return this; }
    in(c: string, v: any[]) { this.f.push((r: any) => v.includes(pick(r, c))); return this; }
    is(c: string, v: any) { this.f.push((r: any) => (pick(r, c) ?? null) === v); return this; }
    gte(c: string, v: any) { this.f.push((r: any) => pick(r, c) >= v); return this; }
    lte(c: string, v: any) { this.f.push((r: any) => pick(r, c) <= v); return this; }
    order(c: string, o?: any) { this.ord.push([c, o?.ascending !== false]); return this; }
    limit(n: number) { this.lim = n; return this; }
    maybeSingle() { this.one = true; return this; }
    then(res: any, rej: any) {
      return Promise.resolve().then(() => {
        requests.push({ table: this.t, filters: String(this.f.length), select: this.sel });
        if (opts.errorOn === this.t) return { data: null, error: { message: "boom" } };
        // `sessions!inner`: a mark without its lesson is not returned.
        let rows = (db[this.t] || []).filter((r) => (this.t !== "attendance" || r.sessions != null) && this.f.every((p) => p(r)));
        for (const [c, asc] of [...this.ord].reverse())
          rows = [...rows].sort((x, y) => (pick(x, c) < pick(y, c) ? -1 : pick(x, c) > pick(y, c) ? 1 : 0) * (asc ? 1 : -1));
        if (this.lim != null) rows = rows.slice(0, this.lim);
        rows = JSON.parse(JSON.stringify(rows));
        if (this.one) {
          if (rows.length > 1) return { data: null, error: { code: "PGRST116" } }; // real PostgREST
          return { data: rows[0] ?? null, error: null };
        }
        return { data: rows, error: null };
      }).then(res, rej);
    }
  }
  return { from: (t: string) => new Q(t) };
}

// A fixed clock: noon on the Hanoi clock, so the day boundary never moves under a test.
const NOW = Date.parse("2026-11-26T05:00:00Z");
/** A calendar day on the Hanoi clock, `back` days before NOW (negative = in the future). */
const day = (back: number) => new Date(NOW + 7 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);

let sessionSeq = 0;
/**
 * One register mark in the real shape: no date of its own, the lesson embedded. A person made it (`marked_by` set),
 * unless `markedBy` is null: the seeded "Present" nobody made (Aurelia C1 FAM, R4 Minor 3).
 */
function mark(student_id: string, back: number, status: string, sessionStatus = "Held", markedBy: string | null = "teacher-1") {
  const session_id = `sess${++sessionSeq}`;
  return { id: `att${sessionSeq}`, session_id, student_id, status, notes: null, marked_at: null, marked_by: markedBy, sessions: { date: day(back), status: sessionStatus } };
}

function family(n: number): Db {
  const db: Db = { students: [], student_learning_profiles: [], student_points: [], attendance: [], enrollments: [], lesson_overviews: [] };
  const names = ["Zed", "Amy", "Bao", "Chi", "Dung", "Em"];
  for (let i = 0; i < n; i++) {
    const id = `s${i}`;
    db.students.push({ id, full_name: names[i], avatar_url: i % 2 ? null : `http://a/${i}`, is_active: true });
    if (i !== 1) db.student_learning_profiles.push({ student_id: id, summary: `journey ${i}`, cefr_estimate: i % 3 ? "A1" : null });
    if (i !== 2) db.student_points.push({ student_id: id, total_points: 10 + i });
    if (i !== 3)
      db.enrollments.push(
        { student_id: id, class_id: i % 2 ? "cB" : "cA", start_date: day(200), end_date: null },
        { student_id: id, class_id: "cA", start_date: day(200), end_date: null },
      );
    for (let d = 0; d < 4; d++) db.attendance.push(mark(id, d * 7, ["Present", "Late", "Absent"][(d + i) % 3]));
  }
  db.students.push({ id: "inactive", full_name: "Gone", avatar_url: null, is_active: false });
  for (let d = 0; d < 6; d++) {
    db.lesson_overviews.push({ class_id: "cA", lesson_date: day(d), title: `A${d}`, summary: `sa${d}`, homework: d % 2 ? null : "hw" });
    db.lesson_overviews.push({ class_id: "cB", lesson_date: day(d + 1), title: `B${d}`, summary: null, homework: null });
  }
  return db;
}

const extraOf = (c: any) => c[EXTRA] as { attendance: { date: string; status: string }[] | null; lessonsFailed: boolean };
/** Everything a child carries, the symbol-key extras included, as one string. */
const full = (out: any[]) => JSON.stringify(out.map((c) => ({ ...c, extra: extraOf(c) })));
const kidsOf = (db: Db) =>
  db.students.filter((s) => s.is_active).sort((a, b) => (a.full_name < b.full_name ? -1 : 1)).map(({ id, full_name, avatar_url }) => ({ id, full_name, avatar_url }));

for (const n of [1, 2, 6]) {
  test(`family of ${n}: batched output is byte-identical to the per-child output`, async () => {
    const db = family(n);
    // the fake must tell children apart or this proof would be vacuous
    const probe = fakeClient(db);
    const one = await (probe as any).from("student_points").eq("student_id", "s0");
    expect(one.data.length).toBe(1);
    expect(JSON.stringify(one.data)).not.toContain("s1");

    const r = loadRegion();
    const since = day(30), today = day(0);
    requests = [];
    const perChild = full(await r.fetchChildrenPerChild(fakeClient(db), kidsOf(db), since, today));
    const nPer = requests.length;
    requests = [];
    const batched = await r.fetchChildrenBatched(fakeClient(db), kidsOf(db), since, today);
    const nBatched = requests.length;
    expect(batched).not.toBeNull();
    expect(full(batched as any[])).toBe(perChild);
    expect(JSON.parse(perChild).length).toBe(n);
    console.log(`family=${n} requests per-child=${nPer} batched=${nBatched} bytes=${perChild.length}`);
    expect(nBatched).toBeLessThanOrEqual(nPer);
    if (n >= 2) expect(nBatched).toBeLessThan(nPer);
    // the register really was read (the fake is not silently empty)
    for (const c of batched as any[]) expect(c.attendance.total).toBeGreaterThan(0);
  });
}

test("fields the register fix did not touch still equal the original read's", async () => {
  const db = family(6);
  const before = await loadBefore()(fakeClient(db));
  requests = [];
  const after = await loadAfter()(fakeClient(db));
  const keep = (c: any) => ({ id: c.id, full_name: c.full_name, avatar_url: c.avatar_url, total_points: c.total_points });
  expect(JSON.stringify(after.map(keep))).toBe(JSON.stringify(before.map(keep)));
  // Round 3: the dead learning-profile request is gone; the fields stay, as null (the original filled them from it)
  expect(requests.some((q) => q.table === "student_learning_profiles")).toBe(false);
  for (const c of after) { expect(c.cefr).toBeNull(); expect(c.journey).toBeNull(); }
  // The original asked attendance for a `date` the rows do not have: on real-shaped rows it saw no marks at all.
  for (const c of before) expect(c.attendance.total).toBe(0);
  for (const c of after) expect(c.attendance.total).toBe(4);
});

test("edge rows: no points (s2), no enrolment (s3) appear in the output; no child carries a profile", async () => {
  const out = JSON.parse(JSON.stringify(await loadAfter()(fakeClient(family(6)))));
  const by = Object.fromEntries(out.map((c: any) => [c.id, c]));
  for (const c of out) { expect(c.cefr).toBeNull(); expect(c.journey).toBeNull(); }
  expect(by.s2.total_points).toBe(0);
  expect(by.s3.lessons).toEqual([]);
});

test("a duplicate points row gives 0 exactly as maybeSingle did (a duplicate profile row is not read at all)", async () => {
  const db = family(2);
  db.student_points.push({ student_id: "s0", total_points: 99 });
  db.student_learning_profiles.push({ student_id: "s0", summary: "dup", cefr_estimate: "B2" });
  const r = loadRegion();
  const perChild = full(await r.fetchChildrenPerChild(fakeClient(db), kidsOf(db), day(30), day(0)));
  const after = await loadAfter()(fakeClient(db));
  expect(full(after)).toBe(perChild);
  expect(after.find((c: any) => c.id === "s0").total_points).toBe(0);
  expect(after.find((c: any) => c.id === "s0").cefr).toBeNull();
});

test("a batched result at the 1000-row cap falls back to the per-child path", async () => {
  const big = family(2);
  for (let i = 0; i < 1000; i++) big.attendance.push(mark("s0", i % 20, "Absent"));
  const r = loadRegion();
  requests = [];
  const perChild = full(await r.fetchChildrenPerChild(fakeClient(big), kidsOf(big), day(30), day(0)));
  const nPer = requests.length;
  requests = [];
  const after = await loadAfter()(fakeClient(big));
  expect(full(after)).toBe(perChild);
  // students + 4 batched + the per-child requests: it fell back
  expect(requests.length).toBeGreaterThan(nPer);
});

test("a failed register read is reported as failed, never as 0 of 0", async () => {
  const db = family(2);
  const after = await loadAfter()(fakeClient(db, { errorOn: "attendance" }));
  expect(after.length).toBe(2);
  for (const c of after) expect(extraOf(c).attendance).toBeNull();
  // the other parts still arrive
  expect(after.find((c: any) => c.id === "s0").lessons.length).toBeGreaterThan(0);
  // and a good read is not null
  const ok = await loadAfter()(fakeClient(db));
  for (const c of ok) expect(Array.isArray(extraOf(c).attendance)).toBe(true);
});

// Round 3: only a HELD lesson's mark counts. Every scheduled lesson carries a seeded "Present" row nobody made, so a
// lesson later today, or a past lesson whose register was never saved, must contribute nothing.
test("only marks of lessons really held count: scheduled (today or past), future and cancelled never do", async () => {
  const db = family(1);
  db.attendance = [
    mark("s0", 3, "Present"), // held, last week: counts, attended
    mark("s0", 0, "Late"), // held today (the register was saved): counts, attended
    mark("s0", 0, "Present", "Scheduled"), // a lesson later today, seeded Present: not counted
    mark("s0", 6, "Present", "Scheduled"), // a past lesson never marked, seeded Present: not counted
    mark("s0", 8, "Absent"), // held, marked Absent: counted as held, not attended
    mark("s0", -2, "Present", "Scheduled"), // the placeholder mark of a lesson not held yet
    mark("s0", -10, "Present"), // a future date, even if (wrongly) Held: outside the window
    mark("s0", 5, "Present", "Canceled"), // a cancelled lesson
    mark("s0", 45, "Present"), // older than the 30-day window
  ];
  for (const path of ["batched", "per-child"] as const) {
    const r = loadRegion();
    const kids = kidsOf(db);
    const out = path === "batched"
      ? (await r.fetchChildrenBatched(fakeClient(db), kids, day(30), day(0))) as any[]
      : await r.fetchChildrenPerChild(fakeClient(db), kids, day(30), day(0));
    expect(out[0].attendance).toEqual({ present: 2, total: 3 });
    expect(extraOf(out[0]).attendance).toEqual([
      { date: day(3), status: "Present" },
      { date: day(0), status: "Late" },
      { date: day(8), status: "Absent" },
    ]);
  }
});

test("a scheduled lesson today does not count; the same lesson once held does", async () => {
  const db = family(1);
  db.attendance = [mark("s0", 0, "Present", "Scheduled")];
  const before = await loadAfter()(fakeClient(db));
  expect(before[0].attendance).toEqual({ present: 0, total: 0 });
  expect(extraOf(before[0]).attendance).toEqual([]);
  db.attendance[0].sessions.status = "Held";
  const after = await loadAfter()(fakeClient(db));
  expect(after[0].attendance).toEqual({ present: 1, total: 1 });
});

// Aurelia C1 FAM (R4 Minor 3): every lesson is seeded with a "Present" row nobody made (marked_by null). Once another
// child's register is saved the lesson is Held, so that seed must not read as "attended"; the portrait counts it apart.
test("a held lesson's untouched seed (Present, marked_by null) is not counted as attended, and is counted on its own", async () => {
  const db = family(1);
  // proven in the room (attendance_apply_evidence / the proof guard): Present, nobody's mark, WITH its note: a mark
  const evidence = { ...mark("s0", 6, "Present", "Held", null), notes: "Auto-marked from evidence: an award in class" };
  db.attendance = [
    mark("s0", 2, "Present"), // a person's Present: counts, attended
    mark("s0", 3, "Present", "Held", null), // the seed nobody touched, on a held lesson: not counted; unmarked 1
    mark("s0", 4, "Absent", "Held", null), // only Present is seeded: an Absent row is a mark (held, not attended)
    evidence, // counts, attended
    mark("s0", 5, "Present", "Scheduled", null), // a scheduled lesson's seed: nothing at all
    mark("s0", 45, "Present", "Held", null), // outside the 30-day window: nothing
  ];
  for (const path of ["batched", "per-child"] as const) {
    const r = loadRegion();
    const kids = kidsOf(db);
    const out = path === "batched"
      ? (await r.fetchChildrenBatched(fakeClient(db), kids, day(30), day(0))) as any[]
      : await r.fetchChildrenPerChild(fakeClient(db), kids, day(30), day(0));
    expect([path, out[0].attendance]).toEqual([path, { present: 2, total: 3 }]);
    expect(extraOf(out[0]).attendance).toEqual([
      { date: day(2), status: "Present" },
      { date: day(4), status: "Absent" },
      { date: day(6), status: "Present" },
    ]);
    expect([path, (out[0][EXTRA] as any).registerUnmarked]).toEqual([path, 1]);
    // the note is read only to tell the two apart: it never leaves fetchChildren
    expect(full(out)).not.toContain("Auto-marked");
  }
  // a failed register read says nothing about seeds either (the register part shows the failure)
  const failed = await loadAfter()(fakeClient(db, { errorOn: "attendance" }));
  expect((failed[0][EXTRA] as any).registerUnmarked).toBe(0);
  // C2 FAM (QA-ENGINEERING-2): the register names marked_by, and no attendance read brings a teacher's note text to
  // the family's browser (the untouched seeds are found by a filter on notes, never by reading it)
  requests = [];
  await loadAfter()(fakeClient(db));
  expect(requests.filter((q) => q.table === "attendance").some((q) => /\bnotes\b/.test(q.select))).toBe(false);
  expect(requests.some((q) => q.table === "attendance" && /\bmarked_by\b/.test(q.select))).toBe(true);
});

test("the latest lesson is never a note from a class the child has left, or from before they joined", async () => {
  const db = family(0);
  db.students.push({ id: "k", full_name: "Kim", avatar_url: null, is_active: true });
  db.enrollments.push(
    { student_id: "k", class_id: "cOld", start_date: day(120), end_date: day(10) }, // left ten days ago
    { student_id: "k", class_id: "cNew", start_date: day(9), end_date: null }, // joined nine days ago
  );
  db.lesson_overviews.push(
    { class_id: "cOld", lesson_date: day(1), title: "old after leaving", summary: null, homework: null },
    { class_id: "cOld", lesson_date: day(2), title: "old after leaving 2", summary: null, homework: null },
    { class_id: "cNew", lesson_date: day(5), title: "new", summary: "s", homework: null },
    { class_id: "cNew", lesson_date: day(15), title: "new before joining", summary: null, homework: null },
  );
  const out = await loadAfter()(fakeClient(db));
  expect(out[0].lessons.map((l: any) => l.title)).toEqual(["new"]);
  // the note keeps its old shape: no class_id leaks into the portrait's data
  expect(Object.keys(out[0].lessons[0]).sort()).toEqual(["homework", "lesson_date", "summary", "title"]);
});

// A failed first lookup of the children must reach the page as an error,
// never as "no children linked"; a real empty answer stays an empty list.
test("a failed students lookup throws; a confirmed empty family returns []", async () => {
  await expect(loadAfter()(fakeClient(family(2), { errorOn: "students" }))).rejects.toThrow();
  const empty = family(0);
  expect(await loadAfter()(fakeClient(empty))).toEqual([]);
});

// Round 3 (R2 Minor 1): the fake ignored the select string, so a column that does not exist (the original bug) could
// pass. Every attendance select must name only columns of types.ts `attendance.Row`, and its one embed must be
// `sessions!inner(...)` with columns of `sessions.Row`.
function rowColumns(table: string): Set<string> {
  const t = readFileSync("src/integrations/supabase/types.ts", "utf8").replace(/\r\n/g, "\n");
  const a = t.indexOf(`\n      ${table}: {\n        Row: {\n`);
  if (a < 0) throw new Error(`types.ts has no ${table}.Row`);
  const start = t.indexOf("Row: {\n", a) + "Row: {\n".length;
  const end = t.indexOf("\n        }", start);
  return new Set(
    t.slice(start, end).split("\n").map((l) => l.trim().split(":")[0].replace("?", "")).filter(Boolean),
  );
}

test("the attendance select names only real columns, with the lesson embedded through sessions!inner", async () => {
  const att = rowColumns("attendance");
  const ses = rowColumns("sessions");
  expect(att.has("date")).toBe(false); // the original bug: attendance has no date
  expect(att.has("status")).toBe(true);
  expect(ses.has("date")).toBe(true);
  for (const errorOn of [undefined, "student_points"]) {
    requests = [];
    // errorOn: a failed batched read forces the per-child path, so both selects are checked
    await loadAfter()(fakeClient(family(2), errorOn ? { errorOn } : {}));
    const sels = requests.filter((q) => q.table === "attendance").map((q) => q.select);
    expect(sels.length).toBeGreaterThan(0);
    for (const sel of sels) {
      const m = sel.match(/^(.*?)sessions!inner\(([^)]*)\)\s*$/);
      expect(m).not.toBeNull();
      const top = m![1].split(",").map((c) => c.trim()).filter(Boolean);
      expect(top.length).toBeGreaterThan(0);
      for (const c of top) expect(att.has(c)).toBe(true);
      for (const c of m![2].split(",").map((x) => x.trim()).filter(Boolean)) expect(ses.has(c)).toBe(true);
    }
  }
});

// Round 3: a family reads a lesson only through an enrolment with NO end date, and a hidden lesson is no error. So
// when the child has an enrolment with an end date reaching into the window (and no open one in that class), the
// portrait is told the register may be short, in both paths; otherwise not.
const shortOf = (c: any) => (c[EXTRA] as { registerMayBeShort: boolean }).registerMayBeShort;
test("the register is flagged as possibly short only when an enrolment with an end date reaches into the window", async () => {
  const cases: { name: string; enr: any[]; want: boolean }[] = [
    { name: "open-ended only", enr: [{ class_id: "cA", start_date: day(200), end_date: null }], want: false },
    { name: "left ten days ago", enr: [{ class_id: "cA", start_date: day(200), end_date: day(10) }], want: true },
    { name: "due to end next week", enr: [{ class_id: "cA", start_date: day(200), end_date: day(-7) }], want: true },
    { name: "ended long before the window", enr: [{ class_id: "cA", start_date: day(200), end_date: day(60) }], want: false },
    {
      name: "ended, but an open enrolment in the same class",
      enr: [{ class_id: "cA", start_date: day(200), end_date: day(10) }, { class_id: "cA", start_date: day(9), end_date: null }],
      want: false,
    },
    { name: "an enrolment that starts later", enr: [{ class_id: "cA", start_date: day(-5), end_date: day(-60) }], want: false },
  ];
  for (const c of cases) {
    const db = family(0);
    db.students.push({ id: "k", full_name: "Kim", avatar_url: null, is_active: true });
    db.enrollments.push(...c.enr.map((e) => ({ student_id: "k", ...e })));
    db.attendance.push(mark("k", 2, "Present"));
    const r = loadRegion();
    const kids = kidsOf(db);
    const batched = (await r.fetchChildrenBatched(fakeClient(db), kids, day(30), day(0))) as any[];
    const per = await r.fetchChildrenPerChild(fakeClient(db), kids, day(30), day(0));
    expect([c.name, shortOf(batched[0])]).toEqual([c.name, c.want]);
    expect([c.name, shortOf(per[0])]).toEqual([c.name, c.want]);
  }
  // the enrolments could not be read: nobody can tell, so never complete
  const db = family(1);
  const out = await loadAfter()(fakeClient(db, { errorOn: "enrollments" }));
  expect(shortOf(out[0])).toBe(true);
  // the ordinary family (open-ended enrolments) is not flagged
  for (const c of await loadAfter()(fakeClient(family(2)))) expect(shortOf(c)).toBe(false);
});
