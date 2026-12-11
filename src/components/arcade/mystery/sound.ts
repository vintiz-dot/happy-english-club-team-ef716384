/**
 * The Midnight Guest: every sound is made here, in the browser, from noise and a few oscillators. Nothing is
 * downloaded and nothing is recorded. The storm outside (rain, and thunder with each flash), the hotel's clock,
 * the locks, the paper of a clue, the guests filing out, the fright, and a slow plucked tune that picks up as the
 * room empties.
 *
 * NOT HEARD BY ITS AUTHOR (11 Dec 2026): written in a cloud container with no speakers. The recipes are ordinary
 * ones and everything goes through one limiter, but the levels are first guesses. Tune them in a classroom.
 *
 * `mode`: "all", "effects" (no tune, no rain) or "off". The teacher's M key steps through them.
 */
export type SoundMode = "all" | "effects" | "off";

type Ctx = AudioContext;

export class MysteryAudio {
  mode: SoundMode = "all";
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private bed: GainNode | null = null;
  private fx: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private rain: AudioBufferSourceNode | null = null;
  private tune: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private tension = 0;
  private ducked = false;
  private dead = false;

  /** Browsers only let sound start from a tap or a key: call this from one. */
  start() {
    if (this.dead || this.ctx) { void this.ctx?.resume(); return; }
    const AC = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -14; limit.knee.value = 10; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.25;
      this.master = ctx.createGain(); this.master.gain.value = 0.8;
      this.bed = ctx.createGain(); this.bed.gain.value = 1;
      this.fx = ctx.createGain(); this.fx.gain.value = 1;
      this.bed.connect(this.master); this.fx.connect(this.master); this.master.connect(limit); limit.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let b = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3.5; }
      this.apply();
    } catch { this.ctx = null; }
  }

  setMode(mode: SoundMode) { this.mode = mode; this.apply(); }
  nextMode(): SoundMode { this.setMode(this.mode === "all" ? "effects" : this.mode === "effects" ? "off" : "all"); return this.mode; }

  private apply() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.bed) return;
    this.master.gain.setTargetAtTime(this.mode === "off" ? 0 : 0.8, ctx.currentTime, 0.05);
    this.bed.gain.setTargetAtTime(this.mode === "all" ? (this.ducked ? 0.25 : 1) : 0, ctx.currentTime, 0.12);
    if (this.mode === "all") { this.startRain(); this.startTune(); } else { this.stopRain(); this.stopTune(); }
  }

  /** A voice is speaking or being listened to: the rain and the tune step back. */
  duck(on: boolean) { this.ducked = on; this.apply(); }

  /** 0 at the start of the case, 1 with two guests left: the tune quickens. */
  setTension(t: number) { this.tension = Math.max(0, Math.min(1, t)); }

  // ---------------------------------------------------------------- pieces

  private src(filter: BiquadFilterType, freq: number, q = 0.7): { n: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return null;
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    n.connect(f); f.connect(g);
    return { n, f, g };
  }

  private tone(freq: number, at: number, dur: number, peak: number, type: OscillatorType = "sine", out: GainNode | null = this.fx, glide?: number) {
    const ctx = this.ctx;
    if (!ctx || !out || this.mode === "off") return;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + dur + 0.05);
  }

  private burst(filter: BiquadFilterType, freq: number, at: number, dur: number, peak: number, q = 0.7, sweepTo?: number) {
    const ctx = this.ctx;
    const s = this.src(filter, freq, q);
    if (!ctx || !s || !this.fx || this.mode === "off") return;
    if (sweepTo) s.f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
    s.g.gain.setValueAtTime(0.0001, at);
    s.g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + Math.min(0.03, dur / 4));
    s.g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.g.connect(this.fx);
    s.n.start(at, Math.random()); s.n.stop(at + dur + 0.05);
  }

  private now() { return this.ctx?.currentTime ?? 0; }

  // ---------------------------------------------------------------- the storm and the tune (the bed)

  private startRain() {
    if (this.rain || !this.ctx || !this.bed) return;
    const s = this.src("bandpass", 2600, 0.4);
    if (!s) return;
    s.g.gain.value = 0.05;
    s.g.connect(this.bed);
    s.n.start();
    this.rain = s.n;
  }
  private stopRain() { try { this.rain?.stop(); } catch { /* already stopped */ } this.rain = null; }

  private startTune() {
    if (this.tune || !this.ctx) return;
    // D minor, plucked: a low note, two answers, a rest. The same eight steps, quicker and fuller as the room empties.
    const low = [73.42, 73.42, 87.31, 73.42, 65.41, 65.41, 82.41, 69.3];
    const high = [293.66, 349.23, 440, 349.23, 261.63, 311.13, 392, 329.63];
    const tick = () => {
      const ctx = this.ctx;
      if (!ctx || !this.bed || this.mode !== "all") return;
      const t = ctx.currentTime + 0.03;
      const i = this.step++ % 16;
      const bar = Math.floor(i / 2) % 8;
      if (i % 2 === 0) this.tone(low[bar], t, 0.9, 0.11, "triangle", this.bed);
      else this.tone(high[bar], t, 0.5, 0.045, "triangle", this.bed);
      if (this.tension > 0.45 && i % 4 === 3) this.tone(high[bar] * 1.5, t + 0.12, 0.3, 0.03, "sine", this.bed);
      if (this.tension > 0.8 && i % 2 === 0) this.tone(low[bar] * 2, t + 0.2, 0.25, 0.04, "sawtooth", this.bed);
    };
    const loop = () => { tick(); this.tune = setTimeout(loop, 620 - this.tension * 300) as unknown as ReturnType<typeof setInterval>; };
    loop();
  }
  private stopTune() { if (this.tune) clearTimeout(this.tune as unknown as number); this.tune = null; }

  // ---------------------------------------------------------------- effects

  /** Thunder: a crack, then a long low roll. `size` 0-1. */
  thunder(size = 1) {
    const t = this.now();
    this.burst("highpass", 900, t, 0.22, 0.5 * size, 0.5);
    this.burst("lowpass", 260, t + 0.05, 2.6 + size, 0.9 * size, 0.6, 60);
    this.burst("lowpass", 120, t + 0.5, 2.2 + size, 0.5 * size, 0.8, 50);
  }
  /** A far-off rumble: the gentle classes' "thunder". */
  rumble() { const t = this.now(); this.burst("lowpass", 140, t, 1.8, 0.35, 0.7, 60); }

  tick() { const t = this.now(); this.tone(1900, t, 0.035, 0.05, "square"); }
  tap() { const t = this.now(); this.tone(660, t, 0.05, 0.06, "triangle"); }

  /** The hotel's clock strikes: one deep bell. */
  bell() {
    const t = this.now();
    for (const [f, p, d] of [[110, 0.5, 2.6], [220, 0.25, 2.0], [277, 0.12, 1.6], [329.6, 0.1, 1.4], [554, 0.05, 0.9]] as const) this.tone(f, t, d, p, "sine");
    this.burst("bandpass", 900, t, 0.06, 0.12, 2);
  }

  /** A padlock springs open. */
  unlock() {
    const t = this.now();
    this.burst("bandpass", 3200, t, 0.03, 0.3, 4);
    this.burst("bandpass", 1800, t + 0.07, 0.05, 0.3, 4);
    this.tone(880, t + 0.1, 0.25, 0.08, "triangle"); this.tone(1318, t + 0.18, 0.3, 0.07, "triangle");
  }
  /** The lock is forced: a dull crunch. */
  forced() { const t = this.now(); this.burst("lowpass", 500, t, 0.3, 0.5, 1, 120); this.tone(98, t, 0.4, 0.2, "sawtooth", this.fx, 60); }

  /** A note slides under the door. */
  paper() { const t = this.now(); this.burst("highpass", 3000, t, 0.35, 0.16, 0.6, 6000); }

  /** One guest leaves: a soft knock, a little lower each time it is called in a run. */
  leave(i: number, of: number) {
    const t = this.now();
    const f = 520 - 300 * (i / Math.max(1, of));
    this.tone(f, t, 0.09, 0.045, "triangle");
  }
  /** The door shuts behind the innocent. */
  door() { const t = this.now(); this.burst("lowpass", 300, t, 0.35, 0.5, 1, 80); this.tone(70, t, 0.3, 0.25, "sine"); }

  /** A sting for the dark: a tight, low chord. */
  sting(level: 1 | 2 | 3) {
    const t = this.now();
    if (level === 1) { for (const [f, d] of [[523, 0], [494, 0.12], [466, 0.24]] as const) this.tone(f, t + d, 0.3, 0.08, "triangle"); return; }
    for (const f of [98, 116.5, 138.6, 164.8]) this.tone(f, t, level === 3 ? 2.4 : 1.6, 0.11, "sawtooth");
    if (level === 3) this.tone(1244, t, 1.8, 0.035, "sine", this.fx, 1108);
  }
  /** A heartbeat in the dark. */
  heart(beats = 3) {
    const t = this.now();
    for (let i = 0; i < beats; i++) { this.tone(58, t + i * 0.72, 0.16, 0.5, "sine", this.fx, 40); this.tone(52, t + i * 0.72 + 0.2, 0.18, 0.35, "sine", this.fx, 36); }
  }
  /** The Cake Snatcher's giggle, or a guest's laugh. */
  giggle(low = false) {
    const t = this.now();
    const base = low ? 240 : 620;
    for (let i = 0; i < 5; i++) this.tone(base * (1 + 0.12 * (i % 2)) * (1 - i * 0.04), t + i * 0.13, 0.11, 0.09, "triangle", this.fx, base * 0.8);
  }
  /** A window bangs open. */
  bang() { const t = this.now(); this.burst("lowpass", 700, t, 0.25, 0.8, 1, 90); this.burst("highpass", 2000, t + 0.02, 0.5, 0.2, 0.5); }
  /** A whoosh as something crosses the room. */
  whoosh() { const t = this.now(); this.burst("bandpass", 300, t, 0.9, 0.35, 1.2, 1800); }

  /** A drum roll before the name. */
  roll(seconds = 1.6) {
    const t = this.now();
    const n = Math.floor(seconds / 0.045);
    for (let i = 0; i < n; i++) this.burst("bandpass", 240, t + i * 0.045, 0.05, 0.08 + 0.14 * (i / n), 1.5);
  }
  /** Caught: a bright, rising chord. */
  win() {
    const t = this.now();
    for (const [f, d] of [[392, 0], [523.25, 0.12], [659.25, 0.24], [783.99, 0.36], [1046.5, 0.5]] as const) this.tone(f, t + d, 0.9, 0.12, "triangle");
    this.burst("highpass", 5000, t + 0.5, 0.8, 0.08, 0.5);
  }
  /** Got away: the tune falls. */
  lose() { const t = this.now(); for (const [f, d] of [[392, 0], [349.2, 0.25], [311.1, 0.5], [233.1, 0.8]] as const) this.tone(f, t + d, 0.9, 0.11, "triangle"); }
  /** A right reading: two soft notes up. */
  good() { const t = this.now(); this.tone(587.3, t, 0.25, 0.09, "triangle"); this.tone(880, t + 0.12, 0.4, 0.09, "triangle"); }
  /** A stamp comes down. */
  stamp() { const t = this.now(); this.burst("lowpass", 400, t, 0.18, 0.7, 1, 100); }

  dispose() {
    this.dead = true;
    this.stopRain(); this.stopTune();
    try { void this.ctx?.close(); } catch { /* closing twice is fine */ }
    this.ctx = null;
  }
}
