// Voice points: the close-mic check (owner, 7 Dec 2026: "listen through the lapel mic").
// src/lib/voiceAward/listener/closeMic.ts and its use in engine.ts. On the teacher's clip-on,
// a command about as loud as the wearer usually is counts as the teacher; a quieter one (a
// child further away) goes to the voiceprint check as before. Synthetic sound only.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const L = resolve(repo, "src/lib/voiceAward/listener").replace(/\\/g, "/");
const work = mkdtempSync(join(tmpdir(), "hec-voice-close-mic-"));
const out = await build({
  stdin: {
    contents: `export * from "${L}/closeMic"; export * from "${L}/engine"; export * from "${L}/calibrate";`,
    resolveDir: repo, sourcefile: "entry.ts", loader: "ts",
  },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
});
const bundle = join(work, "close-mic.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const K = await import(pathToFileURL(bundle).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

let seed = 11;
const rn = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
const burst = (sec, amp) => Float32Array.from({ length: Math.round(sec * 16000) }, (_, i) => rn() * amp * (0.5 + 0.5 * Math.sin(i / 20)));

console.log("labels");
{
  ok("Windows' USB id is ignored", K.sameMicLabel("Microphone (GCK) (301a:2021)", "Microphone (GCK)"));
  ok("'Default - ' is ignored", K.sameMicLabel("Default - Microphone (GCK)", "microphone (gck)"));
  // The lessons of 31 Dec 2026: the voiceprint was made on "Communications - ...", so the plugged-in microphone was not found.
  const ANKER = "Communications - Speakerphone (Anker PowerConf S500) (291a:3305)";
  ok("'Communications - ' is ignored", K.sameMicLabel(ANKER, "Speakerphone (Anker PowerConf S500) (291a:3305)"));
  const mics = [
    { kind: "audioinput", deviceId: "default", label: "Default - Microphone Array (Laptop)" },
    { kind: "audioinput", deviceId: "communications", label: "Communications - Microphone Array (Laptop)" },
    { kind: "audiooutput", deviceId: "o", label: "Speakerphone (Anker PowerConf S500) (291a:3305)" },
    { kind: "audioinput", deviceId: "lap", label: "Microphone Array (Laptop)" },
    { kind: "audioinput", deviceId: "ank", label: "Speakerphone (Anker PowerConf S500) (291a:3305)" },
  ];
  ok("the plugged-in microphone is found under its plain name", K.findMicByLabel(mics, ANKER)?.deviceId === "ank");
  ok("the device itself is chosen before Windows' stand-ins for it", K.findMicByLabel(mics, "Microphone Array (Laptop)")?.deviceId === "lap");
  ok("a stand-in is used when it is all there is", K.findMicByLabel(mics.slice(0, 2), "Microphone Array (Laptop)")?.deviceId === "default");
  ok("not plugged in: not found", K.findMicByLabel(mics.slice(0, 4), ANKER) === undefined && K.findMicByLabel(mics, null) === undefined);
  {
    const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
    ok("a wrong microphone is shown until the right one is back", (ctx.match(/noteMic\(/g) ?? []).length >= 4 && ctx.includes("setWrongMic(null);"));
    for (const f of ["classroom-tools/VoiceAwardTool", "voiceAward/VoiceListeningStrip", "voiceAward/VoiceMenuSection"]) {
      ok(`${f} says which microphone is wrong`, readFileSync(resolve(repo, `src/components/${f}.tsx`), "utf8").includes("data-voice-wrong-mic"));
    }
  }
  ok("two different microphones differ", !K.sameMicLabel("Microphone (GCK)", "Microphone (Anker PowerConf S500)"));
  ok("no label is never the same", !K.sameMicLabel(null, null));
  ok("a lapel receiver's name reads as clip-on", K.looksLikeClipOn("Wireless Lavalier Receiver") && K.looksLikeClipOn("Microphone (GCK)"));
  ok("a laptop or room mic does not", !K.looksLikeClipOn("Microphone Array (Realtek(R) Audio)") && !K.looksLikeClipOn("Capture Input terminal (Anker PowerConf S500)"));
}

console.log("levels");
{
  const t = new K.LevelTracker();
  for (let i = 0; i < K.LEVEL_MIN_FRAMES - 1; i++) t.push(-20);
  ok("no wearer level before 20 s of speech", t.wearerDb() === null);
  t.push(-20);
  ok("then the loud frames give it", t.wearerDb() === -20);
  // four minutes of children at -40 after the teacher: the 90th percentile stays the teacher's
  const g = new K.LevelTracker();
  for (let i = 0; i < 3000; i++) g.push(-20);
  for (let i = 0; i < 24000; i++) g.push(-40);
  ok("four minutes of quieter voices do not pull the wearer's level down", g.wearerDb() === -20, String(g.wearerDb()));
  g.reset();
  ok("forgotten after a microphone change", g.wearerDb() === null);

  const near = K.closeMicCheck(-25, -20, null);
  ok("5 dB under the wearer: close", near.close === true && near.ref === "running");
  const far = K.closeMicCheck(-38, -20, null);
  ok("18 dB under (a child a metre or two away): not close", far.close === false);
  ok("nothing to compare with: cannot tell", K.closeMicCheck(-25, null, null).close === null);
  ok("the set-up level stands in until the running one is known", K.closeMicCheck(-25, null, -21).ref === "setup" && K.closeMicCheck(-25, null, -21).close === true);
  const sunk = K.closeMicCheck(-35, -34, -20);
  ok("the running level may not sink more than 6 dB under the set-up one", sunk.refDb === -26 && sunk.close === true, JSON.stringify(sunk));
  const sunk2 = K.closeMicCheck(-38, -36, -20);
  ok("so a child heard in group work is still not close", sunk2.close === false, JSON.stringify(sunk2));
  ok("too little speech in a clip has no level", K.speechLevelDb(new Float32Array(1600)) === null);
}

console.log("verdicts");
{
  const close = { clipDb: -20, refDb: -20, ref: "running", close: true };
  const quiet = { clipDb: -40, refDb: -20, ref: "running", close: false };
  ok("close and any voice above the floor: the teacher", K.closeVerdict(close, 0.2, 0.45) === "sure");
  ok("close but plainly another voice: the card waits", K.closeVerdict(close, 0.05, 0.45) === "near");
  ok("quiet: the voiceprint decides (0.2 of 0.45 is not the teacher)", K.closeVerdict(quiet, 0.2, 0.45) === "no");
  ok("quiet but the voiceprint is sure: the teacher", K.closeVerdict(quiet, 0.5, 0.45) === "sure");
}

console.log("the engine on a clip-on");
{
  const dim = 256;
  const unit = (s) => { const v = new Float32Array(dim); v[0] = s; v[1] = Math.sqrt(1 - s * s); return v; };
  const loud = 0.3, child = 0.02;
  const reading = Float32Array.from([...burst(0.5, 0.002), ...burst(3, loud), ...burst(0.5, 0.002)]);
  const setupDb = K.speechLevelDb(reading, K.WEARER_PERCENTILE);
  ok("the set-up level of a loud reading is found", typeof setupDb === "number", String(setupDb));
  const run = async ({ amp, score, closeOn }) => {
    const prof = {
      version: 2, userId: "u", createdAt: "", embedding: Array.from(unit(1)), threshold: 0.45,
      wakeTemplates: [[new Array(26).fill(0)]], wakeThreshold: 1e9, micLabel: "Microphone (GCK)", speechDb: setupDb,
    };
    const got = { commands: [], rejected: [] };
    const eng = new K.ListenerEngine(prof, {
      onState() {}, onCommand: (c) => got.commands.push(c), onRejected: (...a) => got.rejected.push(a),
    }, {
      embed: async () => unit(score),
      closeMic: closeOn ? () => ({ on: true, sameMicAsProfile: true }) : undefined,
    });
    for (const blk of [burst(1, 0.002), burst(1.5, amp), burst(1.5, 0.002)]) for (let o = 0; o < blk.length; o += 320) eng.push(blk.subarray(o, o + 320));
    await new Promise((r) => setTimeout(r, 50));
    return got;
  };
  const a = await run({ amp: loud, score: 0.2, closeOn: true });
  ok("the wearer, voice match only 20 %: sent as the teacher", a.commands.length === 1 && !a.commands[0].unsure && a.commands[0].closeMic?.close === true, JSON.stringify(a.commands[0]?.closeMic));
  const b = await run({ amp: child, score: 0.2, closeOn: true });
  ok("a child 23 dB quieter, same voice match: not sent", b.commands.length === 0 && b.rejected[0]?.[0] === "not_teacher" && b.rejected[0]?.[3]?.close === false, JSON.stringify(b.rejected[0]));
  const c = await run({ amp: loud, score: 0.2, closeOn: false });
  ok("the same loud command on another microphone: the voiceprint alone, not sent", c.commands.length === 0 && c.rejected[0]?.[3] === undefined);
  const d = await run({ amp: loud, score: 0.35, closeOn: false });
  ok("off the clip-on a near miss still waits for Confirm (5 Dec rule unchanged)", d.commands.length === 1 && d.commands[0].unsure === true && d.commands[0].closeMic === undefined);
  const e = await run({ amp: loud, score: 0.05, closeOn: true });
  ok("loud on the clip-on but plainly another voice: the card waits", e.commands.length === 1 && e.commands[0].unsure === true);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
