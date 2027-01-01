// Offline classroom: the cases an outside review of the database plan asked for (11 Dec 2026).
// "Teacher keeps teaching for 20 minutes with no server, nothing lost, nothing counted twice."
// The queue itself is src/lib/classroomOutbox.ts; scripts/classroomOutbox.test.ts holds the first set of checks.
import { describe, expect, test } from "bun:test";
import {
  drainOutbox,
  readOutbox,
  sendOrKeep,
  type Answer,
  type AttendanceTap,
  type OutboxDeps,
  type PointsTap,
  type Row,
  type StorageLike,
} from "../src/lib/classroomOutbox";

const ME = "11111111-1111-4111-8111-111111111111";

function memoryStorage(seed?: Map<string, string>): StorageLike & { map: Map<string, string> } {
  const map = new Map(seed ?? []);
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

/** The taps' `at` counts from a minute ago: a tap days old is no longer sent (attendance, 36 hours). */
const T0 = Date.now() - 60_000;
function points(at: number, kid = "kid-1", user = ME): PointsTap {
  const rowId = id();
  return {
    kind: "points", id: rowId, userId: user, classId: "class-1", at: T0 + at, tries: 0, label: "Quick award +5", points: 5,
    studentIds: [kid], skillRows: [], pointRows: [{ id: rowId, student_id: kid, class_id: "class-1", points: 5 }],
  };
}

function attendance(at: number, status: AttendanceTap["status"], kid = "kid-1", user = ME): AttendanceTap {
  return { kind: "attendance", id: id(), userId: user, classId: "class-1", at: T0 + at, tries: 0, sessionId: "lesson-1", studentId: kid, status };
}

/** One pretend server shared by several devices. Each call's fate is taken from `plan` (default: answers). */
function server() {
  const rows = new Map<string, Row>();
  const marks = new Map<string, string>();
  const markCalls: string[] = [];
  const plan: Array<"up" | "down" | "lost" | "expired"> = [];
  let mode: "up" | "down" | "lost" | "expired" = "up";
  const fate = () => plan.shift() ?? mode;
  const deps: OutboxDeps = {
    async insertIgnoringRepeats(_table, list) {
      const f = fate();
      if (f === "down") return { ok: false, status: 0, message: "TypeError: Failed to fetch" };
      if (f === "expired") return { ok: false, status: 401, message: "JWT expired" };
      for (const r of list) if (!rows.has(r.id)) rows.set(r.id, r);
      return f === "lost" ? { ok: false, status: 0, message: "TypeError: Failed to fetch" } : ({ ok: true } as Answer);
    },
    async markAttendance(body) {
      const f = fate();
      markCalls.push(`${body.studentId}:${body.status}`);
      if (f === "down") return { ok: false, status: 0, message: "TypeError: Failed to fetch" };
      if (f === "expired") return { ok: false, status: 401, message: "JWT expired" };
      marks.set(`${body.sessionId}:${body.studentId}`, body.status);
      return f === "lost" ? { ok: false, status: 0, message: "TypeError: Failed to fetch" } : { ok: true, data: { success: true } };
    },
  };
  return { deps, rows, marks, markCalls, plan, set: (m: typeof mode) => void (mode = m) };
}

describe("20 minutes with no server", () => {
  test("40 taps in a freeze are all kept, then all sent in order, each stored once", async () => {
    const s = memoryStorage();
    const srv = server();
    srv.set("down");
    const taps = Array.from({ length: 40 }, (_, i) => (i % 4 === 0 ? attendance(i, "Present", `kid-${i}`) : points(i, `kid-${i % 7}`)));
    for (const t of taps) expect((await sendOrKeep(s, t, srv.deps)).kind).toBe("kept");
    expect(readOutbox(s, ME)).toHaveLength(40);
    srv.set("up");
    const r = await drainOutbox(s, ME, srv.deps);
    expect(r.sent.map((t) => t.id)).toEqual(taps.map((t) => t.id));
    expect(srv.rows.size).toBe(30);
    expect(srv.marks.size).toBe(10);
    expect(readOutbox(s, ME)).toEqual([]);
  });
});

describe("the device", () => {
  test("browser closed, or the laptop restarted, while taps wait: the next page sends them", async () => {
    const before = memoryStorage();
    const srv = server();
    srv.set("down");
    const a = points(1);
    const b = attendance(2, "Late");
    await sendOrKeep(before, a, srv.deps);
    await sendOrKeep(before, b, srv.deps);
    // what survives a restart: only what was written to storage
    const after = memoryStorage(new Map(before.map));
    srv.set("up");
    const r = await drainOutbox(after, ME, srv.deps);
    expect(r.sent.map((t) => t.id)).toEqual([a.id, b.id]);
    expect(srv.rows.has(a.id)).toBe(true);
    expect(srv.marks.get("lesson-1:kid-1")).toBe("Late");
  });

  test("the sign-in ran out during the freeze (401): the tap is kept, and goes once the sign-in is renewed", async () => {
    const s = memoryStorage();
    const srv = server();
    srv.set("expired");
    const t = points(1);
    expect((await sendOrKeep(s, t, srv.deps)).kind).toBe("kept");
    expect((await drainOutbox(s, ME, srv.deps)).stopped).toBe(true);
    expect(readOutbox(s, ME)).toHaveLength(1);
    srv.set("up");
    await drainOutbox(s, ME, srv.deps);
    expect(srv.rows.size).toBe(1);
    expect(readOutbox(s, ME)).toEqual([]);
  });
});

describe("the connection", () => {
  test("drops halfway through sending: the saved ones are not given twice, the rest go next time", async () => {
    const s = memoryStorage();
    const srv = server();
    srv.set("down");
    const taps = [points(1, "kid-1"), points(2, "kid-2"), points(3, "kid-3")];
    for (const t of taps) await sendOrKeep(s, t, srv.deps);
    srv.set("up");
    srv.plan.push("up", "lost"); // first saved and answered; second saved but its answer lost; third not tried
    const first = await drainOutbox(s, ME, srv.deps);
    expect(first.sent.map((t) => t.id)).toEqual([taps[0].id]);
    expect(first.stopped).toBe(true);
    for (let i = 0; i < 3; i++) await drainOutbox(s, ME, srv.deps); // sent again, and again
    expect(srv.rows.size).toBe(3);
    expect([...srv.rows.values()].map((r) => r.student_id).sort()).toEqual(["kid-1", "kid-2", "kid-3"]);
    expect(readOutbox(s, ME)).toEqual([]);
  });

  test("a half-alive server saves the mark late, then the device sends it again: the register holds one mark", async () => {
    const s = memoryStorage();
    const srv = server();
    srv.set("lost");
    await sendOrKeep(s, attendance(1, "Present"), srv.deps);
    srv.set("up");
    await drainOutbox(s, ME, srv.deps);
    await drainOutbox(s, ME, srv.deps);
    expect(srv.marks.size).toBe(1);
    expect(srv.marks.get("lesson-1:kid-1")).toBe("Present");
    // mark-attendance stores by (lesson, child) and the streak bonus is once per child per lesson
    // (point_transactions_one_streak_bonus); tuition is worked out again from the register, never added to.
  });
});

describe("two devices in the same class", () => {
  test("points from both are kept apart (own ids); the attendance sent last is the one that stands", async () => {
    const phone = memoryStorage();
    const laptop = memoryStorage();
    const srv = server();
    srv.set("down");
    const p1 = points(1, "kid-1");
    const p2 = points(2, "kid-1");
    await sendOrKeep(phone, p1, srv.deps);
    await sendOrKeep(laptop, p2, srv.deps);
    await sendOrKeep(phone, attendance(3, "Present"), srv.deps);
    await sendOrKeep(laptop, attendance(4, "Late"), srv.deps);
    srv.set("up");
    await drainOutbox(phone, ME, srv.deps);
    await drainOutbox(laptop, ME, srv.deps);
    expect(srv.rows.size).toBe(2);
    expect(srv.marks.get("lesson-1:kid-1")).toBe("Late");
  });
});
