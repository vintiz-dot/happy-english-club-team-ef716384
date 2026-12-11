/**
 * The Midnight Guest: the guests and the Inspector speak with the browser's own voice (speech synthesis, as the
 * lesson decks' Listen buttons and the speaking games do: nothing is recorded, uploaded or downloaded). Each guest
 * has a pitch and a pace of their own (cast.ts), so four pleading guests sound like four people.
 *
 * `speak` resolves when the line has been said, or after the time the line could take when the browser never
 * says it has finished. The tests say nothing at all: the line just holds the screen for a moment.
 */
const supported = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
/** The tests and the preview film set these on `window.__mg`: `fast` skips the waits, `quiet` keeps the timing but says nothing. */
const flags = (): { fast?: boolean; quiet?: boolean } => (typeof window !== "undefined" ? (window as unknown as { __mg?: { fast?: boolean; quiet?: boolean } }).__mg ?? {} : {});
const robot = () => flags().fast === true;

export function hush() {
  if (supported()) { try { window.speechSynthesis.cancel(); } catch { /* nothing was speaking */ } }
}

/** What the voice should not read out: blanks become a pause, the capitals of a shouted word are kept. */
const speakable = (text: string) => text.replace(/_{2,}/g, " ... ").replace(/\s+/g, " ").trim();

export function speak(text: string, o: { pitch?: number; rate?: number; signal?: AbortSignal; quiet?: boolean } = {}): Promise<void> {
  const line = speakable(text);
  const words = line ? line.split(" ").length : 0;
  if (!line) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let done = false;
    let limit: ReturnType<typeof setTimeout> | null = null;
    const finish = () => { if (done) return; done = true; if (limit) clearTimeout(limit); o.signal?.removeEventListener("abort", stop); resolve(); };
    const stop = () => { hush(); finish(); };
    if (o.signal?.aborted) { finish(); return; }
    o.signal?.addEventListener("abort", stop);
    if (o.quiet || flags().quiet || !supported() || robot()) { limit = setTimeout(finish, robot() ? 250 + words * 60 : 900 + words * 330); return; }
    limit = setTimeout(finish, 2500 + words * 700);
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(line);
      u.lang = "en-US";
      const voices = synth.getVoices();
      const voice = voices.find((v) => v.lang.replace("_", "-") === "en-US") ?? voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (voice) u.voice = voice;
      u.pitch = Math.max(0.4, Math.min(1.8, o.pitch ?? 1));
      u.rate = Math.max(0.6, Math.min(1.3, o.rate ?? 0.92));
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch {
      finish();
    }
  });
}

export const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
  if (signal?.aborted) { resolve(); return; }
  const t = setTimeout(resolve, robot() ? Math.min(ms, 120) : ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});
