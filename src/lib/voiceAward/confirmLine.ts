/**
 * Short corner confirmation line for voice and Pinky point awards (Task 31).
 *
 * Pure: zero React or network imports, so tests and runner share one source of words.
 */

export const CONFIRM_LINE_MS = 4000;

export type ConfirmLang = "en" | "vi";

export interface ConfirmedLegInput {
  names: string[];
  points: number;
  /** True when the award targeted the whole class (`to === "class"`). */
  wholeClass?: boolean;
}

export interface ConfirmLineItem {
  id: string;
  text: string;
  lang: ConfirmLang;
  createdAt: number;
  onUndo: () => Promise<boolean | void> | boolean | void;
}

function joinEnglishNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function joinVietnameseNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} và ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`;
}

function formatLegBody(leg: ConfirmedLegInput, lang: ConfirmLang): string {
  const names = leg.names.map((n) => String(n ?? "").trim()).filter(Boolean);
  const count = names.length;
  const abs = Math.abs(Math.round(leg.points));
  const minus = leg.points < 0;

  if (lang === "vi") {
    if (!leg.wholeClass && count === 1) {
      return minus ? `trừ ${abs} điểm của ${names[0]}` : `${abs} điểm cho ${names[0]}`;
    }
    if (!leg.wholeClass && (count === 2 || count === 3)) {
      const who = joinVietnameseNames(names);
      return minus ? `trừ mỗi bạn ${abs} điểm của ${who}` : `mỗi bạn ${abs} điểm cho ${who}`;
    }
    if (count === 1) {
      const one = names[0] || "1 học sinh";
      return minus ? `trừ ${abs} điểm của ${one}` : `${abs} điểm cho ${one}`;
    }
    return minus
      ? `trừ mỗi bạn ${abs} điểm của ${count} học sinh`
      : `mỗi bạn ${abs} điểm cho ${count} học sinh`;
  }

  const ptsWord = abs === 1 ? "1 point" : `${abs} points`;
  if (!leg.wholeClass && count === 1) {
    return minus ? `${ptsWord} off ${names[0]}` : `${ptsWord} for ${names[0]}`;
  }
  if (!leg.wholeClass && (count === 2 || count === 3)) {
    const who = joinEnglishNames(names);
    return minus ? `${ptsWord} each off ${who}` : `${ptsWord} each for ${who}`;
  }
  if (count === 1) {
    const one = names[0] || "1 child";
    return minus ? `${ptsWord} off ${one}` : `${ptsWord} for ${one}`;
  }
  return minus ? `${ptsWord} each off ${count} children` : `${ptsWord} each for ${count} children`;
}

/**
 * Formats the exact confirmation sentence shown at the corner and spoken by Pinky:
 * - EN plus:    "Confirmed: 10 points for Ruby"
 * - EN minus:   "Confirmed: 5 points off Ruby"
 * - EN several: "Confirmed: 10 points each for Ruby and Leo"
 * - EN class:   "Confirmed: 10 points each for 9 children"
 * - VI plus:    "Đã xác nhận: 10 điểm cho Ruby"
 * - VI minus:   "Đã xác nhận: trừ 5 điểm của Ruby"
 * - VI several: "Đã xác nhận: mỗi bạn 10 điểm cho Ruby và Leo"
 * - VI class:   "Đã xác nhận: mỗi bạn 10 điểm cho 9 học sinh"
 */
export function formatConfirmedAward(legs: ConfirmedLegInput[], lang: ConfirmLang = "en"): string {
  const valid = legs.filter((l) => l && l.points !== 0 && Array.isArray(l.names) && l.names.length > 0);
  const prefix = lang === "vi" ? "Đã xác nhận: " : "Confirmed: ";
  if (!valid.length) return lang === "vi" ? "Đã xác nhận" : "Confirmed";

  if (valid.length === 1) {
    return `${prefix}${formatLegBody(valid[0], lang)}`;
  }

  // Merge multi-step awards that carry the same point delta on individual children into one clean phrase
  const firstPts = valid[0].points;
  if (valid.every((l) => l.points === firstPts && !l.wholeClass)) {
    const mergedNames: string[] = [];
    for (const l of valid) {
      for (const n of l.names) {
        if (n && !mergedNames.includes(n)) mergedNames.push(n);
      }
    }
    return `${prefix}${formatLegBody({ names: mergedNames, points: firstPts }, lang)}`;
  }

  const joiner = lang === "vi" ? " và " : " and ";
  return `${prefix}${valid.map((l) => formatLegBody(l, lang)).join(joiner)}`;
}

export function notSavedWords(lang: ConfirmLang = "en"): string {
  return lang === "vi" ? "Chưa lưu được" : "Not saved";
}

export function undoButtonWords(lang: ConfirmLang = "en"): string {
  return lang === "vi" ? "Hoàn tác" : "Undo";
}

/**
 * Wraps an award's undo callback so pressing Undo twice (including rapid double-taps
 * while the delete request is still in flight) executes at most once.
 */
export function makeOnceUndo(fn: () => Promise<boolean | void> | boolean | void): () => Promise<boolean> {
  let claimed = false;
  return async () => {
    if (claimed) return false;
    claimed = true;
    try {
      const res = await fn();
      if (res === false) {
        claimed = false;
        return false;
      }
      return true;
    } catch (err) {
      if ((err as { name?: string } | null)?.name === "UndoUnknown") {
        claimed = false;
      }
      throw err;
    }
  };
}
