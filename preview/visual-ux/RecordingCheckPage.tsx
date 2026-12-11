// The "Recording check" panel (src/lib/recordingHealth.ts) on MADE-UP data shaped like real reports of 10 Dec 2026:
// a lesson with everything, one with things to look at, one that should not be relied on, and a failed voice step.
// Nothing is read; the ids are invented.
import { Page, PageHeader } from "@/components/aurelia";
import { RecordingCheck } from "@/components/lessonWorkspace/RecordingCheck";
import { recordingHealth, type HealthInput } from "@/lib/recordingHealth";

const KID = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const file = (from: number, to: number, ok = true, reason: string | null = null) => ({ ok, reason, room_from_s: from, room_to_s: to });
const fit = (files: ReturnType<typeof file>[], ok = true, reason: string | null = null) => ({ ok, reason, files });
const turn = (child: number, outcome: "group" | "refused", reason: string | null = null, mic: string | null = "mic1") =>
  ({ child: KID(child), part: "read", outcome, reason, mic, group: outcome === "group" ? "G1" : undefined, seconds: 30 });
const MICS = ["mic1", "mic2", "mic3", "mic4"];

const good = (): HealthInput => ({
  body: {
    lesson: { duration_s: 5400 }, coverage: { room_until_s: 5400, teacher_until_s: 5400 }, settings: { lark: {} },
    mics: {
      teacher_worn: true, tracks: MICS, settings: { teacher_ref: { ok: true, reason: null } },
      alignment: { rejected: {}, tracks: Object.fromEntries(MICS.map((m) => [m, fit([file(10, 5400)])])) },
      enrol: { roll_call: [turn(1, "group"), turn(2, "group"), turn(3, "group")] },
    },
  },
  recording: { scheduledStart: "2026-12-10T12:30:00Z", scheduledEnd: "2026-12-10T14:00:00Z", startedAt: "2026-12-10T12:25:00Z" },
  tracks: [{ track: "room", importState: null }, { track: "teacher", importState: null }, ...MICS.map((m) => ({ track: m, importState: "complete" }))],
  seatedMics: MICS,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const edit = (f: (i: any) => void): HealthInput => { const i = good(); f(i); return i; };

const CASES: [string, HealthInput][] = [
  ["Everything was recorded", good()],
  ["Mics switched on late, a fifth mic left out, no roll call", edit((i) => {
    for (const m of MICS) i.body.mics.alignment.tracks[m] = fit([file(1299, 5400)]);
    i.tracks.push({ track: "mic5", importState: "complete" });
    i.body.mics.alignment.rejected = { mic5: "no_first_guess" };
    i.body.mics.enrol.roll_call = [];
  })],
  ["Started 38 minutes late, teacher's microphone silent, 1 of 8 children heard", edit((i) => {
    i.body.coverage = { room_until_s: 3097.7, teacher_until_s: 3097.7 };
    i.recording = { scheduledStart: "2026-12-10T10:30:00Z", scheduledEnd: "2026-12-10T12:00:00Z", startedAt: "2026-12-10T11:08:22Z" };
    i.body.mics.teacher_worn = false; i.body.mics.settings.teacher_ref = { ok: false, reason: "silent" };
    i.seatedMics = [...MICS, "mic5"];
    i.body.mics.enrol.roll_call = [turn(1, "group"), turn(2, "refused", "not_one_voice"), turn(3, "refused", "no_mic_heard", null), turn(4, "refused", "no_mic_heard", null),
      turn(5, "refused", "too_little_speech"), turn(6, "refused", "no_mic_heard", null), turn(7, "refused", "not_one_voice"), turn(8, "refused", "no_mic_heard", null)];
  })],
  ["The voice step failed on the server", edit((i) => { delete i.body.mics; i.body.settings.lark.voices_skipped = { error: "keyerror", at: "x" }; })],
];

export default function RecordingCheckPage() {
  return (
    <div data-hec-theme="ivory" className="min-h-screen bg-hec-paper">
      <Page>
        <PageHeader title="Recording check" description="Made-up lessons. The panel as it stands on a lesson's Processing tab." />
        <div className="space-y-10">
          {CASES.map(([name, input]) => (
            <div key={name} className="space-y-2">
              <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{name}</p>
              <RecordingCheck health={recordingHealth(input)} headingAs="h2" divided={false} />
            </div>
          ))}
        </div>
      </Page>
    </div>
  );
}
