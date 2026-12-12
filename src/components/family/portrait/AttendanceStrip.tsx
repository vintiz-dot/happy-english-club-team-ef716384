/**
 * A child's recent register (Aurelia FAM-HOME, the Learning Portrait).
 *
 * Drawn ONLY from the attendance rows the family home already reads: the last 30 days, each mark with its lesson's
 * date, lessons really held (stored status "Held") up to today only (never a scheduled or cancelled lesson). Each mark
 * has its icon, its tone and its WORD, so a state is never colour alone; Absent stays red with its word under the
 * mark, as everywhere else in the app. No percentage, no judgement: the one sentence is the count the page already
 * computed (Present + Late of every marked lesson).
 *
 * Round 3: only HELD lessons' marks reach here (a scheduled lesson's seeded mark never does). Every date is English
 * over its Vietnamese numeric form, every state's word English over Vietnamese (in the rows, under an Absent mark and
 * in the key, which sits right under the strip); when the family's read may be missing lessons (an enrolment with an
 * end date) one quiet line says so and the empty case never claims completeness.
 *
 * Round 2 (R1 Minor 12): with three marks or fewer each is a short row (date, icon, word), so one or two marks do
 * not look like an unfinished strip; with more, the strip, with the word under every Absent mark.
 */
import { Check, Clock, Minus, X, CircleDot, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_PANEL, TONE_TEXT, type Tone } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { dayEn, dayVi, shortEn, shortVi, spokenEn } from "@/components/family/familyDates";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { registerFraming, type ShortCause } from "@/components/family/weekSentence";

export interface AttendanceMark {
  /** "2026-11-20", the lesson's calendar date */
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

/** At most this many marks are drawn (the newest); the count sentence covers every row read. */
const MAX_MARKS = 16;

/** Up to this many unmarked lessons are named by their date; beyond it the count and the newest dates (R5 Minor 5). */
const DATED_UP_TO = 3;

/** "Tue 24 Nov, Wed 25 Nov and Thu 26 Nov" (or the Vietnamese "T3 24/11, T4 25/11 và T5 26/11"). */
function joinDays(days: string[], fmt: (d: string) => string, and: string): string {
  const words = days.map(fmt);
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} ${and} ${words[words.length - 1]}`;
}

/**
 * The line about held lessons nobody marked: dated, so a parent can ask the teacher about the right lesson. One
 * lesson: its day; two or three on different days: those days; more (or two on one day): the count and the newest
 * dates. Without dates (an older read) the count alone, as before.
 */
function unmarkedLine(n: number, dates: string[]): { k: FamilyCopyKey; en: Record<string, string | number>; vi: Record<string, string | number> } {
  const days = [...new Set(dates.filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)).map((d) => d.slice(0, 10)))].sort();
  if (!days.length) return { k: n === 1 ? "att.unmarkedOne" : "att.unmarked", en: { n }, vi: { n } };
  if (n === 1 && days.length === 1) return { k: "att.unmarkedOnDay", en: { day: dayEn(days[0]) }, vi: { day: dayVi(days[0]) } };
  const and = familyCopy["list.and"];
  if (n <= DATED_UP_TO && days.length === n) {
    return { k: "att.unmarkedOnDays", en: { days: joinDays(days, dayEn, and.en) }, vi: { days: joinDays(days, dayVi, and.vi) } };
  }
  const newest = days.slice(-DATED_UP_TO);
  return {
    k: "att.unmarkedMany",
    en: { n, days: joinDays(newest, dayEn, and.en) },
    vi: { n, days: joinDays(newest, dayVi, and.vi) },
  };
}

/** Up to this many marks are listed as rows instead of a strip. */
export const ROWS_UP_TO = 3;

export function AttendanceStrip({
  marks,
  present,
  total,
  mayBeShort = false,
  shortCause = null,
  unmarked = 0,
  unmarkedDates = [],
  name,
  className,
}: {
  /**
   * C1 FAM (R4 Minor 3): held lessons in the window whose only row is the seeded "Present" nobody made (marked_by
   * empty). They are not in `marks`, `present` or `total` (nobody marked the child there); one line says how many.
   */
  unmarked?: number;
  /** C2 FAM (R5 Minor 5): those lessons' dates ("2026-11-26"), so the line can say which lesson to ask about. */
  unmarkedDates?: string[];
  /** why the register may be short (round 5): "unread" = the enrolments could not be read */
  shortCause?: ShortCause | null;
  /** the child's given name, for the caveat */
  name?: string;
  marks: AttendanceMark[];
  /** Present + Late, as the page counts it */
  present: number;
  /** every held lesson with a mark in the window, as the page counts it */
  total: number;
  /** some lessons may be hidden from the family's read (an enrolment with an end date): never claim the list is complete */
  mayBeShort?: boolean;
  className?: string;
}) {
  const sorted = [...marks].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const shown = sorted.slice(-MAX_MARKS);
  const used = new Set(shown.map((m) => (isKnown(m.status) ? m.status : "other")));
  const asRows = shown.length > 0 && shown.length <= ROWS_UP_TO;
  // Round 4: the SAME rule as the band's week sentence (registerFraming), so the two can never disagree: when lessons
  // may be hidden, the count says "shown" and the caveat stands beside it.
  // Round 5: the list's own caveat ("this list"), or, when the enrolments could not be read, that the page could not
  // check (it no longer blames a class the child left).
  const framing = registerFraming(mayBeShort, { cause: shortCause, where: "list", name });
  // Round 5 (R4 Minor 4): the count covers every mark read; the strip draws the newest MAX_MARKS. When fewer are drawn
  // than counted, one line says how many are drawn, so "shown" never counts lessons that are not on the screen.
  const drawnNote =
    total > shown.length && shown.length > 0 ? (
      <p className="text-hec-caption tabular-nums text-hec-ink-soft">
        <FamilyBi k="att.drawnNewest" vars={{ k: shown.length }} viClassName="text-hec-caption text-hec-ink-faint" />
      </p>
    ) : null;
  const unmarkedSay = unmarked > 0 ? unmarkedLine(unmarked, unmarkedDates) : null;
  const unmarkedNote = unmarkedSay ? (
    <p className="text-pretty text-hec-caption tabular-nums text-hec-ink-soft">
      <FamilyBi k={unmarkedSay.k} vars={unmarkedSay.en} viVars={unmarkedSay.vi} viClassName="text-hec-caption text-hec-ink-faint" />
    </p>
  ) : null;
  const shortNote = framing.caveat ? (
    <p className="text-pretty text-hec-caption text-hec-ink-soft">
      <span lang="vi">{framing.caveat.vi}</span>
      <span className="block text-hec-caption text-hec-ink-faint">{framing.caveat.en}</span>
    </p>
  ) : null;
  // Round 4: the one-sentence summary comes FIRST, before the strip or the rows.
  const summaryKey: FamilyCopyKey = framing.complete
    ? total === 1 ? "att.summaryOne" : "att.summary"
    : total === 1 ? "att.summaryShownOne" : "att.summaryShown";
  const summary =
    total > 0 ? (
      <p className="text-pretty text-hec-body text-hec-ink">
        <FamilyBi k={summaryKey} vars={{ present, total }} viClassName="mt-1 text-hec-small" />
      </p>
    ) : null;

  if (total === 0 && shown.length === 0) {
    return (
      <div className={cn("min-w-0 space-y-2", className)}>
        <p className="text-hec-small text-hec-ink-soft">
          <FamilyBi k={framing.complete ? "att.none" : "att.noneMaybe"} viClassName="text-hec-caption" />
        </p>
        {unmarkedNote}
        {shortNote}
      </div>
    );
  }

  return (
    <div className={cn("min-w-0 space-y-4", className)}>
      {summary}
      {drawnNote}
      {unmarkedNote}
      {asRows && (
        <ul className="divide-y divide-hec-line" aria-label={`${familyCopy["att.title"].vi} · ${familyCopy["att.title"].en}`}>
          {/* oldest first, as the strip reads left to right (R3 Minor 4: one direction for the same list) */}
          {shown.map((m, i) => {
            const spec = isKnown(m.status) ? MARK[m.status] : null;
            const Icon = spec ? spec.icon : CircleDot;
            const tone: Tone = spec ? spec.tone : "neutral";
            return (
              <li key={`${m.date}-${i}`} className="flex min-h-hec-target items-center gap-3 py-2">
                <span className="w-28 shrink-0 text-hec-small text-hec-ink">
                  <time dateTime={m.date} lang="vi">{dayVi(m.date)}</time>
                  <span className="block text-hec-caption text-hec-ink-soft">{dayEn(m.date)}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border", TONE_PANEL[tone], TONE_TEXT[tone])}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className={cn("min-w-0 flex-1 text-hec-small font-medium", TONE_TEXT[tone])}>
                  {spec ? <span lang="vi">{familyCopy[spec.key].vi}</span> : m.status}
                  {spec ? <span className="block text-hec-caption font-normal text-hec-ink-soft">{familyCopy[spec.key].en}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {!asRows && shown.length > 0 && (
        <ol className="flex flex-wrap gap-x-1 gap-y-3" aria-label={`${familyCopy["att.title"].vi} · ${familyCopy["att.title"].en}`}>
          {shown.map((m, i) => {
            const spec = isKnown(m.status) ? MARK[m.status] : null;
            const Icon = spec ? spec.icon : CircleDot;
            const tone: Tone = spec ? spec.tone : "neutral";
            const wordEn = spec ? familyCopy[spec.key].en : m.status;
            const wordVi = spec ? familyCopy[spec.key].vi : m.status;
            return (
              <li key={`${m.date}-${i}`} className="flex w-14 flex-col items-center gap-0.5 text-center">
                <span
                  aria-hidden="true"
                  title={`${shortVi(m.date)}: ${wordVi}`}
                  className={cn("mb-0.5 flex h-8 w-8 items-center justify-center rounded-full border", TONE_PANEL[tone], TONE_TEXT[tone])}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {/* the date, Vietnamese numeric form over English */}
                <span aria-hidden="true" lang="vi" className="whitespace-nowrap text-hec-caption tabular-nums text-hec-ink-soft">
                  {shortVi(m.date)}
                </span>
                <span aria-hidden="true" className="whitespace-nowrap text-hec-caption leading-tight tabular-nums text-hec-ink-faint">
                  {shortEn(m.date)}
                </span>
                {/* Absent keeps its word on the mark itself, Vietnamese over English, not only in the key */}
                {m.status === "Absent" ? (
                  <span aria-hidden="true" className={cn("text-hec-caption font-medium leading-tight", TONE_TEXT.danger)}>
                    <span lang="vi" className="whitespace-nowrap">{familyCopy["att.Absent"].vi}</span>
                    <span className="block whitespace-nowrap font-normal">{familyCopy["att.Absent"].en}</span>
                  </span>
                ) : null}
                <span className="sr-only" lang="vi">{`${dayVi(m.date)}: ${wordVi}`}</span>
                <span className="sr-only">{`${spokenEn(m.date)}: ${wordEn}`}</span>
              </li>
            );
          })}
        </ol>
      )}

      {!asRows && shown.length > 0 && (
        <ul
          aria-label={`${familyCopy["att.legend"].vi} · ${familyCopy["att.legend"].en}`}
          className="flex flex-wrap gap-x-5 gap-y-2 border-t border-hec-line pt-3 text-hec-caption text-hec-ink-soft"
        >
          {KNOWN.filter((k) => used.has(k)).map((k) => {
            const spec = MARK[k];
            const Icon = spec.icon;
            return (
              <li key={k} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", TONE_PANEL[spec.tone], TONE_TEXT[spec.tone])}>
                  <Icon className="h-3 w-3" />
                </span>
                {/* each state's word, Vietnamese over its English */}
                <span className="leading-tight">
                  <span lang="vi" className={cn("font-medium", TONE_TEXT[spec.tone])}>{familyCopy[spec.key].vi}</span>
                  <span className="block text-hec-ink-faint">{familyCopy[spec.key].en}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {shortNote}
    </div>
  );
}
