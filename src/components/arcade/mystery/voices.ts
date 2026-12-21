/**
 * The Midnight Guest & Case Files voice runner.
 *
 * Routes all clue and character narration through the unified server-side `game-tts`
 * studio voice so every device and custom set sounds identical (no robotic browser voices).
 * Keeps the `window.__mg.fast` / `quiet` preview & test flags intact so automated tests
 * run deterministically without audio.
 */
import { normalizeGameLine, playGameSpeech, stopGameSpeech } from "@/lib/speakGames/ttsEngine";

/** The tests and the preview film set these on `window.__mg`: `fast` skips the waits, `quiet` keeps the timing but says nothing. */
const flags = (): { fast?: boolean; quiet?: boolean } =>
  typeof window !== "undefined" ? (window as unknown as { __mg?: { fast?: boolean; quiet?: boolean } }).__mg ?? {} : {};
const robot = () => flags().fast === true;

export function hush() {
  stopGameSpeech();
}

/** What the voice should not read out: blanks become a pause, the capitals of a shouted word are kept. */
const speakable = (text: string) => normalizeGameLine(text);

export function speak(
  text: string,
  o: { pitch?: number; rate?: number; signal?: AbortSignal; quiet?: boolean } = {},
): Promise<void> {
  const line = speakable(text);
  const words = line ? line.split(" ").length : 0;
  if (!line) return Promise.resolve();

  if (o.quiet || flags().quiet || robot()) {
    return new Promise<void>((resolve) => {
      if (o.signal?.aborted) { resolve(); return; }
      const t = setTimeout(resolve, robot() ? 250 + words * 60 : 900 + words * 330);
      o.signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
    });
  }

  // Map character pitch & rate cues onto distinct natural studio paces so suspects and the Inspector have distinct voices.
  const effectiveRate = (o.rate ?? 1) * (o.pitch != null ? 0.9 + (o.pitch - 0.85) * 0.35 : 1);
  const pace = effectiveRate <= 0.88 ? "slow" : effectiveRate >= 1.03 ? "brisk" : "normal";
  return playGameSpeech(line, { pace, signal: o.signal });
}

export const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) { resolve(); return; }
    const t = setTimeout(resolve, robot() ? Math.min(ms, 120) : ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
