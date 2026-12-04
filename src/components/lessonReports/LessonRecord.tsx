import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CircleAlert, CircleDashed, Lock, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { ErrorState, FOCUS, NAME, SkeletonText, StatusBadge } from "@/components/aurelia";
import { useAuth } from "@/hooks/useAuth";
import { useSessionClassReport } from "@/hooks/useSessionClassReport";
import { FADED_LINE_CLASS, WORDING, duration, mmss } from "@/lib/lessonMonitor";
import { RECORD_PART_SOURCES, RECORD_SOURCE_WORD, listWords, recordPartStates, type RecordPart, type RecordPartState } from "@/lib/lessonWorkspace";

/**
 * What was recorded for a lesson, read-only, on the one lesson report page
 * (owner, 25 Nov 2026: the class report and the lesson report are one page):
 * talk-time split, a row for each child, and the transcript, whichever way it
 * arrived - the recorder's, or one the teacher pasted under Record & transcripts.
 * Each part shows only what exists for THIS lesson and is otherwise left
 * empty; nothing is made up (see src/lib/sessionClassReport.ts).
 *
 * Aurelia C1 LI (R2 finding 9): never a heading with nothing under it. Loading is shaped like the parts, a
 * failed read is an error with Retry, a lesson this login cannot read says so. A transcript with no times says
 * it cannot be followed with the recording. Names wrap; they are never cut.
 *
 * Aurelia C2 (R5 Major 3): a read that FAILED is never said as "none". useSessionClassReport reads each source
 * softly (one failing must not take the page down); when it reports which reads failed (`failed`), each part made
 * from a failed read says it could not be read, and one alert at the top names them with Retry. "Nothing from these
 * sources" is said only when every read answered. A hook that does not report failures yet is read as "not known":
 * an empty part then says "none was found, or this login could not read it", never "none".
 * On Aurelia parts: StatusBadge, links and buttons with the system's focus ring and 44 px targets, hec type sizes.
 *
 * Aurelia C3 (R6 Minors 3-4): the alert names only reads this record shows something from (the lesson plan is the
 * Report region's; the approved report and the draft are named as the report's notes on each child). The office's
 * source line says "none", never a bare "no", and the lesson monitor's as "only the lesson's teacher can open it".
 */
const part = "min-w-0 space-y-3 border-t border-hec-line pt-4";
const SHOWN = 300;

const ACTION = cn(
  "inline-flex min-h-hec-target items-center justify-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
  FOCUS,
);
const QUIET_ACTION = cn(
  "inline-flex min-h-hec-target items-center rounded-hec-md px-2 text-hec-small font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline",
  FOCUS,
);

/** What an empty part says, by why it is empty (quietWhenEmpty hides "empty" and "unknown"; never "failed"). */
const EMPTY_WORDS: Record<Exclude<RecordPartState, "shown" | "failed">, string> = {
  empty: "None for this lesson.",
  unknown: "None found, or this login could not read it.",
};

/** The reads `useSessionClassReport` reports as failed, or null while it does not report them. */
function failedReads(d: unknown): string[] | null {
  const f = d && typeof d === "object" ? (d as { failed?: unknown }).failed : undefined;
  return Array.isArray(f) ? f.filter((x): x is string => typeof x === "string") : null;
}

function Part({ title, staff, note, children }: { title: string; staff?: boolean; note?: string | null; children: ReactNode }) {
  return (
    <section className={part} aria-label={title}>
      {/* "Staff only" one way across the page: at the right of its heading, as a Section's action (C6, R9 craft). */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="text-hec-body font-semibold text-hec-ink">{title}</h3>
        {staff || note ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {note && <span className="text-hec-caption text-hec-ink-soft">{note}</span>}
            {staff && <StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** One line in place of a part's content: why it is empty, and for a failed read which reads failed. */
function PartEmpty({ state, sources }: { state: Exclude<RecordPartState, "shown">; sources: string[] }) {
  if (state === "failed") {
    return (
      <p className="flex items-start gap-2 text-hec-small text-hec-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {sources.length ? `${listWords(sources).replace(/^./, (c) => c.toUpperCase())} could not be read` : "This could not be read"}, so
          whether this lesson has any is not known. Try again above.
        </span>
      </p>
    );
  }
  return <p className="text-hec-small text-hec-ink-soft">{EMPTY_WORDS[state]}</p>;
}

const Bar = ({ pct, tone = "bg-hec-ink" }: { pct: number; tone?: string }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken" role="presentation">
    <div className={`h-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

/**
 * `quietWhenEmpty` (Project Aurelia LI r2): a part with nothing to show renders nothing at all. The lesson workspace
 * passes it, because it says above, in its own words, what this login can and cannot see. Every other caller keeps
 * the default. A part whose read FAILED is shown even then (C2). When every part is empty, one line says so.
 */
export default function LessonRecord({ sessionId, classId, quietWhenEmpty = false }: { sessionId: string; classId?: string | null; quietWhenEmpty?: boolean }) {
  const { role } = useAuth() as any;
  const q = useSessionClassReport(sessionId);
  const [all, setAll] = useState(false);
  const d = q.data;
  const L = d?.lesson;
  const paste = `/teacher/recorder?tab=transcripts&lesson=${sessionId}${classId ?? L?.class_id ? `&class=${classId ?? L?.class_id}` : ""}`;
  const noTalk = !d?.talk.monitor && !d?.talk.share && !d?.talk.marks;
  const noKids = (d?.students.length ?? 0) === 0;
  const noTranscript = d?.transcript.kind === null;
  const failed = failedReads(d);
  const states = recordPartStates({ failed, has: { talk: !noTalk, children: !noKids, transcript: !noTranscript } });
  const failedSet = new Set(failed ?? []);
  const sourcesOf = (p: RecordPart) => RECORD_PART_SOURCES[p].filter((s) => failedSet.has(s)).map((s) => RECORD_SOURCE_WORD[s]);
  // The admin's source line: "none" only when the read answered; a failed read, or one not reported, says so (C3: "none",
  // never a bare "no").
  const found = (yes: boolean, source: string) => (yes ? "yes" : failedSet.has(source) ? "could not be read" : failed === null ? "none found" : "none");
  // A part is rendered when it has something, when its read failed, or (outside the workspace) to say it is empty.
  const showPart = (p: RecordPart) => states.parts[p] === "shown" || states.parts[p] === "failed" || !quietWhenEmpty;
  // Turns of a pasted transcript that carry no time: said, never given a made-up one.
  const untimedTurns = d?.transcript.kind === "spoken" ? d.transcript.turns.filter((t) => t.t === null).length : 0;

  return (
    <div className="space-y-4">
      {q.isLoading && <SkeletonText lines={4} label="Loading what was recorded for this lesson" />}
      {q.isError && (
        <ErrorState title="What was recorded for this lesson could not be loaded" body="The lesson report itself is not affected."
          onRetry={() => void q.refetch()} retrying={q.isFetching} />
      )}
      {d && !L && (
        <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
          <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>This lesson could not be found for this login, so nothing recorded for it can be shown.</span>
        </p>
      )}
      {d && L && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={paste} className={ACTION}>{d.transcript.kind === null ? "Paste a transcript" : "Paste another transcript"}</Link>
            <Link to="/transcript-matching" className={QUIET_ACTION}>Match transcripts</Link>
          </div>
          {states.failedWords.length > 0 && (
            <ErrorState title="Some of what was recorded could not be read"
              body={`Could not be read: ${listWords(states.failedWords)}. What is shown below may be incomplete, and nothing here means there is none. The lesson report itself is not affected.`}
              onRetry={() => void q.refetch()} retrying={q.isFetching} />
          )}
          {quietWhenEmpty && states.allEmpty === "empty" && (
            <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
              <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Nothing from these sources for this lesson yet: no who's-speaking taps, no attendance or points, and no transcript that this login can read.</span>
            </p>
          )}
          {quietWhenEmpty && states.allEmpty === "unknown" && (
            <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
              <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Nothing from these sources is shown for this lesson: none was found, or this login could not read it.</span>
            </p>
          )}
          {/* Some parts shown, others hidden, and the reads do not say whether they failed: the hidden ones are not
              claimed to be empty. */}
          {quietWhenEmpty && states.allEmpty === null && Object.values(states.parts).includes("unknown") && (
            <p className="text-hec-caption text-hec-ink-soft">
              Parts not shown here had nothing found, or could not be read by this login.
            </p>
          )}

          {showPart("talk") && (
            <Part title="Share of talk time" staff
              note={d.talk.monitor ? "From the lesson monitor" : d.talk.share ? "Share of words, from the transcript" : d.talk.marks ? "From who's-speaking taps" : undefined}>
              {states.parts.talk !== "shown" && <PartEmpty state={states.parts.talk} sources={sourcesOf("talk")} />}
              {d.talk.monitor && (
                // The lesson monitor's range in its one sentence (Aurelia C10, R13: worded two ways on one page).
                <p className="text-hec-small tabular-nums text-hec-ink">
                  {WORDING.talkRange(d.talk.monitor.teacherPct, d.talk.monitor.othersPct)}.
                </p>
              )}
              {d.talk.share && (
                <div className="space-y-2">
                  {d.talk.share.teacherPct !== null && (
                    <div className="space-y-1">
                      <p className="text-hec-small text-hec-ink">
                        Teacher <b>{d.talk.share.teacherPct} %</b>, everyone else <b>{d.talk.share.othersPct} %</b>{" "}
                        <span className="text-hec-ink-soft">of {d.talk.share.totalWords.toLocaleString()} words</span>
                      </p>
                      <Bar pct={d.talk.share.teacherPct} />
                    </div>
                  )}
                  <ul className="space-y-1">
                    {d.talk.share.speakers.slice(0, 12).map((s) => (
                      <li key={s.speaker} className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-2 text-hec-small text-hec-ink">
                        {/* A speaker label is often a child's name: it wraps, never cut. */}
                        <span className={NAME}>{s.speaker}{s.isTeacher ? " (teacher)" : ""}</span>
                        <Bar pct={s.pct} tone={s.isTeacher ? "bg-hec-ink" : "bg-hec-leaf"} />
                        <span className="text-right tabular-nums">{s.pct} %</span>
                      </li>
                    ))}
                  </ul>
                  {d.talk.note && <p className="text-hec-caption text-hec-ink-soft">{d.talk.note}</p>}
                </div>
              )}
              {d.talk.marks && (
                <div className="space-y-1 text-hec-small text-hec-ink">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Mic className="h-4 w-4 shrink-0" aria-hidden />
                    <span>By who's-speaking taps: teacher <b>{d.talk.marks.teacherPct} %</b>, children <b>{d.talk.marks.childrenPct} %</b>, whole class together <b>{d.talk.marks.chorusPct} %</b></span>
                  </p>
                  <p className="text-hec-caption text-hec-ink-soft">Counted from the moments the teacher or assistant tapped who was talking; a gap of more than 90 seconds counts as 90.</p>
                </div>
              )}
            </Part>
          )}

          {showPart("children") && (
            <Part title={`Each child${d.students.length ? ` (${d.students.length})` : ""}`} staff>
              {states.parts.children !== "shown" && <PartEmpty state={states.parts.children} sources={sourcesOf("children")} />}
              {d.students.length > 0 && (
                <ul className="divide-y divide-hec-line">
                  {d.students.map((s) => (
                    <li key={s.studentId ?? s.name} className="space-y-1 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{s.name}</span>
                        {s.attendance && (
                          <StatusBadge tone={/^absent$/i.test(s.attendance) ? "danger" : "neutral"} icon={null}>{s.attendance}</StatusBadge>
                        )}
                        {s.points !== null && s.points !== 0 && <StatusBadge tone="brass" icon={null}>{s.points} pts</StatusBadge>}
                        {s.wordPct !== null && <StatusBadge tone="neutral" icon={null}>{s.wordPct} % of the words</StatusBadge>}
                        {s.tappedS !== null && <StatusBadge tone="neutral" icon={null}>spoke about {duration(s.tappedS)} (taps)</StatusBadge>}
                        {s.level && <StatusBadge tone="neutral" icon={null}>{s.level}</StatusBadge>}
                        {s.errors ? <StatusBadge tone="neutral" icon={null}>{s.errors} errors noted</StatusBadge> : null}
                      </div>
                      {s.contribution && <p className="text-hec-small text-hec-ink">{s.contribution}</p>}
                      {s.highlight && <p className="text-hec-small text-hec-ink"><span className="text-hec-ink-soft">Highlight: </span>{s.highlight}</p>}
                      {s.focusNext && <p className="text-hec-small text-hec-ink"><span className="text-hec-ink-soft">Focus next: </span>{s.focusNext}</p>}
                      {s.teacherComment && <p className="text-hec-small text-hec-ink"><span className="text-hec-ink-soft">Teacher: </span>{s.teacherComment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Part>
          )}

          {showPart("transcript") && (
            <Part title="Transcript" staff
              note={d.transcript.kind === "monitor" ? "Written by the lesson monitor. Words may be wrong or missing." : d.transcript.note ?? (d.transcript.kind === "spoken" ? "Saved transcript" : undefined)}>
              {states.parts.transcript !== "shown" && <PartEmpty state={states.parts.transcript} sources={sourcesOf("transcript")} />}
              {d.transcript.kind === "monitor" && d.transcript.monitor && (
                <ul className="space-y-1 text-hec-small text-hec-ink">
                  {(all ? d.transcript.monitor.lines : d.transcript.monitor.lines.slice(0, SHOWN)).map((l, i) => (
                    // C11 (the owner's review of checkpoint 13): a line that may not be speech in italics and the secondary
                    // ink, with its words, as the Recording region's transcript says it; never faded by opacity (3.0:1).
                    <li key={i} className={cn("flex gap-2", l.faded ? FADED_LINE_CLASS : l.uncertain ? "text-hec-ink-soft" : "")}>
                      <span className="w-12 shrink-0 pt-0.5 text-hec-caption not-italic tabular-nums text-hec-ink-soft">{mmss(l.t)}</span>
                      <span className="min-w-0 break-words">
                        {l.teacher ? <b>T </b> : null}{l.text}
                        {l.faded ? <span className="ml-1 text-hec-caption not-italic text-hec-ink-soft">(may not be speech)<span className="sr-only"> {WORDING.fadedLine}</span></span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {d.transcript.kind === "spoken" && untimedTurns > 0 && (
                <p className="text-hec-caption text-hec-ink-soft">
                  {untimedTurns === d.transcript.turns.length
                    ? "This transcript carries no times, so it cannot be followed with the recording."
                    : `${untimedTurns} of its ${d.transcript.turns.length} lines carry no time; those cannot be followed with the recording.`}
                </p>
              )}
              {d.transcript.kind === "spoken" && (
                <ul className="space-y-1 text-hec-small text-hec-ink">
                  {(all ? d.transcript.turns : d.transcript.turns.slice(0, SHOWN)).map((t, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="w-12 shrink-0 pt-0.5 text-hec-caption tabular-nums text-hec-ink-soft">{t.t !== null ? mmss(t.t) : "no time"}</span>
                      <span className="min-w-0 break-words"><b>{t.speaker}:</b> {t.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              {d.transcript.kind === "text" && (
                <>
                  <p className="text-hec-caption text-hec-ink-soft">Plain text with no times: it cannot be followed with the recording.</p>
                  <p className="whitespace-pre-line text-hec-small text-hec-ink">{all ? d.transcript.text : d.transcript.text.slice(0, 4000)}{!all && d.transcript.text.length > 4000 ? "…" : ""}</p>
                </>
              )}
              {d.transcript.kind === "text" && d.transcript.text.length > 4000 && !all && (
                <button type="button" className={ACTION} onClick={() => setAll(true)}>Show the whole transcript</button>
              )}
              {(d.transcript.kind === "monitor" || d.transcript.kind === "spoken") && (d.transcript.monitor?.lines.length ?? d.transcript.turns.length) > SHOWN && !all && (
                <button type="button" className={ACTION} onClick={() => setAll(true)}>Show the whole transcript</button>
              )}
            </Part>
          )}

          {role === "admin" && (
            // The office never reads a lesson monitor report (RLS gives it to the lesson's own teacher, by design), so
            // its absence here says who can open it, not that there is none (C3, R6 Minor 4).
            <p className="text-hec-caption text-hec-ink-soft">
              Sources found for this lesson: approved report: {found(d.sources.approved, "approved")};
              draft: {found(d.sources.draft, "draft")};
              lesson monitor: {d.sources.monitor ? "yes" : failedSet.has("monitor") ? "could not be read" : "only the lesson's teacher can open it"};
              saved transcript: {found(d.sources.transcript, "transcripts")};
              who's-speaking taps: {found(d.sources.taps, "marks")}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
