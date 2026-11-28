import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  EmptyState, ErrorState, FOCUS, Section, SkeletonCard, StatusBadge, TextLink, UnderlineTabs, UnderlineTabsContent,
} from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import LessonRecord from "@/components/lessonReports/LessonRecord";
import { VoiceGroups } from "@/components/lessonMonitor/VoiceGroups";
import { useAuth } from "@/hooks/useAuth";
import { useLessonWorkspace, type LessonWorkspaceData } from "@/hooks/useLessonWorkspace";
import { useLessonAudio } from "@/hooks/useLessonAudio";
import { useMyPilotClasses, useReport, useVoiceGroups } from "@/hooks/useLessonMonitor";
import { toReportView } from "@/lib/lessonMonitor";
import { groupHints, hasVoices, lineVoices, type GroupRow } from "@/lib/lessonMonitorVoices";
import { monitorView, recordingRowState, type GroupRowIn, type MonitorView } from "@/lib/lessonWorkspace";
import { RecordingPanel } from "./RecordingPanel";
import { TranscriptPlayer } from "./TranscriptPlayer";
import { SpeakerStrip } from "./SpeakerStrip";
import { ProcessingLifecycle } from "./ProcessingLifecycle";
import { MonitorFlags } from "./MonitorFlags";
import { TargetWordsPanel } from "./TargetWordsPanel";
import { MicHealth } from "./MicHealth";
import { ChildSpeaking } from "./ChildSpeaking";
import { MonitorNotice } from "./speakerKinds";

/**
 * The lesson workspace (Project Aurelia, LI-INTEGRATION): one lesson's report and everything recorded for
 * it, on the one lesson report page. Five regions in UnderlineTabs, mirrored in `?view=`:
 *   report      the lesson report editor (passed in by the page, unchanged; the first thing a teacher meets)
 *   recording   the player, who spoke when, the transcript; then "What was recorded" (LessonRecord)
 *   noticed     the monitor's notes and flags, target words
 *   speakers    per-child seconds (staff only) and naming the voice groups (VoiceGroups, as the pilot mounts it)
 *   processing  where the lesson stands, the microphones
 *
 * Tabs, not a Split: the editor is long and is the main task, and the transcript needs the width; side by
 * side would squeeze both, and a phone stacks them anyway. One region at a time keeps the editor first.
 *
 * Who sees what is the database's: the monitor panels render only from a lesson_monitor_reports row the
 * caller's own read returned (the lesson's own teacher). Anyone else meets one honest line in their place.
 * The player plays only for that same teacher (the pilot reader's rule): an admin is not given playback here.
 *
 * The one write, kept from the pilot reader: when the lesson's own teacher first opens a monitor region, the
 * report is read through useLessonMonitor.useReport, which marks it opened exactly as the pilot reader does
 * (same rpc, same row, same caller, same condition). Nothing else here writes; VoiceGroups saves through its
 * own hook, unchanged.
 */
export const WORKSPACE_VIEWS = ["report", "recording", "noticed", "speakers", "processing"] as const;
export type WorkspaceView = (typeof WORKSPACE_VIEWS)[number];

/** `?view=`: missing or unknown falls back to the report. */
export function readWorkspaceView(raw: string | null): WorkspaceView {
  return (WORKSPACE_VIEWS as readonly string[]).includes(raw ?? "") ? (raw as WorkspaceView) : "report";
}

/** The regions above which the player sits: each can seek. */
const PLAYER_VIEWS: WorkspaceView[] = ["recording", "noticed", "speakers"];

/**
 * The incoming region fades in at duration-hec-tab; nothing else moves. Off at motion level "off" and under
 * reduced motion. A region Radix mounts on selection fades on mount; the always-mounted report fades when it
 * becomes active again (`fadeOnMount={false}`, so the page's first paint does not fade the editor).
 */
function CrossFade({ active, fadeOnMount = true, children }: { active: boolean; fadeOnMount?: boolean; children: ReactNode }) {
  const level = useMotionLevel();
  const [shown, setShown] = useState(() => !(fadeOnMount && active && level !== "off"));
  const first = useRef(true);
  useEffect(() => {
    const isFirst = first.current;
    first.current = false;
    if (isFirst && !fadeOnMount) return;
    if (!active || level === "off") { setShown(true); return; }
    if (!isFirst) setShown(false);
    let b = 0;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShown(true)); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, [active, level]);
  return (
    <div className={cn(
      level !== "off" && "transition-opacity duration-hec-tab ease-hec motion-reduce:transition-none",
      shown ? "opacity-100" : "opacity-0",
    )}>
      {children}
    </div>
  );
}

/** The lifecycle's headline as a chip, for the page header. Same query as the workspace (react-query shares it). */
export function LessonLifecycleChip({ sessionId }: { sessionId: string }) {
  const ws = useLessonWorkspace(sessionId);
  const life = ws.data?.lifecycle;
  if (!life || !ws.data?.lesson) return null;
  return <StatusBadge tone={life.tone}>{life.headline}</StatusBadge>;
}

/** What stands where a monitor panel would be when the caller has no report to open. Never "nothing recorded" for a reader who cannot see. */
function MonitorAbsent({ d, what }: { d: LessonWorkspaceData; what: string }) {
  // An admin: the office never reads a monitor report, whatever was recorded.
  if (d.monitorAccess === "not_own_teacher") return <MonitorNotice access="not_own_teacher" what={what} />;
  // The recorder's rows were read and there is none: truly no recording. (Unreadable rows are not "none".)
  if (!d.recording && d.lifecycle.steps[0]?.state === "skipped") {
    return <EmptyState compact kind="none" title="No recording for this lesson"
      body="Nothing was recorded in class for this lesson, so the lesson monitor has nothing to show. A pasted transcript can still feed the report." />;
  }
  // A recording exists but has no transcript yet (or will not get one): its state, in the lifecycle's words.
  const row = d.recording ? recordingRowState(d.lifecycle) : null;
  if (row && row.tone !== "success") {
    const waiting = row.state === "current" || row.state === "later";
    return (
      <div className="space-y-3">
        <EmptyState compact kind={waiting ? "processing" : "none"}
          title={`${row.title}: ${row.stateWord.toLowerCase()}`} body={row.detail} />
        <MonitorNotice access={d.monitorAccess} what={what} />
      </div>
    );
  }
  return <MonitorNotice access={d.monitorAccess} what={what} />;
}

function RegionLoading() {
  return (
    <div className="space-y-4">
      <SkeletonCard lines={3} label="Loading what was recorded for this lesson" />
      <SkeletonCard lines={2} />
    </div>
  );
}

export interface LessonWorkspaceProps {
  sessionId: string;
  /** The lesson report editor, rendered unchanged as the first region. */
  report: ReactNode;
}

export function LessonWorkspace({ sessionId, report }: LessonWorkspaceProps) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = readWorkspaceView(params.get("view"));
  const { role } = useAuth() as any;

  const ws = useLessonWorkspace(sessionId);
  const d = ws.data;
  const visible = d?.monitorAccess === "visible";
  const reportId = visible ? d?.report?.id ?? null : null;

  // The lesson's own teacher opened a monitor region: from then on the report is read as the pilot reader
  // reads it, which marks it opened (useReport), and gives the raw body VoiceGroups needs.
  const [monitorSeen, setMonitorSeen] = useState(false);
  useEffect(() => {
    if (visible && view !== "report") setMonitorSeen(true);
  }, [visible, view]);
  const opened = useReport(monitorSeen ? reportId : null);
  const body = opened.data?.body;
  const groupsQ = useVoiceGroups(body && hasVoices(body) ? reportId : null);

  // Stable references: the playhead re-renders this component many times a second, and the transcript's
  // view must not be rebuilt on every tick.
  const roster = useMemo(() => d?.roster ?? [], [d?.roster]);
  const nameOf = useMemo(() => {
    const m = new Map(roster.map((k) => [k.id, k.name]));
    return (id: string) => m.get(id) ?? "a child";
  }, [roster]);

  // After a voice group is named, its rows refetch (VoiceGroups' own save path): the speaker chips follow.
  const view0: MonitorView | null = useMemo(() => {
    if (body && groupsQ.data) return monitorView({ body, groups: groupsQ.data as unknown as GroupRowIn[], nameOf });
    return d?.monitor ?? null;
  }, [body, groupsQ.data, nameOf, d?.monitor]);

  const pilotView = useMemo(() => (body ? toReportView(body) : null), [body]);
  const voices = useMemo(() => (body ? lineVoices(body) : []), [body]);
  const hints = useMemo(() => (body ? groupHints(body) : new Map()), [body]);

  const audio = useLessonAudio({
    recordingId: visible ? d?.report?.recordingId ?? d?.recording?.id ?? null : null,
    offsetS: d?.monitor?.offsetS ?? 0,
    durationS: d?.monitor?.durationS ?? null,
    deleted: d?.audio === "deleted",
  });
  const seek = (t: number) => audio.seek(t, true);
  const showPlayer = visible && PLAYER_VIEWS.includes(view);

  // Nothing plays behind a region that has no controls for it.
  const pauseRef = useRef(audio.pause);
  pauseRef.current = audio.pause;
  useEffect(() => {
    if (!PLAYER_VIEWS.includes(view)) pauseRef.current();
  }, [view]);

  const pilot = useMyPilotClasses(role === "teacher");
  const showPilotLink = role === "teacher" && (visible || (pilot.data ?? []).length > 0);

  const changeView = (next: string) => {
    const value = readWorkspaceView(next);
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("view", value);
      return p;
    }, { replace: true });
  };

  const paste = `/teacher/recorder?tab=transcripts&lesson=${sessionId}${d?.lesson?.classId ? `&class=${d.lesson.classId}` : ""}`;
  const openToName = visible ? (groupsQ.data ?? (d?.groups as unknown as GroupRow[] | undefined) ?? []).filter((g) => !g.answer).length : 0;
  const flagCount = visible && view0 && view0.status !== "refused" ? view0.flags.length : 0;

  const items = [
    { value: "report", label: "Report" },
    { value: "recording", label: "Recording" },
    { value: "noticed", label: "Noticed", count: flagCount > 0 ? flagCount : undefined },
    { value: "speakers", label: "Who spoke", count: openToName > 0 ? openToName : undefined },
    { value: "processing", label: "Processing" },
  ];

  const pilotLink = showPilotLink ? (
    <p className="mt-8 border-t border-hec-line pt-4 text-hec-small text-hec-ink-soft">
      {visible
        ? "Still only in the lesson monitor: pilot feedback on this report, deleting this report, target words for coming lessons, and stopping the monitor for a class."
        : "Still only in the lesson monitor: target words for coming lessons, and stopping the monitor for a class."}{" "}
      <TextLink to="/teacher/lesson-reports" arrow>Open the lesson monitor</TextLink>
    </p>
  ) : null;

  /** The region's body while the workspace read is loading or failed; null when ready. */
  const gate = (): ReactNode => {
    if (ws.isLoading) return <RegionLoading />;
    if (ws.isError || !d) {
      return <ErrorState title="What was recorded for this lesson could not be loaded"
        body="The lesson report itself is not affected." onRetry={() => void ws.refetch()} retrying={ws.isFetching} />;
    }
    return null;
  };

  return (
    <UnderlineTabs label="Lesson report regions" value={view} onValueChange={changeView} items={items}>
      {/* The player stays mounted (it holds the <audio>); it shows above the regions that can seek. */}
      {visible ? (
        <div className={cn("mt-6", !showPlayer && "hidden")}>
          <RecordingPanel audio={audio} title="Recording" headingAs="h2" divided={false} />
        </div>
      ) : null}

      {/* The editor stays mounted so no edit, upload or confirmation is lost when another region is opened. */}
      <UnderlineTabsContent value="report" forceMount className="data-[state=inactive]:hidden">
        <CrossFade active={view === "report"} fadeOnMount={false}>{report}</CrossFade>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="recording">
        <CrossFade active={view === "recording"}>
          {gate() ?? (d ? (
            <div className="space-y-8">
              {visible ? (
                <>
                  <SpeakerStrip view={view0} access={d.monitorAccess} position={audio.position} headingAs="h2" />
                  <TranscriptPlayer view={view0} access={d.monitorAccess} position={audio.position}
                    playing={audio.status === "playing"} canSeek={audio.canSeek} onSeek={seek} headingAs="h2" />
                </>
              ) : (
                <Section title="Lesson monitor" as="h2" size="md" divided={false}>
                  <MonitorAbsent d={d} what="transcript and recording" />
                </Section>
              )}
              <WhatWasRecorded sessionId={sessionId} supersededByMonitor={visible && !!view0 && view0.lines.length > 0} />
            </div>
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="noticed">
        <CrossFade active={view === "noticed"}>
          {gate() ?? (d ? (
            visible && (!view0 || view0.status === "refused") ? (
              <Section title="What the monitor noticed" as="h2" size="md">
                <EmptyState compact kind={view0 ? "forbidden" : "none"}
                  title={view0 ? "This report cannot be shown" : "Nothing to show"}
                  body={view0
                    ? "The report carries a field that could point at a child, so the screen shows none of it. Tell the school's admin."
                    : "The lesson monitor's report for this lesson has no content."} />
              </Section>
            ) : visible ? (
              <div className="space-y-8">
                <MonitorFlags view={view0} access={d.monitorAccess} canSeek={audio.canSeek} onSeek={seek} headingAs="h2" />
                <TargetWordsPanel view={view0} access={d.monitorAccess} canSeek={audio.canSeek} onSeek={seek} headingAs="h2" />
              </div>
            ) : (
              <Section title="What the monitor noticed" as="h2" size="md" divided={false}>
                <MonitorAbsent d={d} what="notes, flags and target words" />
              </Section>
            )
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="speakers">
        <CrossFade active={view === "speakers"}>
          {gate() ?? (d ? (
            <div className="space-y-8">
              <ChildSpeaking view={view0} access={d.monitorAccess} nameOf={nameOf} headingAs="h2" divided={visible} />
              {visible ? (
                body && pilotView && groupsQ.data && groupsQ.data.length > 0 && reportId ? (
                  // Mounted exactly as the pilot reader mounts it: the same props, the same save path.
                  <div className="border-t border-hec-line pt-6 lg:pt-8">
                    <VoiceGroups reportId={reportId} rows={groupsQ.data} voices={voices} lines={pilotView.lines} kids={roster}
                      nameOf={nameOf} play={audio.canSeek ? (t) => audio.seek(t, true) : undefined} hints={hints} />
                  </div>
                ) : (
                  <Section title="Voices in this lesson" as="h2" size="md">
                    {(!opened.isSuccess && !opened.isError) || (body && hasVoices(body) && groupsQ.isLoading) ? (
                      <SkeletonCard lines={3} label="Loading the voice groups" />
                    ) : opened.isError ? (
                      <ErrorState title="The voice groups could not be loaded" onRetry={() => void opened.refetch()} retrying={opened.isFetching} />
                    ) : (
                      <EmptyState compact kind="none" title="No voice groups to name"
                        body="The computer grouped no voices for this lesson's report." />
                    )}
                  </Section>
                )
              ) : null}
            </div>
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="processing">
        <CrossFade active={view === "processing"}>
          {gate() ?? (d ? (
            <div className="space-y-8">
              <ProcessingLifecycle lifecycle={d.lifecycle} audio={d.audio} onPaste={() => navigate(paste)} headingAs="h2" divided={false} />
              <MicHealth view={view0} access={d.monitorAccess} nameOf={nameOf} headingAs="h2" />
            </div>
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>
    </UnderlineTabs>
  );
}

/**
 * "What was recorded" (LessonRecord, mounted unchanged): talk share by taps or words, each child, and the
 * transcript however it arrived. When the lesson monitor's own transcript is on screen above, LessonRecord
 * would repeat it (and the talk range), so it waits behind a button; the transcript player above is the one
 * kept. Otherwise (pasted transcripts, taps, an admin or a TA) it is shown as it always was.
 */
function WhatWasRecorded({ sessionId, supersededByMonitor }: { sessionId: string; supersededByMonitor: boolean }) {
  const [open, setOpen] = useState(false);
  const shown = !supersededByMonitor || open;
  return (
    <Section title="What was recorded" as="h2" size="md"
      description={supersededByMonitor
        ? "Who's-speaking taps, each child's attendance and points, and pasted transcripts. It also repeats the monitor's transcript shown above."
        : "Who's-speaking taps, each child's attendance and points, and the transcript, whichever way it arrived."}
      action={supersededByMonitor ? (
        <button type="button" aria-expanded={open} aria-controls="lesson-what-was-recorded" onClick={() => setOpen((o) => !o)}
          className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
          {open ? "Hide" : "Show"}
        </button>
      ) : undefined}>
      <div id="lesson-what-was-recorded">
        {shown ? <LessonRecord sessionId={sessionId} /> : null}
      </div>
    </Section>
  );
}
