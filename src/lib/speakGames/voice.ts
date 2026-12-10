/**
 * Speaking games: the screen's own voice (the browser's speech synthesis, as the lesson decks' Listen buttons:
 * nothing is recorded, uploaded or re-hosted). Used to read a task to a class still learning to read, and for
 * the "Hear it" power-up. `sayAloud` resolves when the voice has finished, so the game never listens to itself.
 */
const supported = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

export function stopVoice() {
  if (supported()) { try { window.speechSynthesis.cancel(); } catch { /* nothing was speaking */ } }
}

/** Blanks read as a pause; the slides' arrows and slashes are not spoken. */
export function speakableLine(text: string): string {
  return text.replace(/_{2,}/g, " ... ").replace(/[→⟶]/g, ", ").replace(/\s\/\s/g, ", ").replace(/\s+/g, " ").trim();
}

export function sayAloud(text: string, o: { slow?: boolean; signal?: AbortSignal } = {}): Promise<void> {
  const line = speakableLine(text);
  if (!supported() || !line) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(limit); o.signal?.removeEventListener("abort", stop); resolve(); };
    const stop = () => { stopVoice(); finish(); };
    // Some browsers never fire "end" (a voice that failed to load): never wait longer than the line could take.
    const limit = setTimeout(finish, 2500 + line.split(" ").length * 700);
    if (o.signal?.aborted) { finish(); return; }
    o.signal?.addEventListener("abort", stop);
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(line);
      u.lang = "en-US";
      const voice = synth.getVoices().find((v) => v.lang.replace("_", "-") === "en-US") ?? synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("en"));
      if (voice) u.voice = voice;
      u.rate = o.slow ? 0.75 : 0.92;
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch {
      finish();
    }
  });
}
