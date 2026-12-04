import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, ChevronUp, Play, ShieldCheck, Trash2, Unlink } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import {
  EmptyState, ErrorState, FOCUS, Page, PageHeader, Section, SkeletonCard, SkeletonRows, SkeletonText, StatusBadge, TextLink,
} from "@/components/aurelia";
import { lessonDay, playRejection, serverDetail } from "@/lib/lessonWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  FADED_LINE_CLASS, MONITOR_PRIVACY, WORDING, chunkAt, duration, mmss, parseWords, reportsDeletedAfter, toReportView, transcriptItems, type ReportView,
} from "@/lib/lessonMonitor";
import { useMonitorReportDays } from "@/hooks/useLessonWorkspace";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import {
  downloadChunk, useDeleteReport, useFeedback, useLessonRoster, useMyLessons, useMyPilotClasses, useMyReports, useRecordingAudioGone, useReport, useRoomChunks,
  useSetTargets, useStopPilot, useVoiceGroups, type ReportRow,
} from "@/hooks/useLessonMonitor";
import { groupHints, groupSpans, hasVoices, lineVoices, speakerOf } from "@/lib/lessonMonitorVoices";
import { VoiceGroups } from "@/components/lessonMonitor/VoiceGroups";
import { VOICE_GROUPS_TARGETS } from "@/components/lessonWorkspace/voiceGroupsFrame";
import { DetailsDisclosure } from "@/components/shared/DetailsDisclosure";
import { SECTION_READING_COLUMN } from "@/components/lessonReports/sectionColumn";

/**
 * /teacher/lesson-reports - the lesson monitor pilot (Option A, D-28). The
 * teacher of a pilot class reads the reports of HIS lessons, made by the lesson
 * monitor a few minutes after each recording finishes (where it runs, where the
 * audio goes and how long it is kept: MONITOR_PRIVACY, src/lib/lessonMonitor.ts,
 * the same sentences the lesson workspace says). Read-only: the screen renders what the report says
 * (src/lib/lessonMonitor.ts) and shows every uncertainty in the design's
 * words. Nothing here is for families or children, and the database lets
 * nobody else read these rows.
 *
 * Aurelia C1 LI: the open report is in the URL (`?report=<id>`), so the browser's Back, a reload and the lesson
 * workspace's Back all return to it. A report tied to a lesson opens that lesson's workspace (carrying this
 * address, so its Back comes here); a report with no lesson keeps everything it supports on this page (play,
 * transcript, naming voices, feedback, delete), and says so. Who may open it is unchanged.
 *
 * Aurelia C7 (R10-LI-AUTH): a row reads "Read it here" (the monitor's report, on this page) beside "Open lesson report"
 * (the page titled "Lesson report"), so the one that says "report" is the one a teacher means (Minor 5). "Where the
 * audio goes" is the one shared DetailsDisclosure (Minor 7).
 */
const card = "rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1";
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** TextLink's look, for a router Link that carries state (TextLink takes none). */
const LINK = `inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm text-hec-small font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline ${FOCUS}`;
const LIST = "/teacher/lesson-reports";
/** The history-state key marking a report opened from this list (so "All monitor reports" can go back over it). */
const FROM_LIST = "lessonMonitorOpenedFromList";

export default function TeacherLessonReports() {
  const classes = useMyPilotClasses();
  const reports = useMyReports();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const selected = params.get("report");
  const pilot = classes.data ?? [];
  // A report opened from the list is one history entry, marked in its own state: "All monitor reports" goes back
  // over it, so the browser's Back afterwards does not reopen it (C2, R5 Minor 16), and the mark survives the
  // browser's Back and Forward. A report opened by its address (a reload, a link, the workspace's Back) has no list
  // entry before it: the list replaces it.
  const open = (id: string) => {
    setParams((prev) => { const p = new URLSearchParams(prev); p.set("report", id); return p; }, { state: { [FROM_LIST]: true } });
  };
  const back = () => {
    const st = location.state as Record<string, unknown> | null;
    if (st && st[FROM_LIST] === true) { navigate(-1); return; }
    setParams((prev) => { const p = new URLSearchParams(prev); p.delete("report"); return p; }, { replace: true });
  };
  // The class of each report, from the pilot classes already read (no new read): rows say which class they are.
  const classNames = useMemo(() => new Map(pilot.map((c) => [c.class_id, c.class_name])), [pilot]);
  // The report window as the workspace reads it (C4, R7 Major 1): a number only when it was read.
  const reportDays = useMonitorReportDays().data ?? null;

  return (
    <Layout title="Lesson monitor">
      {/* C11 (R14-TEACHER N1): the section's frame (`workspace`, as the Journal), so the section strip stands still between
          its tabs; the reading width is an inner column from the frame's left edge (SECTION_READING_COLUMN). */}
      <Page variant="workspace" enter={false}>
        <div className={SECTION_READING_COLUMN}>
        <PageHeader
          // The section's eyebrow, as the Journal and Exam reports say it, so the title stands where theirs does.
          eyebrow="Class notes and reports"
          title="Lesson monitor"
          description="Review a recording, give feedback on the monitor, or set target words for an upcoming lesson."
          actions={<TextLink to="/teacher/class-reports" arrow>All lesson reports</TextLink>}
        />

        <PrivacyBox reportDays={reportDays} />

        {selected ? (
          <ReportDetail key={selected} id={selected} onBack={back} />
        ) : (
          <>
            {reports.isLoading ? (
              <SkeletonRows rows={3} label="Loading your monitor reports" />
            ) : reports.isError ? (
              <ErrorState title="Your monitor reports could not be loaded" onRetry={() => void reports.refetch()} retrying={reports.isFetching} />
            ) : <ReportList rows={reports.data ?? []} onOpen={open} classNames={classNames} />}
            {classes.isError ? (
              <ErrorState title="Your monitor classes could not be loaded" onRetry={() => void classes.refetch()} retrying={classes.isFetching} />
            ) : classes.isLoading ? (
              <p role="status" className="text-hec-small text-hec-ink-soft">Loading your monitor classes…</p>
            ) : (
              <>
                {pilot.some((c) => c.enabled) && <TargetWords />}
                {pilot.filter((c) => c.enabled).map((c) => <StopPilot key={c.class_id} classId={c.class_id} name={c.class_name} reportDays={reportDays} />)}
              </>
            )}
          </>
        )}
        </div>
      </Page>
    </Layout>
  );
}

/**
 * Who can read these reports, where the audio goes and how long it is kept: the owner's facts, said in the same words
 * as the lesson workspace (MONITOR_PRIVACY). The report window only when it was read. Who may open a report is always
 * shown; where the audio goes, when it is deleted and what happens with no report wait one press away, behind "Where
 * the audio goes", so the first report is on the first phone screen (C5, R8 "what would raise the score" 3). Every
 * report listed here has been saved, so the 3-hour deletion applies to them; the no-report case is said with its
 * condition (R8 Minor 1).
 */
function PrivacyBox({ reportDays }: { reportDays: number | null }) {
  const days = reportsDeletedAfter(reportDays);
  return (
    <div className="flex items-start gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden />
      <div className="min-w-0 flex-1">
        <p>{MONITOR_PRIVACY.who}{days ? ` ${days}` : ""}</p>
        {/* The one shared disclosure (C7, R10 Minor 7), its text lined up with the paragraph above. */}
        <DetailsDisclosure label="Where the audio goes" triggerClassName="-ml-1">
          <div className="space-y-1 pb-1">
            <p>{MONITOR_PRIVACY.where}</p>
            <p>{MONITOR_PRIVACY.audio}</p>
            <p>{MONITOR_PRIVACY.noReport}</p>
          </div>
        </DetailsDisclosure>
      </div>
    </div>
  );
}

function ReportList({ rows, onOpen, classNames }: { rows: ReportRow[]; onOpen: (id: string) => void; classNames: Map<string, string> }) {
  if (!rows.length) {
    return <EmptyState compact kind="none" title="No monitor reports yet" body="A report appears here a few minutes after a recorded lesson of a monitor class has been processed." />;
  }
  return (
    <ul className="space-y-2" aria-label="Your lesson reports">
      {rows.map((r) => {
        const cls = classNames.get(r.class_id) ?? null;
        const day = lessonDay(r.session_date);
        return (
          <li key={r.id} className="border-b border-hec-line py-2">
            {/* The row's own action says what it does, with a chevron (C6, R9 Minor 9): it was plain text beside a second
                action that looked pressable. It takes the whole row, so "Read it here" sits at the same right edge on every
                row (C8, R11 Minor 5: a linked row's sat 150 px further left than an unlinked one's). C10 (R13 Minor 7): its
                items sit at the top, so "Read it here" is on the title's line in every row (an unlinked row's two lines
                centred it between them); py-2 keeps a one-line row as it was inside its 44 px. */}
            <button type="button" onClick={() => onOpen(r.id)}
              className={cn("flex w-full min-w-0 min-h-hec-target items-start gap-3 rounded-hec-md px-2 py-2 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {/* The class first (C2, R5 Minor 16), then the date as people read it. Names wrap, never cut; the date
                      stays whole (C9, R12 Minor 10: "29 Nov / 2026" at 390). */}
                  <span className="min-w-0 break-words text-hec-body font-medium text-hec-ink">
                    {cls || "Monitor report"} · <span className="whitespace-nowrap">{day}</span>
                  </span>
                  {!r.first_opened_at && <StatusBadge tone="brass" icon={null}>New</StatusBadge>}
                  {/* The minutes the teacher said reading it took (the feedback form), said as such. */}
                  {r.reading_minutes !== null && <span className="text-hec-caption text-hec-ink-soft">took you {r.reading_minutes} min to read</span>}
                </span>
                {/* An unlinked recording: said as part of what this button opens, not as grey text that looks pressable. */}
                {r.session_id ? null : (
                  <span className="mt-1 flex items-center gap-1.5 text-hec-caption text-hec-ink-soft">
                    <Unlink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    Not linked to a lesson: opens here, with everything it supports
                  </span>
                )}
              </span>
              {/* "Read it here": the monitor's report opens on this page. "Open lesson report" is the page titled
                  "Lesson report" (C7, R10 Minor 5: "Open report" opened the other one). */}
              {/* pt-0.5: the small line centred on the title's body line. */}
              <span className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-hec-small font-medium text-hec-brass">
                Read it here<ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              </span>
            </button>
            {r.session_id ? (
              // The lesson's workspace, carrying this list so its Back returns here. A second destination, on its own line
              // under the row's words (lined up with them), not a second column (C8, R11 Minor 5); its arrow is an icon,
              // like the row's chevron, never a text glyph.
              <Link to={`/teacher/lesson-report/${r.session_id}?view=recording`} state={{ from: LIST }} className={cn(LINK, "ml-2")}>
                <span className="min-w-0 whitespace-normal break-words">Open lesson report<span className="sr-only"> for {cls ? `${cls}, ` : ""}{day}</span></span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              </Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ReportDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const q = useReport(id);
  const view = useMemo<ReportView | null>(() => (q.data ? toReportView(q.data.body) : null), [q.data]);
  const [showTranscript, setShowTranscript] = useState(false);
  const player = usePlayer(q.data?.recording_id ?? null, view?.offsetS ?? 0);
  // Who said each line (Option B, 24 Nov 2026): taps, voice groups and the teacher's answers.
  const voices = useMemo(() => (q.data ? lineVoices(q.data.body) : []), [q.data]);
  const spans = useMemo(() => (q.data ? groupSpans(q.data.body) : new Map()), [q.data]);
  const hints = useMemo(() => (q.data ? groupHints(q.data.body) : new Map()), [q.data]);
  const groups = useVoiceGroups(q.data && hasVoices(q.data.body) ? id : null);
  const roster = useLessonRoster(groups.data?.length ? q.data?.session_id ?? null : null);
  const nameOf = useMemo(() => {
    const m = new Map((roster.data ?? []).map((k) => [k.id, k.name]));
    return (sid: string) => m.get(sid) ?? "a child";
  }, [roster.data]);
  const groupRows = useMemo(() => new Map((groups.data ?? []).map((g) => [g.group_key, g])), [groups.data]);
  const lineIndex = useMemo(() => new Map((view?.lines ?? []).map((l, i) => [l, i])), [view]);

  // Shaped like the report it opens (C2, R5 Minor 16), not a spinner.
  if (q.isLoading) return (
    <div className="space-y-4">
      <SkeletonText lines={1} label="Opening the monitor report" />
      <SkeletonCard lines={3} />
      <SkeletonCard lines={4} />
    </div>
  );
  if (q.isError) return (
    <div className="space-y-3">
      <Button variant="outline" onClick={onBack}>All monitor reports</Button>
      <ErrorState title="This monitor report could not be loaded" onRetry={() => void q.refetch()} retrying={q.isFetching} />
    </div>
  );
  if (!q.data || !view) return (
    <EmptyState compact kind="none" title="This report is no longer available"
      body="It may have been deleted, or its time to be kept has passed. The lesson report, if one was written, is not affected."
      action={<Button variant="outline" onClick={onBack}>All monitor reports</Button>} />
  );

  return (
    <article className="space-y-4" aria-label={`Report for the lesson of ${lessonDay(q.data.session_date)}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden />All monitor reports</Button>
        {/* The way to the lesson's own report page, opened on its recording (Aurelia T11 r2; LI-INTEGRATION),
            carrying this report's address so the workspace's Back returns here (C1 LI). */}
        {q.data.session_id && (
          <Link to={`/teacher/lesson-report/${q.data.session_id}?view=recording`} state={{ from: `${LIST}?report=${encodeURIComponent(id)}` }} className={LINK}>
            {/* Named as the page it opens, "Lesson report" (C7, R10 Minor 5). */}
            Open lesson report
          </Link>
        )}
        <h2 className="font-display text-hec-h2 text-hec-ink tabular-nums">Lesson of {lessonDay(q.data.session_date)}</h2>
      </div>
      {!q.data.session_id && (
        // An unlinked recording keeps every action it supports here: nothing is lost by its having no lesson.
        <p className="flex items-start gap-2 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
          <Unlink aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="font-semibold text-hec-ink">This recording is not linked to a lesson,</span> so it has no lesson report page.
            Everything it supports is on this page: the summary and flags, naming the voices, playing a moment while its audio is kept,
            the transcript, your feedback for the pilot, and deleting the report.
          </span>
        </p>
      )}
      {player.gone && (
        <p className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
          {WORDING_AUDIO_GONE}
        </p>
      )}
      {player.error === WORDING_PLAY_HELD
        ? <p className="text-hec-small text-hec-ink" role="status" aria-live="polite">{player.error}</p>
        : player.error && <p className="text-hec-small text-hec-danger" role="alert">{player.error}</p>}
      {!view.ok && <p className="rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-3 text-hec-small text-hec-warn">This report is in a shape this screen does not know; some parts may be missing.</p>}

      <section className={cn(card, "space-y-3")} aria-label="Summary">
        <h3 className="font-medium text-hec-body text-hec-ink">Summary</h3>
        <ul className="list-disc pl-5 text-hec-small text-hec-ink-soft space-y-1">
          {view.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
        {view.flags.length > 0 && (
          <ul className="space-y-1" aria-label="Flags">
            {view.flags.map((f, i) => (
              <li key={i} className="flex items-start gap-2 text-hec-small text-hec-ink">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-hec-warn" aria-hidden />
                <span>{f.text}{f.t !== null && <PlayAt t={f.t} player={player} />}</span>
              </li>
            ))}
          </ul>
        )}
        {view.talk && (
          <div className="space-y-1">
            <p className="text-hec-small text-hec-ink">{WORDING.talkRange(view.talk.teacherPct, view.talk.othersPct)}.</p>
            <p className="text-hec-caption text-hec-ink-faint">{WORDING.others} A range, because the microphones cannot tell exactly.</p>
            <Timeline line={view.talk.timeline} />
          </div>
        )}
        <Words view={view} player={player} />
        {view.unwrittenSeconds > 0 && (
          <p className="text-hec-caption text-hec-ink-faint">About {duration(view.unwrittenSeconds)} of room speech was not written down (an estimate).</p>
        )}
        {view.uncertainCount > 0 && (
          <p className="text-hec-caption text-hec-ink-faint">{view.uncertainCount} line{view.uncertainCount === 1 ? "" : "s"} marked grey: {WORDING.uncertainLine.toLowerCase()}</p>
        )}
        <p className="text-hec-caption text-hec-ink-faint">{WORDING.readOnly}</p>
      </section>

      {groups.data && groups.data.length > 0 && (
        // The same 44 px controls and still saving mark as in the workspace (C5, R8 Minor 6); its card stays, like this
        // page's other parts.
        <div className={VOICE_GROUPS_TARGETS}>
          <VoiceGroups reportId={id} rows={groups.data} voices={voices} lines={view.lines} kids={roster.data ?? []}
            nameOf={nameOf} play={player.gone ? undefined : (t, until) => void player.play(t, until)} hints={hints} spans={spans} />
        </div>
      )}

      <Feedback row={q.data} />

      <section className={card} aria-label="Transcript">
        <button type="button" onClick={() => setShowTranscript((s) => !s)} aria-expanded={showTranscript}
          className="flex min-h-hec-target w-full items-center justify-between text-left font-medium text-hec-body text-hec-ink">
          Transcript ({view.lines.length} lines{view.durationS ? `, ${duration(view.durationS)}` : ""})
          {showTranscript ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
        {showTranscript && (
          <div className="mt-3 space-y-1">
            <p className="text-hec-caption text-hec-ink-faint">Grey: {WORDING.uncertainLine} Faded: {WORDING.fadedLine}{view.talk ? ` "${WORDING.teacherMic}": your microphone carried it.` : ""}</p>
            <ol className="space-y-1">
              {transcriptItems(view).map((it, i) => it.kind === "band" ? (
                <li key={`b${i}`} className="rounded-hec-sm border border-dashed border-hec-line-strong px-2 py-1 text-hec-caption text-hec-ink-soft">
                  {mmss(it.band.t)}-{mmss(it.band.e)} · {WORDING.unwritten(duration(it.band.seconds))}
                </li>
              ) : (
                // C11 (the owner's review of checkpoint 13): no opacity on a line that may not be speech (its text fell
                // under 4.5:1); italics in the secondary ink and its words instead, as the lesson report page says it.
                <li key={`l${i}`} className={cn("flex items-baseline gap-2 text-hec-small", it.line.uncertain ? "text-hec-ink-faint" : "text-hec-ink")}>
                  {player.gone
                    ? <span className="shrink-0 tabular-nums text-hec-ink-soft min-w-[3.5rem]">{mmss(it.line.t)}</span>
                    : <button type="button" onClick={() => player.play(it.line.t)} aria-label={`Play ${mmss(it.line.t)}`}
                        className="shrink-0 tabular-nums text-hec-brass underline-offset-2 hover:underline min-w-[3.5rem] text-left">{mmss(it.line.t)}</button>}
                  {(() => {
                    const v = voices[lineIndex.get(it.line) ?? -1];
                    const who = v ? speakerOf(v, it.line.teacher, groupRows, nameOf) : null;
                    if (!who || !who.kind || who.kind === "teacher") {
                      return it.line.teacher || who?.kind === "teacher"
                        ? <span className="shrink-0 font-medium" title="Your microphone carried this line">{WORDING.teacherMic}</span> : null;
                    }
                    return (
                      <span className={cn("shrink-0 rounded-hec-sm px-1.5 text-hec-caption",
                        who.kind === "suggested" ? "bg-hec-brass/10 text-hec-ink-soft" : who.kind === "several" ? "bg-hec-sunken text-hec-ink-soft" : "bg-hec-leaf-tint text-hec-leaf")}
                        title={who.kind === "suggested" ? "The computer's guess, not named yet" : who.kind === "tapped" ? "You tapped this child" : undefined}>
                        {who.label}
                      </span>
                    );
                  })()}
                  <span className={cn(it.line.faded && FADED_LINE_CLASS)}>
                    {it.line.text}{it.line.uncertain && <span className="sr-only"> ({WORDING.uncertainLine})</span>}
                    {it.line.faded ? <span className="ml-1 text-hec-caption not-italic text-hec-ink-soft">(may not be speech)<span className="sr-only"> {WORDING.fadedLine}</span></span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
      <audio ref={player.ref} onTimeUpdate={player.onTime} className="sr-only" />
      <DeleteReport id={id} onDone={onBack} />
    </article>
  );
}

function Words({ view, player }: { view: ReportView; player: Player }) {
  if (!view.words.length && !view.structures.length) return <p className="text-hec-small text-hec-ink-soft">{WORDING.noTargets}</p>;
  return (
    <div className="space-y-1">
      <p className="text-hec-small text-hec-ink">Target words ({WORDING.sourceOf[view.targetSource] || "this lesson"}):</p>
      <ul className="flex flex-wrap gap-2">
        {view.words.map((w) => (
          <li key={w.word} className={cn("rounded-hec-sm px-2 py-1 text-hec-caption", w.heard ? "bg-hec-leaf-tint text-hec-leaf" : "bg-hec-sunken text-hec-ink-soft")}>
            {w.word}: {w.heard ? <>heard {w.times.slice(0, 3).map((t) => <PlayAt key={t} t={t} player={player} />)}
              {w.teacherMic !== null && w.room !== null && <span className="text-hec-ink-soft"> (your microphone {w.teacherMic}, room {w.room})</span>}</> : WORDING.notWritten}
          </li>
        ))}
      </ul>
      {view.structures.map((s) => <p key={s.name} className="text-hec-caption text-hec-ink-soft">"{s.name}": written {s.count} time{s.count === 1 ? "" : "s"}</p>)}
      <p className="text-hec-caption text-hec-ink-faint">{WORDING.notWrittenMeaning}</p>
    </div>
  );
}

function Timeline({ line }: { line: string }) {
  if (!line) return null;
  return (
    <div className="flex h-3 w-full overflow-hidden rounded-hec-sm bg-hec-sunken" role="img" aria-label="When you and others were speaking, in 10-second steps">
      {line.split("").map((c, i) => <span key={i} className={cn("h-full flex-1", c === "T" ? "bg-hec-brass" : c === "O" ? "bg-hec-leaf" : "bg-transparent")} />)}
    </div>
  );
}

const WORDING_AUDIO_GONE = "This lesson's audio has been deleted: it is kept only until 3 hours after the report is made. The times below can no longer be played.";
/** A Play the browser held back (C3): an instruction, said in ink, not a failure. */
const WORDING_PLAY_HELD = "The browser held the sound back. Press the time again.";

type Player = ReturnType<typeof usePlayer>;
function usePlayer(recordingId: string | null, offsetS: number) {
  const ref = useRef<HTMLAudioElement>(null);
  const url = useRef<string | null>(null);
  const chunks = useRoomChunks(recordingId);
  const gone = useRecordingAudioGone(recordingId).data === true;
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);
  const stopAt = useRef<number | null>(null);
  /** The part the element holds (C3): pressing a time in it again plays at once, inside the tap. */
  const loadedPath = useRef<string | null>(null);
  const play = async (t: number, until?: number) => {
    setError(null);
    if (gone) { setError(WORDING_AUDIO_GONE); return; }
    const hit = chunkAt(chunks.data ?? [], offsetS, t);
    if (!hit || !ref.current) { setError("The recording of this moment is no longer kept."); return; }
    const failed = "The recording of this moment could not be played. Its audio may already have been deleted.";
    try {
      if (loadedPath.current !== hit.path || !ref.current.src) {
        loadedPath.current = null;
        const blob = await downloadChunk(hit.path);
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        ref.current.src = url.current;
        loadedPath.current = hit.path;
      }
      ref.current.currentTime = hit.at;
      stopAt.current = until !== undefined ? hit.at + Math.max(0.5, until - t) : null;
    } catch {
      // The download (or the part's set-up) failed: the audio may be gone.
      loadedPath.current = null;
      setError(failed);
      return;
    }
    try {
      await ref.current.play();
    } catch (e: unknown) {
      // C3 (R6 Minor 5): a start the browser refused is not deleted audio; the part stays loaded for the next press.
      const why = playRejection(e);
      if (why === "aborted") return;
      if (why === "held") { setError(WORDING_PLAY_HELD); return; }
      loadedPath.current = null;
      setError(failed);
    }
  };
  const onTime = () => {
    const el = ref.current;
    if (el && stopAt.current !== null && el.currentTime >= stopAt.current) { el.pause(); stopAt.current = null; }
  };
  return { ref, play, error, gone, onTime };
}

function PlayAt({ t, player }: { t: number; player: Player }) {
  if (player.gone) return <span className="ml-1 tabular-nums text-hec-ink-soft">{mmss(t)}</span>;
  return (
    <button type="button" onClick={() => player.play(t)} className="ml-1 inline-flex items-center gap-0.5 tabular-nums text-hec-brass hover:underline" aria-label={`Play ${mmss(t)}`}>
      <Play className="h-3 w-3" aria-hidden />{mmss(t)}
    </button>
  );
}

function Feedback({ row }: { row: ReportRow }) {
  const save = useFeedback();
  const [minutes, setMinutes] = useState(row.reading_minutes?.toString() ?? "");
  const [used, setUsed] = useState<string | null>(row.used_something);
  return (
    <section className={cn(card, "space-y-3")} aria-label="Your feedback">
      <h3 className="font-medium text-hec-body text-hec-ink">For the pilot (only the time and your answer are seen by the office, never the report)</h3>
      <label className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink">
        Minutes this report took you
        <Input type="number" inputMode="numeric" min={0} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-24" />
      </label>
      <fieldset className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink">
        <legend className="mb-1">Did you use anything from it?</legend>
        {/* The chosen answer is a pressed outline with a tick (C4, R7 Minor 4): Save is this part's one filled button. */}
        {[["yes", "Yes"], ["no", "No"], ["not_sure", "Not sure"]].map(([v, l]) => (
          <Button key={v} type="button" variant="outline" aria-pressed={used === v} onClick={() => setUsed(v)}
            className={cn(used === v && "border-hec-leaf bg-hec-leaf-tint text-hec-leaf hover:bg-hec-leaf-tint")}>
            {used === v ? <Check aria-hidden="true" className="h-4 w-4" /> : null}{l}
          </Button>
        ))}
      </fieldset>
      <Button type="button" disabled={save.isPending} aria-busy={save.isPending || undefined} onClick={() => save.mutate({ id: row.id, minutes: minutes === "" ? null : Math.max(0, Math.min(240, Math.round(Number(minutes)))), used })}>
        {save.isPending ? "Saving…" : "Save"}
      </Button>
      {save.isSuccess && <p role="status" className="text-hec-caption text-hec-leaf">Saved. Thank you.</p>}
      {save.error && (
        <div role="alert" className="space-y-1 text-hec-small">
          <p className="text-hec-danger">Your answer was not saved. Try again; the report is not affected.</p>
          <ServerDetails detail={serverDetail(save.error)} />
        </div>
      )}
    </section>
  );
}

function DeleteReport({ id, onDone }: { id: string; onDone: () => void }) {
  const del = useDeleteReport();
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!sure ? (
        <Button variant="outline" onClick={() => setSure(true)}><Trash2 className="h-4 w-4" /> Delete this report now</Button>
      ) : (
        <>
          <span className="text-hec-small text-hec-ink">Delete it for good? It is not made again.</span>
          <Button variant="destructive" disabled={del.isPending} onClick={() => del.mutate(id, { onSuccess: onDone })}>Yes, delete</Button>
          <Button variant="outline" onClick={() => setSure(false)}>Cancel</Button>
        </>
      )}
      {del.error && (
        <div role="alert" className="basis-full space-y-1 text-hec-small">
          <p className="text-hec-danger">The report was not deleted. It is still here; try again.</p>
          <ServerDetails detail={serverDetail(del.error)} />
        </div>
      )}
    </div>
  );
}

function TargetWords() {
  const today = new Date();
  const from = iso(today), to = iso(new Date(today.getTime() + 7 * 86400000));
  const lessons = useMyLessons(from, to, true);
  const save = useSetTargets();
  const [draft, setDraft] = useState<Record<string, string>>({});
  // On the page's hairlines, not a bordered card (C4, R7 "what would raise the score" 4). Loading and a failed read are
  // said as such, never as "no pilot lessons".
  return (
    <Section title="Target words for coming lessons (optional)" as="h2" size="md" aria-label="Target words for coming lessons"
      description="Type the words you plan to teach, separated by commas. The report will say which were heard. English words only; no names.">
      {lessons.isLoading ? (
        <SkeletonRows rows={2} label="Loading your coming pilot lessons" />
      ) : lessons.isError ? (
        <ErrorState title="Your coming pilot lessons could not be loaded" body="Nothing was changed." onRetry={() => void lessons.refetch()} retrying={lessons.isFetching} />
      ) : (lessons.data ?? []).length === 0 ? <p className="text-hec-small text-hec-ink-soft">No pilot lessons in the next 7 days.</p> : null}
      <ul className="space-y-3">
        {(lessons.data ?? []).map((l) => {
          const value = draft[l.session_id] ?? l.words.join(", ");
          return (
            <li key={l.session_id} className="space-y-1">
              <label className="block text-hec-small text-hec-ink tabular-nums" htmlFor={`w-${l.session_id}`}>{l.class_name}, {lessonDay(l.lesson_date)} {l.start_time.slice(0, 5)}</label>
              <div className="flex flex-wrap gap-2">
                <Input id={`w-${l.session_id}`} value={value} onChange={(e) => setDraft({ ...draft, [l.session_id]: e.target.value })} className="flex-1 min-w-[12rem]" placeholder="e.g. elephant, giraffe, zebra" />
                <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate({ sessionId: l.session_id, words: parseWords(value), structures: l.structures })}
                  aria-label={`Save the target words for ${l.class_name}, ${lessonDay(l.lesson_date)}`}>Save</Button>
              </div>
            </li>
          );
        })}
      </ul>
      {save.error && (
        <div role="alert" className="mt-3 space-y-1 text-hec-small">
          <p className="text-hec-danger">The target words were not saved. Try again.</p>
          <ServerDetails detail={serverDetail(save.error)} />
        </div>
      )}
    </Section>
  );
}

function StopPilot({ classId, name, reportDays }: { classId: string; name: string; reportDays: number | null }) {
  const stop = useStopPilot();
  const [sure, setSure] = useState(false);
  // How long the reports stay, only as read (C4, R7 Major 1): never an assumed number of days.
  const stay = typeof reportDays === "number" && reportDays >= 1
    ? `Your existing reports stay until you delete them, or until ${reportDays} day${reportDays === 1 ? "" : "s"} after their lesson.`
    : "Your existing reports stay until you delete them, or until the school's time for keeping them ends.";
  return (
    <Section title={`Stop the pilot for ${name}`} as="h2" size="md" aria-label={`Stop the pilot for ${name}`}
      description={`You can stop it at any time. No more reports are made until the office switches it on again. ${stay}`}>
      {!sure ? (
        <Button variant="outline" onClick={() => setSure(true)}>Stop the pilot</Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={stop.isPending} aria-busy={stop.isPending || undefined} onClick={() => stop.mutate(classId)}>
            {stop.isPending ? "Stopping…" : "Yes, stop it"}
          </Button>
          <Button variant="outline" onClick={() => setSure(false)}>Cancel</Button>
        </div>
      )}
      {stop.error && (
        <div role="alert" className="mt-3 space-y-1 text-hec-small">
          <p className="text-hec-danger">The pilot was not stopped. Nothing changed; try again.</p>
          <ServerDetails detail={serverDetail(stop.error)} />
        </div>
      )}
    </Section>
  );
}
