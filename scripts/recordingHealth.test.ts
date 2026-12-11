// The recording check of a lesson (Ready / Warning / Not ready): src/lib/recordingHealth.ts.
// Owner, 11 Dec 2026, the outside review: "recording health first ... never quietly accept a lesson with a missing
// mic file". The bodies below have the SHAPE of real reports (10 Dec 2026) with made-up ids; no child is named.
import { describe, expect, test } from "bun:test";
import { bodyFromParts, HEALTH_PARTS_SELECT, healthSummary, LIMITS, micList, minutesWord, recordingHealth, type HealthCheckId, type HealthInput } from "../src/lib/recordingHealth";

const KID = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const file = (from: number, to: number, ok = true, reason: string | null = null) => ({ ok, reason, room_from_s: from, room_to_s: to });
const fit = (files: ReturnType<typeof file>[], ok = true, reason: string | null = null) => ({ ok, reason, files });
const turn = (child: number, outcome: "group" | "refused", reason: string | null = null, mic: string | null = "mic1") =>
  ({ child: KID(child), part: "read", outcome, reason, mic, group: outcome === "group" ? "G1" : undefined, seconds: 30 });

/** A 90-minute lesson recorded whole, four mics from the first minute, teacher's mic worn, a clean roll call. */
const good = (): HealthInput => ({
  body: {
    lesson: { duration_s: 5400, offset_s: 299.5 },
    coverage: { room_until_s: 5400, teacher_until_s: 5400 },
    settings: { lark: { engine: "lark/1" } },
    mics: {
      teacher_worn: true,
      tracks: ["mic1", "mic2", "mic3", "mic4"],
      alignment: {
        reference: "room", rejected: {},
        tracks: { mic1: fit([file(12, 1800), file(1800, 5400)]), mic2: fit([file(8, 5400)]), mic3: fit([file(20, 5400)]), mic4: fit([file(0, 5400)]) },
      },
      settings: { teacher_ref: { ok: true, reason: null } },
      enrol: { roll_call: [turn(1, "group"), turn(2, "group", null, "mic2"), turn(3, "group", null, "mic3")] },
    },
  },
  recording: { scheduledStart: "2026-12-10T12:30:00Z", scheduledEnd: "2026-12-10T14:00:00Z", startedAt: "2026-12-10T12:25:00Z" },
  tracks: [
    { track: "room", importState: null }, { track: "teacher", importState: null },
    { track: "mic1", importState: "complete" }, { track: "mic2", importState: "complete" },
    { track: "mic3", importState: "complete" }, { track: "mic4", importState: "complete" },
  ],
  seatedMics: ["mic1", "mic2", "mic3", "mic4"],
});
const levels = (i: HealthInput) => Object.fromEntries(recordingHealth(i)!.checks.map((c) => [c.id, c.level])) as Record<HealthCheckId, string>;
const check = (i: HealthInput, id: HealthCheckId) => recordingHealth(i)!.checks.find((c) => c.id === id)!;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const B = (i: HealthInput) => i.body as Record<string, any>;
const mics = (i: HealthInput) => B(i).mics;

describe("the verdict", () => {
  test("a lesson with everything is Ready, and every check says so", () => {
    const h = recordingHealth(good())!;
    expect(h.level).toBe("ready");
    expect(h.headline).toStartWith("Ready.");
    expect(h.checks.map((c) => [c.id, c.level])).toEqual([
      ["whole_lesson", "ready"], ["teacher_mic", "ready"], ["mics_sent", "ready"], ["mics_lined_up", "ready"], ["mics_from_start", "ready"], ["roll_call", "ready"]]);
    expect(h.checks.every((c) => c.todo === null)).toBe(true);
  });
  test("no report: no verdict", () => {
    expect(recordingHealth({ ...good(), body: null })).toBeNull();
    expect(recordingHealth({ ...good(), body: [] })).toBeNull();
  });
  test("the worst check decides, and the headline counts the checks at that level", () => {
    const i = good();
    mics(i).teacher_worn = false; mics(i).settings.teacher_ref = { ok: false, reason: "silent" };
    mics(i).enrol.roll_call = [];
    const h = recordingHealth(i)!;
    expect(h.level).toBe("not_ready");
    expect(h.headline).toBe("Not ready. 1 thing the naming of children depends on is missing, so do not rely on this lesson's names.");
    expect(levels(i).roll_call).toBe("warning");
  });
  test("nothing found wrong but a check could not be made: a Warning, never Ready", () => {
    const h = recordingHealth({ ...good(), tracks: null })!;
    expect(h.level).toBe("warning");
    expect(h.headline).toBe("Warning. Nothing was found missing, but 1 check could not be made.");
    expect(h.checks.find((c) => c.id === "mics_sent")!.level).toBe("unknown");
  });
  test("nothing in the result names a child", () => {
    const i = good();
    mics(i).enrol.roll_call = [turn(1, "group"), turn(2, "refused", "no_mic_heard", null), turn(3, "refused", "not_one_voice")];
    expect(JSON.stringify(recordingHealth(i))).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});

describe("the whole lesson", () => {
  test("Venus, 10 Dec 2026: started 38 minutes late, 52 of 90 minutes: Not ready, and it says both", () => {
    const i = good();
    B(i).coverage = { room_until_s: 3097.7, teacher_until_s: 3097.7 };
    i.recording = { scheduledStart: "2026-12-10T10:30:00Z", scheduledEnd: "2026-12-10T12:00:00Z", startedAt: "2026-12-10T11:08:22Z" };
    const c = check(i, "whole_lesson");
    expect(c.level).toBe("not_ready");
    expect(c.found).toBe("The room microphone recorded 52 minutes of the lesson's 90 minutes. The recording started 38 minutes after the lesson began.");
    expect(c.todo).toContain("before the lesson begins");
  });
  test("a few minutes short is a Warning; the limits are the stated ones", () => {
    const i = good();
    B(i).coverage.room_until_s = 5400 * (LIMITS.share.warn - 0.01);
    expect(check(i, "whole_lesson").level).toBe("warning");
    B(i).coverage.room_until_s = 5400 * LIMITS.share.warn;
    expect(check(i, "whole_lesson").level).toBe("ready");
    B(i).coverage.room_until_s = 5400 * (LIMITS.share.bad - 0.01);
    expect(check(i, "whole_lesson").level).toBe("not_ready");
  });
  test("ended early without a late start: the advice is about the end, not the start", () => {
    const i = good();
    B(i).coverage.room_until_s = 4000;
    const c = check(i, "whole_lesson");
    expect(c.found).not.toContain("after the lesson began");
    expect(c.todo).toContain("until the end of the lesson");
  });
  test("no recording row: could not be checked", () => {
    expect(check({ ...good(), recording: null }, "whole_lesson").level).toBe("unknown");
  });
});

describe("the teacher's microphone", () => {
  test("silent or missing: Not ready; hardly heard: Warning", () => {
    for (const [reason, level] of [["silent", "not_ready"], ["no_track", "not_ready"], ["little_speech", "warning"], ["not_measured", "warning"]] as const) {
      const i = good();
      mics(i).teacher_worn = false; mics(i).settings.teacher_ref = { ok: false, reason };
      expect(check(i, "teacher_mic").level).toBe(level);
    }
  });
  test("an older report that only says not worn: a Warning", () => {
    const i = good();
    mics(i).teacher_worn = false; delete mics(i).settings.teacher_ref;
    expect(check(i, "teacher_mic").level).toBe("warning");
  });
  test("worn, but it stopped well before the end: a Warning with the minutes", () => {
    const i = good();
    B(i).coverage.teacher_until_s = 5400 - 20 * 60;
    const c = check(i, "teacher_mic");
    expect(c.level).toBe("warning");
    expect(c.found).toBe("The teacher's microphone stopped 20 minutes before the end of the recording.");
  });
});

describe("the children's microphones", () => {
  test("a mic on the board with no file sent: Not ready, named", () => {
    const i = good();
    i.tracks = i.tracks!.filter((t) => t.track !== "mic3");
    const c = check(i, "mics_sent");
    expect(c.level).toBe("not_ready");
    expect(c.found).toStartWith("Mic 3 had a child on the mic board, but no file from it was sent.");
  });
  test("no mic file at all: Not ready", () => {
    const i = good();
    i.tracks = i.tracks!.filter((t) => !t.track.startsWith("mic")); i.seatedMics = [];
    expect(check(i, "mics_sent").level).toBe("not_ready");
  });
  test("still being added: a Warning", () => {
    const i = good();
    i.tracks!.find((t) => t.track === "mic2")!.importState = "importing";
    const c = check(i, "mics_sent");
    expect(c.level).toBe("warning");
    expect(c.found).toStartWith("Mic 2 is still being added.");
  });
  test("the board could not be read: Ready on what was sent, and it says what it does not know", () => {
    const c = check({ ...good(), seatedMics: null }, "mics_sent");
    expect(c.level).toBe("ready");
    expect(c.found).toContain("The mic board could not be read");
  });
  test("Jupiter, 10 Dec 2026: a fifth mic could not be lined up: a Warning; Not ready when a child sat at it", () => {
    const i = good();
    i.tracks!.push({ track: "mic5", importState: "complete" });
    mics(i).alignment.rejected = { mic5: "no_first_guess" };
    mics(i).alignment.tracks.mic5 = fit([], false, "no_first_guess");
    const c = check(i, "mics_lined_up");
    expect(c.level).toBe("warning");
    expect(c.found).toBe("Mic 5 could not be lined up with the room recording and was left out (no starting point could be found to line it up).");
    i.seatedMics = [...i.seatedMics!, "mic5"];
    const d = check(i, "mics_lined_up");
    expect(d.level).toBe("not_ready");
    expect(d.found).toEndWith("A child was at mic 5 on the mic board.");
  });
  test("no mic could be lined up: Not ready", () => {
    const i = good();
    mics(i).tracks = [];
    mics(i).alignment.rejected = { mic1: "no_first_guess", mic2: "track_too_short", mic3: "no_first_guess", mic4: "no_first_guess" };
    expect(check(i, "mics_lined_up").level).toBe("not_ready");
  });
  test("Jupiter, 10 Dec 2026: every mic begins 21 minutes in: a Warning that mentions the roll call", () => {
    const i = good();
    for (const m of ["mic1", "mic2", "mic3", "mic4"]) mics(i).alignment.tracks[m] = fit([file(-300, -10, false, "outside_the_room_recording"), file(1299, 3100), file(3100, 5400)]);
    const c = check(i, "mics_from_start");
    expect(c.level).toBe("warning");
    expect(c.found).toBe("The children's microphones have no sound for the first 22 minutes of the lesson. Anything said before that, a roll call too, was heard by the room microphone only.");
  });
  test("one late mic is named; a file left out does not count as its start", () => {
    const i = good();
    mics(i).alignment.tracks.mic2 = fit([file(0, 600, false, "track_too_short"), file(900, 5400)]);
    expect(check(i, "mics_from_start").found).toStartWith("Mic 2 has no sound for the first 15 minutes");
  });
});

describe("the voice roll call", () => {
  test("none done: a Warning", () => {
    const i = good();
    mics(i).enrol.roll_call = [];
    expect(check(i, "roll_call").level).toBe("warning");
  });
  test("Venus, 10 Dec 2026: 1 of 8 children, counted per child with the reasons", () => {
    const i = good();
    mics(i).enrol.roll_call = [
      turn(1, "refused", "not_one_voice", "mic2"), turn(1, "refused", "not_one_voice", "mic2"),
      turn(2, "refused", "too_little_speech", "mic3"), turn(2, "refused", "too_little_speech", "mic3"),
      turn(3, "refused", "no_mic_heard", null), turn(3, "refused", "no_mic_heard", null),
      turn(4, "refused", "no_mic_heard", null), turn(4, "refused", "no_mic_heard", null),
      turn(5, "group"), turn(5, "group"),
      turn(6, "refused", "no_mic_heard", null), turn(6, "refused", "no_mic_heard", null),
      turn(7, "refused", "not_one_voice", "mic4"), turn(7, "refused", "not_one_voice", "mic4"),
      turn(8, "refused", "too_little_speech", "mic4"), turn(8, "refused", "no_mic_heard", null),
    ];
    const c = check(i, "roll_call");
    expect(c.level).toBe("warning");
    expect(c.found).toBe("1 of 8 children's turns could be used. The others: 3 not heard on any child's microphone, 2 with another voice in the turn, 2 with too little speech.");
  });
  test("a child with one good part counts as used; nobody used: Not ready", () => {
    const i = good();
    mics(i).enrol.roll_call = [turn(1, "refused", "too_little_speech"), turn(1, "group")];
    expect(check(i, "roll_call").level).toBe("ready");
    mics(i).enrol.roll_call = [turn(1, "refused", "no_mic_heard", null), turn(2, "refused", "no_mic_heard", null)];
    expect(check(i, "roll_call").level).toBe("not_ready");
  });
});

describe("the voice step failed on the server", () => {
  test("it is the one thing said about voices, and the lesson is Not ready", () => {
    const i = good();
    const b = B(i);
    delete b.mics;
    b.settings.lark.voices_skipped = { error: "keyerror", at: "attribute.py:412" };
    const h = recordingHealth(i)!;
    expect(h.level).toBe("not_ready");
    expect(h.checks.map((c) => c.id)).toEqual(["whole_lesson", "mics_sent", "voice_step"]);
    expect(JSON.stringify(h)).not.toContain("keyerror");
    expect(h.checks[2].todo).toContain("Transcribe again");
  });
});

describe("words", () => {
  test("minutes and mic lists read as a person would say them", () => {
    expect([minutesWord(20), minutesWord(60), minutesWord(1299), minutesWord(3097.7)]).toEqual(["less than a minute", "1 minute", "22 minutes", "52 minutes"]);
    expect([micList(["mic2"]), micList(["mic3", "mic1"]), micList(["mic4", "mic1", "mic2"])]).toEqual(["mic 2", "mic 1 and mic 3", "mic 1, mic 2 and mic 4"]);
  });
});

describe("a list of lessons", () => {
  test("the trimmed parts give the same verdict as the whole body", () => {
    for (const edit of [(_: HealthInput) => {}, (i: HealthInput) => { mics(i).enrol.roll_call = []; }, (i: HealthInput) => { mics(i).teacher_worn = false; mics(i).settings.teacher_ref = { ok: false, reason: "silent" }; },
      (i: HealthInput) => { delete B(i).mics; B(i).settings.lark.voices_skipped = { error: "x", at: "y" }; }]) {
      const i = good(); edit(i);
      const b = B(i), m = b.mics ?? {};
      const parts = { lesson: b.lesson, coverage: b.coverage, skipped: b.settings?.lark?.voices_skipped ?? null, worn: m.teacher_worn ?? null, tracks: m.tracks ?? null,
        alignment: m.alignment ?? null, tref: m.settings?.teacher_ref ?? null, roll: m.enrol?.roll_call ?? null };
      expect(recordingHealth({ ...i, body: bodyFromParts(parts) })).toEqual(recordingHealth(i));
    }
  });
  test("the select names every part and nothing that could name a child but the roll call's rows", () => {
    for (const k of ["lesson", "coverage", "skipped", "worn", "tracks", "alignment", "tref", "roll"]) expect(HEALTH_PARTS_SELECT).toContain(`${k}:body->`);
    expect(HEALTH_PARTS_SELECT).not.toMatch(/->lines|->voice\b|speaking|map_suggestions/);
  });
  test("the summary line", () => {
    expect(healthSummary([])).toEqual({ level: null, title: "No lesson with a report to check yet." });
    expect(healthSummary(["ready", "ready"])).toEqual({ level: "ready", title: "2 of the last 2 lessons were Ready. The newest one: Ready." });
    expect(healthSummary(["not_ready", "ready", "warning"])).toEqual({ level: "not_ready", title: "1 of the last 3 lessons was Ready, 1 Not ready. The newest one: Not ready." });
    expect(healthSummary(["ready", "not_ready"]).level).toBe("warning");
    expect(healthSummary(["warning"])).toEqual({ level: "warning", title: "The last lesson: Warning." });
  });
});

describe("what real reports of 6 to 10 Dec 2026 showed", () => {
  test("an older report says worn without having checked for sound: not checked, so the lesson is not Ready", () => {
    const i = good();
    delete mics(i).settings.teacher_ref;
    const c = check(i, "teacher_mic");
    expect(c.level).toBe("unknown");
    expect(recordingHealth(i)!.level).toBe("warning");
  });
  test("Sun Class, 6 Dec: no teacher track at all, whatever the report says: Not ready", () => {
    const i = good();
    i.tracks = i.tracks!.filter((t) => t.track !== "teacher");
    expect(check(i, "teacher_mic").level).toBe("not_ready");
  });
  test("Jupiter, 8 Dec: microphones sent, the report made without them: Not ready, Transcribe again", () => {
    const i = good();
    delete B(i).mics;
    const c = check(i, "mics_lined_up");
    expect(c.level).toBe("not_ready");
    expect(c.found).toBe("The report was made without the children's microphones, although mic 1, mic 2, mic 3 and mic 4 were sent. Nobody is named in it.");
    expect(c.todo).toContain("Transcribe again");
  });
  test("Mars, 9 Dec: mic 5 on the board, never sent, listed by the report as not uploaded", () => {
    const i = good();
    i.seatedMics = [...i.seatedMics!, "mic5"];
    mics(i).alignment.rejected = { mic5: "not_uploaded_mic5" };
    expect(check(i, "mics_sent").level).toBe("not_ready");
    expect(check(i, "mics_lined_up").level).toBe("not_ready");
  });
});
