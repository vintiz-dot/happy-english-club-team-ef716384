/**
 * Speaking & Arcade games voice interface.
 *
 * Uses the unified server-side neural TTS engine (`game-tts`) so every standard game
 * and every custom teacher-uploaded question set uses ONE identical studio-clear voice
 * across all browsers and devices (falling back to browser synthesis only when offline
 * or on unauthenticated preview screens).
 */
import { normalizeGameLine, playGameSpeech, prefetchGameSpeech, stopGameSpeech } from "./ttsEngine";

export function stopVoice() {
  stopGameSpeech();
}

/** Blanks read as a pause; the slides' arrows and slashes are not spoken. */
export function speakableLine(text: string): string {
  return normalizeGameLine(text);
}

export function sayAloud(text: string, o: { slow?: boolean; signal?: AbortSignal } = {}): Promise<void> {
  const line = speakableLine(text);
  if (!line) return Promise.resolve();
  return playGameSpeech(line, { slow: o.slow, signal: o.signal });
}

export { prefetchGameSpeech };
