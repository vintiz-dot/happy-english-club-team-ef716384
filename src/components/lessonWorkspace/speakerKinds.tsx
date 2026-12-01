import type { CSSProperties } from "react";
import { BadgeCheck, CircleDashed, CircleHelp, GraduationCap, Hand, Layers, Lock, Mic, Sparkles, UserCheck, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CLASS_MEANING, CLASS_WORD, KIND_MEANING, SPEAKER_CLASSES, chipWords, reportsOpenFor, speakerClassOf,
  type LineSpeaker, type SpeakerClass, type SpeakerKind, type Tri,
} from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";

/**
 * How each speaker KIND looks, in one place for the transcript, the strip and the legends.
 * One colour role per kind (hec-chart tokens), never per child. A kind the computer is unsure of
 * (its guess, a mic group) is striped as well as coloured, so it reads as uncertain in greyscale too.
 * The colour is never the only signal: every chip carries an icon and a word.
 */
export const KIND_ICON: Record<SpeakerKind, LucideIcon> = {
  teacher: GraduationCap,
  named: UserCheck,
  tapped: Hand,
  suggested: CircleHelp,
  mic: Mic,
  several: Users,
  unknown: CircleDashed,
};

const stripe = (token: string): CSSProperties => ({
  backgroundImage: `repeating-linear-gradient(135deg, hsl(var(${token})) 0 3px, transparent 3px 6px)`,
});

/** The fill of a kind: a class, plus a stripe style for the uncertain kinds. */
export const KIND_FILL: Record<SpeakerKind, { className: string; style?: CSSProperties }> = {
  teacher: { className: "bg-hec-chart-1" },
  named: { className: "bg-hec-chart-3" },
  tapped: { className: "bg-hec-chart-5" },
  suggested: { className: "bg-transparent", style: stripe("--hec-chart-2") },
  mic: { className: "bg-transparent", style: stripe("--hec-chart-4") },
  // Its own fill (not the mic's clay): a dark neutral, "more than one voice, unresolved".
  several: { className: "bg-hec-ink-soft" },
  unknown: { className: "bg-hec-line-strong" },
};

export function KindSwatch({ kind, className }: { kind: SpeakerKind; className?: string }) {
  const f = KIND_FILL[kind];
  return <span aria-hidden="true" className={cn("inline-block h-3 w-3 shrink-0 rounded-hec-sm border border-hec-line", f.className, className)} style={f.style} />;
}

/**
 * The four classes of speech (confirmed, the computer's, not known, overlapping), each with its own icon and its
 * own chip edge, so they differ in shape and in words as well as in colour (Aurelia C1 LI, brief s.4):
 *   confirmed  solid ink edge, ink text, a check
 *   suggested  dashed edge, soft text, a spark (the computer's)
 *   unknown    dotted edge, soft text, a dashed circle
 *   overlap    a double edge (two voices), soft text
 */
export const CLASS_ICON: Record<SpeakerClass, LucideIcon> = {
  confirmed: BadgeCheck,
  suggested: Sparkles,
  unknown: CircleDashed,
  overlap: Layers,
};

const CLASS_EDGE: Record<SpeakerClass, string> = {
  confirmed: "border border-solid border-hec-ink-soft text-hec-ink",
  // 1.5 px in the faint ink, so the dashes read as a shape, not a hairline (R5 Major 2).
  suggested: "border-[1.5px] border-dashed border-hec-ink-faint text-hec-ink-soft",
  unknown: "border border-dotted border-hec-line-strong text-hec-ink-soft",
  overlap: "border-[3px] border-double border-hec-line-strong text-hec-ink-soft",
};

/** A small mark of a class: its icon and edge, for legends and filters. */
export function ClassMark({ cls, className }: { cls: SpeakerClass; className?: string }) {
  const Icon = CLASS_ICON[cls];
  return (
    <span aria-hidden="true" className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-hec-sm bg-hec-surface", CLASS_EDGE[cls], className)}>
      <Icon className="h-3 w-3" />
    </span>
  );
}

/**
 * The speaker chip on a transcript line: the kind's swatch and icon, then its words (chipWords). Only what a person
 * confirmed is a bare name or a bare "Teacher"; the computer's guess reads "Maybe Zoe (computer's guess)", the
 * teacher's lapel alone "Teacher (lapel, not confirmed)", a mic group "A child at mic 2 (not named)", and the rest
 * "Not known" or "Several voices", ON the chip, for everyone (Aurelia C2, R5 Major 2). The edge repeats the class.
 */
export function SpeakerChip({ speaker }: { speaker: LineSpeaker }) {
  const Icon = KIND_ICON[speaker.kind];
  const cls = speakerClassOf(speaker);
  const words = chipWords(speaker);
  // The class sets the edge and the ink: a person's answer solid, the computer's dashed, not known dotted,
  // several voices double. The colour that ties the chip to the strip above is the kind's own swatch.
  return (
    <span
      data-speaker-class={cls}
      className={cn("inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 rounded-hec-sm bg-hec-surface px-1.5 py-0.5 text-hec-caption", CLASS_EDGE[cls])}
      title={`${CLASS_WORD[cls]}. ${KIND_MEANING[speaker.kind]}`}
    >
      <KindSwatch kind={speaker.kind} className="h-2.5 w-2.5" />
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 whitespace-normal break-words">
        {words.visible}
        {words.srExtra ? <span className="sr-only">{words.srExtra}</span> : null}
      </span>
    </span>
  );
}

/**
 * The four classes in words, with the number of lines in each when given. Used above the transcript and
 * under the strip, so the same four words and marks are read everywhere on the page.
 */
export function SpeakerClassLegend({ counts, className }: { counts?: Record<SpeakerClass, number>; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-2 sm:grid-cols-2", className)} aria-label="Kinds of speaker">
      {/* Checkpoint 7 review (a11y): each group is a <div> holding exactly one <dt> and one <dd> (the mark sits inside
          the term, hidden from the reader), so every label is programmatically tied to its meaning; the meaning and
          the counts are in full ink, never under 4.5:1 whatever the surface. */}
      {SPEAKER_CLASSES.map((c) => (
        <div key={c} className="min-w-0">
          <dt className="flex min-w-0 items-start gap-2 text-hec-small font-medium text-hec-ink">
            <ClassMark cls={c} className="mt-0.5" />
            <span className="min-w-0">
              {CLASS_WORD[c]}
              {counts ? <span className="ml-1 font-normal tabular-nums">({counts[c]} line{counts[c] === 1 ? "" : "s"})</span> : null}
            </span>
          </dt>
          <dd className="ml-7 text-hec-caption text-hec-ink">{CLASS_MEANING[c]}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The one honest line shown in place of a monitor panel when the caller cannot read the report.
 * `reportDays` is the window as read (lesson_monitor_settings); without it no number of days is printed.
 * `reportReadable` "yes" (the caller is the lesson's own teacher, inside the window, and the read worked): an empty read
 * means there is no report, so that is what it says, not who may open one (Aurelia C5, R8 Minor 4).
 * `noReportWhy` (noMonitorReportWhy, src/lib/lessonWorkspace.ts): the lesson's own lifecycle knows no report is ever made
 * (a stopped recording, a refusal, a class switched off). Then that is what it says, with no lock: who may open a report
 * is beside the point for one that will not exist (Aurelia C7, R10 Minor 4). A failed read is still said as one.
 */
export function MonitorNotice({ access, what, reportDays, reportReadable, noReportWhy }: {
  access: MonitorAccess; what: string; reportDays?: number | null; reportReadable?: Tri; noReportWhy?: string | null;
}) {
  if (access === "visible") return null;
  const none = (access === "none_readable" && reportReadable === "yes") || (access !== "read_failed" && !!noReportWhy);
  const text = noReportWhy && access !== "read_failed"
    ? `No lesson monitor report is made for this lesson: ${noReportWhy}.`
    : access === "not_own_teacher"
      ? `Only the lesson's own teacher can open the lesson monitor's ${what}. The office cannot, by design.`
      : access === "read_failed"
        ? `The lesson monitor's report could not be read, so its ${what} cannot be shown.`
        : none
          ? "There is no lesson monitor report for this lesson."
          : `No lesson monitor report you can open for this lesson. ${reportsOpenFor(reportDays)}`;
  return (
    <p className="flex items-start gap-2 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
      {none ? <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> : <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>{text}</span>
    </p>
  );
}

/** Seconds as people read them: "45 s", "3 min 20 s", "1 h 4 min". */
export function seconds(s: number): string {
  const n = Math.max(0, Math.round(s));
  if (n < 60) return `${n} s`;
  if (n < 3600) {
    const m = Math.floor(n / 60), r = n % 60;
    return r ? `${m} min ${r} s` : `${m} min`;
  }
  const h = Math.floor(n / 3600), m = Math.round((n % 3600) / 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}
