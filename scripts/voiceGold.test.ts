// The voice test set's page, its pure part (src/lib/voiceGold.ts): reading what the database functions send, where a
// turn sits in the stored audio, and the words. Owner, 11 Dec 2026, the outside review. Everybody here is made up.
import { describe, expect, test } from "bun:test";
import {
  answerWords, clipPlan, clipSources, micWords, parseAnswers, parseCard, parseProgress, progressLines, spanWords, type GoldCard, type TrackChunk,
} from "../src/lib/voiceGold";

const ID = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const raw = (over: Record<string, unknown> = {}) => ({
  id: ID(1), recording_id: ID(2), session_id: ID(3), class_name: "Class A", session_date: "2026-12-08", mic: "mic3",
  a_s: 754.2, e_s: 757.9, mic_a_s: 2301.7, mic_e_s: 2305.4, offset_s: 299.5, duration_s: 5400,
  children: [{ id: ID(4), name: "Child One" }, { id: ID(5), name: "Child Two" }], ...over,
});
const card = (over: Record<string, unknown> = {}): GoldCard => parseCard(raw(over))!;

describe("reading a turn", () => {
  test("a turn as the database sends it", () => {
    expect(card()).toEqual({
      id: ID(1), recordingId: ID(2), sessionId: ID(3), className: "Class A", sessionDate: "2026-12-08", mic: "mic3",
      aS: 754.2, eS: 757.9, micAS: 2301.7, micES: 2305.4, offsetS: 299.5,
      children: [{ id: ID(4), name: "Child One" }, { id: ID(5), name: "Child Two" }],
    });
  });
  test("numbers that arrive as text (numeric columns) are read", () => {
    const c = card({ a_s: "754.20", e_s: "757.90", offset_s: "0" });
    expect([c.aS, c.eS, c.offsetS]).toEqual([754.2, 757.9, 0]);
  });
  test("no turn, or a turn without its times, is null", () => {
    for (const v of [null, undefined, "x", {}, raw({ id: null }), raw({ a_s: null }), raw({ e_s: 700 }), raw({ mic: "" })]) expect(parseCard(v)).toBeNull();
  });
  test("a mic time is used only when both ends are there and in order", () => {
    expect([card({ mic_a_s: null }).micAS, card({ mic_a_s: null }).micES]).toEqual([null, null]);
    expect(card({ mic_e_s: 2000 }).micAS).toBeNull();
  });
  test("a child without a name or an id is left out", () => {
    expect(card({ children: [{ id: ID(4), name: "Child One" }, { id: ID(5) }, null, "x"] }).children).toEqual([{ id: ID(4), name: "Child One" }]);
  });
});

describe("where a turn is in the stored audio", () => {
  const parts: TrackChunk[] = [0, 1, 2].map((i) => ({ storage_path: `p${i}`, t_start_ms: i * 240000, t_end_ms: (i + 1) * 240000 }));
  test("the part that holds the start, and seconds inside it", () => {
    expect(clipPlan(parts, 250, 253.5)).toEqual({ path: "p1", startAt: 10, stopAt: 13.5, cut: false });
  });
  test("two seconds around it, never before the part's start", () => {
    expect(clipPlan(parts, 250, 253.5, 2)).toEqual({ path: "p1", startAt: 8, stopAt: 15.5, cut: false });
    expect(clipPlan(parts, 241, 243, 2)!.startAt).toBe(0);
  });
  test("a turn that runs past its part stops at the part's end and says so", () => {
    expect(clipPlan(parts, 478, 482)).toEqual({ path: "p1", startAt: 238, stopAt: 240, cut: true });
  });
  test("a moment no part holds, or an empty span, cannot be played", () => {
    expect(clipPlan(parts, 800, 803)).toBeNull();
    expect(clipPlan([], 10, 12)).toBeNull();
    expect(clipPlan(parts, 10, 10)).toBeNull();
  });
  test("the mic plays at its own time; the room at lesson time plus the report's offset", () => {
    expect(clipSources(card())).toEqual({ mic: { track: "mic3", fromS: 2301.7, toS: 2305.4 }, room: { track: "room", fromS: 1053.7, toS: 1057.4 } });
  });
  test("without a mic time only the room; without an offset the room cannot be placed", () => {
    expect(clipSources(card({ mic_a_s: null, mic_e_s: null })).mic).toBeNull();
    expect(clipSources(card({ offset_s: null })).room).toBeNull();
    expect(clipSources(card({ offset_s: 0 })).room).toEqual({ track: "room", fromS: 754.2, toS: 757.9 });
  });
});

describe("words", () => {
  test("a turn's place", () => {
    expect(micWords("mic3")).toBe("Lark mic 3");
    expect(spanWords(754.2, 757.9)).toBe("12:34 to 12:37 (3.7 seconds)");
    expect(spanWords(60, 61)).toBe("1:00 to 1:01 (1 second)");
  });
  test("the two answers of a disputed turn, in words, with no person in them", () => {
    const a = parseAnswers([{ kind: "child", student_id: ID(4), among: [] }, { kind: "several", student_id: null, among: [ID(5), ID(9)] }, { kind: "nonsense" }, null]);
    expect(a.length).toBe(2);
    expect(a.map((x) => answerWords(x, card().children))).toEqual(["Child One", "Several at once (Child Two, a child no longer listed)"]);
    expect(answerWords({ kind: "teacher", studentId: null, among: [] }, [])).toBe("The teacher");
  });
  test("progress, as counted", () => {
    const p = parseProgress({ target: 300, turns: 450, final: 120, agreed: 110, third: 10, disputed: 6, one: 80, none: 244, mine: 150, for_me: 300, audio_gone_open: 0, final_one_voice: 95 })!;
    expect(progressLines(p)).toEqual([
      "120 of 300 hand-checked turns are final (450 proposed). 95 of them are one clear voice, which is what a name is judged on.",
      "300 turns wait for your answer; 80 turns have one answer and need a second person; 6 turns have two different answers and need a third look.",
    ]);
  });
  test("one of each reads as one", () => {
    const p = parseProgress({ turns: 3, final: 0, for_me: 1, one: 1, disputed: 1, audio_gone_open: 1 })!;
    expect(progressLines(p)[1]).toBe("1 turn waits for your answer; 1 turn has one answer and needs a second person; 1 turn has two different answers and needs a third look.");
    expect(progressLines(p)[2]).toBe("1 turn can no longer be answered: the lesson's audio has been deleted.");
    expect(p.target).toBe(300);
  });
  test("nothing proposed yet says so; something that is not progress is null", () => {
    expect(progressLines(parseProgress({ turns: 0 })!)).toEqual(["No turn has been proposed yet. The lesson server proposes them; nothing is asked until then."]);
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress({})).toBeNull();
  });
});
