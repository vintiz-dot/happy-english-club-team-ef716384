import { describe, expect, test } from "bun:test";
import {
  KEPT_BODY,
  OUTBOX_PREFIX,
  drainOutbox,
  dropRefused,
  keepTap,
  outcomeOf,
  readOutbox,
  refusedTaps,
  refusedWords,
  sendOrKeep,
  waitingTaps,
  waitingWords,
  type Answer,
  type AttendanceTap,
  type OutboxDeps,
  type PointsTap,
  type Row,
  type StorageLike,
} from "../src/lib/classroomOutbox";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function memoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const blockedStorage: StorageLike = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

/** The taps' `at` counts from a minute ago: a tap days old is no longer sent (attendance, 36 hours). */
const T0 = Date.now() - 60_000;
function points(at: number, o: Partial<PointsTap> = {}): PointsTap {
  const rowId = id();
  return {
    kind: "points",
    id: rowId,
    userId: ME,
    classId: "class-1",
    at: T0 + at,
    tries: 0,
    label: "Quick award +5",
    points: 5,
    studentIds: ["kid-1"],
    skillRows: [],
    pointRows: [{ id: rowId, student_id: "kid-1", class_id: "class-1", points: 5 }],
    ...o,
  };
}

function attendance(at: number, status: AttendanceTap["status"], o: Partial<AttendanceTap> = {}): AttendanceTap {
  return { kind: "attendance", id: id(), userId: ME, classId: "class-1", at: T0 + at, tries: 0, sessionId: "lesson-1", studentId: "kid-1", status, ...o };
}

/**
 * A pretend server. "up" answers; "down" never answers (status 0); "lost" saves and then the answer is lost
 * (the case that used to give points twice). Rows are stored by id, repeats ignored, as the real insert does.
 */
function fakeServer() {
  const rows = new Map<string, Row>();
  const marks = new Map<string, string>();
  const calls: string[] = [];
  let mode: "up" | "down" | "lost" = "up";
  let refuse: string | null = null;
  const answer = (ok: Answer): Answer => (mode === "up" ? ok : { ok: false, status: 0, message: "TypeError: Failed to fetch" });
  const deps: OutboxDeps = {
    async insertIgnoringRepeats(table, list) {
      calls.push(`${table}:${list.map((r) => r.id).join(",")}`);
      if (mode === "down") return answer({ ok: true });
      if (refuse) return { ok: false, status: 403, message: refuse };
      for (const r of list) if (!rows.has(r.id)) rows.set(r.id, r);
      return answer({ ok: true });
    },
    async markAttendance(body) {
      calls.push(`mark:${body.studentId}:${body.status}`);
      if (mode === "down") return answer({ ok: true });
      if (refuse) return { ok: false, status: 409, message: refuse };
      marks.set(`${body.sessionId}:${body.studentId}`, body.status);
      return answer({ ok: true, data: { ok: true } });
    },
  };
  return {
    deps,
    rows,
    marks,
    calls,
    set(m: "up" | "down" | "lost") {
      mode = m;
    },
    refuseWith(msg: string | null) {
      refuse = msg;
    },
  };
}

describe("what an answer means", () => {
  test("saved, try later, or the server's decision", () => {
    expect(outcomeOf({ ok: true }).kind).toBe("saved");
    for (const status of [0, 500, 502, 503, 504, 520, 522, 524, 546, 401, 408, 429]) {
      expect(outcomeOf({ ok: false, status, message: "x" }).kind).toBe("later");
    }
    for (const status of [400, 403, 404, 409, 422, 200]) {
      expect(outcomeOf({ ok: false, status, message: "The register is closed" })).toEqual({ kind: "refused", message: "The register is closed" });
    }
  });
});

describe("the kept taps", () => {
  test("only the person's own, well formed, oldest first; blocked storage keeps nothing and never throws", () => {
    const s = memoryStorage();
    const late = points(2000);
    const early = points(1000);
    expect(keepTap(s, late)).toBe(true);
    expect(keepTap(s, early)).toBe(true);
    expect(keepTap(s, points(1500, { userId: OTHER }))).toBe(true);
    expect(readOutbox(s, ME).map((t) => t.id)).toEqual([early.id, late.id]);
    expect(readOutbox(s, OTHER)).toHaveLength(1);
    s.setItem(`${OUTBOX_PREFIX}${ME}`, JSON.stringify([{ id: "x", userId: ME }, early, "junk"]));
    expect(readOutbox(s, ME).map((t) => t.id)).toEqual([early.id]);
    s.setItem(`${OUTBOX_PREFIX}${ME}`, "{not json");
    expect(readOutbox(s, ME)).toEqual([]);
    expect(readOutbox(blockedStorage, ME)).toEqual([]);
    expect(keepTap(blockedStorage, points(1))).toBe(false);
    expect(readOutbox(s, "")).toEqual([]);
    expect(keepTap(s, points(1, { userId: "" }))).toBe(false);
  });

  test("a later mark for the same child in the same lesson replaces the waiting one", () => {
    const s = memoryStorage();
    keepTap(s, attendance(1000, "Present"));
    keepTap(s, attendance(1500, "Present", { studentId: "kid-2" }));
    keepTap(s, attendance(2000, "Late"));
    const kept = readOutbox(s, ME) as AttendanceTap[];
    expect(kept.map((t) => `${t.studentId}:${t.status}`)).toEqual(["kid-2:Present", "kid-1:Late"]);
  });

  test("no child's name is kept", () => {
    const s = memoryStorage();
    keepTap(s, points(1));
    keepTap(s, attendance(2, "Absent"));
    expect(s.map.get(`${OUTBOX_PREFIX}${ME}`)).not.toMatch(/name/i);
  });
});

describe("a tap in class", () => {
  test("server answers: saved, nothing kept", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    const tap = points(1);
    expect((await sendOrKeep(s, tap, srv.deps)).kind).toBe("saved");
    expect(readOutbox(s, ME)).toEqual([]);
    expect(srv.rows.has(tap.id)).toBe(true);
  });

  test("no answer: kept with the same ids, then sent once the server answers", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    srv.set("down");
    const tap = points(1);
    expect((await sendOrKeep(s, tap, srv.deps)).kind).toBe("kept");
    expect(readOutbox(s, ME)[0]).toMatchObject({ id: tap.id, pointRows: tap.pointRows });
    srv.set("up");
    const r = await drainOutbox(s, ME, srv.deps);
    expect(r.sent.map((t) => t.id)).toEqual([tap.id]);
    expect(r.waiting).toBe(0);
    expect(readOutbox(s, ME)).toEqual([]);
  });

  test("saved but the answer was lost: sending again stores it once", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    srv.set("lost");
    const tap = points(1, { studentIds: ["kid-1", "kid-2"] });
    tap.pointRows = [
      { id: tap.id, student_id: "kid-1", points: 5 },
      { id: id(), student_id: "kid-2", points: 5 },
    ];
    tap.skillRows = [{ id: id(), student_id: "kid-1" }, { id: id(), student_id: "kid-2" }];
    expect((await sendOrKeep(s, tap, srv.deps)).kind).toBe("kept");
    expect(srv.rows.size).toBe(2); // the skill rows only: the point rows were never tried
    srv.set("up");
    await drainOutbox(s, ME, srv.deps);
    await drainOutbox(s, ME, srv.deps);
    expect(srv.rows.size).toBe(4);
    expect([...srv.rows.values()].filter((r) => r.points === 5)).toHaveLength(2);
  });

  test("while taps wait, a new one joins them without trying (order kept)", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    srv.set("down");
    await sendOrKeep(s, attendance(1, "Present"), srv.deps);
    srv.set("up");
    const calls = srv.calls.length;
    expect((await sendOrKeep(s, attendance(2, "Late", { studentId: "kid-9" }), srv.deps)).kind).toBe("kept");
    expect(srv.calls.length).toBe(calls);
    await drainOutbox(s, ME, srv.deps);
    expect(srv.calls.slice(calls)).toEqual(["mark:kid-1:Present", "mark:kid-9:Late"]);
  });

  test("Present then Late in a freeze: the register ends Late", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    srv.set("down");
    await sendOrKeep(s, attendance(1, "Present"), srv.deps);
    await sendOrKeep(s, attendance(2, "Late"), srv.deps);
    srv.set("up");
    await drainOutbox(s, ME, srv.deps);
    expect(srv.marks.get("lesson-1:kid-1")).toBe("Late");
  });

  test("refused at once: said, not kept", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    srv.refuseWith("This lesson was cancelled");
    expect(await sendOrKeep(s, attendance(1, "Present"), srv.deps)).toEqual({ kind: "refused", message: "This lesson was cancelled" });
    expect(readOutbox(s, ME)).toEqual([]);
  });

  test("no answer and nowhere to keep it: unknown, never 'saved'", async () => {
    const srv = fakeServer();
    srv.set("down");
    expect((await sendOrKeep(blockedStorage, points(1), srv.deps)).kind).toBe("unknown");
  });
});

describe("sending the kept taps", () => {
  test("stops at the first with no answer and keeps the rest in order", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    keepTap(s, points(1));
    keepTap(s, points(2));
    srv.set("down");
    const r = await drainOutbox(s, ME, srv.deps, { now: () => 99 });
    expect(r.stopped).toBe(true);
    expect(r.waiting).toBe(2);
    expect(srv.calls).toHaveLength(1);
    expect(readOutbox(s, ME)[0]).toMatchObject({ tries: 1, lastTryAt: 99 });
  });

  test("a refused tap is kept to be read, never sent again; the next one goes", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    keepTap(s, attendance(1, "Absent"));
    keepTap(s, points(2));
    srv.refuseWith("Absent is locked: there is proof in class");
    const first = await drainOutbox(s, ME, { ...srv.deps, insertIgnoringRepeats: async () => ({ ok: true }) });
    expect(first.refused).toHaveLength(1);
    expect(first.sent).toHaveLength(1);
    expect(waitingTaps(readOutbox(s, ME))).toHaveLength(0);
    const refused = refusedTaps(readOutbox(s, ME));
    expect(refusedWords(refused[0])).toBe("Attendance mark Absent: Absent is locked: there is proof in class.");
    srv.refuseWith(null);
    const before = srv.calls.length;
    await drainOutbox(s, ME, srv.deps);
    expect(srv.calls.length).toBe(before);
    dropRefused(s, ME);
    expect(readOutbox(s, ME)).toEqual([]);
  });

  test("only the person signed in: another teacher's taps are never sent", async () => {
    const s = memoryStorage();
    const srv = fakeServer();
    keepTap(s, points(1, { userId: OTHER }));
    const r = await drainOutbox(s, ME, srv.deps);
    expect(r.sent).toHaveLength(0);
    expect(srv.calls).toHaveLength(0);
    expect(readOutbox(s, OTHER)).toHaveLength(1);
    expect((await drainOutbox(s, null, srv.deps)).sent).toHaveLength(0);
  });

  test("a server call that throws counts as no answer", async () => {
    const s = memoryStorage();
    keepTap(s, points(1));
    const deps: OutboxDeps = {
      insertIgnoringRepeats: async () => {
        throw new Error("boom");
      },
      markAttendance: async () => ({ ok: true }),
    };
    const r = await drainOutbox(s, ME, deps);
    expect(r.stopped).toBe(true);
    expect(r.waiting).toBe(1);
  });
});

describe("the words", () => {
  test("plain, no technical terms", () => {
    const w = waitingWords(3);
    expect(w.title).toBe("3 taps saved on this device");
    expect(w.body).toContain("sent by themselves");
    expect(waitingWords(1).title).toBe("1 tap saved on this device");
    for (const text of [w.title, w.body, KEPT_BODY, refusedWords(points(1, { refused: { at: 1, message: "No." } }))]) {
      expect(text).not.toMatch(/outbox|queue|sync|database|HTTP|5\d\d|error/i);
    }
    expect(refusedWords(points(1, { refused: { at: 1, message: "Not your class." } }))).toBe("Quick award +5 (+5) for 1 child: Not your class.");
  });
});
