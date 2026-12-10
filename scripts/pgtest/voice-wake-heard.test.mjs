// "HEC" heard animation (5 Dec 2026): the wake emitter, the provider hook and the burst's mount.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const load = async (rel) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(mkdtempSync(join(tmpdir(), "voice-wake-heard-")), "module.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const W = await load("src/lib/voiceAward/wakeHeard.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

W.resetWakeHeard();
const got = [];
const off = W.onWakeHeard((at) => got.push(at));
ok("first HEC plays", W.announceWakeHeard(10_000) === true && got.length === 1);
ok("a second HEC inside the gap does not replay", W.announceWakeHeard(10_000 + W.WAKE_HEARD_GAP_MS - 1) === false && got.length === 1);
ok("a HEC after the gap plays again", W.announceWakeHeard(10_000 + W.WAKE_HEARD_GAP_MS) === true && got.length === 2);
W.onWakeHeard(() => { throw new Error("bad"); });
ok("a throwing listener does not stop the others", W.announceWakeHeard(50_000) === true && got.length === 3);
off();
W.announceWakeHeard(90_000);
ok("unsubscribed listener hears nothing", got.length === 3);

const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
ok("provider announces on the listener's recording state", /if \(st === "recording"\) announceWakeHeard\(\)/.test(ctx));
ok("provider mounts the burst for staff", ctx.includes("{allowed && <HecHeardBurst />}"));
const engine = readFileSync(resolve(repo, "src/lib/voiceAward/listener/engine.ts"), "utf8");
// 10 Dec 2026: two places, the wake word or phrase (startRecording) and the talk key (talk).
ok("engine enters recording only for a heard wake word or the talk key (two places)", (engine.match(/onState\("recording"\)/g) || []).length === 2
  && /private startRecording\([^)]*\): void \{[\s\S]*?onState\("recording"\)/.test(engine) && /talk\(by[\s\S]*?onState\("recording"\)/.test(engine));
const burst = readFileSync(resolve(repo, "src/components/voiceAward/HecHeardBurst.tsx"), "utf8");
ok("burst never takes a tap and is hidden from screen readers", burst.includes("pointer-events-none") && burst.includes("aria-hidden"));
ok("burst follows the motion level", burst.includes("useMotionLevel"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
