/**
 * A child's recent register as a strip of marks, oldest first (Aurelia FAM-HOME, the Learning Portrait).
 *
 * Drawn ONLY from the attendance rows the family home already reads (the last 30 days, now with their date).
 * Each mark has its icon, its tone and its WORD (sr-only beside the mark, and in the legend), so a state is never
 * colour alone; Absent stays red with its word, as everywhere else in the app. No percentage, no judgement: the one
 * sentence is the count the page already computed (Present + Late of every marked lesson).
 */
import { Check, Clock, Minus, X, CircleDot, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_PANEL, TONE_TEXT, type Tone } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";

export interface AttendanceMark {
  /** "2026-11-20", a calendar date */
  date: string;
  /** the register's status as stored: Present, Late, Absent, Excused */
  status: string;
}

const KNOWN = ["Present", "Late", "Absent", "Excused"] as const;
type Known = (typeof KNOWN)[number];

const MARK: Record<Known, { tone: Tone; icon: LucideIcon; key: FamilyCopyKey }> = {
  Present: { tone: "success", icon: Check, key: "att.Present" },
  Late: { tone: "warn", icon: Clock, key: "att.Late" },
  Absent: { tone: "danger", icon: X, key: "att.Absent" },
  Excused: { tone: "neutral", icon: Minus, key: "att.Excused" },
};

function isKnown(s: string): s is Known {
  return (KNOWN as readonly string[]).includes(s);
}

/** "2026-11-20" -> "20 Nov" (read at local midnight: a calendar date never shifts by time zone). */
function shortDay(d: string): string {
  const t = new Date(`${d}T00:00:00`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "2026-11-20" -> "Friday 20 November" for a screen reader. */
function longDay(d: string): string {
  const t = new Date(`${d}T00:00:00`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

/** At most this many marks are drawn (the newest); the count sentence covers every row read. */
const MAX_MARKS = 16;

export function AttendanceStrip({
  marks,
  present,
  total,
  className,
}: {
  marks: AttendanceMark[];
  /** Present + Late, as the page counts it */
  present: number;
  /** every marked lesson in the window, as the page counts it */
  total: number;
  className?: string;
}) {
  const sorted = [...marks].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const shown = sorted.slice(-MAX_MARKS);
  const used = new Set(shown.map((m) => (isKnown(m.status) ? m.status : "other")));

  if (total === 0 && shown.length === 0) {
    return (
      <p className={cn("text-hec-small text-hec-ink-soft", className)}>
        <FamilyBi k="att.none" viClassName="text-hec-caption" />
      </p>
    );
  }

  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      {shown.length > 0 && (
        <ol className="flex flex-wrap gap-x-2 gap-y-3" aria-label={familyCopy["att.title"].en}>
          {shown.map((m, i) => {
            const spec = isKnown(m.status) ? MARK[m.status] : null;
            const Icon = spec ? spec.icon : CircleDot;
            const tone: Tone = spec ? spec.tone : "neutral";
            const word = spec ? familyCopy[spec.key].en : m.status;
            return (
              <li key={`${m.date}-${i}`} className="flex w-11 flex-col items-center gap-1">
                <span
                  aria-hidden="true"
                  title={`${shortDay(m.date)}: ${word}`}
                  className={cn("flex h-8 w-8 items-center justify-center rounded-full border", TONE_PANEL[tone], TONE_TEXT[tone])}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span aria-hidden="true" className="whitespace-nowrap text-hec-caption tabular-nums text-hec-ink-soft">
                  {shortDay(m.date)}
                </span>
                <span className="sr-only">{`${longDay(m.date)}: ${word}`}</span>
              </li>
            );
          })}
        </ol>
      )}

      {total > 0 && (
        <p className="text-hec-small text-hec-ink">
          {fill(familyCopy["att.summary"].en, { present, total })}
          <span lang="vi" className="block text-hec-caption text-hec-ink-soft">
            {fill(familyCopy["att.summary"].vi, { present, total })}
          </span>
        </p>
      )}

      {shown.length > 0 && (
        <ul aria-label={familyCopy["att.legend"].en} className="flex flex-wrap gap-x-4 gap-y-2 text-hec-caption text-hec-ink-soft">
          {KNOWN.filter((k) => used.has(k)).map((k) => {
            const spec = MARK[k];
            const Icon = spec.icon;
            return (
              <li key={k} className="inline-flex items-center gap-1">
                <span aria-hidden="true" className={cn("flex h-5 w-5 items-center justify-center rounded-full border", TONE_PANEL[spec.tone], TONE_TEXT[spec.tone])}>
                  <Icon className="h-3 w-3" />
                </span>
                <span>
                  {familyCopy[spec.key].en}
                  <span lang="vi" className="text-hec-ink-faint"> · {familyCopy[spec.key].vi}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
