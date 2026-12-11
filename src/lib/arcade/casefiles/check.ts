/**
 * Is this case fair? (owner's notes, 11 Dec 2026: "The system should validate the mystery before publishing it":
 * exactly one intended solution, supported by evidence the detectives can reach, clues that do not contradict the
 * timeline, red herrings that can be told from decisive evidence, nothing that must be guessed.)
 *
 * `checkCase` returns every problem it finds, in plain words, so the same list can be shown to a teacher who
 * writes a case later. An empty list means the case may be played. The suite runs it on every case.
 *
 * Pure.
 */
import type { CaseFile } from "./types";

/** The longest line a class of each band is asked to read, in words. */
export const READING = [9, 16, 26, 32];
/** A game has at least this many turns (engine.ts turnsFor), so the decisive proof must cost no more leads. */
export const FEWEST_LEADS = 5;

/** The pictures the screen can draw (components/arcade/casefiles/Art.tsx; the suite checks the two lists agree). */
export const ART_KEYS = ["door", "carpet", "greenhouse", "hotel", "paws", "bed"];

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const minutes = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : Number(t); };

export function checkCase(f: CaseFile): string[] {
  const bad: string[] = [];
  const say = (m: string) => bad.push(m);
  const sus = new Set(f.suspects.map((s) => s.id));
  const ev = new Map(f.evidence.map((e) => [e.id, e]));
  const st = new Map(f.statements.map((s) => [s.id, s]));

  // ---- the parts are all there, once
  const dup = (ids: string[], what: string) => { const seen = new Set<string>(); for (const id of ids) { if (seen.has(id)) say(`${what} "${id}" is there twice`); seen.add(id); } };
  dup(f.suspects.map((s) => s.id), "suspect"); dup(f.evidence.map((e) => e.id), "evidence"); dup(f.statements.map((s) => s.id), "statement"); dup(f.contradictions.map((c) => c.id), "contradiction");
  if (f.suspects.length < 3 || f.suspects.length > 6) say(`a case has three to six suspects, not ${f.suspects.length}`);
  if (!sus.has(f.culprit)) say("the culprit is not one of the suspects");
  for (const s of f.suspects) {
    const pub = f.statements.filter((x) => x.by === s.id && !x.ask);
    if (pub.length !== 1) say(`${s.name} needs exactly one public statement (has ${pub.length})`);
    if (!s.about.trim() || !s.link.trim()) say(`${s.name} needs a line about them and a link to the victim`);
    if (f.motives.filter((m) => m.suspect === s.id).length !== 1) say(`${s.name} needs exactly one possible motive`);
  }
  for (const x of f.statements) {
    if (!sus.has(x.by)) say(`statement "${x.id}" is by nobody`);
    if (!x.text.trim()) say(`statement "${x.id}" is empty`);
    for (const n of x.needs ?? []) if (!ev.has(n)) say(`statement "${x.id}" needs evidence "${n}", which is not in the case`);
  }
  for (const e of f.evidence) {
    if (!e.title.trim() || !e.gist.trim()) say(`evidence "${e.id}" needs a title and what it shows`);
    if (!(e.lines?.length || e.rows?.length || e.caption)) say(`evidence "${e.id}" has nothing on it`);
    if ((e.kind === "photo" || e.kind === "map") && !e.art) say(`evidence "${e.id}" is a picture with no drawing`);
    if (e.art && !ART_KEYS.includes(e.art)) say(`evidence "${e.id}" asks for the drawing "${e.art}", which nobody has drawn`);
    if (e.batch === 0 && e.needs?.length) say(`evidence "${e.id}" lies at the scene, so it cannot need other evidence first`);
    for (const n of e.needs ?? []) if (!ev.has(n)) say(`evidence "${e.id}" needs "${n}", which is not in the case`);
  }
  if (!f.evidence.some((e) => e.batch === 0)) say("nothing lies at the scene: the detectives would start with empty hands");

  // ---- everything can be reached (no evidence that waits on itself)
  const reach = new Set(f.evidence.filter((e) => !(e.needs?.length)).map((e) => e.id));
  for (let grew = true; grew;) {
    grew = false;
    for (const e of f.evidence) if (!reach.has(e.id) && (e.needs ?? []).every((n) => reach.has(n))) { reach.add(e.id); grew = true; }
  }
  for (const e of f.evidence) if (!reach.has(e.id)) say(`evidence "${e.id}" can never be found`);
  /** leads it costs to hold this evidence, with everything it waits on */
  const cost = (id: string, seen = new Set<string>()): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const e = ev.get(id);
    if (!e) return 99;
    return (e.batch === 0 ? 0 : 1) + (e.needs ?? []).reduce((n, x) => n + cost(x, seen), 0);
  };

  // ---- one solution, and it is proved
  for (const c of f.contradictions) {
    const x = st.get(c.statement), e = ev.get(c.evidence);
    if (!x) say(`contradiction "${c.id}" is about a statement that is not in the case`);
    if (!e) say(`contradiction "${c.id}" uses evidence that is not in the case`);
    if (c.key && x && x.by !== f.culprit) say(`contradiction "${c.id}" is marked decisive but is about ${x.by}, who is innocent`);
    if (!c.why.trim() || !c.reply.trim()) say(`contradiction "${c.id}" needs what it proves and what the suspect answers`);
  }
  const keys = f.contradictions.filter((c) => c.key && st.get(c.statement)?.by === f.culprit && ev.has(c.evidence));
  if (!keys.length) say("nothing breaks the culprit's alibi: the case could only be guessed");
  else {
    const cheapest = Math.min(...keys.map((c) => {
      const seen = new Set<string>();
      const x = st.get(c.statement)!;
      return cost(c.evidence, seen) + (x.ask ? 1 : 0) + (x.needs ?? []).reduce((n, id) => n + cost(id, seen), 0);
    }));
    if (cheapest > FEWEST_LEADS - 1) say(`the proof against the culprit costs ${cheapest} leads; the shortest game has ${FEWEST_LEADS} turns`);
  }
  for (const s of f.suspects) {
    const cl = f.clears.filter((c) => c.suspect === s.id);
    if (s.id === f.culprit) { if (cl.length) say(`${s.name} is the culprit and yet is cleared by "${cl[0].evidence}": two answers`); continue; }
    if (!cl.length) say(`${s.name} is innocent but nothing proves it: the detectives would have to guess`);
    for (const c of cl) if (!reach.has(c.evidence)) say(`${s.name} is cleared by evidence "${c.evidence}", which cannot be found`);
  }
  for (const c of f.clears) if (!sus.has(c.suspect)) say(`a clearing names "${c.suspect}", who is not a suspect`);
  // a red herring must be tellable from the proof: evidence that clears nobody, breaks no statement and supports nothing
  // is allowed (a motive, a threat), but evidence may not both clear a suspect and be decisive against the same one
  for (const c of f.clears) if (keys.some((k) => k.evidence === c.evidence && st.get(k.statement)?.by === c.suspect)) say(`evidence "${c.evidence}" both clears and convicts ${c.suspect}`);

  // ---- the report can be written
  const lines = f.rubric;
  const total = Object.values(lines).reduce((n: number, v) => n + (v ?? 0), 0);
  if (total !== 40) say(`the report's points add up to ${total}, not 40`);
  if (!lines.culprit) say("the report must ask who did it");
  for (const id of f.supports) if (!ev.has(id)) say(`supporting evidence "${id}" is not in the case`);
  if (lines.evidence) {
    if (f.supports.length < 2) say("the report asks for supporting evidence, but fewer than two pieces support the answer");
    if (!keys.some((k) => f.supports.includes(k.evidence))) say("the decisive evidence is not counted as supporting the accusation");
    const innocentOnly = f.clears.filter((c) => f.supports.includes(c.evidence));
    if (innocentOnly.length) say(`evidence "${innocentOnly[0].evidence}" clears an innocent guest; it cannot also support the accusation`);
  }
  if (lines.motive && f.motives.length < 3) say("the report asks for the motive, but there are fewer than three to choose from");
  if (lines.alibi) {
    if (f.alibi.options.length < 3) say("the alibi question needs at least three answers to choose from");
    if (!f.alibi.options.some((o) => o.id === f.alibi.right)) say("the alibi question's right answer is not among its answers");
  }
  if (lines.timeline) {
    const asked = f.timeline.filter((t) => t.ask);
    if (asked.length < 3 || asked.length > 6) say(`the report asks to order ${asked.length} events; three to six is right`);
  }
  for (let i = 1; i < f.timeline.length; i++) if (!(minutes(f.timeline[i].time) > minutes(f.timeline[i - 1].time))) say(`the timeline is out of order at "${f.timeline[i].text}"`);
  if (lines.say) {
    if (!f.say.frame.includes("___")) say("the spoken accusation needs a frame with a gap (___)");
    if (!f.say.answer.includes("{name}")) say("the built accusation must name the accused ({name})");
    const n = words(f.say.answer);
    if (n < 3 || n > 12) say(`the built accusation has ${n} words; three to twelve can be built from tiles`);
  }

  // ---- it can be read at this level
  const most = READING[f.band] ?? READING[3];
  const read: [string, string][] = [
    ...f.brief.map((t, i): [string, string] => [`the brief, line ${i + 1}`, t]),
    ...f.statements.flatMap((x): [string, string][] => [[`statement "${x.id}"`, x.text], [`the question of "${x.id}"`, x.ask]]),
    ...f.evidence.flatMap((e): [string, string][] => [...(e.lines ?? []).map((t): [string, string] => [`evidence "${e.id}"`, t]), ...(e.rows ?? []).map((r): [string, string] => [`evidence "${e.id}"`, r[1]]), [`evidence "${e.id}" (caption)`, e.caption ?? ""], [`what "${e.id}" shows`, e.gist]]),
    ...f.contradictions.flatMap((c): [string, string][] => [[`what "${c.id}" proves`, c.why], [`the reply to "${c.id}"`, c.reply]]),
    ...f.motives.map((m): [string, string] => [`motive "${m.id}"`, m.text]),
    ...f.alibi.options.map((o): [string, string] => [`alibi answer "${o.id}"`, o.text]),
    ...f.timeline.map((t): [string, string] => [`timeline "${t.id}"`, t.text]),
    ["the confession", f.confession], ["the ending (caught)", f.caught], ["the ending (escaped)", f.escaped],
  ];
  for (const [where, text] of read) {
    // a sentence is what is read in one breath: the limit is per sentence
    for (const sentence of text.split(/(?<=[.!?])\s+/)) if (words(sentence) > most) say(`${where} has a sentence of ${words(sentence)} words; this level reads ${most} at most: "${sentence}"`);
  }
  const must: [string, string][] = [["the confession", f.confession], ["the ending (caught)", f.caught], ["the ending (escaped)", f.escaped], ["the mission", f.mission]];
  for (const [where, text] of must) if (!text.trim()) say(`${where} is empty`);
  for (const [where, text] of read) if (/\{name\}|undefined|null/.test(text)) say(`${where} has a gap that was never filled: "${text}"`);

  // ---- nobody is hurt, unless this is the oldest classes' cover, which says so once and describes nothing
  const all = JSON.stringify({ ...f, cover: "", suspects: f.suspects.map((s) => ({ ...s, face: null })) });
  const gore = all.match(/\b(kill|blood|stab|shot|shoot|gun|knife|poison|corpse|body|strangl|throat|wound|bleed|gore|scream)\w*/gi);
  if (gore) say(`a case never describes violence: "${gore[0]}"`);
  const death = all.match(/\b(dead|death|die[sd]?|murder\w*)\b/gi) ?? [];
  if (f.cover !== "murder" && death.length) say(`in this cover nobody is hurt, but the case says "${death[0]}"`);
  if (f.cover === "murder" && f.band < 2) say("the murder cover is only for the two oldest bands");
  return bad;
}
