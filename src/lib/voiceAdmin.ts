/**
 * Admin > Voices (owner, 26 Nov 2026): the numbers behind the lesson monitor's voice step, read
 * into plain statements. It decides nothing about a child and prices nothing. The voiceprints
 * stay with the lesson monitor's engine; this page sees only counts, rates and each child's SECONDS of voice.
 * Source: lesson_monitor_voice_overview() (20261126090000), whose "snapshot" is what
 * scripts/lesson-monitor/voice_admin.py publish sent.
 *
 * Pure: no imports. Held by scripts/pgtest/voice-admin.test.mjs.
 */

export interface OverviewChild { student_id: string; name: string; status: "granted" | "withdrawn"; recorded_at: string }
export interface OverviewGroups {
  total: number; answered: number; child: number; several: number; teacher: number; unknown: number;
  suggested: number; suggested_answered_child: number; suggested_right: number; learned: number; waiting_to_learn: number;
}
export interface OverviewClass {
  class_id: string; class_name: string | null; groups: number; answered: number;
  suggested_answered_child: number; suggested_right: number; last_lesson: string | null;
}
export interface SweepPoint { threshold: number; named: number; wrong: number }
export interface ModelAccuracy {
  n: number; threshold: number; named_correct: number; named_wrong: number; not_sure: number;
  named_correct_pct: number | null; named_wrong_pct: number | null; not_sure_pct: number | null;
  sweep?: SweepPoint[];
  shown_vs_blind?: Record<string, { n: number; agreed: number; agreed_pct: number | null }>;
}
/** The Lark engine's health part (owner, 28 Nov 2026; 20261128190000, voice_admin.py health). Numbers only. */
export interface Tally { seconds: number; named_s: number; right_s: number; wrong_s: number; precision: number | null; coverage: number | null; wrong_share: number | null }
export interface HealthLesson { date: string | null; at: string | null; tracks: string[]; residual_ms: Record<string, number | null>; rejected: Record<string, string>; processing_s: number }
export interface Health {
  engine?: string; last_run?: string | null; lessons?: HealthLesson[];
  precision?: { basis?: "blind" | "all"; model?: string; chosen?: (Tally & { threshold: number }) | null; buckets?: Record<string, Tally>; best?: string | null; min_precision?: number };
}
export interface Snapshot {
  published_at: string;
  stats: {
    health?: Health;
    accuracy?: Record<string, ModelAccuracy>;
    enrolment?: { student_id: string; seconds: number; samples: number }[];
    settings?: { shown_model?: string; thresholds?: Record<string, number>; margin?: number; group_min_s?: number; enrol_min_s?: number; models?: string[] | null };
  };
}
export interface Overview {
  children: OverviewChild[];
  reports: { total: number; with_voice_groups: number };
  groups: OverviewGroups;
  by_class: OverviewClass[];
  by_week: { week: string; groups: number; answered: number }[];
  snapshot: Snapshot | null;
}

/** The runbook's rules, in one place: a child is compared after 20 s, a minute is better; judge a model on 150+ answers;
 * wrong more than 1 in 50 of those named is too many (owner, 28 Nov 2026: precision first, at least 98 %; was 1 in 20);
 * a mic lined up worse than 12 ms is left out (align.py). */
export const VOICE_RULES = { enrolMinS: 20, enrolGoodS: 60, judgeAfter: 150, fewAnswers: 30, wrongPctLimit: 2, staleHours: 36, residualMsLimit: 12 } as const;

export const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((1000 * n) / d) / 10 : null);
export const showPct = (x: number | null | undefined): string => (x === null || x === undefined ? "–" : `${x.toFixed(1)}%`);

// ------------------------------------------------------------------ the top line
export interface Headline {
  consented: number; withdrawn: number; known: number; reportsWithVoices: number; reportsTotal: number;
  groups: number; answered: number; learned: number; shownRight: number; shownAnswered: number; shownPct: number | null;
}
export function headline(o: Overview): Headline {
  const min = o.snapshot?.stats.settings?.enrol_min_s ?? VOICE_RULES.enrolMinS;
  const secs = new Map((o.snapshot?.stats.enrolment ?? []).map((e) => [e.student_id, e.seconds]));
  const granted = o.children.filter((c) => c.status === "granted");
  return {
    consented: granted.length,
    withdrawn: o.children.length - granted.length,
    known: granted.filter((c) => (secs.get(c.student_id) ?? 0) >= min).length,
    reportsWithVoices: o.reports.with_voice_groups,
    reportsTotal: o.reports.total,
    groups: o.groups.total,
    answered: o.groups.answered,
    learned: o.groups.learned,
    shownRight: o.groups.suggested_right,
    shownAnswered: o.groups.suggested_answered_child,
    shownPct: pct(o.groups.suggested_right, o.groups.suggested_answered_child),
  };
}

// ------------------------------------------------------------------ children
export type ChildState = "withdrawn" | "no-voice" | "learning" | "compared";
export interface ChildRow { id: string; name: string; state: ChildState; seconds: number | null; samples: number; fraction: number; recordedAt: string }
const ORDER: Record<ChildState, number> = { learning: 0, "no-voice": 1, compared: 2, withdrawn: 3 };

/** One row per child with a voiceprint consent record. seconds is null until the lesson monitor has published. */
export function childRows(o: Overview): ChildRow[] {
  const min = o.snapshot?.stats.settings?.enrol_min_s ?? VOICE_RULES.enrolMinS;
  const have = new Map((o.snapshot?.stats.enrolment ?? []).map((e) => [e.student_id, e]));
  const rows = o.children.map((c): ChildRow => {
    const e = have.get(c.student_id);
    const seconds = o.snapshot ? e?.seconds ?? 0 : null;
    const state: ChildState = c.status === "withdrawn" ? "withdrawn"
      : !seconds ? "no-voice" : seconds >= min ? "compared" : "learning";
    return { id: c.student_id, name: c.name, state, seconds, samples: e?.samples ?? 0,
      fraction: seconds ? Math.min(1, seconds / VOICE_RULES.enrolGoodS) : 0, recordedAt: c.recorded_at };
  });
  return rows.sort((a, b) => ORDER[a.state] - ORDER[b.state] || (b.seconds ?? 0) - (a.seconds ?? 0) || a.name.localeCompare(b.name));
}

// ------------------------------------------------------------------ models
export type Verdict = "no-answers" | "too-few" | "too-many-wrong" | "usable";
export interface ModelRow {
  model: string; shown: boolean; n: number; threshold: number;
  right: number | null; wrong: number | null; notSure: number | null; verdict: Verdict; sweep: SweepPoint[];
  /** The lowest swept threshold at which at most 1 in 50 of those named is the wrong child (null: none, or too few). */
  saferThreshold: number | null;
}
const VERDICT_RANK: Record<Verdict, number> = { usable: 0, "too-many-wrong": 1, "too-few": 2, "no-answers": 3 };

export function modelRows(o: Overview): ModelRow[] {
  const acc = o.snapshot?.stats.accuracy ?? {};
  const shown = o.snapshot?.stats.settings?.shown_model ?? "ecapa";
  const rows = Object.entries(acc).map(([model, a]): ModelRow => {
    const sweep = a.sweep ?? [];
    const verdict: Verdict = a.n === 0 ? "no-answers"
      : a.n < VOICE_RULES.fewAnswers ? "too-few"
      : (a.named_wrong_pct ?? 0) > VOICE_RULES.wrongPctLimit ? "too-many-wrong" : "usable";
    const safe = sweep.find((p) => p.named >= 5 && (100 * p.wrong) / p.named <= VOICE_RULES.wrongPctLimit);
    return { model, shown: model === shown, n: a.n, threshold: a.threshold, right: a.named_correct_pct, wrong: a.named_wrong_pct,
      notSure: a.not_sure_pct, verdict, sweep, saferThreshold: a.n >= VOICE_RULES.fewAnswers && safe ? safe.threshold : null };
  });
  return rows.sort((x, y) => VERDICT_RANK[x.verdict] - VERDICT_RANK[y.verdict] || (y.right ?? -1) - (x.right ?? -1) || x.model.localeCompare(y.model));
}

/** Whether the table is ready to pick a model to show (the runbook: after 150 to 200 answered groups). */
export function readyToChoose(o: Overview): { ready: boolean; answers: number; best: string | null } {
  const rows = modelRows(o);
  const answers = rows.reduce((m, r) => Math.max(m, r.n), 0);
  const usable = rows.filter((r) => r.verdict === "usable");
  const best = usable.length ? usable.reduce((b, r) => ((r.right ?? 0) > (b.right ?? 0) ? r : b)).model : null;
  return { ready: answers >= VOICE_RULES.judgeAfter && best !== null, answers, best };
}

// ------------------------------------------------------------------ the Lark engine's health
export interface HealthView {
  engine: string | null; lastRun: string | null;
  lessons: { date: string | null; tracks: string[]; residuals: { mic: string; ms: number | null; rejected: string | null; bad: boolean }[]; minutes: number }[];
  precision: { basis: "blind" | "all" | null; model: string | null; threshold: number | null; precisionPct: number | null; coveragePct: number | null;
    meetsTarget: boolean; buckets: { label: string; seconds: number; precisionPct: number | null; coveragePct: number | null }[] } | null;
}
const pct1 = (x: number | null | undefined): number | null => (x === null || x === undefined ? null : Math.round(1000 * x) / 10);

/** What the health part says, read for the page. null when the laptop/server has not published one yet. */
export function healthView(o: Overview): HealthView | null {
  const h = o.snapshot?.stats.health;
  if (!h) return null;
  const lessons = (h.lessons ?? []).map((l) => {
    const mics = Array.from(new Set([...Object.keys(l.residual_ms ?? {}), ...Object.keys(l.rejected ?? {})])).sort();
    return {
      date: l.date, tracks: l.tracks ?? [], minutes: Math.round((l.processing_s ?? 0) / 6) / 10,
      residuals: mics.map((mic) => {
        const ms = l.residual_ms?.[mic] ?? null;
        const rejected = l.rejected?.[mic] ?? null;
        return { mic, ms, rejected, bad: rejected !== null || (ms !== null && ms > VOICE_RULES.residualMsLimit) };
      }),
    };
  });
  const p = h.precision;
  const c = p?.chosen ?? null;
  const precisionPct = pct1(c?.precision);
  return {
    engine: h.engine ?? null, lastRun: h.last_run ?? null, lessons,
    precision: p ? {
      basis: p.basis ?? null, model: p.model ?? null, threshold: c?.threshold ?? null, precisionPct, coveragePct: pct1(c?.coverage),
      meetsTarget: precisionPct !== null && precisionPct >= 100 - VOICE_RULES.wrongPctLimit,
      buckets: Object.entries(p.buckets ?? {}).map(([label, b]) => ({ label, seconds: b.seconds, precisionPct: pct1(b.precision), coveragePct: pct1(b.coverage) })),
    } : null,
  };
}

// ------------------------------------------------------------------ the snapshot's age
export function snapshotAge(o: Overview, now: Date): { hours: number | null; stale: boolean } {
  if (!o.snapshot) return { hours: null, stale: true };
  const hours = Math.max(0, (now.getTime() - new Date(o.snapshot.published_at).getTime()) / 3_600_000);
  return { hours, stale: hours > VOICE_RULES.staleHours };
}

// ------------------------------------------------------------------ what to do next
export interface Step { done: boolean; text: string }
/** Where the voice step stands, as a short list in the order things must happen. */
export function nextSteps(o: Overview): Step[] {
  const h = headline(o);
  const taught = o.snapshot?.stats.enrolment?.some((e) => e.seconds > 0) ?? false;
  return [
    { done: h.consented > 0, text: "Record each class's voiceprint consent (only with the signed line for every child)." },
    // Aurelia C4 (R7 Major 1, the same truth on this page): the lesson monitor runs on a server and takes a lesson within
    // minutes, so no "laptop", no "overnight", and no command line (R6 Minor 7).
    { done: !!o.snapshot, text: "The lesson monitor publishes its figures. It does so after each run; if none arrives, tell the developer." },
    { done: taught, text: "Each child's voice is on file: a voice roll call in a recorded lesson, about 75 seconds per child at their own Lark mic. Only a teacher's answer adds a voice." },
    { done: h.reportsWithVoices > 0, text: "A lesson recorded after the voice code was installed is processed with voice groups. The lesson monitor takes it within minutes of the recording." },
    { done: h.answered > 0, text: "Teachers answer the voice groups on the lesson monitor report (Yes, another child, Several, Me)." },
    { done: readyToChoose(o).answers >= VOICE_RULES.judgeAfter, text: `About ${VOICE_RULES.judgeAfter} answered groups, then compare the models and pick the one to show.` },
  ];
}

// ================================================================== Aurelia VOICE (29 Nov 2026): readers for the redesigned page.
// Added only: nothing above changed. Every figure is the overview's own; a rate is given only with its
// sample size, and below VOICE_RULES.fewAnswers answers it is a shortfall, never a percentage.

/** A rate with its sample, or why there is none. `n` is always the sample the rate would be taken over. */
export type Gate =
  | { kind: "rate"; pct: number; num: number; n: number }
  | { kind: "too-few"; num: number; n: number; need: number }
  | { kind: "none" };

/** num out of n as a rate only when n reaches `need` (default the code's own 30). n = 0 is "none", never 0 %. */
export function gatedRate(num: number, n: number, need: number = VOICE_RULES.fewAnswers): Gate {
  if (!(n > 0)) return { kind: "none" };
  if (n < need) return { kind: "too-few", num, n, need };
  const p = pct(num, n);
  return p === null ? { kind: "none" } : { kind: "rate", pct: p, num, n };
}

// ------------------------------------------------------------------ 1. reliability: the engine against its own bar
/**
 * not-reported   no snapshot, or a snapshot without the health part
 * too-few-blind  the engine scored on all answers, because fewer than 30 blind groups exist (basis "all")
 * no-threshold   on blind answers, no threshold kept wrong within the limit with at least 60 s named
 * meets / does-not-meet   the chosen threshold's wrong share of named seconds against the limit
 */
export type ReliabilityState = "not-reported" | "too-few-blind" | "no-threshold" | "meets" | "does-not-meet";
export interface ReliabilityBucket { label: string; seconds: number; namedS: number; wrongS: number; wrongPct: number | null; coveragePct: number | null }
export interface ReliabilityView {
  state: ReliabilityState;
  limitPct: number;
  engine: string | null; model: string | null; best: string | null;
  basis: "blind" | "all" | null; publishedAt: string | null;
  threshold: number | null;
  /** wrong seconds as a share of named seconds, one decimal */
  wrongPct: number | null;
  /** named seconds as a share of all answered child speech, one decimal */
  coveragePct: number | null;
  seconds: number | null; namedS: number | null; wrongS: number | null;
  buckets: ReliabilityBucket[];
}
const round1 = (x: number): number => Math.round(10 * x) / 10;
/** Named seconds a length band needs before its wrong share is a figure: the engine's own minimum (precision_report, 60 s). */
export const BUCKET_MIN_NAMED_S = 60;

export function reliabilityView(o: Overview): ReliabilityView {
  const h = o.snapshot?.stats.health;
  const p = h?.precision;
  const base: ReliabilityView = {
    state: "not-reported", limitPct: VOICE_RULES.wrongPctLimit,
    engine: h?.engine ?? null, model: p?.model ?? null, best: p?.best ?? null,
    basis: p?.basis ?? null, publishedAt: o.snapshot?.published_at ?? null,
    threshold: null, wrongPct: null, coveragePct: null, seconds: null, namedS: null, wrongS: null, buckets: [],
  };
  if (!h || !p) return base;
  if (p.basis !== "blind") return { ...base, state: "too-few-blind" };
  const c = p.chosen ?? null;
  if (!c || !(c.named_s > 0)) return { ...base, state: "no-threshold" };
  const wrongPct = round1((100 * c.wrong_s) / c.named_s);
  const meets = (100 * c.wrong_s) / c.named_s <= VOICE_RULES.wrongPctLimit;
  const buckets = Object.entries(p.buckets ?? {}).map(([label, b]): ReliabilityBucket => ({
    label, seconds: b.seconds, namedS: b.named_s, wrongS: b.wrong_s,
    // A share of wrong seconds only over at least BUCKET_MIN_NAMED_S named (the engine's own 60 s), R1 finding 17.
    wrongPct: b.named_s >= BUCKET_MIN_NAMED_S ? round1((100 * b.wrong_s) / b.named_s) : null,
    coveragePct: b.seconds > 0 ? round1((100 * b.named_s) / b.seconds) : null,
  }));
  return {
    ...base, state: meets ? "meets" : "does-not-meet", threshold: c.threshold ?? null, wrongPct,
    coveragePct: c.seconds > 0 ? round1((100 * c.named_s) / c.seconds) : null,
    seconds: c.seconds, namedS: c.named_s, wrongS: c.wrong_s, buckets,
  };
}

/**
 * The verdict badge's words and tone (Aurelia C4, R7 Minor 8). On figures older than VOICE_RULES.staleHours a verdict is
 * a PAST one: in the past tense, dated by the day the figures were published (`on`, already formatted), and never in
 * the success tone, so a stale state looks stale. `dated` tells the page to say the age beside it.
 */
export function reliabilityVerdict(state: ReliabilityState, fresh: { stale: boolean; on: string | null }): {
  tone: "success" | "danger" | "warn" | "neutral"; text: string; dated: boolean;
} {
  const on = fresh.on ? ` on ${fresh.on}` : "";
  if (fresh.stale) {
    if (state === "meets") return { tone: "neutral", text: `Met the bar${on}`, dated: true };
    if (state === "does-not-meet") return { tone: "warn", text: `Did not meet the bar${on}`, dated: true };
    if (state === "no-threshold") return { tone: "warn", text: `Bar not met on the answers${fresh.on ? ` to ${fresh.on}` : " then"}`, dated: true };
  }
  if (state === "meets") return { tone: "success", text: "Meets the bar", dated: false };
  if (state === "does-not-meet") return { tone: "danger", text: "Does not meet the bar", dated: false };
  // no threshold reached the bar with 60 s named: failing, or too little named yet; the figures do not say which
  if (state === "no-threshold") return { tone: "warn", text: "Bar not met on the answers so far", dated: false };
  if (state === "too-few-blind") return { tone: "neutral", text: "Not enough answers yet", dated: false };
  return { tone: "neutral", text: "Not reported", dated: false };
}

// ------------------------------------------------------------------ 2. teacher verification (the ground truth)
export interface VerificationView {
  total: number; answered: number; waiting: number;
  child: number; several: number; teacher: number; unknown: number;
  learned: number; waitingToLearn: number;
  /** groups that carried a suggested child when the teacher saw them */
  withSuggestion: number;
  /** groups with no suggested child: blind ones AND ones with no guess good enough (the database does not tell them apart) */
  withoutSuggestion: number;
  /** the shown guess against the teacher's answer, over groups answered as one child that had a guess */
  shownAgreement: Gate;
  /** One entry per week; with `now` given, every one of the last 12 weeks, a week with no groups as 0 (R1 finding 18). */
  weeks: { week: string; groups: number; answered: number }[];
  /** How many of those weeks had any voice group. */
  weeksWithGroups: number;
}

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
/** Hanoi is UTC+7 all year (no daylight saving). */
const HANOI_OFFSET_MS = 7 * 3600_000;

/**
 * The Monday (YYYY-MM-DD) of the week holding `d`'s UTC day: the overview's date_trunc('week', session_date).
 * Pass a Hanoi-shifted time for Hanoi's week (fillWeeks does).
 */
export function mondayOf(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return isoDay(x);
}
/**
 * The overview's weeks with the empty ones filled in as zero, so a chart's x-axis is time: the `count` weeks
 * ending with the week holding `now`, plus any reported week outside them (kept, never dropped). Adds no figure:
 * a week the database did not report had no voice group (by_week groups by the lessons' weeks).
 */
export function fillWeeks(weeks: { week: string; groups: number; answered: number }[], now: Date, count = 12): { week: string; groups: number; answered: number }[] {
  const by = new Map(weeks.map((w) => [String(w.week).slice(0, 10), w]));
  // "This week" is Hanoi's (UTC+7), as the lessons' dates are: for the first 7 hours of a Hanoi Monday the UTC
  // day is still Sunday (R2 finding 13a).
  const last = new Date(`${mondayOf(new Date(now.getTime() + HANOI_OFFSET_MS))}T00:00:00Z`);
  const out = new Map<string, { week: string; groups: number; answered: number }>();
  for (let k = count - 1; k >= 0; k--) {
    const d = new Date(last.getTime() - k * 7 * 86400000);
    const key = isoDay(d);
    const w = by.get(key);
    out.set(key, { week: key, groups: w?.groups ?? 0, answered: w?.answered ?? 0 });
  }
  for (const [key, w] of by) if (!out.has(key)) out.set(key, { week: key, groups: w.groups, answered: w.answered });
  return [...out.values()].sort((a, b) => a.week.localeCompare(b.week));
}

/** `count`: the weeks shown, ending with this one (default 12; Aurelia C1 LI adds 4 and 8 as chart periods). */
export function verificationView(o: Overview, now?: Date, count = 12): VerificationView {
  const g = o.groups;
  const raw = (o.by_week ?? []).map((w) => ({ week: w.week, groups: w.groups, answered: w.answered }));
  const filled = now ? fillWeeks(raw, now, count) : raw;
  // A shorter period shows only its own weeks; 12 (the overview's own span) keeps every reported week, as before.
  const first = now && count < 12 ? fillWeeks([], now, Math.max(1, count))[0]?.week ?? null : null;
  const weeks = first ? filled.filter((w) => String(w.week).slice(0, 10) >= first) : filled;
  return {
    total: g.total, answered: g.answered, waiting: Math.max(0, g.total - g.answered),
    child: g.child, several: g.several, teacher: g.teacher, unknown: g.unknown,
    learned: g.learned, waitingToLearn: g.waiting_to_learn,
    withSuggestion: g.suggested, withoutSuggestion: Math.max(0, g.total - g.suggested),
    shownAgreement: gatedRate(g.suggested_right, g.suggested_answered_child),
    weeks,
    weeksWithGroups: weeks.filter((w) => w.groups > 0).length,
  };
}

// ------------------------------------------------------------------ 3. enrolment and consent
export interface EnrolmentView {
  /** whether the lesson monitor's computer has published its numbers; without them nobody's voice on file is known */
  reported: boolean;
  minS: number;
  consented: number; withdrawn: number;
  /** consent granted and at least minS seconds of voice on file; null when not reported */
  enrolled: number | null;
  /** consent granted, fewer than minS seconds on file; null when not reported */
  waiting: number | null;
}
export function enrolmentView(o: Overview): EnrolmentView {
  const h = headline(o);
  const reported = !!o.snapshot;
  return {
    reported, minS: o.snapshot?.stats.settings?.enrol_min_s ?? VOICE_RULES.enrolMinS,
    consented: h.consented, withdrawn: h.withdrawn,
    enrolled: reported ? h.known : null, waiting: reported ? Math.max(0, h.consented - h.known) : null,
  };
}

/** childRows in name order: the table lists children, it does not rank them. */
export function childTableRows(o: Overview): ChildRow[] {
  return childRows(o).slice().sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** The table's filter: a name search (case and accents ignored) and one state, or "all". */
export function filterChildRows(rows: ChildRow[], query: string, state: ChildState | "all"): ChildRow[] {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const q = fold(query.trim());
  return rows.filter((r) => (state === "all" || r.state === state) && (q === "" || fold(r.name).includes(q)));
}

// ------------------------------------------------------------------ 4. models
export interface ModelComparisonRow {
  model: string; shown: boolean; n: number; threshold: number; verdict: Verdict;
  named: number; namedWrong: number;
  /** the model's wrong guesses as a share of the groups it would have named */
  wrongAmongNamed: Gate;
  /** the groups it would have named as a share of all answered */
  coverage: Gate;
  /** modelRows' saferThreshold, passed through unchanged */
  saferThreshold: number | null;
}
/** One row per model the snapshot reports, in modelRows' order, with the counts behind each rate. */
export function modelComparison(o: Overview): ModelComparisonRow[] {
  const acc = o.snapshot?.stats.accuracy ?? {};
  return modelRows(o).map((r): ModelComparisonRow => {
    const a = acc[r.model];
    const right = a?.named_correct ?? 0, wrong = a?.named_wrong ?? 0, named = right + wrong;
    const enough = r.n >= VOICE_RULES.fewAnswers;
    return {
      model: r.model, shown: r.shown, n: r.n, threshold: r.threshold, verdict: r.verdict, named, namedWrong: wrong,
      // Two samples must each reach 30: the answered groups, and the groups it would name (the rate's own
      // denominator, R1 finding 17). A model that names nothing has no wrong share at all.
      wrongAmongNamed: !enough ? gatedRate(wrong, r.n) : gatedRate(wrong, named),
      coverage: gatedRate(named, r.n),
      saferThreshold: r.saferThreshold,
    };
  });
}

export interface SweepChart {
  /** models drawn: at least 30 answers, at most five (the chart has five series colours) */
  models: string[];
  /** models with 30+ answers left out of the drawing because five are already drawn */
  omitted: string[];
  /** one point per swept threshold: wrong among named in %, null where fewer than 5 groups would be named */
  points: Array<Record<string, number | null> & { threshold: number }>;
}
/** The threshold sweep each model reports, as wrong-among-named against threshold. */
export function sweepChart(o: Overview): SweepChart {
  const rows = modelRows(o).filter((r) => r.n >= VOICE_RULES.fewAnswers && r.sweep.length > 0);
  const models = rows.slice(0, 5).map((r) => r.model);
  const omitted = rows.slice(5).map((r) => r.model);
  const thresholds = Array.from(new Set(rows.slice(0, 5).flatMap((r) => r.sweep.map((p) => p.threshold)))).sort((a, b) => a - b);
  const points = thresholds.map((t) => {
    const point: Record<string, number | null> & { threshold: number } = { threshold: t } as Record<string, number | null> & { threshold: number };
    for (const r of rows.slice(0, 5)) {
      const s = r.sweep.find((p) => p.threshold === t);
      point[r.model] = s && s.named >= 5 ? pct(s.wrong, s.named) : null;
    }
    return point;
  });
  return { models, omitted, points };
}

export interface ShownVsBlind { model: string; shown: Gate; blind: Gate }
/** The shown model's best guess against the teacher's answer, on groups where the guess was shown and on blind ones. */
export function shownVsBlindView(o: Overview): ShownVsBlind | null {
  const model = o.snapshot?.stats.settings?.shown_model ?? "ecapa";
  const s = o.snapshot?.stats.accuracy?.[model]?.shown_vs_blind;
  if (!s) return null;
  const g = (k: string): Gate => (s[k] ? gatedRate(s[k].agreed, s[k].n) : { kind: "none" });
  return { model, shown: g("shown"), blind: g("blind") };
}

// ------------------------------------------------------------------ 5. recording and processing health
export interface HealthSummary {
  engine: string | null; lastRun: string | null;
  /** recent lessons the health part lists */
  lessons: number;
  /** mic tracks checked across those lessons, how many were rejected, and how many lined up worse than the limit */
  micChecks: number; rejected: number; overLimit: number;
  /** total processing minutes across those lessons */
  minutes: number;
}
export function healthSummary(o: Overview): HealthSummary | null {
  const h = healthView(o);
  if (!h) return null;
  let micChecks = 0, rejected = 0, overLimit = 0, minutes = 0;
  for (const l of h.lessons) {
    minutes += l.minutes;
    for (const r of l.residuals) {
      micChecks += 1;
      if (r.rejected !== null) rejected += 1;
      else if (r.ms !== null && r.ms > VOICE_RULES.residualMsLimit) overLimit += 1;
    }
  }
  return { engine: h.engine, lastRun: h.lastRun, lessons: h.lessons.length, micChecks, rejected, overLimit, minutes: round1(minutes) };
}

// ================================================================== Aurelia C1 LI (30 Nov 2026): a route to each region, and what
// each region's figures rest on. Added only: nothing above changed.

export type VoiceSectionId = "reliability" | "verification" | "enrolment" | "models" | "health" | "privacy";
/** The page's six regions, in page order: the anchor each one carries, its heading, and a short name for the links. */
export const VOICE_SECTIONS: { id: VoiceSectionId; anchor: string; title: string; short: string }[] = [
  { id: "reliability", anchor: "voice-reliability", title: "Is it meeting its bar?", short: "Reliability" },
  { id: "verification", anchor: "voice-verification", title: "What teachers have confirmed", short: "Verification" },
  { id: "enrolment", anchor: "voice-enrolment", title: "Consent and enrolment", short: "Enrolment" },
  { id: "models", anchor: "voice-models", title: "Models", short: "Models" },
  { id: "health", anchor: "voice-health", title: "Recording and processing health", short: "Health" },
  { id: "privacy", anchor: "voice-privacy", title: "What this page reads", short: "Privacy" },
];

/** A dated figure with no freshness rule of its own is out of date after 7 days. */
export const DEFAULT_STALE_HOURS = 7 * 24;

export type Freshness = "missing" | "stale" | "populated";
/** missing: no date (nothing published); stale: older than `staleHours`; populated: within it. */
export function freshnessOf(at: string | null | undefined, now: Date, staleHours: number = DEFAULT_STALE_HOURS): { state: Freshness; hours: number | null } {
  if (!at) return { state: "missing", hours: null };
  const t = new Date(at).getTime();
  if (!Number.isFinite(t)) return { state: "missing", hours: null };
  const hours = Math.max(0, (now.getTime() - t) / 3_600_000);
  return { state: hours > staleHours ? "stale" : "populated", hours };
}

/**
 * What a region's figures rest on.
 *   state     missing (not reported) | stale (older than its rule) | populated | live (counted by the database on
 *             this read) | static (written from the code, no figures)
 *   source    published (the lesson monitor's snapshot) | database | code
 *   basis     classroom (teachers' answers to voice groups in recorded lessons) | counts | code. No region has a
 *             synthetic benchmark: none is published to this page (`synthetic` is always false, said in words).
 */
export interface SectionDiagnostic {
  id: VoiceSectionId;
  /**
   * quiet (Aurelia C2, R5 Minor 11): the engine's last run is over 7 days old while its published figures are fresh.
   * Not "out of date": in a week with no recorded lesson a quiet engine has nothing to do, and the page cannot see
   * whether a lesson was recorded after its last run. Said neutrally, with the date of the last run.
   */
  state: "missing" | "stale" | "populated" | "quiet" | "live" | "static";
  source: "published" | "database" | "code";
  basis: "classroom" | "counts" | "code";
  /** When the figures were made (the snapshot's publish time, or the engine's last run), or null. */
  updatedAt: string | null;
  ageHours: number | null;
  /** The rule `stale` was judged by, in hours, or null when none applies. */
  staleAfterHours: number | null;
  /** The sample the figures rest on, in words, or null when nothing is reported. */
  sample: string | null;
  synthetic: false;
  /**
   * A region counted live that also shows published figures (Enrolment: the consent list is the database's, the
   * seconds of voice on file are the lesson monitor's): the age of those published figures, said on their own.
   */
  published?: { at: string | null; ageHours: number | null; stale: boolean; inSnapshot: boolean };
}

const n0 = (x: number): string => x.toLocaleString("en-US");

/**
 * The developer's detail for a failed read of the overview (Aurelia C6, R9 Minor 10): a request that never reached the
 * database (the browser's fetch failed; supabase-js says "TypeError: Failed to fetch" in Chrome, "TypeError: Load failed"
 * in Safari, "NetworkError when attempting to fetch resource" in Firefox) is not blamed on the database. Any other
 * TypeError is the page's own fault, said without blaming either; anything else is what the database said. Null when the
 * error carries no message.
 */
export function readFailureDetail(e: unknown): string | null {
  const m = e && typeof e === "object" && "message" in e ? (e as { message?: unknown }).message : null;
  const message = typeof m === "string" ? m.trim() : "";
  if (!message) return null;
  if (/failed to fetch|networkerror|network request failed|(?:^|: )load failed\.?$/i.test(message)) return `The request did not reach the database: ${message}`;
  if ((e as { name?: unknown }).name === "TypeError" || /^TypeError:/.test(message)) return `The page could not read the answer: ${message}`;
  return `The database said: ${message}`;
}

/** An age in words: "less than an hour ago", "10 hours ago", "3 days ago"; null for no age. */
export function ageWords(hours: number | null | undefined): string | null {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return null;
  if (hours < 1) return "less than an hour ago";
  if (hours < 48) return `${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function sectionDiagnostics(o: Overview, now: Date): SectionDiagnostic[] {
  const snap = o.snapshot;
  const pub = snap?.published_at ?? null;
  const snapAge = freshnessOf(pub, now, VOICE_RULES.staleHours);
  const fromSnapshot = (present: boolean): Pick<SectionDiagnostic, "state" | "updatedAt" | "ageHours" | "staleAfterHours"> => (
    !snap || !present
      ? { state: "missing", updatedAt: pub, ageHours: snapAge.hours, staleAfterHours: VOICE_RULES.staleHours }
      : { state: snapAge.state === "stale" ? "stale" : "populated", updatedAt: pub, ageHours: snapAge.hours, staleAfterHours: VOICE_RULES.staleHours }
  );

  // 1. reliability: the engine's precision part, worded by the region's own states (reliabilityView), so the
  // sample never says more than the verdict beside it
  const h = snap?.stats.health;
  const p = h?.precision;
  const rv = reliabilityView(o);
  const reliability: SectionDiagnostic = {
    id: "reliability", source: "published", basis: "classroom", synthetic: false, ...fromSnapshot(!!p),
    sample: rv.state === "not-reported" ? null
      : rv.state === "too-few-blind" ? `Fewer than ${VOICE_RULES.fewAnswers} blind groups answered, so no reliability figure yet`
        : rv.state === "no-threshold" ? "Blind groups answered; no threshold named any speech within the bar"
          : `${n0(Math.round(rv.namedS ?? 0))} s named of ${n0(Math.round(rv.seconds ?? 0))} s of answered child speech, blind groups only`,
  };

  // 2. verification: counted by the database on this read
  const g = o.groups;
  const verification: SectionDiagnostic = {
    id: "verification", source: "database", basis: "classroom", synthetic: false, state: "live",
    updatedAt: null, ageHours: null, staleAfterHours: null,
    sample: g.total > 0 ? `${n0(g.answered)} of ${n0(g.total)} voice groups answered by teachers` : "No voice groups yet",
  };

  // 3. enrolment: the consent list is the database's, counted on this read, so the region's state is "Counted live"
  // (C2, R5 Minor 11: it said "Not reported" over a current list); the seconds of voice on file are published, and
  // their own age is given beside it (`published`).
  const consented = o.children.filter((c) => c.status === "granted").length;
  const enrolList = snap?.stats.enrolment;
  const enrolment: SectionDiagnostic = {
    id: "enrolment", source: "database", basis: "counts", synthetic: false, state: "live",
    updatedAt: null, ageHours: null, staleAfterHours: null,
    published: { at: pub, ageHours: snapAge.hours, stale: snapAge.state === "stale", inSnapshot: !!enrolList },
    sample: `${n0(o.children.length)} consent record${o.children.length === 1 ? "" : "s"} (${n0(consented)} granted)${enrolList ? `; seconds on file for ${n0(enrolList.filter((e) => e.seconds > 0).length)}` : "; seconds on file not published"}`,
  };

  // 4. models: each model scored on teachers' answers
  const acc = snap?.stats.accuracy ?? null;
  const models = acc ? Object.keys(acc) : [];
  const most = acc ? Object.values(acc).reduce((m, a) => Math.max(m, a.n), 0) : 0;
  const modelsDiag: SectionDiagnostic = {
    id: "models", source: "published", basis: "classroom", synthetic: false, ...fromSnapshot(models.length > 0),
    sample: models.length ? `${models.length} model${models.length === 1 ? "" : "s"}; up to ${n0(most)} answered groups each, shown and blind together` : null,
  };

  // 5. health: the engine's own report. Out of date when the snapshot is. An engine whose last run is over 7 days
  // old is "quiet", not out of date (C2, R5 Minor 11): the data cannot show a lesson recorded after that run, and a
  // holiday week has none. Its last run's date and age are said, neutrally.
  const lastRun = h?.last_run ?? null;
  const runAge = freshnessOf(lastRun, now);
  const healthBase = fromSnapshot(!!h);
  const runQuiet = healthBase.state === "populated" && runAge.state === "stale";
  const health: SectionDiagnostic = {
    id: "health", source: "published", basis: "counts", synthetic: false,
    ...(runQuiet ? { state: "quiet" as const, updatedAt: lastRun, ageHours: runAge.hours, staleAfterHours: null } : healthBase),
    sample: h ? `${n0((h.lessons ?? []).length)} recent lesson${(h.lessons ?? []).length === 1 ? "" : "s"} reported` : null,
  };

  // 6. privacy: written from the code
  const privacy: SectionDiagnostic = {
    id: "privacy", source: "code", basis: "code", synthetic: false, state: "static",
    updatedAt: null, ageHours: null, staleAfterHours: null, sample: null,
  };

  return [reliability, verification, enrolment, modelsDiag, health, privacy];
}

/** The weekly chart's periods: weeks the overview can cover (it counts the last 84 days, 12 weeks). */
export const WEEK_PERIODS = [4, 8, 12] as const;
export type WeekPeriod = (typeof WEEK_PERIODS)[number];
