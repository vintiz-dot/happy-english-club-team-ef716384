// Voice points, always on (owner, 1 Dec 2026, decision O4): the pure parts.
//   1. the state machine (src/lib/voiceAward/alwaysOn.ts): every state, every event;
//   2. microphone claims (micClaims.ts);
//   3. which lesson a command is for (lessonNow.ts), the voice-award edge function's own rule;
//   4. the resampler's precomputed kernels give what the old per-tap formula gave;
//   5. the teacher check's threshold by clip length (engine.ts) and the short-clip threshold
//      learnt at enrolment (calibrate.ts).
// No browser, no network, no database.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const V = resolve(repo, "src/lib/voiceAward").replace(/\\/g, "/");
const out = await build({
  stdin: {
    contents: `
      export * from "${V}/alwaysOn";
      export * from "${V}/micClaims";
      export * from "${V}/lessonNow";
      export { Resampler } from "${V}/listener/resample";
      export { speakerThresholdFor } from "${V}/listener/engine";
      export { shortThresholdFrom, THRESHOLD_MIN } from "${V}/listener/calibrate";`,
    resolveDir: repo, sourcefile: "entry.ts", loader: "ts",
  },
  bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent",
});
const file = join(mkdtempSync(join(tmpdir(), "voice-always-on-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const A = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const seen = new Set();
const handled = new Set();
const apply = (s, ...events) => {
  for (const e of events) {
    s = A.reduceAlwaysOn(s, e);
    handled.add(e.type);
    seen.add(s.state);
    if (s.state !== A.derive(s)) throw new Error(`state not derived after ${e.type}`);
  }
  return s;
};
const ON = [{ type: "USER_CHANGED", allowed: true }, { type: "PREF", on: true }, { type: "PROFILE", status: "ready" }];
/** A teacher with a voiceprint, this window holds the lock, nothing tapped yet. */
const ready = () => apply(A.initialAlwaysOn(), ...ON, { type: "LOCK", status: "held" });
/** ... and listening. */
const listening = () => apply(ready(), { type: "GESTURE" }, { type: "MIC_OPEN_OK" });

console.log("state machine: switching on");
{
  let s = A.initialAlwaysOn();
  eq("starts hidden", s.state, "hidden");
  s = apply(s, { type: "USER_CHANGED", allowed: true });
  eq("staff, no choice read yet: hidden", s.state, "hidden");
  s = apply(s, { type: "PREF", on: true });
  eq("no voiceprint yet: hidden", s.state, "hidden");
  s = apply(s, { type: "PROFILE", status: "ready" });
  eq("voiceprint, lock not held yet, no tap: waiting for a tap", s.state, "waiting_tap");
  ok("wants the lock", A.wantsLock(s));
  ok("no listener without the lock", !A.wantsHandle(s));
  s = apply(s, { type: "LOCK", status: "held" });
  eq("lock held, no tap: still waiting for a tap", s.state, "waiting_tap");
  eq("nothing is started without a tap", s.run.kind, "idle");
  s = apply(s, { type: "GESTURE" });
  eq("the first tap starts it", s.state, "starting");
  ok("the provider now keeps a listener", A.wantsHandle(s));
  s = apply(s, { type: "MIC_OPEN_OK" });
  eq("sound flowing: listening", s.state, "listening");

  let t = apply(A.initialAlwaysOn(), { type: "USER_CHANGED", allowed: true }, { type: "GESTURE" }, { type: "PREF", on: true }, { type: "PROFILE", status: "ready" });
  eq("a tap before the lock: shown as starting", t.state, "starting");
  t = apply(t, { type: "LOCK", status: "held" });
  eq("the lock arrives after an earlier tap: starts by itself", t.run.kind, "starting");

  const notStaff = apply(A.initialAlwaysOn(), { type: "USER_CHANGED", allowed: false }, { type: "PREF", on: true }, { type: "PROFILE", status: "ready" }, { type: "GESTURE" });
  eq("not staff: hidden whatever else", notStaff.state, "hidden");
  ok("not staff: no lock wanted", !A.wantsLock(notStaff));
}

console.log("state machine: permission");
{
  let s = apply(ready(), { type: "PERMISSION", state: "prompt" }, { type: "GESTURE" });
  eq("permission 'prompt': a random tap does not start it (no surprise prompt)", s.run.kind, "idle");
  eq("... the pill says tap", s.state, "waiting_tap");
  ok("... and says the browser will ask", /ask/.test(A.pillText(s).detail));
  s = apply(s, { type: "GESTURE", onPill: true });
  eq("a tap on the pill starts it", s.state, "starting");

  let d = apply(ready(), { type: "PERMISSION", state: "denied" });
  eq("blocked: an error, before anything was tried", d.state, "error");
  eq("... in plain words", A.pillText(d).label, "Mic blocked");
  d = apply(d, { type: "GESTURE" });
  eq("blocked: a random tap does nothing", d.run.kind, "idle");
  d = apply(d, { type: "GESTURE", onPill: true });
  eq("blocked: the person's tap on the pill tries again", d.run.kind, "starting");
  d = apply(d, { type: "MIC_OPEN_FAIL", why: "denied", message: "blocked" });
  eq("refused: error denied, no retry", [d.state, d.run.error, d.run.retryInMs], ["error", "denied", null]);
  eq("... the permission is remembered as denied", d.permission, "denied");
  d = apply(d, { type: "PERMISSION", state: "granted" });
  eq("allowed in the settings afterwards: starts again by itself", d.run.kind, "starting");

  let r = apply(listening(), { type: "PERMISSION", state: "denied" });
  eq("permission taken away while listening: error denied", [r.state, r.run.error], ["error", "denied"]);
  ok("... the listener is let go", !A.wantsHandle(r));
}

console.log("state machine: focus, windows, claims, page");
{
  let s = apply(ready(), { type: "GESTURE" }, { type: "FOCUS_WAIT" });
  eq("Chrome holds the microphone until the window is clicked", s.state, "waiting_focus");
  ok("... and says so", /Click this window/.test(A.pillText(s).detail));
  s = apply(s, { type: "FOCUS" });
  eq("focus back: starting", s.state, "starting");
  s = apply(s, { type: "MIC_OPEN_OK" });
  eq("then listening", s.state, "listening");
  eq("FOCUS_WAIT while listening changes nothing", apply(s, { type: "FOCUS_WAIT" }).state, "listening");

  let o = apply(A.initialAlwaysOn(), ...ON, { type: "GESTURE" }, { type: "LOCK", status: "busy" });
  eq("another window holds the lock", o.state, "other_window");
  ok("... and says where", /another window/.test(A.pillText(o).detail));
  ok("... no listener here", !A.wantsHandle(o));
  o = apply(o, { type: "LOCK", status: "held" });
  eq("that window closed: this one takes over and starts (it was tapped)", o.state, "starting");
  ok("other window: the pill does not claim that window is listening (it may be waiting for a tap)", !/listening/.test(A.pillText(apply(A.initialAlwaysOn(), ...ON, { type: "LOCK", status: "busy" })).detail));

  let c = apply(listening(), { type: "CLAIM", owner: "voice-setup" });
  eq("the voice set-up uses the microphone: paused", c.state, "paused_mic_busy");
  ok("... says who", /your voice set-up/.test(A.pillText(c).detail));
  ok("... keeps the listener (paused, not stopped)", A.wantsHandle(c) && A.isPaused(c));
  c = apply(c, { type: "CLAIM", owner: null });
  eq("claim let go: listening again", c.state, "listening");
  eq("phone microphone page", A.claimOwnerText("phone-mic"), "the phone microphone page");
  eq("Highlights recorder", A.claimOwnerText("highlights"), "the video recorder");
  eq("anything else", A.claimOwnerText("x"), "another part of the app");

  let c2 = apply(ready(), { type: "CLAIM", owner: "highlights" }, { type: "GESTURE" });
  eq("a claim when the page opens: nothing starts", [c2.state, c2.run.kind], ["paused_mic_busy", "idle"]);
  c2 = apply(c2, { type: "CLAIM", owner: null });
  eq("... and it starts once the claim is let go", c2.run.kind, "starting");

  let r = apply(listening(), { type: "ROUTE", mode: "never" });
  eq("the projector window or the iPhone app: hidden", r.state, "hidden");
  eq("... the lock is let go", r.lock, "none");
  ok("... and the listener", !A.wantsHandle(r));
  r = apply(r, { type: "ROUTE", mode: "listen" });
  eq("back on an ordinary page: waits for the lock again", r.state, "starting");

  let h = apply(listening(), { type: "HIDDEN" });
  eq("a hidden page alone does not stop it (a laptop keeps listening behind another window)", h.state, "listening");
  eq("... but is remembered", h.visible, false);
  h = apply(h, { type: "VISIBLE" });
  eq("visible again", h.visible, true);
}

console.log("state machine: a waiting window takes voice points over (review 1 Dec 2026)");
{
  // An iPhone with two tabs: the first one in the background had the lock while Safari had stopped its microphone.
  const busy = () => apply(A.initialAlwaysOn(), ...ON, { type: "PERMISSION", state: "prompt" }, { type: "GESTURE" }, { type: "LOCK", status: "busy" });
  let t = busy();
  eq("waiting window: other window", t.state, "other_window");
  ok("... a click on its pill starts (takes it over)", A.pillClickStarts(t.state));
  eq("... and says so", A.pillActionText(t.state), "Tap to listen in this window instead.");
  eq("a random tap there takes nothing over", apply(t, { type: "GESTURE" }).takeOver, false);
  t = apply(t, { type: "GESTURE", onPill: true });
  eq("the pill tap asks for the take-over; still the other window's until the lock comes", [t.takeOver, t.state], [true, "other_window"]);
  t = apply(t, { type: "LOCK", status: "held" });
  eq("the lock comes: starts at once, though the permission reads 'prompt' (the tap was the ask)", [t.state, t.takeOver], ["starting", false]);
  eq("... without the take-over, 'prompt' waits for a pill tap", apply(busy(), { type: "LOCK", status: "held" }).state, "waiting_tap");
  const claimed = apply(busy(), { type: "CLAIM", owner: "voice-setup" }, { type: "GESTURE", onPill: true });
  eq("while something here uses the microphone, the pill takes nothing over", claimed.takeOver, false);
  const gone = apply(apply(busy(), { type: "GESTURE", onPill: true }), { type: "LOCK", status: "none" });
  eq("the request let go before the lock came: the take-over lapses", gone.takeOver, false);
  eq("switched off: the take-over lapses", apply(apply(busy(), { type: "GESTURE", onPill: true }), { type: "PREF", on: false }).takeOver, false);

  // Let go by the provider (switched off, another person) and given back.
  let y = apply(listening(), { type: "LOCK", status: "none" });
  eq("the lock let go: the listener stops", [y.lock, y.run.kind, A.wantsHandle(y)], ["none", "idle", false]);
  y = apply(y, { type: "LOCK", status: "held" });
  eq("... and starts again when it comes back (tapped before, permission not 'prompt')", y.state, "starting");
  let st = apply(listening(), { type: "LOCK", status: "busy" });
  eq("the lock taken over by another window: this one stops and shows the other window", [st.state, st.run.kind, A.wantsHandle(st)], ["other_window", "idle", false]);
}

console.log("state machine: the phone takes the microphone away");
{
  for (const ev of [{ type: "TRACK", state: "muted" }, { type: "TRACK", state: "ended" }, { type: "CTX", state: "interrupted" }, { type: "CTX", state: "suspended" }, { type: "NO_AUDIO" }]) {
    const s0 = listening();
    const s = apply(s0, ev);
    ok(`${ev.type}${ev.state ? " " + ev.state : ""} while listening: backgrounded, recovery asked`, s.state === "backgrounded" && s.recover === s0.recover + 1 && A.wantsHandle(s));
  }
  eq("CTX running while listening changes nothing", apply(listening(), { type: "CTX", state: "running" }).state, "listening");
  let s = apply(listening(), { type: "HIDDEN" }, { type: "NO_AUDIO" });
  const r0 = s.recover;
  s = apply(s, { type: "VISIBLE" });
  eq("the page comes back: recovery asked again", s.recover, r0 + 1);
  s = apply(s, { type: "MIC_OPEN_OK" });
  eq("recovered: listening", s.state, "listening");
  s = apply(s, { type: "TRACK", state: "muted" }, { type: "TRACK", state: "unmuted" });
  eq("muted then unmuted: listening", s.state, "listening");
  s = apply(s, { type: "NO_AUDIO" }, { type: "NEEDS_TAP" });
  eq("the phone gives the sound back only after a tap", s.state, "needs_tap");
  ok("... and says so", /Tap to listen again/.test(A.pillText(s).detail));
  const r1 = s.recover;
  s = apply(s, { type: "GESTURE" });
  eq("the tap: recovery again", [s.state, s.recover], ["backgrounded", r1 + 1]);
  s = apply(s, { type: "GESTURE", onPill: true });
  eq("a tap on the pill while backgrounded asks once more", s.recover, r1 + 2);
  s = apply(s, { type: "MIC_OPEN_FAIL", why: "missing", message: "gone" });
  eq("the microphone is gone: error, waits for one to be plugged in", [s.state, s.run.error, s.run.retryInMs], ["error", "missing", null]);
  ok("... no listener kept", !A.wantsHandle(s));
  eq("... RETRY does nothing", apply(s, { type: "RETRY" }).run.kind, "error");
  s = apply(s, { type: "DEVICE_CHANGE" });
  eq("a microphone plugged in: starts again", s.state, "starting");
  eq("NEEDS_TAP from starting", apply(apply(ready(), { type: "GESTURE" }), { type: "NEEDS_TAP" }).state, "needs_tap");
}

console.log("state machine: problems are tried again after 2, 5, 15 and 60 s");
{
  let s = listening();
  s = apply(s, { type: "ENGINE_ERROR", message: "The voice check stopped working." });
  eq("engine error: error, 2 s", [s.state, s.run.retryInMs, s.attempts], ["error", 2000, 1]);
  ok("... no listener kept while waiting", !A.wantsHandle(s));
  ok("... says when", /2 s/.test(A.pillText(s).detail));
  const waits = [2000];
  for (let i = 0; i < 3; i++) {
    s = apply(s, { type: "RETRY" });
    if (s.run.kind !== "starting") break;
    s = apply(s, { type: "MIC_OPEN_FAIL", why: i === 0 ? "busy" : i === 1 ? "timeout" : "engine" });
    waits.push(s.run.retryInMs);
  }
  eq("the waits", waits, [...A.RETRY_DELAYS_MS]);
  s = apply(s, { type: "RETRY" }, { type: "ENGINE_ERROR" });
  eq("after four, it waits for a tap", [s.run.retryInMs, A.pillText(s).label], [null, A.RETRY_TAP_LABEL]);
  eq("RETRY then does nothing", apply(s, { type: "RETRY" }).run.kind, "error");
  eq("a random tap does nothing", apply(s, { type: "GESTURE" }).run.kind, "error");
  s = apply(s, { type: "GESTURE", onPill: true });
  eq("a tap on the pill: starting, counting from zero", [s.state, s.attempts], ["starting", 0]);
  s = apply(s, { type: "MIC_OPEN_FAIL", why: "engine" }, { type: "GESTURE", onPill: true });
  eq("a tap during the waits starts now and keeps the count", [s.state, s.attempts], ["starting", 1]);
  s = apply(s, { type: "MIC_OPEN_OK" });
  eq("sound flowing resets the count", s.attempts, 0);
  eq("ENGINE_ERROR when idle does nothing", apply(ready(), { type: "ENGINE_ERROR" }).run.kind, "idle");
}

console.log("state machine: other failures");
{
  let s = apply(ready(), { type: "GESTURE" }, { type: "MIC_OPEN_FAIL", why: "gesture" });
  eq("sound would not start without a tap: waits for one (not an error)", [s.state, s.activated], ["waiting_tap", false]);
  s = apply(s, { type: "GESTURE" });
  eq("... the next tap starts it", s.state, "starting");
  eq("aborted: nothing changes", apply(s, { type: "MIC_OPEN_FAIL", why: "aborted" }).state, "starting");
  let u = apply(s, { type: "MIC_OPEN_FAIL", why: "unsupported", message: "Voice points needs iOS 16.4 or newer." });
  eq("not possible on this device: error with the reason", [u.state, A.pillText(u).detail], ["error", "Not available: Voice points needs iOS 16.4 or newer."]);
  eq("... a tap on the pill does not loop", apply(u, { type: "GESTURE", onPill: true }).state, "error");
  let sp = apply(ready(), { type: "SUPPORT", problem: "Voice points cannot run while Lockdown Mode is on for this iPhone." });
  eq("support problem known at once: error", sp.state, "error");
  ok("... no lock, no listener", !A.wantsLock(sp) && !A.wantsHandle(sp));
  eq("support problem gone: back to waiting", apply(sp, { type: "SUPPORT", problem: null }).state, "waiting_tap");
}

console.log("state machine: switching off, another person, the voiceprint");
{
  let s = apply(listening(), { type: "PREF", on: false });
  eq("switched off: hidden, nothing kept", [s.state, s.run.kind, s.lock], ["hidden", "idle", "none"]);
  s = apply(s, { type: "LOCK", status: "held" });
  eq("a lock that arrives after switching off is not kept", s.lock, "none");
  s = apply(s, { type: "PREF", on: true });
  eq("switched on again (the page was tapped): waits for the lock", s.state, "starting");
  for (const st of ["missing", "outdated", "unknown"]) eq(`voiceprint ${st}: hidden`, apply(listening(), { type: "PROFILE", status: st }).state, "hidden");
  eq("voiceprint made again while listening: opened again", apply(listening(), { type: "RESTART" }).state, "starting");
  let rc = apply(listening(), { type: "CLAIM", owner: "voice-setup" }, { type: "RESTART" });
  eq("... while the set-up still holds the microphone: waits", [rc.state, rc.run.kind], ["paused_mic_busy", "idle"]);
  rc = apply(rc, { type: "CLAIM", owner: null });
  eq("... and opens when the set-up closes", rc.state, "starting");
  eq("RESTART when nothing is open does nothing", apply(ready(), { type: "RESTART" }).run.kind, "idle");
  const u = apply(listening(), { type: "CLAIM", owner: "phone-mic" }, { type: "USER_CHANGED", allowed: true });
  eq("another person signs in: nothing of the last one stays", [u.state, u.pref, u.profile, u.lock, u.run.kind, u.attempts], ["hidden", false, "unknown", "none", "idle", 0]);
  eq("... the page's tap and the claim stay (they belong to the page)", [u.activated, u.claim], [true, "phone-mic"]);
}

console.log("state machine: every state and every event");
{
  // Each event applied to a spread of states never throws and leaves a derived state.
  const bases = [
    A.initialAlwaysOn(), ready(), listening(),
    apply(listening(), { type: "NO_AUDIO" }), apply(listening(), { type: "NO_AUDIO" }, { type: "NEEDS_TAP" }),
    apply(listening(), { type: "ENGINE_ERROR" }), apply(listening(), { type: "CLAIM", owner: "voice-setup" }),
    apply(A.initialAlwaysOn(), ...ON, { type: "LOCK", status: "busy" }), apply(ready(), { type: "GESTURE" }, { type: "FOCUS_WAIT" }),
  ];
  const samples = {
    USER_CHANGED: [{ type: "USER_CHANGED", allowed: true }, { type: "USER_CHANGED", allowed: false }],
    PREF: [{ type: "PREF", on: true }, { type: "PREF", on: false }],
    PROFILE: ["unknown", "ready", "missing", "outdated"].map((status) => ({ type: "PROFILE", status })),
    SUPPORT: [{ type: "SUPPORT", problem: "x" }, { type: "SUPPORT", problem: null }],
    ROUTE: [{ type: "ROUTE", mode: "listen" }, { type: "ROUTE", mode: "never" }],
    LOCK: ["none", "busy", "held"].map((status) => ({ type: "LOCK", status })),
    CLAIM: [{ type: "CLAIM", owner: "highlights" }, { type: "CLAIM", owner: null }],
    PERMISSION: ["granted", "prompt", "denied", "unknown"].map((state) => ({ type: "PERMISSION", state })),
    GESTURE: [{ type: "GESTURE" }, { type: "GESTURE", onPill: true }],
    MIC_OPEN_OK: [{ type: "MIC_OPEN_OK" }],
    MIC_OPEN_FAIL: ["denied", "missing", "busy", "timeout", "engine", "unsupported", "gesture", "aborted"].map((why) => ({ type: "MIC_OPEN_FAIL", why })),
    FOCUS_WAIT: [{ type: "FOCUS_WAIT" }],
    FOCUS: [{ type: "FOCUS" }],
    VISIBLE: [{ type: "VISIBLE" }],
    HIDDEN: [{ type: "HIDDEN" }],
    TRACK: ["muted", "unmuted", "ended"].map((state) => ({ type: "TRACK", state })),
    CTX: ["running", "suspended", "interrupted", "closed"].map((state) => ({ type: "CTX", state })),
    NO_AUDIO: [{ type: "NO_AUDIO" }],
    NEEDS_TAP: [{ type: "NEEDS_TAP" }],
    ENGINE_ERROR: [{ type: "ENGINE_ERROR", message: "x" }],
    RETRY: [{ type: "RETRY" }],
    DEVICE_CHANGE: [{ type: "DEVICE_CHANGE" }],
    RESTART: [{ type: "RESTART" }],
  };
  let threw = null;
  for (const t of A.ALWAYS_ON_EVENTS) {
    for (const e of samples[t] ?? []) {
      for (const b of bases) {
        try {
          const n = apply(b, e);
          if (!A.PILL_STATES.includes(n.state)) throw new Error("unknown state " + n.state);
        } catch (err) {
          threw = threw ?? `${t}: ${err.message}`;
        }
      }
    }
  }
  ok("every event from every kind of state: no throw, a known derived state", !threw, threw ?? "");
  eq("every event type was exercised", A.ALWAYS_ON_EVENTS.filter((t) => !handled.has(t)), []);
  eq("every pill state was reached", A.PILL_STATES.filter((s) => !seen.has(s)), []);
  ok("every event in the list has a sample here", A.ALWAYS_ON_EVENTS.every((t) => Array.isArray(samples[t]) && samples[t].length > 0));
}

console.log("the pill's words and clicks");
{
  const states = {
    waiting_tap: ready(),
    starting: apply(ready(), { type: "GESTURE" }),
    waiting_focus: apply(ready(), { type: "GESTURE" }, { type: "FOCUS_WAIT" }),
    listening: listening(),
    other_window: apply(A.initialAlwaysOn(), ...ON, { type: "LOCK", status: "busy" }),
    paused_mic_busy: apply(listening(), { type: "CLAIM", owner: "phone-mic" }),
    backgrounded: apply(listening(), { type: "NO_AUDIO" }),
    needs_tap: apply(listening(), { type: "NO_AUDIO" }, { type: "NEEDS_TAP" }),
    error: apply(listening(), { type: "ENGINE_ERROR" }),
  };
  // The button's spoken name is the sentence plus what a click does (VoicePillButton).
  const spoken = (s) => `${A.pillText(s).detail} ${A.pillActionText(s.state)}`.toLowerCase();
  for (const [name, s] of Object.entries(states)) {
    const t = A.pillText(s);
    ok(`${name}: a short label and a full sentence`, s.state === name && t.label.length > 0 && t.label.length <= 28 && /[.]$/.test(t.detail), `${t.label} / ${t.detail}`);
    ok(`${name}: the words on screen are in its spoken name (WCAG 2.5.3)`, spoken(s).includes(t.label.replace("…", "").toLowerCase()), `${t.label} / ${spoken(s)}`);
  }
  const tapRetry = apply(listening(), { type: "ENGINE_ERROR" }, { type: "RETRY" }, { type: "ENGINE_ERROR" }, { type: "RETRY" }, { type: "ENGINE_ERROR" }, { type: "RETRY" }, { type: "ENGINE_ERROR" }, { type: "RETRY" }, { type: "ENGINE_ERROR" });
  ok("tap to retry: its words are in its spoken name too", spoken(tapRetry).includes(A.RETRY_TAP_LABEL.toLowerCase()));
  const blocked = apply(ready(), { type: "PERMISSION", state: "denied" });
  ok("mic blocked: its words are in its spoken name too", spoken(blocked).includes("mic blocked"));
  eq("hidden: no words", A.pillText(A.initialAlwaysOn()), { label: "", detail: "" });
  const starts = A.PILL_STATES.filter((s) => A.pillClickStarts(s));
  eq("a click starts listening in these states (otherwise it opens the tools)", starts, ["waiting_tap", "waiting_focus", "other_window", "backgrounded", "needs_tap", "error"]);
  eq("what a click does, said after the sentence", [A.pillActionText("listening"), A.pillActionText("waiting_tap"), A.pillActionText("other_window")], ["Open voice points.", "Tap to start listening.", "Tap to listen in this window instead."]);

  // The account menu has no "here" to tap: its own sentence, and an item that starts listening (VoiceMenuSection).
  const menu = (s) => A.menuText(s.state, A.pillText(s).detail);
  for (const [name, s] of Object.entries(states)) {
    if (name === "listening") continue;
    const m = menu(s);
    ok(`${name}: the menu never says "tap here" or "tap to"`, !/tap here|tap to/i.test(m.line) && /[.]$/.test(m.line), m.line);
    eq(`${name}: the menu offers to start exactly where a tap on the pill would`, m.start !== null, A.pillClickStarts(s.state));
  }
  const prompt = apply(ready(), { type: "PERMISSION", state: "prompt" });
  eq("waiting for the first tap, the browser to ask: not listening yet, and the start item",
    menu(prompt), { line: "Not listening yet. The browser will ask to use the microphone.", start: A.MENU_START_LABEL });
  eq("the start item's words", A.MENU_START_LABEL, "Start listening now");
  eq("other window: listen here instead", menu(states.other_window).start, "Listen in this window instead");
  eq("mic blocked: the menu points to its own item", menu(blocked).line, "Mic blocked. Allow the microphone for this site in the browser settings, then choose Start listening now.");
  eq("tap to retry: the menu says the problem without 'tap'", menu(tapRetry).line, "Mic problem. The microphone keeps stopping.");
  const unsupported = apply(ready(), { type: "SUPPORT", problem: "Voice points cannot run while Lockdown Mode is on for this iPhone." });
  eq("not possible on this device: no start item", [unsupported.state, menu(unsupported).start], ["error", null]);
  eq("paused while another part of the app uses the mic: its sentence, no start item", menu(states.paused_mic_busy).start, null);
}

console.log("microphone claims");
{
  A.resetMicClaimsForTests();
  let calls = 0;
  const unsub = A.subscribeMicClaims(() => calls++);
  eq("nobody: voice points may listen", A.exclusiveClaimOwner(), null);
  const r1 = A.claimMic("voice-setup", { exclusive: true });
  eq("a claim", A.exclusiveClaimOwner(), "voice-setup");
  const r2 = A.claimMic("meter", { exclusive: false });
  eq("a shared use does not take it over", A.exclusiveClaimOwner(), "voice-setup");
  const r3 = A.claimMic("highlights");
  eq("exclusive by default; the newest names it", A.exclusiveClaimOwner(), "highlights");
  r3();
  eq("let go: the one before", A.exclusiveClaimOwner(), "voice-setup");
  r3();
  eq("letting go twice is harmless", A.micClaims().length, 2);
  r1();
  eq("only the shared one left: voice points may listen", A.exclusiveClaimOwner(), null);
  r2();
  eq("all gone", A.micClaims().length, 0);
  eq("each change told the subscribers once", calls, 6);
  unsub();
  A.claimMic("x")();
  eq("unsubscribed: no more calls", calls, 6);
}

console.log("which lesson a command is for (the server's rule)");
{
  const at = (iso) => A.hanoiNow(new Date(iso));
  eq("Hanoi is UTC+7: 09:30Z is 16:30", at("2026-12-01T09:30:00Z"), { date: "2026-12-01", minutes: 990 });
  eq("the date turns at Hanoi midnight", at("2026-11-30T17:30:00Z"), { date: "2026-12-01", minutes: 30 });
  eq("minutesOf", [A.minutesOf("16:15:00"), A.minutesOf("9:05"), Number.isNaN(A.minutesOf(null))], [975, 545, true]);
  const L = (id, cls, s, e, over = {}) => ({ id, class_id: cls, date: "2026-12-01", start_time: s, end_time: e, status: "Scheduled", className: cls.toUpperCase(), ...over });
  const a = L("a", "class-a", "17:00:00", "18:30:00");
  const clock = (m) => ({ date: "2026-12-01", minutes: m });
  eq("10 minutes before the start: in", A.lessonsInWindow([a], clock(16 * 60 + 50)).length, 1);
  eq("11 minutes before: out", A.lessonsInWindow([a], clock(16 * 60 + 49)).length, 0);
  eq("10 minutes after the end: in", A.lessonsInWindow([a], clock(18 * 60 + 40)).length, 1);
  eq("11 minutes after: out", A.lessonsInWindow([a], clock(18 * 60 + 41)).length, 0);
  eq("cancelled: out", A.lessonsInWindow([L("x", "class-a", "17:00", "18:30", { status: "Canceled" })], clock(17 * 60 + 30)).length, 0);
  eq("another day: out", A.lessonsInWindow([L("y", "class-a", "17:00", "18:30", { date: "2026-11-30" })], clock(17 * 60 + 30)).length, 0);
  eq("Held counts", A.lessonsInWindow([L("z", "class-a", "17:00", "18:30", { status: "Held" })], clock(17 * 60 + 30)).length, 1);

  eq("no lesson: none (nothing is sent)", A.pickLesson([a], clock(12 * 60)).kind, "none");
  const one = A.pickLesson([a], clock(17 * 60 + 30));
  eq("one lesson: it", [one.kind, one.lesson?.id, one.chosen], ["one", "a", false]);
  const b = L("b", "class-b", "17:00:00", "18:30:00");
  const two = A.pickLesson([a, b], clock(17 * 60 + 30));
  eq("two classes at once: the person picks", [two.kind, two.lessons?.map((l) => l.id)], ["choose", ["a", "b"]]);
  const picked = A.pickLesson([a, b], clock(17 * 60 + 30), "b");
  eq("the pick is used", [picked.kind, picked.lesson?.id, picked.chosen], ["one", "b", true]);
  eq("a pick for a lesson that is over is ignored", A.pickLesson([a, b], clock(17 * 60 + 30), "gone").kind, "choose");
  const next = L("n", "class-b", "18:35:00", "20:00:00");
  const edge = A.pickLesson([a, next], clock(18 * 60 + 28));
  eq("one lesson running and the next one's early margin: the running one", [edge.kind, edge.lesson?.id], ["one", "a"]);
  const gap = A.pickLesson([L("p", "class-a", "17:00", "18:00"), L("q", "class-b", "18:05", "19:00")], clock(18 * 60 + 2));
  eq("between two lessons, inside both margins: nothing is guessed", gap.kind, "choose");
  // Back to back (review 1 Dec 2026): the end minute belongs to the next lesson, so the two never tie.
  const b1 = L("b1", "class-a", "16:00:00", "17:00:00");
  const b2 = L("b2", "class-b", "17:00:00", "18:00:00");
  const at1655 = A.pickLesson([b1, b2], clock(16 * 60 + 55));
  eq("back to back, 16:55: the lesson still running (the next one is only in its early margin)", [at1655.kind, at1655.lesson?.id, at1655.chosen], ["one", "b1", false]);
  eq("... both are in their window, so both can be offered", A.lessonsInWindow([b1, b2], clock(16 * 60 + 55)).length, 2);
  const at1700 = A.pickLesson([b1, b2], clock(17 * 60));
  eq("back to back, 17:00 exactly: the new lesson, never a one-minute 'pick the class'", [at1700.kind, at1700.lesson?.id], ["one", "b2"]);
  eq("back to back, 17:05: the new lesson", A.pickLesson([b1, b2], clock(17 * 60 + 5)).lesson?.id, "b2");
  eq("back to back, the person's pick of the first one stands in its late margin", A.pickLesson([b1, b2], clock(17 * 60 + 5), "b1").lesson?.id, "b1");

  // After class (owner, 5 Dec 2026) and pre-class setup (31 Dec 2026: 10 min before start; it was 30): voice points work until the end of the day.
  eq("open for points: 11 minutes after the end", A.lessonsOpenForPoints([a], clock(18 * 60 + 41)).length, 1);
  eq("open for points: 23:59", A.lessonsOpenForPoints([a], clock(23 * 60 + 59)).length, 1);
  eq("open for points: 10 minutes before the start", A.lessonsOpenForPoints([a], clock(16 * 60 + 50)).length, 1);
  eq("not open for points: 17 minutes before the start (19:13 before a 19:30 class)", A.lessonsOpenForPoints([L("m", "mars", "19:30:00", "21:00:00")], clock(19 * 60 + 13)).length, 0);
  eq("open for points: not 11 minutes before the start", A.lessonsOpenForPoints([a], clock(16 * 60 + 49)).length, 0);
  eq("nextLessonToday names the upcoming lesson and when points open", A.nextLessonToday([L("m", "mars", "19:30:00", "21:00:00", { className: "Mars" })], clock(18 * 60 + 45))?.opensAt, "19:20");
  eq("open for points: not another day", A.lessonsOpenForPoints([L("y", "class-a", "17:00", "18:30", { date: "2026-11-30" })], clock(20 * 60)).length, 0);
  eq("open for points: not cancelled", A.lessonsOpenForPoints([L("x", "class-a", "17:00", "18:30", { status: "Canceled" })], clock(20 * 60)).length, 0);
  const after = A.pickLesson([a], clock(21 * 60));
  eq("after class: the day's lesson", [after.kind, after.lesson?.id, after.chosen], ["one", "a", false]);
  const early = L("e", "class-b", "09:00", "10:30");
  eq("after two lessons: the one that ended last", A.pickLesson([early, a], clock(21 * 60)).lesson?.id, "a");
  eq("between lessons: the morning one until the next one's early margin", A.pickLesson([early, a], clock(14 * 60)).lesson?.id, "e");
  eq("a running lesson beats an earlier finished one", A.pickLesson([early, a], clock(17 * 60 + 30)).lesson?.id, "a");
  eq("after class, the person's pick of an earlier lesson stands", A.pickLesson([early, a], clock(21 * 60), "e").lesson?.id, "e");
  const tie = A.pickLesson([a, b], clock(21 * 60));
  eq("two lessons that ended at the same minute: the person picks", [tie.kind, tie.lessons?.map((l) => l.id)], ["choose", ["a", "b"]]);
  eq("before the day's first lesson: none", A.pickLesson([early], clock(8 * 60)).kind, "none");

  // A pick ends when the day moves on (review, 12 Dec 2026): a class picked at 14:00 still took the
  // commands of the lesson running at 17:30. The fourth argument is when the pick was made.
  const pickedAt = (m) => Date.UTC(2026, 11, 1, 0, m) - 7 * 3600 * 1000; // that minute of 1 Dec in Hanoi
  eq("hanoiNow reads the pick's minute", A.hanoiNow(pickedAt(14 * 60)), clock(14 * 60));
  const stale = A.pickLesson([early, a], clock(17 * 60 + 30), "e", pickedAt(14 * 60));
  eq("a 14:00 pick does not beat the lesson running at 17:30", [stale.kind, stale.lesson?.id, stale.chosen], ["one", "a", false]);
  eq("... nor from the minute that lesson's window opens", A.pickLesson([early, a], clock(16 * 60 + 50), "e", pickedAt(14 * 60)).lesson?.id, "a");
  eq("... but it holds until then", A.pickLesson([early, a], clock(16 * 60 + 49), "e", pickedAt(14 * 60)).chosen, true);
  const early2 = L("e2", "class-c", "10:35", "12:00");
  eq("... and it does not come back after that lesson (a laptop that slept through it)", A.pickLesson([early, early2, a], clock(21 * 60), "e", pickedAt(14 * 60)).lesson?.id, "a");
  eq("with no later lesson a pick holds all day", A.pickLesson([early, early2], clock(23 * 60), "e", pickedAt(14 * 60)).lesson?.id, "e");
  eq("a pick made after the last lesson holds", A.pickLesson([early, a], clock(22 * 60), "e", pickedAt(21 * 60)).lesson?.id, "e");
  eq("a pick from another day is no pick", A.pickLesson([early, a], clock(22 * 60), "e", pickedAt(21 * 60) - 86400000).lesson?.id, "a");
  // Back to back: the first class picked in its ten minutes after the end, for its last points.
  eq("picked in its late margin: it holds through the margin", A.pickLesson([b1, b2], clock(17 * 60 + 10), "b1", pickedAt(17 * 60 + 5)).lesson?.id, "b1");
  const over = A.pickLesson([b1, b2], clock(17 * 60 + 11), "b1", pickedAt(17 * 60 + 5));
  eq("... and the lesson that follows takes over when the margin ends", [over.lesson?.id, over.chosen], ["b2", false]);
  eq("picked before the next lesson came up: the next lesson has it from its first minute", A.pickLesson([b1, b2], clock(17 * 60), "b1", pickedAt(16 * 60 + 20)).lesson?.id, "b2");
  eq("... and the picked lesson until then", A.pickLesson([b1, b2], clock(16 * 60 + 59), "b1", pickedAt(16 * 60 + 20)).lesson?.id, "b1");
  // Five minutes between lessons: the break asks "which class?", the teacher picks the next one, and a third follows.
  const g1 = L("g1", "class-a", "17:00", "18:00");
  const g2 = L("g2", "class-b", "18:05", "19:00");
  const g3 = L("g3", "class-c", "19:05", "20:00");
  eq("the break: nothing is guessed", A.pickLesson([g1, g2, g3], clock(18 * 60 + 2)).kind, "choose");
  eq("the next lesson, picked in the break, holds through it", A.pickLesson([g1, g2, g3], clock(18 * 60 + 40), "g2", pickedAt(18 * 60 + 2)).lesson?.id, "g2");
  eq("... and through the break after it", A.pickLesson([g1, g2, g3], clock(19 * 60 + 2), "g2", pickedAt(18 * 60 + 2)).lesson?.id, "g2");
  eq("... and the third lesson has its own first minute", A.pickLesson([g1, g2, g3], clock(19 * 60 + 5), "g2", pickedAt(18 * 60 + 2)).lesson?.id, "g3");
  // Two classes at once (an admin): the pick stands while its lesson is in its window, and after both when they end together.
  const p1 = L("p1", "class-a", "17:00", "18:30");
  const p2 = L("p2", "class-b", "17:30", "19:00");
  eq("two at once: the pick stands in its lesson", A.pickLesson([p1, p2], clock(18 * 60 + 40), "p1", pickedAt(17 * 60 + 30)).lesson?.id, "p1");
  eq("... and ends when it has left its window and the other is still on", A.pickLesson([p1, p2], clock(18 * 60 + 41), "p1", pickedAt(17 * 60 + 30)).lesson?.id, "p2");
  eq("... picked again after its class, over the one still on: meant, so it holds", A.pickLesson([p1, p2], clock(19 * 60 + 5), "p1", pickedAt(18 * 60 + 45)).lesson?.id, "p1");
  eq("... until a new lesson comes up", A.pickLesson([p1, p2, L("p3", "class-c", "19:30", "20:30")], clock(19 * 60 + 20), "p1", pickedAt(18 * 60 + 45)).chosen, false);
  eq("two that end together: the pick holds after class", A.pickLesson([a, b], clock(21 * 60), "b", pickedAt(17 * 60 + 30)).lesson?.id, "b");
  eq("pickIsStale: the same answers", [
    A.pickIsStale([early, a], clock(17 * 60 + 30), early, clock(14 * 60)),
    A.pickIsStale([early, a], clock(16 * 60 + 49), early, clock(14 * 60)),
    A.pickIsStale([early], clock(23 * 60), early, clock(14 * 60)),
  ], [true, false, false]);

  // A class with two lessons today, rows in any order (the card lists classes, not lessons).
  const m1 = L("m1", "class-a", "09:00", "10:30");
  const m2 = L("m2", "class-a", "17:00", "18:30");
  eq("the class's lesson running now, whichever row comes first", [A.lessonOfClass([m1, m2, b], clock(17 * 60 + 30), "class-a")?.id, A.lessonOfClass([m2, b, m1], clock(17 * 60 + 30), "class-a")?.id], ["m2", "m2"]);
  eq("after both: the one that ended last", A.lessonOfClass([m1, m2], clock(21 * 60), "class-a")?.id, "m2");
  eq("before the second one's window: the morning one", A.lessonOfClass([m2, m1], clock(14 * 60), "class-a")?.id, "m1");
  eq("two of one class with both margins open: the one that started last", A.lessonOfClass([L("n1", "class-a", "17:00", "18:00"), L("n2", "class-a", "18:05", "19:00")], clock(18 * 60 + 2), "class-a")?.id, "n2");
  eq("a class with no lesson open: none", A.lessonOfClass([m2], clock(12 * 60), "class-a"), null);
}

console.log("the provider gives every lesson decision the pick's time");
{
  const src = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
  const calls = src.match(/pickLesson\([^;]*;/g) ?? [];
  eq("four decisions: the card, a command heard, an answer coming back, a press of Talk", calls.length, 4);
  ok("each one passes when the class was picked", calls.every((c) => /chosenAt(Ref\.current)?\)/.test(c)), calls.join(" | "));
  ok("picking a class notes the time and takes that class's lesson by the rule", /lessonOfClass\(mineNow\([^;]+;\s*setChosenSession\(hit \? hit\.id : null\);\s*setChosenAt\(Date\.now\(\)\);/.test(src));
  ok("a pick the day has moved on from is taken off the card", /pickIsStale\(lessonsOpenForPoints\(mineNow\(lessonsQ\.data\), now\), now, c, hanoiNow\(chosenAt\)\)\) setChosenSession\(null\)/.test(src));
  ok("an answer is not dropped for a pick that no longer holds", /const nowPick = lessonNowSync\(\);\s*const picked = nowPick\.kind === "one" && nowPick\.chosen \? nowPick\.lesson\.id : null;/.test(src));
}

console.log("resampler: precomputed kernels = the old formula");
{
  // The old per-tap code (before 1 Dec 2026), as the reference.
  const bh = (x) => { if (x <= -1 || x >= 1) return 0; const t = (x + 1) * Math.PI; return 0.35875 - 0.48829 * Math.cos(t) + 0.14128 * Math.cos(2 * t) - 0.01168 * Math.cos(3 * t); };
  class Old {
    constructor(from, to) { this.from = from; this.to = to; this.step = from / to; const lo = Math.min(from, to); this.fc = (0.475 * lo) / from; this.half = this.step > 1 ? Math.ceil(24 * this.step) : 24; this.carry = new Float32Array(0); this.pos = 0; }
    process(chunk) {
      const buf = new Float32Array(this.carry.length + chunk.length); buf.set(this.carry, 0); buf.set(chunk, this.carry.length);
      const out = []; const { half, fc, step } = this; const n = buf.length; let pos = this.pos;
      while (pos + half < n) {
        const c = Math.floor(pos); let acc = 0;
        for (let i = c - half + 1; i <= c + half; i++) { if (i < 0) continue; const d = i - pos; const arg = 2 * Math.PI * fc * d; const s = d === 0 ? 1 : Math.sin(arg) / arg; acc += buf[i] * s * bh(d / half); }
        out.push(acc * 2 * fc); pos += step;
      }
      const keep = Math.max(0, Math.floor(pos) - half); this.carry = buf.slice(keep); this.pos = pos - keep; return Float32Array.from(out);
    }
  }
  let seed = 3; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
  for (const rate of [48000, 44100, 24000, 22050, 8000]) {
    const x = Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / rate) + 0.2 * rnd());
    const nw = new A.Resampler(rate, 16000), od = new Old(rate, 16000);
    const a = [], b = [];
    for (let o = 0, k = 0; o < x.length; k++) { const len = [941, 2048, 37, 1500][k % 4]; const blk = x.subarray(o, Math.min(x.length, o + len)); a.push(...nw.process(blk)); b.push(...od.process(blk)); o += len; }
    let diff = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) diff = Math.max(diff, Math.abs(a[i] - b[i]));
    ok(`${rate} -> 16000: the table is used`, nw.usesTable);
    // The old code counted its position in floating point; at the very end of the stream it may hold one
    // sample back (or not) where the exact count does the other. Every sample both made must agree.
    ok(`${rate} -> 16000: the same samples as before (max diff < 1e-5)`, Math.abs(a.length - b.length) <= 1 && a.length > 15900 && diff < 1e-5, `${a.length} vs ${b.length}, diff ${diff.toExponential(2)}`);
  }
  const same = new A.Resampler(16000, 16000);
  const chunk = new Float32Array(10);
  ok("16 kHz in: passed through", same.process(chunk) === chunk);
  ok("an odd rate (not a whole number) still works the old way", !new A.Resampler(44100.5, 16000).usesTable && new A.Resampler(44100.5, 16000).process(new Float32Array(4410)).length > 0);
}

console.log("teacher check: threshold by clip length, and the short-clip threshold");
{
  const p = { threshold: 0.5, shortThreshold: 0.38 };
  const f = (s) => Math.round(A.speakerThresholdFor(p, s) * 1e4) / 1e4;
  eq("1.0 s and 1.5 s: the short threshold", [f(1), f(1.5)], [0.38, 0.38]);
  eq("2.25 s: half way", f(2.25), 0.44);
  eq("3 s and longer: the 3 s threshold", [f(3), f(6)], [0.5, 0.5]);
  eq("no short threshold (an older profile): the same for every length", A.speakerThresholdFor({ threshold: 0.45 }, 1), 0.45);
  eq("a short threshold above the long one is never used", A.speakerThresholdFor({ threshold: 0.4, shortThreshold: 0.48 }, 1), 0.4);
  eq("too few 1.5 s windows: none", A.shortThresholdFrom([0.6, 0.6, 0.6, 0.6], 0.5), null);
  eq("the lowest typical window less 0.1 (the lowest 20% left out)", A.shortThresholdFrom([0.74, 0.2, 0.3, 0.55, 0.6, 0.62, 0.64, 0.66, 0.7, 0.72], 0.5), 0.45);
  eq("never above the 3 s threshold", A.shortThresholdFrom([0.8, 0.82, 0.84, 0.86, 0.88], 0.5), 0.5);
  eq("never below the floor", A.shortThresholdFrom([0.3, 0.31, 0.32, 0.33, 0.34], 0.5), A.THRESHOLD_MIN);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
