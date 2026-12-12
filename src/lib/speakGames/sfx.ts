/**
 * Speaking games: the games' own sounds (game feel, 11 Dec 2026). Every sound is made here with Web Audio (no
 * sound files to download), is short (under a second), and follows the app's sound setting: the person's own
 * choice, else on for children and off for staff and parents (src/lib/soundManager.ts), at the stored volume.
 *
 * The one rule that matters most: a game never plays a sound while the microphone is listening, so the speech
 * engine never hears the game instead of the child. The screens call these only at a verdict, at the countdown,
 * on a chest, on a square and at the end, all moments when nothing is listening.
 *
 * Nothing loops, nothing plays before the child's own tap on Play (a game opens only from that tap).
 */
import { soundManager } from "@/lib/soundManager";

type Wave = OscillatorType;

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!soundManager.isEnabled()) return null;
  if (!ctx) {
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

/** One note: a quick attack and a soft tail, never louder than the stored volume. */
function note(freq: number, start: number, length: number, o: { wave?: Wave; gain?: number; slideTo?: number } = {}) {
  const a = audio();
  if (!a) return;
  try {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = o.wave ?? "sine";
    const t = a.currentTime + start;
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + length);
    const peak = Math.max(0.0001, soundManager.getVolume() * (o.gain ?? 0.35));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(g);
    g.connect(a.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  } catch {
    /* no sound on this device; the game is the same without it */
  }
}

// A major pentatonic scale from C5: a run of right answers climbs it, so the child hears the run growing.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export const sfx = {
  /** 3, 2, 1 */
  count() { note(660, 0, 0.12, { wave: "triangle", gain: 0.3 }); },
  /** and go */
  go() { note(880, 0, 0.08, { wave: "triangle", gain: 0.3 }); note(1320, 0.07, 0.22, { wave: "triangle", gain: 0.3 }); },
  /** a right answer; the note climbs with the run (`run` is the run including this answer) */
  right(run = 1) {
    const i = Math.max(0, Math.min(SCALE.length - 2, run - 1));
    note(SCALE[i], 0, 0.14, { gain: 0.32 });
    note(SCALE[i + 1] * 1.5, 0.07, 0.24, { gain: 0.22 });
  },
  /** not yet: soft and low, never a buzzer (a miss is a step, not a punishment) */
  miss() { note(392, 0, 0.16, { wave: "triangle", gain: 0.16 }); note(330, 0.12, 0.22, { wave: "triangle", gain: 0.14 }); },
  /** a run milestone (3, 5, 8, 12 in a row) */
  milestone() { [0, 1, 2, 3].forEach((n) => note([523.25, 659.25, 783.99, 1046.5][n], n * 0.07, 0.2, { wave: "triangle", gain: 0.28 })); },
  /** seconds added to the Sprint clock */
  bonus() { note(700, 0, 0.18, { wave: "sine", gain: 0.25, slideTo: 1400 }); },
  /** passing your own best score in the middle of a game */
  best() { [0, 1, 2].forEach((n) => note([783.99, 987.77, 1318.51][n], n * 0.09, 0.26, { wave: "triangle", gain: 0.3 })); },
  /** a chest opening */
  chest() { note(300, 0, 0.18, { wave: "triangle", gain: 0.22, slideTo: 600 }); },
  /** coins pouring in: a few clinks, more for a bigger chest */
  coins(n: number) {
    const clinks = Math.max(2, Math.min(7, Math.round(n / 10)));
    for (let i = 0; i < clinks; i++) note(1800 + (i % 3) * 260, 0.12 + i * 0.055, 0.09, { wave: "square", gain: 0.06 });
  },
  /** the golden chest's shimmer */
  golden() { [0, 1, 2, 3, 4].forEach((n) => note(1046.5 * (1 + n * 0.25), n * 0.05, 0.3, { gain: 0.16 })); },
  /** the clock has run out */
  timeUp() { note(440, 0, 0.5, { wave: "triangle", gain: 0.25, slideTo: 330 }); },
  /** a square picked on the class board */
  pick() { note(520, 0, 0.1, { wave: "triangle", gain: 0.22, slideTo: 780 }); },
  /** a hidden twist turned over (double, steal, lucky) */
  twist() { note(392, 0, 0.12, { wave: "square", gain: 0.08 }); note(523.25, 0.1, 0.12, { wave: "square", gain: 0.08 }); note(783.99, 0.2, 0.3, { wave: "triangle", gain: 0.25 }); },
  /** the other team may steal it */
  steal() { note(330, 0, 0.12, { wave: "sawtooth", gain: 0.06 }); note(440, 0.12, 0.2, { wave: "sawtooth", gain: 0.06 }); },
  /** the end of a good game */
  win() { [0, 1, 2, 3, 4].forEach((n) => note([523.25, 659.25, 783.99, 1046.5, 1318.51][n], n * 0.1, n === 4 ? 0.6 : 0.2, { wave: "triangle", gain: 0.28 })); },
};
