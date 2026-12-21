/**
 * Vietnamese + English student name and class-nickname phonetic matcher.
 *
 * Handles:
 *  - Full Vietnamese names ("Nguyễn Minh Anh", "Trần Bảo Nam")
 *  - Vietnamese given names & two-syllable given names ("Minh Anh", "Anh", "Bảo Nam", "Nam")
 *  - Unaccented Vietnamese forms ("Nguyen Minh Anh", "Tran Bao Nam")
 *  - English class nicknames from `student_nicknames` ("Potato", "Rainbow", "Elsa", "T-Rex", "Spider-Man")
 *  - Common English Speech-to-Text phonetic approximations of Vietnamese names ("win" -> "nguyễn", "ming" -> "minh", etc.)
 */

export interface PinkyRosterStudent {
  id: string;
  /** Short stable reference ("s1", "s2", ...) sent to pinky-assist. */
  ref: string;
  name: string;
  nicknames: string[];
  /** Attendance mark in the current session, if recorded ("Present" | "Late" | "Absent" | "Excused"). */
  mark?: string | null;
  /** True unless explicitly marked Absent or Excused. */
  here?: boolean;
  level?: string | null;
  pts?: {
    today?: number;
    week?: number;
    month?: number;
    total?: number;
  };
}

/** Fold Vietnamese diacritics and punctuation to clean lowercase ASCII tokens. */
export function foldVi(input: string): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/['’`-]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Common English STT phonetic renderings of Vietnamese syllables. */
const VI_SYLLABLE_PHONETICS: Record<string, string[]> = {
  nguyen: ["win", "wen", "nwin", "newyen"],
  minh: ["ming", "mean"],
  linh: ["ling", "lynn"],
  anh: ["ang", "ann", "anne"],
  khanh: ["kang", "khan"],
  thanh: ["tang", "tan"],
  thao: ["tao"],
  phuong: ["fong", "fuong"],
  phuc: ["fook", "phook"],
  quynh: ["quin", "quinn", "queen"],
  huy: ["we", "whee", "hui"],
  bach: ["back", "buck"],
  trang: ["chang"],
  trung: ["chung"],
  ngoc: ["knock", "ngok"],
  duong: ["young", "zuong"],
  dung: ["zung", "yung"],
  tuan: ["twan"],
  quan: ["kwan"],
  long: ["lung"],
  dat: ["that"],
};

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface CandidateAlias {
  student: PinkyRosterStudent;
  phrase: string; // folded lowercase
  weight: number; // higher = more specific (full name / nickname > 2-word given > 1-word given > phonetic)
}

function buildAliases(roster: PinkyRosterStudent[]): CandidateAlias[] {
  const out: CandidateAlias[] = [];
  for (const s of roster) {
    const foldedFull = foldVi(s.name);
    if (foldedFull) {
      out.push({ student: s, phrase: foldedFull, weight: 100 });
    }
    const parts = foldedFull.split(" ").filter(Boolean);
    if (parts.length >= 2) {
      // Given name (last syllable in Vietnamese)
      const given1 = parts[parts.length - 1];
      if (given1.length >= 2) {
        out.push({ student: s, phrase: given1, weight: 70 });
        for (const ph of VI_SYLLABLE_PHONETICS[given1] ?? []) {
          out.push({ student: s, phrase: ph, weight: 55 });
        }
      }
      // Two-syllable given name (e.g. "minh anh", "bao nam")
      const given2 = `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
      out.push({ student: s, phrase: given2, weight: 90 });
    } else if (parts.length === 1 && parts[0].length >= 2) {
      for (const ph of VI_SYLLABLE_PHONETICS[parts[0]] ?? []) {
        out.push({ student: s, phrase: ph, weight: 55 });
      }
    }
    // First token too if Western name order ("Sam Smith" -> "sam")
    if (parts.length >= 2 && !["nguyen", "tran", "le", "pham", "hoang", "huynh", "phan", "vu", "vo", "dang", "bui", "do", "ho", "ngo", "duong", "ly"].includes(parts[0])) {
      if (parts[0].length >= 2) {
        out.push({ student: s, phrase: parts[0], weight: 72 });
      }
    }

    for (const rawNick of s.nicknames ?? []) {
      const nick = foldVi(rawNick);
      if (!nick) continue;
      out.push({ student: s, phrase: nick, weight: 96 });
      // Compact hyphen/space form ("t rex" / "trex", "spider man" / "spiderman")
      const compact = nick.replace(/\s+/g, "");
      if (compact !== nick && compact.length >= 3) {
        out.push({ student: s, phrase: compact, weight: 92 });
      }
    }
  }
  return out;
}

export interface RosterMatchResult {
  matched: PinkyRosterStudent[];
  ambiguous: boolean;
  ambiguousPhrase?: string;
  candidates?: PinkyRosterStudent[];
}

const STOPWORDS = new Set([
  "give",
  "add",
  "award",
  "plus",
  "take",
  "minus",
  "deduct",
  "remove",
  "from",
  "point",
  "points",
  "star",
  "stars",
  "for",
  "to",
  "and",
  "the",
  "speaking",
  "listening",
  "reading",
  "writing",
  "focus",
  "teamwork",
  "participation",
  "present",
  "absent",
  "late",
  "excused",
  "mark",
  "here",
  "cho",
  "cong",
  "thuong",
  "tru",
  "diem",
  "sao",
  "ban",
  "em",
  "vi",
  "noi",
  "nghe",
  "doc",
  "viet",
]);

/**
 * Finds all distinct students from `roster` named in `targetSegment`.
 * Detects ambiguity when a single token matches multiple students in the class (e.g. two students named "Minh").
 */
export function matchRosterStudents(
  targetSegment: string,
  roster: PinkyRosterStudent[],
): RosterMatchResult {
  const clean = foldVi(targetSegment);
  if (!clean || !roster.length) {
    return { matched: [], ambiguous: false };
  }

  const aliases = buildAliases(roster);
  // Group aliases by phrase so we know if a phrase is shared by >1 student
  const byPhrase = new Map<string, { weight: number; students: Map<string, PinkyRosterStudent> }>();
  for (const a of aliases) {
    if (STOPWORDS.has(a.phrase)) continue;
    const cur = byPhrase.get(a.phrase);
    if (!cur) {
      byPhrase.set(a.phrase, {
        weight: a.weight,
        students: new Map([[a.student.id, a.student]]),
      });
    } else {
      cur.weight = Math.max(cur.weight, a.weight);
      cur.students.set(a.student.id, a.student);
    }
  }

  // Sort longest / highest-weight phrases first so "Minh Anh" claims its span before "Minh" or "Anh"
  const sortedPhrases = [...byPhrase.entries()].sort((a, b) => {
    const lenDiff = b[0].split(" ").length - a[0].split(" ").length;
    if (lenDiff !== 0) return lenDiff;
    if (b[1].weight !== a[1].weight) return b[1].weight - a[1].weight;
    return b[0].length - a[0].length;
  });

  let working = ` ${clean} `;
  const found: Array<{ index: number; student: PinkyRosterStudent }> = [];

  for (const [phrase, info] of sortedPhrases) {
    const re = new RegExp(`(^|\\s)(${escapeRe(phrase)})(?=\\s|$)`, "u");
    const m = re.exec(working);
    if (!m) continue;
    const list = [...info.students.values()];
    if (list.length > 1) {
      return {
        matched: [],
        ambiguous: true,
        ambiguousPhrase: phrase,
        candidates: list,
      };
    }
    const idx = m.index;
    found.push({ index: idx, student: list[0] });
    // Blank out the matched span so shorter sub-names don't double-match
    working =
      working.slice(0, m.index + m[1].length) +
      "_".repeat(m[2].length) +
      working.slice(m.index + m[1].length + m[2].length);
  }

  found.sort((a, b) => a.index - b.index);
  const unique: PinkyRosterStudent[] = [];
  const seen = new Set<string>();
  for (const item of found) {
    if (!seen.has(item.student.id)) {
      seen.add(item.student.id);
      unique.push(item.student);
    }
  }
  return { matched: unique, ambiguous: false };
}

/**
 * Replaces clear phonetic mishearings of unique student names in a live transcript
 * so the teacher sees their students' real names on the listening strip.
 */
export function spellRosterNames(rawText: string, roster: PinkyRosterStudent[]): string {
  if (!rawText || !roster.length) return rawText;
  let out = rawText;
  const phoneticMap = new Map<string, string | null>();

  for (const s of roster) {
    const rawTokens = s.name.trim().split(/\s+/).filter(Boolean);
    const tailTokens = rawTokens.slice(-2);
    for (const dispTok of tailTokens) {
      const foldedTok = foldVi(dispTok);
      if (foldedTok && VI_SYLLABLE_PHONETICS[foldedTok]) {
        for (const ph of VI_SYLLABLE_PHONETICS[foldedTok]) {
          if (STOPWORDS.has(ph) || ph === "we" || ph === "that") continue;
          if (!phoneticMap.has(ph)) phoneticMap.set(ph, dispTok);
          else if (phoneticMap.get(ph) !== dispTok) phoneticMap.set(ph, null); // shared by 2 students
        }
      }
    }
  }

  for (const [ph, realName] of phoneticMap.entries()) {
    if (!realName) continue;
    const re = new RegExp(`\\b${escapeRe(ph)}\\b`, "gi");
    out = out.replace(re, realName);
  }
  return out;
}
