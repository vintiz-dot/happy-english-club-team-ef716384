// Pinky's points totals come from `point_transactions.points`, and an error is said, never read as 0
// (2 Jan 2027: it asked for a column that does not exist, so every child had 0 points).
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";

const { supabase } = (await import("../src/integrations/supabase/client")) as { supabase: any };
const { loadPinkyClassRoster, invalidatePinkyRosterCache } = await import("../src/lib/pinky/roster");
const { planPinkyInstruction } = await import("../src/lib/pinky/planner");
const { resolvePointsTargets } = await import("../src/lib/pinky/runner");
const { hanoiNow } = await import("../src/lib/voiceAward/lessonNow");

const today = hanoiNow().date;
const kid = { id: "k1", full_name: "Ruby" };
const COLUMNS = ["id", "student_id", "points", "type", "notes", "created_at", "date", "class_id"];
let tables: Record<string, { data?: any; error?: any }>;
let asked: any[];

/** Answers like the database: a column that does not exist is an error. */
function from(table: string) {
  let bad = "";
  const q: any = {
    select(cols: string) {
      if (table === "point_transactions") bad = cols.split(",").map((c) => c.trim()).find((c) => !COLUMNS.includes(c)) ?? "";
      return q;
    },
    then(ok: any, no: any) {
      const r = bad ? { data: null, error: { message: `column ${bad} does not exist` } } : { data: null, error: null, ...tables[table] };
      return Promise.resolve(r).then(ok, no);
    },
  };
  for (const m of ["eq", "gte", "in", "order", "limit", "maybeSingle"]) q[m] = () => q;
  return q;
}

const before = { from: Object.getOwnPropertyDescriptor(supabase, "from"), functions: Object.getOwnPropertyDescriptor(supabase, "functions") };
beforeAll(() => {
  Object.defineProperty(supabase, "from", { configurable: true, writable: true, value: from });
  Object.defineProperty(supabase, "functions", {
    configurable: true,
    writable: true,
    value: { invoke: async (_n: string, o: any) => (asked.push(o.body), { data: { steps: [], say: "", answer: "Ruby has 12 points." }, error: null }) },
  });
});
afterAll(() => {
  for (const k of ["from", "functions"] as const) {
    if (before[k]) Object.defineProperty(supabase, k, before[k]!);
    else delete supabase[k];
  }
  invalidatePinkyRosterCache(true);
});
beforeEach(() => {
  asked = [];
  invalidatePinkyRosterCache(true);
  tables = {
    enrollments: { data: [{ student_id: "k1", end_date: null, students: kid }] },
    student_nicknames: { data: [] },
    homeworks: { data: [] },
    point_transactions: {
      data: [
        { student_id: "k1", points: 10, date: today },
        { student_id: "k1", points: 5, date: today },
        { student_id: "k1", points: -3, date: today },
        { student_id: "k1", points: 20, date: "2000-01-01" },
      ],
    },
  };
});

const load = () => loadPinkyClassRoster({ classId: "c1", sessionId: null, userId: "u1" });
const ask = (rawText: string, roster: any[]) =>
  planPinkyInstruction({ rawText, lang: "en", roster, classes: [{ id: "c1", ref: "c1", name: "Sky", now: true }] });

test("+10, +5 and -3 today and +20 earlier: 12 today, 32 this month", async () => {
  const { students } = await load();
  expect(students[0].pts).toEqual({ today: 12, month: 32, total: 32 });
});

test("an error is no total, not 0, and Pinky says it could not read the points", async () => {
  tables.point_transactions = { error: { message: "timeout" } };
  const { students } = await load();
  expect(students[0].name).toBe("Ruby");
  expect(students[0].pts).toBeUndefined();
  for (const q of ["how many points does Ruby have?", "who got the last points?"]) {
    const r = await ask(q, students);
    expect([q, r.say, r.answer]).toEqual([q, "I could not read the points just now. Please try again.", ""]);
  }
  expect(asked).toEqual([]);
  // Awards go on working, but nobody is "top" without totals.
  expect((await ask("give Ruby 5 points", students)).steps).toMatchObject([{ points: 5 }]);
  expect(resolvePointsTargets({ group: { top: 1 } }, students, [], null)).toEqual([]);
  // The next question reads them again.
  tables.point_transactions = { data: [{ student_id: "k1", points: 4, date: today }] };
  await load();
  await new Promise((r) => setTimeout(r, 5));
  expect((await load()).students[0].pts?.today).toBe(4);
});

test("a class that could not be read is an error, never an empty class", async () => {
  tables.enrollments = { error: { message: "timeout" } };
  await expect(load()).rejects.toThrow("class_list_unreadable");
});

test("the recent points sent with a question carry the real amounts", async () => {
  tables.point_transactions = { data: [{ id: "p", student_id: "k1", points: -3, type: "focus", notes: "", created_at: "2027-01-02T08:00:00Z", date: today }] };
  const { students } = await load();
  await ask("who got the last points?", students);
  expect(asked[0].ledger[0]).toMatchObject({ student: "s1", points: -3 });
});
