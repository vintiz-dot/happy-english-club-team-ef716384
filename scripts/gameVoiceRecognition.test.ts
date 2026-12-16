import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { arcadeHearPlan, arcadePhrases } from "../src/lib/arcade/judge";
import { planFor, soloPlan } from "../src/lib/arcade/levels";
import type { Question } from "../src/lib/arcade/types";
import type { DeviceProfile, InputDevice } from "../src/lib/recorder/devices";
import { cleanMicLabel, gameAudioConstraints, isRoomMic, isTeacherMic, pickClassMic } from "../src/lib/speakGames/classMic";

const REPO = resolve(import.meta.dir, "..");
const Q = (o: Partial<Question> = {}): Question => ({
  id: "q1",
  q: "What is it?",
  type: "say",
  answer: "",
  accept: [],
  options: [],
  explain: "",
  picture: "",
  level: 1,
  seconds: null,
  keywords: [],
  by: null,
  ...o,
});

// Exact input devices reported by the classroom laptop on 16 Dec 2026
const BOYA_DEFAULT: InputDevice = { deviceId: "default", groupId: "boya-grp", label: "Default - Microphone (BOYALINK) (2f05:1394)" };
const BOYA_COMM: InputDevice = { deviceId: "communications", groupId: "boya-grp", label: "Communications - Microphone (BOYALINK) (2f05:1394)" };
const BOYA_REAL: InputDevice = { deviceId: "boya-id", groupId: "boya-grp", label: "Microphone (BOYALINK) (2f05:1394)" };
const S500_REAL: InputDevice = { deviceId: "s500-id", groupId: "s500-grp", label: "Capture Input terminal (Anker PowerConf S500) (291a:3305)" };
const REALTEK_REAL: InputDevice = { deviceId: "realtek-id", groupId: "realtek-grp", label: "Microphone Array (Realtek(R) Audio)" };

const SAVED_PROFILE: DeviceProfile = {
  version: 1,
  installId: "inst-1",
  userId: "teacher-1",
  teacher: { deviceId: "boya-id", groupId: "boya-grp", label: "Microphone (BOYALINK) (2f05:1394)" },
  room: { deviceId: "s500-id", groupId: "s500-grp", label: "Capture Input terminal (Anker PowerConf S500) (291a:3305)" },
  checks: {},
  verifiedAt: "2026-12-16T12:00:00Z",
};

describe("Classroom mic selection for games", () => {
  it("picks the saved Class Recorder room microphone (Anker PowerConf S500) instead of Windows default BOYALINK", () => {
    const devs = [BOYA_DEFAULT, BOYA_COMM, BOYA_REAL, REALTEK_REAL, S500_REAL];
    const picked = pickClassMic(devs, { profile: SAVED_PROFILE });
    expect(picked.device?.deviceId).toBe("s500-id");
    expect(picked.why).toBe("recorder-room");
    expect(picked.isTeacherClipOn).toBe(false);
    expect(picked.real.map((d) => d.deviceId)).toEqual(["boya-id", "realtek-id", "s500-id"]);
  });

  it("picks Anker PowerConf S500 by speakerphone hint even before a recorder profile exists", () => {
    const devs = [BOYA_DEFAULT, BOYA_REAL, S500_REAL, REALTEK_REAL];
    const picked = pickClassMic(devs, {});
    expect(picked.device?.deviceId).toBe("s500-id");
    expect(picked.why).toBe("room-hint");
    expect(picked.isTeacherClipOn).toBe(false);
  });

  it("avoids the teacher BOYALINK lapel when the room speakerphone is unplugged", () => {
    const devs = [BOYA_DEFAULT, BOYA_REAL, REALTEK_REAL];
    const picked = pickClassMic(devs, { profile: SAVED_PROFILE });
    expect(picked.device?.deviceId).toBe("realtek-id");
    expect(picked.why).toBe("non-teacher");
    expect(picked.isTeacherClipOn).toBe(false);
  });

  it("honors an explicit teacher selection and flags if the teacher lapel is chosen or the only mic", () => {
    const pickedChosen = pickClassMic([BOYA_REAL, S500_REAL], {
      profile: SAVED_PROFILE,
      chosen: { deviceId: "boya-id", groupId: "boya-grp", label: BOYA_REAL.label },
    });
    expect(pickedChosen.device?.deviceId).toBe("boya-id");
    expect(pickedChosen.why).toBe("chosen");
    expect(pickedChosen.isTeacherClipOn).toBe(true);

    const pickedOnly = pickClassMic([BOYA_DEFAULT, BOYA_REAL], { profile: SAVED_PROFILE });
    expect(pickedOnly.device?.deviceId).toBe("boya-id");
    expect(pickedOnly.why).toBe("only-mic");
    expect(pickedOnly.isTeacherClipOn).toBe(true);
    expect(isRoomMic(S500_REAL, SAVED_PROFILE)).toBe(true);
    expect(isTeacherMic(BOYA_REAL, SAVED_PROFILE)).toBe(true);
  });

  it("cleans noisy Windows labels cleanly", () => {
    expect(cleanMicLabel(BOYA_DEFAULT.label)).toBe("Microphone (BOYALINK)");
    expect(cleanMicLabel(S500_REAL.label)).toBe("Capture Input terminal (Anker PowerConf S500)");
    expect(cleanMicLabel("")).toBe("Microphone");
  });

  it("disables browser WebRTC noise suppression & AGC in classroom games while keeping DSP for 1-on-1 home games", () => {
    const room = gameAudioConstraints({ classroom: true, deviceId: "s500-id", supported: { voiceIsolation: true } }) as Record<string, unknown>;
    expect(room.echoCancellation).toBe(false);
    expect(room.noiseSuppression).toBe(false);
    expect(room.autoGainControl).toBe(false);
    expect(room.voiceIsolation).toBe(false);
    expect(room.deviceId).toEqual({ exact: "s500-id" });

    const home = gameAudioConstraints({ classroom: false }) as Record<string, unknown>;
    expect(home.echoCancellation).toBe(true);
    expect(home.noiseSuppression).toBe(true);
    expect(home.autoGainControl).toBe(true);
    expect(home.deviceId).toBeUndefined();
  });
});

describe("Arcade continuous recognition plan", () => {
  const band0 = planFor(1); // Mars (Look 1, ages 5-6) -> band 0, keyWordPass = true
  const band2 = planFor(4); // Fluent -> band 2, keyWordPass = false
  const home = soloPlan(band2, true);

  it("treats 'It's a cat.' as open name recognition (not single-shot scripted recall) and boosts short answers", () => {
    const cat = Q({ answer: "It's a cat.", accept: ["a cat", "cat"] });
    const plan = arcadeHearPlan(cat, band0, false);
    expect(plan.kind).toBe("name");
    expect(plan.say).toBeNull();
    expect(plan.scripted).toBe(false);
    expect(plan.phrases).toEqual(["It's a cat.", "a cat", "cat"]);

    const tiger = Q({ answer: "It's a tiger." });
    expect(arcadePhrases(tiger, band0)).toEqual(["It's a tiger.", "tiger"]);
  });

  it("never exposes target phrases on grammar fix or ordering tasks", () => {
    const fix = Q({ type: "fix", q: "He go to school.", answer: "He goes to school." });
    const order = Q({ type: "order", answer: "My brother is taller than me." });
    expect(arcadeHearPlan(fix, band0)).toEqual({ kind: "fix", say: null, phrases: [], scripted: false });
    expect(arcadeHearPlan(order, band2)).toEqual({ kind: "fix", say: null, phrases: [], scripted: false });
  });

  it("uses open unscripted recognition for say-it-together and class read-aloud, reserving scripted echo for solo read", () => {
    const q = Q({ type: "read", q: "The cat sat on the mat.", answer: "The cat sat on the mat." });
    expect(arcadeHearPlan(q, band0, true).scripted).toBe(false);
    expect(arcadeHearPlan(q, band0, false).scripted).toBe(false);
    expect(arcadeHearPlan(q, home, false)).toEqual({
      kind: "echo",
      say: "The cat sat on the mat.",
      phrases: [],
      scripted: true,
    });
  });

  it("wires classroom mic + continuous arcade plan across class pages and listeners", () => {
    const listenSrc = readFileSync(resolve(REPO, "src/lib/speakGames/listen.ts"), "utf8");
    expect(listenSrc).toContain('claimMic("class-game", { exclusive: true })');
    expect(listenSrc).toContain("o.scripted ?? (!mic.classroom");
    const gamesSrc = readFileSync(resolve(REPO, "src/pages/TeacherGames.tsx"), "utf8");
    expect(gamesSrc).toContain("classroom: true");
    expect(gamesSrc).toContain("<ClassMicPicker");
    const speakSrc = readFileSync(resolve(REPO, "src/pages/TeacherSpeakGames.tsx"), "utf8");
    expect(speakSrc).toContain("classroom: true");
    expect(speakSrc).toContain("<ClassMicPicker");
  });
});
