/**
 * Single canonical brand and wake-phrase configuration for the voice & classroom assistant.
 *
 * Every place in the browser (`src/`) and on the server (`supabase/functions/`) that shows,
 * speaks, prompts, or listens for the assistant's name, wake phrase, or app name MUST read
 * from this file — never from hardcoded strings.
 *
 * Pure TypeScript with zero imports so both Vite/React and Deno edge functions share this
 * exact file directly.
 */

export interface AssistantBrandConfig {
  readonly assistantName: string;
  readonly wakePhrase: string;
  readonly appName: string;
}

export const PINKY_CONFIG: AssistantBrandConfig = {
  assistantName: "Pinky",
  wakePhrase: "hey pinky",
  appName: "HEC LMS",
} as const;

/** Organization display name shown on wake confirmation to foster brand identity. */
export const BRAND_DISPLAY_NAME = "Happy English Club";

/** Consecutive Vosk partial results holding the full wake phrase required to wake early. */
export const WAKE_PARTIAL_HOLD = 3;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalize text to lowercase single-spaced words while preserving Vietnamese letters and digits. */
export function normalizeWakeText(raw: string): string {
  return String(raw ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split the configured wake phrase into normalized lowercase words (e.g. ["hey", "pinky"]). */
export function wakeWordsOf(cfg: AssistantBrandConfig = PINKY_CONFIG): string[] {
  const words = normalizeWakeText(cfg.wakePhrase).split(" ").filter(Boolean);
  if (words.length > 0) return words;
  const fallback = normalizeWakeText(cfg.assistantName).split(" ").filter(Boolean);
  return fallback.length > 0 ? fallback : ["assistant"];
}

/** Greeting variants accepted before the assistant name in browser/server speech transcripts. */
export function wakeGreetingVariants(firstWord: string): string[] {
  const w = normalizeWakeText(firstWord);
  if (w === "hey") {
    return ["hey", "hi", "hay", "hei", "he", "ay", "okay", "ok"];
  }
  return [w];
}

/**
 * Phonetic spellings and common speech-to-text mishearings of the assistant's wake target word.
 * Derived from the configured wake phrase / assistant name so changing the config updates all matchers.
 */
export function wakeNameVariants(targetWord: string): {
  strong: string[];
  prefixCut: string[];
} {
  const w = normalizeWakeText(targetWord);
  if (w === "pinky") {
    return {
      strong: [
        "pinky",
        "pinkys",
        "pinkie",
        "pinkies",
        "pinki",
        "pinkis",
        "pinkey",
        "pinkee",
        "pink e",
        "pink y",
        "ping ky",
        "ping ki",
        "pingki",
        "ping key",
        "pin key",
        "pink key",
        "binky",
        "panky",
        "hanky",
        "spunky",
      ],
      // "hey pink" at the tail of an interim transcript or right before a command word
      prefixCut: ["pink"],
    };
  }
  const base = [w, `${w}s`, `${w}ie`, `${w}i`, `${w}ey`];
  return {
    strong: Array.from(new Set(base.filter(Boolean))),
    prefixCut: w.length >= 5 ? [w.slice(0, w.length - 1)] : [],
  };
}

/**
 * Sound-alike decoy words for the offline Vosk KaldiRecognizer closed grammar.
 * Including near-phonetic neighbours gives the acoustic decoder proper sinks for everyday
 * classroom speech ("thinking", "picking", "pink", "thank you") so it only emits the wake
 * phrase when the teacher truly says it.
 */
export function buildWakeDecoys(cfg: AssistantBrandConfig = PINKY_CONFIG): string[] {
  const words = wakeWordsOf(cfg);
  const last = words[words.length - 1] ?? "";
  if (last === "pinky") {
    return [
      "hi",
      "hello",
      "okay",
      "pink",
      "pinkie",
      "thinking",
      "picking",
      "drinking",
      "blinking",
      "sinking",
      "linking",
      "inking",
      "thank you",
      "monkey",
      "lucky",
      "funky",
    ];
  }
  return ["hi", "hello", "okay", "thank you"];
}

/**
 * Closed-vocabulary grammar array passed to offline Vosk `KaldiRecognizer`:
 * contains ONLY the configured wake phrase, its component words, phonetic decoys, and `[unk]`.
 */
export function buildWakeGrammar(cfg: AssistantBrandConfig = PINKY_CONFIG): string[] {
  const phrase = normalizeWakeText(cfg.wakePhrase);
  const parts = wakeWordsOf(cfg);
  const decoys = buildWakeDecoys(cfg);
  const seen = new Set<string>();
  const grammar: string[] = [];
  for (const item of [phrase, ...parts, ...decoys, "[unk]"]) {
    const clean = item === "[unk]" ? "[unk]" : normalizeWakeText(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    grammar.push(clean);
  }
  return grammar;
}

/**
 * Evaluates a Vosk partial or final recognizer string against the configured wake phrase.
 * Requires the FULL wake phrase (e.g. "hey pinky") — never wakes on "pinky" alone or on decoys.
 */
export function evaluateVoskWake(
  recognizedText: string,
  prevPartialStreak: number,
  isFinal: boolean,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): { wake: boolean; streak: number } {
  const norm = normalizeWakeText(recognizedText.replace(/\[unk\]/gi, " "));
  const phrase = normalizeWakeText(cfg.wakePhrase);
  if (!phrase || !norm) {
    return { wake: false, streak: 0 };
  }
  // Match whole-word sequence of the wake phrase (or accepted phonetic neighbor "hey pinkie" if present)
  const words = wakeWordsOf(cfg);
  let hasPhrase = false;
  if (words.length >= 2) {
    const firstAlts = [words[0]].map(escapeRegex).join("|");
    const lastWord = words[words.length - 1];
    const lastAlts = (lastWord === "pinky" ? ["pinky", "pinkie"] : [lastWord]).map(escapeRegex).join("|");
    const mid = words.slice(1, -1).map(escapeRegex);
    const seq = [firstAlts, ...mid, lastAlts].join("\\s+");
    hasPhrase = new RegExp(`(?:^|\\s)(?:${seq})(?:\\s|$)`, "u").test(norm);
  } else {
    hasPhrase = new RegExp(`(?:^|\\s)${escapeRegex(phrase)}(?:\\s|$)`, "u").test(norm);
  }

  if (!hasPhrase) {
    return { wake: false, streak: 0 };
  }
  if (isFinal) {
    return { wake: true, streak: 0 };
  }
  const streak = prevPartialStreak + 1;
  return {
    wake: streak >= WAKE_PARTIAL_HOLD,
    streak,
  };
}

function buildWakeRegexes(cfg: AssistantBrandConfig): {
  fullWakeRe: RegExp;
  cutEndRe: RegExp;
  stripFrontRe: RegExp;
  stripTailNameRe: RegExp;
} {
  const words = wakeWordsOf(cfg);
  const nameNorm = normalizeWakeText(cfg.assistantName);
  if (words.length >= 2) {
    const greetAlts = wakeGreetingVariants(words[0]).map(escapeRegex).join("|");
    const { strong, prefixCut } = wakeNameVariants(words[words.length - 1]);
    const mid = words.slice(1, -1).map(escapeRegex);
    const strongAlts = strong.map((s) => s.split(" ").map(escapeRegex).join("\\s+")).join("|");
    const cutAlts = [...strong, ...prefixCut].map((s) => s.split(" ").map(escapeRegex).join("\\s+")).join("|");
    const midSeq = mid.length ? `${mid.join("\\s+")}\\s+` : "";

    // Full wake match: greeting + wake name (or "hey pink" followed by command verb / end)
    const cmdLookahead =
      prefixCut.length > 0
        ? `|(?:${prefixCut.map(escapeRegex).join("|")})(?=\\s+(?:give|add|take|remove|deduct|minus|plus|set|start|stop|open|show|pick|make|mark|undo|cancel|yes|can|could|please|who|what|how|cho|cộng|thưởng|trừ|đặt|mở|chọn|điểm)(?![\\p{L}\\p{N}])|$)`
        : "";

    const fullWakeRe = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${greetAlts})\\s+${midSeq}(?:${strongAlts}${cmdLookahead})(?![\\p{L}\\p{N}])`,
      "iu",
    );
    const cutEndRe = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${greetAlts})\\s+${midSeq}(?:${cutAlts})$`,
      "iu",
    );

    // Strip wake phrase WITH or WITHOUT "hey" from the start of a captured command
    const bareNameAlts = Array.from(new Set([nameNorm, ...strong]))
      .filter(Boolean)
      .map((s) => s.split(" ").map(escapeRegex).join("\\s+"))
      .join("|");

    const stripFrontRe = new RegExp(
      `^(?:(?:${greetAlts})\\s+${midSeq}(?:${cutAlts})|(?:${bareNameAlts})(?:\\s+ơi)?)(?![\\p{L}\\p{N}])(?:[\\s,.:;!?—–]|-(?!\\s*\\d))*`,
      "iu",
    );
    const stripTailNameRe = new RegExp(
      `[\\s,]+(?:(?:${greetAlts})\\s+${midSeq})?(?:${bareNameAlts})$`,
      "iu",
    );
    return { fullWakeRe, cutEndRe, stripFrontRe, stripTailNameRe };
  }

  const single = escapeRegex(words[0]);
  return {
    fullWakeRe: new RegExp(`(?<![\\p{L}\\p{N}])${single}(?![\\p{L}\\p{N}])`, "iu"),
    cutEndRe: new RegExp(`(?<![\\p{L}\\p{N}])${single}$`, "iu"),
    stripFrontRe: new RegExp(`^${single}(?:\\s+ơi)?(?![\\p{L}\\p{N}])(?:[\\s,.:;!?—–]|-(?!\\s*\\d))*`, "iu"),
    stripTailNameRe: new RegExp(`[\\s,]+${single}$`, "iu"),
  };
}

/**
 * Checks whether a browser or server transcript contains the wake phrase (including STT mishearings),
 * and extracts any trailing command words spoken after the wake phrase.
 */
export function matchWakeTranscript(
  rawText: string,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): { matched: boolean; afterWake: string; matchedText: string } {
  const clean = normalizeWakeText(rawText);
  if (!clean) return { matched: false, afterWake: "", matchedText: "" };
  const { fullWakeRe } = buildWakeRegexes(cfg);
  const m = fullWakeRe.exec(clean);
  if (!m) return { matched: false, afterWake: "", matchedText: "" };
  const endIdx = m.index + m[0].length;
  const afterWake = clean.slice(endIdx).trim();
  return {
    matched: true,
    afterWake,
    matchedText: m[0].trim(),
  };
}

/** True when an interim browser transcript ends right on the wake phrase so hearing can cut over immediately. */
export function isWakeCutAtEnd(
  interimText: string,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): boolean {
  const clean = normalizeWakeText(interimText);
  if (!clean) return false;
  const { cutEndRe } = buildWakeRegexes(cfg);
  return cutEndRe.test(clean);
}

/**
 * Strips the wake phrase (with or without "hey", in English or Vietnamese "Pinky ơi") from
 * the beginning (and polite address at the end) of a command transcript.
 */
export function stripWakePrefix(
  rawText: string,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): string {
  let out = String(rawText ?? "").normalize("NFC").trim();
  if (!out) return "";
  const { stripFrontRe, stripTailNameRe } = buildWakeRegexes(cfg);
  // Apply on punctuation-trimmed copy while preserving Vietnamese accents and casing in remaining words
  for (let i = 0; i < 3; i++) {
    const next = out.replace(/^(?:[\s,.:;!?—–]|-(?!\s*\d))+/, "").replace(stripFrontRe, "").trim();
    if (next === out) break;
    out = next;
  }
  out = out.replace(stripTailNameRe, "").trim();
  return out;
}

/** Display form of the wake phrase in title/sentence quotes, derived from `cfg.wakePhrase`. */
export function formatWakeDisplay(cfg: AssistantBrandConfig = PINKY_CONFIG): string {
  return cfg.wakePhrase
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => (idx === 0 || w.toLowerCase() === cfg.assistantName.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Bilingual UI and spoken labels derived from the single config object. */
export function pinkyCopy(lang: "en" | "vi", cfg: AssistantBrandConfig = PINKY_CONFIG) {
  const vi = lang === "vi";
  const name = cfg.assistantName;
  const wake = formatWakeDisplay(cfg);
  const wakeRaw = cfg.wakePhrase;
  const app = cfg.appName;

  return {
    assistantName: name,
    wakePhrase: wakeRaw,
    wakeDisplay: wake,
    appName: app,
    sectionTitle: vi ? `${name} — trợ lý giọng nói` : `${name} — voice assistant`,
    listeningForWake: vi ? `Đang nghe “${wakeRaw}”` : `Listening for “${wakeRaw}”`,
    sayWakeHint: vi
      ? `Nói “${wake}” rồi nói lệnh của thầy cô — ví dụ: “${wake}, cộng 20 điểm cho Sam”`
      : `Say “${wake}” followed by your request — e.g. “${wake}, give Sam 20 stars for speaking”`,
    barPlaceholderWide: vi
      ? `Hỏi ${name}… “cộng 10 điểm cho Sam vì phát biểu tốt”`
      : `Ask ${name}… “give Sam 10 stars for speaking”`,
    barPlaceholderShort: vi ? `Hỏi ${name}…` : `Ask ${name}…`,
    barTitle: vi ? `${name} — gõ hoặc nói điều thầy cô cần` : `${name} — type or say what you need`,
    closeBar: vi ? `Đóng ${name}` : `Close ${name}`,
    listeningStripWake: vi ? `${name} đang nghe — hãy nói lệnh của thầy cô` : `${name} is listening — say what you need`,
    listeningStripHold: vi ? `Đang giữ phím nói — thả ra để gửi cho ${name}` : `Holding to talk — release to send to ${name}`,
    understanding: vi ? `${name} đang xử lý…` : `${name} is thinking…`,
    workingOnIt: vi ? `${name} đang thực hiện…` : `${name} is on it…`,
    doneSpoken: vi ? "Xong rồi ạ." : "Done!",
    cancelledSpoken: vi ? "Đã hủy ạ." : "Cancelled.",
    askConfirmSpoken: (summary: string) =>
      vi
        ? `${summary}. Thầy cô muốn ${name} làm luôn không? Nói “làm đi” hoặc “hủy”.`
        : `${summary}. Shall I do it? Say “do it” or “cancel”.`,
    savedUndoHint: vi
      ? `Đã lưu. Nói “${wakeRaw}, hoàn tác” để lấy lại.`
      : `Saved. Say “${wakeRaw}, undo” to remove it.`,
    countingCancelHint: (secs: number) =>
      vi
        ? `Lưu sau ${secs} giây. Bấm Hủy hoặc nói “${wakeRaw}, hủy” để dừng.`
        : `Saving in ${secs} s. Tap Cancel, or say “${wakeRaw}, cancel”, to stop it.`,
    waitingConfirmHint: vi
      ? `Nói “${wakeRaw}, đồng ý” hoặc bấm Xác nhận.`
      : `Say “${wakeRaw}, yes” or tap Confirm.`,
    rejectedNotYou: vi
      ? `Nghe thấy “${wake}”, nhưng giọng không giống của thầy cô.`
      : `Heard “${wake}”, but it did not sound like your voice.`,
    thatWasMe: vi ? "Đó là giọng của tôi" : "That was me",
    learntYourVoice: vi
      ? `${name} đã học thêm giọng của thầy cô trên thiết bị này.`
      : `${name} learnt your voice a little better on this device.`,
    enrolTitle: vi ? `Dạy ${name} nhận diện giọng của thầy cô` : `Teach ${name} your voice`,
    enrolDescription: vi
      ? `Tùy chọn: ${name} vẫn nghe “${wakeRaw}” mà không cần mẫu giọng. Khi có mẫu giọng, ${name} sẽ bỏ qua tiếng học sinh trong lớp trên mọi micro của ${app}. Mẫu giọng chỉ lưu trên thiết bị này.`
      : `Optional: ${name} already hears “${wakeRaw}” without this. With a voiceprint, ${name} ignores students’ voices across ${app} on any microphone. Your voiceprint stays on this device and is never uploaded.`,
    enrolWakeStepPrompt: (count: number, done: number) =>
      vi
        ? `Bước 2 / 2: bấm nút rồi nói rõ “${wake}” một lần. Tự động dừng sau mỗi lần. Thực hiện ${count} lần (đã xong ${done}/${count}).`
        : `Step 2 of 2: press the button, then say “${wake}” once, clearly. It stops by itself. Do it ${count} times (${done} of ${count} done).`,
    enrolSayNow: vi ? `Hãy nói “${wake}” ngay…` : `Say “${wake}” now…`,
    enrolRecordN: (n: number) => (vi ? `Thu “${wake}” lần ${n}` : `Record “${wake}” ${n}`),
    enrolDoneNote: vi
      ? `${name} hiện đang nghe “${wakeRaw}” mỗi khi mở ${app} trên thiết bị này.`
      : `${name} now listens for “${wakeRaw}” whenever ${app} is open on this device.`,
    micCheckSentence: vi
      ? `“${wake}, cộng năm điểm nói cho Minh Anh”`
      : `“${wake}, give Minh Anh five points for speaking”`,
    goodbyeDefault: vi ? `Không có gì ạ! Khi cần thầy cô cứ gọi “${wake}” nhé.` : `Anytime! Just say “${wake}” whenever you need me.`,
  };
}
