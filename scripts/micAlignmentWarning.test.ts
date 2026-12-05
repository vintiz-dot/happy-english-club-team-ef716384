import { describe, expect, test } from "bun:test";
import { micAlignmentWarning, type MicsPart, type MicTrackFit } from "../src/lib/lessonWorkspace.ts";

const fit = (track: string, ok: boolean | null, reason: string | null = null): MicTrackFit => ({
  track, ok, reason, method: ok ? "envelope+gcc" : null, offsetS: null, driftPpm: null, residualMs: null, windows: null, inliers: null,
});
const mics = (fits: MicTrackFit[], rejected: Record<string, string> = {}): MicsPart => ({
  teacherWorn: true, engine: "lark-v1", tracks: fits.filter((f) => f.ok).map((f) => f.track), reference: "room", fits, rejected,
  swapsByVoice: [], swapsByDevice: [], unnamedSegments: null, mapSuggestions: [], enrolGroups: [],
});

describe("micAlignmentWarning (5 Dec 2026: no claps, warn only when a mic fails)", () => {
  test("nothing is said when every mic lined up", () => {
    expect(micAlignmentWarning(mics([fit("mic1", true), fit("mic2", true), fit("mic3", true), fit("mic4", true)]))).toBeNull();
    expect(micAlignmentWarning(null)).toBeNull();
  });
  test("one mic that did not match: which mic, why, what to check, how to try again", () => {
    const w = micAlignmentWarning(mics([fit("mic1", true), fit("mic3", false, "windows_disagree")]))!;
    expect(w.title).toBe("Mic 3 could not be lined up with the room microphone, so this report was made without it.");
    expect(w.mics).toHaveLength(1);
    expect(w.mics[0].why).toBe("the moments heard on both disagreed about the timing");
    expect(w.mics[0].check).toContain("right mic number");
    expect(w.after).toContain("Transcribe again with the mics");
    expect(w.title.toLowerCase()).not.toContain("clap");
  });
  test("a short track asks about the transmitter being on; rejected-only tracks count too", () => {
    const w = micAlignmentWarning(mics([fit("mic2", false, "track_too_short")], { mic4: "no_first_guess" }))!;
    expect(w.title).toBe("2 Lark mics could not be lined up with the room microphone, so this report was made without them.");
    expect(w.mics.map((x) => x.label)).toEqual(["Mic 2", "Mic 4"]);
    expect(w.mics[0].check).toContain("switched on");
    expect(w.mics[1].check).toContain("from this lesson");
  });
});
