/**
 * _lib/child-highlights.ts - each child's part of a lesson report, from what that child really did in the lesson.
 *
 * Owner, 11 Dec 2026 (Jupiter, 10 Dec): "the individual student highlight is very shallow ... it must contain real
 * details from the class". The draft wrote "X earned 20 points for speaking in class today" for every child,
 * because its one model call may use only a child's records and sees the transcript as "T:" and "S:" lines with no
 * child on them.
 *
 * THE MODEL WRITES WORDS; THE RECORDS DECIDE FACTS; THE APP COPIES EVERY QUOTE.
 *   1. childEvidence   who said each line comes from the database's one place (speaking_journey__lines, read through
 *                      lesson_highlights_child_lines); nothing here decides it again. Per child: the lines a teacher
 *                      tied to them (a named voice, a tap), the lines heard at their own mic, the lines that name
 *                      them, their work and their points. A line is QUOTABLE only when it passes the screens below.
 *   2. childPrompt     the lesson as numbered lines, and for each child the ids it may quote.
 *   3. checkChildren   the model points at a line and a word range; the app copies the words. A sentence with nothing
 *                      under it (no quotable line of THAT child, no line about them, no work, no points) is dropped,
 *                      and so is one that types a quote, a number, or another child's name.
 *   4. the fixed rules the same evidence with no model: the child's best line, copied. Used when the second read is
 *                      switched off, fails or runs out of time, so a child with a real line never gets an empty part.
 *
 * A line heard at a child's mic is the weak kind. The teacher's voice reaches the children's mics (Jupiter, 10 Dec
 * 2026: the teacher's reply to a child's answer sat on that child's mic, straight after the answer), so such a line
 * is quoted only when the lesson monitor says its teacher's mic worked as a reference
 * (mics.settings.teacher_ref.ok), or, in a lesson without one, when it runs on from a line the teacher tied to the
 * child or follows the teacher calling that child by name, and then only by the second read, never by the fixed rules.
 *
 * A child with too little evidence gets no padded praise: the family text stays short or empty, and the teacher is
 * told why and what would give more (evidence.note, staff only).
 *
 * Imports nothing: scripts/pgtest/child-highlights.test.mjs runs it, with made-up lessons only.
 */

import { composePart, emptyPart, familyTextProblems, type PartText, type Tap, type TapContext } from "./child-part.ts";

export const CHILD_ENGINE = "hec-child-highlights/2";
export const NAME = "{{NAME}}";

// ------------------------------------------------------------------ what goes in

export interface ChildRecord {
  student_id: string;
  /** students.full_name, whole. */
  name: string;
  /** Class nicknames: only to recognise the child in the teacher's words. */
  nicknames: string[];
  attendance: string;
  points: number;
  awards: { points: number; note: string }[];
  work: { work_id: string; text: string }[];
  /** The child's mic on the board (the latest seat), null when the board has none for them. */
  mic: number | null;
  /** The child's "focus next" in the class's last approved report, or "". */
  last_focus: string; last_focus_vi?: string;
  /** What the lesson's staff tapped for this child, and the class's earlier lessons (newest first). */
  taps?: Tap[]; history?: TapContext["history"];
}
/** One row of lesson_highlights_child_lines: a line the database ties to a child, and how. */
export interface OwnedLine { student_id: string; t_ms: number; text: string; how: string }
export interface ChildEngineInput {
  /** The lesson monitor report's body (lines, mics), or null. */
  body: unknown;
  owned: OwnedLine[];
  /** The teacher's answers to the lesson's voice questions: group key -> child | teacher | several | unknown. */
  groups: Record<string, string>;
  children: ChildRecord[];
  /** The lesson's target words and structures. */
  targets: string[];
  lesson: {
    class_name: string;
    date: string;
    plan: string[];
    band?: string;
    age_range?: string;
    beginner?: boolean;
    has_ta?: boolean;
  };
  /** Voice questions of this lesson still waiting for the teacher. */
  unanswered_voices: number;
}

// ------------------------------------------------------------------ what comes out

export type Level = "rich" | "some" | "thin" | "none" | "absent";
export interface Used {
  /** Seconds into the recording, or -1 for work and points. */
  t: number;
  quote: string;
  how: "named" | "tapped" | "mic" | "teacher" | "work" | "points";
  /** What was said just before a quoted line (staff only). */
  after?: string;
}
export interface ChildEvidenceNote {
  level: Level;
  /** Who wrote the family text: the second read, the fixed rules, the teacher's taps, the saved text, or nobody. */
  by: "model" | "rules" | "tap" | "records" | "none";
  /** Who wrote the focus: the second read, the draft from the child's records, or nobody. */
  focus_by: "model" | "records" | "";
  used: Used[];
  /** Lines that may be this child's but are not sure enough to quote (staff only). */
  maybe: { t: number; text: string }[];
  /** What the teacher said to or about the child, and the child's work, to remember the lesson by (staff only, never copied). */
  recall: { t: number; text: string; how: "teacher" | "work" }[];
  /** Why there is little, and what would give more (staff only). */
  note: string;
}
export interface ChildPart {
  student_id: string;
  highlight: string; highlight_vi: string; focus_next: string; focus_next_vi: string;
  evidence: ChildEvidenceNote;
}

type Kind = "T" | "sure" | "mic" | "kids" | "room";
interface Line {
  ord: number; t: number; e: number; text: string; src: string; g: string;
  unsure: boolean; faded: boolean; junk: boolean; echo: boolean; chorus: boolean; rough: boolean; repeat: boolean;
  adultMonologue: boolean;
  who: string | null; how: string | null; kind: Kind;
  /** The children (C1...) this line speaks of, and the ones it speaks TO ("Mai, read number two"). */
  about: string[]; calls: string[];
  /** Quotable for `who`: "sure" (a named voice or a tap), "mic" (reserved, never auto-set for unverified seats), or null. */
  tier: "sure" | "mic" | null;
  score: number;
}
export interface ChildPack {
  code: string; rec: ChildRecord;
  sure: Line[]; mic: Line[]; about: Line[]; maybe: Line[];
  /** Lines the teacher tied to the child that could not be quoted (unclear, noise). */
  unusable: number;
  level: Level;
}
export interface Evidence {
  lines: Line[]; byOrd: Map<number, Line>; packs: ChildPack[]; byCode: Map<string, ChildPack>;
  /** The monitor's word that the teacher's mic worked as a reference: lines at a child's mic are believable. */
  seatTrusted: boolean;
  input: ChildEngineInput;
}

// ------------------------------------------------------------------ small tools

const str = (v: unknown, max = 4000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const plain = (t: string) => t.replace(/[’‘]/g, "'");
const fold = (t: string) => plain(t.toLowerCase()).replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mmss = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;

/** A name as whole words, any case; a name of one to three letters only as written (An is a name, "an" a word). */
function nameRe(name: string): RegExp | null {
  const n = name.replace(/\s+/g, " ").trim();
  if (n.length < 2) return null;
  const body = n.split(" ").map(esc).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, n.length <= 3 ? "gu" : "giu");
}
const NOT_A_NAME_BEFORE = /(?:^|[^\p{L}\p{N}])(a|an|the|this|that|these|those|my|your|his|her|our|their|one|two|three|some|any|no|new|old|big|little|small|very|too|more|most)\s+$/iu;
const NOT_A_NAME_AFTER = /^\s+(one|ones|person|people|man|woman|boy|girl|thing|things)\b/i;

/** After a name at the start of a line, the words that make it a call ("Mai you read", "Mai don't") and not a sentence about the child ("Mai will go and drink"). */
const CALLED_NEXT = /^\s+(you|please|don't|do not|can you|could you|will you|stop|come|go|sit|stand|read|say|tell|listen|look|what|why|how|where|when|which|who|is it|are you|do you|did you|have you)\b/i;

/**
 * How a line uses a child's name: "call" (spoken to: set off by a comma, or opening the line as an address), "about",
 * or null when it is not there or is the ordinary word (a class nickname is often one: for a child called Rocket,
 * "a rocket ship" and "this rocket" are not the child).
 */
function nameUse(text: string, re: RegExp): "call" | "about" | null {
  let best: "call" | "about" | null = null;
  for (const m of text.matchAll(re)) {
    const before = text.slice(0, m.index ?? 0), after = text.slice((m.index ?? 0) + m[0].length);
    if (NOT_A_NAME_BEFORE.test(before) || NOT_A_NAME_AFTER.test(after)) continue;
    if (/,\s*$/.test(before) || /^\s*,/.test(after) || (/(^|[.;:!?])\s*$/.test(before) && CALLED_NEXT.test(after))) return "call";
    best = "about";
  }
  return best;
}

/** Not speech worth showing: no letters, another script (the recogniser drifting), or one phrase looping. */
function isJunk(text: string): boolean {
  if (!/\p{L}/u.test(text)) return true;
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}]/u.test(text)) return true;
  const w = fold(text).split(" ").filter(Boolean);
  if ((w.length >= 3 && new Set(w).size === 1) || (w.length >= 5 && new Set(w).size <= 2)) return true;
  if (w.length >= 9) {
    // the same short phrase four times over ("the green leaf, the green leaf, the green leaf, the green leaf")
    for (let n = 1; n <= 3; n++) {
      let run = 1;
      for (let i = n; i + n <= w.length; i += n) {
        if (w.slice(i, i + n).join(" ") === w.slice(i - n, i).join(" ")) { if (++run >= 4) return true; } else run = 1;
      }
    }
  }
  return false;
}

/**
 * Words a teacher says to a class. A line at a child's mic with these is the teacher's voice reaching that mic, not
 * the child (Jupiter, 10 Dec 2026: the teacher's orders to the class and praise sat on children's mics).
 * Only lines heard at a mic are screened; a voice the teacher named is believed.
 */
const TEACHER_TALK = new RegExp("\\b(" + [
  "every ?one", "everybody", "repeat after", "say it", "please say", "louder", "listen", "look at", "open your", "close your",
  "sit down", "stand up", "good job", "very good", "well done", "excellent", "thank you very much", "let me", "i want you",
  "you're going to", "you are going to", "we're going to", "we are going to", "i will give", "who can", "who wants",
  "can you (tell|say|think|give|see|find)", "tell me", "what do we call", "what do you think", "why do you think",
  "do you (know|think|remember|understand)", "number (one|two|three|four|five|six|seven|eight|nine|ten)", "next one",
  "the last one", "homework", "classwork", "boys", "girls", "students", "be quiet", "stop that", "stop it", "stop talking",
  "hurry up", "pay attention", "raise your hand", "hands up", "in your (book|poster|notebook|bag)", "your turn",
  "one more time", "again please", "say that", "strongly (agree|disagree)", "i'm talking about", "i am talking about",
  "i said", "i told", "i asked", "the question is", "the answer is", "the correct answer", "quickly", "points? (for|to|from)",
  "page \\w+", "let's", "today we", "teacher will", "don't sing", "do not sing",
  "(plus|minus) (\\w+ )?(stars?|points?)", "\\d+ (stars?|points?)", "(best|winning) team", "squish(y|ies)",
  "in class", "one person", "make a (single |straight )?line", "line up", "back to (your|the)",
  "(move|step|clap|wave) to the (left|right)", "they (will|can|are going to|have to|need to)",
  "you (have to|need to|can|cannot|can't|must)",
].join("|") + ")\\b", "i");
/** A line that opens with an order ("Write it down", "Choose one", "Move to the left"): an instruction, whoever said it. */
const ORDER = /^\s*(please\s+)?(write|read|say|look|listen|sit|stand|open|close|choose|pick|go|come|stop|put|take|give|tell|show|draw|colou?r|repeat|answer|make|use|try|remember|think|wait|hurry|raise|turn|find|circle|match|check|finish|start|speak|talk|keep|move|step|clap|sing|wave|watch|shake|switch|line|don't|do not|be)\b/i;
const PUPIL_ASK = /^\s*(teacher\b|can i\b|may i\b|could i\b)/i;
const SECOND_PERSON = /\b(you|your|yours|you're|you've|you'll|yourself)\b/i;
/** How a reply to someone opens. In a lesson whose mics cannot be trusted, the teacher's reply follows the child's answer on the same mic. */
const REPLY_START = /^\s*(so|okay|ok|now|right|good|well|all right|alright|hey|wow|really|great|nice|correct|exactly|yes|yeah|yep|no|nope|oh|ah|hmm|um)\b/i;
/** Never in a family's report, whoever said it. */
const ROUGH = /\b(guns?|shoot(ing)?|stupid|idiot|dumb|shut up|i hate|poop|pee|fart|butt|ugly|damn|punch|slap|in (his|her|your|my) brain|kill (you|him|her|them|me|baby|teacher|myself|yourself))\b/i;
const VERBISH = /\b(am|is|are|was|were|be|have|has|had|do|does|did|can|could|will|would|should|must|like|likes|want|wants|go|goes|went|see|saw|think|know|get|got|make|made|take|took|eat|ate|play|live|need|come|came|give|gave|find|found|say|said|look|help|helps|use|feel|run|read|write|drink|buy|bought|keep|hear|protect|feed)\b|n't\b|'(m|re|ve|ll|s|d)\b/i;
const LINKS = /\b(because|but|so|if|when|i think|maybe)\b/i;
const CUT_OFF = /(\.\.\.|…|\b(and|but|because|the|a|an|to|is|are|of|when|if|so|or|that|they|we|i))\s*$/i;

/** May a line heard at a child's mic be that child's own words? `strict` in a lesson whose mics cannot be trusted. */
function micScreen(l: Line, strict: boolean): boolean {
  const text = plain(l.text), n = wordsOf(text).length;
  if (n < 2 || l.chorus || l.about.length || TEACHER_TALK.test(text)) return false;
  const ask = PUPIL_ASK.test(text);
  if (!ask && (ORDER.test(text) || /\?\s*$/.test(text))) return false;
  if (!strict) return true;
  return n >= 3 && (ask || (!SECOND_PERSON.test(text) && !REPLY_START.test(text)));
}

function scoreLine(l: Line, targets: string[], beginner = false): number {
  const text = plain(l.text), f = fold(text).split(" ").filter(Boolean), w = f.length;
  let s = Math.min(w, beginner ? 6 : 12);
  if (w >= 4 && VERBISH.test(text)) s += beginner ? 2 : 4;
  if (LINKS.test(text) && (!beginner || w <= 8)) s += 3;
  const padded = ` ${f.join(" ")} `;
  if (targets.some((t) => t && padded.includes(` ${t} `))) s += beginner ? 5 : 3;
  if (PUPIL_ASK.test(text)) s += 2;
  else if (SECOND_PERSON.test(text)) s -= 3;
  let stutter = 0;
  for (let i = 1; i < f.length; i++) if (f[i] === f[i - 1]) stutter++;
  s -= Math.min(4, stutter * 2);
  if (CUT_OFF.test(text)) s -= 6;
  // A figure in a child's line is mostly the recogniser's guess.
  if (/\p{N}/u.test(text)) s -= 4;
  if (w <= 1) s -= 6;
  if (l.repeat) s -= 4;
  return s;
}

// ------------------------------------------------------------------ 1. the evidence

/** The report's lines with who said each (from the database's answer), cleaned of noise and echoes. */
function readLines(input: ChildEngineInput, codes: Map<string, string>, names: { code: string; re: RegExp }[]): { lines: Line[]; seatTrusted: boolean } {
  const body = obj(input.body);
  const mics = obj(body.mics);
  const worn = mics.teacher_worn === true;
  // Never auto-trust unverified mic-seat lines (Mars, 16 Dec 2026: a teacher walking close to desks or an unmiked
  // teaching assistant in the room lands on single-child Lark mics above median bleed). Only verified lines
  // (named voice groups and teacher taps) may be quoted automatically; screened mic lines wait in staff-only `maybe`.
  const seatTrusted = false;

  // One row of the database's answer names ONE line, and the rows come in the report's own line order. Two tracks can
  // carry the same words at the same moment, each tied to its own child: each line takes its own row (the first not
  // yet taken), never the first row twice.
  const ownedBy = new Map<string, { o: OwnedLine; taken: boolean }[]>();
  for (const o of input.owned) {
    const k = str(o.text);
    if (!k || !codes.has(o.student_id)) continue;
    const list = ownedBy.get(k);
    if (list) list.push({ o, taken: false }); else ownedBy.set(k, [{ o, taken: false }]);
  }
  const lines: Line[] = [];
  arr(body.lines).forEach((v, i) => {
    const l = obj(v);
    const text = str(l.text, 600);
    if (typeof l.t !== "number" || !Number.isFinite(l.t) || !text) return;
    const t = l.t as number;
    const g = /^G\d{1,3}$/.test(str(l.g)) ? str(l.g) : "";
    const faded = l.f === true, unsure = l.u === true || faded;
    const src = str(l.src, 12) || "room";
    const row = (ownedBy.get(text) ?? []).find((x) => !x.taken && Math.abs(x.o.t_ms - Math.round(t * 1000)) <= 2);
    if (row) row.taken = true;
    const own = row?.o ?? null;
    // The teacher: a voice the teacher named as their own, the adult-voice veto, or the worn teacher's mic track.
    // The database never ties a worn teacher's mic to a child; an unworn one only when a tap or a named voice says so.
    const teacher = input.groups[g] === "teacher" || l.adult === true || (worn && src === "teacher") || (l.who === "T" && (worn || !own));
    // Only a named voice and a tap are sure. Any other way the database ties a line to a child is screened like a mic.
    const how = !own ? null : own.how === "named" ? "named" : own.how === "tapped" ? "tapped" : "seat";
    const kind: Kind = teacher ? "T" : own ? (how === "seat" ? "mic" : "sure") : g || /^mic\d$/.test(src) ? "kids" : "room";
    const about: string[] = [], calls: string[] = [];
    for (const n of names) {
      const use = nameUse(text, n.re);
      if (use && !about.includes(n.code)) about.push(n.code);
      if (use === "call" && !calls.includes(n.code)) calls.push(n.code);
    }
    lines.push({
      ord: i + 1, t, e: typeof l.e === "number" && l.e >= t ? (l.e as number) : t, text, src, g, unsure, faded,
      junk: isJunk(text), echo: false, chorus: false, rough: ROUGH.test(plain(text)), repeat: false, adultMonologue: false,
      who: teacher ? null : own?.student_id ?? null, how: teacher ? null : how, kind, about, calls, tier: null, score: 0,
    });
  });

  const folded = lines.map((l) => (l.junk ? "" : fold(l.text)));
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i], fa = folded[i];
    if (!fa) continue;
    // The same words on another track a moment before: one voice heard twice. The line a teacher tied to a child is
    // the one that stays; after the teacher's own mic the child was repeating.
    for (let j = i - 1; j >= 0 && a.t - lines[j].t <= 4; j--) {
      const b = lines[j];
      if (b.src === a.src || folded[j] !== fa) continue;
      if (a.kind === "sure" && b.kind === "T") a.repeat = true;
      else if (a.kind === "sure" && b.kind !== "sure") b.echo = true;
      else if (a.kind === "sure" && b.who !== a.who) { a.echo = true; b.echo = true; }
      else a.echo = true;
      break;
    }
    // The same child with the same words again within half a minute: said once.
    if (a.who && !a.echo) {
      for (let j = i - 1; j >= 0 && a.t - lines[j].t <= 30; j--) {
        const b = lines[j];
        if (b.who !== a.who || folded[j] !== fa || b.echo) continue;
        if (a.kind === "sure" && b.kind !== "sure") b.echo = true; else a.echo = true;
        break;
      }
    }
    // On the teacher's own mic or on two more mics straight after: a loud voice or the whole class, never one child.
    const others = new Set<string>();
    for (let j = i + 1; j < lines.length && lines[j].t - a.t <= 4; j++) {
      if (lines[j].src !== a.src && folded[j] === fa) others.add(lines[j].src);
    }
    if (others.has("teacher") || [...others].filter((s) => /^mic\d$/.test(s)).length >= 2) a.chorus = true;
  }
  // A child's line that only repeats what someone else had just said (drilling a word after the teacher).
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i];
    if (!a.who || !folded[i]) continue;
    for (let j = i - 1; j >= 0 && a.t - lines[j].t <= 8; j--) {
      const b = lines[j];
      if (b.who === a.who || !folded[j]) continue;
      if (` ${folded[j]} `.includes(` ${folded[i]} `)) { a.repeat = true; break; }
    }
  }
  // A roaming adult (teacher walking near desks or an unmiked TA) often hops across tracks ("mic4 -> mic3 -> teacher")
  // in one continuous non-question monologue. Mark unverified mic lines adjacent within 3 s to non-question adult talk
  // on another track so they are not offered as child lines.
  const isAdultStatement = (l: Line): boolean => {
    if (l.junk || l.echo || /\?\s*$/.test(l.text) || l.calls.length > 0) return false;
    if (l.kind === "T") return true;
    const text = plain(l.text);
    return !PUPIL_ASK.test(text) && (TEACHER_TALK.test(text) || ORDER.test(text));
  };
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i];
    if (a.kind !== "mic" || a.junk || a.echo) continue;
    for (let j = i - 1; j >= 0 && a.t - lines[j].e <= 3; j--) {
      const b = lines[j];
      if (b.src !== a.src && isAdultStatement(b)) { a.adultMonologue = true; break; }
    }
    if (a.adultMonologue) continue;
    for (let j = i + 1; j < lines.length && lines[j].t - a.e <= 3; j++) {
      const b = lines[j];
      if (b.src !== a.src && isAdultStatement(b)) { a.adultMonologue = true; break; }
    }
  }
  return { lines, seatTrusted };
}

/** Everything known about each child in this lesson, and which of their lines may be quoted. */
export function childEvidence(input: ChildEngineInput): Evidence {
  const codes = new Map<string, string>();
  input.children.forEach((c, i) => codes.set(c.student_id, `C${i + 1}`));
  const names: { code: string; re: RegExp }[] = [];
  for (const c of input.children) {
    for (const n of [c.name, ...c.nicknames]) { const re = nameRe(n); if (re) names.push({ code: codes.get(c.student_id)!, re }); }
  }
  const { lines, seatTrusted } = readLines(input, codes, names);
  const targets = input.targets.map(fold).filter((t) => t.length >= 3);
  const usable = (l: Line) => !l.junk && !l.unsure && !l.echo && !l.rough;

  const beginner = input.lesson.beginner === true;
  for (const l of lines) {
    if (!l.who || !usable(l)) continue;
    const code = codes.get(l.who)!;
    if (l.kind === "sure" && !l.about.some((n) => n !== code)) l.tier = "sure";
  }
  for (const l of lines) l.score = scoreLine(l, targets, beginner);

  const top = (xs: Line[], n: number) => xs.slice().sort((a, b) => b.score - a.score || a.ord - b.ord).slice(0, n).sort((a, b) => a.ord - b.ord);
  const packs: ChildPack[] = input.children.map((rec) => {
    const code = codes.get(rec.student_id)!;
    const mine = lines.filter((l) => l.who === rec.student_id);
    const sure = top(mine.filter((l) => l.tier === "sure"), 24);
    const mic: Line[] = [];
    // Lines that name the child and are not a child's own sure words: mostly the teacher, wherever the mic heard it.
    const about = top(lines.filter((l) => l.kind !== "sure" && usable(l) && l.about.includes(code) && wordsOf(l.text).length >= 3), 8);
    const maybe = top(mine.filter((l) => !l.tier && l.kind === "mic" && usable(l) && !l.adultMonologue && micScreen(l, true) && wordsOf(l.text).length >= 4), 5);
    const away = /^(absent|excused)$/i.test(rec.attendance);
    const full = new Set(sure.filter((l) => wordsOf(l.text).length >= 4 && !l.repeat).map((l) => fold(l.text))).size;
    const level: Level = away ? "absent" : full >= 3 ? "rich" : sure.length + mic.length >= 1 ? "some"
      : about.length || rec.points !== 0 || rec.work.length ? "thin" : "none";
    return { code, rec, sure, mic, about, maybe, unusable: mine.filter((l) => l.kind === "sure" && !l.tier).length, level };
  });
  return { lines, byOrd: new Map(lines.map((l) => [l.ord, l])), packs, byCode: new Map(packs.map((p) => [p.code, p])), seatTrusted, input };
}

/**
 * Why a child has little, and what gives more. Staff only; plain words, said once. `own`: the part quotes the child's
 * own words (the second read or the fixed rules wrote it).
 */
function noteFor(p: ChildPack, ev: Evidence, own: boolean): string {
  const n = p.rec.name || "This child";
  if (p.level === "absent") {
    return p.sure.length + p.mic.length ? `${n} is marked ${p.rec.attendance.toLowerCase()}, but lines of this recording are tied to ${n}: check the register or the mic board.` : "";
  }
  if (p.level === "rich") return "";
  const out: string[] = [];
  const quotable = [...p.sure, ...p.mic].filter((l) => wordsOf(l.text).length >= 3).length;
  if (!quotable) {
    if (p.unusable) out.push(`The lines tied to ${n} were too unclear to quote.`);
    else if (p.rec.mic === null) out.push(`Nothing in the recording is tied to ${n}: no microphone on the board and no voice named as ${n}.`);
    else if (!ev.seatTrusted) out.push(`${n} had mic ${p.rec.mic}, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as ${n}'s.`);
    else out.push(`Mic ${p.rec.mic} caught no clear line from ${n}.`);
  } else if (!own) {
    // There are lines, but none the app quotes by itself: heard at the mic only, or only repeating someone.
    out.push(p.mic.length ? `The app is not sure enough of the lines heard at ${n}'s mic to quote them by itself.`
      : `The clear lines tied to ${n} only repeat what had just been said.`);
  } else {
    out.push(`Only ${quotable} clear ${quotable === 1 ? "line is" : "lines are"} tied to ${n}.`);
  }
  if (ev.input.unanswered_voices > 0) {
    const one = ev.input.unanswered_voices === 1;
    out.push(`${ev.input.unanswered_voices} ${one ? "voice of this lesson is" : "voices of this lesson are"} not named yet: name ${one ? "it" : "them"}, then write the children's parts again.`);
  } else if (!p.sure.length && p.rec.mic === null) {
    out.push(`Give ${n} a mic on the board next lesson, or tap ${n} while speaking.`);
  }
  return out.join(" ");
}

// ------------------------------------------------------------------ 2. the prompt

export const CHILD_SYSTEM = `You write each child's own part of a daily lesson report for an English school for Vietnamese children.
A parent reads it to learn what THEIR child really said and did in this lesson. A teacher checks every word first.

You are given the lesson as numbered lines from a speech recogniser, and for each child (C1, C2, ...) what the
school's records tie to that child. Who speaks each line:
  T      the teacher, for sure.
  C3     that child, for sure (the teacher named this voice or tapped the child).
  C3?    heard at that child's microphone. It may be the child, a neighbour, or the teacher's voice reaching the mic.
  kids   a child's microphone or voice, not known whose. It may be the teacher too.
  ?      not known. Much of the teacher's talk is marked this way.

For each child write:
- highlight: 1 to 3 sentences on what this child said or did, with the moment it happened in (the task, the
  question asked, the word being learnt). Every sentence stands on the child's own words: it quotes what the child
  said or what the child wrote. Lead with the most telling moment: a full sentence, a reason given with
  "because", a question the child asked, a new word of the lesson used, an idea the teacher picked up.
- focus: at most ONE sentence on what to work on next, only when that child's own line shows it (a slip in
  grammar or a word, an answer started in Vietnamese, a one-word answer where a sentence was asked for). Kind and
  exact. No focus is better than a guessed one.

How to stay true:
- You never type a child's words. To quote, add {"line": id, "from": first word, "to": last word} to the sentence's
  "quotes" (words count from 0; "to": -1 means to the end of the line; "work": "") and write {q1} where the first quote goes,
  {q2} for the second. The app copies the words between quotation marks. A sentence may only quote a line listed
  as "may quote" under THAT child. Never write quotation marks yourself. Quote the part that is the child's
  thought; leave out a part of the line that is plainly someone else talking. Quote at least three words.
- To quote the child's written work, add {"line": -1, "work": "W1", "from": first word, "to": last word}. The text may
  hold the printed worksheet too: quote only words that read as the child's own sentence, never an instruction, a
  printed example or a list of items.
- Say what was going on from the lines around the quote, and list those line ids in "about". What the teacher said,
  gave, handed out or asked is only the setting of the child's words, never the sentence's point: a sentence with no
  quote of the child's is dropped.
- A sentence about the child's written work quotes it and lists its id in "work". Never mention points, stars or
  rewards; never type a number or a digit anywhere.
- Each sentence is read alone, because another may be dropped: say the child's name in it, and never begin with
  "Then", "Later", "Also" or "Next".
- A correction: quote the child's own sure line or own writing with {q1}, put the right form in "better" (change as few words as
  possible) and write {better} where it goes, e.g. 'Next step: add -s after he, she or it. {q1} becomes {better}.'
  Otherwise leave "better" empty.
- Write ${NAME} for the child. Never write any child's name, nickname or code, and never compare children.
- You do not know whether a child is a boy or a girl. Never write he, she, his, her, him, boy or girl: say
  ${NAME} again or turn the sentence. In Vietnamese say ${NAME} or "con", never "anh ấy", "cô ấy", "cậu bé", "cô bé".
- No praise without the fact that earns it: not "did a great job", "was active", "participated well", "tích cực",
  "rất giỏi". Say what happened instead. Nothing about pronunciation or accent (you only see text).
- A telling-off, a joke at a child's expense or a private matter never goes in. Rough or silly words a child said
  are not highlights.
- The recogniser mishears: skip a line that makes no sense, and do not build on a single odd word. Names may be
  misheard, and a child's name may also be an ordinary word (a rocket, a pearl): "lines that name them" were found
  by the name alone, so use one only when it is plainly about that child.
- A line "heard at the mic" is used only when it reads as a pupil's own answer in that moment: learner's English,
  an answer to the question just asked. If it could be the teacher explaining, leave it.
- A drilled word repeated after the teacher is a small thing: mention it only beside something bigger, or when it
  is all the child has.
- If a child has nothing usable, return empty lists for that child. Never fill the space.
- "en" is warm, plain English for a parent. "vi" says the same in natural Vietnamese (not word for word) and keeps
  the same {q1} {q2} {better} ${NAME} marks; the child's English stays in English.
- If "last lesson's focus" is given and one of the child's lines today shows it, you may say so, quoting that line.

Return every child in the list, by id.`;

const SENTENCE = {
  type: "object", additionalProperties: false, required: ["en", "vi", "quotes", "about", "work", "better"],
  properties: {
    en: { type: "string" }, vi: { type: "string" },
    quotes: { type: "array", items: { type: "object", additionalProperties: false, required: ["line", "work", "from", "to"],
      properties: { line: { type: "integer" }, work: { type: "string" }, from: { type: "integer" }, to: { type: "integer" } } } },
    about: { type: "array", items: { type: "integer" } },
    work: { type: "array", items: { type: "string" } },
    better: { type: "string" },
  },
};
export const CHILD_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["children"],
  properties: { children: { type: "array", items: {
    type: "object", additionalProperties: false, required: ["id", "highlight", "focus"],
    properties: { id: { type: "string" }, highlight: { type: "array", items: SENTENCE }, focus: { type: "array", items: SENTENCE } },
  } } },
};

const MAX_PROMPT_LINES = 1500;

/** The children worth a second read: in class, with a line of their own or a line that names them. */
export function childrenToWrite(ev: Evidence): ChildPack[] {
  return ev.packs.filter((p) => p.level !== "absent" && p.sure.length + p.mic.length + p.rec.work.length > 0);
}

/**
 * The children of each model call. One call writes for a few children and the calls run side by side: the function
 * that makes them has little time, and a reply for a whole class at once can take longer than it has. The children
 * with the most to say are dealt out first, so no call gets all of them. One failed call costs only its own children
 * (the fixed rules write for them).
 */
export function childCallGroups(ev: Evidence, size = 4): ChildPack[][] {
  const write = childrenToWrite(ev);
  const n = Math.ceil(write.length / Math.max(1, Math.trunc(size) || 1));
  if (n <= 1) return write.length ? [write] : [];
  const weight = (p: ChildPack) => p.sure.length * 2 + p.mic.length + p.rec.work.length;
  const order = (p: ChildPack) => ev.packs.indexOf(p);
  const groups: ChildPack[][] = Array.from({ length: n }, () => []);
  write.slice().sort((a, b) => weight(b) - weight(a) || order(a) - order(b)).forEach((p, i) => groups[i % n].push(p));
  return groups.map((g) => g.sort((a, b) => order(a) - order(b)));
}

/**
 * The text the model reads: the lesson, each child's evidence, then the numbered lines. `only`: the children of one
 * call (childCallGroups); the lines are the same, and the classmates stay in them as codes.
 */
export function childPrompt(ev: Evidence, only?: ChildPack[]): string {
  const write = only ?? childrenToWrite(ev);
  const codeOf = new Map(ev.packs.map((p) => [p.rec.student_id, p.code]));
  // The class in chorus at a child's mic is nobody's own line.
  const label = (l: Line) => l.kind === "T" ? "T" : l.kind === "sure" ? codeOf.get(l.who ?? "") ?? "kids"
    : l.kind === "mic" && !l.chorus ? `${codeOf.get(l.who ?? "") ?? "kids"}?` : l.kind === "kids" || l.kind === "mic" ? "kids" : "?";
  // Noise, echoes and unclear lines are left out; so are rough words, which have no place in a family's report.
  const shown = ev.lines.filter((l) => !l.junk && !l.echo && !l.unsure && !l.rough);
  let keep = shown;
  if (shown.length > MAX_PROMPT_LINES) {
    // A long lesson: only the lines around what a child may quote or that name them.
    const want = new Set<number>();
    for (const p of write) for (const l of [...p.sure, ...p.mic, ...p.about]) want.add(l.ord);
    const near = new Set<number>();
    shown.forEach((l, i) => {
      if (want.has(l.ord)) for (let k = Math.max(0, i - 5); k <= Math.min(shown.length - 1, i + 3); k++) near.add(k);
    });
    keep = shown.filter((_, i) => near.has(i));
  }
  const kids = write.map((p) => {
    const r = p.rec;
    const ids = (xs: Line[]) => xs.map((l) => `L${l.ord}${l.repeat ? " (repeats the line before)" : ""}`).join(", ");
    const given = [...new Set(r.awards.filter((a) => a.points > 0).map((a) => a.note.replace(/\s+/g, " ").trim().slice(0, 80)).filter(Boolean))].slice(0, 3);
    const parts = [
      `${p.code} = ${r.name}${r.nicknames.length ? ` (also called: ${r.nicknames.join(", ")})` : ""}. ${r.attendance || "unknown"}.`,
      p.sure.length ? `  may quote, sure: ${ids(p.sure)}` : "",
      p.mic.length ? `  may quote, heard at the mic: ${ids(p.mic)}` : "",
      p.about.length ? `  lines that name them: ${ids(p.about)}` : "",
      ...r.work.slice(0, 3).map((w, i) => `  work W${i + 1}: ${w.text.replace(/\s+/g, " ").slice(0, 500)}`),
      given.length ? `  praised in class for: ${given.join("; ")} (setting only)` : "",
      r.last_focus ? `  last lesson's focus: ${r.last_focus.replace(/\s+/g, " ").slice(0, 300)}` : "",
    ];
    return parts.filter(Boolean).join("\n");
  });
  const L = ev.input.lesson;
  const levelInfo = [L.age_range ? `ages ${L.age_range}` : "", L.band ? str(L.band, 220) : ""].filter(Boolean).join(" — ");
  const head = [
    `LESSON: ${L.class_name || "class"}, ${L.date}.`,
    levelInfo ? `Class level: ${levelInfo}.` : "",
    L.plan.length ? `Planned: ${L.plan.join(" | ").slice(0, 600)}` : "",
    ev.input.targets.length ? `Target words and structures: ${ev.input.targets.slice(0, 40).join(", ")}` : "",
    L.has_ta ? "A teaching assistant without a lapel microphone was also in the room: unverified \"C?\" and \"kids\" lines may be the teaching assistant or the teacher walking near a desk." : "",
    ev.seatTrusted ? "" : "In this recording the teacher's voice is on the children's microphones too: a \"C?\" line is often the teacher.",
  ].filter(Boolean).join("\n");
  let last = -1;
  const body = keep.map((l) => {
    const gap = last >= 0 && l.ord - last > 8 && keep !== shown ? "...\n" : "";
    last = l.ord;
    return `${gap}L${l.ord} ${mmss(l.t)} ${label(l)}: ${l.text}`;
  }).join("\n");
  // The lines show every child's code, also of children who are not in this list (another call's, or with nothing to read).
  const rest = ev.packs.some((p) => !write.includes(p)) ? "\nOther codes in the lines are classmates. Write nothing for them." : "";
  return `${head}\n\nCHILDREN:\n${kids.join("\n")}${rest}\n\nLINES:\n${body}`;
}

// ------------------------------------------------------------------ 3. checking what came back

/** A typed quotation: double marks anywhere, or single marks around words (an apostrophe alone is not one). */
const QUOTE_MARKS = /["“”„«»]|(^|[\s(])['‘][^'’]*['’](?=[\s.,!?)]|$)/;
const MARK = /\{(q[1-9]|better)\}/g;
const GENDERED_EN = /\b(he|she|his|her|hers|him|himself|herself|boy|girl)\b/i;
const GENDERED_VI = /(anh ấy|cô ấy|cậu ấy|chị ấy|cô bé|cậu bé|bé trai|bé gái|con trai|con gái)/i;
const MAX_SENTENCE = 360;
const MAX_QUOTE_WORDS = 40;
/** One sentence with its quotes copied in, and a whole part. A part is never cut inside a sentence: it loses its last one. */
const MAX_FILLED = 700;
const MAX_PART = 1000;
/** Vietnamese runs longer than the English it says. */
const VI_ROOM = 1.2;

function wordEdits(a: string[], b: string[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** The words the app copies from a line: the range asked for, tidied at the ends. */
function copyWords(l: { text: string }, from: number, to: number): string {
  const w = wordsOf(l.text);
  const a = Math.min(Math.max(0, Math.trunc(from) || 0), Math.max(0, w.length - 1));
  const b = to < 0 || to >= w.length ? w.length - 1 : Math.max(a, Math.trunc(to));
  return w.slice(a, Math.min(b, a + MAX_QUOTE_WORDS - 1) + 1).join(" ").replace(/^[\s,;:.\-]+/, "").replace(/[\s,;:.\-]+$/, "");
}

const howOf = (l: Line): Used["how"] => (l.tier === "mic" ? "mic" : l.how === "tapped" ? "tapped" : "named");

/** What was said just before a line by someone else (a question first), for the teacher's eyes. */
function justBefore(l: Line, ev: Evidence): string | undefined {
  let found: string | undefined;
  for (let j = ev.lines.indexOf(l) - 1, n = 0; j >= 0 && l.t - ev.lines[j].t <= 25 && n < 6; j--) {
    const b = ev.lines[j];
    if (b.junk || b.echo || b.unsure || b.rough || (b.who === l.who && (b.kind === "sure" || b.tier)) || wordsOf(b.text).length < 3) continue;
    n++;
    if (/\?\s*$/.test(b.text) && l.t - b.t <= 12) return b.text.slice(0, 140);
    if (!found && b.who !== l.who && !CUT_OFF.test(plain(b.text))) found = b.text.slice(0, 140);
  }
  return found;
}

interface Sentence { en: string; vi: string; used: Used[]; /** The lines quoted. */ ords: number[] }

/** One sentence of the model's, or null when anything in it is not backed by this child's evidence. */
function checkSentence(v: unknown, p: ChildPack, ev: Evidence, others: RegExp[], focus: boolean): Sentence | null {
  const s = obj(v);
  const en = str(s.en, 800);
  let vi = str(s.vi, 800);
  if (!en || en.length > MAX_SENTENCE || vi.length > MAX_SENTENCE + 120) return null;
  const namesOther = (text: string) => others.some((re) => nameUse(text, re) !== null);
  // The sentence without its marks, the child's name standing as one letter ("N's idea" keeps its apostrophe a letter's).
  const bare = (text: string) => text.replace(MARK, " ").split(NAME).join("N");
  for (const text of [bare(en), bare(vi)]) {
    if (/[{}\[\]]/.test(text) || QUOTE_MARKS.test(text) || /\p{N}/u.test(text)) return null;
    if (/\bamerican teacher\b/i.test(text) || /giáo viên mỹ/i.test(text) || /\bC\d{1,2}\b/.test(text)) return null;
    if (namesOther(text)) return null;
  }
  // Nothing here knows whether a child is a boy or a girl, so no sentence may say.
  if (GENDERED_EN.test(bare(en))) return null;
  if (GENDERED_VI.test(bare(vi))) vi = "";
  const mayQuote = new Map<number, Line>([...p.sure, ...p.mic].map((l) => [l.ord, l]));
  const workOf = (id: string) => p.rec.work.find((w, i) => w.work_id === id || `W${i + 1}` === id);
  const quotes: { text: string; line: Line | null; work?: ChildRecord["work"][number] }[] = [];
  for (const q of arr(s.quotes).slice(0, 4)) {
    const o = obj(q);
    if (str(o.work, 60)) {
      const work = workOf(str(o.work, 60));
      const text = work ? copyWords({ text: work.text.slice(0, 2000).replace(/["“”„«»]/g, "") }, num(o.from, 0), num(o.to, -1)) : "";
      if (!work || !text || namesOther(text) || ROUGH.test(plain(text))) return null;
      quotes.push({ text, line: null, work });
      continue;
    }
    const line = mayQuote.get(num(o.line, -1));
    if (!line) return null;
    const text = copyWords(line, num(o.from, 0), num(o.to, -1));
    if (!text || namesOther(text) || ROUGH.test(plain(text))) return null;
    quotes.push({ text, line });
  }
  const marks = (text: string) => new Set([...text.matchAll(MARK)].map((m) => m[1]));
  // What a sentence stands on is what its English shows: the teacher reads the English before a family reads either.
  const need = marks(en);
  for (const m of need) {
    if (/^q\d$/.test(m) && !quotes[Number(m[1]) - 1]) return null;
  }
  // The Vietnamese says what the English says: the same marks, no more and no fewer. Otherwise the English stands alone.
  if (vi) { const same = marks(vi); if (same.size !== need.size || [...need].some((m) => !same.has(m))) vi = ""; }
  // A quote nobody placed is not shown; one placed is what the sentence stands on.
  const placed = quotes.filter((_, i) => need.has(`q${i + 1}`));

  let better = "";
  if (need.has("better")) {
    const q = quotes[0];
    better = str(s.better, 300).replace(/^[\s"'“‘]+|[\s"'”’.]+$/g, "");
    if (!focus || !q || (q.line && q.line.tier !== "sure") || !better || !need.has("q1")) return null;
    const a = fold(q.text).split(" "), b = fold(better).split(" ");
    const edits = wordEdits(a, b);
    // A correction keeps the child's sentence: a few words changed, never a new sentence in its place.
    if (edits < 1 || edits > Math.max(2, Math.ceil(a.length * 0.6)) || b.length > a.length + 6) return null;
    if (/\p{N}/u.test(better) && !/\p{N}/u.test(q.text)) return null;
    if (QUOTE_MARKS.test(better) || namesOther(better)) return null;
  }

  // The child's own words are what a sentence stands on: said or written, and more than a word or two (a beginner's
  // one word is a real answer). A line of the teacher's is only its setting.
  const enough = ev.input.lesson.beginner === true ? 1 : 3;
  if (!placed.some((q) => wordsOf(q.text).length >= enough)) return null;
  if (!focus && !en.includes(NAME)) return null;
  const aboutOk = new Set(p.about.map((l) => l.ord));
  const about = arr(s.about).map((x) => num(x, -1)).filter((x) => ev.byOrd.has(x));
  const teacherLines = about.filter((x) => aboutOk.has(x)).map((x) => ev.byOrd.get(x)!);
  // What the sentence leans on besides a quote must be near it in the lesson, or it is another moment's story.
  const context = about.filter((x) => !aboutOk.has(x)).map((x) => ev.byOrd.get(x)!);
  const heard = placed.flatMap((q) => (q.line ? [q.line] : []));
  if (heard.length && context.some((l) => !heard.some((q) => Math.abs(l.t - q.t) <= 180))) return null;

  const fill = (text: string) => text.replace(MARK, (_, m: string) => m === "better" ? `“${better}”` : `“${quotes[Number(m[1]) - 1].text}”`)
    .split(NAME).join(p.rec.name).replace(/\s+/g, " ").replace(/([!?…])”\./g, "$1”").replace(/”\.\./g, "”.").trim();
  const used: Used[] = [
    ...placed.map((q) => {
      if (!q.line) return { t: -1, quote: q.text, how: "work" as const };
      const after = justBefore(q.line, ev);
      return { t: q.line.t, quote: q.text, how: howOf(q.line), ...(after ? { after } : {}) };
    }),
    ...teacherLines.slice(0, 2).map((l) => ({ t: l.t, quote: l.text.slice(0, 200), how: "teacher" as const })),
  ];
  const done = (text: string) => (/[.!?…”]$/.test(text) ? text : `${text}.`);
  const outEn = done(fill(en)), outVi = vi ? done(fill(vi)) : "";
  // Long quotes can make a short sentence a long one. Too long to stand in a part: dropped whole, never cut.
  if (outEn.length > MAX_FILLED) return null;
  // The last word on anything a family reads (child-part.ts): a sentence it faults is dropped; a faulted Vietnamese too.
  const kind = focus ? "other" : "highlight";
  if (familyTextProblems(outEn, "", p.rec.name, kind).length) return null;
  const viOk = !familyTextProblems("", outVi, p.rec.name, kind).length;
  return { en: outEn, vi: !viOk || outVi.length > MAX_FILLED * VI_ROOM ? "" : outVi, used, ords: heard.map((l) => l.ord) };
}

const uniqueUsed = (xs: Used[]) => xs.filter((u, i) => xs.findIndex((v) => v.t === u.t && v.quote === u.quote && v.how === u.how) === i);

/** The best one or two lines of a child, copied, when no model wrote for them. */
function rulesPart(p: ChildPack, ev: Evidence): { highlight: string; highlight_vi: string; used: Used[]; ords: number[] } | null {
  // Without a model to read the moment, a line heard at the mic is copied only in a lesson whose mics can be trusted.
  const from = ev.seatTrusted ? [...p.sure, ...p.mic] : p.sure;
  const seen = new Set<string>();
  const pick = from.filter((l) => wordsOf(l.text).length >= 3 && !l.repeat)
    .sort((a, b) => (b.tier === "sure" ? 1 : 0) - (a.tier === "sure" ? 1 : 0) || b.score - a.score || a.ord - b.ord)
    .filter((l) => { const k = fold(l.text); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 2).sort((a, b) => a.ord - b.ord);
  if (!pick.length) return null;
  const q = pick.map((l) => `“${copyWords(l, 0, -1)}”`);
  const n = p.rec.name;
  // A quote that ends its own sentence ("...?”) ends this one too.
  const said = (joined: string) => (/[!?…]”$/.test(joined) ? joined : `${joined}.`);
  return {
    highlight: `In this lesson ${n} said: ${said(q.join(" and "))}`,
    highlight_vi: `Trong buổi học, ${n} đã nói: ${said(q.join(" và "))}`,
    ords: pick.map((l) => l.ord),
    used: pick.map((l) => { const after = justBefore(l, ev); return { t: l.t, quote: copyWords(l, 0, -1), how: howOf(l), ...(after ? { after } : {}) }; }),
  };
}

/**
 * Each child's part. `raw` is the model's reply (null: the second read is off, failed or ran out of time, and the
 * fixed rules write instead). Every child of the class gets an entry.
 */
export function checkChildren(raw: unknown, ev: Evidence): ChildPart[] {
  const reply = new Map<string, Record<string, unknown>>();
  for (const c of arr(obj(raw).children)) { const o = obj(c); const id = str(o.id, 8); if (ev.byCode.has(id) && !reply.has(id)) reply.set(id, o); }
  return ev.packs.map((p) => {
    const others: RegExp[] = [];
    for (const o of ev.packs) {
      if (o === p) continue;
      for (const n of [o.rec.name, ...o.rec.nicknames]) { const re = nameRe(n); if (re) others.push(re); }
    }
    const base = { student_id: p.rec.student_id, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "" };
    if (p.level === "absent") return { ...base, evidence: { level: p.level, by: "none" as const, focus_by: "" as const, used: [], maybe: [], recall: [], note: noteFor(p, ev, false) } };
    // For the teacher to add by hand: the lines heard at the child's mic that the part does not quote (the ones the
    // engine believed first), in the lesson's order.
    const maybeFor = (quoted: number[]) => [...p.mic.filter((l) => !quoted.includes(l.ord) && !l.repeat && wordsOf(l.text).length >= 4), ...p.maybe]
      .slice(0, 6).sort((a, b) => a.ord - b.ord).map((l) => ({ t: l.t, text: l.text.slice(0, 200) }));

    const recall = [
      ...p.about.filter((l) => l.kind === "T").map((l) => ({ t: l.t, text: l.text.slice(0, 200), how: "teacher" as const })),
      ...p.rec.work.slice(0, 2).map((w) => ({ t: -1, text: w.text.replace(/\s+/g, " ").slice(0, 200), how: "work" as const })),
    ].slice(0, 5);
    const r = reply.get(p.code);
    if (r) {
      const hs = arr(r.highlight).slice(0, 3).map((v) => checkSentence(v, p, ev, others, false)).filter((s): s is Sentence => !!s);
      const fs = arr(r.focus).slice(0, 1).map((v) => checkSentence(v, p, ev, others, true)).filter((s): s is Sentence => !!s);
      // Whole sentences only: a part too long for a family to read loses its last sentence, in both languages.
      const long = () => hs.map((s) => s.en).join(" ").length > MAX_PART || (hs.every((s) => s.vi) && hs.map((s) => s.vi).join(" ").length > MAX_PART * VI_ROOM);
      while (hs.length > 1 && long()) hs.pop();
      if (hs.length) {
        const all = hs.every((s) => s.vi);
        return {
          ...base,
          highlight: hs.map((s) => s.en).join(" "), highlight_vi: all ? hs.map((s) => s.vi).join(" ") : "",
          focus_next: fs[0]?.en ?? "", focus_next_vi: fs[0]?.vi ?? "",
          evidence: { level: p.level, by: "model" as const, focus_by: fs.length ? "model" as const : "" as const,
            used: uniqueUsed([...hs, ...fs].flatMap((s) => s.used)).slice(0, 8),
            maybe: maybeFor([...hs, ...fs].flatMap((s) => s.ords)), recall, note: noteFor(p, ev, true) },
        };
      }
    }
    const byRules = rulesPart(p, ev);
    if (byRules) {
      return { ...base, highlight: byRules.highlight, highlight_vi: byRules.highlight_vi,
        evidence: { level: p.level, by: "rules" as const, focus_by: "" as const, used: byRules.used.slice(0, 8), maybe: maybeFor(byRules.ords), recall, note: noteFor(p, ev, true) } };
    }
    const evidence = { level: p.level, focus_by: "" as const, maybe: maybeFor([]), recall, note: noteFor(p, ev, false) };
    return { ...base, evidence: { ...evidence, by: "none" as const, used: [] } };
  });
}

// ------------------------------------------------------------------ 4. into the draft

const TEXT = ["highlight", "highlight_vi", "progress", "progress_vi", "focus_next", "focus_next_vi", "home", "home_vi"] as const;
const textOf = (o: Record<string, unknown>): PartText => Object.fromEntries(TEXT.map((k) => [k, str(o[k])])) as unknown as PartText;
const contextOf = (o: unknown): TapContext => {
  const c = obj(o);
  return { attendance: str(c.attendance), last_focus: str(c.last_focus), last_focus_vi: str(c.last_focus_vi), history: arr(c.history) as TapContext["history"] };
};

/**
 * The draft with each child's part: the engine's words, then the teacher's taps (child-part.ts composePart). What the
 * draft's own call wrote about a child was checked by nobody, so it is never kept. In a draft already saved
 * (`meta.refreshed`), what the teacher typed is kept line by line: a line that is no longer what the app had written. `auto`, `taps`, `tap_context`
 * and `evidence` are staff only: the approval's whitelist (src/lib/lessonReportApproval.ts) never copies them.
 */
export function applyChildParts(body: Record<string, unknown>, parts: ChildPart[], meta: Record<string, unknown>, children: ChildRecord[] = []): Record<string, unknown> {
  const by = new Map(parts.map((p) => [p.student_id, p]));
  const recs = new Map(children.map((c) => [c.student_id, c]));
  const students = arr(body.students).map((v) => {
    const s = obj(v), sid = str(s.student_id, 40);
    const p = by.get(sid), rec = recs.get(sid);
    if (!p) return s;
    const was = obj(s.evidence), now = textOf(s), name = rec?.name ?? "";
    const auto: PartText = { ...emptyPart(), highlight: p.highlight, highlight_vi: p.highlight_vi, focus_next: p.focus_next, focus_next_vi: p.focus_next_vi };
    const ctx: TapContext = { attendance: rec?.attendance ?? str(s.attendance), last_focus: rec?.last_focus ?? "", last_focus_vi: rec?.last_focus_vi ?? "", history: rec?.history ?? [] };
    const out = composePart(auto, name, rec?.taps ?? [], ctx);
    let typed = false;
    // What the app had written last time. A draft from before the taps does not say: there the engine's own lines
    // are the app's, and any other line stands only when nothing is wrong with it.
    const old = s.auto ? composePart(textOf(obj(s.auto)), name, s.taps, contextOf(s.tap_context)) : null;
    for (const k of ["highlight", "progress", "focus_next", "home"] as const) {
      const vi = `${k}_vi` as const;
      if (!now[k]) continue;
      const kept = old ? now[k] !== old[k] || now[vi] !== old[vi]
        : meta.refreshed === true && !out[k] && (k === "highlight" ? !was.by || was.by === "records" : was.focus_by !== "model")
          && !familyTextProblems(now[k], now[vi], name, k === "highlight" ? "highlight" : "other").length;
      if (kept) { out[k] = now[k]; out[vi] = now[vi]; typed ||= k === "highlight"; }
    }
    const engine = p.evidence.by === "model" || p.evidence.by === "rules";
    return {
      ...s, ...out, auto, taps: rec?.taps ?? [], tap_context: ctx,
      evidence: { ...p.evidence, by: typed ? "records" : engine ? p.evidence.by : out.highlight ? "tap" : "none" },
    };
  });
  return { ...body, students, sources: { ...obj(body.sources), children: meta } };
}

/** Counts for the draft's sources and the log: no names, no words. */
export function childCounts(ev: Evidence, parts: ChildPart[]) {
  const n = (f: (p: ChildPart) => boolean) => parts.filter(f).length;
  return {
    children: parts.length, by_model: n((p) => p.evidence.by === "model"), by_rules: n((p) => p.evidence.by === "rules"), tapped: ev.packs.filter((p) => p.level !== "absent" && !!p.rec.taps?.length).length,
    records_only: n((p) => p.evidence.by === "records"), nothing: n((p) => p.evidence.by === "none" && p.evidence.level !== "absent"),
    sure_lines: ev.packs.reduce((a, p) => a + p.sure.length, 0), mic_lines: ev.packs.reduce((a, p) => a + p.mic.length, 0),
    mics_believed: ev.seatTrusted,
  };
}

/**
 * Why automatic child naming tied no line to any child in a lesson monitor report (codes only, never a child id).
 * Returns null when `body` is absent (no transcript read) so `partsSummary` uses its "no recording transcript" line.
 */
export function whyNobodyNamedCode(body: unknown, unansweredVoices = 0): string | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = obj(body);
  const mics = b.mics && typeof b.mics === "object" && !Array.isArray(b.mics) ? obj(b.mics) : null;
  const tracks = mics ? arr(mics.tracks).filter((t) => typeof t === "string" && /^mic[1-8]$/.test(t)) : [];
  if (!mics || tracks.length === 0) return "no_mics";
  const enrol = obj(mics.enrol);
  const mf = obj(enrol.mic_first);
  const mfLive = obj(mf.live);
  if (mfLive.on === false) return "silent_testing";
  const stated = str(mfLive.why_none, 40) || str(enrol.why_none, 40);
  if (stated && /^[a-z_]{1,40}$/.test(stated) && stated !== "no_clear_match") return stated;
  const rc = arr(enrol.roll_call).map(obj);
  const taps = num(enrol.turns, 0);
  if (rc.length === 0 && taps <= 0) return "no_roll_call_or_taps";
  if (rc.length > 0 && rc.every((r) => r.outcome === "refused")) {
    const reasons = rc.map((r) => str(r.reason, 40));
    if (reasons.includes("too_little_speech")) return "roll_call_too_short";
    if (reasons.some((x) => x === "no_mic_heard" || x === "no_audio")) return "roll_call_no_mic";
    if (reasons.some((x) => x === "not_one_voice" || x === "mic_unclear")) return "roll_call_mixed";
    return "roll_call_refused";
  }
  const mfTurns = obj(mf.turns);
  if (num(mfTurns.all, 0) > 0 && num(mfTurns.bound, 0) === 0) return "turns_not_bound";
  const shown = obj(mf.shown);
  const second = obj(mf.second);
  const anchored = Math.max(num(second.anchored, 0), num(shown.anchored, 0));
  const teacherAnchor = second.teacher_anchor === true || shown.teacher_anchor === true;
  if (Object.keys(mf).length > 0 && anchored + (teacherAnchor ? 1 : 0) <= 1) return "single_voice";
  if (unansweredVoices > 0) return "voices_waiting";
  return stated && /^[a-z_]{1,40}$/.test(stated) ? stated : "no_clear_match";
}
