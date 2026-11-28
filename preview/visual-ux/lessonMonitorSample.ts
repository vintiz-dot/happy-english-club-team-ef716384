// The made-up lesson monitor report of Project Aurelia LI-WORKSPACE: a stored report body exactly as
// report.py + multimic.py write it (schema hec-lesson-monitor/1 with the Lark mics part), its voice groups and
// the invented children it names. Shared by AureliaLessonWorkspacePage.tsx and the teacher-lesson-report screen.
// It imports only a type, so the fixture modules can use it without pulling in a page.
import type { GroupRowIn } from "@/lib/lessonWorkspace";

export const KID = {
  pip: "11111111-0000-4000-8000-000000000001",
  rue: "22222222-0000-4000-8000-000000000002",
  tam: "33333333-0000-4000-8000-000000000003",
  ivo: "44444444-0000-4000-8000-000000000004",
  lin: "55555555-0000-4000-8000-000000000005",
};
export const NAMES: Record<string, string> = { [KID.pip]: "Pip Lantern", [KID.rue]: "Rue Marlow", [KID.tam]: "Tam Okoro", [KID.ivo]: "Ivo Brandt", [KID.lin]: "Lin Sato" };
export const nameOf = (id: string) => NAMES[id] ?? "a child";

// A five-minute lesson, lines every few seconds, as report.py + multimic.py write them.
const SCRIPT: [string, string | null, Record<string, unknown>?][] = [
  ["Good morning, everyone. Today we talk about animals.", "T"],
  ["Good morning!", null, { g: "G3" }],
  ["Who can tell me an animal that lives in the sea?", "T"],
  ["A dolphin!", null, { g: "G1" }],
  ["Yes, a dolphin. What does a dolphin eat?", "T"],
  ["It eats fish.", null, { g: "G2" }],
  ["Fish and small squid.", null, { m: KID.tam }],
  ["Great. Now, which animal is the biggest?", "T"],
  ["The blue whale is the biggest.", null, { g: "G4", src: "mic2" }],
  ["mm the elephant", null, { u: true, g: "G5" }],
  ["On land, yes, the elephant.", "T"],
  ["", null, { f: true, g: "G6" }],
  ["Can a penguin fly?", "T"],
  ["No, it can't fly. It can swim.", null, { g: "G1" }],
  ["It can't fly but it swims very fast.", null, { g: "G2", u: true }],
  ["Let's write three sentences with can and can't.", "T"],
  ["A giraffe can run.", null, { g: "G4", src: "mic2" }],
  ["A fish can't walk.", null, { g: "G7", src: "mic4" }],
  ["Lovely. Read yours to your partner.", "T"],
  ["I like zebras because they are stripy.", null, { m: KID.lin }],
];
export const LINES = SCRIPT.map(([text, who, extra], i) => {
  const t = 6 + i * 14;
  return { t, e: t + Math.min(11, 3 + text.length / 6), text: text || "(sound)", who, ...(extra ?? {}), ...(text ? {} : { f: true }) };
});

export const BODY = {
  schema: "hec-lesson-monitor/1",
  lesson: { duration_s: 300, offset_s: 4.5, unwritten_seconds: 24 },
  notes: [
    "Made by the computer from the room and lapel microphones. It can be wrong.",
    "Three stretches of the lesson were quiet for more than a minute.",
  ],
  lines: LINES,
  unwritten: [{ t: 200, e: 224, seconds: 24 }],
  flags: [
    { kind: "recorder_gap", t: 150, text: "The recorder marked a gap at 2:30." },
    { kind: "targets_not_written", text: "1 of 4 target words not written." },
    { kind: "teacher_mic_loud", t: 40, e: 44, text: "The teacher's microphone was very loud here." },
  ],
  targets: {
    source: "teacher",
    words: [
      { word: "dolphin", heard: true, times: [48, 62], teacher_mic: 1, room: 2 },
      { word: "whale", heard: true, times: [118], teacher_mic: 0, room: 1 },
      { word: "penguin", heard: true, times: [174, 188], teacher_mic: 1, room: 1 },
      { word: "octopus", heard: false, times: [] },
    ],
    structures: [{ name: "can / can't", count: 4, times: [174, 188, 230, 244] }],
  },
  patterns: { questions: 5, can_cant: 4, past_ed: 0 },
  talk_time: { teacher_pct: [52, 62], others_pct: [38, 48], timeline: "TTOTOOTTOO-TOTTOOTOOTOOTTOO-OTTO", step_s: 10 },
  coverage: { room_until_s: 300, teacher_until_s: 296 },
  voice: {
    groups: [
      { key: "G1" }, { key: "G2" }, { key: "G3" },
      { key: "G4", mic: "mic2", seated: [KID.rue, KID.ivo] },
      { key: "G5" }, { key: "G6" },
      { key: "G7", mic: "mic4", seated: [KID.lin] },
    ],
  },
  mics: {
    teacher_worn: true,
    engine: "lark-1",
    tracks: ["mic1", "mic2", "mic4"],
    alignment: {
      reference: "room",
      tracks: {
        mic1: { track: "mic1", ok: true, method: "gcc-phat", offset_s: 2.4113, drift_ppm: 11.4, residual_ms: 3.8, windows: 42, inliers: 39 },
        mic2: { track: "mic2", ok: true, method: "envelope", offset_s: -0.8, drift_ppm: 9.1, residual_ms: 6.2, windows: 40, inliers: 31 },
        mic3: { track: "mic3", ok: false, reason: "too_few_windows" },
        mic4: { track: "mic4", ok: true, method: "claps", offset_s: 1.02, drift_ppm: 12, residual_ms: 2.1, windows: 44, inliers: 43 },
      },
      rejected: { mic3: "too_few_windows" },
    },
    speaking: {
      teacher_s: 148.2,
      children_s: { [KID.pip]: 21.4, [KID.tam]: 9.8 },
      unknown_s: 38.5, overlap_s: 4.1, named_s: 31.2,
      by_mic: { mic2: { seconds: 22.3, probably: [KID.rue, KID.ivo], not_a_name: true }, mic4: { seconds: 8.0, probably: [KID.lin], not_a_name: true } },
      short_s: 1.2, short_share: 0.21,
    },
    map_suggestions: [{ suggested: KID.pip, mic: "mic1", seconds: 14.2, share: 0.66, board_mic: "mic3", from_s: 30 }],
    swaps: { by_voice: [], by_device: [], unnamed_segments: 0 },
    enrol: { turns: 0, groups: [], refused: [] },
  },
};

export const GROUPS: GroupRowIn[] = [
  { group_key: "G1", seconds: 9, line_count: 2, suggested_student: KID.pip, suggested_score: 0.71, answer: "child", student_id: KID.pip },
  { group_key: "G2", seconds: 8, line_count: 2, suggested_student: KID.tam, suggested_score: 0.58, answer: null, student_id: null },
  { group_key: "G3", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: "several", student_id: null },
  { group_key: "G4", seconds: 9, line_count: 2, suggested_student: null, suggested_score: null, answer: null, student_id: null },
  { group_key: "G5", seconds: 4, line_count: 1, suggested_student: null, suggested_score: null, answer: "unknown", student_id: null },
  { group_key: "G6", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: null, student_id: null },
  { group_key: "G7", seconds: 4, line_count: 1, suggested_student: null, suggested_score: null, answer: null, student_id: null },
];
