// "Heard HEC, but it did not sound like you" (5 Dec 2026): the near-miss verdict and learning from a Confirm.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const load = async (rel) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(mkdtempSync(join(tmpdir(), "voice-learn-")), "module.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const E = await load("src/lib/voiceAward/listener/engine.ts");
const L = await load("src/lib/voiceAward/listener/adapt.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const near = (a, b) => Math.abs(a - b) < 1e-6;

console.log("verdict");
ok("at the threshold: sure", E.speakerVerdict(0.4, 0.4) === "sure");
ok("just under: near", E.speakerVerdict(0.3, 0.4) === "near");
ok("at the margin: near", E.speakerVerdict(0.4 - E.NEAR_MISS_MARGIN, 0.4) === "near");
ok("further under: no", E.speakerVerdict(0.2, 0.4) === "no");
ok("never near under the floor", E.speakerVerdict(E.NEAR_MISS_FLOOR - 0.01, 0.2) === "no");
ok("NaN: no", E.speakerVerdict(NaN, 0.4) === "no");

console.log("learning");
const unit = (i, n = 8) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));
const prof = { version: 2, userId: "u", createdAt: "2026-12-01T00:00:00Z", embedding: unit(0), threshold: 0.45, shortThreshold: 0.4, wakeTemplates: [[[1]]], wakeThreshold: 3, micLabel: null };
const p1 = L.learnFromConfirmed(prof, { embedding: unit(1), score: 0.3, seconds: 2 });
const norm = Math.hypot(...p1.embedding);
ok("centre stays unit length", Math.abs(norm - 1) < 1e-4, String(norm));
ok("centre moves towards the clip", p1.embedding[1] > 0 && p1.embedding[0] < 1);
ok("short threshold drops to just under the confirmed score", near(p1.shortThreshold, 0.27), String(p1.shortThreshold));
ok("a 2 s clip leaves the 3 s threshold", near(p1.threshold, 0.45));
ok("counts what it learnt", p1.learned === 1);
ok("createdAt stays (the listener is not restarted)", p1.createdAt === prof.createdAt);
ok("wake templates untouched", p1.wakeTemplates === prof.wakeTemplates && p1.wakeThreshold === 3);
const p2 = L.learnFromConfirmed(prof, { embedding: unit(1), score: 0.3, seconds: 3.5 });
ok("a 3 s+ clip lowers both", near(p2.threshold, 0.27) && near(p2.shortThreshold, 0.27));
const p3 = L.learnFromConfirmed(prof, { embedding: unit(1), score: 0.1, seconds: 3.5 });
ok("never below the floor", p3.threshold >= L.LEARN_FLOOR && p3.shortThreshold >= L.LEARN_FLOOR);
const p4 = L.learnFromConfirmed(prof, { embedding: unit(1), score: 0.9, seconds: 3.5 });
ok("never stricter", near(p4.threshold, 0.45) && near(p4.shortThreshold, 0.4));
ok("a wrong-size embedding changes nothing", L.learnFromConfirmed(prof, { embedding: [1, 0], score: 0.3, seconds: 2 }) === prof);
ok("short threshold never above the long one", p1.shortThreshold <= p1.threshold && p2.shortThreshold <= p2.threshold);

console.log("wiring");
const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
// 10 Dec 2026: "unsure" also covers a command with no voiceprint to compare with (UNSURE_OPEN_REASON).
ok("a near-miss card waits (sure: false)", /sure: false, reason: asked\.learn \? UNSURE_VOICE_REASON : UNSURE_OPEN_REASON/.test(ctx));
ok("unsure is a near-miss or a command nobody could place", ctx.includes("const unsure = !!asked.unsure || !!asked.learn;"));
ok("an unsure command never confirms or undoes by voice", /unsure && \(action\.type === "save" \|\| action\.type === "undo"\)/.test(ctx));
ok("a saved near-miss card teaches the voiceprint", ctx.includes("if (c.learn) void learnVoice(c.learn, c.tryInfo);"));
ok("the rejection line gives the score", ctx.includes("voice match"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
