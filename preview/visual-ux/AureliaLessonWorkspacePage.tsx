// Project Aurelia LI-WORKSPACE: every lesson workspace panel on MADE-UP data shaped exactly like the stored
// report body (hec-lesson-monitor/1 with the Lark mics part), voice groups and recorder states. No data is
// read, no audio exists: the player runs in its preview-only timer mode so the playhead and the highlighted
// line can be seen moving. Every name here is invented.
import { useMemo, useState, type ReactNode } from "react";
import { Page, PageHeader, Section, Split } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import { recordedLessonState } from "@/lib/recordedLessonState";
import { lessonLifecycle, monitorView } from "@/lib/lessonWorkspace";
import { useLessonAudio } from "@/hooks/useLessonAudio";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import {
  ChildSpeakingForRole, MicHealth, MonitorFlags, ProcessingLifecycle, RecordingPanel, SpeakerStrip, TargetWordsPanel, TranscriptPlayer,
} from "@/components/lessonWorkspace";
import { BODY, GROUPS, nameOf } from "./lessonMonitorSample";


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
      // the showcase is the lesson's own teacher (&login=other: a login that cannot see recordings or the report)
      canListen: new URLSearchParams(location.search).get("login") === "other" ? "no" : "yes",
      reportReadable: new URLSearchParams(location.search).get("login") === "other" ? "no" : "yes",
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
