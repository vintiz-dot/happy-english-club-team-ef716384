// Before the voice roll call: Ready / Warning / Not ready from the server's live counts (src/lib/rollCallReady.ts).
// Owner, 11 Dec 2026, the outside review: recording health first, and a check before the lesson's voice work.
// The answers below have the shape lesson_recording_live_check (20261211194000) sends; the counts for "silent all
// lesson" are Venus, 10 Dec 2026 (every piece of the teacher's track under the byte floor).
import { describe, expect, test } from "bun:test";
import { parseLiveCheck, piecesWord, READY_LIMITS, rollCallReady, type LiveCheck, type ReadyCheckId } from "../src/lib/rollCallReady";

const t = (pieces: number, quiet: number, newest_quiet = false, last_s_ago = 8) => ({ pieces, quiet, newest_quiet, last_s_ago });
const answer = (teacher: object | null, room: object | null, status: string | null = "recording", running_s: number | null = 1200) =>
  ({ status, running_s, window: 4, tracks: { ...(teacher ? { teacher } : {}), ...(room ? { room } : {}) } });
const live = (...a: Parameters<typeof answer>): LiveCheck => parseLiveCheck(answer(...a))!;
const ready = (l: LiveCheck, micsOn = true, what: "roll call" | "reading" = "roll call") => rollCallReady(l, { what, micsOn });
const check = (r: ReturnType<typeof rollCallReady>, id: ReadyCheckId) => r.checks.find((c) => c.id === id)!;

describe("reading the server's answer", () => {
  test("an answer becomes counts", () => {
    expect(live(t(4, 1, true, 12), t(4, 0))).toEqual({
      status: "recording", runningS: 1200,
      teacher: { pieces: 4, quiet: 1, newestQuiet: true, lastSAgo: 12 }, room: { pieces: 4, quiet: 0, newestQuiet: false, lastSAgo: 8 },
    });
  });
  test("anything that is not an answer is null, so the page shows nothing new", () => {
    for (const v of [null, undefined, "recording", 4, [], {}, { tracks: {} }]) expect(parseLiveCheck(v)).toBeNull();
  });
  test("a lesson with no recording, and a track with no pieces", () => {
    expect(parseLiveCheck({ status: null, running_s: null, window: 4, tracks: {} })).toEqual({ status: null, runningS: null, teacher: null, room: null });
    expect(parseLiveCheck(answer({ pieces: 0, quiet: 0, newest_quiet: null, last_s_ago: null }, t(2, 0)))!.teacher).toBeNull();
  });
  test("a quiet count larger than the pieces is cut to the pieces", () => {
    expect(live(t(2, 9), t(2, 0)).teacher!.quiet).toBe(2);
  });
});

describe("the verdict", () => {
  test("everything sending sound and the mics confirmed: Ready", () => {
    const r = ready(live(t(4, 0), t(4, 0)));
    expect(r.level).toBe("ready");
    expect(r.headline).toBe("Ready for the roll call.");
    expect(r.checks.map((c) => [c.id, c.level])).toEqual([["recorder", "ready"], ["teacher_mic", "ready"], ["room_mic", "ready"], ["child_mics", "ready"]]);
    expect(check(r, "recorder").found).toBe("It has been recording for 20 minutes.");
  });
  test("the same before the teacher confirmed the children's mics: Warning, one thing", () => {
    const r = ready(live(t(4, 0), t(4, 0)), false);
    expect(r.level).toBe("warning");
    expect(r.headline).toBe("One thing to look at before the roll call.");
    expect(check(r, "child_mics").level).toBe("warning");
    expect(check(r, "child_mics").found).toContain("nothing can check them from here");
  });
  test("the teacher's microphone silent for the whole window (Venus, 10 Dec): Not ready, and it says why it matters", () => {
    const r = ready(live(t(4, 4, true), t(4, 0)));
    expect(r.level).toBe("not_ready");
    expect(r.headline).toBe("Not ready for the roll call. The teacher's microphone has sent no sound for the last 2 minutes.");
    expect(check(r, "teacher_mic").todo).toContain("switched on and not muted");
    expect(check(r, "teacher_mic").todo).toContain("the roll call is likely to be refused");
    expect(check(r, "room_mic").level).toBe("ready");
  });
  test("the daily reading uses its own word", () => {
    const r = ready(live(t(4, 4, true), t(4, 0)), true, "reading");
    expect(r.headline.startsWith("Not ready for the reading.")).toBe(true);
    expect(check(r, "teacher_mic").todo).toContain("the reading is likely to be refused");
  });
  test("a silent room microphone: Not ready, with its own reason", () => {
    const r = ready(live(t(4, 0), t(3, 3, true)));
    expect(r.level).toBe("not_ready");
    expect(check(r, "room_mic").found).toBe("The room microphone has sent no sound for the last minute.");
    expect(check(r, "room_mic").todo).toContain("cannot be lined up");
  });
  test("quiet only in the newest piece: Warning, not a verdict", () => {
    const r = ready(live(t(4, 1, true), t(4, 0)));
    expect(r.level).toBe("warning");
    expect(check(r, "teacher_mic").level).toBe("warning");
    expect(check(r, "teacher_mic").found).toBe("The teacher's microphone went quiet in the last half minute.");
  });
  test("quiet earlier and sound now (it was switched on late): Ready", () => {
    expect(check(ready(live(t(4, 3, false), t(4, 0))), "teacher_mic").level).toBe("ready");
  });
  test("one single quiet piece is a warning, never Not ready", () => {
    const r = ready(live(t(1, 1, true), t(1, 0)), true);
    expect(check(r, "teacher_mic").level).toBe("warning");
    expect(r.level).toBe("warning");
  });
  test("a recording that has only just begun: not judged, and never counted as passed", () => {
    const r = ready(live(null, null, "recording", 40));
    expect(check(r, "teacher_mic").level).toBe("unknown");
    expect(check(r, "teacher_mic").found).toContain("only just begun");
    expect(r.level).toBe("warning");
    expect(r.headline).toBe("2 things to look at before the roll call.");
  });
  test("ten minutes in and nothing has reached the server: not judged, says the laptop may be behind", () => {
    const r = ready(live(null, t(4, 0), "recording", 600));
    expect(check(r, "teacher_mic").level).toBe("unknown");
    expect(check(r, "teacher_mic").found).toContain("No sound from the teacher's microphone has reached the server yet");
    expect(r.level).toBe("warning");
  });
  test("pieces that stopped arriving are not judged, whatever they said", () => {
    const stale = READY_LIMITS.staleS + 200;
    const r = ready(live(t(4, 4, true, stale), t(4, 0, false, stale)));
    expect(check(r, "teacher_mic").level).toBe("unknown");
    expect(check(r, "teacher_mic").found).toContain("5 minutes ago");
    expect(check(r, "room_mic").level).toBe("unknown");
    expect(r.level).toBe("warning");
  });
  test("the recorder not running: Not ready, and the microphones are not listed", () => {
    for (const status of [null, "armed", "complete", "abandoned"]) {
      const r = ready(live(t(4, 0), t(4, 0), status, null));
      expect(r.level).toBe("not_ready");
      expect(r.checks.map((c) => c.id)).toEqual(["recorder", "child_mics"]);
      expect(r.headline).toBe("Not ready for the roll call. The recorder is not running for this lesson.");
      expect(check(r, "recorder").todo).toBe("Start it first: the roll call is timed by the recording.");
    }
  });
  test("Not ready wins over a warning, and the first Not ready is the headline", () => {
    const r = ready(live(t(4, 4, true), t(4, 4, true)), false);
    expect(r.level).toBe("not_ready");
    expect(r.headline).toContain("The teacher's microphone has sent no sound");
  });
});

describe("words", () => {
  test("how long the pieces last is never overstated", () => {
    expect([1, 2, 3, 4].map(piecesWord)).toEqual(["half a minute", "minute", "minute", "2 minutes"]);
  });
  test("no sentence names a child, an id or a file", () => {
    const all = [ready(live(t(4, 4, true), t(4, 4, true)), false), ready(live(t(4, 0), t(4, 0))), ready(live(null, null, null, null))]
      .flatMap((r) => [r.headline, ...r.checks.flatMap((c) => [c.title, c.found, c.todo ?? ""])]).join(" ");
    expect(all).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}|\.webm|below_floor|chunk/);
  });
});
