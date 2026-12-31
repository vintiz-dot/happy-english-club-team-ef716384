import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Ban, CircleHelp, CircleStop, CircleX, EyeOff, Hourglass, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  EmptyState, ErrorState, FOCUS, Section, SkeletonCard, StatusBadge, TextLink, UnderlineTabs, UnderlineTabsContent,
} from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import LessonRecord from "@/components/lessonReports/LessonRecord";
import LarkLeftOutFiles from "@/components/lessonReports/LarkLeftOutFiles";
import { VoiceGroups } from "@/components/lessonMonitor/VoiceGroups";
import { useAuth } from "@/hooks/useAuth";
import { useLessonWorkspace, type LessonWorkspaceData } from "@/hooks/useLessonWorkspace";
import { useLessonAudio } from "@/hooks/useLessonAudio";
import { useMyPilotClasses, useReport, useVoiceGroups, voiceGroupsReadFailed } from "@/hooks/useLessonMonitor";
import { toReportView } from "@/lib/lessonMonitor";
import { groupHints, groupSpans, hasVoices, lineVoices, type GroupRow } from "@/lib/lessonMonitorVoices";
import {
  groupParamOf, lifecycleChip, monitorOnFor, monitorView, noMonitorReportWhy, parseSeekParam, processingAudio, recordingRowState,
  seekParamOf, transcriptInHand, workspaceRegionOf, type GroupRowIn, type MonitorView,
} from "@/lib/lessonWorkspace";
import { CompactPlayer, Note, RecordingPanel } from "./RecordingPanel";
import { TranscriptPlayer } from "./TranscriptPlayer";
import { SpeakerStrip } from "./SpeakerStrip";
import { ProcessingLifecycle } from "./ProcessingLifecycle";
import { MonitorFlags } from "./MonitorFlags";
import { TargetWordsPanel } from "./TargetWordsPanel";
import { MicHealth } from "./MicHealth";
import { RecordingCheck } from "./RecordingCheck";
import { useRecordingHealth } from "@/hooks/useRecordingHealth";
import { RollCallResults } from "@/components/voiceRollCall/RollCallResults";
import { nobodyNamedWords, whyNobodyNamedFromBody } from "@/lib/childPartEvidence";
import { ChildSpeaking } from "./ChildSpeaking";
import { MonitorNotice } from "./speakerKinds";
import { VOICE_GROUPS_FRAME } from "./voiceGroupsFrame";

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
 *
 * Aurelia C1 LI:
 * - The report body is read ONCE, by useLessonWorkspace. useReport (the opened mark) now runs only while that
 *   read says the report was never opened (first_opened_at null); its rpc call, row and condition are
 *   unchanged. Every later visit reads the body once.
 * - `?t=<seconds>` holds a moment: a timestamp pressed, or the head where playback paused, is written there
 *   (replace, no history entry), and a reload or a shared link cues the player at it without playing or
 *   downloading. With no playable audio the transcript only marks that line. A link with `t` and no `view`
 *   opens on the recording. Old URLs are unchanged.
 * - `?group=G3` (set by "Answer this voice" in the transcript) opens Who spoke at that voice group.
 */
export const WORKSPACE_VIEWS = ["report", "recording", "noticed", "speakers", "processing"] as const;
export type WorkspaceView = (typeof WORKSPACE_VIEWS)[number];

/** `?view=`: missing or unknown falls back to the report. */
export function readWorkspaceView(raw: string | null): WorkspaceView {
  return (WORKSPACE_VIEWS as readonly string[]).includes(raw ?? "") ? (raw as WorkspaceView) : "report";
}

/** The regions above which the player sits: each can seek. */
const PLAYER_VIEWS: WorkspaceView[] = ["recording", "noticed", "speakers"];

// VOICE_GROUPS_FRAME (./voiceGroupsFrame): VoiceGroups (the pilot's file) inside the workspace's Section, flat, with
// 44 px controls and a still saving mark; the pilot reader applies the same targets (Aurelia C5, R8 Minor 6).

/**
 * VoiceGroups (the pilot's file, unchanged) drawn again only when its own props change (Aurelia C3, R6 Minor 8): the
 * playhead re-renders the workspace about 20 times a second while a voice plays, and every prop given here is stable
 * between those frames (memoised rows, lines, roster, names, hints, spans and the play callback below).
 */
const StableVoiceGroups = memo(VoiceGroups);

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

/**
 * The lifecycle's headline as a chip, for the page header. Same query as the workspace (react-query shares it).
 * `approvalUnchecked` (Aurelia C9, R12 Minor 3): the lesson report page's own check of the approval failed after the
 * workspace read it, so the chip says the approval could not be checked, as the strip does, never "not yet" beside it
 * (lifecycleChip).
 */
export function LessonLifecycleChip({
  sessionId,
  approvalUnchecked = false,
  onRebuild,
  rebuilding = false,
  isAdmin = false,
  onOpenProcessing,
}: {
  sessionId: string;
  approvalUnchecked?: boolean;
  onRebuild?: () => void;
  rebuilding?: boolean;
  isAdmin?: boolean;
  onOpenProcessing?: () => void;
}) {
  const ws = useLessonWorkspace(sessionId);
  const life = ws.data?.lifecycle;
  if (!life || !ws.data?.lesson) return null;
  // Every step done: the Approved badge beside it already says so; one badge, not two saying the same.
  const chip = lifecycleChip(life, approvalUnchecked);
  if (!chip) return null;
  const failed = life.current?.state === "failed" ? life.current : null;
  const showLlmLink = isAdmin && !!failed && (
    failed.errorKind === "deprecated_model" ||
    failed.errorKind === "auth" ||
    failed.errorKind === "no_key" ||
    failed.errorKind === "rate_limit" ||
    failed.errorKind === "timeout"
  );
  if (!failed || (!failed.errorReason && !failed.detail)) {
    return <StatusBadge tone={chip.tone}>{chip.headline}</StatusBadge>;
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={chip.tone}>{chip.headline}</StatusBadge>
        {onOpenProcessing ? (
          <button
            type="button"
            onClick={onOpenProcessing}
            className={cn("inline-flex min-h-hec-target items-center rounded-hec-md px-2 text-hec-small font-medium text-hec-ink underline underline-offset-4 hover:text-hec-ink-soft", FOCUS)}
          >
            View in Processing
          </button>
        ) : null}
      </div>
      <div role="alert" className="flex flex-col gap-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-hec-danger">{failed.errorReason ?? failed.detail}</p>
          {failed.errorAction ? <p className="text-hec-small text-hec-ink">{failed.errorAction}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {failed.id === "draft" && onRebuild ? (
            <button
              type="button"
              onClick={onRebuild}
              disabled={rebuilding}
              aria-busy={rebuilding || undefined}
              className={cn("inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60", FOCUS)}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              {rebuilding ? "Starting…" : "Build again"}
            </button>
          ) : null}
          {showLlmLink ? (
            <Link
              to="/admin?tab=llm-models"
              className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}
            >
              Open LLM models
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** The lesson monitor's report could not be read: an error with Retry, never "not your report". */
function MonitorReadFailed({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <ErrorState title="The lesson monitor's report could not be read"
      body="The lesson report itself is not affected." onRetry={onRetry} retrying={retrying} />
  );
}

/**
 * What stands where a monitor panel would be when the caller has no report to open. "No recording" is said
 * ONLY when the database would have shown this login a recording (lifecycle.recordingSeen === "none");
 * otherwise it says no recording is visible to this login, or that the page cannot tell.
 */
function MonitorAbsent({ d, what, onRetry, retrying }: { d: LessonWorkspaceData; what: string; onRetry: () => void; retrying: boolean }) {
  if (d.monitorAccess === "read_failed") return <MonitorReadFailed onRetry={onRetry} retrying={retrying} />;
  // When the lifecycle knows no report is ever made (a stopped recording, a refusal, a class switched off), the notice
  // says that, not who may open one (C7, R10 Minor 4).
  const noReportWhy = noMonitorReportWhy(d.lifecycle);
  // An admin: the office never reads a monitor report, whatever was recorded.
  if (d.monitorAccess === "not_own_teacher") return <MonitorNotice access="not_own_teacher" what={what} noReportWhy={noReportWhy} />;
  const seen = d.lifecycle.recordingSeen;
  const recordStep = d.lifecycle.steps.find((s) => s.id === "record");
  // The recorder's rows were read, this login may see them, and there is none: truly no recording.
  if (seen === "none") {
    return <EmptyState compact kind="none" title="No recording for this lesson"
      body="Nothing was recorded in class for this lesson, so the lesson monitor has nothing to show. A pasted transcript can still feed the report." />;
  }
  // What this login cannot see is a line, left-aligned with the region (R2 finding 8), not a centred block.
  if (seen === "hidden" || seen === "unknown") {
    return <Note className="mb-0" icon={seen === "hidden" ? EyeOff : CircleHelp}
      title={seen === "hidden" ? "No recording is visible to this login" : "This page cannot tell whether this lesson was recorded"}
      body={recordStep?.detail} />;
  }
  if (seen === "unreadable") {
    return <ErrorState title="The recorder's rows for this lesson could not be read"
      body="Whether this lesson was recorded is not known. The lesson report itself is not affected." onRetry={onRetry} retrying={retrying} />;
  }
  // A recording exists but has no transcript yet (or will not get one, or this login cannot see which): its
  // state in the lifecycle's own words, as a line.
  const row = d.recording ? recordingRowState(d.lifecycle) : null;
  if (row && row.tone !== "success") {
    // A recording stopped on purpose has a stop mark, never the X of a failure (C6, R9 Minor 5).
    const icon = row.state === "hidden" ? EyeOff
      : row.state === "current" || row.state === "later" ? Hourglass
        : row.state === "failed" ? CircleX
          : row.state === "stopped" ? CircleStop : Ban;
    // The lifecycle's step sentence already says who can open a report; the notice would repeat it.
    const repeats = row.state === "hidden" && d.monitorAccess === "none_readable";
    return (
      <div className="space-y-3">
        <Note className="mb-0" icon={icon} title={`${row.title}: ${row.stateWord.toLowerCase()}`} body={row.detail} />
        {repeats ? null : <MonitorNotice access={d.monitorAccess} what={what} reportDays={d.reportDays} reportReadable={d.reportReadable} noReportWhy={noReportWhy} />}
      </div>
    );
  }
  return <MonitorNotice access={d.monitorAccess} what={what} reportDays={d.reportDays} reportReadable={d.reportReadable} noReportWhy={noReportWhy} />;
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
  /** Direct action for a failed draft inside the Processing tab. */
  onRebuildDraft?: () => void;
  rebuildingDraft?: boolean;
}

export function LessonWorkspace({ sessionId, report, onRebuildDraft, rebuildingDraft = false }: LessonWorkspaceProps) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tParam = parseSeekParam(params.get("t"));
  // A link that carries a moment and no region opens on the recording; every other URL reads as before. One rule with
  // the page's header (workspaceRegionOf, C3).
  const view: WorkspaceView = workspaceRegionOf(params.get("view"), params.get("t"));
  const groupParam = groupParamOf(params.get("group"));
  const { role } = useAuth() as any;

  const ws = useLessonWorkspace(sessionId);
  const d = ws.data;
  const visible = d?.monitorAccess === "visible";
  const reportId = visible ? d?.report?.id ?? null : null;

  // The lesson's own teacher opened a monitor region. The body is the workspace read's own (one read); the
  // pilot reader's hook runs only to mark a report never opened before (same rpc, row and condition).
  const [monitorSeen, setMonitorSeen] = useState(false);
  useEffect(() => {
    if (visible && view !== "report") setMonitorSeen(true);
  }, [visible, view]);
  const seen = monitorSeen || (visible && view !== "report");
  // Once the mark's read has answered, it is not read again on this visit (no refetch on window focus).
  const [marked, setMarked] = useState(false);
  const needsMark = seen && !marked && !!d?.report && d.report.firstOpenedAt === null;
  const mark = useReport(needsMark ? reportId : null);
  useEffect(() => {
    if (mark.isSuccess) setMarked(true);
  }, [mark.isSuccess]);
  const body: unknown = seen && visible ? d?.report?.body ?? undefined : undefined;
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

  // The recording check (Ready / Warning / Not ready): only with a report in hand; its three reads are its own.
  const health = useRecordingHealth(d?.lesson?.id, d?.report?.recordingId ?? null, d?.monitorAccess === "visible" ? body : null);

  // "The transcript remains" is said only with the transcript on this page (LI r3, ruling 1).
  const inHand = d ? transcriptInHand(d.monitorAccess, view0) : false;

  const pilotView = useMemo(() => (body ? toReportView(body) : null), [body]);
  const voices = useMemo(() => (body ? lineVoices(body) : []), [body]);
  const hints = useMemo(() => (body ? groupHints(body) : new Map()), [body]);
  // Where each voice group can be heard, so a group with no transcript line can still be played (as the pilot).
  const spans = useMemo(() => (body ? groupSpans(body) : new Map()), [body]);

  const audio = useLessonAudio({
    recordingId: visible ? d?.report?.recordingId ?? d?.recording?.id ?? null : null,
    offsetS: d?.monitor?.offsetS ?? 0,
    durationS: d?.monitor?.durationS ?? null,
    deleted: d?.audio === "deleted",
  });

  // `?t=`: the moment pressed, or where playback paused, kept in the URL (replace: no history entry).
  const setParamsRef = useRef(setParams);
  setParamsRef.current = setParams;
  const writeMoment = useCallback((t: number | null) => {
    setParamsRef.current((prev) => {
      const p = new URLSearchParams(prev);
      if (t === null) p.delete("t");
      else p.set("t", seekParamOf(t));
      return p;
    }, { replace: true });
  }, []);
  const seek = (t: number) => { audio.seek(t, true); writeMoment(t); };
  // A voice group's span, played to its end: one function while playback is possible (C3), so Who spoke's list is
  // not drawn again with every frame of the playhead.
  const audioSeek = audio.seek;
  const playSpan = useMemo(
    () => (audio.canSeek ? (t: number, until?: number) => audioSeek(t, true, until) : undefined),
    [audio.canSeek, audioSeek],
  );

  // Paused at a moment (by the person, by leaving for a region with no player, or at a span's end): that moment.
  const lastStatus = useRef(audio.status);
  useEffect(() => {
    const was = lastStatus.current;
    lastStatus.current = audio.status;
    if (audio.status === "paused" && (was === "playing" || was === "loading") && audio.position !== null) writeMoment(audio.position);
  }, [audio.status, audio.position, writeMoment]);

  // A reload or a shared link: cue the player at the link's moment once its parts are read (nothing plays or
  // downloads); with no playable audio the transcript marks that line instead. Once per page visit.
  const initialT = useRef(tParam);
  const cued = useRef(false);
  const [reveal, setReveal] = useState<{ t: number; key: number } | null>(null);
  const cue = audio.cue;
  useEffect(() => {
    const t = initialT.current;
    if (t === null || cued.current || !d || !visible || audio.mode === "loading") return;
    // The parts could not be read: mark and show the line now, and cue once a Retry has read them.
    if (audio.mode === "unreadable") { setReveal((r) => r ?? { t, key: 1 }); return; }
    cued.current = true;
    if (audio.canSeek) cue(t);
    setReveal((r) => ({ t, key: (r?.key ?? 0) + 1 }));
  }, [d, visible, audio.mode, audio.canSeek, cue]);
  // Only when the recording cannot be played at all: while its parts are still loading, the cue is coming.
  const linkedAt = audio.canSeek || audio.mode === "loading" ? null : tParam;
  const linkAt = (t: number) => {
    const u = new URL(window.location.href);
    u.searchParams.set("view", "recording");
    u.searchParams.set("t", seekParamOf(t));
    u.searchParams.delete("group");
    return u.toString();
  };

  // `?group=`: once Who spoke shows that voice group, bring it into view and put focus on its first answer.
  const level = useMotionLevel();
  const groupsRef = useRef<HTMLDivElement>(null);
  const handledGroup = useRef<string | null>(null);
  useEffect(() => {
    if (view !== "speakers" || !groupParam || handledGroup.current === groupParam) return;
    const root = groupsRef.current;
    if (!root) return;
    handledGroup.current = groupParam;
    const row = root.querySelector<HTMLElement>(`[data-voice-group="${groupParam}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: level === "full" ? "smooth" : "auto" });
    row.querySelector<HTMLElement>("button:not([disabled]), select:not([disabled])")?.focus({ preventScroll: true });
  }, [view, groupParam, groupsQ.data, level]);

  // The voice groups Who spoke can answer now: read, with a row, and no answer yet. Only their lines offer
  // "Answer this voice" (a group the read did not return has nothing to answer there).
  const openGroups = useMemo(() => {
    const rows = groupsQ.data;
    if (!rows || voiceGroupsReadFailed(rows)) return new Set<string>();
    return new Set(rows.filter((g) => !g.answer).map((g) => g.group_key));
  }, [groupsQ.data]);

  // "Answer this voice" in the transcript: Who spoke, at that voice group.
  const openGroup = (g: string) => {
    handledGroup.current = null;
    setParamsRef.current((prev) => {
      const p = new URLSearchParams(prev);
      p.set("view", "speakers");
      p.set("group", g);
      return p;
    }, { replace: false });
  };

  const showPlayer = visible && PLAYER_VIEWS.includes(view);

  // Below lg, following the transcript scrolls the full player away: a compact bar keeps Pause in reach while
  // a moment is loaded (playing, or paused at a position) and the full player is out of view (ruling 8).
  const playerRef = useRef<HTMLDivElement>(null);
  const [playerOut, setPlayerOut] = useState(false);
  useEffect(() => {
    const el = playerRef.current;
    if (!el || !showPlayer) { setPlayerOut(false); return; }
    if (typeof IntersectionObserver === "undefined") { setPlayerOut(true); return; }
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e) setPlayerOut(!e.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [showPlayer]);
  const showCompact = showPlayer && playerOut && audio.canSeek && audio.position !== null
    && (audio.status === "playing" || audio.status === "loading" || audio.status === "paused");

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

  // C11 (R14-LI-AUTH Minor 4): the sentence ends at its full stop and the link stands on its own line under it. Inside the
  // paragraph the link's 44 px box stretched the line it sat on (33 px between the two lines, not about 22); its target
  // stays 44 px.
  const pilotLink = showPilotLink ? (
    <div data-pilot-pointer="" className="mt-8 border-t border-hec-line pt-4 text-hec-small text-hec-ink-soft">
      <p>
        {visible
          ? "Still only in the lesson monitor: pilot feedback on this report, deleting this report, target words for coming lessons, and stopping the monitor for a class."
          : "Still only in the lesson monitor: target words for coming lessons, and stopping the monitor for a class."}
      </p>
      <TextLink to="/teacher/lesson-reports" arrow className="mt-1">Open the lesson monitor</TextLink>
    </div>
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

  const retry = () => void ws.refetch();
  const retrying = ws.isFetching;
  const readFailed = d?.monitorAccess === "read_failed";

  // Five tabs do not fit 375 px. They stay ONE row under one underline (R2 finding 11: a wrapped second row
  // read as a second menu): the row scrolls, the active tab is scrolled into view, and while tabs are cut off
  // at the right edge it fades there, so the cut reads as "more this way".
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsClipped, setTabsClipped] = useState(false);
  useEffect(() => {
    const list = tabsRef.current?.querySelector<HTMLElement>('[role="tablist"]');
    if (!list) return;
    const check = () => setTabsClipped(list.scrollLeft + list.clientWidth < list.scrollWidth - 2);
    const active = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (active) {
      const l = list.getBoundingClientRect(), a = active.getBoundingClientRect();
      if (a.left < l.left || a.right > l.right - 32) list.scrollLeft += a.left - l.left - 16;
    }
    check();
    list.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => { list.removeEventListener("scroll", check); window.removeEventListener("resize", check); };
  }, [view]);

  // The lesson's own regions sit on a sunken track (C3, R5 Minor 9 / R6): the shell's section strip above is an open
  // underline row on the page, so the two rows no longer read as one menu twice. Same tabs, keys and underline.
  return (
    <UnderlineTabs ref={tabsRef} label="Lesson report regions" value={view} onValueChange={changeView} items={items}
      listClassName={cn("gap-x-4 rounded-hec-md bg-hec-sunken px-3 shadow-none sm:gap-x-6",
        tabsClipped && "[-webkit-mask-image:linear-gradient(to_right,black_calc(100%_-_2.5rem),transparent)] [mask-image:linear-gradient(to_right,black_calc(100%_-_2.5rem),transparent)]")}>
      {/* The player stays mounted (it holds the <audio>); it shows above the regions that can seek. */}
      {visible ? (
        <div ref={playerRef} className={cn("mt-6", !showPlayer && "hidden")}>
          <RecordingPanel audio={audio} title="Recording" headingAs="h2" divided={false} transcriptInHand={inHand} linkAt={linkAt} />
        </div>
      ) : null}
      {showCompact ? <CompactPlayer audio={audio} /> : null}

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
                    playing={audio.status === "playing"} canSeek={audio.canSeek} onSeek={seek} headingAs="h2"
                    noSeekReason={audio.blockedReason} linkedAt={linkedAt} revealAt={reveal}
                    onAnswer={openGroups.size > 0 ? openGroup : undefined} answerable={openGroups} />
                </>
              ) : (
                <Section title="Lesson monitor" as="h2" size="md" divided={false}>
                  <MonitorAbsent d={d} what="transcript and recording" onRetry={retry} retrying={retrying} />
                </Section>
              )}
              <WhatWasRecorded sessionId={sessionId} supersededByMonitor={visible && !!view0 && view0.lines.length > 0}
                monitorHidden={!visible} monitorNone={!visible && d.monitorAccess === "none_readable" && d.reportReadable === "yes"} />
              <LarkLeftOutFiles sessionId={sessionId} />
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
                <MonitorAbsent d={d} what="notes, flags and target words" onRetry={retry} retrying={retrying} />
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
              {readFailed ? <MonitorReadFailed onRetry={retry} retrying={retrying} /> : null}
              {/* The voice roll call's outcome per child (docs/VOICE_ROLL_CALL.md): what to confirm below, or why not. */}
              {visible && body ? <RollCallResults body={body} rows={groupsQ.data ?? undefined} nameOf={nameOf} /> : null}
              {/* First the task the tab's count counts: the voice groups to name (ruling 6). */}
              {visible ? (
                body && pilotView && groupsQ.data && groupsQ.data.length > 0 && reportId ? (
                  // Mounted exactly as the pilot reader mounts it: the same props and the same save path, plus the
                  // pilot's spans (a group with no line can be heard). It is framed by the workspace's own Section
                  // (serif heading, R2 finding 7); the wrapper takes away VoiceGroups' outer card and turns its
                  // per-group boxes into hairline rows, hiding nothing (VoiceGroups.tsx is the pilot's file).
                  // The count to name is VoiceGroups' own ("N to name" beside its list heading), not repeated here.
                  <Section title="Name the voices" as="h2" size="md" divided={false}
                    description={openToName > 0
                      ? "A child is named only by your answer; the computer's guess stays a question until then."
                      : "Every voice group of this lesson has an answer. Change one if it is wrong."}>
                    <div ref={groupsRef} className={VOICE_GROUPS_FRAME}>
                      <StableVoiceGroups reportId={reportId} rows={groupsQ.data} voices={voices} lines={pilotView.lines} kids={roster}
                        nameOf={nameOf} play={playSpan} hints={hints} spans={spans} />
                    </div>
                  </Section>
                ) : (
                  <Section title="Voices in this lesson" as="h2" size="md" divided={false}>
                    {body && hasVoices(body) && groupsQ.isLoading ? (
                      <SkeletonCard lines={3} label="Loading the voice groups" />
                    ) : body && hasVoices(body) && (groupsQ.isError || voiceGroupsReadFailed(groupsQ.data)) ? (
                      // The report says there are groups; the read of them failed. Never "grouped no voices".
                      <ErrorState title="The voice groups could not be loaded"
                        body="The report lists voice groups for this lesson; the list to name them from could not be read."
                        onRetry={() => void groupsQ.refetch()} retrying={groupsQ.isFetching} />
                    ) : body && hasVoices(body) ? (
                      <EmptyState compact kind="none" title="No voice groups to name yet"
                        body="The report lists voice groups for this lesson, but none has reached the list to name them from yet." />
                    ) : (
                      <EmptyState compact kind="none" title="No voice groups to name"
                        body="The computer grouped no voices for this lesson's report." />
                    )}
                  </Section>
                )
              ) : null}
              {/* Then the seconds, closed by default with their summary in the header. */}
              {readFailed ? null : (
                <ChildSpeaking view={view0} access={d.monitorAccess} nameOf={nameOf} headingAs="h2" divided={visible} collapsible={visible} reportDays={d.reportDays}
                  noReportWhy={noMonitorReportWhy(d.lifecycle)}
                  whyNone={visible && body ? nobodyNamedWords(whyNobodyNamedFromBody(body, openToName), openToName) : null} />
              )}
            </div>
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="processing">
        <CrossFade active={view === "processing"}>
          {gate() ?? (d ? (
            <div className="space-y-8">
              {readFailed ? <MonitorReadFailed onRetry={retry} retrying={retrying} /> : null}
              {/* The audio line only where the page knows it (processingAudio): never "no recording" to a login
                  that cannot see one, never "the transcript remains" without the transcript on this page. The chip
                  is the page header's (one, not two). */}
              <ProcessingLifecycle lifecycle={d.lifecycle}
                audio={processingAudio(d.audio, d.lifecycle.recordingSeen, inHand)}
                // From the pilot classes the page already reads for a teacher (no new read); an admin's is unknown.
                monitorOn={monitorOnFor(pilot.data, d.lesson?.classId, d.lesson?.date)}
                onPaste={() => navigate(paste)} onRetry={retry} retrying={retrying}
                onRebuildDraft={onRebuildDraft} rebuildingDraft={rebuildingDraft}
                onOpenReport={() => changeView("report")} isAdmin={role === "admin"}
                headingAs="h2" divided={false} showChip={false} />
              <RecordingCheck health={health.health} loading={health.loading} headingAs="h2" />
              {/* The Microphones notice says no report is made when the lifecycle knows it (C7, R10 Minor 4). */}
              <MicHealth view={view0} access={d.monitorAccess} nameOf={nameOf} headingAs="h2" reportDays={d.reportDays}
                noReportWhy={noMonitorReportWhy(d.lifecycle)} />
            </div>
          ) : null)}
          {pilotLink}
        </CrossFade>
      </UnderlineTabsContent>
      {/* Room under the last line so the compact bar never covers it. */}
      {showCompact ? <div aria-hidden="true" className="h-24 lg:hidden" /> : null}
    </UnderlineTabs>
  );
}

/**
 * "What was recorded" (LessonRecord, mounted unchanged): talk share by taps or words, each child, and the
 * transcript however it arrived. When the lesson monitor's own transcript is on screen above, LessonRecord
 * would repeat it (and the talk range), so it waits behind a button; the transcript player above is the one
 * kept. Otherwise (pasted transcripts, taps, an admin or a TA) it is shown as it always was.
 */
function WhatWasRecorded({ sessionId, supersededByMonitor, monitorHidden, monitorNone = false }: {
  sessionId: string; supersededByMonitor: boolean; monitorHidden: boolean;
  /** The caller could read a monitor report and none exists: the reason is that, not who they are (C5, R8 Minor 4). */
  monitorNone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const shown = !supersededByMonitor || open;
  return (
    <Section title="What was recorded" as="h2" size="md"
      description={supersededByMonitor
        ? "Who's-speaking taps, each child's attendance and points, and pasted transcripts. It also repeats the monitor's transcript shown above."
        : monitorNone
          ? "Who's-speaking taps, each child's attendance and points, and pasted transcripts, where any exist. There is no lesson monitor transcript for this lesson."
          : monitorHidden
          // Its parts left empty are not shown (quietWhenEmpty): the line above already says what this login cannot see.
          ? "Who's-speaking taps, each child's attendance and points, and pasted transcripts, where any exist. The lesson monitor's transcript and talk time are not among these sources for this login."
          : "Who's-speaking taps, each child's attendance and points, and the transcript, whichever way it arrived."}
      action={supersededByMonitor ? (
        <button type="button" aria-expanded={open} aria-controls="lesson-what-was-recorded" onClick={() => setOpen((o) => !o)}
          className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
          {open ? "Hide" : "Show"}
        </button>
      ) : undefined}>
      <div id="lesson-what-was-recorded">
        {shown ? <LessonRecord sessionId={sessionId} quietWhenEmpty /> : null}
      </div>
    </Section>
  );
}
