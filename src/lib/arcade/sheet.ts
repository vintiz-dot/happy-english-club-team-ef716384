/**
 * The arcade: the teacher's spreadsheet, read into questions (owner, 11 Dec 2026: "the teacher uploads a
 * spreadsheet containing the questions ... include the template for teachers to download ... the games must have
 * correct answers for suitable questions ... and explanation to answers").
 *
 * Three ways in, one way out:
 *   - an .xlsx file (Excel, or Google Sheets > Download): `readXlsx` opens it with the jszip the app already has
 *     and reads the cells itself, so no new library is shipped;
 *   - text pasted from a sheet (tabs) or a .csv file: `readText`;
 *   - rows typed in the page: already `string[][]`.
 * All three end in `readRows`, which returns the questions AND every problem in plain words with its row number,
 * so a teacher can fix the sheet without asking anyone. A row with a problem is left out; the rest still play.
 *
 * The first row that names a "Question" column is the header; columns are found by NAME, in any order, so a
 * teacher may delete the columns they do not use. A row in (brackets) is a note and is skipped (the template's
 * row 2 is one).
 *
 * Pure apart from jszip (loaded only when a file is read), so the suite runs it in node.
 */
import { SKILL_LABEL, type AnswerBy, type QType, type Question, type Skill } from "./types";

export interface RowProblem {
  /** the row number as the teacher's sheet shows it (1 = the first row) */
  row: number;
  /** what is wrong and how to fix it, in plain words */
  message: string;
  /** true when the row was still read (a warning); false when it was left out */
  kept: boolean;
}

export interface SheetResult {
  questions: Question[];
  problems: RowProblem[];
  /** rows that looked like questions (kept or not) */
  rows: number;
}

export const MAX_QUESTIONS = 300;

/** A question with a right answer needs its explanation; an open talk and an act-it-out have nothing to explain. */
export const needsExplain = (type: QType) => type !== "talk" && type !== "act";
/** How many questions of a saved set have no explanation (sets saved before it was required), for the teacher's list. */
export function withoutExplanation(questions: Pick<Question, "type" | "explain">[]): number {
  return questions.filter((q) => needsExplain(q.type) && !String(q.explain ?? "").trim()).length;
}
const MAX_TEXT = 400;

const clean = (v: unknown) => String(v ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
const key = (v: unknown) => clean(v).toLowerCase().replace(/[^a-z]/g, "");
const fold = (v: string) => v.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

type Col = "q" | "type" | "answer" | "accept" | "a" | "b" | "c" | "d" | "explain" | "picture" | "level" | "seconds" | "keywords" | "by" | "skill" | "trap" | "trapWhy";

const HEADERS: Record<string, Col> = {
  question: "q", questions: "q", prompt: "q",
  type: "type", questiontype: "type", kind: "type",
  correctanswer: "answer", answer: "answer", rightanswer: "answer",
  otherrightanswers: "accept", otheranswers: "accept", alsoright: "accept", otherrightanswer: "accept",
  optiona: "a", optionb: "b", optionc: "c", optiond: "d", a: "a", b: "b", c: "c", d: "d",
  explanation: "explain", explain: "explain", why: "explain",
  picturelink: "picture", picture: "picture", image: "picture", imagelink: "picture",
  level: "level", difficulty: "level",
  seconds: "seconds", time: "seconds", timer: "seconds",
  keywords: "keywords", keyword: "keywords",
  answerby: "by", answeredby: "by", howtoanswer: "by",
  skill: "skill", skills: "skill", focus: "skill",
  trapanswer: "trap", trap: "trap", temptingwronganswer: "trap", wronganswer: "trap",
  whythetrapiswrong: "trapWhy", whytrapiswrong: "trapWhy", trapexplanation: "trapWhy", whywrong: "trapWhy",
};

const SKILLS: Record<string, Skill> = {
  concept: "concept", concepts: "concept", idea: "concept", meaning: "concept",
  grammar: "grammar",
  sentencestructure: "structure", structure: "structure", wordorder: "structure", sentence: "structure",
  vocabulary: "vocabulary", vocab: "vocabulary", words: "vocabulary", word: "vocabulary",
};

const TYPES: Record<string, QType> = {
  sayit: "say", say: "say", speak: "say", question: "say", "": "say",
  choose: "choose", choice: "choose", multiplechoice: "choose", mcq: "choose",
  fixit: "fix", fix: "fix", correctit: "fix",
  readaloud: "read", read: "read", readit: "read",
  talk: "talk", opentalk: "talk", speakfreely: "talk",
  putinorder: "order", order: "order", unscramble: "order", wordorder: "order",
  actitout: "act", act: "act", actit: "act", mime: "act",
};

const BYS: Record<string, AnswerBy> = {
  say: "say", sayit: "say", speak: "say", voice: "say",
  tap: "tap", click: "tap", touch: "tap",
  type: "type", typing: "type", write: "type", keyboard: "type",
  build: "build", drag: "build", order: "build", tiles: "build",
};

/** The ways each type can be answered; the first is its usual way. */
export const WAYS: Record<QType, AnswerBy[]> = {
  say: ["say", "tap", "type", "build"],
  choose: ["tap", "say"],
  fix: ["say", "type", "build", "tap"],
  read: ["say"],
  talk: ["say"],
  order: ["build", "say", "type"],
  act: ["say"],
};

/** A picture is an https link, or one of the app's own photos (the sample sets use those). */
export const PICTURE = /^(https:\/\/[^\s]+|\/deck-photos\/[\w.-]+)$/i;

const list = (v: string) => v.split(/[;\n]/).map(clean).filter(Boolean);

/** The option a "choose" question's answer points at: the option itself, or the one that fills the gap. */
export function rightOption(q: Pick<Question, "q" | "answer" | "options">): string | null {
  const want = fold(q.answer);
  if (!want) return null;
  const same = q.options.find((o) => fold(o) === want);
  if (same) return same;
  if (/_{2,}/.test(q.q)) {
    const filled = q.options.filter((o) => fold(q.q.replace(/_{2,}/g, ` ${o} `)) === want);
    if (filled.length === 1) return filled[0];
  }
  // a whole-sentence answer that holds exactly one of the options as whole words
  const inside = q.options.filter((o) => (" " + want + " ").includes(" " + fold(o) + " "));
  return inside.length === 1 ? inside[0] : null;
}

/** Rows of cells (the header row included) into questions, with every problem said in plain words. */
export function readRows(rows: string[][]): SheetResult {
  const problems: RowProblem[] = [];
  const questions: Question[] = [];
  let head = -1;
  let cols: Partial<Record<Col, number>> = {};
  for (let r = 0; r < Math.min(rows.length, 15) && head < 0; r++) {
    const found: Partial<Record<Col, number>> = {};
    (rows[r] ?? []).forEach((cell, i) => { const c = HEADERS[key(cell)]; if (c && found[c] === undefined) found[c] = i; });
    if (found.q !== undefined && (found.answer !== undefined || found.type !== undefined)) { head = r; cols = found; }
  }
  if (head < 0) {
    return {
      questions, rows: 0,
      problems: [{ row: 1, kept: false, message: "I could not find the header row. The sheet needs a row with the column names Question and Correct answer (download the template to see them)." }],
    };
  }
  const cell = (row: string[], c: Col) => (cols[c] === undefined ? "" : clean(row[cols[c]!]));
  let seen = 0;
  const dup = new Map<string, number>();
  for (let r = head + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const n = r + 1;
    const q = cell(row, "q");
    const answer = cell(row, "answer");
    if (!q && !answer && row.every((c) => !clean(c))) continue;
    if (/^\(.*\)$/.test(q) || (!q && /^\(.*\)$/.test(answer))) continue; // a note row
    seen++;
    const bad = (message: string) => problems.push({ row: n, message, kept: false });
    const warn = (message: string) => problems.push({ row: n, message, kept: true });

    const typeKey = key(cell(row, "type"));
    const type = TYPES[typeKey];
    if (!type) { bad(`Type "${cell(row, "type")}" is not one I know. Use Say it, Choose, Fix it, Read aloud, Talk, Put in order or Act it out.`); continue; }
    if (!q && type !== "order" && type !== "read") { bad("The Question box is empty."); continue; }
    if (q.length > MAX_TEXT || answer.length > MAX_TEXT) { bad(`The question or its answer is longer than ${MAX_TEXT} letters. Shorten it so it fits the screen.`); continue; }

    const options = (["a", "b", "c", "d"] as Col[]).map((c) => cell(row, c)).filter(Boolean);
    let ans = answer;
    if (type === "read" && !ans) ans = q;
    if (type !== "talk" && type !== "act" && !ans) { bad(`The Correct answer box is empty. Every ${type === "choose" ? "Choose" : type === "fix" ? "Fix it" : type === "order" ? "Put in order" : "Say it"} question needs its right answer.`); continue; }

    if (type === "choose") {
      if (options.length < 2) { bad("A Choose question needs at least Option A and Option B."); continue; }
      if (new Set(options.map(fold)).size !== options.length) { bad("Two of the options are the same."); continue; }
      if (!rightOption({ q, answer: ans, options })) { bad(`The correct answer "${ans}" is not one of the options. Make it the same as one option (or the whole sentence with that option in it).`); continue; }
    }
    if (type === "fix" && fold(q) === fold(ans)) { bad("The sentence to fix and its correct answer are the same. Put the sentence WITH the mistake in Question."); continue; }
    if (type === "order" && fold(ans).split(" ").length < 3) { bad("Put in order needs a sentence of three words or more in Correct answer."); continue; }

    let by: AnswerBy | null = null;
    const byText = cell(row, "by");
    if (byText) {
      const b = BYS[key(byText)];
      if (!b) warn(`Answer by "${byText}" is not one I know (Say, Tap, Type or Build), so this question is answered its usual way.`);
      else if (!WAYS[type].includes(b)) warn(`A ${typeName(type)} question cannot be answered by ${b === "say" ? "saying" : b === "tap" ? "tapping" : b === "type" ? "typing" : "building"}, so it is answered its usual way.`);
      else if (b === "build" && fold(ans).split(" ").length < 3) warn("Build needs an answer of three words or more, so this question is answered its usual way.");
      else by = b;
    }

    let level: 1 | 2 | 3 = 2;
    const lv = cell(row, "level");
    if (lv) {
      const k = key(lv);
      const num = Number(lv);
      if (num === 1 || num === 2 || num === 3) level = num;
      else if (k === "easy") level = 1; else if (k === "medium") level = 2; else if (k === "hard") level = 3;
      else warn(`Level "${lv}" is not 1, 2 or 3, so I used 2.`);
    }

    let seconds: number | null = null;
    const sec = cell(row, "seconds");
    if (sec) {
      const num = Number(sec.replace(/s(ec(onds?)?)?$/i, "").trim());
      if (Number.isFinite(num) && num >= 3 && num <= 180) seconds = Math.round(num);
      else warn(`Seconds "${sec}" is not a number from 3 to 180, so the class's usual time is used.`);
    }

    let picture = cell(row, "picture");
    if (picture && !PICTURE.test(picture)) {
      warn("The picture link does not start with https://, so the question is shown without its picture.");
      picture = "";
    }

    const explain = cell(row, "explain");
    if (explain.length > 600) { bad("The explanation is longer than 600 letters. Two short sentences are best."); continue; }

    // The explanation is what teaches after the answer (the research review's Phase 1, owner, 11 Dec 2026: the
    // card with the answer and why is a rule, not an extra): a question with a right answer is not read without one.
    if (needsExplain(type)) {
      if (!explain) { bad("This question has no explanation. Add a short one in the Explanation column, about 15 words with an example: it is what the children read after the answer."); continue; }
      if (fold(explain) === fold(ans)) warn("The explanation only repeats the answer. Say why it is right, with an example.");
      else if (explain.split(" ").length > 30) warn("The explanation is long. About 15 words, with an example, is read in the five seconds it is on screen.");
    } else if (explain.split(" ").length > 30) warn("The explanation is long. About 15 words, with an example, is read in the five seconds it is on screen.");

    const sig = `${type}|${fold(q)}|${fold(ans)}`;
    if (dup.has(sig)) { bad(`This is the same question as row ${dup.get(sig)}.`); continue; }
    dup.set(sig, n);

    // The three optional columns: a mistake in one never loses the question, it only leaves that cell out.
    const extra: Pick<Question, "skill" | "trap" | "trapWhy"> = {};
    const sk = cell(row, "skill");
    if (sk) {
      const found = SKILLS[key(sk)];
      if (found) extra.skill = found;
      else warn(`Skill "${sk}" is not Concept, Grammar, Sentence structure or Vocabulary, so it was left empty.`);
    }
    const trap = cell(row, "trap");
    if (trap) {
      if (ans && [ans, ...list(cell(row, "accept"))].some((r) => fold(r) === fold(trap))) warn("The trap answer is the same as a right answer, so it was left out.");
      else {
        extra.trap = trap.slice(0, MAX_TEXT);
        const why = cell(row, "trapWhy");
        if (why) extra.trapWhy = why.slice(0, 600);
      }
    } else if (cell(row, "trapWhy")) warn("\"Why the trap is wrong\" has no trap answer beside it, so it was left out.");

    if (questions.length >= MAX_QUESTIONS) { bad(`A set holds ${MAX_QUESTIONS} questions at most. This row and the ones after it were left out.`); break; }
    questions.push({
      id: `q${questions.length + 1}`, q: q || (type === "order" ? "Put the words in order." : ans), type, answer: type === "talk" ? "" : ans,
      accept: list(cell(row, "accept")), options: type === "choose" || options.length >= 2 ? options : [], explain, picture, level, seconds,
      keywords: list(cell(row, "keywords").replace(/,/g, ";")), by, ...extra,
    });
  }
  if (!questions.length && !problems.length) problems.push({ row: head + 2, kept: false, message: "There are no questions under the header row yet." });
  return { questions, problems, rows: seen };
}

const typeName = (t: QType) => ({ say: "Say it", choose: "Choose", fix: "Fix it", read: "Read aloud", talk: "Talk", order: "Put in order", act: "Act it out" })[t];

// ------------------------------------------------------------------ pasted text and .csv

/** Text copied from a sheet (tabs between cells) or a .csv / .tsv file into rows of cells. */
export function textRows(text: string): string[][] {
  const src = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const first = src.split("\n", 1)[0] ?? "";
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export const readText = (text: string): SheetResult => readRows(textRows(text));

// ------------------------------------------------------------------ .xlsx

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m);
/** The text of every <t> in a piece of sheet XML, phonetic guides left out. */
const texts = (xml: string) => {
  let out = "";
  const body = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  for (const m of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) out += unxml(m[1]);
  return out;
};
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/[^A-Z]/gi, "").toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** The cells of one worksheet's XML. Pure, so the suite can hand it XML it wrote itself. */
export function sheetXmlRows(sheetXml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rm of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rAttr = Number(rm[1].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1);
    const row: string[] = [];
    let next = 0;
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const ref = attrs.match(/\br="([A-Z]+)\d+"/i)?.[1];
      const at = ref ? colIndex(ref) : next;
      next = at + 1;
      const t = attrs.match(/\bt="([^"]+)"/)?.[1] ?? "n";
      const inner = cm[2] ?? "";
      const v = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
      let value = "";
      if (t === "s") value = shared[Number(v)] ?? "";
      else if (t === "inlineStr") value = texts(inner);
      else if (t === "b") value = v === "1" ? "TRUE" : "FALSE";
      else if (v !== undefined) {
        value = unxml(v);
        if (t === "n" && /^-?\d+\.\d{6,}$/.test(value)) value = String(Number(Number(value).toFixed(6)));
      }
      row[at] = value;
    }
    for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = "";
    rows[rAttr - 1] = row;
  }
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
  return rows;
}

export function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) out.push(texts(m[1] ?? ""));
  return out;
}

/** An .xlsx file's "Questions" sheet (or its first sheet) as rows of cells. */
export async function xlsxRows(file: ArrayBuffer | Uint8Array | Blob): Promise<string[][]> {
  const { default: JSZip } = await import("jszip");
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("This file is not an Excel workbook (.xlsx). In Google Sheets choose File > Download > Microsoft Excel, or paste the rows instead.");
  }
  const read = async (path: string) => (await zip.file(path)?.async("string")) ?? "";
  const book = await read("xl/workbook.xml");
  if (!book) throw new Error("This file is not an Excel workbook (.xlsx). Old .xls files need to be saved as .xlsx first.");
  const rels = await read("xl/_rels/workbook.xml.rels");
  const sheets = [...book.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => ({
    name: unxml(m[1].match(/\bname="([^"]*)"/)?.[1] ?? ""),
    rid: m[1].match(/\br:id="([^"]*)"/)?.[1] ?? "",
  }));
  const pick = sheets.find((s) => key(s.name) === "questions") ?? sheets[0];
  let target = "worksheets/sheet1.xml";
  if (pick) {
    const rel = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].find((m) => m[1].match(/\bId="([^"]*)"/)?.[1] === pick.rid);
    target = rel?.[1].match(/\bTarget="([^"]*)"/)?.[1] ?? target;
  }
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  const xml = await read(path);
  if (!xml) throw new Error("I could not open the first sheet of this workbook.");
  return sheetXmlRows(xml, sharedStrings(await read("xl/sharedStrings.xml")));
}

export const readXlsx = async (file: ArrayBuffer | Uint8Array | Blob): Promise<SheetResult> => readRows(await xlsxRows(file));

// ------------------------------------------------------------------ back to rows (the editor, the download)

export const COLUMNS = ["Question", "Type", "Correct answer", "Other right answers", "Option A", "Option B", "Option C", "Option D", "Explanation", "Picture link", "Level", "Seconds", "Key words", "Answer by", "Skill", "Trap answer", "Why the trap is wrong"] as const;

/** Questions as the template's rows, header first: what "Copy as a sheet" gives the teacher back. */
export function toRows(questions: Question[]): string[][] {
  const by = { say: "Say", tap: "Tap", type: "Type", build: "Build" } as const;
  return [
    [...COLUMNS],
    ...questions.map((q) => [
      q.q, typeName(q.type), q.answer, q.accept.join("; "), q.options[0] ?? "", q.options[1] ?? "", q.options[2] ?? "", q.options[3] ?? "",
      q.explain, q.picture, String(q.level), q.seconds == null ? "" : String(q.seconds), q.keywords.join("; "), q.by ? by[q.by] : "",
      q.skill ? SKILL_LABEL[q.skill] : "", q.trap ?? "", q.trapWhy ?? "",
    ]),
  ];
}

export const toTsv = (questions: Question[]) => toRows(questions).map((r) => r.map((c) => c.replace(/[\t\n]+/g, " ")).join("\t")).join("\n");

/** What the database gives back, made safe: anything that is not a question is dropped. */
export function parseQuestions(v: unknown): Question[] {
  if (!Array.isArray(v)) return [];
  const out: Question[] = [];
  const s = (x: unknown) => (typeof x === "string" ? x : "");
  const arr = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
  const skills: unknown[] = ["concept", "grammar", "structure", "vocabulary"];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const type = (["say", "choose", "fix", "read", "talk", "order", "act"] as QType[]).find((t) => t === o.type);
    if (!type || !s(o.q)) continue;
    const by = (["say", "tap", "type", "build"] as AnswerBy[]).find((b) => b === o.by) ?? null;
    const level = o.level === 1 || o.level === 3 ? o.level : 2;
    out.push({
      id: s(o.id) || `q${out.length + 1}`, q: s(o.q), type, answer: s(o.answer), accept: arr(o.accept), options: arr(o.options), explain: s(o.explain),
      picture: PICTURE.test(s(o.picture)) ? s(o.picture) : "", level, seconds: typeof o.seconds === "number" && o.seconds >= 3 && o.seconds <= 180 ? o.seconds : null,
      keywords: arr(o.keywords), by,
      ...(skills.includes(o.skill as Skill) ? { skill: o.skill as Skill } : {}),
      ...(s(o.trap) ? { trap: s(o.trap).slice(0, MAX_TEXT), ...(s(o.trapWhy) ? { trapWhy: s(o.trapWhy).slice(0, 600) } : {}) } : {}),
    });
  }
  return out;
}
