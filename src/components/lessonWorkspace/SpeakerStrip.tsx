import { memo } from "react";
import { cn } from "@/lib/utils";
import { EmptyState, Section, type HeadingLevel } from "@/components/aurelia";
import { WORDING, mmss } from "@/lib/lessonMonitor";
import {
  CLASS_WORD, KIND_WORD, SPEAKER_CLASSES, SPEAKER_KINDS, speakerClassOf,
  type MonitorView, type SpeakerClass, type SpeakerKind, type StripSegment,
} from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { ClassMark, KIND_FILL, KindSwatch, MonitorNotice, seconds } from "./speakerKinds";

/**
 * Who spoke when, line by line: a flat band built from the transcript lines' real start and end times,
 * one colour role per speaker KIND (not per child), with a legend and the same facts as a sentence.
 * It is NOT a waveform: every block has the same height, and a gap means "no transcript line", not
 * silence. The playhead is the one moving thing. Under it, when the report has it, the microphones'
 * 10-second talk split (teacher / others), only when the teacher wore the lapel.
 */
export interface SpeakerStripProps {
  view: MonitorView | null;
  access: MonitorAccess;
  /** Lesson seconds of the playhead, or null. */
  position: number | null;
  /** Default "Who spoke when". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

const pct = (n: number, total: number) => `${Math.max(0, Math.min(100, (n / total) * 100))}%`;

/**
 * "Others" on the microphone split is not a voice kind: it is "not the teacher's microphone, not known who".
 * So it is hatched in the line colour over the track (R2 finding 6), never a solid slate that reads like
 * "Several voices" one chart above.
 */
const OTHERS_STYLE = {
  backgroundImage: "repeating-linear-gradient(135deg, hsl(var(--hec-line-strong)) 0 2px, transparent 2px 5px)",
};

/**
 * The bands, drawn once per report: the playhead re-renders the strip many times a second and only the head moves
 * (R5 Minor 8), so the hundreds of spans are kept out of that render.
 */
const StripBands = memo(function StripBands({ strip, total }: { strip: StripSegment[]; total: number }) {
  return (
    <>
      {strip.map((s, k) => {
        const f = KIND_FILL[s.kind as SpeakerKind];
        return (
          <span
            key={k}
            className={cn("absolute inset-y-0", f.className)}
            style={{ left: pct(s.t, total), width: `max(1px, ${pct(s.e - s.t, total)})`, ...(f.style ?? {}) }}
          />
        );
      })}
    </>
  );
});

export function SpeakerStrip({ view, access, position, title = "Who spoke when", headingAs = "h3", divided = true, className }: SpeakerStripProps) {
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <MonitorNotice access={access} what="speaker timeline" />
      </Section>
    );
  }
  if (!view || view.status === "refused" || !view.lines.length) {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <EmptyState compact kind="none" title="No lines to place" body="The report has no transcript lines, so there is no timeline of who spoke." />
      </Section>
    );
  }

  const end = Math.max(view.durationS ?? 0, ...view.lines.map((l) => l.e));
  const total = end > 0 ? end : 1;
  const present = SPEAKER_KINDS.filter((k) => view.lineSeconds[k] > 0);
  const summary = present.map((k) => `${KIND_WORD[k]} ${seconds(view.lineSeconds[k])}`).join(", ");
  // The same line time by the four classes (a teacher's line is confirmed when answered, the computer's when
  // only the lapel carried it), so the strip reads in the transcript's words too.
  const byClass: Record<SpeakerClass, number> = { confirmed: 0, suggested: 0, unknown: 0, overlap: 0 };
  for (const l of view.lines) byClass[speakerClassOf(l.speaker)] += Math.max(0, l.e - l.t);
  const classes = SPEAKER_CLASSES.filter((c) => byClass[c] > 0);
  const head = position != null ? pct(position, total) : null;

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}
      description="Built from the transcript lines' start and end times. A gap is a moment with no line, not silence. Line time is not exact speaking time.">
      <div className="space-y-2">
        <div
          role="img"
          aria-label={`Transcript line time by speaker kind: ${summary}. Lesson length ${mmss(total)}.`}
          className="relative h-6 w-full overflow-hidden rounded-hec-sm bg-hec-chart-track"
        >
          <StripBands strip={view.strip} total={total} />
          {/* The head is a full-width layer moved by transform (MOTION_SYSTEM s.6), its 2 px mark at the layer's left edge. */}
          {head ? (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 will-change-transform" style={{ transform: `translateX(${head})` }}>
              <span className="absolute inset-y-0 left-0 w-0.5 bg-hec-ink" />
            </span>
          ) : null}
        </div>
        <div className="flex justify-between text-hec-caption tabular-nums text-hec-ink-soft" aria-hidden="true">
          <span>0:00</span>
          <span>{mmss(total / 2)}</span>
          <span>{mmss(total)}</span>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Legend">
          {present.map((k) => (
            <li key={k} className="inline-flex items-center gap-2 text-hec-caption text-hec-ink">
              <KindSwatch kind={k} />
              <span>{KIND_WORD[k]}</span>
              <span className="tabular-nums text-hec-ink-soft">{seconds(view.lineSeconds[k])}</span>
            </li>
          ))}
          <li className="inline-flex items-center gap-2 text-hec-caption text-hec-ink">
            <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-hec-sm border border-hec-line bg-hec-chart-track" />
            <span>No line</span>
          </li>
        </ul>
        {/* The lapel alone is the computer's too (speakerClassOf), though the teacher's band is solid (R5 Minor 6).
            C4 (R5 Minor 7, rest): the seconds are said once, in the legend above; this line only says what the stripes
            mean, and the list under it is the other measure, who decided each line. */}
        <p className="text-hec-small text-hec-ink-soft">
          Striped kinds are the computer's, not a person's answer; so is a Teacher line that only
          the teacher's lapel microphone carried (its chip says "lapel, not confirmed").{classes.length ? " Below, the same lines by who decided them:" : ""}
        </p>
        {classes.length ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Line time by kind of speaker">
            {classes.map((c) => (
              <li key={c} className="inline-flex items-center gap-2 text-hec-caption text-hec-ink">
                <ClassMark cls={c} />
                <span>{CLASS_WORD[c]}</span>
                <span className="tabular-nums text-hec-ink-soft">{seconds(byClass[c])}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {position === null ? (
          // One sentence for an absence (Aurelia C10, R11/R13: two sentences explained it, carried since R5).
          <p className="text-hec-caption text-hec-ink-soft">No playhead until the recording plays or is cued.</p>
        ) : null}
      </div>

      {view.talk && view.talk.timeline ? (
        <div className="mt-6 space-y-2">
          <p className="text-hec-small text-hec-ink">{WORDING.talkRange(view.talk.teacherPct, view.talk.othersPct)}.</p>
          <div
            role="img"
            aria-label={`When the teacher and others were speaking, in ${view.talk.stepS}-second steps, from the microphones`}
            className="flex h-3 w-full overflow-hidden rounded-hec-sm bg-hec-chart-track"
          >
            {view.talk.timeline.split("").map((c, i) => (
              <span key={i} className={cn("h-full flex-1", c === "T" ? "bg-hec-chart-1" : "bg-transparent")}
                style={c === "O" ? OTHERS_STYLE : undefined} />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-hec-caption text-hec-ink" aria-label="Legend for the microphone split">
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-hec-sm bg-hec-chart-1" />Teacher's microphone</li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-hec-sm border border-hec-line-strong bg-hec-chart-track" style={OTHERS_STYLE} />
              Others
            </li>
          </ul>
          <p className="text-hec-caption text-hec-ink-soft">{WORDING.others} A range, because the microphones cannot tell exactly.</p>
        </div>
      ) : null}
    </Section>
  );
}
