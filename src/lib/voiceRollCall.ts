/**
 * Voice roll call (owner, 30 Nov 2026): each child's voiceprint from a short activity in class, so the lesson monitor
 * can name them from the first lesson. Method and numbers: docs/VOICE_ROLL_CALL.md.
 *
 * The teacher runs it during a recorded lesson with the Lark mics on: one child at a time, at their own numbered Lark
 * mic, READS a card (about 30 s) and TALKS about pictures (about 45 s) while the teacher stands two big steps back
 * and stays quiet. The screen writes the same lesson_speaker_marks rows as "Who's speaking", with roll_call_part
 * 'read' / 'talk' (20261130210000); the lesson monitor turns them into one voice group per child, which teaches the
 * child's voiceprint only when the teacher confirms it on the lesson report. A tap alone never teaches.
 *
 * This file decides everything the screens show: which state a child's print is in (one rule), which card a child
 * gets, who goes first, and what each engine refusal means for a teacher. Pure: no imports.
 *
 * The daily reading (owner, 1 Dec 2026): every lesson each child reads a short script (about 25 s) at their own Lark
 * mic, roll_call_part 'script' with its script_id (20261201170000). A child's first 2 readings wait for the teacher;
 * after that a reading that is one clear voice, like that child's print and like no one else's, teaches by itself
 * (lesson_monitor_voice_reading_trust). Anything doubtful waits, with a reason the report words below.
 */

// ---------------------------------------------------------------- 1. how good a child's print is

/** The numbers behind the states (docs/VOICE_ROLL_CALL.md says why). */
export const PRINT_RULES = {
  /** The engine compares a child once this much confirmed voice is on file (voice.SETTINGS enrol_min_s); the
   * published snapshot's own figure wins when it carries one. */
  compareFromS: 20,
  /** Ready: this much confirmed voice from at least `readyLessons` lessons (children vary day to day). */
  readyS: 45,
  readyLessons: 2,
  /** Children's voices change within a school year: a print whose newest sample is older than this is renewed. */
  renewAfterDays: 120,
} as const;

export type PrintState = "no_consent" | "withdrawn" | "unknown" | "none" | "some" | "usable" | "ready" | "renew";

export interface PrintFigures {
  consent: string | null;          // 'granted' | 'withdrawn' | null (no record)
  seconds: number | null;          // confirmed voice on file (the shown model's), as last published
  lessons: number | null;          // how many lessons it comes from (null: the job does not report it yet)
  newest: string | null;           // YYYY-MM-DD of the newest sample's lesson (null: not reported)
  publishedAt: string | null;      // when the lesson monitor last published; null = never
  minS?: number | null;            // the snapshot's enrol_min_s
}

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/** The one rule for a child's voiceprint. `today` is YYYY-MM-DD (Hanoi). */
export function printState(f: PrintFigures, today: string): PrintState {
  if (f.consent === "withdrawn") return "withdrawn";
  if (f.consent !== "granted") return "no_consent";
  if (!f.publishedAt) return "unknown";
  const s = f.seconds ?? 0;
  const min = typeof f.minS === "number" && f.minS > 0 ? f.minS : PRINT_RULES.compareFromS;
  if (s <= 0) return "none";
  if (s < min) return "some";
  if (f.newest && /^\d{4}-\d{2}-\d{2}$/.test(f.newest) && daysBetween(f.newest, today) > PRINT_RULES.renewAfterDays) return "renew";
  if (s >= PRINT_RULES.readyS && (f.lessons ?? 0) >= PRINT_RULES.readyLessons) return "ready";
  return "usable";
}

export const PRINT_WORDS: Record<PrintState, { label: string; tone: "success" | "warn" | "neutral"; say: string }> = {
  no_consent: { label: "No voiceprint consent", tone: "neutral", say: "Their family has not agreed to a voiceprint, so they are not enrolled." },
  withdrawn: { label: "Consent withdrawn", tone: "neutral", say: "Their family withdrew voiceprint consent; nothing of their voice is kept." },
  unknown: { label: "Not reported yet", tone: "neutral", say: "The lesson monitor has not published its figures yet." },
  none: { label: "No voice yet", tone: "warn", say: "Nothing on file: the lesson monitor cannot name this child yet." },
  some: { label: "Some voice", tone: "warn", say: "Some voice on file, not yet enough to be compared." },
  usable: { label: "Usable", tone: "neutral", say: "Compared in every lesson. One more roll call on another day makes it reliable." },
  ready: { label: "Ready", tone: "success", say: "Enough voice from more than one lesson." },
  renew: { label: "Renew", tone: "warn", say: "Children's voices change: do a roll call again this term." },
};

/** Who should go first: needs a print most, then the rest. Lower is sooner. */
const NEED: Record<PrintState, number> = { none: 0, some: 1, unknown: 2, renew: 3, usable: 4, ready: 5, no_consent: 9, withdrawn: 9 };

export interface RosterChild extends PrintFigures {
  id: string;
  name: string;
  attendance: string | null;       // today's mark: Present / Late / Absent / Excused / null
  mic: number | null;              // 1..4 from the mic board, null when not seated
  ageYears: number | null;
}

/**
 * Can this child do the roll call today: consent granted and marked Present or Late; a child with no mark only while
 * the register is not taken (`taken`), as for the daily reading.
 */
export function canRollCall(c: RosterChild, taken = false): boolean {
  return canReadToday(c, taken);
}

/** The list order: those who can go now, neediest first, then by name; then everyone else by name. */
export function rollCallOrder(kids: RosterChild[], today: string, taken = false): RosterChild[] {
  return [...kids].sort((a, b) => {
    const ca = canRollCall(a, taken) ? 0 : 1, cb = canRollCall(b, taken) ? 0 : 1;
    if (ca !== cb) return ca - cb;
    const na = NEED[printState(a, today)], nb = NEED[printState(b, today)];
    if (ca === 0 && na !== nb) return na - nb;
    return a.name.localeCompare(b.name);
  });
}

/** How many to do in one lesson: about 75 s on the clock each, 5 minutes in all. */
export const PER_LESSON = 4;

// ---------------------------------------------------------------- 1b. the daily reading's list

/**
 * The register is taken once any child of the lesson has a mark. The page's fallback only: lesson_voice_reading_today's
 * register_taken (a mark made by a person; the hourly evidence job's marks do not count) wins when it is sent.
 */
export function registerTaken(kids: { attendance: string | null }[]): boolean {
  return kids.some((k) => k.attendance !== null && k.attendance !== "");
}

/**
 * Who reads today: consent granted and marked Present or Late. While no register is taken for the lesson, every
 * consenting child is listed (the screen says so); once it is taken, a child with no mark is not.
 */
export function canReadToday(c: RosterChild, taken: boolean): boolean {
  if (c.consent !== "granted") return false;
  if (c.attendance === "Present" || c.attendance === "Late") return true;
  return !taken && (c.attendance === null || c.attendance === "");
}

/** Why a listed child cannot read today, in words; null when they can. */
export function notTodayWords(c: RosterChild, taken: boolean): string | null {
  if (canReadToday(c, taken)) return null;
  if (c.consent === "withdrawn") return PRINT_WORDS.withdrawn.say;
  if (c.consent !== "granted") return PRINT_WORDS.no_consent.say;
  if (c.attendance === "Absent" || c.attendance === "Excused") return `${c.attendance} today.`;
  return "Not marked Present in the register.";
}

const micKey = (m: number | null) => (typeof m === "number" && m >= 1 && m <= 8 ? m : 9);

/**
 * The daily list: those who can read now, by their Lark mic on the board (1 to 4, then children not seated) and
 * then by name, so the teacher walks round the room; those who already had their turn in this lesson (`done`: a
 * reading or a roll call part) after them, in the same order; then everyone else by name.
 */
export function dailyOrder(kids: RosterChild[], taken: boolean, done: ReadonlySet<string> = new Set()): RosterChild[] {
  const rank = (k: RosterChild) => (!canReadToday(k, taken) ? 2 : done.has(k.id) ? 1 : 0);
  return [...kids].sort((a, b) => {
    const ca = rank(a), cb = rank(b);
    if (ca !== cb) return ca - cb;
    if (ca < 2 && micKey(a.mic) !== micKey(b.mic)) return micKey(a.mic) - micKey(b.mic);
    return a.name.localeCompare(b.name);
  });
}

/** A child with no print, too little, an unknown one or one to renew does the full roll call (read + talk) first. */
export function needsFullRollCall(state: PrintState): boolean {
  return state === "none" || state === "some" || state === "unknown" || state === "renew";
}

/**
 * Who reads after `currentId`: the next child down the daily list who can read today, has not read or done a roll
 * call in this lesson, and reads (not the full roll call); wraps round to the top. Null when nobody is left.
 */
export function nextReader(order: RosterChild[], currentId: string | null, doneIds: Set<string>, taken: boolean, today: string): RosterChild | null {
  const start = currentId ? order.findIndex((k) => k.id === currentId) : -1;
  for (let i = 1; i <= order.length; i++) {
    const k = order[(start + i + order.length) % order.length];
    if (!k || k.id === currentId || doneIds.has(k.id)) continue;
    if (!canReadToday(k, taken)) continue;
    if (needsFullRollCall(printState(k, today))) continue;
    return k;
  }
  return null;
}

/** The page's link for a lesson's daily reading (no new route: the roll-call page in daily mode). */
export function dailyReadingHref(sessionId: string): string {
  return `/teacher/voice-roll-call/${sessionId}?mode=daily`;
}

// ---------------------------------------------------------------- 2. the cards (the school's own text)

export type CardBand = "younger" | "older";
export type Part = "read" | "talk" | "script";

/** Seconds each part aims at (clean speech is about two thirds of it), and where the screen stops a read or talk part. */
export const PART_TARGET_S: Record<Part, number> = { read: 30, talk: 45, script: 25 };
export const PART_MAX_S = 120;

/** The lesson monitor's floor for one daily reading: clean speech (rollcall SETTINGS script_min_speech_s). */
export const READING_MIN_S = 8;
/** Readings a teacher confirms before a child's readings teach by themselves. */
export const READING_CONFIRMATIONS = 2;

/** A daily script's id as the marks table takes it (lesson_speaker_marks.script_id). */
export const SCRIPT_ID_RE = /^(picture|junior|teen)-[0-9]{2}$/;
export function isScriptId(v: unknown): v is string {
  return typeof v === "string" && SCRIPT_ID_RE.test(v);
}

/** The script bands as a teacher reads them (the band chip on the daily reading). */
export type ReadingBand = "picture" | "junior" | "teen";
export const READING_BANDS: ReadingBand[] = ["picture", "junior", "teen"];
export const READING_BAND_WORDS: Record<ReadingBand, string> = {
  picture: "Picture texts (up to grade 3)",
  junior: "Junior texts (grades 4-6)",
  teen: "Teen texts (grades 7 and up)",
};
export function isReadingBand(v: unknown): v is ReadingBand {
  return v === "picture" || v === "junior" || v === "teen";
}
/** The full roll call's card for a script band: picture texts go with the younger cards. */
export function cardBandOf(band: ReadingBand): CardBand {
  return band === "picture" ? "younger" : "older";
}

export interface ReadLine { text: string; picture?: string }
export interface Card {
  id: string;
  band: CardBand;
  read: { title: string; lines: ReadLine[] };
  talk: { title: string; pictures: string[]; questions: string[]; starters: string[] };
}

/** Grade 1-3 is about age 6-9; grade 4-7 about 9-13. A child of unknown age takes the class's band. */
export function cardBand(ageYears: number | null, fallback: CardBand = "younger"): CardBand {
  if (ageYears === null || !Number.isFinite(ageYears)) return fallback;
  return ageYears <= 9 ? "younger" : "older";
}

export const CARDS: Card[] = [
  {
    id: "y1", band: "younger",
    read: { title: "Read it out loud", lines: [
      { text: "I see a big red bus.", picture: "🚌" },
      { text: "The cat is on the bed.", picture: "🐱" },
      { text: "I like apples and bananas.", picture: "🍎" },
      { text: "My bag is blue.", picture: "🎒" },
      { text: "We can run and jump.", picture: "🏃" },
      { text: "The sun is hot today.", picture: "☀️" },
    ] },
    talk: { title: "Talk about the pictures", pictures: ["🐶", "⚽", "🌳", "🍦", "🚲", "🏠"],
      questions: ["What can you see?", "What colour is it?", "Which one do you like? Why?", "What can you do with it?"],
      starters: ["I can see a ...", "It is ...", "I like the ... because ...", "I can ..."] },
  },
  {
    id: "y2", band: "younger",
    read: { title: "Read it out loud", lines: [
      { text: "This is my little brother.", picture: "👦" },
      { text: "The fish can swim fast.", picture: "🐟" },
      { text: "I have two green pencils.", picture: "✏️" },
      { text: "The bird is in the tree.", picture: "🐦" },
      { text: "I eat rice for lunch.", picture: "🍚" },
      { text: "Look at the yellow duck!", picture: "🦆" },
    ] },
    talk: { title: "Talk about the pictures", pictures: ["🐘", "🍕", "🎈", "🚗", "🌧️", "🎂"],
      questions: ["What can you see?", "Is it big or small?", "What do you like to eat?", "What do you do on your birthday?"],
      starters: ["I can see a ...", "It is big / small.", "I like to eat ...", "On my birthday I ..."] },
  },
  {
    id: "y3", band: "younger",
    read: { title: "Read it out loud", lines: [
      { text: "My mum can sing a song.", picture: "🎵" },
      { text: "The dog has a long tail.", picture: "🐕" },
      { text: "I go to school by bike.", picture: "🚲" },
      { text: "It is cold and rainy.", picture: "🌧️" },
      { text: "Three monkeys are in the zoo.", picture: "🐒" },
      { text: "I can draw a star.", picture: "⭐" },
    ] },
    talk: { title: "Talk about the pictures", pictures: ["🦁", "🍉", "⚽", "🏊", "📚", "🎨"],
      questions: ["What can you see?", "What is your favourite animal? Why?", "What do you like to play?", "What did you do yesterday?"],
      starters: ["I can see ...", "My favourite animal is ... because ...", "I like to play ...", "Yesterday I ..."] },
  },
  {
    id: "o1", band: "older",
    read: { title: "Read it out loud", lines: [
      { text: "Every morning I wake up at six o'clock and have breakfast with my family." },
      { text: "My little sister always wants to eat the last piece of bread." },
      { text: "After school, I usually play football with my friends in the park." },
      { text: "On rainy days we stay inside and read comics or play board games." },
      { text: "I think weekends are the best part of the week." },
    ] },
    talk: { title: "Talk for 45 seconds", pictures: ["🏖️", "🎮", "🍜", "🏆"],
      questions: ["What did you do last weekend?", "What is your favourite place in Hanoi, and why?",
        "Tell me about your best friend.", "What would you like to be when you grow up? Why?"],
      starters: ["Last weekend I ...", "My favourite place is ... because ...", "My best friend is ...", "When I grow up, I would like to ..."] },
  },
  {
    id: "o2", band: "older",
    read: { title: "Read it out loud", lines: [
      { text: "Last summer my family visited a small village near the sea." },
      { text: "We swam every morning and ate fresh fish for dinner." },
      { text: "One day it rained so hard that we could not leave the house." },
      { text: "My grandfather told us stories about when he was a boy." },
      { text: "It was the most interesting holiday I have ever had." },
    ] },
    talk: { title: "Talk for 45 seconds", pictures: ["✈️", "🎬", "🐼", "🍰"],
      questions: ["Tell me about a holiday you remember.", "Which film or book would you recommend? Why?",
        "What makes a good friend?", "What is the best thing about your school?"],
      starters: ["I remember when ...", "I would recommend ... because ...", "A good friend is someone who ...", "The best thing is ..."] },
  },
  {
    id: "o3", band: "older",
    read: { title: "Read it out loud", lines: [
      { text: "Our class is planning a party for the end of the term." },
      { text: "Some students want to cook, and others want to play music." },
      { text: "Our teacher said we should vote to make a fair decision." },
      { text: "In the end, we decided to do both, because everyone likes food and songs." },
      { text: "I am going to bring some fruit and a speaker." },
    ] },
    talk: { title: "Talk for 45 seconds", pictures: ["🎉", "🎸", "🍳", "🗳️"],
      questions: ["How would you plan a class party?", "Should students have homework every day? Why or why not?",
        "Describe a problem you solved.", "City or countryside: where would you rather live?"],
      starters: ["First, I would ...", "I think ... because ...", "One time, I ...", "I would rather live in ... because ..."] },
  },
];

/** A child's card: their band, and a different card each roll call (`done` = roll calls they have done). */
export function pickCard(band: CardBand, done: number): Card {
  const cards = CARDS.filter((c) => c.band === band);
  return cards[((Math.trunc(done) % cards.length) + cards.length) % cards.length];
}

/**
 * The marks the screen writes for a part (lesson_speaker_marks; the server fills class, time and offset). A daily
 * reading also names its script (`script_id`, required by the table for that part).
 */
export function partMark(sessionId: string, childId: string, part: Part, scriptId?: string | null) {
  const m = { session_id: sessionId, kind: "student" as const, student_ids: [childId], roll_call_part: part, client_at: new Date().toISOString() };
  return part === "script" ? { ...m, script_id: isScriptId(scriptId) ? scriptId : null } : m;
}
export function stopMark(sessionId: string) {
  return { session_id: sessionId, kind: "stop" as const, student_ids: [] as string[], client_at: new Date().toISOString() };
}

// ---------------------------------------------------------------- 3. what the engine found

export type RollCallReason = "no_mic_heard" | "mic_unclear" | "too_little_speech" | "not_one_voice" | "no_audio" | "other";

/** One roll-call part as the lesson monitor recorded it (body.mics.enrol.roll_call, or the status RPC). */
export interface RollCallResult {
  childId: string;
  part: Part | null;
  outcome: "group" | "refused";
  reason: RollCallReason | null;
  seconds: number | null;          // the part's length on the clock
  cleanS: number | null;           // clean single-child speech the engine kept
  heardS: number | null;           // child speech the Lark mics heard in the part
  teacherS: number | null;         // teacher speech in the part (the lapel)
  share: number | null;            // the leading mic's share of the clearly led frames
  leadDb: number | null;           // its median lead over the next mic
  mic: string | null;              // mic1..mic4
  group: string | null;            // the voice group to confirm (G3)
  soundsLike: string | null;       // another child's id whose print this voice is clearly closer to
  date?: string | null;
  sessionId?: string | null;
  confirmed?: boolean;             // a TEACHER answered "this is the child"
  answer?: string | null;
  learned?: boolean;
  scriptId?: string | null;        // the daily reading's script (picture-03)
  kind?: string | null;            // the voice group's kind: voice | enrol | roll_call | reading
  source?: "teacher" | "auto" | null; // who answered the group: a teacher, or the lesson monitor by itself
  studentId?: string | null;       // whom the answer named
  wait?: string | null;            // why an unanswered reading waits for the teacher (a code)
  autoLearned?: boolean;           // the lesson monitor named it as this child by itself, and learned from it
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const uuid = (v: unknown): string | null => (typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null);
const REASONS: RollCallReason[] = ["no_mic_heard", "mic_unclear", "too_little_speech", "not_one_voice", "no_audio"];
/** A reason code as the database keeps it (lesson_monitor_voice_groups.wait_reason); anything else is dropped. */
const code = (v: unknown): string | null => (typeof v === "string" && /^[a-z_]{1,32}$/.test(v) ? v : null);
const sourceOf = (v: unknown): "teacher" | "auto" | null => (v === "auto" ? "auto" : v === "teacher" ? "teacher" : null);

/** One entry of body.mics.enrol.roll_call or of the status RPC's roll_calls; null when it is not one. */
export function readResult(x: unknown, childKey = "child"): RollCallResult | null {
  const e = obj(x);
  const childId = uuid(e[childKey]) ?? uuid(e.student_id);
  if (!childId) return null;
  const outcome = e.outcome === "group" ? "group" : e.outcome === "refused" ? "refused" : null;
  if (!outcome) return null;
  const r = typeof e.reason === "string" ? e.reason : null;
  const answer = typeof e.answer === "string" ? e.answer : null;
  // The status RPC (20261201170000) says who named the child with two booleans and no answered_child: "confirmed" (a
  // teacher said "this child") and "auto" (the lesson monitor named the child by itself). In a report body "auto" is
  // instead the engine's own note on a reading (a code). Before 20261201170000 nothing answered by itself: an answer
  // then was a teacher's.
  const autoFlag = e.auto === true;
  const source = sourceOf(e.source) ?? sourceOf(e.answer_source) ?? (autoFlag ? "auto" : answer ? "teacher" : null);
  const named = e.confirmed === true || autoFlag || (answer === "child" && (uuid(e.answered_child) ?? uuid(e.answered_student)) === childId);
  const studentId = uuid(e.answered_child) ?? uuid(e.answered_student) ?? (named ? childId : null);
  const autoLearned = autoFlag || (named && source === "auto");
  // The engine's own note on a reading ("auto": "teach" or why not) is a hint; the database's wait_reason wins.
  const autoNote = typeof e.auto === "string" ? code(e.auto) : null;
  const scriptId = e.script_id;
  const wait = answer ? null : code(e.wait_reason) ?? code(e.wait) ?? (autoNote && autoNote !== "teach" ? autoNote : null);
  return {
    childId,
    part: e.part === "read" || e.part === "talk" || e.part === "script" ? e.part : null,
    outcome,
    reason: outcome === "group" ? null : (REASONS.includes(r as RollCallReason) ? (r as RollCallReason) : "other"),
    seconds: num(e.seconds), cleanS: num(e.clean_s), heardS: num(e.heard_s), teacherS: num(e.teacher_s),
    share: num(e.share), leadDb: num(e.lead_db),
    mic: typeof e.mic === "string" && /^mic[1-8]$/.test(e.mic) ? e.mic : null,
    group: typeof e.group === "string" && /^G[0-9]{1,3}$/.test(e.group) ? e.group : null,
    soundsLike: uuid(e.sounds_like),
    date: typeof e.date === "string" ? e.date : null,
    sessionId: uuid(e.session_id),
    confirmed: named && !autoLearned,
    answer,
    learned: e.learned === true,
    scriptId: isScriptId(scriptId) ? scriptId : null,
    kind: code(e.kind),
    source,
    studentId,
    wait,
    autoLearned,
  };
}

/** A voice group row as "Name the voices" reads it; the 20261201170000 columns are optional (absent before it). */
export interface GroupAnswer {
  group_key: string;
  answer: string | null;
  student_id: string | null;
  kind?: string | null;
  answer_source?: string | null;
  wait_reason?: string | null;
  learned_at?: string | null;
}

/** The report's parts with the live answers to their voice groups (the rows win over the report body). */
export function withGroupRows(results: RollCallResult[], rows: GroupAnswer[] | null | undefined): RollCallResult[] {
  const by = new Map((rows ?? []).map((r) => [r.group_key, r]));
  return results.map((r) => {
    const g = r.group ? by.get(r.group) : undefined;
    if (!g) return r;
    const answer = typeof g.answer === "string" ? g.answer : null;
    const studentId = uuid(g.student_id);
    const source = answer ? sourceOf(g.answer_source) ?? "teacher" : null;
    const named = answer === "child" && studentId === r.childId;
    return {
      ...r,
      answer, studentId, source,
      kind: code(g.kind) ?? r.kind ?? null,
      wait: answer ? null : code(g.wait_reason) ?? r.wait ?? null,
      confirmed: named && source !== "auto",
      autoLearned: named && source === "auto",
      learned: r.learned === true || (typeof g.learned_at === "string" && g.learned_at !== ""),
    };
  });
}

/** A part's name on the report: "Reading", "Talking", "Daily reading (junior-07)". */
export function partLabel(r: { part: Part | null; scriptId?: string | null }): string {
  if (r.part === "read") return "Reading";
  if (r.part === "talk") return "Talking";
  if (r.part === "script") return r.scriptId ? `Daily reading (${r.scriptId})` : "Daily reading";
  return "Turn";
}

/** A lesson report's roll-call parts (empty for a lesson without one, or a report from before 30 Nov 2026). */
export function rollCallResults(body: unknown): RollCallResult[] {
  return arr(obj(obj(obj(body).mics).enrol).roll_call).map((x) => readResult(x)).filter((r): r is RollCallResult => r !== null);
}

const s1 = (n: number | null) => (n === null ? "?" : `${Math.round(n)} s`);
const micWord = (m: string | null) => (m ? `mic ${m.slice(3)}` : "a mic");

/**
 * Why a daily reading or a voice roll call waits for the teacher (wait_reason codes from the lesson monitor and the
 * auto-name step). A clean roll call teaches by itself since 10 Dec 2026; "same_voice" is a roll call's own reason.
 */
export const WAIT_REASONS = [
  "first_readings", "check", "sounds_like", "weak_match", "close_to_other", "short", "mic_unclear", "not_one_voice",
  "not_seat_mic", "paused", "auto_share", "auto_off", "no_print", "no_others", "models_disagree", "no_consent",
  "same_voice", "silent_testing",
] as const;

/**
 * One sentence for why a reading waits. `confirmedSoFar`: the child's readings a teacher has confirmed since the
 * last pause (the trust row), for "reading 1 of 2". Any code this screen does not know: "It needs your check."
 */
export function waitWords(wait: string | null | undefined, child: string, o: { confirmedSoFar?: number | null; soundsLike?: string | null } = {}): string {
  switch (wait) {
    case "first_readings": {
      const n = o.confirmedSoFar;
      return typeof n === "number" && Number.isFinite(n)
        ? `Reading ${Math.min(Math.max(0, Math.trunc(n)) + 1, READING_CONFIRMATIONS)} of ${READING_CONFIRMATIONS} before ${child}'s readings teach by themselves.`
        : `One of the first ${READING_CONFIRMATIONS} readings before ${child}'s readings teach by themselves.`;
    }
    case "check": return `A spot check: is this ${child}?`;
    case "sounds_like": return o.soundsLike ? `It sounds more like ${o.soundsLike} than ${child}.` : `It sounds like another child too.`;
    case "weak_match": return `The match with ${child}'s voiceprint was not strong enough.`;
    case "close_to_other": return "It is close to another child's voiceprint too.";
    case "short": return "Too little clear speech to be sure.";
    case "mic_unclear": return "No single Lark mic carried it clearly.";
    case "not_one_voice": return "It may be more than one voice.";
    case "not_seat_mic": return `It came from another mic than the one ${child} sits at.`;
    case "paused": return `Learning by itself is paused for ${child}: one was said not to be them.`;
    case "auto_share": return `Half of ${child}'s voiceprint already comes from readings learned by themselves.`;
    case "auto_off": return "Learning by itself is off for now for every child: too many were wrong.";
    case "same_voice": return "It sounds like the same voice as another child's roll call in this lesson.";
    case "silent_testing": return "Naming by the child's own mic is still being tested, so it needs your answer.";
    case "no_print": return `${child} has no voiceprint to compare it with yet.`;
    case "no_others": return "No other child has a voiceprint yet, so it could not be told apart from them.";
    case "models_disagree": return "The two voice checks did not agree.";
    case "no_consent": return `There is no voiceprint consent on record for ${child}.`;
    default: return "It needs your check.";
  }
}

const WARN_WAITS = new Set(["sounds_like", "close_to_other", "not_one_voice", "mic_unclear", "not_seat_mic", "models_disagree", "same_voice"]);

/**
 * Waiting readings a teacher may confirm with one tap on the report ("Yes, <child>"): the engine found nothing that
 * points at another child or another voice. A teacher's yes is a confirmed Lark sample, the very samples later
 * readings are judged against (precision first), so any other reason, an unknown one, no reason at all, or a voice
 * that sounds like another child's is answered under Name the voices, next to the audio. "Not <child>" never teaches
 * and is always offered.
 */
export const QUICK_YES_WAITS: ReadonlySet<string> = new Set([
  "first_readings", "check", "weak_match", "short", "no_print", "no_others", "paused", "auto_share", "auto_off",
]);
export function quickYes(r: Pick<RollCallResult, "outcome" | "part" | "answer" | "wait" | "soundsLike">): boolean {
  return r.outcome === "group" && r.part === "script" && !r.answer && !r.soundsLike
    && typeof r.wait === "string" && QUICK_YES_WAITS.has(r.wait);
}

/** A voice group made by the voice roll call or a daily reading (lesson_monitor_voice_groups.kind, 20261201170000). */
export function isRollCallGroup(g: Pick<GroupAnswer, "kind">): boolean {
  return g.kind === "reading" || g.kind === "roll_call";
}

/**
 * quickYes for a voice group under "Name the voices": a filled one-tap "Yes, <child>" only for a waiting reading the
 * report would offer it for. A roll call part, a spot check (no reason stored) or a doubtful reading is answered
 * after listening.
 */
export function groupQuickYes(g: Pick<GroupAnswer, "kind" | "answer" | "wait_reason">, soundsLike: string | null = null): boolean {
  return g.kind === "reading" && quickYes({ outcome: "group", part: "script", answer: g.answer ?? null, wait: code(g.wait_reason), soundsLike });
}

/**
 * What a teacher reads for one part: a title, why (with the engine's own figures), and what to do next time.
 * `onReport`: the words sit on the lesson report, next to its own "Not <child>" button (else: the class's page).
 */
export function resultWords(
  r: RollCallResult,
  nameOf: (id: string) => string = () => "another child",
  o: { childName?: string; confirmedSoFar?: number | null; onReport?: boolean } = {},
): { title: string; why: string; next: string | null; tone: "success" | "warn" | "neutral" } {
  const child = o.childName ?? nameOf(r.childId);
  if (r.outcome === "group") {
    // Said once: a reading that waits because it sounds like another child already says so in its reason.
    const warn = r.soundsLike && r.wait !== "sounds_like"
      ? ` Careful: this voice sounds more like ${nameOf(r.soundsLike)} than the child you tapped. Listen before you confirm.` : "";
    if (r.autoLearned) {
      return {
        title: "Learned by itself",
        // A reading is named by its match with the child's voiceprint; a roll call by your tap and the child's mic.
        why: r.part === "script" ? `One clear voice at ${micWord(r.mic)}; closest to ${child}'s voiceprint and to no one else's.`
          : `One clear voice at ${micWord(r.mic)} in the turn you tapped for ${child}, and no other child's voice came close.`,
        next: o.onReport ? `Press "Not ${child}" and it is taken back out.`
          : `Not ${child}? Answer "Not ${child}" on the lesson report and it is taken back out.`,
        tone: "success",
      };
    }
    if (r.confirmed) return { title: "Confirmed", why: `${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${r.learned ? " Learned by the lesson monitor." : " The lesson monitor learns it on its next run."}`, next: null, tone: "success" };
    if (r.answer && r.answer !== "child") return { title: "Answered: not this child", why: "You answered that this voice is not the tapped child, so nothing of it was learned.", next: "If that was a mistake, change the answer under Name the voices.", tone: "neutral" };
    if (r.answer === "child") return { title: "Named as someone else", why: "You named this voice as a different child; it teaches that child's print.", next: null, tone: "neutral" };
    if (r.part === "script") {
      const because = waitWords(r.wait, child, { confirmedSoFar: o.confirmedSoFar, soundsLike: r.soundsLike ? nameOf(r.soundsLike) : null });
      return {
        title: "Waiting for you",
        why: `${because} ${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${warn}`,
        next: quickYes(r) ? "Listen to it, then answer. Nothing is learned until you do."
          : "Listen to it under Name the voices and answer there. Nothing is learned until you do.",
        tone: r.soundsLike || (r.wait && WARN_WAITS.has(r.wait)) ? "warn" : "neutral",
      };
    }
    if (r.wait) {
      // A roll call that did not teach by itself says why (since 10 Dec 2026 a clean one does).
      const because = waitWords(r.wait, child, { soundsLike: r.soundsLike ? nameOf(r.soundsLike) : null });
      return {
        title: "Waiting for you",
        why: `${because} ${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${warn}`,
        next: "Listen to it under Name the voices and answer there. Nothing is learned until you do.",
        tone: r.soundsLike || WARN_WAITS.has(r.wait) ? "warn" : "neutral",
      };
    }
    return { title: "Ready to confirm", why: `${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${warn}`, next: "Listen to it under Name the voices and answer \"this is the child\". Nothing is learned until you do.", tone: r.soundsLike ? "warn" : "success" };
  }
  if (r.reason === "too_little_speech" && r.part === "script") {
    return {
      title: "Too little clear speech",
      why: `${s1(r.cleanS ?? r.heardS)} of clear speech came through; a daily reading needs ${READING_MIN_S} s.`,
      next: "Next time the child reads the whole text, loud and clear, at their own mic.",
      tone: "warn",
    };
  }
  switch (r.reason) {
    case "no_mic_heard":
      return {
        title: "No Lark mic heard the child",
        why: `The Lark mics heard ${s1(r.heardS)} of child speech in a ${s1(r.seconds)} turn${r.teacherS !== null && r.teacherS > 0 ? `, and your lapel mic took ${s1(r.teacherS)} of it for your own voice` : ""}. A child speaking right next to you reaches the mics the way your voice does.`,
        next: "Next time the child sits at their own Lark mic, about a hand's width away, and you stand two big steps back.",
        tone: "warn",
      };
    case "mic_unclear":
      return {
        title: "Two mics heard it about equally",
        why: `No single mic carried the child's voice${r.share !== null ? ` (the loudest mic led only ${Math.round(r.share * 100)} % of the time` : ""}${r.leadDb !== null && r.share !== null ? `, by ${r.leadDb.toFixed(1)} dB)` : r.share !== null ? ")" : ""}. Usually two children were talking at two mics, or the child sat between two mics.`,
        next: "Next time the child sits right at one mic and the others stay quiet; move the nearest neighbour one seat away if you can.",
        tone: "warn",
      };
    case "too_little_speech":
      return {
        title: "Too little clear speech",
        why: `${s1(r.cleanS ?? r.heardS)} of clear speech came through; the lesson monitor needs ${PRINT_RULES.compareFromS} s for the child in one lesson.`,
        next: "Let the child read the whole card and talk for the full 45 seconds; help with the sentence starters, not with your own voice.",
        tone: "warn",
      };
    case "not_one_voice":
      return {
        title: "More than one voice",
        why: "The speech at the child's mic did not sound like one person: someone else talked or whispered during the turn.",
        next: "Next time ask the class for silence during each turn, and keep helpers away from the child's mic.",
        tone: "warn",
      };
    case "no_audio":
      return { title: "No mic audio for this turn", why: "The child's mic had no audio in this part (not imported, or left out by the alignment).", next: "Check that every transmitter is imported after class.", tone: "warn" };
    default:
      return { title: "Not usable", why: "The lesson monitor could not use this part.", next: null, tone: "warn" };
  }
}

/** Per child, in first-heard order: their parts in one lesson (read then talk). */
export function byChild(results: RollCallResult[]): { childId: string; parts: RollCallResult[] }[] {
  const out = new Map<string, RollCallResult[]>();
  for (const r of results) out.set(r.childId, [...(out.get(r.childId) ?? []), r]);
  return [...out.entries()].map(([childId, parts]) => ({ childId, parts }));
}

/** Where a child stands after a lesson's roll call or reading: one bucket each, the teacher's task first. */
export type ChildOutcome = "waiting" | "auto" | "confirmed" | "answered" | "refused";
export function childOutcome(parts: RollCallResult[]): ChildOutcome {
  const groups = parts.filter((p) => p.outcome === "group");
  if (groups.some((p) => !p.answer)) return "waiting";
  if (groups.some((p) => p.autoLearned)) return "auto";
  if (groups.some((p) => p.confirmed)) return "confirmed";
  if (groups.length) return "answered";
  return "refused";
}

/** A one-line summary of a lesson's roll call and readings, for the section heading. */
export function rollCallSummary(results: RollCallResult[]): string {
  const kids = byChild(results);
  const count = (o: ChildOutcome) => kids.filter((k) => childOutcome(k.parts) === o).length;
  const auto = count("auto"), done = count("confirmed"), waiting = count("waiting"), refused = count("refused");
  const bits: string[] = [];
  if (auto) bits.push(`${auto} learned by ${auto === 1 ? "itself" : "themselves"}`);
  if (done) bits.push(`${done} confirmed`);
  if (waiting) bits.push(`${waiting} waiting for you`);
  if (refused) bits.push(`${refused} not usable`);
  const head = `${kids.length} ${kids.length === 1 ? "child" : "children"}`;
  return bits.length ? `${head}: ${bits.join(", ")}` : head;
}

// ---------------------------------------------------------------- 4. learning by itself (lesson_monitor_voice_reading_trust)

/** A child's reading trust as the status RPC reports it (`reading`); null before 20261201170000. */
export interface ReadingTrust {
  confirmed: number | null;        // readings a teacher confirmed since the last pause
  autoSince: string | null;        // readings teach by themselves since then
  pausedAt: string | null;
  pausedReason: string | null;     // teacher_corrected | admin
  learned: number | null;          // readings learned by themselves (when reported)
  waiting: number | null;          // readings waiting for a teacher (when reported)
}

const stamp = (v: unknown): string | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null);

export function readTrust(v: unknown): ReadingTrust | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = obj(v);
  return {
    confirmed: num(o.confirmed) ?? num(o.teacher_confirmed),
    autoSince: stamp(o.auto_since),
    pausedAt: stamp(o.paused_at),
    pausedReason: code(o.paused_reason),
    learned: num(o.auto_learned) ?? num(o.learned) ?? num(o.readings),
    waiting: num(o.waiting),
  };
}

export type TrustState = "auto" | "waiting" | "paused";

/** Learns by itself once auto_since is set (and not paused since); paused after a correction; else waiting. */
export function trustState(t: ReadingTrust | null | undefined): TrustState | null {
  if (!t) return null;
  if (t.autoSince && (!t.pausedAt || Date.parse(t.autoSince) >= Date.parse(t.pausedAt))) return "auto";
  if (t.pausedAt) return "paused";
  return "waiting";
}

/** A lesson's day as the app writes it: "Tue 1 Dec" (a YYYY-MM-DD date; anything else is returned as it is). */
export function dayLabel(date: string | null | undefined): string {
  if (!date) return "";
  const t = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (!Number.isFinite(t)) return date;
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(t));
}

/** A lesson's day and times: "Tue 1 Dec, 17:55-19:25". */
export function lessonWhen(date: string | null | undefined, start: string | null | undefined, end: string | null | undefined): string {
  const times = start && end ? `${start.slice(0, 5)}-${end.slice(0, 5)}` : "";
  return [dayLabel(date), times].filter(Boolean).join(", ");
}

/** "3 Dec" in Hanoi. */
export function shortDay(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(t));
}

/** The row chip (label) and the class view's line (line) for a child's reading trust; null when not reported. */
export function trustWords(t: ReadingTrust | null | undefined, child: string): { label: string; line: string; tone: "success" | "warn" | "neutral" } | null {
  const st = trustState(t);
  if (!st || !t) return null;
  const n = Math.min(Math.max(0, Math.trunc(t.confirmed ?? 0)), READING_CONFIRMATIONS);
  const waiting = typeof t.waiting === "number" && t.waiting > 0 ? Math.trunc(t.waiting) : 0;
  if (st === "auto") {
    const k = t.learned;
    return {
      label: "Learns by itself", tone: "success",
      line: `Learning by itself since ${shortDay(t.autoSince)}${typeof k === "number" ? ` (${k} reading${k === 1 ? "" : "s"})` : ""}.`,
    };
  }
  if (st === "paused") {
    const why = t.pausedReason === "admin" ? `Paused ${shortDay(t.pausedAt)} by an admin` : `Paused ${shortDay(t.pausedAt)}: a teacher said a reading was not ${child}`;
    return {
      label: n > 0 ? `Paused: ${n} of ${READING_CONFIRMATIONS} confirmed` : "Paused", tone: "warn",
      line: `${why}; the next ${READING_CONFIRMATIONS} wait for you.${n > 0 ? ` ${n} of ${READING_CONFIRMATIONS} confirmed since.` : ""}`,
    };
  }
  // "Waiting for you" only when a reading waits. A child with no reading yet has nothing to say here (the pages say
  // once how readings start to teach by themselves).
  if (waiting > 0) {
    return {
      label: `Waiting for you: ${n} of ${READING_CONFIRMATIONS} confirmed`, tone: "neutral",
      line: `Waiting for the teacher: ${n} of ${READING_CONFIRMATIONS} readings confirmed.`,
    };
  }
  if (n === 0) return null;
  return {
    label: `${n} of ${READING_CONFIRMATIONS} readings confirmed`, tone: "neutral",
    line: `${n} of ${READING_CONFIRMATIONS} readings confirmed. After ${READING_CONFIRMATIONS}, a clear reading teaches by itself.`,
  };
}

// ---------------------------------------------------------------- 5. the class's voiceprints and today's reading

/** The status RPC (lesson_monitor_voice_print_status) as rows the class view renders. */
export interface StatusChild extends PrintFigures {
  id: string; name: string; samples: number | null; rollCallS: number | null; rollCalls: RollCallResult[]; reading: ReadingTrust | null;
  /** Full roll calls (read / talk) the child has done, counted by the RPC over all its rows (roll_calls_done); null
   * when the RPC does not send it, and then counted from `rollCalls`, which is only the newest 8 rows. */
  rollCallCount?: number | null;
}

export function readStatus(v: unknown): { publishedAt: string | null; minS: number | null; children: StatusChild[] } {
  const o = obj(v);
  const publishedAt = typeof o.published_at === "string" ? o.published_at : null;
  const minS = num(o.min_s);
  const children = arr(o.children).flatMap((x) => {
    const c = obj(x);
    const id = uuid(c.student_id);
    if (!id) return [];
    return [{
      id, name: typeof c.name === "string" && c.name ? c.name : "a child",
      consent: typeof c.consent === "string" ? c.consent : null,
      seconds: num(c.seconds), samples: num(c.samples), lessons: num(c.lessons),
      newest: typeof c.newest === "string" ? c.newest : null, rollCallS: num(c.roll_call_s),
      publishedAt, minS,
      rollCalls: arr(c.roll_calls).map((r) => readResult({ ...obj(r), child: id })).filter((r): r is RollCallResult => r !== null),
      reading: readTrust(c.reading),
      rollCallCount: (() => { const n = num(c.roll_calls_done); return n !== null && n >= 0 ? Math.trunc(n) : null; })(),
    }];
  });
  return { publishedAt, minS, children };
}

/**
 * Roll calls a child has done (distinct lessons), for the card rotation. Daily readings are not roll calls. The
 * status RPC sends only the newest 8 rows, which daily readings soon fill, so its own count (roll_calls_done) wins
 * when it sends one.
 */
export function rollCallsDone(c: { rollCalls: RollCallResult[]; rollCallCount?: number | null }): number {
  const seen = new Set(c.rollCalls.filter((r) => r.part !== "script").map((r) => r.sessionId ?? r.date ?? "")).size;
  return typeof c.rollCallCount === "number" && Number.isFinite(c.rollCallCount) ? Math.max(seen, Math.trunc(c.rollCallCount)) : seen;
}

/** lesson_voice_reading_today(p_session): whether the daily reading applies to a lesson, and how far it got. */
export interface ReadingToday {
  applies: boolean;
  whyNot: "no_monitor" | "no_lark" | "no_consent" | null;
  classId: string | null;
  curriculum: string | null;
  ageRange: string | null;
  ordinal: number | null;          // the lesson's place among the class's lessons (cancelled ones too): the script
  present: number;                 // consenting children here (or enrolled, while no register is taken)
  done: number;                    // children who had their turn in this lesson: a reading or a roll call part (the
                                   // page's "Read today" / "Roll call done today"; the RPC's count since the lead's fix)
  registerTaken: boolean | null;   // a person has marked a child in this lesson (null: not sent)
}

export function readReadingToday(v: unknown): ReadingToday | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = obj(v);
  if (typeof o.applies !== "boolean") return null;
  const why = o.why_not;
  const ord = num(o.ordinal);
  return {
    applies: o.applies,
    whyNot: why === "no_monitor" || why === "no_lark" || why === "no_consent" ? why : null,
    classId: uuid(o.class_id),
    curriculum: typeof o.curriculum === "string" ? o.curriculum : null,
    ageRange: typeof o.age_range === "string" ? o.age_range : null,
    ordinal: ord !== null && ord >= 0 ? Math.trunc(ord) : null,
    present: Math.max(0, Math.trunc(num(o.present) ?? 0)),
    // `turns` (20261201170000 after review) counts a full roll call part too; `done` only daily readings.
    done: Math.max(0, Math.trunc(num(o.done) ?? 0), Math.trunc(num(o.turns) ?? 0)),
    registerTaken: typeof o.register_taken === "boolean" ? o.register_taken : null,
  };
}

/** The lesson action's words: "Daily voice reading · 3 of 7 done" (primary) or "Voice reading 3/7" (a quiet link). */
export function readingProgressWords(t: Pick<ReadingToday, "present" | "done">, emphasis: "primary" | "secondary"): { text: string; label: string } {
  const present = t.present, done = Math.min(t.done, t.present);
  if (present <= 0) return { text: emphasis === "primary" ? "Daily voice reading" : "Voice reading", label: "Daily voice reading" };
  return {
    text: emphasis === "primary" ? `Daily voice reading · ${done} of ${present} done` : `Voice reading ${done}/${present}`,
    label: `Daily voice reading: ${done} of ${present} children done`,
  };
}

/**
 * Reminder words when a monitored Lark lesson has had NO voice roll call yet today (`done === 0` with consenting
 * children present). Returns null once at least one child has done their roll call or reading.
 */
export function rollCallReminderWords(
  t: Pick<ReadingToday, "applies" | "present" | "done">,
  lessonKind: string,
): { badge: string; reminder: string; action: string; label: string } | null {
  if (!t.applies || t.present <= 0 || t.done > 0) return null;
  if (lessonKind === "in_progress") {
    return {
      badge: `Voice roll call: 0 of ${t.present} done`,
      reminder: "Run Voice roll call now — one child at a time on their own microphone for about 30 seconds — so the report can name each child.",
      action: `Start voice roll call · 0 of ${t.present} done`,
      label: `Start voice roll call: 0 of ${t.present} children done`,
    };
  }
  if (lessonKind === "upcoming") {
    return {
      badge: "Voice roll call needed at start",
      reminder: `At the start of class, let each of the ${t.present} ${t.present === 1 ? "child" : "children"} speak for about 30 seconds on their own microphone so the report can name them.`,
      action: "Open voice roll call",
      label: `Open voice roll call for ${t.present} ${t.present === 1 ? "child" : "children"}`,
    };
  }
  return null;
}

/** Whether a lesson monitor report body carries a Lark multi-mic section (so a missing roll call can be flagged). */
export function hasLarkMicsInReport(body: unknown): boolean {
  const mics = obj(obj(body).mics);
  return arr(mics.tracks).some((t) => typeof t === "string" && /^mic[1-8]$/.test(t));
}

/** Why a lesson's daily reading does not apply, for the page (the lesson action shows nothing then). */
export const READING_WHY_NOT: Record<"no_monitor" | "no_lark" | "no_consent", string> = {
  no_monitor: "The lesson monitor is not on for this class today, so a reading would not be used.",
  no_lark: "No Lark mics were seen in this class in the last 4 weeks. Read only if the Lark mics are on today.",
  no_consent: "No child in this lesson has voiceprint consent.",
};
