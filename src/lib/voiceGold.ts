/**
 * The hand-checked test set for naming children by voice (owner, 11 Dec 2026, the outside review of the voice work:
 * 300 turns, two people, 99 % of the names right and none wrong before anything names a child by itself).
 *
 * The rules are the database's (supabase/migrations/20261211213000_voice_gold_set.sql): who may answer, that nobody
 * sees another person's answer, when a turn is final. This file is the page's pure part: reading what the functions
 * send, where a turn sits in the stored audio, and the words. No reads, no clock.
 */

export type GoldKind = "child" | "teacher" | "several" | "no_consent_child" | "not_speech" | "unclear";
export const GOLD_KINDS: GoldKind[] = ["child", "teacher", "several", "no_consent_child", "not_speech", "unclear"];

/** The answer buttons other than the children themselves, in the order shown. */
export const KIND_WORDS: Record<Exclude<GoldKind, "child">, { label: string; hint: string }> = {
  teacher: { label: "The teacher", hint: "An adult's voice leads." },
  several: { label: "Several at once", hint: "Two or more voices and none clearly leads. Tick the children you can tell." },
  no_consent_child: { label: "A child without voice consent", hint: "One child, and not one of the names above. No name is stored." },
  not_speech: { label: "Not speech", hint: "Noise, a laugh, a cough, music, silence." },
  unclear: { label: "Cannot tell", hint: "One voice, but you cannot say whose." },
};

export interface GoldChild { id: string; name: string }
export interface GoldCard {
  id: string;
  recordingId: string;
  sessionId: string | null;
  className: string;
  sessionDate: string;
  mic: string;
  /** Lesson seconds. */
  aS: number;
  eS: number;
  /** The same moment on the mic's own stored track, when the lesson server gave it. */
  micAS: number | null;
  micES: number | null;
  /** Seconds from the recording's start to the lesson's 0:00; null = the room track cannot be placed. */
  offsetS: number | null;
  children: GoldChild[];
}
export interface GoldAnswer { kind: GoldKind; studentId: string | null; among: string[] }

const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** One turn as voice_gold_next / voice_gold_third_next send it; null when it is not a turn. */
export function parseCard(raw: unknown): GoldCard | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id), recordingId = str(r.recording_id), mic = str(r.mic), aS = num(r.a_s), eS = num(r.e_s);
  if (!id || !recordingId || !mic || aS === null || eS === null || eS <= aS) return null;
  const micAS = num(r.mic_a_s), micES = num(r.mic_e_s);
  const kids = Array.isArray(r.children) ? r.children : [];
  return {
    id, recordingId, mic, aS, eS,
    sessionId: str(r.session_id), className: str(r.class_name) ?? "Class", sessionDate: str(r.session_date) ?? "",
    micAS: micAS !== null && micES !== null && micES > micAS ? micAS : null,
    micES: micAS !== null && micES !== null && micES > micAS ? micES : null,
    offsetS: num(r.offset_s),
    children: kids.flatMap((k): GoldChild[] => {
      const c = k as Record<string, unknown> | null;
      const cid = str(c?.id), name = str(c?.name);
      return cid && name ? [{ id: cid, name }] : [];
    }),
  };
}

/** The two answers of a disputed turn, as voice_gold_third_next sends them (no person is in them). */
export function parseAnswers(raw: unknown): GoldAnswer[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((a): GoldAnswer[] => {
    const r = a as Record<string, unknown> | null;
    const kind = str(r?.kind) as GoldKind | null;
    if (!kind || !GOLD_KINDS.includes(kind)) return [];
    return [{ kind, studentId: str(r?.student_id), among: Array.isArray(r?.among) ? (r!.among as unknown[]).flatMap((x) => (typeof x === "string" ? [x] : [])) : [] }];
  });
}

/** An answer in words, for the third look: "Child One", "Several at once (Child Two)", "The teacher". */
export function answerWords(a: GoldAnswer, children: GoldChild[]): string {
  const nameOf = (id: string) => children.find((c) => c.id === id)?.name ?? "a child no longer listed";
  if (a.kind === "child") return a.studentId ? nameOf(a.studentId) : "A child";
  const base = KIND_WORDS[a.kind].label;
  return a.kind === "several" && a.among.length ? `${base} (${a.among.map(nameOf).join(", ")})` : base;
}

// ---------------------------------------------------------------- where a turn is in the stored audio
export interface TrackChunk { storage_path: string; t_start_ms: number; t_end_ms: number }
export interface ClipPlan {
  path: string;
  /** Seconds inside that part where playing starts and stops. */
  startAt: number;
  stopAt: number;
  /** The turn runs past this part's end, so it stops there. */
  cut: boolean;
}

/**
 * The stored part that holds `fromS` (seconds on the track's own clock) and where to play inside it, with `aroundS`
 * more on each side. null when no part holds that moment (the audio is not kept, or the time is outside the track).
 */
export function clipPlan(chunks: TrackChunk[], fromS: number, toS: number, aroundS = 0): ClipPlan | null {
  if (!(toS > fromS)) return null;
  const ms = Math.round(fromS * 1000);
  const c = chunks.find((k) => k.t_start_ms <= ms && ms < k.t_end_ms);
  if (!c) return null;
  const len = (c.t_end_ms - c.t_start_ms) / 1000;
  const start = Math.max(0, fromS - c.t_start_ms / 1000 - Math.max(0, aroundS));
  const stop = toS - c.t_start_ms / 1000 + Math.max(0, aroundS);
  return { path: c.storage_path, startAt: start, stopAt: Math.min(stop, len), cut: toS - c.t_start_ms / 1000 > len };
}

/** What can be played for a card: the mic's own track when its time is known, and the room when the offset is. */
export function clipSources(card: GoldCard): { mic: { track: string; fromS: number; toS: number } | null; room: { track: "room"; fromS: number; toS: number } | null } {
  return {
    mic: card.micAS !== null && card.micES !== null ? { track: card.mic, fromS: card.micAS, toS: card.micES } : null,
    room: card.offsetS !== null ? { track: "room", fromS: card.offsetS + card.aS, toS: card.offsetS + card.eS } : null,
  };
}

// ---------------------------------------------------------------- words
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const micWords = (mic: string) => (/^mic[1-8]$/.test(mic) ? `Lark mic ${mic.slice(3)}` : mic);
/** "12:34 to 12:38 (3.7 seconds)". */
export function spanWords(aS: number, eS: number): string {
  const len = Math.round((eS - aS) * 10) / 10;
  return `${mmss(aS)} to ${mmss(eS)} (${len === 1 ? "1 second" : `${len} seconds`})`;
}

export interface GoldProgress {
  target: number; turns: number; final: number; agreed: number; third: number; disputed: number; one: number; none: number;
  mine: number; forMe: number; audioGoneOpen: number; finalOneVoice: number;
}
export function parseProgress(raw: unknown): GoldProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = (k: string) => num(r[k]) ?? 0;
  if (num(r.turns) === null) return null;
  return {
    target: n("target") || 300, turns: n("turns"), final: n("final"), agreed: n("agreed"), third: n("third"), disputed: n("disputed"),
    one: n("one"), none: n("none"), mine: n("mine"), forMe: n("for_me"), audioGoneOpen: n("audio_gone_open"), finalOneVoice: n("final_one_voice"),
  };
}
const turns = (n: number) => (n === 1 ? "1 turn" : `${n} turns`);
/** The lines under the page's title: how far the set is, and what waits for whom. Full sentences, numbers as counted. */
export function progressLines(p: GoldProgress): string[] {
  if (p.turns === 0) return ["No turn has been proposed yet. The lesson server proposes them; nothing is asked until then."];
  const out = [`${p.final} of ${p.target} hand-checked turns are final (${p.turns} proposed). ${p.finalOneVoice} of them are one clear voice, which is what a name is judged on.`];
  const waits: string[] = [];
  if (p.forMe) waits.push(`${turns(p.forMe)} ${p.forMe === 1 ? "waits" : "wait"} for your answer`);
  if (p.one) waits.push(`${turns(p.one)} ${p.one === 1 ? "has" : "have"} one answer and ${p.one === 1 ? "needs" : "need"} a second person`);
  if (p.disputed) waits.push(`${turns(p.disputed)} ${p.disputed === 1 ? "has" : "have"} two different answers and ${p.disputed === 1 ? "needs" : "need"} a third look`);
  if (waits.length) out.push(`${waits.join("; ")}.`.replace(/^./, (c) => c.toUpperCase()));
  if (p.audioGoneOpen) out.push(`${turns(p.audioGoneOpen)} can no longer be answered: the lesson's audio has been deleted.`);
  return out;
}
