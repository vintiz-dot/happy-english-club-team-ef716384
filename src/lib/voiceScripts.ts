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
// The youngest classes (Mars: Look 1, ages 5-6) read only the easiest picture scripts,
// picture-01 to picture-10 (`early`): still a new text each lesson, the same ten again every
// ten lessons, so the texts grow familiar and are read more fluently. classReadsEarly says
// which classes; scriptFor takes it as `{ early }`.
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

/** How many picture scripts, from the first, the youngest classes rotate through: the easiest ones. */
export const EARLY_SCRIPTS = 10;

export interface ScriptChoice {
  /** One of the youngest classes (classReadsEarly) or children (childReadsEarly): the picture band reads only its first EARLY_SCRIPTS scripts. */
  early?: boolean;
}

/**
 * The script a band reads in a class's lesson. An empty band falls back to the first band that has scripts.
 * With `{ early: true }` the picture band rotates through its first EARLY_SCRIPTS scripts only (the other bands ignore it).
 */
export function scriptFor(band: ScriptBand, classId: string, ordinal: number, scripts: Record<ScriptBand, DailyScript[]>,
  opts?: ScriptChoice): DailyScript {
  let list = scripts && Array.isArray(scripts[band]) ? scripts[band] : [];
  let listBand: ScriptBand = band;
  if (list.length === 0) {
    for (const b of SCRIPT_BANDS) {
      const other = scripts && Array.isArray(scripts[b]) ? scripts[b] : [];
      if (other.length) { list = other; listBand = b; break; }
    }
  }
  if (list.length === 0) throw new Error("voiceScripts: no scripts to read");
  if (opts?.early === true && listBand === "picture" && list.length > EARLY_SCRIPTS) list = list.slice(0, EARLY_SCRIPTS);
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

// A level is a digit, maybe after "level" / "l" and maybe with a book letter ("3A"); an
// edition ("2nd edition", "1st ed", "2e") may come between the course and the level.
const LEVEL = String.raw`(?:level|lvl|lv|l)?\s*(\d)[ab]?\b`;
const EDITION = String.raw`(?:(?:1st|2nd|3rd|first|second|third)\s*(?:edition|edn|ed)?\s*|[123]e\s+)?`;
const RE_IELTS = /\bielts\b/;
const RE_OD_LEVEL = new RegExp(String.raw`\b(?:oxford discover|od)\s*` + EDITION + LEVEL);
const RE_OD = /\b(?:oxford discover|od)(?:\b|\d)/;
const RE_RH_LEVEL = new RegExp(String.raw`\b(?:reach higher|rh)\s*` + LEVEL);
const RE_RH = /\b(?:reach higher|rh)(?:\b|\d)/;
const RE_LOOK_LEVEL = new RegExp(String.raw`\blook\s*` + LEVEL);
const RE_LOOK = /\blook\b/;
const RE_STARTER = /\bstarters?\b/;

type Course = "ielts" | "od" | "rh" | "look";

/** The course a label names and its level (0 for a starter book, null when the label gives none), or null. */
function courseOf(curriculum: string | null): { course: Course; level: number | null } | null {
  // "Oxford Discover 2nd edition, Level 1", "OD L1", "od1", "OD 2nd ed L1", "Reach Higher, Level 3", "RH3",
  // "Look 1", "HEC IELTS Speaking & Listening, Year 1", "IELTS Y1": lower case, punctuation as spaces.
  const t = String(curriculum ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!t) return null;
  if (RE_IELTS.test(t)) return { course: "ielts", level: null };
  const starter = RE_STARTER.test(t) ? 0 : null;
  const pairs: [Course, RegExp, RegExp][] = [["od", RE_OD_LEVEL, RE_OD], ["rh", RE_RH_LEVEL, RE_RH], ["look", RE_LOOK_LEVEL, RE_LOOK]];
  for (const [course, withLevel] of pairs) {
    const m = withLevel.exec(t);
    if (m) return { course, level: Number(m[1]) };
  }
  for (const [course, , any] of pairs) {
    if (any.test(t)) return { course, level: starter };
  }
  return null;
}

/**
 * What a course label says: the band, whether the label decides it (`fixed`; otherwise the
 * age range may, the label's band being the fallback), and whether it is one of the youngest
 * courses (`early`, used when the class has no age range). The known levels: Look starter, 1
 * and 2 and Reach Higher starter and 1 are the youngest (Mars: Look 1, ages 5-6); Oxford
 * Discover 1 and Reach Higher 2 read picture; Oxford Discover 2 and 3 and Reach Higher 3 read
 * junior; IELTS reads teen. A level outside these, or none, leaves it to the age range.
 */
function courseBand(curriculum: string | null): { band: ScriptBand; fixed: boolean; early: boolean } | null {
  const c = courseOf(curriculum);
  if (!c) return null;
  const L = c.level;
  if (c.course === "ielts") return { band: "teen", fixed: true, early: false };
  if (c.course === "look") {
    if (L === null) return { band: "picture", fixed: false, early: true };
    return L <= 2 ? { band: "picture", fixed: true, early: true } : { band: "junior", fixed: false, early: false };
  }
  if (c.course === "od") {
    if (L === null) return { band: "junior", fixed: false, early: false };
    if (L <= 1) return { band: "picture", fixed: true, early: false };
    return L <= 3 ? { band: "junior", fixed: true, early: false } : { band: "junior", fixed: false, early: false };
  }
  // Reach Higher
  if (L === null) return { band: "junior", fixed: false, early: false };
  if (L <= 2) return { band: "picture", fixed: true, early: L <= 1 };
  return L === 3 ? { band: "junior", fixed: true, early: false } : { band: "junior", fixed: false, early: false };
}

/** The mean age a class's age_range names ("5 - 6", "9-12", "8+", "Grade 6", "Year 6", "lớp 8"), or null. */
function meanAge(ageRange: string | null): number | null {
  const t = String(ageRange ?? "").toLowerCase();
  if (!t.trim()) return null;
  // A school year before the number ("Grade 6", "grades 2-4", "Year 6", "Class 3", "lớp 8") is not an age;
  // "5-6 years" is.
  const grades = /(?:\bgrades?|\byears?|\bclass(?:es)?|lớp|\blop|khối|\bkhoi)\s*\d/.test(t);
  const nums = (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((x) => Number.isFinite(x));
  // A Vietnamese grade n is about age n + 5.5 (Grade 1 starts the September a child turns 6).
  const ages = nums.slice(0, 2).map((x) => (grades ? x + 5.5 : x)).filter((a) => a >= 3 && a <= 19);
  if (ages.length === 0) return null;
  return ages.reduce((s, a) => s + a, 0) / ages.length;
}

function bandFromMeanAge(mean: number | null): ScriptBand | null {
  if (mean === null) return null;
  return mean <= 9 ? "picture" : mean <= 12 ? "junior" : "teen";
}

/**
 * The band a class reads: the course label when it knows the level (Look 1-2, Oxford
 * Discover 1 and Reach Higher 1-2 read picture scripts; Oxford Discover 2-3 and Reach
 * Higher 3 read junior; IELTS reads teen), else the class's age range (mean age 9 or
 * under picture, 12 or under junior, else teen), else the course's usual band, else junior.
 */
export function classScriptBand(curriculum: string | null, ageRange: string | null): ScriptBand {
  const c = courseBand(curriculum);
  if (c && c.fixed) return c.band;
  return bandFromMeanAge(meanAge(ageRange)) ?? c?.band ?? "junior";
}

/** A class whose age range has a mean of this or under (Grade 1 included) is one of the youngest. */
export const EARLY_MAX_MEAN_AGE = 6.5;

/**
 * Whether a class is one of the youngest, reading only the easiest picture scripts (scriptFor
 * `{ early: true }`): it reads picture scripts, and its age range's mean is 6.5 or under or,
 * with no usable age range, its course is Look starter, 1 or 2 or Reach Higher starter or 1.
 */
export function classReadsEarly(curriculum: string | null, ageRange: string | null): boolean {
  if (classScriptBand(curriculum, ageRange) !== "picture") return false;
  const mean = meanAge(ageRange);
  if (mean !== null) return mean <= EARLY_MAX_MEAN_AGE;
  return courseBand(curriculum)?.early === true;
}

/** A child's own plausible age (5-19) decides: 8 or under picture, 11 or under junior, else teen. Otherwise the class's band. */
export function childScriptBand(age: number | null, classBand: ScriptBand): ScriptBand {
  if (typeof age === "number" && Number.isFinite(age) && age >= 5 && age <= 19) {
    return age <= 8 ? "picture" : age <= 11 ? "junior" : "teen";
  }
  return SCRIPT_BANDS.includes(classBand) ? classBand : "junior";
}

/** A child's own plausible age (5-19) decides whether they read the easiest scripts (under 7); otherwise the class's. */
export function childReadsEarly(age: number | null, classEarly: boolean): boolean {
  if (typeof age === "number" && Number.isFinite(age) && age >= 5 && age <= 19) return age < 7;
  return classEarly === true;
}
