// Daily reading scripts for the voice roll call (owner, 1 Dec 2026, O1/O3).
//
// Every lesson each child reads a short script (about 25 s) at their own Lark mic; the
// reading keeps that child's voiceprint trained. The scripts are the school's own text,
// 30 per age band (src/content/voiceScripts), and the class reads a different one each
// lesson. This file holds the rules only: which band a class and a child read, and which
// script a lesson gets. It is pure and imports nothing at run time; the content is passed
// in (src/content/voiceScripts/index.ts exports SCRIPTS).
//
// Rotation: the lesson's ordinal (how many of the class's lessons came before it,
// cancelled ones included; the server counts it) plus a fixed offset from the class id.
// Consecutive lessons get consecutive scripts, so a class repeats none within 30 lessons,
// every device picks the same one, and two classes in one band rarely read the same
// script on the same day. A child whose band differs from the class's reads the same
// index in their own band's list.
//
// scripts/pgtest/voice-scripts.test.mjs holds this file and every script.

export type ScriptBand = "picture" | "junior" | "teen";

export interface ScriptLine {
  text: string;
  /** One emoji (Unicode 11 or earlier). Required in the picture band, shown beside the line. */
  picture?: string;
}

export interface DailyScript {
  /** "picture-07": the band and a two-digit number; stored on the reading's mark (script_id). */
  id: string;
  band: ScriptBand;
  title: string;
  lines: ScriptLine[];
  /** The instruction in Vietnamese, shown under the English one (picture band). */
  vi?: string;
}

export const SCRIPT_BANDS: ScriptBand[] = ["picture", "junior", "teen"];

/** About how long one reading takes aloud. */
export const SCRIPT_TARGET_S = 25;
/** A reading longer than this is cut off by the engine's part limit long before; the screen can say "that was long". */
export const SCRIPT_MAX_S = 60;

const SCRIPT_ID = /^(picture|junior|teen)-[0-9]{2}$/;

/** "picture-07", "junior-30", "teen-01". */
export function isScriptId(id: string): boolean {
  return typeof id === "string" && SCRIPT_ID.test(id);
}

/** The band a script id names, or null for anything that is not a script id. */
export function scriptBandOf(id: string): ScriptBand | null {
  const m = typeof id === "string" ? SCRIPT_ID.exec(id) : null;
  return m ? (m[1] as ScriptBand) : null;
}

/** 32-bit FNV-1a of a string, as an unsigned number. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Which of n scripts a class reads in its lesson number `ordinal`: (ordinal + fnv1a(classId)) mod n, never negative. */
export function scriptIndex(classId: string, ordinal: number, n = 30): number {
  const size = Math.floor(Number(n));
  if (!(size >= 1)) return 0;
  const o = Number.isFinite(ordinal) ? Math.floor(ordinal) : 0;
  const offset = fnv1a(String(classId ?? "").trim().toLowerCase()) % size;
  return ((((o % size) + size) % size) + offset) % size;
}

/** The script a band reads in a class's lesson. An empty band falls back to the first band that has scripts. */
export function scriptFor(band: ScriptBand, classId: string, ordinal: number, scripts: Record<ScriptBand, DailyScript[]>): DailyScript {
  let list = scripts && Array.isArray(scripts[band]) ? scripts[band] : [];
  if (list.length === 0) {
    for (const b of SCRIPT_BANDS) {
      const other = scripts && Array.isArray(scripts[b]) ? scripts[b] : [];
      if (other.length) { list = other; break; }
    }
  }
  if (list.length === 0) throw new Error("voiceScripts: no scripts to read");
  return list[scriptIndex(classId, ordinal, list.length)];
}

/** A script by its id, or null. */
export function scriptById(id: string, scripts: Record<ScriptBand, DailyScript[]>): DailyScript | null {
  const band = scriptBandOf(id);
  if (!band || !scripts) return null;
  return (scripts[band] ?? []).find((s) => s.id === id) ?? null;
}

/** Words in a line of text: runs of non-space characters ("I'm" is one word). */
export function wordCount(text: string): number {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

/** Words in a whole script. */
export function scriptWordCount(script: DailyScript): number {
  return (script?.lines ?? []).reduce((n, l) => n + wordCount(l.text), 0);
}

// ---------------------------------------------------------------- which band

const LEVEL = String.raw`(?:level|lvl|lv|l)?\s*(\d)\b`;
const RE_IELTS = /\bielts\b/;
const RE_LOOK = new RegExp(String.raw`\blook\b(?:\s*` + LEVEL + ")?");
const RE_OD = new RegExp(String.raw`\b(?:oxford discover|od)\s*(?:2nd edition\s*|2e\s+)?` + LEVEL);
const RE_OD_ANY = /\b(?:oxford discover|od)\b/;
const RE_RH = /\breach higher\b|\brh\b|\brh\s*(?:level|lvl|lv|l)?\s*\d\b/;

/** The band a course label names, or null when the label names no course this knows. */
function bandFromCurriculum(curriculum: string | null): ScriptBand | null {
  // "Oxford Discover 2nd edition, Level 1", "OD L1", "od1", "Reach Higher, Level 3", "Look 1",
  // "HEC IELTS Speaking & Listening, Year 1", "IELTS Y1": lower case, punctuation as spaces.
  const t = String(curriculum ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!t) return null;
  if (RE_IELTS.test(t)) return "teen";
  const look = RE_LOOK.exec(t);
  if (look) {
    // Look 1 and 2 are the youngest classes (Mars: ages 5-6); a later Look level reads junior.
    const level = look[1] ? Number(look[1]) : 1;
    return level >= 3 ? "junior" : "picture";
  }
  const od = RE_OD.exec(t);
  if (od) return Number(od[1]) <= 1 ? "picture" : "junior";
  if (RE_OD_ANY.test(t)) return "junior";
  if (RE_RH.test(t)) return "junior";
  return null;
}

/** The band a class's age_range names ("5 - 6", "9-12", "8+", "Grade 6"), or null. */
function bandFromAgeRange(ageRange: string | null): ScriptBand | null {
  const t = String(ageRange ?? "").toLowerCase();
  if (!t.trim()) return null;
  const grades = /\bgrades?\b|\blớp\b|\blop\b/.test(t);
  const nums = (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((x) => Number.isFinite(x));
  // A Vietnamese grade n is about age n + 5.5 (Grade 1 starts the September a child turns 6).
  const ages = nums.slice(0, 2).map((x) => (grades ? x + 5.5 : x)).filter((a) => a >= 3 && a <= 19);
  if (ages.length === 0) return null;
  const mean = ages.reduce((s, a) => s + a, 0) / ages.length;
  return mean <= 9 ? "picture" : mean <= 12 ? "junior" : "teen";
}

/**
 * The band a class reads: from the course label first (Look and Oxford Discover 1 read
 * picture scripts; Oxford Discover 2 and 3 and Reach Higher read junior; IELTS reads
 * teen), else from the class's age range (mean age 9 or under picture, 12 or under
 * junior, else teen), else junior.
 */
export function classScriptBand(curriculum: string | null, ageRange: string | null): ScriptBand {
  return bandFromCurriculum(curriculum) ?? bandFromAgeRange(ageRange) ?? "junior";
}

/** A child's own plausible age (5-19) decides: 8 or under picture, 11 or under junior, else teen. Otherwise the class's band. */
export function childScriptBand(age: number | null, classBand: ScriptBand): ScriptBand {
  if (typeof age === "number" && Number.isFinite(age) && age >= 5 && age <= 19) {
    return age <= 8 ? "picture" : age <= 11 ? "junior" : "teen";
  }
  return SCRIPT_BANDS.includes(classBand) ? classBand : "junior";
}
