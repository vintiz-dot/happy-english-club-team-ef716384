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

/** Can this child do the roll call today: consent granted and marked Present or Late (or not marked yet). */
export function canRollCall(c: RosterChild): boolean {
  return c.consent === "granted" && (c.attendance === null || c.attendance === "Present" || c.attendance === "Late");
}

/** The list order: those who can go now, neediest first, then by name; then everyone else by name. */
export function rollCallOrder(kids: RosterChild[], today: string): RosterChild[] {
  return [...kids].sort((a, b) => {
    const ca = canRollCall(a) ? 0 : 1, cb = canRollCall(b) ? 0 : 1;
    if (ca !== cb) return ca - cb;
    const na = NEED[printState(a, today)], nb = NEED[printState(b, today)];
    if (ca === 0 && na !== nb) return na - nb;
    return a.name.localeCompare(b.name);
  });
}

/** How many to do in one lesson: about 75 s on the clock each, 5 minutes in all. */
export const PER_LESSON = 4;

// ---------------------------------------------------------------- 2. the cards (the school's own text)

export type CardBand = "younger" | "older";
export type Part = "read" | "talk";

/** Seconds each part aims at (clean speech is about two thirds of it), and where the screen stops a part. */
export const PART_TARGET_S: Record<Part, number> = { read: 30, talk: 45 };
export const PART_MAX_S = 120;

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

/** The marks the screen writes for a part (lesson_speaker_marks; the server fills class, time and offset). */
export function partMark(sessionId: string, childId: string, part: Part) {
  return { session_id: sessionId, kind: "student" as const, student_ids: [childId], roll_call_part: part, client_at: new Date().toISOString() };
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
  confirmed?: boolean;
  answer?: string | null;
  learned?: boolean;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const uuid = (v: unknown): string | null => (typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null);
const REASONS: RollCallReason[] = ["no_mic_heard", "mic_unclear", "too_little_speech", "not_one_voice", "no_audio"];

/** One entry of body.mics.enrol.roll_call or of the status RPC's roll_calls; null when it is not one. */
export function readResult(x: unknown, childKey = "child"): RollCallResult | null {
  const e = obj(x);
  const childId = uuid(e[childKey]) ?? uuid(e.student_id);
  if (!childId) return null;
  const outcome = e.outcome === "group" ? "group" : e.outcome === "refused" ? "refused" : null;
  if (!outcome) return null;
  const r = typeof e.reason === "string" ? e.reason : null;
  return {
    childId,
    part: e.part === "read" || e.part === "talk" ? e.part : null,
    outcome,
    reason: outcome === "group" ? null : (REASONS.includes(r as RollCallReason) ? (r as RollCallReason) : "other"),
    seconds: num(e.seconds), cleanS: num(e.clean_s), heardS: num(e.heard_s), teacherS: num(e.teacher_s),
    share: num(e.share), leadDb: num(e.lead_db),
    mic: typeof e.mic === "string" && /^mic[1-4]$/.test(e.mic) ? e.mic : null,
    group: typeof e.group === "string" && /^G[0-9]{1,3}$/.test(e.group) ? e.group : null,
    soundsLike: uuid(e.sounds_like),
    date: typeof e.date === "string" ? e.date : null,
    sessionId: uuid(e.session_id),
    confirmed: e.confirmed === true,
    answer: typeof e.answer === "string" ? e.answer : null,
    learned: e.learned === true,
  };
}

/** A lesson report's roll-call parts (empty for a lesson without one, or a report from before 30 Nov 2026). */
export function rollCallResults(body: unknown): RollCallResult[] {
  return arr(obj(obj(obj(body).mics).enrol).roll_call).map((x) => readResult(x)).filter((r): r is RollCallResult => r !== null);
}

const s1 = (n: number | null) => (n === null ? "?" : `${Math.round(n)} s`);
const micWord = (m: string | null) => (m ? `mic ${m.slice(3)}` : "a mic");

/** What a teacher reads for one part: a title, why (with the engine's own figures), and what to do next time. */
export function resultWords(r: RollCallResult, nameOf: (id: string) => string = () => "another child"): { title: string; why: string; next: string | null; tone: "success" | "warn" | "neutral" } {
  if (r.outcome === "group") {
    const warn = r.soundsLike ? ` Careful: this voice sounds more like ${nameOf(r.soundsLike)} than the child you tapped. Listen before you confirm.` : "";
    if (r.confirmed) return { title: "Confirmed", why: `${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${r.learned ? " Learned by the lesson monitor." : " The lesson monitor learns it on its next run."}`, next: null, tone: "success" };
    if (r.answer && r.answer !== "child") return { title: "Answered: not this child", why: "You answered that this voice is not the tapped child, so nothing of it was learned.", next: "If that was a mistake, change the answer under Name the voices.", tone: "neutral" };
    if (r.answer === "child") return { title: "Named as someone else", why: "You named this voice as a different child; it teaches that child's print.", next: null, tone: "neutral" };
    return { title: "Ready to confirm", why: `${s1(r.cleanS)} of clear speech at ${micWord(r.mic)}.${warn}`, next: "Listen to it under Name the voices and answer \"this is the child\". Nothing is learned until you do.", tone: r.soundsLike ? "warn" : "success" };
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

/** A one-line summary of a lesson's roll call, for the section heading. */
export function rollCallSummary(results: RollCallResult[]): string {
  const kids = byChild(results);
  const ready = kids.filter((k) => k.parts.some((p) => p.outcome === "group" && !p.confirmed && !p.answer)).length;
  const done = kids.filter((k) => k.parts.some((p) => p.confirmed)).length;
  const refused = kids.filter((k) => k.parts.every((p) => p.outcome === "refused")).length;
  const bits = [`${kids.length} ${kids.length === 1 ? "child" : "children"}`];
  if (ready) bits.push(`${ready} ready to confirm`);
  if (done) bits.push(`${done} confirmed`);
  if (refused) bits.push(`${refused} not usable`);
  return bits.join(", ");
}

/** The status RPC (lesson_monitor_voice_print_status) as rows the class view renders. */
export interface StatusChild extends PrintFigures { id: string; name: string; samples: number | null; rollCallS: number | null; rollCalls: RollCallResult[] }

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
    }];
  });
  return { publishedAt, minS, children };
}

/** Roll calls a child has done (distinct lessons), for the card rotation. */
export function rollCallsDone(c: { rollCalls: RollCallResult[] }): number {
  return new Set(c.rollCalls.map((r) => r.sessionId ?? r.date ?? "")).size;
}
