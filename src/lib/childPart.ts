/**
 * One child's part of a lesson report: the teacher's taps, the text they write, and the last check on any family text.
 *
 * A family pays for what THEIR child did. So a part stands on one of three things only: what the teacher saw and
 * tapped, the child's own sure words, or the child's own written work. Never the teacher's talk, never points, never
 * "took part". When there is none of these the part stays empty and the teacher is asked, before approving.
 *
 * MIRRORED, byte for byte: supabase/functions/_lib/child-part.ts and src/lib/childPart.ts (the browser cannot import
 * the function's file). scripts/pgtest/child-part.test.mjs fails when they differ. Imports nothing.
 */
export const PART_ENGINE = "hec-child-part/1";

export interface Tap { chip: string; target: string }
/** What a family reads about one child, each line in both languages. */
export interface PartText {
  highlight: string; highlight_vi: string; progress: string; progress_vi: string;
  focus_next: string; focus_next_vi: string; home: string; home_vi: string;
}
export interface TapContext {
  attendance: string;
  /** The child's focus in the class's last approved report, "" when there was none. */
  last_focus: string; last_focus_vi: string;
  /** The class's earlier lessons, newest first. A lesson where this child was not tapped is listed with no taps. */
  history: { date: string; taps: Tap[] }[];
}
type Skill = "speaking" | "reading" | "writing" | "words" | "effort" | "goal";
export interface Chip { code: string; kind: "did" | "next" | "goal"; skill: Skill; label: string; label_vi: string }

export const CHIPS: readonly Chip[] = [
  { code: "full_sentences", kind: "did", skill: "speaking", label: "Spoke in full sentences", label_vi: "Nói câu đầy đủ" },
  { code: "answered_alone", kind: "did", skill: "speaking", label: "Answered without help", label_vi: "Tự trả lời" },
  { code: "asked_question", kind: "did", skill: "speaking", label: "Asked a question in English", label_vi: "Đặt câu hỏi bằng tiếng Anh" },
  { code: "read_aloud", kind: "did", skill: "reading", label: "Read aloud clearly", label_vi: "Đọc to, rõ ràng" },
  { code: "wrote_alone", kind: "did", skill: "writing", label: "Wrote without copying", label_vi: "Tự viết, không chép" },
  { code: "used_new_words", kind: "did", skill: "words", label: "Used new words", label_vi: "Dùng từ mới" },
  { code: "helped_classmate", kind: "did", skill: "effort", label: "Helped a classmate", label_vi: "Giúp bạn" },
  { code: "kept_trying", kind: "did", skill: "effort", label: "Kept trying until it was right", label_vi: "Cố gắng đến khi đúng" },
  { code: "goal_met", kind: "goal", skill: "goal", label: "Reached last lesson's goal", label_vi: "Đạt mục tiêu buổi trước" },
  { code: "next_speaking", kind: "next", skill: "speaking", label: "Next: speak in full sentences", label_vi: "Cần luyện nói" },
  { code: "next_reading", kind: "next", skill: "reading", label: "Next: read aloud", label_vi: "Cần luyện đọc" },
  { code: "next_writing", kind: "next", skill: "writing", label: "Next: write alone", label_vi: "Cần luyện viết" },
  { code: "next_words", kind: "next", skill: "words", label: "Next: remember the words", label_vi: "Cần nhớ từ" },
];
export const MAX_TAPS = 3;
const MAX_TARGET = 60;
const chipOf = (code: string) => CHIPS.find((c) => c.code === code);

const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const emptyPart = (): PartText => ({ highlight: "", highlight_vi: "", progress: "", progress_vi: "", focus_next: "", focus_next_vi: "", home: "", home_vi: "" });

/** Taps as they may be used: known chips, each once, at most three, the target a short plain phrase. */
export function cleanTaps(v: unknown): Tap[] {
  const out: Tap[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const o = x && typeof x === "object" ? x as Record<string, unknown> : {};
    const chip = str(o.chip);
    if (!chipOf(chip) || out.some((t) => t.chip === chip)) continue;
    const target = str(o.target).replace(/["“”„«»{}<>]/g, "").replace(/\s+/g, " ").trim();
    out.push({ chip, target: target.length > MAX_TARGET ? "" : target });
    if (out.length === MAX_TAPS) break;
  }
  return out;
}

// ------------------------------------------------------------------ the sentences the taps write

/** N the child's name, T the target. The second of each pair is used when the teacher picked a target. */
const DID: Record<string, { en: [string, string]; vi: [string, string] }> = {
  full_sentences: { en: ["N spoke in full sentences today.", "N spoke in full sentences today, using “T”."], vi: ["Hôm nay N nói được câu đầy đủ.", "Hôm nay N nói được câu đầy đủ, có dùng “T”."] },
  answered_alone: { en: ["N answered without help today.", "N answered without help today, using “T”."], vi: ["Hôm nay N tự trả lời, không cần gợi ý.", "Hôm nay N tự trả lời, không cần gợi ý, có dùng “T”."] },
  asked_question: { en: ["N asked a question in English today.", "N asked a question in English today, using “T”."], vi: ["Hôm nay N đặt được câu hỏi bằng tiếng Anh.", "Hôm nay N đặt được câu hỏi bằng tiếng Anh, có dùng “T”."] },
  read_aloud: { en: ["N read aloud clearly today.", "N read “T” aloud clearly today."], vi: ["Hôm nay N đọc to và rõ ràng.", "Hôm nay N đọc “T” to và rõ ràng."] },
  wrote_alone: { en: ["N wrote without copying today.", "N wrote without copying today, using “T”."], vi: ["Hôm nay N tự viết, không chép lại.", "Hôm nay N tự viết, không chép lại, có dùng “T”."] },
  used_new_words: { en: ["N remembered new words and used them today.", "N remembered “T” and used it today."], vi: ["Hôm nay N nhớ và dùng được từ mới.", "Hôm nay N nhớ và dùng được “T”."] },
  helped_classmate: { en: ["N helped a classmate with the work today.", "N helped a classmate with “T” today."], vi: ["Hôm nay N giúp bạn làm bài.", "Hôm nay N giúp bạn học “T”."] },
  kept_trying: { en: ["N kept trying today until the answer was right.", "N kept trying with “T” today until it was right."], vi: ["Hôm nay N cố gắng đến khi làm đúng.", "Hôm nay N cố gắng với “T” đến khi làm đúng."] },
};
const NEXT: Record<string, { en: [string, string]; vi: [string, string] }> = {
  next_speaking: { en: ["Say a full sentence each time, not one word.", "Say a full sentence each time, using “T”."], vi: ["Mỗi lần trả lời, nói cả câu thay vì một từ.", "Mỗi lần trả lời, nói cả câu, có dùng “T”."] },
  next_reading: { en: ["Read a short text aloud without stopping.", "Read “T” aloud without stopping."], vi: ["Đọc to một đoạn ngắn không ngắt quãng.", "Đọc to “T” không ngắt quãng."] },
  next_writing: { en: ["Write two sentences without copying.", "Write two sentences without copying, using “T”."], vi: ["Tự viết hai câu, không chép lại.", "Tự viết hai câu, không chép lại, có dùng “T”."] },
  next_words: { en: ["Remember the new words and use them in a sentence.", "Remember “T” and use it in a sentence."], vi: ["Nhớ các từ mới và dùng trong câu.", "Nhớ “T” và dùng trong câu."] },
};
const HOME: Partial<Record<Skill, { en: [string, string]; vi: [string, string] }>> = {
  speaking: { en: ["Two minutes at home: ask N one question in English and wait for a full sentence.", "Two minutes at home: ask N to say two sentences with “T”."], vi: ["Hai phút ở nhà: hỏi N một câu tiếng Anh và chờ N trả lời cả câu.", "Hai phút ở nhà: nhờ N nói hai câu có “T”."] },
  reading: { en: ["Two minutes at home: listen to N read one page aloud.", "Two minutes at home: listen to N read “T” aloud."], vi: ["Hai phút ở nhà: nghe N đọc to một trang.", "Hai phút ở nhà: nghe N đọc to “T”."] },
  writing: { en: ["Two minutes at home: ask N to write two sentences about today.", "Two minutes at home: ask N to write two sentences with “T”."], vi: ["Hai phút ở nhà: nhờ N viết hai câu về ngày hôm nay.", "Hai phút ở nhà: nhờ N viết hai câu có “T”."] },
  words: { en: ["Two minutes at home: ask N to teach you three new words.", "Two minutes at home: ask N to teach you “T” and use it in a sentence."], vi: ["Hai phút ở nhà: nhờ N dạy lại ba từ mới.", "Hai phút ở nhà: nhờ N dạy lại “T” và đặt một câu."] },
};
const SKILL: Record<Skill, [string, string]> = {
  speaking: ["Speaking", "Nói"], reading: ["Reading", "Đọc"], writing: ["Writing", "Viết"], words: ["New words", "Từ mới"], effort: ["", ""], goal: ["", ""],
};
/** One pass, so a name or a target that holds a capital N or T is copied as it is. */
const say = (p: [string, string], name: string, target: string) =>
  p[target ? 1 : 0].replace(/(?<![\p{L}])[NT](?![\p{L}])/gu, (m) => (m === "N" ? name : target));
const dayMonth = (iso: string) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso); return m ? `${Number(m[2])}/${Number(m[1])}` : ""; };
const away = (a: string) => /^(absent|excused)$/i.test(a);

/** Against the child's own past only, and only from taps: a goal reached, a next step now done, or three lessons running. */
function progressOf(name: string, taps: Tap[], ctx: TapContext): [string, string] {
  if (taps.some((t) => t.chip === "goal_met") && ctx.last_focus.trim()) {
    return [`${name} reached last lesson's goal: “${ctx.last_focus.trim()}”`,
      ctx.last_focus_vi.trim() ? `${name} đã đạt mục tiêu của buổi trước: “${ctx.last_focus_vi.trim()}”` : ""];
  }
  const did = taps.map((t) => chipOf(t.chip)!).filter((c) => c.kind === "did");
  for (const c of did) {
    if (!SKILL[c.skill][0]) continue;
    // The newest earlier lesson that says anything about this skill: only a "next" there makes today a step forward.
    const before = ctx.history.find((h) => h.taps.some((t) => chipOf(t.chip)?.skill === c.skill));
    const on = before && dayMonth(before.date);
    if (on && before.taps.some((t) => { const x = chipOf(t.chip); return x?.kind === "next" && x.skill === c.skill; })) {
      return [`${SKILL[c.skill][0]} was ${name}'s next step on ${on}, and today ${name} did it.`, `${SKILL[c.skill][1]} là mục tiêu của ${name} ngày ${on}, và hôm nay ${name} đã làm được.`];
    }
  }
  for (const c of did) {
    let n = 1;
    while (ctx.history[n - 1]?.taps.some((t) => t.chip === c.code)) n++;
    if (n >= 3) return [`${n} lessons in a row for ${name}: ${c.label.toLowerCase().replace("english", "English")}.`, `${n} buổi liên tiếp của ${name}: ${c.label_vi.toLowerCase().replace("tiếng anh", "tiếng Anh")}.`];
  }
  return ["", ""];
}

/** The part with the teacher's taps in it. `auto`: what the app wrote from the child's words and work. */
export function composePart(auto: PartText, name: string, tapped: unknown, ctx: TapContext): PartText {
  if (away(ctx.attendance)) return emptyPart();
  const taps = cleanTaps(tapped), out = { ...auto };
  if (!taps.length || !name.trim()) return out;
  const did = taps.filter((t) => chipOf(t.chip)!.kind === "did"), next = taps.find((t) => chipOf(t.chip)!.kind === "next");
  const join = (xs: string[]) => xs.filter(Boolean).join(" ");
  if (did.length) {
    out.highlight = join([...did.map((t) => say(DID[t.chip].en, name, t.target)), auto.highlight]);
    // Both languages say the same, or the English stands alone.
    out.highlight_vi = auto.highlight && !auto.highlight_vi ? "" : join([...did.map((t) => say(DID[t.chip].vi, name, t.target)), auto.highlight_vi]);
  }
  const [progress, progressVi] = progressOf(name, taps, ctx);
  if (progress) { out.progress = progress; out.progress_vi = progressVi; }
  if (next) { out.focus_next = say(NEXT[next.chip].en, name, next.target); out.focus_next_vi = say(NEXT[next.chip].vi, name, next.target); }
  const practise = next ?? did.find((t) => HOME[chipOf(t.chip)!.skill]);
  const home = practise && HOME[chipOf(practise.chip)!.skill];
  if (home) { out.home = say(home.en, name, practise.target); out.home_vi = say(home.vi, name, practise.target); }
  return out;
}

const PAIRS = [["highlight", "highlight_vi"], ["progress", "progress_vi"], ["focus_next", "focus_next_vi"], ["home", "home_vi"]] as const;
/** The taps changed on the page. A line the teacher typed over (in either language) stays as typed. */
export function retap(now: PartText, auto: PartText, name: string, before: unknown, after: unknown, ctx: TapContext, ctxNow: TapContext = ctx): PartText {
  const was = composePart(auto, name, before, ctx), will = composePart(auto, name, after, ctxNow), out = { ...now };
  for (const [en, vi] of PAIRS) if (now[en] === was[en] && now[vi] === was[vi]) { out[en] = will[en]; out[vi] = will[vi]; }
  return out;
}

/** One child of the draft with these taps in place of the ones it has, and the register as it stands now. Same taps and
 * register: the same child. A draft from before the taps takes its own text as what the app wrote. */
export function tapStudent<S extends Partial<PartText> & { attendance: string; taps?: Tap[]; auto?: PartText | null; tap_context?: TapContext | null }>(s: S, name: string, after: unknown): S {
  const now = emptyPart();
  for (const pair of PAIRS) for (const k of pair) now[k] = str(s[k]);
  const auto = s.auto ?? now;
  const ctx = s.tap_context ?? { attendance: s.attendance, last_focus: "", last_focus_vi: "", history: [] };
  const ctxNow = { ...ctx, attendance: s.attendance };
  return { ...s, ...retap(now, auto, name, s.taps ?? [], after, ctx, ctxNow), auto, taps: cleanTaps(after), tap_context: ctxNow };
}

// ------------------------------------------------------------------ the check on any family text

export type Problem = "teacher_talk" | "points" | "hollow" | "orphan" | "gendered" | "no_name" | "negative";
const QUOTED = /“[^”]*”|"[^"]*"/g;
const count = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** Sentences, never cut inside a quotation. */
function sentences(text: string): string[] {
  const held: string[] = [];
  const t = text.replace(QUOTED, (q) => { held.push(q); return `\uE001${held.length - 1}\uE002${/[.!?…]["”]$/.test(q) ? "\uE003" : ""}`; });
  return t.split(/(?<=[.!?…])\s+|(?<=\uE003)\s+(?=\p{Lu})/u).map((s) => s.replace(/\uE003/g, "").replace(/\uE001(\d+)\uE002/g, (_, i) => held[Number(i)]).trim()).filter(Boolean);
}
const HOLLOW = /\b(took part|taking part|takes part|participat\w+|attended|was (present|active|here)|joined (in|the (class|lesson))|worked hard|paid attention|had fun)\b/i;
/** Praise that says nothing, with a quotation or without one. */
const PRAISE = /\b(did (a )?(very |really )?(good|great|well|nice|excellent)( (job|work))?|(good|great|nice|excellent) (job|work)|tried (his|her|their) best)\b/i;
const HOLLOW_VI = /(tham gia (tích cực|buổi học|lớp)|học tốt|làm tốt lắm|rất giỏi|chăm ngoan|tích cực)/i;
const POINTS = /\b(points|\p{N}+ points?|stars?\b.{0,20}\b(today|lesson|for)|earn(s|ed|ing)?)\b|[-−]\s?\p{N}+\s*(points?|điểm)/iu;
const POINTS_VI = /(được|cộng|trừ|đạt|nhận)\s+[-−]?[\p{N}.]+\s+(điểm|sao)/iu;
const ORPHAN = /^(then|later|also|after that|afterwards|next(?! step)|finally|again|he|she|they|it|this|that|sau đó|rồi|tiếp theo|ngoài ra)\b/iu;
const GENDERED = /\b(he|she|his|her|hers|him|himself|herself)\b/i;
const GENDERED_VI = /(anh ấy|cô ấy|cậu ấy|chị ấy|cô bé|cậu bé|bé trai|bé gái)/i;
const NEGATIVE = /\b(behind (on|with|in)|lazy|naughty|careless|bad|badly|poor|poorly|failed|fails|refused|weak|(did not|didn't|could not|couldn't|would not|wouldn't|does not|doesn't|cannot|can't|never) (listen|try|finish|do|answer|know|understand|speak|read|write|work|want|pay|bring|complete|behave|sit))\b/i;

/** What is wrong with a family's text about one child. Empty: nothing found. A name check is for the highlight only. */
export function familyTextProblems(en: string, vi: string, name: string, field: "highlight" | "other" = "highlight"): Problem[] {
  const out = new Set<Problem>();
  const fix = (s: string) => s.replace(/[’‘]/g, "'");
  const list = sentences(fix(str(en)));
  for (const s of list) {
    const quotes = s.match(QUOTED) ?? [], longest = Math.max(0, ...quotes.map(count));
    const bare = s.replace(QUOTED, " ");
    if (/\bteachers?\b/i.test(bare) && longest < 3) out.add("teacher_talk");
    if (POINTS.test(bare)) out.add("points");
    if (PRAISE.test(bare) || (HOLLOW.test(bare) && !quotes.length && count(s) <= 14)) out.add("hollow");
    if (ORPHAN.test(bare.trim()) || (name && fix(bare).includes(`${fix(name)} also `))) out.add("orphan");
    if (GENDERED.test(bare)) out.add("gendered");
    if (field === "highlight" && NEGATIVE.test(bare)) out.add("negative");
  }
  for (const s of sentences(str(vi))) {
    const quotes = s.match(QUOTED) ?? [], bare = s.replace(QUOTED, " ");
    if (POINTS_VI.test(bare)) out.add("points");
    if (HOLLOW_VI.test(bare) && !quotes.length && count(s) <= 18) out.add("hollow");
    if (GENDERED_VI.test(bare)) out.add("gendered");
  }
  if (field === "highlight" && list.length && name && !fix(en).includes(fix(name))) out.add("no_name");
  return [...out];
}

export interface PartCheck { student_id: string; nothing: boolean; problems: Problem[] }
/** Said before approving, never in the way of it: the children with nothing of their own, and text a family should not read. */
export function checkBeforeApproval(students: (Partial<PartText> & { student_id: string; attendance: string })[], excluded: string[],
  comments: Record<string, string>, names: Record<string, string>): PartCheck[] {
  const out: PartCheck[] = [];
  for (const s of students) {
    if (excluded.includes(s.student_id) || away(s.attendance)) continue;
    const name = names[s.student_id] ?? "";
    const own = str(s.highlight).trim();
    const problems = own ? familyTextProblems(own, str(s.highlight_vi), name) : [];
    for (const [en, vi] of PAIRS.slice(1)) for (const p of familyTextProblems(str(s[en]), str(s[vi]), name, "other")) if (!problems.includes(p)) problems.push(p);
    const empty = !own || problems.some((p) => p === "teacher_talk" || p === "hollow" || p === "points");
    const nothing = empty && !str(s.progress).trim() && !str(comments[s.student_id]).trim();
    if (nothing || problems.length) out.push({ student_id: s.student_id, nothing, problems });
  }
  return out;
}
