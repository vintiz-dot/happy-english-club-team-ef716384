// The AudioWorklet processor, as source text (loaded from a Blob URL, so it
// needs no bundler support and no file in public/).
//
// ONE processor with TWO inputs (0 = teacher, 1 = room) and no outputs. Every
// process() call hands over the same 128 frames of both tracks, so frame n of
// one track and frame n of the other are the same instant on the one
// AudioContext clock: the two tracks are aligned by construction.
//
// It counts frames from its own creation and posts:
//   { type: "pcm", frame, teacher, room, missing: [bool, bool] }  every BATCH frames
//   { type: "tick", frame, time }                                   every ~0.5 s
// A missing input (unplugged, not yet connected) is sent as zeros with its
// `missing` flag set, so the timeline stays aligned. Each track is mono.
// The ticks are the engine's heartbeat: they come from the audio thread,
// which background-tab timer throttling does not slow.
//
// Two-channel kit (7 Dec 2026, twoChannel.ts): after { type: "split", on, teacherChannel }
// the teacher input's channel `teacherChannel` is the teacher track and its other
// channel goes out as `student` in the same message, frame for frame. Off (the
// default): no `student`, and the room is its channel 0.
//
// One mic, two sides (10 Dec 2026): a two-transmitter receiver (BOYALINK) always
// arrives as two channels, one transmitter per side. With the split off, channel 0
// alone was the teacher track, so a teacher wearing the transmitter on the other
// side was recorded as silence (SKY 1 8 Dec, Venus 10 Dec). With the split off the
// teacher track is now BOTH sides added together: either transmitter is heard.
// Two guards, decided on about half a second of sound (never block by block, which
// would chop a second voice in and out):
//   - the two sides are one sound (a mono mic copied to both): one side as it is,
//     not twice as loud;
//   - the two sides cancel when added (one is the other upside down): the louder one.

export const WORKLET_NAME = "hec-recorder-capture";
export const BATCH_FRAMES = 2048;

export const WORKLET_SOURCE = `
class HecRecorderCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.batch = (options && options.processorOptions && options.processorOptions.batch) || ${BATCH_FRAMES};
    this.frame = 0;
    this.fill = 0;
    this.batchStart = 0;
    this.t = new Float32Array(this.batch);
    this.r = new Float32Array(this.batch);
    this.s = new Float32Array(this.batch);
    this.mt = false; this.mr = false;
    this.forward = false;
    this.split = false; this.tc = 0;
    this.ea = 0; this.eb = 0; this.es = 0; this.one = 0;
    this.nextTick = 0;
    this.port.onmessage = (e) => {
      const d = e.data || {};
      if (d.type === "forward") this.forward = !!d.on;
      if (d.type === "split") { this.split = !!d.on; this.tc = d.teacherChannel === 1 ? 1 : 0; }
    };
  }
  // One mic, two sides: 0 = both sides added, 1 = the left side alone, 2 = the right side alone.
  mixMode(a, b) {
    let ea = 0, eb = 0, es = 0;
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = b[i], s = x + y;
      ea += x * x; eb += y * y; es += s * s;
    }
    const k = 0.995;
    this.ea = this.ea * k + ea; this.eb = this.eb * k + eb; this.es = this.es * k + es;
    const top = this.ea > this.eb ? this.ea : this.eb;
    if (top <= 0) return 0;
    // Added, two copies of one sound have 4 times the energy; two sounds that cancel have none; two different
    // voices have about the sum (1 to 2 times the louder). Entered and left at different levels, so it never flutters.
    const r = this.es / top;
    if (this.one) { if (r > 0.15 && r < 3.0) this.one = 0; }
    else if (r > 3.6 || r < 0.05) this.one = this.ea >= this.eb ? 1 : 2;   // the side is chosen once, on the way in
    return this.one;
  }
  process(inputs) {
    const n = 128;
    const split = this.split;
    const in0 = inputs[0];
    let a = in0 && in0[split ? this.tc : 0];
    const st = split ? (in0 && in0[1 - this.tc]) : null;
    const a2 = split ? null : (in0 && in0[1]);
    const b = inputs[1] && inputs[1][0];
    if (this.forward) {
      if (this.fill === 0) this.batchStart = this.frame;
      const len = (a && a.length) || (b && b.length) || n;
      let add = false;
      if (a && a2 && a2.length === a.length) {
        const mode = this.mixMode(a, a2);
        if (mode === 0) add = true; else if (mode === 2) a = a2;
      }
      for (let i = 0; i < len; i++) {
        let tv = a ? a[i] : 0;
        if (add) { tv += a2[i]; if (tv > 1) tv = 1; else if (tv < -1) tv = -1; }
        this.t[this.fill + i] = tv;
        this.r[this.fill + i] = b ? b[i] : 0;
        if (split) this.s[this.fill + i] = st ? st[i] : 0;
      }
      if (!a) this.mt = true;
      if (!b) this.mr = true;
      this.fill += len;
      if (this.fill >= this.batch) {
        const t = this.t.slice(0, this.fill), r = this.r.slice(0, this.fill);
        if (split) {
          const s = this.s.slice(0, this.fill);
          this.port.postMessage({ type: "pcm", frame: this.batchStart, teacher: t, room: r, student: s, missing: [this.mt, this.mr] }, [t.buffer, r.buffer, s.buffer]);
        } else {
          this.port.postMessage({ type: "pcm", frame: this.batchStart, teacher: t, room: r, missing: [this.mt, this.mr] }, [t.buffer, r.buffer]);
        }
        this.fill = 0; this.mt = false; this.mr = false;
      }
      this.frame += len;
    } else {
      this.frame += n;
    }
    if (this.frame >= this.nextTick) {
      this.port.postMessage({ type: "tick", frame: this.frame, time: currentTime });
      this.nextTick = this.frame + sampleRate / 2;
    }
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", HecRecorderCapture);
`;

const loaded = new WeakSet<BaseAudioContext>();

export async function loadWorklet(ctx: BaseAudioContext): Promise<void> {
  if (loaded.has(ctx)) return;
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  loaded.add(ctx);
}
