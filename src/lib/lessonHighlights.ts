// Lesson highlights, the teacher's review page (owner, 1 Dec 2026; docs/LESSON_HIGHLIGHTS_BUILD.md, WP2).
// Pure and importing nothing: the page (src/pages/LessonHighlightsReview.tsx) reads the tables and calls
// lesson_highlights_decide; every decision about WORDS and ORDER is here so a suite can hold it
// (scripts/pgtest/lesson-highlights-view.test.mjs). Made-up data in the suite.
//
// The database's rule, which the page follows: a card moves draft -> approved | removed and approved <-> removed,
// and NEVER back to draft. So before "Show all on TV" the x and Undo of a DRAFT card are the page's own state, and
// one tap sends both lists; once a card is approved or removed, x and Undo go through the RPC one card at a time.

export type CardStatus = "draft" | "approved" | "removed";
export type RunStatus = "live" | "judging" | "ready" | "failed" | "skipped";

export interface CardRow {
  id: string;
  student_id: string;
  quote_en: string;
  quote_vi?: string | null;
  tag: string;
  tag_word?: string | null;
  source?: string | null;
  status: CardStatus;
  t_start_ms?: number | null;
  why?: unknown;
  show_until?: string | null;
  decided_at?: string | null;
}

export interface RunRow {
  status: RunStatus;
  reason?: string | null;
  moments?: number | null;
  stats?: { children_spoke?: number; english_lines?: number; target_words_used?: string[] } | null;
}

export interface Bilingual { en: string; vi: string }

/** The database's answer when a table or function of migration 20261201180000 is not installed yet. */
export function isMissingHighlights(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const msg = String(error.message ?? "");
  return code === "PGRST205" || code === "42P01" || code === "PGRST202" || code === "42883"
    || /lesson_highlight\w*.*(does not exist|schema cache|could not find)/i.test(msg)
    || /could not find the (table|function) .*lesson_highlight/i.test(msg);
}

// ---------------------------------------------------------------------------------------------- tags

/** The tag's sentence, English with Vietnamese under it (the same words the reception TV shows). */
export function tagLine(tag: string | null | undefined, word?: string | null): Bilingual {
  const w = String(word ?? "").trim();
  switch (tag) {
    case "target_word":
      return w
        ? { en: `Used today's word "${w}"`, vi: `Dùng từ của bài hôm nay: "${w}"` }
        : { en: "Used one of today's words", vi: "Dùng một từ của bài hôm nay" };
    case "question":
      return { en: "Asked a great question", vi: "Đặt một câu hỏi hay" };
    case "own_idea":
      return { en: "Shared an idea of their own", vi: "Nói ra ý của riêng mình" };
    case "long_answer":
      return { en: "Gave a long answer", vi: "Trả lời một câu dài" };
    case "full_sentence":
      return { en: "Said a full sentence", vi: "Nói được một câu đầy đủ" };
    case "teacher_star":
      return { en: "Teacher's star", vi: "Ngôi sao của giáo viên" };
    default:
      return { en: "A great moment", vi: "Một khoảnh khắc đẹp" };
  }
}

// ---------------------------------------------------------------------------------------------- order and counts

/**
 * Cards in the order the lesson went (when the moment was), then by name, then id. The order never depends on a
 * card's status, so a card does not jump while the teacher taps x or Undo.
 */
export function orderCards<T extends { id: string; student_id: string; t_start_ms?: number | null }>(
  cards: readonly T[], nameOf: (studentId: string) => string = () => "",
): T[] {
  return [...cards].sort((a, b) => {
    const ta = a.t_start_ms ?? Number.MAX_SAFE_INTEGER, tb = b.t_start_ms ?? Number.MAX_SAFE_INTEGER;
    if (ta !== tb) return ta - tb;
    const na = nameOf(a.student_id).toLowerCase(), nb = nameOf(b.student_id).toLowerCase();
    if (na !== nb) return na < nb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function countCards(cards: readonly { status: string }[]): { draft: number; approved: number; removed: number } {
  const n = { draft: 0, approved: 0, removed: 0 };
  for (const c of cards) if (c.status === "draft") n.draft++; else if (c.status === "approved") n.approved++; else if (c.status === "removed") n.removed++;
  return n;
}

/**
 * Drops are tracked by CHILD (one card per child per lesson), not by card id: a judge rerun replaces the drafts nobody
 * decided with new ids, and a child the teacher dropped must stay dropped.
 *
 * Whether the card is shown as kept or as dropped: a draft by the page's set of children, a decided card by its status.
 */
export function isDropped(card: { student_id: string; status: string }, dropped: ReadonlySet<string>): boolean {
  return card.status === "draft" ? dropped.has(card.student_id) : card.status === "removed";
}

/** The dropped children who still have a draft card (the others were settled, or their draft is gone). */
export function pruneDropped(cards: readonly { student_id: string; status: string }[], dropped: ReadonlySet<string>): Set<string> {
  const keep = new Set<string>();
  for (const c of cards) if (c.status === "draft" && dropped.has(c.student_id)) keep.add(c.student_id);
  return keep;
}

/**
 * The one tap: every DRAFT card whose child is not dropped is approved, every dropped DRAFT card is removed. Plan it
 * from cards read from the server a moment ago: only a card whose SERVER status is still 'draft' is listed, so a card
 * someone else removed meanwhile is never approved again by this tap. Decided cards go through the RPC one at a time.
 */
export function planDecision(cards: readonly { id: string; student_id: string; status: string }[], dropped: ReadonlySet<string>): { approve: string[]; remove: string[] } {
  const approve: string[] = [], remove: string[] = [];
  for (const c of cards) {
    if (c.status !== "draft") continue;
    (dropped.has(c.student_id) ? remove : approve).push(c.id);
  }
  return { approve, remove };
}

/** The primary button: its words, a line under it, and whether there is anything to send. */
export function primaryAction(cards: readonly { id: string; student_id: string; status: string }[], dropped: ReadonlySet<string>): { label: string; labelVi: string; hint: string; disabled: boolean } {
  const { approve, remove } = planDecision(cards, dropped);
  const anyDecided = cards.some((c) => c.status !== "draft");
  const hint = anyDecided ? "Cards you decided before stay as they are." : "Nothing is on the TV until you press this.";
  if (approve.length + remove.length === 0) return { label: "Show all on TV", labelVi: "Hiện tất cả lên TV", hint, disabled: true };
  if (approve.length === 0) return { label: "Show none on TV", labelVi: "Không hiện gì lên TV", hint, disabled: false };
  if (remove.length === 0) {
    return anyDecided
      ? { label: `Show ${approve.length} new on TV`, labelVi: `Hiện ${approve.length} thẻ mới lên TV`, hint, disabled: false }
      : { label: "Show all on TV", labelVi: "Hiện tất cả lên TV", hint, disabled: false };
  }
  return { label: `Show ${approve.length} on TV`, labelVi: `Hiện ${approve.length} thẻ lên TV`, hint, disabled: false };
}

/** When the earliest approved card was approved (ms), or null when none says. */
export function earliestApprovedMs(cards: readonly { status: string; decided_at?: string | null }[]): number | null {
  let best: number | null = null;
  for (const c of cards) {
    if (c.status !== "approved") continue;
    const t = c.decided_at ? Date.parse(c.decided_at) : NaN;
    if (!Number.isFinite(t)) return null; // an approved card with no time: do not claim it was on the TV
    if (best === null || t < best) best = t;
  }
  return best;
}

// ---------------------------------------------------------------------------------------------- the run

export interface RunView {
  kind: "none" | RunStatus;
  tone: "neutral" | "success" | "warn" | "danger";
  title: string;
  body: string;
  /** The stored reason as it was written, for a "Details" line (staff). Never a child's name or words. */
  detail: string | null;
}

const REASONS: Record<string, string> = {
  consent_missing: "A child's family has not agreed to the lesson being listened to.",
  class_off: "Lesson listening is switched off for this class.",
  gone: "The lesson's recording is gone, so there was nothing to listen to.",
  audio_gone: "The lesson's recording is gone, so there was nothing to listen to.",
  no_recording: "This lesson was not recorded.",
  no_candidates: "No child's moment was clear enough to show.",
  no_moments: "No child's moment was clear enough to show.",
  no_cards: "No child's moment was clear enough to show.",
  no_agreed_words: "The two transcriptions did not agree on enough words.",
  no_marks: "Nobody was marked as speaking and nothing was starred.",
  model_refused: "The assistant could not judge the moments.",
  bad_reply: "The assistant's answer could not be used.",
  judge_failed: "The assistant could not judge the moments.",
  cancelled: "The lesson was cancelled.",
  not_enough_time: "The lesson ended before there was anything to listen to.",
};

/** A stored reason in plain words: a known code is worded, a short sentence is kept, anything else is generic. */
export function reasonWords(reason: string | null | undefined): string {
  const r = String(reason ?? "").trim();
  if (!r) return "";
  const known = REASONS[r.toLowerCase()];
  if (known) return known;
  if (/\s/.test(r) && r.length <= 200) return /[.!?]$/.test(r) ? r : `${r}.`;
  return "";
}

export interface CardCounts { draft: number; approved: number; removed: number }

const total = (c: CardCounts) => c.draft + c.approved + c.removed;
const kids = (n: number) => `${n} ${n === 1 ? "child" : "children"}`;

/** The cards' state in a sentence, by what is left to decide. */
function cardsSentence(c: CardCounts): string {
  if (c.draft > 0 && c.approved + c.removed === 0) return `${kids(c.draft)} to check. Nothing is on the TV until you show it.`;
  if (c.draft > 0) return `${c.draft} more to check. The ${c.approved} you showed ${c.approved === 1 ? "is" : "are"} on the TV list.`;
  if (c.approved > 0) return `All checked: ${c.approved} on the TV list${c.removed > 0 ? `, ${c.removed} removed` : ""}.`;
  return `All checked: none will be shown (${c.removed} removed).`;
}

export function runView(run: RunRow | null | undefined, counts: CardCounts): RunView {
  const n = total(counts);
  if (!run) {
    return n > 0
      ? { kind: "ready", tone: "success", title: "Highlights are ready", body: cardsSentence(counts), detail: null }
      : { kind: "none", tone: "neutral", title: "No highlights yet",
          body: "They are found while the lesson is recorded. Tap a child or the star on the recording bar and they appear here.", detail: null };
  }
  const reason = run.reason ?? null;
  switch (run.status) {
    case "live": {
      const m = Math.max(0, Math.floor(Number(run.moments ?? 0)));
      return { kind: "live", tone: "neutral", title: "Listening",
        body: m === 0 ? "Listening: no moments yet." : `Listening: ${m} ${m === 1 ? "moment" : "moments"} so far.`, detail: null };
    }
    case "judging":
      return { kind: "judging", tone: "neutral", title: "Choosing the best moments",
        body: "The lesson is over. The highlights are being chosen. This page updates by itself.", detail: null };
    case "ready":
      return n === 0
        ? { kind: "ready", tone: "neutral", title: "Nothing to show from this lesson",
            body: "No child's moment was clear enough to show. Nothing goes on the TV.", detail: null }
        : { kind: "ready", tone: "success", title: counts.draft > 0 ? "Highlights are ready" : "Highlights checked",
            body: cardsSentence(counts), detail: null };
    case "failed": {
      const w = reasonWords(reason);
      return { kind: "failed", tone: "danger", title: "The highlights could not be made",
        body: `${w ? w + " " : ""}Nothing was sent to the TV.`.trim(), detail: reason };
    }
    case "skipped": {
      const w = reasonWords(reason);
      return { kind: "skipped", tone: "neutral", title: "No highlights for this lesson",
        body: w || "This lesson was left out. Nothing goes on the TV.", detail: reason };
    }
    default:
      return { kind: "none", tone: "neutral", title: "No highlights yet", body: "", detail: null };
  }
}

/**
 * How often the page asks again (ms), or 0 for never: every 15 s while the lesson is still being listened to or
 * judged, and while a lesson of today has no run row yet and no card. A lesson of an earlier day with no run never
 * polls (nothing is coming); cards that exist with no run row do not poll either.
 */
export function pollMs(run: RunRow | null | undefined, cardCount: number, lessonDate?: string | null, todayIso?: string | null): number {
  if (!run) {
    if (cardCount > 0) return 0;
    if (lessonDate && todayIso && lessonDate < todayIso) return 0;
    return 15_000;
  }
  return run.status === "live" || run.status === "judging" ? 15_000 : 0;
}

/** Class-level figures (card C): never a child's figure. Empty when the run has none. */
export function classFigures(run: RunRow | null | undefined): string[] {
  const s = run?.stats;
  if (!s) return [];
  const out: string[] = [];
  const spoke = Number(s.children_spoke), lines = Number(s.english_lines);
  if (Number.isFinite(spoke) && spoke > 0) out.push(`${spoke} ${spoke === 1 ? "child" : "children"} spoke English`);
  if (Number.isFinite(lines) && lines > 0) out.push(`${lines} English ${lines === 1 ? "sentence" : "sentences"} found`);
  const words = Array.isArray(s.target_words_used) ? s.target_words_used.filter((w) => typeof w === "string" && w.trim()) : [];
  if (words.length) out.push(`${words.length} of today's ${words.length === 1 ? "word" : "words"} used`);
  return out;
}

// ---------------------------------------------------------------------------------------------- the lesson and the TV window

const pad = (n: number) => String(n).padStart(2, "0");

export function hhmm(time: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ""));
  return m ? `${pad(Number(m[1]))}:${m[2]}` : "";
}

/** The page's title: "Today's highlights - Jupiter, 17:10", or with the day for another day. */
export function headerTitle(className: string | null | undefined, date: string | null | undefined, startTime: string | null | undefined, todayIso: string): string {
  const cls = String(className ?? "").trim() || "Class";
  const t = hhmm(startTime);
  const isToday = date === todayIso;
  const day = !isToday && date ? `${dayLabel(date)}, ` : "";
  return `${isToday ? "Today's highlights" : "Highlights"} - ${cls}, ${day}${t}`.replace(/,\s*$/, "");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Tue 1 Dec" from a YYYY-MM-DD date (calendar arithmetic only, no time zone). */
export function dayLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  if (!m) return String(iso ?? "");
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${DAYS[d.getUTCDay()]} ${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`;
}

/** Today in Hanoi as YYYY-MM-DD. */
export function hanoiToday(nowMs: number): string {
  const d = new Date(nowMs + 7 * 3600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The pick-up window is the lesson's end plus this many minutes. */
export const PICKUP_MINUTES = 15;

export interface TvWindow { until: string; over: boolean; untilMs: number }

/**
 * Until when approved cards are on the reception TV at pick-up: the lesson's end + 15 minutes, in Hanoi time.
 * `over` is true once that moment has passed (then the cards wait for the class's next drop-off).
 */
export function tvWindow(date: string | null | undefined, endTime: string | null | undefined, nowMs: number): TvWindow | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ""));
  const t = /^(\d{1,2}):(\d{2})/.exec(String(endTime ?? ""));
  if (!d || !t) return null;
  const endUtc = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2])) - 7 * 3600_000;
  const untilUtc = endUtc + PICKUP_MINUTES * 60_000;
  const local = new Date(untilUtc + 7 * 3600_000);
  return { until: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`, over: nowMs > untilUtc, untilMs: untilUtc };
}

export interface TvSentenceOptions {
  /** The approved cards' show_until (YYYY-MM-DD). */
  showUntil?: string | null;
  /** Today in Hanoi (YYYY-MM-DD): a show_until before it has ended. */
  todayIso?: string | null;
  /** When the earliest approved card was approved (ms). Unknown = do not claim the cards were on the TV. */
  approvedAtMs?: number | null;
}

/**
 * The sentence under an approved set. "Was on the TV until HH:MM" only when the set was approved before the pick-up
 * window closed; approved after it, the cards were never shown at pick-up and only the next drop-off is promised, and
 * only while show_until has not passed (the feed shows nothing after it).
 */
export function onTvSentence(win: TvWindow | null, opts: TvSentenceOptions = {}): Bilingual {
  const { showUntil, todayIso, approvedAtMs } = opts;
  if (showUntil && todayIso && showUntil < todayIso) {
    return { en: `Their time on the reception TV has ended (it was until ${dayLabel(showUntil)}).`,
      vi: `Thời gian hiện trên TV đã hết (đến hết ${dayLabel(showUntil)}).` };
  }
  const dropoff = showUntil ? ` (until ${dayLabel(showUntil)})` : "";
  const dropoffVi = showUntil ? ` (đến hết ${dayLabel(showUntil)})` : "";
  if (!win) {
    return { en: `On the reception TV at pick-up, and at the next drop-off${dropoff}.`,
      vi: `Hiện trên TV ở quầy lễ tân lúc đón học sinh và buổi học sau${dropoffVi}.` };
  }
  if (!win.over) {
    return { en: `On the reception TV until ${win.until}, and at the next drop-off${dropoff}.`,
      vi: `Hiện trên TV ở quầy lễ tân đến ${win.until}, và vào buổi học sau${dropoffVi}.` };
  }
  const inTime = typeof approvedAtMs === "number" && approvedAtMs <= win.untilMs;
  return inTime
    ? { en: `It was on the reception TV until ${win.until}. It shows again at the next drop-off${dropoff}.`,
        vi: `Đã hiện trên TV đến ${win.until}. Sẽ hiện lại vào buổi học sau${dropoffVi}.` }
    : { en: `The pick-up time (${win.until}) has passed, so these were not shown at pick-up. They show at the next drop-off${dropoff}.`,
        vi: `Đã quá giờ đón (${win.until}) nên chưa hiện lúc đón. Sẽ hiện vào buổi học sau${dropoffVi}.` };
}

// ---------------------------------------------------------------------------------------------- the decision's answer

export interface Refusal { card_id: string; reason: "opted_out" | "not_enrolled" }
export interface DecisionResult { approved: number; removed: number; refused: number; refusedCards: Refusal[] }

/** The RPC's answer, read defensively (a count that is missing is 0; an unknown reason reads as "not_enrolled"). */
export function readDecision(raw: unknown): DecisionResult {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const list = Array.isArray(o.refused_cards) ? o.refused_cards : [];
  const refusedCards: Refusal[] = [];
  for (const r of list) {
    const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    if (typeof x.card_id !== "string") continue;
    refusedCards.push({ card_id: x.card_id, reason: x.reason === "opted_out" ? "opted_out" : "not_enrolled" });
  }
  return { approved: n(o.approved), removed: n(o.removed), refused: Math.max(n(o.refused), refusedCards.length), refusedCards };
}

/** Why a card was refused, in plain words for the teacher. */
export function refusalWords(reason: string): Bilingual {
  return reason === "opted_out"
    ? { en: "This child's family said no to the reception screen, so this card stays off the TV.",
        vi: "Gia đình bé không đồng ý hiện lên màn hình lễ tân, nên thẻ này không lên TV." }
    : { en: "This child is no longer in the class, so this card stays off the TV.",
        vi: "Bé không còn trong lớp này, nên thẻ này không lên TV." };
}

/** One line after a tap: what happened, counting only what the teacher would notice. */
export function decisionSummary(r: DecisionResult): string {
  const parts: string[] = [];
  if (r.approved > 0) parts.push(`${r.approved} ${r.approved === 1 ? "card is" : "cards are"} on the TV list`);
  if (r.removed > 0) parts.push(`${r.removed} removed`);
  if (r.refused > 0) parts.push(`${r.refused} could not be shown`);
  return parts.length ? `${parts.join(", ")}.` : "Nothing changed.";
}

// ---------------------------------------------------------------------------------------------- "Why this one" (staff only)

const WHY_LABELS: Record<string, string> = {
  evidence: "The assistant's note",
  words: "Words",
  word_count: "Words",
  english_share: "English share",
  target_words: "Today's words used",
  target_hit: "Today's word used",
  grammar_hit: "Today's grammar used",
  question: "A question",
  own_idea: "Own idea",
  source: "Found from",
  score: "Score",
  star: "Starred by the teacher",
  attributed: "Tied to the child by",
};

export interface WhyLine { key: string; label: string; value: string }

/**
 * The staff-only reasons behind a card, as short labelled lines. Reads `why` defensively: strings, numbers,
 * booleans and short lists of those; anything deeper is left out. The model's own note comes first. The text of
 * the quote is never repeated here, and nothing from here ever leaves the staff page.
 */
export function whyLines(why: unknown, limit = 8): WhyLine[] {
  if (!why || typeof why !== "object" || Array.isArray(why)) return [];
  const entries = Object.entries(why as Record<string, unknown>);
  entries.sort(([a], [b]) => (a === "evidence" ? -1 : 0) - (b === "evidence" ? -1 : 0));
  const out: WhyLine[] = [];
  for (const [k, v] of entries) {
    if (out.length >= limit) break;
    let value = "";
    if (typeof v === "string") value = v.trim();
    else if (typeof v === "number" && Number.isFinite(v)) value = String(Math.round(v * 100) / 100);
    else if (typeof v === "boolean") value = v ? "yes" : "no";
    else if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" || typeof x === "number")) value = v.join(", ");
    if (!value) continue;
    if (value.length > 280) value = `${value.slice(0, 277)}...`;
    const label = WHY_LABELS[k] ?? (k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
    out.push({ key: k, label, value });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- the fill-in (owner, 7 Dec 2026)

export interface FillInPanel { waiting: number; title: string; titleVi: string; body: string; button: string }

/**
 * Children marked Present or Late who have no card at all for this lesson. The judge looks for a line the teacher
 * tied to each of them (a named voice, a tap, a child alone at a mic) and adds a draft; nothing is shown before
 * the teacher approves it. Null when every child present has a card.
 */
export function fillInPanel(presentIds: readonly string[], cardStudentIds: readonly string[]): FillInPanel | null {
  const have = new Set(cardStudentIds.map((x) => x.toLowerCase()));
  const waiting = new Set(presentIds.map((x) => x.toLowerCase()).filter((x) => !have.has(x))).size;
  if (waiting === 0) return null;
  const one = waiting === 1;
  return {
    waiting,
    title: `${waiting} ${one ? "child" : "children"} in the lesson ${one ? "has" : "have"} no highlight yet`,
    titleVi: `${waiting} bạn trong buổi học chưa có điểm nhấn`,
    body: "We can look through the lines you tied to them: a voice you named, a tap, or a child sitting alone at a mic. Anything we find comes back as a draft for you to check.",
    button: one ? "Find a highlight" : "Find their highlights",
  };
}

/** The judge's answer to a fill-in, as one line for a toast. */
export function fillInResult(raw: unknown): { tone: "success" | "info" | "error"; text: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as { status?: unknown; cards?: unknown; reason?: unknown; error?: unknown };
  const cards = typeof r.cards === "number" && r.cards > 0 ? Math.round(r.cards) : 0;
  const reason = typeof r.reason === "string" && r.reason.trim() ? r.reason.trim().slice(0, 200) : "";
  if (cards > 0) return { tone: "success", text: `${cards} new draft${cards === 1 ? "" : "s"} added. Check ${cards === 1 ? "it" : "them"} above.` };
  if (r.status === "skipped") return { tone: "info", text: reason || "Nothing new to suggest yet." };
  const err = typeof r.error === "string" ? r.error : "";
  return { tone: "error", text: reason || err || "That did not work. Nothing was changed." };
}
