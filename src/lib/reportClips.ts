/**
 * The class clips shown in a lesson report (owner, 10 Dec 2026: "it's missing any video highlights made in the
 * class"). Pure reading of what lesson_report_clips / lesson_report_clips_by_link answer (migration
 * 20261210170000: approved clips of that lesson, the child enrolled that day, recording consent for the children in
 * the clip). scripts/parentSignup.test.ts holds it.
 */

export interface ReportClip {
  reportId: string;
  clipId: string;
  title: string;
  caption: { en: string; vi: string | null } | null;
  /** Whole seconds, or null when the clip's length is not known. */
  seconds: number | null;
  /** The child whose report this is was named in the clip. */
  mine: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The rows, narrowed. A row without both ids is dropped; a clip listed twice for one report is kept once. */
export function toReportClips(raw: unknown): ReportClip[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ReportClip[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") continue;
    const reportId = text(r.report_id);
    const clipId = text(r.clip_id);
    if (!UUID.test(reportId) || !UUID.test(clipId)) continue;
    const key = `${reportId}:${clipId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const en = text(r.caption_en);
    const vi = text(r.caption_vi);
    const s = typeof r.duration_seconds === "number" && Number.isFinite(r.duration_seconds) && r.duration_seconds > 0
      ? Math.round(r.duration_seconds) : null;
    out.push({
      reportId,
      clipId,
      title: text(r.title),
      caption: en || vi ? { en: en || vi, vi: en && vi ? vi : null } : null,
      seconds: s,
      mine: r.mine === true,
    });
  }
  return out;
}

/** The clips of each report, the child's own first (the order they came in is kept otherwise). */
export function clipsByReport(clips: ReportClip[]): Map<string, ReportClip[]> {
  const by = new Map<string, ReportClip[]>();
  for (const c of clips) {
    const list = by.get(c.reportId) ?? [];
    list.push(c);
    by.set(c.reportId, list);
  }
  for (const list of by.values()) list.sort((a, b) => Number(b.mine) - Number(a.mine));
  return by;
}

/** "0:47", "1:05"; empty when the length is not known. */
export function clipLength(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
