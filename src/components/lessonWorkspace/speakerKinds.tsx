import type { CSSProperties } from "react";
import { CircleDashed, CircleHelp, GraduationCap, Hand, Lock, Mic, UserCheck, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { KIND_MEANING, KIND_WORD, reportsOpenFor, type LineSpeaker, type SpeakerKind } from "@/lib/lessonWorkspace";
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

/** The speaker chip on a transcript line: icon + word (+ the name only for a person's own answer or tap). */
export function SpeakerChip({ speaker }: { speaker: LineSpeaker }) {
  const Icon = KIND_ICON[speaker.kind];
  const word = KIND_WORD[speaker.kind];
  const showsName = speaker.kind === "named" || speaker.kind === "tapped" || speaker.kind === "suggested";
  // A person's answer (teacher, named, tapped) in ink; the computer's kinds in soft ink. The colour that ties
  // the chip to the strip above is the kind's own swatch, so the two always match.
  const tone = speaker.kind === "teacher" || speaker.kind === "named" || speaker.kind === "tapped"
    ? "text-hec-ink"
    : "text-hec-ink-soft";
  return (
    <span
      className={cn("inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 rounded-hec-sm border border-hec-line bg-hec-surface px-1.5 py-0.5 text-hec-caption", tone,
        (speaker.kind === "suggested" || speaker.kind === "mic") && "border-dashed")}
      title={KIND_MEANING[speaker.kind]}
    >
      <KindSwatch kind={speaker.kind} className="h-2.5 w-2.5" />
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 whitespace-normal break-words">
        {showsName ? <>{speaker.label}<span className="sr-only">, {word.toLowerCase()}</span></> : speaker.kind === "mic" ? speaker.label : word}
      </span>
    </span>
  );
}

/**
 * The one honest line shown in place of a monitor panel when the caller cannot read the report.
 * `reportDays` is the window as read (lesson_monitor_settings); without it no number of days is printed.
 */
export function MonitorNotice({ access, what, reportDays }: { access: MonitorAccess; what: string; reportDays?: number | null }) {
  if (access === "visible") return null;
  const text = access === "not_own_teacher"
    ? `Only the lesson's own teacher can open the lesson monitor's ${what}. The office cannot, by design.`
    : access === "read_failed"
      ? `The lesson monitor's report could not be read, so its ${what} cannot be shown.`
      : `No lesson monitor report you can open for this lesson. ${reportsOpenFor(reportDays)}`;
  return (
    <p className="flex items-start gap-2 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
      <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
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
