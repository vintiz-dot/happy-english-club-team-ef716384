// Voice points: the phrase spotter (src/lib/voiceAward/kws), owner 10 Dec 2026 ("Say HEC, no set-up").
//
// Part 1 is pure: the phrases are spelled with word pieces the model has, the model files are the ones the
// code expects (exact bytes), the keyword graph matches and falls back as it should, the streaming features do
// not depend on how the sound is cut up, and frame counts become stream positions.
//
// Part 2 is SPEECH: six short synthetic sentences (text-to-speech, fixtures/voice-kws-clips.json, no person's
// voice) run through the real model files in public/voice-kws with onnxruntime-web (wasm) in node, the same
// code path as the browser's worker. "Heck add five points to Bella" must be heard as HEC ADD, "What the heck
// is that noise outside?" must not be heard at all. Then the whole listening engine hears a command in a stream.
//
// What this does not show: how often it hears a teacher in a noisy room. On 384 synthetic sentences in 11
// voices (10 Dec 2026, outside the repo) it caught 93% clean and 85-88% with children's babble 15 dB under,
// with 0-2% false alarms. Real figures come from the record of tries (voice_point_tries).
import { build } from "esbuild";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const V = resolve(repo, "src/lib/voiceAward").replace(/\\/g, "/");
const work = mkdtempSync(join(tmpdir(), "hec-voice-kws-"));
const out = await build({
  stdin: {
    contents: `
      export * from "${V}/kws/spotter"; export * from "${V}/kws/phrases"; export * from "${V}/kws/contextGraph";
      export * from "${V}/kws/fbankStream"; export * from "${V}/kws/stream"; export * from "${V}/kws/modelFiles";
      export * from "${V}/listener/engine";`,
    resolveDir: repo, sourcefile: "entry.ts", loader: "ts",
  },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
});
const bundle = join(work, "kws.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const K = await import(pathToFileURL(bundle).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const P = resolve(repo, "public/voice-kws");

// ------------------------------------------------------------------ part 1
console.log("phrases and files");
const tokensText = readFileSync(join(P, "tokens.txt"), "utf8");
const tokens = K.parseTokens(tokensText);
ok("tokens.txt has the model's 500 word pieces", tokens.size === 500 && tokens.get("<blk>") === 0, String(tokens.size));
const phrases = K.spotPhrases();
const missing = [...new Set(phrases.flatMap((p) => p.pieces))].filter((s) => !tokens.has(s));
ok("every word piece of every phrase is in tokens.txt", missing.length === 0, missing.join(" "));
ok("7 spellings of HEC x 16 command words", phrases.length === Object.keys(K.WAKE_SPELLINGS).length * Object.keys(K.COMMAND_WORDS).length && phrases.length === 112, String(phrases.length));
ok("the teacher's words are all there", ["ADD", "GIVE", "TAKE", "YES", "NO", "UNDO", "CANCEL"].every((w) => phrases.some((p) => p.phrase === `HEC ${w}`)));
ok("a phrase is never the wake word alone", phrases.every((p) => p.pieces.length > p.wakePieces && p.wakePieces >= 2));
const gp = K.graphPhrases(tokens);
ok("the reported phrase carries the wake word's length", K.hitWake(gp[0].phrase).phrase === phrases[0].phrase && K.hitWake(gp[0].phrase).wakePieces === phrases[0].wakePieces);
ok("hitWake reads a plain phrase too", K.hitWake("HEC ADD").wakePieces === 1 && K.hitWake("HEC ADD|4").wakePieces === 4);
let threw = false;
try { K.graphPhrases(new Map()); } catch { threw = true; }
ok("a model without a needed word piece is refused, not half used", threw);
for (const [key, f] of Object.entries(K.KWS_FILES)) {
  ok(`${f.path} is ${f.bytes} bytes, as modelFiles.ts says`, statSync(join(P, f.path)).size === f.bytes, String(statSync(join(P, f.path)).size));
}
ok("total bytes add up", K.KWS_TOTAL_BYTES === Object.values(K.KWS_FILES).reduce((a, f) => a + f.bytes, 0));
const readme = readFileSync(join(P, "README.md"), "utf8");
ok("the model's source and licence are written beside it", readme.includes(K.KWS_MODEL_NAME) && /Apache-2\.0/.test(readme));
const ignore = readFileSync(resolve(repo, ".gitignore"), "utf8");
ok(".gitignore keeps *.onnx out and lets only this model in", /^\*\.onnx$/m.test(ignore) && /^!public\/voice-kws\/\*\.onnx$/m.test(ignore));
const sw = readFileSync(resolve(repo, "public/service-worker.js"), "utf8");
ok("the service worker leaves /voice-kws/ alone (the app keeps its own copy)", /pathname\.startsWith\("\/voice-kws\/"\)/.test(sw) && /cache\.startsWith\("hec-"\)/.test(sw));

console.log("keyword graph");
{
  const g = new K.ContextGraph([{ tokens: [1, 2, 3], phrase: "ABC" }, { tokens: [1, 4], phrase: "AD" }, { tokens: [2, 3], phrase: "BC" }], 2, 0.1);
  let st = g.root, total = 0;
  for (const t of [1, 2, 3]) { const r = g.forwardOneStep(st, t); st = r.state; total += r.score; }
  ok("a whole phrase collects its boost and ends", g.matched(st)?.phrase === "ABC" && total > 0, String(total));
  const off = g.forwardOneStep(g.forwardOneStep(g.root, 1).state, 9);
  ok("leaving a phrase gives the boost back", off.state === g.root && off.score < 0);
  let s2 = g.root;
  for (const t of [1, 2]) s2 = g.forwardOneStep(s2, t).state;
  ok("half a phrase is not a match", g.matched(s2) === null);
  const viaFail = g.forwardOneStep(s2, 3).state;
  ok("the longer phrase wins when both end", g.matched(viaFail)?.phrase === "ABC");
  let s3 = g.root;
  for (const t of [1, 4]) s3 = g.forwardOneStep(s3, t).state;
  ok("a second phrase with the same start", g.matched(s3)?.phrase === "AD");
}

console.log("features and stream positions");
{
  const n = 16000;
  const x = new Float32Array(n).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000) + 0.01 * Math.sin(i * 1.7));
  const a = new K.FbankStream(); a.accept(x);
  const b = new K.FbankStream();
  for (let o = 0; o < n; o += 333) b.accept(x.subarray(o, Math.min(n, o + 333)));
  let same = a.frames === b.frames && a.frames > 90, worst = 0;
  for (let f = 0; f < Math.min(a.frames, b.frames); f++) {
    const ra = a.row(f), rb = b.row(f);
    for (let k = 0; k < K.KWS_FBANK_DIM; k++) worst = Math.max(worst, Math.abs(ra[k] - rb[k]));
  }
  ok("the same sound cut in 333-sample pieces gives the same features", same && worst < 1e-4, `frames ${a.frames}/${b.frames}, worst ${worst}`);
  ok("80 numbers a frame, every 10 ms", a.row(0).length === 80 && Math.abs(a.frames - 100) <= 2, String(a.frames));
  a.reset();
  ok("reset forgets the sound", a.frames === 0);
  const calls = [];
  const fake = { reset: () => calls.push("reset"), accept: async () => [{ phrase: "HEC ADD|2", tokens: [5, 6, 7, 8, 9], frames: [10, 12, 15, 16, 17], prob: 0.4 }] };
  const st = new K.SpotStream(fake);
  const r1 = await st.accept(new Float32Array(10), 48000, true);
  ok("a fresh piece starts the spotter again", calls.length === 1);
  ok("frames become stream positions (40 ms a frame, from where the stretch began)",
    r1[0].phrase === "HEC ADD" && r1[0].wakeStart === 48000 + 10 * 640 && r1[0].wakeEnd === 48000 + 12 * 640 && r1[0].end === 48000 + 17 * 640, JSON.stringify(r1[0]));
  const r2 = await st.accept(new Float32Array(10), 50560, false);
  ok("the next piece of the same stretch keeps its start", calls.length === 1 && r2[0].wakeStart === 48000 + 10 * 640);
}

// ------------------------------------------------------------------ part 2
console.log("speech through the real model");
const ort = await import(pathToFileURL(resolve(repo, "node_modules/onnxruntime-web/dist/ort.wasm.min.mjs")).href);
ort.env.wasm.numThreads = 1;
const sessions = await K.createSessions(ort, {
  encoder: new Uint8Array(readFileSync(join(P, K.KWS_FILES.encoder.path))),
  decoder: new Uint8Array(readFileSync(join(P, K.KWS_FILES.decoder.path))),
  joiner: new Uint8Array(readFileSync(join(P, K.KWS_FILES.joiner.path))),
});
const M = K.KWS_MODEL;
const stateInputs = M.numEncoderLayers.reduce((a, b) => a + b, 0) * 6 + 2;
ok("the encoder takes the sound and the memory KWS_MODEL describes", sessions.encoder.inputNames.length === 1 + stateInputs && sessions.encoder.outputNames.length === 1 + stateInputs, String(sessions.encoder.inputNames.length));
const graph = new K.ContextGraph(gp, K.KWS_BOOST, K.KWS_THRESHOLD);
const newSpotter = () => new K.PhraseSpotter(ort, sessions, graph, { unkId: tokens.get("<unk>") });
const fx = JSON.parse(readFileSync(resolve(here, "fixtures/voice-kws-clips.json"), "utf8"));
const unmu = (b64) => {
  const u = Buffer.from(b64, "base64");
  const out = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) { const m = u[i] / 127.5 - 1; out[i] = Math.sign(m) * (Math.pow(256, Math.abs(m)) - 1) / 255; }
  return out;
};
const padded = (w, before = 8000, after = 24000) => { const x = new Float32Array(before + w.length + after); x.set(w, before); return x; };
const clips = fx.clips.map((c) => ({ ...c, wave: unmu(c.mulaw) }));
let cpu = 0, dur = 0;
for (const c of clips) {
  const sp = newSpotter();
  const x = padded(c.wave);
  const heard = [];
  const t0 = performance.now();
  for (let o = 0; o < x.length; o += 1600) for (const h of await sp.accept(x.subarray(o, Math.min(x.length, o + 1600)))) heard.push(h);
  cpu += performance.now() - t0; dur += x.length / 16000;
  const names = heard.map((h) => K.hitWake(h.phrase).phrase);
  if (c.expect) {
    ok(`"${c.text}" is heard as ${c.expect}`, names.length === 1 && names[0] === c.expect, names.join(",") || "nothing");
    const h = heard[0];
    if (h) ok("  its pieces are in time order, inside the clip", h.frames.every((f, i) => i === 0 || f >= h.frames[i - 1]) && h.frames[0] * 0.04 > 0.3 && h.frames[h.frames.length - 1] * 0.04 < 0.5 + c.seconds + 0.3 && h.prob >= K.KWS_THRESHOLD, `${(h.frames[0] * 0.04).toFixed(2)}-${(h.frames[h.frames.length - 1] * 0.04).toFixed(2)} s, p ${h.prob.toFixed(2)}`);
  } else ok(`"${c.text}" is not heard as a command`, names.length === 0, names.join(","));
}
console.log(`        the spotter used ${((100 * cpu) / 1000 / dur).toFixed(1)}% of the sound's length (wasm, one thread, this machine)`);
{
  const sp = newSpotter();
  const a = padded(clips[0].wave), b = padded(clips[1].wave);
  const both = new Float32Array(a.length + b.length); both.set(a, 0); both.set(b, a.length);
  const names = [];
  for (let o = 0; o < both.length; o += 2560) for (const h of await sp.accept(both.subarray(o, Math.min(both.length, o + 2560)))) names.push(K.hitWake(h.phrase).phrase);
  ok("two commands in one stream are heard one after the other", names.join(",") === `${clips[0].expect},${clips[1].expect}`, names.join(","));
  sp.reset();
  const again = [];
  for (let o = 0; o < a.length; o += 2560) for (const h of await sp.accept(a.subarray(o, Math.min(a.length, o + 2560)))) again.push(h);
  ok("after reset() the frame count starts at 0 again", again.length === 1 && again[0].frames[0] * 0.04 < 1.2, again.length ? (again[0].frames[0] * 0.04).toFixed(2) : "nothing");
}

console.log("the engine hears a command in a stream (no voiceprint, no set-up)");
{
  const noise = (n, amp, seed = 1) => { let s = seed; const x = new Float32Array(n); for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; x[i] = amp * (s / 0x3fffffff - 1); } return x; };
  const run = async (wave, hooks = {}) => {
    const ev = { states: [], heard: [], commands: [], rejected: [] };
    const stream = new K.SpotStream(newSpotter());
    const waiting = new Set();
    const spot = { accept(s, at, fresh) { const p = stream.accept(s, at, fresh); waiting.add(p); p.finally(() => waiting.delete(p)); return p; } };
    const eng = new K.ListenerEngine(null, {
      onState: (s) => ev.states.push(s),
      onCommand: (c) => ev.commands.push(c),
      onRejected: (...a) => ev.rejected.push(a),
      onHeard: (h) => ev.heard.push(h),
    }, { spot, ...hooks });
    for (let o = 0; o < wave.length; o += 1600) {
      eng.push(wave.subarray(o, Math.min(wave.length, o + 1600)));
      while (waiting.size) await Promise.all([...waiting]); // a machine that keeps up
    }
    return { ev, eng };
  };
  const lead = 32000, tail = 40000;
  const cmd = clips[0];
  const wave = new Float32Array(lead + cmd.wave.length + tail);
  wave.set(noise(wave.length, 0.0008));
  for (let i = 0; i < cmd.wave.length; i++) wave[lead + i] += cmd.wave[i];
  const { ev, eng } = await run(wave);
  ok("the phrase is heard once", ev.heard.length === 1 && ev.heard[0].trigger === "phrase" && ev.heard[0].phrase === cmd.expect, JSON.stringify(ev.heard));
  ok("the old wake word is not run at all", eng.wakeChecks === 0);
  const c = ev.commands[0];
  ok("one clip is sent", ev.commands.length === 1 && ev.rejected.length === 0);
  if (c) {
    const secs = c.durationMs / 1000;
    ok("it holds the whole command, from before HEC to after the last word", secs >= cmd.seconds - 0.25 && secs <= cmd.seconds + 0.9, `${secs.toFixed(2)} s for a ${cmd.seconds} s sentence`);
    ok("with nothing to tell who spoke it is unsure: the card will wait for a tap", c.unsure === true && c.trigger === "phrase" && c.phrase === cmd.expect && Number.isNaN(c.speakerScore) && !c.embedding);
    ok("it is a WAV", Buffer.from(c.wavBase64, "base64").subarray(0, 4).toString() === "RIFF");
  }
  ok("then it listens again", ev.states.includes("recording") && ev.states[ev.states.length - 1] === "listening", ev.states.join(","));

  const neg = clips.find((k) => !k.expect && /heck/.test(k.text));
  const w2 = new Float32Array(lead + neg.wave.length + tail);
  w2.set(noise(w2.length, 0.0008, 7));
  for (let i = 0; i < neg.wave.length; i++) w2[lead + i] += neg.wave[i];
  const r2 = await run(w2);
  ok(`"${neg.text}" starts nothing`, r2.ev.heard.length === 0 && r2.ev.commands.length === 0 && !r2.ev.states.includes("recording"));

  // The short ones: "HEC yes" must not be thrown away as too short.
  const yes = clips.find((k) => k.expect === "HEC YES");
  const w3 = new Float32Array(lead + yes.wave.length + tail);
  w3.set(noise(w3.length, 0.0008, 3));
  for (let i = 0; i < yes.wave.length; i++) w3[lead + i] += yes.wave[i];
  const r3 = await run(w3);
  ok(`"${yes.text}" (${yes.seconds} s) is sent, not dropped as too short`, r3.ev.commands.length === 1 && r3.ev.commands[0].phrase === "HEC YES" && r3.ev.rejected.length === 0, JSON.stringify(r3.ev.rejected));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
