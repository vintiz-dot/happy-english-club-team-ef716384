import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { mmss } from "@/lib/lessonMonitor";
import { alignReasonWord, fitFigures, micAlignmentWarning, micLabel, type MonitorView } from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { MonitorNotice, seconds } from "./speakerKinds";

/**
 * The microphones as the report found them: which tracks were kept, how each mic was aligned to the room
 * (method, residual, drift) or why it was left out, mics that look swapped, seat corrections the engine
 * suggests, and how far each track's audio reached. Stated as found. There is no overall "healthy"
 * verdict: the report does not give one, so neither does the screen.
 */
export interface MicHealthProps {
  view: MonitorView | null;
  access: MonitorAccess;
  /** Child id -> name, for the seat suggestions (lesson roster). Unknown ids read "a child". */
  nameOf: (id: string) => string;
  /** Default "Microphones". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
  /** The report window as read, for the notice shown when no report can be opened. */
  reportDays?: number | null;
  /** Why no monitor report is ever made for this lesson (noMonitorReportWhy), when the lifecycle knows (C7, R10 Minor 4). */
  noReportWhy?: string | null;
}

const MIC_FLAG = /(_missing|^teacher_mic_loud|^recorder_gap)$/;

function coverageWord(key: string): string {
  const m = /^(.+)_until_s$/.exec(key);
  if (!m) return key;
  const track = m[1] === "room" ? "Room microphone" : m[1] === "teacher" ? "Teacher's microphone" : micLabel(m[1]);
  return `${track}: audio until`;
}

export function MicHealth({ view, access, nameOf, title = "Microphones", headingAs = "h3", divided = true, className, reportDays, noReportWhy }: MicHealthProps) {
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <MonitorNotice access={access} what="microphone details" reportDays={reportDays} noReportWhy={noReportWhy} />
      </Section>
    );
  }
  if (!view || view.status === "refused") return null;
  const m = view.mics;
  const micFlags = view.flags.filter((f) => MIC_FLAG.test(f.kind));
  const fitted = new Set(m?.fits.map((f) => f.track) ?? []);
  const rejectedOnly = Object.entries(m?.rejected ?? {}).filter(([k]) => !fitted.has(k));
  const warning = micAlignmentWarning(m);

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}
      description="As the report found them. Figures are the engine's own; nothing here is a verdict on the equipment.">
      {!m && !view.coverage.length && !micFlags.length ? (
        <EmptyState compact kind="none" title="No microphone details" body="This report has no microphone part (an older report, or a lesson without the Lark mics)." />
      ) : (
        <div className="space-y-5">
          {warning ? (
            <div role="alert" className="space-y-2 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-3 text-hec-small text-hec-warn">
              <p className="font-semibold">{warning.title}</p>
              <ul className="space-y-1">
                {warning.mics.map((w) => (
                  <li key={w.track}><span className="font-medium">{w.label}:</span> {w.why}. {w.check}</li>
                ))}
              </ul>
              <p>{warning.after}</p>
            </div>
          ) : null}
          {m ? (
            <div className="space-y-1 text-hec-small text-hec-ink">
              <p>
                {m.teacherWorn
                  ? "The report says the teacher wore the lapel microphone, so teacher lines and talk time are shown."
                  : "The report does not say the teacher wore the lapel microphone, so teacher lines and talk time are left out."}
              </p>
              {m.engine ? <p className="text-hec-ink-soft">Engine: {m.engine}{m.reference ? `, aligned to the ${m.reference} track` : ""}.</p> : null}
              <p className="text-hec-ink-soft">
                Mic tracks kept: {m.tracks.length ? m.tracks.map(micLabel).join(", ") : "none"}.
              </p>
            </div>
          ) : null}

          {m && (m.fits.length || rejectedOnly.length) ? (
            <ul className="divide-y divide-hec-line" aria-label="Alignment of each mic">
              {m.fits.map((f) => (
                <li key={f.track} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="text-hec-body font-medium text-hec-ink">{micLabel(f.track)}</span>
                  {f.ok === true ? <StatusBadge tone="success">Aligned</StatusBadge>
                    : f.ok === false ? <StatusBadge tone="warn">Left out</StatusBadge>
                      : <StatusBadge tone="neutral">Not stated</StatusBadge>}
                  <span className="min-w-0 basis-full text-hec-small text-hec-ink-soft sm:basis-auto">
                    {f.ok === false ? `Left out because ${alignReasonWord(f.reason ?? m.rejected[f.track])}.` : fitFigures(f) || "No figures stored."}
                  </span>
                </li>
              ))}
              {rejectedOnly.map(([k, why]) => (
                <li key={k} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="text-hec-body font-medium text-hec-ink">{micLabel(k)}</span>
                  <StatusBadge tone="warn">Left out</StatusBadge>
                  <span className="text-hec-small text-hec-ink-soft">Left out because {alignReasonWord(why)}.</span>
                </li>
              ))}
            </ul>
          ) : null}

          {m && (m.swapsByVoice.length || m.swapsByDevice.length) ? (
            <div className="space-y-1">
              <p className="text-hec-small font-semibold text-hec-ink">Mics that look swapped</p>
              <ul className="space-y-1 text-hec-small text-hec-ink-soft">
                {m.swapsByVoice.map((s, i) => (
                  <li key={`v${i}`}>{s.mics.map(micLabel).join(" and ")}: each one's confident voices are the other's seated children, so nothing is named on them.</li>
                ))}
                {m.swapsByDevice.map((s, i) => (
                  <li key={`d${i}`}>{s.mics.map(micLabel).join(" and ")}: the transmitters look labelled the wrong way round.</li>
                ))}
              </ul>
              {m.unnamedSegments !== null ? <p className="text-hec-caption text-hec-ink-soft">{m.unnamedSegments} piece{m.unnamedSegments === 1 ? "" : "s"} left unnamed because of this.</p> : null}
            </div>
          ) : null}

          {m && m.mapSuggestions.length ? (
            <div className="space-y-1">
              <p className="text-hec-small font-semibold text-hec-ink">Seat suggestions for the mic board</p>
              <ul className="space-y-1 text-hec-small text-hec-ink-soft">
                {m.mapSuggestions.map((s, i) => (
                  <li key={i}>
                    The engine heard {nameOf(s.childId)} mostly at {micLabel(s.mic)} ({seconds(s.seconds)}{s.share !== null ? `, ${Math.round(s.share * 100)} % of that child's confidently matched speech` : ""})
                    {s.boardMic ? `; the board had them at ${micLabel(s.boardMic)}` : ""}{s.fromS !== null ? `, from ${mmss(s.fromS)}` : ""}. A suggestion only.
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {view.coverage.length ? (
            <ul className="space-y-1 text-hec-small text-hec-ink-soft" aria-label="How far each track reached">
              {view.coverage.map((c) => (
                <li key={c.key}>{coverageWord(c.key)}{/_until_s$/.test(c.key) ? " " : ": "}{c.value === null ? "not stated" : <span className="tabular-nums">{/_until_s$/.test(c.key) ? mmss(c.value) : c.value}</span>}</li>
              ))}
            </ul>
          ) : null}

          {micFlags.length ? (
            <ul className="space-y-1 text-hec-small text-hec-ink" aria-label="Microphone flags">
              {micFlags.map((f, i) => <li key={i}>{f.text}</li>)}
            </ul>
          ) : null}
        </div>
      )}
    </Section>
  );
}
