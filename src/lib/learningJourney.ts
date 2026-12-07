/**
 * Learning journey (owner, 7 Dec 2026): the words and grouping for one child's verified learning, as
 * `learning_journey_evidence` returns it (migration 20261207090000), and what is waiting on staff for that child.
 * Shared by the profile's Journey tab (staff) and, in step 4, the child's and family's "My journey".
 *
 * Every item here was made or approved by a person: an AI draft never reaches this list (the database decides that).
 * This file only words the items and puts them in order.
 */
import { tagLine } from "@/lib/lessonHighlights";
import { isIsoDate, type JourneyRow } from "@/lib/speakingJourney";

export type EvidenceKind =
  | "homework" | "video" | "work" | "skill" | "words" | "level" | "test" | "exam" | "report" | "highlight";

export interface EvidenceRow {
  kind: EvidenceKind | string;
  item_date: string; // YYYY-MM-DD
  class_id: string | null;
  title: string | null;
  detail: Record<string, unknown> | null;
}

export interface Bilingual { en: string; vi: string }

/** What each kind is called, English and Vietnamese (the Vietnamese is a draft until a reader checks it). */
export const KIND_WORDS: Record<EvidenceKind, Bilingual> = {
  homework: { en: "Homework", vi: "Bài tập về nhà" },
  video: { en: "Video homework", vi: "Bài tập video" },
  work: { en: "Class work", vi: "Bài làm trên lớp" },
  skill: { en: "Skill score", vi: "Điểm kỹ năng" },
  words: { en: "New words", vi: "Từ mới" },
  level: { en: "Level", vi: "Trình độ" },
  test: { en: "Test result", vi: "Kết quả bài thi" },
  exam: { en: "Exam report", vi: "Báo cáo bài thi" },
  report: { en: "Lesson report", vi: "Báo cáo buổi học" },
  highlight: { en: "Highlight", vi: "Khoảnh khắc nổi bật" },
};

const KNOWN = new Set(Object.keys(KIND_WORDS));
export const isKind = (k: unknown): k is EvidenceKind => typeof k === "string" && KNOWN.has(k);

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");

export interface EvidenceItem {
  key: string;
  kind: EvidenceKind;
  date: string;
  classId: string | null;
  kindLabel: Bilingual;
  title: string;
  /** The child's own words, for a highlight. */
  quote: string | null;
  quoteVi: string | null;
  /** Short facts: "Grade A", "8 of 10", the teacher's note. */
  facts: string[];
  note: string | null;
}

/** One row as the screen says it. A kind this version does not know is left out (null). */
export function evidenceItem(row: EvidenceRow, index = 0): EvidenceItem | null {
  if (!row || !isKind(row.kind) || !isIsoDate(row.item_date)) return null;
  const d = (row.detail && typeof row.detail === "object" ? row.detail : {}) as Record<string, unknown>;
  const kind = row.kind;
  const facts: string[] = [];
  let title = str(row.title) || KIND_WORDS[kind].en;
  let note: string | null = null;
  let quote: string | null = null;
  let quoteVi: string | null = null;
  switch (kind) {
    case "homework":
      if (str(d.grade)) facts.push(`Grade ${str(d.grade)}`);
      if (d.video === true) facts.push("Video");
      note = str(d.feedback) || null;
      break;
    case "video":
      if (str(d.score)) facts.push(`Score ${str(d.score)}`);
      if (str(d.grade)) facts.push(`Grade ${str(d.grade)}`);
      note = str(d.feedback) || null;
      break;
    case "work":
      if (d.teamwork === true) facts.push("Team work");
      note = str(d.note) || null;
      break;
    case "skill":
      if (str(d.score)) facts.push(`Score ${str(d.score)}`);
      note = str(d.comment) || null;
      break;
    case "words": {
      const words = Array.isArray(d.words) ? d.words.map(str).filter(Boolean) : [];
      const count = Number(d.count);
      if (words.length) note = words.join(", ") + (Number.isFinite(count) && count > words.length ? ", ..." : "");
      break;
    }
    case "level":
      if (str(d.level)) title = `Level ${str(d.level)}`;
      break;
    case "test":
      if (str(d.level)) facts.push(`Level ${str(d.level)}`);
      if (str(d.score)) facts.push(str(d.score));
      break;
    case "highlight": {
      const tag = tagLine(str(row.title) || null, str(d.word) || null);
      title = tag.en;
      quote = str(d.quote) || null;
      quoteVi = str(d.quote_vi) || null;
      break;
    }
    default:
      break;
  }
  return {
    key: `${kind}:${row.item_date}:${index}`, kind, date: row.item_date, classId: row.class_id ?? null,
    kindLabel: KIND_WORDS[kind], title, quote, quoteVi, facts, note,
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface MonthGroup { key: string; label: string; items: EvidenceItem[] }

/** Items newest first, grouped by month ("December 2026"). Within a day, the order the database gave. */
export function byMonth(rows: readonly EvidenceRow[]): MonthGroup[] {
  const items = rows.map((r, i) => evidenceItem(r, i)).filter((x): x is EvidenceItem => !!x);
  const order = new Map(items.map((it, i) => [it.key, i]));
  items.sort((a, b) => b.date.localeCompare(a.date) || (order.get(a.key)! - order.get(b.key)!));
  const groups: MonthGroup[] = [];
  for (const it of items) {
    const key = it.date.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`, items: [] };
      groups.push(g);
    }
    g.items.push(it);
  }
  return groups;
}

/** How many of each kind, most first (ties in KIND_WORDS order). */
export function kindCounts(rows: readonly EvidenceRow[]): { kind: EvidenceKind; count: number; label: Bilingual }[] {
  const n = new Map<EvidenceKind, number>();
  for (const r of rows) if (isKind(r.kind)) n.set(r.kind, (n.get(r.kind) ?? 0) + 1);
  const keys = Object.keys(KIND_WORDS) as EvidenceKind[];
  return keys.filter((k) => n.has(k)).map((k) => ({ kind: k, count: n.get(k)!, label: KIND_WORDS[k] }))
    .sort((a, b) => b.count - a.count || keys.indexOf(a.kind) - keys.indexOf(b.kind));
}

/** The day the child joined: the earliest valid enrolment start, else the day the record was made, else null. */
export function joinedOn(starts: readonly (string | null | undefined)[], createdAt?: string | null): string | null {
  const days = starts.map((s) => String(s ?? "").slice(0, 10)).filter(isIsoDate).sort();
  if (days.length) return days[0];
  const made = String(createdAt ?? "").slice(0, 10);
  return isIsoDate(made) ? made : null;
}

// ---------------------------------------------------------------- waiting on staff

export interface VoiceLesson { reportId: string; date: string; classId: string; open: number }

/**
 * Lessons of the period where the child was present and voice groups are still unanswered: naming them is how more of
 * the child's speech gets counted. Newest first.
 */
export function voiceGroupsToName(rows: readonly JourneyRow[]): VoiceLesson[] {
  const seen = new Set<string>();
  const out: VoiceLesson[] = [];
  for (const r of rows) {
    if (seen.has(r.report_id)) continue;
    seen.add(r.report_id);
    const open = Math.max(0, (r.lesson_groups || 0) - (r.lesson_groups_answered || 0));
    if (r.attended && open > 0) out.push({ reportId: r.report_id, date: r.session_date, classId: r.class_id, open });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.reportId.localeCompare(b.reportId));
}

export interface DraftCard {
  id: string;
  session_id: string;
  class_id?: string | null;
  quote_en: string;
  quote_vi?: string | null;
  tag?: string | null;
  tag_word?: string | null;
  source?: string | null;
  status: string;
  session?: { date?: string | null } | { date?: string | null }[] | null;
}

export interface DraftView { id: string; sessionId: string; classId: string | null; date: string | null; quote: string; quoteVi: string | null; tag: Bilingual; source: string }

const SOURCE_WORDS: Record<string, string> = {
  star: "the teacher's star", tap: "a \"Who's speaking\" tap", award: "an award", line: "a line tied to the child",
};

/** The child's highlight drafts that wait for a teacher, newest lesson first. */
export function draftsToApprove(cards: readonly DraftCard[]): DraftView[] {
  return cards.filter((c) => c && c.status === "draft" && str(c.quote_en)).map((c) => {
    const s = Array.isArray(c.session) ? c.session[0] : c.session;
    const date = isIsoDate(s?.date) ? (s!.date as string) : null;
    return {
      id: c.id, sessionId: c.session_id, classId: c.class_id ?? null, date, quote: str(c.quote_en),
      quoteVi: str(c.quote_vi) || null, tag: tagLine(c.tag ?? null, c.tag_word ?? null),
      source: SOURCE_WORDS[String(c.source ?? "")] ?? "the lesson",
    };
  }).sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")) || a.id.localeCompare(b.id));
}

/** The "Needs you" line: null when nothing waits. */
export function needsYouLine(drafts: number, voiceLessons: number, voiceGroups: number): string | null {
  const parts: string[] = [];
  if (drafts) parts.push(`${drafts} highlight${drafts === 1 ? "" : "s"} to approve`);
  if (voiceGroups) parts.push(`${voiceGroups} voice group${voiceGroups === 1 ? "" : "s"} to name in ${voiceLessons} lesson${voiceLessons === 1 ? "" : "s"}`);
  return parts.length ? parts.join(" and ") + "." : null;
}

// ---------------------------------------------------------------- milestones (step 4: the child's and family's view)

export type MilestoneGroup = "sentences" | "words" | "questions" | "level" | "highlight";

export interface Milestone {
  id: string;
  group: MilestoneGroup;
  en: string;
  vi: string;
  /** The day it was reached (YYYY-MM-DD), or null while it is still ahead. */
  reached: string | null;
  /** Progress towards it: have of need (need 1 for a one-off). */
  have: number;
  need: number;
}

const CEFR_ORDER = ["pre-a1", "a1", "a2", "b1", "b2", "c1", "c2"];
const cefrRank = (level: unknown): number => CEFR_ORDER.indexOf(String(level ?? "").trim().toLowerCase().replace(/\s+/g, "-"));

/** Cumulative count crossing each threshold, in date order: the day each was first reached. */
function crossings(points: { date: string; n: number }[], thresholds: number[]): { need: number; reached: string | null; have: number }[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  let total = 0;
  const reached = new Map<number, string>();
  for (const p of sorted) {
    total += p.n;
    for (const t of thresholds) if (!reached.has(t) && total >= t) reached.set(t, p.date);
  }
  return thresholds.map((t) => ({ need: t, reached: reached.get(t) ?? null, have: Math.min(total, t) }));
}

/**
 * Every milestone the owner chose (7 Dec 2026), reached or ahead, from the child's whole time here: first full
 * English sentence; 10, 50 and 100 English sentences; 25 and 100 new words; a question in 5 lessons in a row; each new
 * CEFR level a teacher confirmed; the first highlight a teacher approved. Only the child's own record counts: never a
 * classmate's. Sentences only once the database counts them (rows carry `sentences`).
 */
export function milestones(rows: readonly JourneyRow[], evidence: readonly EvidenceRow[]): Milestone[] {
  const out: Milestone[] = [];
  const lessons = [...rows].sort((a, b) => a.session_date.localeCompare(b.session_date) || a.report_id.localeCompare(b.report_id));

  if (rows.some((r) => r.sentences !== undefined && r.sentences !== null)) {
    const s = crossings(lessons.map((r) => ({ date: r.session_date, n: Number(r.sentences) || 0 })), [1, 10, 50, 100]);
    s.forEach((c) => out.push({
      id: `sentences-${c.need}`, group: "sentences", reached: c.reached, have: c.have, need: c.need,
      en: c.need === 1 ? "First full English sentence" : `${c.need} English sentences`,
      vi: c.need === 1 ? "Câu tiếng Anh hoàn chỉnh đầu tiên" : `${c.need} câu tiếng Anh`,
    }));
  }

  const wordPoints = evidence.filter((e) => e.kind === "words" && isIsoDate(e.item_date))
    .map((e) => ({ date: e.item_date, n: Number((e.detail as any)?.count) || 0 }));
  crossings(wordPoints, [25, 100]).forEach((c) => out.push({
    id: `words-${c.need}`, group: "words", reached: c.reached, have: c.have, need: c.need,
    en: `${c.need} new words`, vi: `${c.need} từ mới`,
  }));

  // A question in 5 lessons in a row: lessons the child was in (marked present or heard), in date order.
  let run = 0, best = 0;
  let streakDay: string | null = null;
  for (const r of lessons) {
    if (!(r.attended || Number(r.confirmed_s) > 0)) continue;
    run = (r.questions || 0) > 0 ? run + 1 : 0;
    best = Math.max(best, run);
    if (run >= 5 && !streakDay) streakDay = r.session_date;
  }
  out.push({ id: "questions-5", group: "questions", reached: streakDay, have: streakDay ? 5 : Math.min(run, 5), need: 5,
    en: "A question in 5 lessons in a row", vi: "Đặt câu hỏi trong 5 buổi liên tiếp" });

  // Each new level a teacher confirmed: the first one, then each one higher than every one before it.
  const levels = evidence.filter((e) => e.kind === "level" && isIsoDate(e.item_date))
    .map((e) => ({ date: e.item_date, level: String((e.detail as any)?.level ?? "").trim() }))
    .filter((l) => cefrRank(l.level) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  let top = -1;
  for (const l of levels) {
    const r = cefrRank(l.level);
    if (r > top) {
      top = r;
      out.push({ id: `level-${l.level.toLowerCase()}`, group: "level", reached: l.date, have: 1, need: 1,
        en: `New level: ${l.level}`, vi: `Trình độ mới: ${l.level}` });
    }
  }

  const firstHighlight = evidence.filter((e) => e.kind === "highlight" && isIsoDate(e.item_date)).map((e) => e.item_date).sort()[0] ?? null;
  out.push({ id: "highlight-1", group: "highlight", reached: firstHighlight, have: firstHighlight ? 1 : 0, need: 1,
    en: "First highlight approved by a teacher", vi: "Khoảnh khắc nổi bật đầu tiên được giáo viên duyệt" });

  return out;
}

/** Reached milestones, newest first. */
export const reachedMilestones = (ms: readonly Milestone[]) =>
  ms.filter((m) => m.reached).sort((a, b) => b.reached!.localeCompare(a.reached!) || a.id.localeCompare(b.id));

/** The next milestone of each group that is still ahead (the smallest one), in a fixed group order. */
export function nextMilestones(ms: readonly Milestone[]): Milestone[] {
  const order: MilestoneGroup[] = ["sentences", "words", "questions", "highlight"];
  const out: Milestone[] = [];
  for (const g of order) {
    const ahead = ms.filter((m) => m.group === g && !m.reached).sort((a, b) => a.need - b.need);
    if (ahead[0]) out.push(ahead[0]);
  }
  return out;
}
