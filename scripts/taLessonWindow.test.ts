import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  HANOI_OFFSET_MS,
  MATERIALS_LAST_CLASS_KEY,
  TA_CACHE_PREFIX,
  TA_WINDOW_MS,
  hanoiStampToUtcMs,
  nowHanoiDateKey,
  shiftIsoDays,
  taExpiryLabel,
  taLessonBoundsUtcMs,
  taLessonWindow,
  taMayReadResource,
  taSignedUrlTtlSeconds,
  wipeExpiredTaMaterialCache,
  type StorageLike,
} from "../src/lib/taLessonWindow";

const repo = join(import.meta.dir, "..");

function hanoiUtc(isoHanoi: string): number {
  const v = hanoiStampToUtcMs(isoHanoi);
  if (v === null) throw new Error(`Bad stamp: ${isoHanoi}`);
  return v;
}

function createMemoryStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

describe("taLessonWindow pure module", () => {
  test("imports nothing so node and browser run the exact same rules", () => {
    const src = readFileSync(join(repo, "src/lib/taLessonWindow.ts"), "utf8");
    expect(src).not.toMatch(/^\s*import\s/m);
  });

  test("Hanoi date helpers stay aligned across midnight UTC+7", () => {
    const justBeforeMidnightHanoi = Date.UTC(2026, 11, 25, 16, 59, 59); // 2026-12-25 23:59:59 Hanoi
    const exactMidnightHanoi = Date.UTC(2026, 11, 25, 17, 0, 0);        // 2026-12-26 00:00:00 Hanoi
    expect(nowHanoiDateKey(justBeforeMidnightHanoi)).toBe("2026-12-25");
    expect(nowHanoiDateKey(exactMidnightHanoi)).toBe("2026-12-26");
    expect(shiftIsoDays("2026-12-26", -3)).toBe("2026-12-23");
    expect(shiftIsoDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  test("opens at 00:00 Hanoi on lesson day and expires 48h after end_time to the millisecond", () => {
    const lesson = { id: "s1", class_id: "c1", date: "2026-12-26", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled" };
    const bounds = taLessonBoundsUtcMs(lesson)!;
    expect(bounds.opensAtUtcMs).toBe(hanoiUtc("2026-12-26T00:00:00"));
    expect(bounds.endsAtUtcMs).toBe(hanoiUtc("2026-12-26T19:00:00"));
    expect(bounds.expiresAtUtcMs).toBe(hanoiUtc("2026-12-28T19:00:00"));
    expect(bounds.expiresAtUtcMs - bounds.endsAtUtcMs).toBe(TA_WINDOW_MS);

    // 1 ms before 00:00 on lesson day (evening before): NOT open
    expect(taLessonWindow(lesson, bounds.opensAtUtcMs - 1)).toMatchObject({ open: false, state: "upcoming", remainingMs: 0 });
    // Exact 00:00 on lesson day: OPEN
    expect(taLessonWindow(lesson, bounds.opensAtUtcMs)).toMatchObject({ open: true, state: "active" });
    // During lesson (18:00): OPEN
    expect(taLessonWindow(lesson, hanoiUtc("2026-12-26T18:00:00"))).toMatchObject({ open: true, state: "active" });
    // 47h 59m 59s after end_time: OPEN
    expect(taLessonWindow(lesson, bounds.expiresAtUtcMs - 1_000)).toMatchObject({ open: true, state: "active", remainingMs: 1_000 });
    // Exact 48h mark: OPEN (0 ms remaining), +1 ms later: EXPIRED / WIPED
    expect(taLessonWindow(lesson, bounds.expiresAtUtcMs)).toMatchObject({ open: true, state: "active", remainingMs: 0 });
    expect(taLessonWindow(lesson, bounds.expiresAtUtcMs + 1)).toMatchObject({ open: false, state: "expired", remainingMs: 0 });
    // Cancelled lesson: NEVER open
    expect(taLessonWindow({ ...lesson, status: "Canceled" }, hanoiUtc("2026-12-26T12:00:00"))).toMatchObject({
      open: false,
      state: "canceled",
    });
  });

  test("taExpiryLabel formats countdown and Hanoi wipe time clearly", () => {
    const exp = hanoiUtc("2026-12-28T19:00:00");
    expect(taExpiryLabel(exp, hanoiUtc("2026-12-26T18:00:00"))).toBe("Available 49h · wiped Mon 28 Dec 19:00");
    expect(taExpiryLabel(exp, hanoiUtc("2026-12-27T19:00:00"))).toBe("Available 24h · wiped tomorrow 19:00");
    expect(taExpiryLabel(exp, hanoiUtc("2026-12-28T18:20:00"))).toBe("Available 40 min · wiped today 19:00");
    expect(taExpiryLabel(exp, exp + 1)).toBe("Expired · wiped after 48h");
  });

  test("taMayReadResource enforces session-linked and 48h class-resource scoping without Mon/Wed/Fri bleed", () => {
    const wedLesson = { id: "s-wed", class_id: "venus", date: "2026-12-23", start_time: "17:30:00", end_time: "19:00:00", status: "Held" };
    const friLesson = { id: "s-fri", class_id: "venus", date: "2026-12-25", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled" };
    const sunLesson = { id: "s-sun", class_id: "venus", date: "2026-12-27", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled" };
    const lessons = [wedLesson, friLesson, sunLesson];

    // 1. Old resource from 10 days ago: hidden even while Friday's lesson is active
    const oldRes = { id: "r-old", class_ids: ["venus"], created_at: new Date(hanoiUtc("2026-12-15T10:00:00")).toISOString() };
    expect(taMayReadResource(oldRes, lessons, hanoiUtc("2026-12-25T16:00:00")).allowed).toBe(false);

    // 2. Resource explicitly linked to Sunday's future session: hidden on Friday, visible on Sunday, wiped Tuesday 19:00+1ms
    const sunLinked = {
      id: "r-sun",
      session_id: "s-sun",
      class_ids: ["venus"],
      created_at: new Date(hanoiUtc("2026-12-20T10:00:00")).toISOString(),
    };
    expect(taMayReadResource(sunLinked, lessons, hanoiUtc("2026-12-25T16:00:00")).allowed).toBe(false);
    expect(taMayReadResource(sunLinked, lessons, hanoiUtc("2026-12-27T00:00:00")).allowed).toBe(true);
    expect(taMayReadResource(sunLinked, lessons, hanoiUtc("2026-12-29T19:00:00") + 1).allowed).toBe(false);

    // 3. General class resource uploaded Tuesday evening (22 Dec 21:00) preparing Wednesday's lesson:
    //    - Visible during Wednesday's 48h window (until Friday 19:00)
    //    - Wiped at Friday 19:01 even though Friday's lesson is active!
    const tuePrep = {
      id: "r-wed-prep",
      class_ids: ["venus"],
      created_at: new Date(hanoiUtc("2026-12-22T21:00:00")).toISOString(),
    };
    expect(taMayReadResource(tuePrep, lessons, hanoiUtc("2026-12-22T22:00:00")).allowed).toBe(false); // Tuesday night: not open yet!
    expect(taMayReadResource(tuePrep, lessons, hanoiUtc("2026-12-23T08:00:00")).allowed).toBe(true);  // Wednesday morning: open!
    expect(taMayReadResource(tuePrep, lessons, hanoiUtc("2026-12-25T18:59:00")).allowed).toBe(true);  // 47h 59m after Wed lesson: still open
    expect(taMayReadResource(tuePrep, lessons, hanoiUtc("2026-12-25T19:01:00")).allowed).toBe(false); // 48h 01m after Wed lesson: WIPED!
  });

  test("taSignedUrlTtlSeconds caps storage signed links to <= 5 min and never past 48h expiry", () => {
    const now = 1_700_000_000_000;
    expect(taSignedUrlTtlSeconds(now + 10 * 3_600_000, now)).toBe(300);
    expect(taSignedUrlTtlSeconds(now + 90_000, now)).toBe(90);
    expect(taSignedUrlTtlSeconds(now + 5_000, now)).toBe(15);
    expect(taSignedUrlTtlSeconds(now, now)).toBe(0);
    expect(taSignedUrlTtlSeconds(now - 1_000, now)).toBe(0);
    expect(taSignedUrlTtlSeconds(null, now)).toBe(0);
  });

  test("wipeExpiredTaMaterialCache purges expired sessions and remembered class ids from storage", () => {
    const store = createMemoryStorage();
    const uid = "ta-user-1";
    const lesson = { id: "ses-1", class_id: "cls-venus", date: "2026-12-26", end_time: "19:00:00", status: "Scheduled" };

    store.setItem(MATERIALS_LAST_CLASS_KEY, "cls-venus");

    // During active 48h window: tracked, remembered class kept
    const r1 = wipeExpiredTaMaterialCache(store, uid, [lesson], hanoiUtc("2026-12-26T10:00:00"));
    expect(r1).toEqual({ wipedSessionIds: [], wipedClassIds: [] });
    expect(store.getItem(MATERIALS_LAST_CLASS_KEY)).toBe("cls-venus");
    expect(store.getItem(`${TA_CACHE_PREFIX}${uid}`)).not.toBeNull();

    // 1 minute after 48h expiry: session and remembered class wiped from storage!
    const r2 = wipeExpiredTaMaterialCache(store, uid, [lesson], hanoiUtc("2026-12-28T19:01:00"));
    expect(r2).toEqual({ wipedSessionIds: ["ses-1"], wipedClassIds: ["cls-venus"] });
    expect(store.getItem(MATERIALS_LAST_CLASS_KEY)).toBeNull();
    expect(store.getItem(`${TA_CACHE_PREFIX}${uid}`)).toBeNull();
    expect(HANOI_OFFSET_MS).toBe(7 * 3_600_000);
  });
});

describe("TA UI lockdown wiring", () => {
  test("LessonPack hides full-book deck picker for TA-restricted views", () => {
    const src = readFileSync(join(repo, "src/pages/LessonPack.tsx"), "utf8");
    expect(src).toContain("const book = isTaRestricted ? null : bookFor(");
    expect(src).toContain("expired 48 hours after");
    expect(src).toContain("opens on the day of the lesson");
  });

  test("TeacherBooks routes TAs exclusively to TaActiveLessonMaterials without Manage books or catalog unit picker", () => {
    const booksSrc = readFileSync(join(repo, "src/pages/TeacherBooks.tsx"), "utf8");
    const taSrc = readFileSync(join(repo, "src/components/lessonDecks/TaActiveLessonMaterials.tsx"), "utf8");
    expect(booksSrc).toContain("if (taAccess.checkingStaff || taAccess.isTaOnly)");
    expect(booksSrc).toContain("<TaActiveLessonMaterials");
    expect(taSrc).not.toContain('value="manage"');
    expect(taSrc).toContain("onSlide={() => {");
  });

  test("TeacherResources enforces TA 48h filtering, read-only actions, and capped signed URLs", () => {
    const resSrc = readFileSync(join(repo, "src/pages/TeacherResources.tsx"), "utf8");
    expect(resSrc).toContain("taMayReadResource(");
    expect(resSrc).toContain("taSignedUrlTtlSeconds(");
    expect(resSrc).toContain('withClass(prev, id === "all" ? null : id)');
  });
});
