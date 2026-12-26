/**
 * defense-bank — Defend My Level's question bank on the database (owner, 5 Dec 2026).
 *
 * cefr-defense calls these with its service-role client after it has checked
 * the caller. The arithmetic is in cat-engine.ts; this file only reads and
 * writes defense_items / defense_item_responses / defense_calibration_runs
 * (migration 20261205150000) and checks what a person typed.
 *
 * A read of a table that is not installed yet answers null / empty, so the
 * function keeps working on the old staged test until the migration is live.
 */
import {
  anchorShift,
  CALIBRATION,
  CAT_LEVELS,
  calibrateItem,
  priorDifficulty,
  type CatLevel,
  type CatSkill,
  type Observation,
} from "./cat-engine.ts";
import type { CatBankItem } from "./cat-test.ts";

type Sb = any;

/** Live questions at a level before a newly approved one goes in unscored (pretest) to be measured first. */
export const LIVE_BEFORE_PRETEST = 40;

/** The MCQ bank the test chooses from: live and pretest, not flagged. Null when the table is not there. */
export async function loadBank(sb: Sb): Promise<CatBankItem[] | null> {
  const out: CatBankItem[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await sb.from("defense_items")
      .select("id, skill, cefr_level, difficulty, status")
      .eq("kind", "mcq").in("status", ["live", "pretest"]).eq("needs_review", false)
      .order("id").range(from, from + 999);
    if (error) {
      console.error("cefr-defense: question bank not read:", error.message);
      return null;
    }
    for (const r of data || []) {
      out.push({ id: r.id, skill: r.skill, level: r.cefr_level, b: Number(r.difficulty), status: r.status });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

export function liveByLevel(bank: CatBankItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of bank) if (it.status === "live") out[it.level] = (out[it.level] ?? 0) + 1;
  return out;
}

/** Questions this child answered in earlier defense or diagnostic tests (last year), to avoid asking them again. */
export async function seenBy(sb: Sb, studentId: string): Promise<Set<string>> {
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const out = new Set<string>();
  const { data, error } = await sb.from("defense_item_responses").select("item_id")
    .eq("student_id", studentId).gte("created_at", since).limit(5000);
  if (error) console.error("cefr-defense: earlier answers not read:", error.message);
  for (const r of data || []) out.add(String(r.item_id));
  try {
    const { data: diagData } = await sb.from("cefr_diagnostic_item_responses").select("item_id")
      .eq("student_id", studentId).gte("created_at", since).limit(5000);
    for (const r of diagData || []) out.add(String(r.item_id));
  } catch { /* diagnostic table may wait on migration */ }
  return out;
}

/** Two live writing tasks at the level (else the nearest level that has them). Empty when the bank has none. */
export async function pickWritingTasks(sb: Sb, level: CatLevel, rng: () => number = Math.random): Promise<Array<{ id: string; prompt: string; expected_words: number | null; cefr_level: string }>> {
  const { data, error } = await sb.from("defense_items").select("id, prompt, expected_words, cefr_level")
    .eq("kind", "writing").eq("status", "live").limit(1000);
  if (error || !data?.length) return [];
  const want = CAT_LEVELS.indexOf(level);
  const byDistance = [...new Set(data.map((d: any) => Math.abs(CAT_LEVELS.indexOf(d.cefr_level) - want)))].sort((a: any, b: any) => a - b);
  for (const dist of byDistance) {
    const pool = data.filter((d: any) => Math.abs(CAT_LEVELS.indexOf(d.cefr_level) - want) === dist);
    const picked: any[] = [];
    while (pool.length && picked.length < 2) picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    if (picked.length) return picked;
  }
  return [];
}

// ---- what a person typed --------------------------------------------------------

export interface ItemInput {
  kind: "mcq" | "writing";
  skill: CatSkill | "writing";
  cefr_level: CatLevel;
  descriptor: string | null;
  passage: string | null;
  audio_script: string | null;
  prompt: string;
  options: string[] | null;
  correct_index: number | null;
  explanation: string | null;
  expected_words: number | null;
}

const text = (v: unknown, max: number): string | null => {
  const s = v == null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
};

/** A question as typed or drafted, checked; or the reason it cannot be saved. */
export function cleanItem(raw: any): ItemInput | string {
  const kind = raw?.kind === "writing" || raw?.skill === "writing" ? "writing" : "mcq";
  const level = String(raw?.cefr_level ?? raw?.level ?? "");
  if (!(CAT_LEVELS as readonly string[]).includes(level)) return "Choose a CEFR level";
  const prompt = text(raw?.prompt, 1000);
  if (!prompt) return "The question needs words";
  if (kind === "writing") {
    const words = Number(raw?.expected_words);
    return {
      kind, skill: "writing", cefr_level: level as CatLevel,
      descriptor: text(raw?.descriptor, 400), passage: null, audio_script: null, prompt,
      options: null, correct_index: null, explanation: null,
      expected_words: Number.isFinite(words) && words >= 5 && words <= 400 ? Math.round(words) : null,
    };
  }
  const skill = String(raw?.skill ?? "");
  if (!["grammar", "vocabulary", "reading", "listening"].includes(skill)) return "Choose grammar, vocabulary, reading or listening";
  const options = Array.isArray(raw?.options) ? raw.options.map((o: unknown) => text(o, 300)) : [];
  if (options.length !== 4 || options.some((o: string | null) => !o)) return "A question needs exactly four answers";
  if (new Set(options.map((o: string) => o.toLowerCase())).size !== 4) return "The four answers must be different";
  const key = Number(raw?.correct_index);
  if (!Number.isInteger(key) || key < 0 || key > 3) return "Mark the right answer";
  const audio = text(raw?.audio_script, 2000);
  if (skill === "listening" && !audio) return "A listening question needs the words the child hears";
  const passage = text(raw?.passage, 2000);
  if (skill === "reading" && !passage) return "A reading question needs a passage";
  return {
    kind, skill: skill as CatSkill, cefr_level: level as CatLevel,
    descriptor: text(raw?.descriptor, 400),
    passage: skill === "listening" ? null : passage,
    audio_script: skill === "listening" ? audio : null,
    prompt, options: options as string[], correct_index: key,
    explanation: text(raw?.explanation, 1000), expected_words: null,
  };
}

/** The row to insert or update for a checked item. */
export function itemRow(it: ItemInput) {
  const prior = priorDifficulty(it.cefr_level);
  return {
    kind: it.kind, skill: it.skill, cefr_level: it.cefr_level, descriptor: it.descriptor,
    passage: it.passage, audio_script: it.audio_script, prompt: it.prompt,
    options: it.options, correct_index: it.correct_index, explanation: it.explanation,
    expected_words: it.expected_words, difficulty: prior, difficulty_prior: prior,
  };
}

// ---- re-measuring difficulty ----------------------------------------------------

export interface CalibrationSummary {
  items_updated: number;
  promoted: number;
  flagged: number;
  shift: number | null;
  agreement: { compared: number; exact: number; within_one: number } | null;
}

async function readAll(q: () => any, what: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data, error } = await q().range(from, from + 999);
    if (error) throw new Error(`${what} not read: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/**
 * Re-measure the difficulty of questions from children's answers (each with
 * the child's final ability in that test). `itemIds` null = the whole bank
 * (a person's run, which also re-anchors the scale and checks agreement with
 * standardized results); a list = the questions of one test just graded.
 */
export async function recalibrate(sb: Sb, itemIds: string[] | null, trigger: "manual" | "after_test", runBy: string | null): Promise<CalibrationSummary> {
  const items = await readAll(() => {
    let q = sb.from("defense_items").select("id, status, difficulty_prior, content_changed_at, needs_review")
      .eq("kind", "mcq").in("status", ["live", "pretest"]).order("id");
    if (itemIds) q = q.in("id", itemIds.slice(0, 200));
    return q;
  }, "questions");
  if (!items.length) return { items_updated: 0, promoted: 0, flagged: 0, shift: null, agreement: null };
  const ids = items.map((i) => i.id);
  const responses: any[] = [];
  for (let k = 0; k < ids.length; k += 200) {
    const chunk = ids.slice(k, k + 200);
    responses.push(...await readAll(() => sb.from("defense_item_responses")
      .select("item_id, correct, theta_final, created_at").in("item_id", chunk).not("theta_final", "is", null).order("id"), "answers"));
    try {
      const { data: diagRows, error: diagErr } = await sb.from("cefr_diagnostic_item_responses")
        .select("item_id, correct, theta_final, created_at").in("item_id", chunk).not("theta_final", "is", null).limit(5000);
      if (!diagErr && Array.isArray(diagRows)) responses.push(...diagRows);
    } catch { /* diagnostic table may wait on migration */ }
  }
  const byItem = new Map<string, Array<Observation & { at: string }>>();
  for (const r of responses) {
    const list = byItem.get(r.item_id) ?? [];
    list.push({ theta: Number(r.theta_final), correct: r.correct === true, at: String(r.created_at) });
    byItem.set(r.item_id, list);
  }

  const updates: Array<{ id: string; status: string; prior: number; b: number; se: number; n: number; pbis: number | null; flagged: boolean }> = [];
  for (const it of items) {
    // Answers to an earlier wording do not measure this one.
    const obs = (byItem.get(it.id) ?? []).filter((o) => o.at > String(it.content_changed_at));
    if (obs.length < CALIBRATION.minN) continue;
    const c = calibrateItem(Number(it.difficulty_prior), obs);
    updates.push({ id: it.id, status: it.status, prior: Number(it.difficulty_prior), b: c.b, se: c.se, n: c.n, pbis: c.pointBiserial, flagged: c.flagged });
  }

  // Only a whole-bank run re-anchors: a partial one would move the scale by a handful of questions.
  const shift = itemIds ? 0 : anchorShift(updates.filter((u) => u.status === "live").map((u) => ({ prior: u.prior, b: u.b })));
  let promoted = 0, flagged = 0;
  const now = new Date().toISOString();
  for (const u of updates) {
    const promote = u.status === "pretest" && u.n >= CALIBRATION.promoteN && !u.flagged;
    if (promote) promoted++;
    if (u.flagged) flagged++;
    const { error } = await sb.from("defense_items").update({
      difficulty: Math.round((u.b + shift) * 10000) / 10000,
      difficulty_se: u.se,
      calibration_n: u.n,
      calibrated_at: now,
      fit: { point_biserial: u.pbis, n: u.n },
      ...(u.flagged ? { needs_review: true } : {}),
      ...(promote ? { status: "live" } : {}),
      updated_at: now,
    }).eq("id", u.id);
    if (error) console.error("cefr-defense: difficulty not saved:", error.message);
  }

  const agreement = itemIds ? null : await agreementWithStandardized(sb);
  const summary: CalibrationSummary = { items_updated: updates.length, promoted, flagged, shift: itemIds ? null : shift, agreement };
  const { error: runErr } = await sb.from("defense_calibration_runs").insert({
    run_by: runBy, trigger, items_updated: updates.length, promoted, flagged, shift: summary.shift, agreement,
  });
  if (runErr) console.error("cefr-defense: calibration run not logged:", runErr.message);
  return summary;
}

/**
 * How often the adaptive test's level matches a standardized result taken
 * within six months of it (the standard-setting check). The test's level
 * here is what the questions measured, before writing.
 */
async function agreementWithStandardized(sb: Sb): Promise<CalibrationSummary["agreement"]> {
  const { data: tests, error } = await sb.from("cefr_defense_tests").select("student_id, result, updated_at")
    .eq("engine", "cat").eq("status", "graded").order("updated_at", { ascending: false }).limit(2000);
  if (error || !tests?.length) return null;
  const studentIds = [...new Set(tests.map((t: any) => t.student_id))];
  const std: any[] = [];
  for (let k = 0; k < studentIds.length; k += 200) {
    const { data } = await sb.from("student_standardized_tests").select("student_id, test_date, cefr_level")
      .in("student_id", studentIds.slice(k, k + 200));
    std.push(...(data || []));
  }
  const base = (l: string) => CAT_LEVELS.indexOf(String(l).replace(/\+$/, "") === "C2" ? "C1" : String(l).replace(/\+$/, "") as CatLevel);
  let compared = 0, exact = 0, within = 0;
  for (const t of tests) {
    const lvl = CAT_LEVELS.indexOf(t.result?.receptive_level);
    if (lvl < 0) continue;
    const when = new Date(t.updated_at).getTime();
    const near = std.filter((s) => s.student_id === t.student_id && base(s.cefr_level) >= 0 &&
      Math.abs(new Date(s.test_date).getTime() - when) <= 183 * 86_400_000)
      .sort((a, b) => Math.abs(new Date(a.test_date).getTime() - when) - Math.abs(new Date(b.test_date).getTime() - when))[0];
    if (!near) continue;
    compared++;
    const d = Math.abs(base(near.cefr_level) - lvl);
    if (d === 0) exact++;
    if (d <= 1) within++;
  }
  return compared ? { compared, exact, within_one: within } : { compared: 0, exact: 0, within_one: 0 };
}
