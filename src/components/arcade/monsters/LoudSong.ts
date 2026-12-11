/**
 * The Loudlings' own little sounds, made in the browser (no sound files): a note that climbs with every Hushling
 * woken in a wave, the jingle of a hatch (longer for a rare one), a tower growing, a star. The music and the
 * game's other sounds are the arcade's (world/audio.ts); this only adds the notes a monster game needs, and it
 * keeps quiet whenever the teacher has turned the sound off.
 *
 * Nothing here has been heard by the person who wrote it: the levels are careful guesses to tune in a classroom.
 */
const HZ = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
/** C major pentatonic, two and a bit octaves: any run of these sounds like a tune */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96, 98, 100];

export class LoudSong {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  /** the screen sets this from the teacher's sound choice */
  on = true;

  /** Call from a tap or a key press: a browser only lets sound start then. */
  start() {
    if (this.ctx) { void this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.ctx.destination);
    } catch { this.ctx = null; this.out = null; }
  }

  private tone(midi: number, at: number, len: number, type: OscillatorType, vol: number) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || !this.on) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = HZ(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + len + 0.03);
  }

  /** The nth Hushling of this wave woke up (1, 2, 3 ...): each one a step higher. */
  wake(n: number) {
    const m = SCALE[Math.min(SCALE.length - 1, Math.max(0, n - 1))];
    this.tone(m, 0, 0.32, "triangle", 0.3);
    this.tone(m + 12, 0.02, 0.2, "sine", 0.12);
  }

  /** A Hushling tiptoed past, still asleep: one soft low note, nothing sad. */
  tiptoe() { this.tone(57, 0, 0.25, "sine", 0.14); }

  /** A right answer, before the eggs come. */
  right() { [0, 2, 4].forEach((s, i) => this.tone(SCALE[s] , i * 0.07, 0.22, "triangle", 0.26)); }

  /** An egg cracked: three notes for a common Loudling, more for a rare one, a whole run for a legend or a new one. */
  hatch(rarity: number, isNew: boolean) {
    const steps = rarity >= 3 ? [0, 2, 4, 5, 7, 9, 10] : rarity === 2 ? [0, 2, 4, 5, 7] : [0, 2, 4];
    steps.forEach((s, i) => this.tone(SCALE[s], i * 0.085, 0.3, "triangle", 0.3));
    const end = steps.length * 0.085;
    this.tone(SCALE[steps[steps.length - 1]] + 0, end, 0.7, "sine", 0.22);
    if (isNew) [7, 9, 10, 12].forEach((s, i) => this.tone(SCALE[s], end + 0.12 + i * 0.06, 0.25, "sine", 0.18));
  }

  /** A tower's Loudling grew. */
  grow() { [0, 4, 7, 9].forEach((s, i) => this.tone(SCALE[s] - 12, i * 0.09, 0.4, "sawtooth", 0.1)); this.tone(SCALE[9], 0.36, 0.6, "triangle", 0.25); }

  /** Every Hushling of the wave woke: a quick cheer. */
  cheer() { [5, 7, 9, 10].forEach((s, i) => this.tone(SCALE[s], i * 0.06, 0.3, "triangle", 0.24)); }

  /** The nth star on the last screen (1 to 3). */
  star(n: number) { const s = [5, 7, 10][Math.max(0, Math.min(2, n - 1))]; this.tone(SCALE[s], 0, 0.5, "triangle", 0.3); this.tone(SCALE[s] + 12, 0.03, 0.4, "sine", 0.14); }

  dispose() {
    const ctx = this.ctx;
    this.ctx = null; this.out = null;
    void ctx?.close().catch(() => {});
  }
}
