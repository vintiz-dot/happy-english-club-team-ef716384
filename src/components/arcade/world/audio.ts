/**
 * Hushbreakers' sound: music and effects made by the browser's own synthesiser (nothing is downloaded, nothing is
 * recorded). The one idea: at a gate of silence the music is MUFFLED, as if the Hush had its hand over it, and a
 * right answer lets it burst back out.
 *
 * NOT HEARD YET (11 Dec 2026): this was written in a sandbox with no speakers. The notes are a plain four-chord
 * loop at a low volume; M on the keyboard cycles music + effects / effects only / silent, and the choice is kept
 * on the device. Tune it by ear in a real room before trusting it.
 */
export type SoundMode = "all" | "effects" | "off";

const KEY = "hush-sound";
const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// A minor, F, C, G: root notes for the bass and the notes the arpeggio walks
const BARS: { bass: number; arp: number[] }[] = [
  { bass: 45, arp: [57, 60, 64, 69, 64, 60, 64, 72] },
  { bass: 41, arp: [57, 60, 65, 69, 65, 60, 65, 72] },
  { bass: 48, arp: [55, 60, 64, 67, 64, 60, 64, 72] },
  { bass: 43, arp: [55, 59, 62, 67, 62, 59, 62, 71] },
];

export class HushAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStep = 0;
  private step = 0;
  private noise: AudioBuffer | null = null;
  mode: SoundMode = "all";

  constructor() {
    try { const m = localStorage.getItem(KEY); if (m === "all" || m === "effects" || m === "off") this.mode = m; } catch { /* private mode */ }
  }

  /** Must be called from a tap or a key press: browsers give no sound before one. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.mode === "off" ? 0 : 0.8;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 6;
    this.master.connect(limit); limit.connect(ctx.destination);
    this.filter = ctx.createBiquadFilter(); this.filter.type = "lowpass"; this.filter.frequency.value = 9000; this.filter.Q.value = 0.6;
    this.music = ctx.createGain(); this.music.gain.value = this.mode === "all" ? 0.16 : 0;
    this.music.connect(this.filter); this.filter.connect(this.master);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextStep = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  cycle(): SoundMode {
    this.mode = this.mode === "all" ? "effects" : this.mode === "effects" ? "off" : "all";
    try { localStorage.setItem(KEY, this.mode); } catch { /* private mode */ }
    if (this.ctx && this.master && this.music) {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.mode === "off" ? 0 : 0.8, t, 0.05);
      this.music.gain.setTargetAtTime(this.mode === "all" ? 0.16 : 0, t, 0.1);
    }
    return this.mode;
  }

  /** At a gate the music goes under the Hush's hand; free of it, it opens up again. */
  hush(on: boolean) {
    if (!this.ctx || !this.filter) return;
    this.filter.frequency.setTargetAtTime(on ? 420 : 9000, this.ctx.currentTime, on ? 0.5 : 0.08);
  }

  /** While the voice is being read aloud or listened for, the music steps back. */
  duck(on: boolean) {
    if (!this.ctx || !this.music) return;
    this.music.gain.setTargetAtTime(this.mode === "all" ? (on ? 0.05 : 0.16) : 0, this.ctx.currentTime, 0.15);
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  // ------------------------------------------------------------------ the loop

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.music || ctx.state !== "running") return;
    const beat = 60 / 112 / 2; // eighth notes at 112
    while (this.nextStep < ctx.currentTime + 0.3) {
      const t = this.nextStep;
      const bar = BARS[Math.floor(this.step / 8) % BARS.length];
      const s = this.step % 8;
      this.tone(NOTE(bar.arp[s]), t, beat * 0.9, "triangle", 0.22, this.music);
      if (s % 2 === 0) this.tone(NOTE(bar.bass), t, beat * 1.7, "sawtooth", 0.2, this.music, 520);
      if (s % 4 === 0) this.kick(t, 0.5, this.music);
      if (s % 2 === 1) this.hiss(t, 0.035, 0.05, 7000, this.music);
      this.nextStep += beat;
      this.step++;
    }
  }

  private tone(freq: number, at: number, len: number, type: OscillatorType, vol: number, out: AudioNode | null, cutoff?: number, slideTo?: number) {
    const ctx = this.ctx;
    if (!ctx || !out) return;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(out);
    o.start(at); o.stop(at + len + 0.03);
  }

  private kick(at: number, vol: number, out: AudioNode | null) { this.tone(150, at, 0.2, "sine", vol, out, undefined, 42); }

  private hiss(at: number, len: number, vol: number, freq: number, out: AudioNode | null, sweepTo?: number) {
    const ctx = this.ctx;
    if (!ctx || !out || !this.noise) return;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.setValueAtTime(freq, at); f.Q.value = 0.9;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(at, Math.random() * 0.5); src.stop(at + len + 0.02);
  }

  private fx(play: (t: number, out: AudioNode) => void) {
    if (!this.ctx || !this.master || this.mode === "off" || this.ctx.state !== "running") return;
    play(this.ctx.currentTime + 0.01, this.master);
  }

  // ------------------------------------------------------------------ effects

  /** A gate breaks: a crack of noise, a thump, and four notes running up. */
  smash() {
    this.fx((t, out) => {
      this.hiss(t, 0.6, 0.5, 900, out, 6000);
      this.kick(t, 0.7, out);
      [72, 76, 79, 84].forEach((n, i) => this.tone(NOTE(n), t + 0.05 + i * 0.07, 0.32, "triangle", 0.3, out));
    });
  }
  /** Not yet: two soft low notes, never a buzzer. */
  notYet() { this.fx((t, out) => { this.tone(NOTE(55), t, 0.16, "triangle", 0.25, out); this.tone(NOTE(52), t + 0.14, 0.26, "triangle", 0.25, out); }); }
  tap() { this.fx((t, out) => this.tone(NOTE(81), t, 0.06, "sine", 0.18, out)); }
  tick() { this.fx((t, out) => this.tone(NOTE(88), t, 0.04, "square", 0.08, out)); }
  gem() { this.fx((t, out) => { this.tone(NOTE(88), t, 0.07, "sine", 0.2, out); this.tone(NOTE(93), t + 0.06, 0.12, "sine", 0.2, out); }); }
  crateDrop() { this.fx((t, out) => [0, 0.12, 0.24].forEach((d) => this.tone(120, t + d, 0.18, "sine", 0.4, out, undefined, 48))); }
  crateOpen(good: boolean) {
    this.fx((t, out) => {
      const notes = good ? [72, 76, 79, 84, 88] : [70, 67, 63, 58];
      notes.forEach((n, i) => this.tone(NOTE(n), t + i * 0.06, 0.3, good ? "triangle" : "sawtooth", good ? 0.28 : 0.14, out, good ? undefined : 900));
      if (good) this.hiss(t, 0.5, 0.12, 6000, out, 11000);
    });
  }
  /** The horn fires: a short rising whoosh and a low thump. */
  launch() { this.fx((t, out) => { this.hiss(t, 0.35, 0.3, 500, out, 4200); this.kick(t, 0.5, out); }); }
  /** A boom strikes the fort: a dull knock, louder for a harder hit (0 to 1). */
  thud(power: number) { this.fx((t, out) => { this.tone(90, t, 0.16, "sine", 0.15 + 0.3 * Math.max(0, Math.min(1, power)), out, undefined, 40); this.hiss(t, 0.12, 0.1 + 0.15 * power, 700, out); }); }
  /** A bell rings free: a struck bell, a higher one for each bell of the turn (0, 1, 2). */
  bell(n: number) {
    this.fx((t, out) => {
      const f = NOTE([79, 83, 86][Math.max(0, Math.min(2, n))]);
      [[1, 0.3, 1.5], [2.01, 0.16, 1.1], [2.76, 0.1, 0.8], [5.4, 0.05, 0.4]].forEach(([k, vol, len]) => this.tone(f * k, t, len, "sine", vol, out));
    });
  }
  bossHit() { this.fx((t, out) => { this.kick(t, 0.9, out); this.hiss(t, 0.8, 0.5, 300, out, 2400); this.tone(NOTE(48), t, 0.5, "sawtooth", 0.25, out, 600); }); }
  /** The Hush falls: a rising sweep and a major chord, twice. */
  win() {
    this.fx((t, out) => {
      this.hiss(t, 1.4, 0.4, 400, out, 9000);
      [[60, 64, 67, 72], [65, 69, 72, 77], [67, 71, 74, 79], [72, 76, 79, 84]].forEach((ch, i) => ch.forEach((n) => this.tone(NOTE(n), t + 0.2 + i * 0.28, i === 3 ? 1.4 : 0.3, "triangle", 0.2, out)));
    });
  }
}
