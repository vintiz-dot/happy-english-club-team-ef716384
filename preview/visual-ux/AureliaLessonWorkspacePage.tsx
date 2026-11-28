// Project Aurelia LI-WORKSPACE: every lesson workspace panel on MADE-UP data shaped exactly like the stored
// report body (hec-lesson-monitor/1 with the Lark mics part), voice groups and recorder states. No data is
// read, no audio exists: the player runs in its preview-only timer mode so the playhead and the highlighted
// line can be seen moving. Every name here is invented.
import { useMemo, useState, type ReactNode } from "react";
import { Page, PageHeader, Section, Split } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import { recordedLessonState } from "@/lib/recordedLessonState";
import { lessonLifecycle, monitorView, type GroupRowIn } from "@/lib/lessonWorkspace";
import { useLessonAudio } from "@/hooks/useLessonAudio";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import {
  ChildSpeakingForRole, MicHealth, MonitorFlags, ProcessingLifecycle, RecordingPanel, SpeakerStrip, TargetWordsPanel, TranscriptPlayer,
} from "@/components/lessonWorkspace";

const KID = {
  pip: "11111111-0000-4000-8000-000000000001",
  rue: "22222222-0000-4000-8000-000000000002",
  tam: "33333333-0000-4000-8000-000000000003",
  ivo: "44444444-0000-4000-8000-000000000004",
  lin: "55555555-0000-4000-8000-000000000005",
};
const NAMES: Record<string, string> = { [KID.pip]: "Pip Lantern", [KID.rue]: "Rue Marlow", [KID.tam]: "Tam Okoro", [KID.ivo]: "Ivo Brandt", [KID.lin]: "Lin Sato" };
const nameOf = (id: string) => NAMES[id] ?? "a child";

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
const LINES = SCRIPT.map(([text, who, extra], i) => {
  const t = 6 + i * 14;
  return { t, e: t + Math.min(11, 3 + text.length / 6), text: text || "(sound)", who, ...(extra ?? {}), ...(text ? {} : { f: true }) };
});

const BODY = {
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

const GROUPS: GroupRowIn[] = [
  { group_key: "G1", seconds: 9, line_count: 2, suggested_student: KID.pip, suggested_score: 0.71, answer: "child", student_id: KID.pip },
  { group_key: "G2", seconds: 8, line_count: 2, suggested_student: KID.tam, suggested_score: 0.58, answer: null, student_id: null },
  { group_key: "G3", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: "several", student_id: null },
  { group_key: "G4", seconds: 9, line_count: 2, suggested_student: null, suggested_score: null, answer: null, student_id: null },
  { group_key: "G5", seconds: 4, line_count: 1, suggested_student: null, suggested_score: null, answer: "unknown", student_id: null },
  { group_key: "G6", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: null, student_id: null },
  { group_key: "G7", seconds: 4, line_count: 1, suggested_student: null, suggested_score: null, answer: null, student_id: null },
];

type Viewer = "teacher" | "admin" | "nobody";
type LifeKey = "recording" | "uploading" | "failed" | "queued" | "retry" | "refused" | "ready" | "gone" | "building" | "approved";

const LIFE: Record<LifeKey, { rec: Parameters<typeof recordedLessonState>[0]; draft: "building" | "ready" | "failed" | null; approved: boolean; lark?: { importing: number; complete: number } }> = {
  recording: { rec: { status: "recording", audioDeleted: false, hasReport: false, run: null, recordedS: 1500, lessonS: 3600 }, draft: null, approved: false },
  uploading: { rec: { status: "uploading", audioDeleted: false, hasReport: false, run: null, recordedS: 3500, lessonS: 3600 }, draft: null, approved: false },
  failed: { rec: { status: "abandoned", abandonReason: "the browser tab was closed", audioDeleted: false, hasReport: false, run: null, recordedS: 1260, lessonS: 3600 }, draft: null, approved: false },
  queued: { rec: { status: "complete", audioDeleted: false, hasReport: false, run: null, recordedS: 3540, lessonS: 3600 }, draft: null, approved: false, lark: { importing: 1, complete: 2 } },
  retry: { rec: { status: "complete", audioDeleted: false, hasReport: false, run: { outcome: "failed", reason: "provider_timeout" }, recordedS: 3540, lessonS: 3600 }, draft: null, approved: false },
  refused: { rec: { status: "complete", audioDeleted: false, hasReport: false, run: { outcome: "refused", reason: "consent_missing" }, recordedS: 3540, lessonS: 3600 }, draft: null, approved: false },
  ready: { rec: { status: "complete", audioDeleted: false, hasReport: true, run: null, recordedS: 3540, lessonS: 3600 }, draft: null, approved: false, lark: { importing: 0, complete: 3 } },
  gone: { rec: { status: "deleted", audioDeleted: true, hasReport: false, run: null, recordedS: 3540, lessonS: 3600 }, draft: null, approved: false },
  building: { rec: { status: "complete", audioDeleted: false, hasReport: true, run: null, recordedS: 3540, lessonS: 3600 }, draft: "building", approved: false },
  approved: { rec: { status: "complete", audioDeleted: true, hasReport: true, run: null, recordedS: 3540, lessonS: 3600 }, draft: "ready", approved: true },
};

function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
            className={cn("min-h-hec-target rounded-hec-md border px-3 text-hec-small font-medium", FOCUS,
              value === v ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken")}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <div data-hec-theme="ivory" className="min-h-screen bg-hec-paper">{children}</div>;
}

export default function AureliaLessonWorkspacePage() {
  const [viewer, setViewer] = useState<Viewer>("teacher");
  const [audioState, setAudioState] = useState<"present" | "deleted">("deleted");
  const [lifeKey, setLifeKey] = useState<LifeKey>("ready");

  const access: MonitorAccess = viewer === "teacher" ? "visible" : viewer === "admin" ? "not_own_teacher" : "none_readable";
  const role = viewer === "teacher" ? "teacher" : viewer === "admin" ? "admin" : "family";

  const view = useMemo(() => monitorView({ body: BODY, groups: GROUPS, nameOf }), []);
  const lifecycle = useMemo(() => {
    const L = LIFE[lifeKey];
    return lessonLifecycle({
      recording: recordedLessonState(L.rec),
      recordingRead: "ok",
      recordedS: L.rec.recordedS,
      abandonReason: L.rec.abandonReason ?? null,
      runReason: L.rec.run?.reason ?? null,
      lark: L.lark ?? null,
      draft: L.draft,
      approvedAt: L.approved ? "2026-11-20T10:00:00Z" : null,
      runsVisible: viewer === "admin",
    });
  }, [lifeKey, viewer]);

  // No audio source: the preview-only timer moves the playhead. "deleted" also shows the deleted state.
  const audio = useLessonAudio({ recordingId: null, offsetS: view.offsetS, durationS: view.durationS, deleted: audioState === "deleted", simulate: true });
  const seek = (t: number) => audio.seek(t, true);
  const playing = audio.status === "playing";

  return (
    <Frame>
      <Page variant="wide">
        <PageHeader
          eyebrow="Preview · made-up data"
          title="Lesson workspace"
          description="Sea animals · Thu 26 Nov 2026, 17:30. Every panel below is drawn from invented data shaped like the stored report."
        />
        <Section title="Preview switches" size="md" divided={false}>
          <div className="grid gap-4 md:grid-cols-3">
            <Choice legend="Viewer" value={viewer} onChange={setViewer}
              options={[["teacher", "Lesson's teacher"], ["admin", "Admin"], ["nobody", "Nobody (family)"]]} />
            <Choice legend="Audio" value={audioState} onChange={setAudioState}
              options={[["present", "Present (timer)"], ["deleted", "Deleted"]]} />
            <Choice legend="Lifecycle" value={lifeKey} onChange={setLifeKey}
              options={(Object.keys(LIFE) as LifeKey[]).map((k) => [k, k])} />
          </div>
        </Section>

        <Split
          ratio="8-4"
          asideLabel="Processing and microphones"
          main={
            <>
              <RecordingPanel audio={audio} divided={false} />
              <SpeakerStrip view={view} access={access} position={audio.position} />
              <TranscriptPlayer view={view} access={access} position={audio.position} playing={playing} canSeek={audio.canSeek} onSeek={seek} />
              <MonitorFlags view={view} access={access} canSeek={audio.canSeek} onSeek={seek} />
              <TargetWordsPanel view={view} access={access} canSeek={audio.canSeek} onSeek={seek} />
            </>
          }
          aside={
            <>
              <ProcessingLifecycle lifecycle={lifecycle} audio={audioState === "deleted" ? "deleted" : "present"} onPaste={() => undefined} divided={false} />
              <ChildSpeakingForRole role={role} view={view} access={access} nameOf={nameOf} />
              <MicHealth view={view} access={access} nameOf={nameOf} />
            </>
          }
        />
      </Page>
    </Frame>
  );
}
