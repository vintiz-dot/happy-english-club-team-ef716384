// Voice points: the talk key from any window on the classroom laptop (owner's outside review, 11 Dec 2026:
// "the F9 talk key only works when the browser window has keyboard focus ... pair it with a wireless clicker").
//
//   - which keys the laptop's app may take from the whole laptop (the function keys, a clicker's Page Up / Page
//     Down, the media and volume buttons, the number pad), and never a letter, a digit, an arrow or a full stop;
//   - the website's list and the app's list are the SAME list, key by key;
//   - the app asks Windows for the key, gives it back, changes it, and says so when another program holds it;
//   - a held key (it repeats) is one press; a press in another window of the app (the board window) counts for
//     any key, never with Ctrl or Alt, never as a repeat;
//   - the page names the key only while voice points listens, gives it back while a new key is being picked,
//     and a press from the app starts a command by the same path as a press on the page;
//   - the card says where the key works.
//
// node scripts/pgtest/voice-talk-key-anywhere.test.mjs
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const V = resolve(repo, "src/lib/voiceAward").replace(/\\/g, "/");
const work = mkdtempSync(join(tmpdir(), "hec-voice-talk-anywhere-"));
const out = await build({
  stdin: { contents: `export * from "${V}/talkKey";`, resolveDir: repo, sourcefile: "entry.ts", loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
});
const bundle = join(work, "talkkey.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const W = await import(pathToFileURL(bundle).href);
const require = createRequire(import.meta.url);
const A = require(resolve(repo, "classroom-laptop/lib/talkKey.cjs"));

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

console.log("\n1. which keys work from any window");
{
  eq("F9 and the other function keys", ["F1", "F9", "F12", "F13", "F24"].map(A.acceleratorFor), ["F1", "F9", "F12", "F13", "F24"]);
  eq("no F0, no F25", [A.acceleratorFor("F0"), A.acceleratorFor("F25")], [null, null]);
  eq("a clicker's two buttons", [A.acceleratorFor("PageDown"), A.acceleratorFor("PageUp")], ["PageDown", "PageUp"]);
  eq("a Bluetooth remote's buttons", ["MediaPlayPause", "MediaTrackNext", "MediaTrackPrevious", "AudioVolumeUp"].map(A.acceleratorFor), ["MediaPlayPause", "MediaNextTrack", "MediaPreviousTrack", "VolumeUp"]);
  eq("the number pad", [A.acceleratorFor("Numpad0"), A.acceleratorFor("Numpad9"), A.acceleratorFor("NumpadAdd")], ["num0", "num9", "numadd"]);
  const never = ["KeyB", "Digit5", "Period", "ArrowRight", "ArrowLeft", "Space", "Enter", "Escape", "Tab", "Backspace", "Home", "End", "AudioVolumeMute", "", null, undefined, "F9 ", "f9"];
  ok("never a letter, a digit, a full stop, an arrow, Enter, Escape or the mute button", never.every((c) => A.acceleratorFor(c) === null), never.filter((c) => A.acceleratorFor(c) !== null).join(","));

  // The website and the app must agree: a key the card calls "any window" that the app refuses (or the reverse)
  // would make the card lie.
  const codes = [
    ...Array.from({ length: 26 }, (_, i) => `F${i}`), ...Array.from({ length: 10 }, (_, i) => `Numpad${i}`), ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
    ...A.FIXED_CODES, ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => `Key${l}`),
    "Period", "Comma", "Slash", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End", "Insert", "Pause", "PrintScreen", "AudioVolumeMute", "NumpadEnter", "BrowserBack", "MediaSelect", "",
  ];
  const differ = codes.filter((c) => (A.acceleratorFor(c) !== null) !== W.talkKeyAnyWindow(c));
  ok(`the website's list is the app's list (${codes.length} keys compared)`, differ.length === 0, differ.join(","));
  ok("every key the app can take is one the person may choose", codes.filter((c) => A.acceleratorFor(c) !== null).every((c) => W.talkKeyOk(c)));
}

console.log("\n2. the app asks Windows for the key and gives it back");
function rig() {
  const held = new Map();
  const calls = [];
  const sent = [];
  let t = 1_000_000;
  const refuse = new Set();
  const globalShortcut = {
    register: (accel, cb) => { calls.push(`+${accel}`); if (refuse.has(accel) || held.has(accel)) return false; held.set(accel, cb); return true; },
    unregister: (accel) => { calls.push(`-${accel}`); held.delete(accel); },
  };
  const k = A.makeTalkKey({ globalShortcut, send: (code, where) => sent.push(`${code}@${where}`), now: () => t });
  return { k, held, calls, sent, refuse, at: (ms) => { t += ms; }, hit: (accel) => held.get(accel)?.() };
}
{
  const r = rig();
  eq("F9: Windows gives it", r.k.set("F9"), { ok: true, anyWindow: true });
  ok("it is held", r.held.has("F9") && r.k.state().anyWindow);
  eq("asked again for the same key: nothing is asked of Windows twice", [r.k.set("F9"), r.calls.length], [{ ok: true, anyWindow: true }, 1]);
  r.at(5000); r.hit("F9");
  eq("a press anywhere reaches the page with the key's code", r.sent, ["F9@anywhere"]);
  eq("another key: the old one is given back first", [r.k.set("PageDown"), r.held.has("F9"), r.held.has("PageDown")], [{ ok: true, anyWindow: true }, false, true]);
  eq("a letter stays in the app: the held key is given back, nothing is asked", [r.k.set("KeyB"), r.held.size, r.k.state()], [{ ok: true, anyWindow: false, why: "key" }, 0, { wanted: "KeyB", anyWindow: false }]);
  eq("no key: everything is given back", [r.k.set("F9").anyWindow, r.k.set(""), r.held.size, r.k.state().wanted], [true, { ok: true, anyWindow: false }, 0, ""]);
  r.k.set("F10"); r.k.clear();
  ok("clear (the page reloads, the app quits) gives it back", r.held.size === 0 && r.k.state().wanted === "");
  ok("a code that is not a string, or far too long, is no key", r.k.set(42).anyWindow === false && r.k.set("F9".padEnd(60, "x")).anyWindow === false && r.held.size === 0);
}
{
  const r = rig();
  r.refuse.add("F9");
  eq("another program holds F9: the page is told, nothing is held", [r.k.set("F9"), r.held.size], [{ ok: false, anyWindow: false, why: "taken" }, 0]);
  ok("the key still counts in the app's own windows", r.k.fromWindow({ type: "keyDown", code: "F9" }) === true && r.sent.join() === "F9@window");
  const thrower = A.makeTalkKey({ globalShortcut: { register: () => { throw new Error("no"); }, unregister: () => {} }, send: () => {} });
  eq("Windows refusing loudly is the same answer", thrower.set("F9"), { ok: false, anyWindow: false, why: "taken" });
}

console.log("\n3. one press is one press");
{
  const r = rig();
  r.k.set("PageDown");
  r.at(5000); r.hit("PageDown");                                   // the press
  r.at(500); r.hit("PageDown");                                    // Windows starts repeating after half a second
  for (let i = 0; i < 40; i++) { r.at(33); r.hit("PageDown"); }    // ... 30 times a second
  eq("a held clicker button is one press", r.sent, ["PageDown@anywhere"]);
  r.at(400); r.hit("PageDown");                                    // the slowest repeat Windows offers (2.5 a second)
  r.at(400); r.hit("PageDown");
  eq("at the slowest repeat too", r.sent.length, 1);
  r.at(A.REPEAT_MS + 1); r.hit("PageDown");
  eq("a second press after the key was let go counts (it ends the command)", r.sent.length, 2);
  ok("the wait is longer than Windows' longest delay before a key repeats (1 s)", A.REPEAT_MS > 1000 && A.REPEAT_MS <= 1500);
}
{
  const r = rig();
  r.k.set("KeyB");                                                 // a clicker's "blank screen" button: in the app only
  const press = (more = {}) => r.k.fromWindow({ type: "keyDown", code: "KeyB", ...more });
  r.at(5000);
  ok("in the board window the key is the talk key, and the window does not act on it", press() === true && r.sent.join() === "KeyB@window");
  r.at(2000);
  ok("a repeat is swallowed and not sent", press({ isAutoRepeat: true }) === true && r.sent.length === 1);
  ok("with Ctrl, Alt or the Windows key it is a shortcut, left alone", [press({ control: true }), press({ alt: true }), press({ meta: true })].every((x) => x === false) && r.sent.length === 1);
  ok("a key coming up, or another key, is left alone", r.k.fromWindow({ type: "keyUp", code: "KeyB" }) === false && r.k.fromWindow({ type: "keyDown", code: "KeyC" }) === false);
  r.k.clear();
  ok("with no talk key named, nothing is taken from any window", press() === false);
  // A press handed over by Windows and the same press seen in a window: once.
  const both = rig();
  both.k.set("F9"); both.at(5000); both.hit("F9"); both.at(5); both.k.fromWindow({ type: "keyDown", code: "F9" });
  eq("the same press seen twice is sent once", both.sent, ["F9@anywhere"]);
}

console.log("\n4. the page and the app's wiring");
{
  const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
  const main = readFileSync(resolve(repo, "classroom-laptop/main.cjs"), "utf8");
  const pre = readFileSync(resolve(repo, "classroom-laptop/preload.cjs"), "utf8");
  const tool = readFileSync(resolve(repo, "src/components/classroom-tools/VoiceAwardTool.tsx"), "utf8");
  ok("the page names the key only while voice points listens, and not while a new key is picked", ctx.includes("if (!listeningNow || !talkKey || pickingTalkKey) {") && /giveBack\(\);\s+setTalkReach\(talkKeyAnyWindow\(talkKey\)/.test(ctx));
  ok("it gives the key back when it stops listening or the key changes", /return \(\) => \{\s+live = false;\s+off\(\);\s+giveBack\(\);\s+\};\s+\}, \[listeningNow, talkKey, pickingTalkKey\]\);/.test(ctx));
  ok("a press from the app takes the same path as a press on the page", ctx.includes('talkByRef.current("key", where);') && ctx.includes('(by: "key" | "button", where?: "anywhere" | "window") => {'));
  ok("that path still refuses unless voice points is listening (a key never opens the microphone)", /if \(!h\?\.talk \|\| cur\.state !== "listening"\) \{/.test(ctx));
  ok("a press that reaches the page twice counts once", ctx.includes("if (now - lastKeyPressRef.current < 300) return;"));
  ok("the record says a press came from another window", ctx.includes("...(where ? { where } : {})") && ctx.includes('info.trigger === "key" && out && Date.now() - out.at < 10_000 ? out.where : undefined'));
  ok("only the app's main window may name the key", /ipcMain\.handle\("hec:talk-key-set", async \(e, code\) => \{\s+if \(!win \|\| e\.sender !== win\.webContents\) return \{ ok: false, anyWindow: false, why: "window" \};/.test(main));
  ok("the key is given back when the page loads afresh, when its process dies and when the app quits", (main.match(/talkKey\.clear\(\)/g) || []).length >= 3);
  ok("the main window hears its own keys; the other windows hand the talk key over", main.includes("if (win && !win.isDestroyed() && w === win) return;") && main.includes("if (talkKey.fromWindow(input)) ev.preventDefault();"));
  ok("nothing here shows a window or takes the focus", !/talkKey[^\n]*\b(show|focus)\(/.test(main) && !/show\(|focus\(/.test(readFileSync(resolve(repo, "classroom-laptop/lib/talkKey.cjs"), "utf8")));
  ok("the bridge is in the preload", pre.includes('ipcRenderer.invoke("hec:talk-key-set"') && pre.includes('ipcRenderer.on("hec:talk-key", f)'));
  ok("the card releases the key while picking and says where it works", tool.includes("setPickingTalkKey(picking);") && tool.includes("talkKeyReachWords(talkReach, talkKeyLabel(talkKey))"));
}

console.log("\n5. what the card says");
{
  ok("a browser: nothing more to say", W.talkKeyReachWords("page", "F9") === null);
  ok("any window: says so, and that the key does nothing else meanwhile", /F9 works from any window on this laptop/.test(W.talkKeyReachWords("any", "F9")) && /nothing else/.test(W.talkKeyReachWords("any", "F9")));
  ok("a letter: only while the app is in front, and which keys to choose", /only while HEC Classroom is in front/.test(W.talkKeyReachWords("app_key", "B")) && /Page Up or Page Down/.test(W.talkKeyReachWords("app_key", "B")));
  ok("held by another program: says so", /Another program is using F9/.test(W.talkKeyReachWords("app_taken", "F9")));
  ok("an older app: after its next update", /next update/.test(W.talkKeyReachWords("app_old", "F9")));
  ok("no dashes or arrows in the words", ["any", "app_key", "app_taken", "app_old"].every((r) => !/[—–→]/.test(W.talkKeyReachWords(r, "F9"))));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
