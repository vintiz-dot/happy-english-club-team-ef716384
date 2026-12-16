/**
 * Tracks when the app's own TTS or game narration is speaking aloud, plus a short
 * acoustic tail after playback stops so laptop speakers cannot trigger the "HEC"
 * wake-phrase spotter.
 *
 * Pure: imports nothing, safe in Node and browser workers.
 */

export const APP_SPEECH_TAIL_MS = 350;

let activePlayers = 0;
let lastEndedAt = 0;
let wasBrowserSynthSpeaking = false;

function checkBrowserSpeechSynthesis(now: number): boolean {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
    const speaking = !!window.speechSynthesis?.speaking;
    if (speaking) {
      wasBrowserSynthSpeaking = true;
      lastEndedAt = Math.max(lastEndedAt, now);
      return true;
    }
    if (wasBrowserSynthSpeaking) {
      wasBrowserSynthSpeaking = false;
      lastEndedAt = Math.max(lastEndedAt, now);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Marks the start of an app audio/TTS utterance. Call the returned cleanup function
 * when playback stops or aborts.
 */
export function beginAppSpeech(now = Date.now()): () => void {
  activePlayers++;
  let done = false;
  return (endNow = Date.now()) => {
    if (done) return;
    done = true;
    activePlayers = Math.max(0, activePlayers - 1);
    lastEndedAt = Math.max(lastEndedAt, endNow, now);
  };
}

/** True while app TTS / game audio is actively playing or within APP_SPEECH_TAIL_MS after it ended. */
export function isAppSpeaking(now = Date.now()): boolean {
  const synthActive = checkBrowserSpeechSynthesis(now);
  if (activePlayers > 0 || synthActive) return true;
  return lastEndedAt > 0 && now - lastEndedAt < APP_SPEECH_TAIL_MS;
}

/** Resets state between unit test cases. */
export function resetAppSpeechForTests(): void {
  activePlayers = 0;
  lastEndedAt = 0;
  wasBrowserSynthSpeaking = false;
}
