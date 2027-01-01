// Voice points with no set-up, and the talk key (owner, 10 Dec 2026: "Say HEC, no set-up, plus a talk key").
//
// Why: from 27 Nov to 10 Dec 2026 voice points saved no point. It needed a voiceprint and five "HEC" samples
// made on one microphone in one browser; the classroom laptop's microphone was changed on 8 Dec and the samples
// no longer matched. Now the wake phrase is heard by a speech model in any voice (voice-phrase-spotter.test.mjs
// holds that with real speech); this suite holds everything around it, with a stand-in spotter:
//
//   - who may be listened to: a device where the person has a voiceprint OR switched voice points on. Never
//     anybody else: signing in is not a yes;
//   - who said it, with no voiceprint: on the clip-on, as loud as the wearer = the teacher; a little quieter =
//     unsure (the card waits for a tap); far quieter = somebody else, nothing is sent. Any other microphone:
//     unsure. With a voiceprint the voice is compared as before;
//   - the talk key: a command with no wake word, never unsure, never compared with a voiceprint; no speech in
//     five seconds = nothing; pressed again = that was all;
//   - the talk key, from the record of tries of 10 Dec 2026 (11 Dec): the button's own click is not the
//     command (a 485 ms clip ended a try before the teacher spoke); a teacher who has said little may pause
//     for 1.8 s (a 955 ms clip was sent after 0.9 s); pressed again with nothing said, it keeps waiting
//     (a teacher who pressed twice then spoke to nothing);
//   - silence is not fed to the spotter; a spotter that falls behind, fails or answers late never starts a command;
//   - the talk key's rules (which keys, never while typing a letter, never with Ctrl);
//   - the listening service is told when the clip may hold no wake word.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const V = resolve(repo, "src/lib/voiceAward").replace(/\\/g, "/");
const F = resolve(repo, "supabase/functions/_lib").replace(/\\/g, "/");
const work = mkdtempSync(join(tmpdir(), "hec-voice-nosetup-"));
const out = await build({
  stdin: {
    contents: `
      export * from "${V}/listener/engine"; export * from "${V}/alwaysOn"; export * as TK from "${V}/talkKey"; export * as TTS from "${V}/ttsActivity";
      export { buildPrompt } from "${F}/voice-award-parse";`,
    resolveDir: repo, sourcefile: "entry.ts", loader: "ts",
  },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
});
const bundle = join(work, "nosetup.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const K = await import(pathToFileURL(bundle).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const tick = () => new Promise((r) => setImmediate(r));

// ---------------------------------------------------------------- sound
const RATE = 16000;
let seed = 11;
const noise = (seconds, amp) => {
  const x = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < x.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; x[i] = amp * (seed / 0x3fffffff - 1); }
  return x;
};
const QUIET = 0.0005;
const quiet = (s) => noise(s, QUIET);
const talkSound = (s, amp = 0.2) => noise(s, amp);
const join2 = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const x = new Float32Array(n); let o = 0; for (const p of parts) { x.set(p, o); o += p.length; } return x; };

/** A stand-in spotter: says the phrase at the planned stream positions, once the sound up to 0.4 s past it has come. */
function fakeSpot(plan = []) {
  const calls = [];
  const left = plan.map((p) => ({ ...p }));
  return {
    calls,
    accept(samples, at, fresh) {
      calls.push({ at, n: samples.length, fresh });
      const end = at + samples.length;
      const hits = [];
      for (const p of left) {
        if (!p.done && end >= p.at + 12800) {
          p.done = true;
          hits.push({ phrase: p.phrase ?? "HEC ADD", wakeStart: p.at, wakeEnd: p.at + 3200, end: p.at + 6400, prob: 0.5 });
        }
      }
      return Promise.resolve(hits);
    },
  };
}

function rig(profile, hooks) {
  const ev = { states: [], heard: [], commands: [], rejected: [], spots: [] };
  const eng = new K.ListenerEngine(profile, {
    onState: (s, d) => ev.states.push(d ? `${s}:${d}` : s),
    onCommand: (c) => ev.commands.push(c),
    onRejected: (...a) => ev.rejected.push(a),
    onHeard: (h) => ev.heard.push(h),
  }, { onSpot: (h, used) => ev.spots.push(used), ...hooks });
  let fed = 0;
  const feed = async (wave) => {
    for (let o = 0; o < wave.length; o += 1600) {
      eng.push(wave.subarray(o, Math.min(wave.length, o + 1600)));
      await tick();
    }
    fed += wave.length;
    return fed;
  };
  return { ev, eng, feed, at: () => fed };
}
const profileOf = (embedding) => ({ version: 2, userId: "u", createdAt: "2026-12-10", embedding, threshold: 0.45, shortThreshold: 0.4, wakeTemplates: [], wakeThreshold: 1, micLabel: "Microphone (BOYALINK)" });
const unit = (i) => { const e = new Array(256).fill(0); e[i] = 1; return e; };

// ---------------------------------------------------------------- loudness alone
console.log("who said it, with no voiceprint");
{
  const C = (clipDb, refDb, ref = "running") => ({ clipDb, refDb, ref, close: clipDb === null || refDb === null ? null : refDb - clipDb <= 9 });
  ok("not a clip-on: unsure", K.openVerdict(null) === "near");
  ok("clip-on, as loud as the wearer: the teacher", K.openVerdict(C(-20, -18)) === "sure");
  ok("clip-on, 9 dB quieter: still the teacher (the close-mic rule of 7 Dec)", K.openVerdict(C(-27, -18)) === "sure");
  ok("clip-on, 12 dB quieter: unsure", K.openVerdict(C(-30, -18)) === "near");
  ok("clip-on, exactly 15 dB quieter: unsure", K.openVerdict(C(-33, -18)) === "near");
  ok("clip-on, 16 dB quieter: somebody else", K.openVerdict(C(-34, -18)) === "no");
  ok("clip-on, the wearer's level not known yet: unsure", K.openVerdict(C(-20, null, "none")) === "near");
  ok("clip-on, too little speech in the clip to measure: unsure", K.openVerdict(C(null, -18)) === "near");
  ok("FAR_GAP_DB is 15, above the close gap", K.FAR_GAP_DB === 15);
}

console.log("a spoken command, no voiceprint, an ordinary microphone");
{
  const lead = quiet(2);
  const spot = fakeSpot([{ at: lead.length + 1600 }]);
  const { ev, eng, feed } = rig(null, { spot });
  await feed(lead);
  ok("silence is not handed to the spotter", spot.calls.length === 0);
  await feed(join2(talkSound(2), quiet(2)));
  ok("speech is, from a little before it began, marked as a new stretch", spot.calls.length > 5 && spot.calls[0].fresh === true && spot.calls[0].at < lead.length && spot.calls[0].at >= lead.length - 0.5 * RATE, JSON.stringify(spot.calls[0]));
  ok("pieces follow each other without a gap or an overlap", spot.calls.every((c, i) => i === 0 || c.fresh || c.at === spot.calls[i - 1].at + spot.calls[i - 1].n));
  ok("heard once, by the phrase", ev.heard.length === 1 && ev.heard[0].trigger === "phrase" && ev.heard[0].phrase === "HEC ADD");
  ok("sent, unsure (the card waits for a tap), with no voice score", ev.commands.length === 1 && ev.commands[0].unsure === true && Number.isNaN(ev.commands[0].speakerScore) && ev.commands[0].closeMic === undefined);
  ok("the clip starts before the wake word and ends after the speech", ev.commands[0].durationMs >= 2000 && ev.commands[0].durationMs <= 2900, String(ev.commands[0]?.durationMs));
  ok("no voice model was asked for", !ev.states.some((s) => s.startsWith("checking")));
  ok("the old wake word did not run", eng.wakeChecks === 0);
  const n = spot.calls.length;
  await feed(quiet(4));
  ok("after the command, silence is not fed again", spot.calls.length === n);
}

console.log("the clip-on: loudness decides");
{
  // 13 x 2 s of the wearer talking, so the engine knows their level (it needs 20 s of speech).
  const warm = [];
  for (let i = 0; i < 13; i++) warm.push(talkSound(2, 0.2), quiet(1.8));
  const warmWave = join2(...warm);
  const mk = async (amp) => {
    const at = warmWave.length + RATE; // 1 s of quiet, then the command
    const spot = fakeSpot([{ at: at + 1600 }]);
    const r = rig(null, { spot, closeMic: () => ({ on: true, sameMicAsProfile: false }) });
    await r.feed(warmWave);
    r.ev.heard.length = 0; r.ev.commands.length = 0; r.ev.rejected.length = 0;
    await r.feed(join2(quiet(1), talkSound(2, amp), quiet(2)));
    return r.ev;
  };
  const loud = await mk(0.2);
  ok("as loud as the wearer: sent as the teacher's, no tap needed", loud.commands.length === 1 && !loud.commands[0].unsure && loud.commands[0].closeMic?.close === true && loud.commands[0].closeMic.ref === "running", JSON.stringify(loud.commands[0]?.closeMic));
  const mid = await mk(0.2 * Math.pow(10, -12 / 20));
  ok("12 dB quieter: sent, unsure", mid.commands.length === 1 && mid.commands[0].unsure === true && mid.commands[0].closeMic?.close === false, JSON.stringify(mid.commands[0]?.closeMic));
  const far = await mk(0.2 * Math.pow(10, -22 / 20));
  ok("22 dB quieter (a child across the room): nothing is sent", far.commands.length === 0 && far.rejected.length === 1 && far.rejected[0][0] === "not_teacher" && far.rejected[0][3]?.close === false && far.rejected[0][4]?.trigger === "phrase", JSON.stringify(far.rejected[0]));
  // Before the wearer's level is known
  const spot = fakeSpot([{ at: RATE + 1600 }]);
  const early = rig(null, { spot, closeMic: () => ({ on: true, sameMicAsProfile: false }) });
  await early.feed(join2(quiet(1), talkSound(2), quiet(2)));
  ok("in the first seconds, before the wearer's level is known: unsure", early.ev.commands.length === 1 && early.ev.commands[0].unsure === true && early.ev.commands[0].closeMic?.ref === "none");
}

console.log("with a voiceprint, the voice is still compared");
{
  let embeds = 0;
  const mk = async (same) => {
    const spot = fakeSpot([{ at: RATE + 1600 }]);
    const r = rig(profileOf(unit(0)), { spot, embed: async () => { embeds++; return Float32Array.from(unit(same ? 0 : 1)); } });
    await r.feed(join2(quiet(1), talkSound(2), quiet(2)));
    await tick();
    return r;
  };
  const a = await mk(true);
  ok("the teacher's voice: sent, sure, with its score", a.ev.commands.length === 1 && !a.ev.commands[0].unsure && a.ev.commands[0].speakerScore > 0.99 && a.ev.commands[0].trigger === "phrase" && Array.isArray(a.ev.commands[0].embedding));
  ok("the spotter woke it, not the five HEC samples", a.eng.wakeChecks === 0);
  const b = await mk(false);
  ok("another voice: nothing is sent", b.ev.commands.length === 0 && b.ev.rejected[0]?.[0] === "not_teacher" && b.ev.rejected[0][1] < 0.01);
  ok("the voice model ran once for each", embeds === 2, String(embeds));
}

console.log("the talk key");
{
  let embeds = 0;
  const spot = fakeSpot();
  const { ev, eng, feed } = rig(profileOf(unit(0)), { spot, embed: async () => { embeds++; return Float32Array.from(unit(1)); } });
  await feed(quiet(1));
  ok("pressed: recording starts with no wake word", eng.talk("key") === "started" && ev.states[ev.states.length - 1] === "recording" && ev.heard[0]?.trigger === "key");
  await feed(join2(quiet(0.6), talkSound(1.5), quiet(1.5)));
  await tick();
  const c = ev.commands[0];
  ok("what was said is sent as the teacher's: never unsure, never compared with a voiceprint", ev.commands.length === 1 && c.trigger === "key" && !c.unsure && embeds === 0 && Number.isNaN(c.speakerScore));
  ok("the clip is the speech, not the wait before it", c && c.durationMs >= 1500 && c.durationMs <= 2200, String(c?.durationMs));
  ok("nothing went to the spotter while it recorded", spot.calls.every((k) => k.at + k.n <= RATE + 1600));

  eng.talk("button");
  await feed(quiet(K.TALK_WAIT_S + 0.3));
  ok("pressed, then nothing said for five seconds: never mind", ev.commands.length === 1 && ev.rejected.length === 1 && ev.rejected[0][0] === "nothing_said" && ev.rejected[0][4]?.trigger === "button" && ev.states[ev.states.length - 1] === "listening");

  ok("pressed twice with nothing said: it keeps waiting, nothing is thrown away", eng.talk("key") === "started" && eng.talk("key") === "started" && ev.rejected.length === 1 && ev.heard.length === 3 && ev.states[ev.states.length - 1] === "recording");

  ok("and a third press is still the same wait", eng.talk("key") === "started" && ev.heard.length === 3);
  await feed(talkSound(1.5));
  ok("pressed again while talking: that was all", eng.talk("key") === "ended" && ev.commands.length === 2 && ev.commands[1].trigger === "key");
  await feed(quiet(1));

  ok("cancelTalk when not recording does nothing", eng.cancelTalk() === false);
  eng.talk("button");
  await feed(talkSound(0.8));
  ok("cancelTalk while recording stops immediately without sending or rejecting", eng.cancelTalk() === true && ev.commands.length === 2 && ev.rejected.length === 1 && ev.states[ev.states.length - 1] === "listening");

  eng.pause();
  ok("paused (something else uses the microphone): the key does nothing", eng.talk("key") === "busy");
  eng.resume();
  eng.stop();
  ok("stopped: the key does nothing", eng.talk("key") === "busy");
}
console.log("the talk key, from the record of tries (11 Dec 2026)");
{
  const click = () => talkSound(0.03, 0.3);
  {
    // 10 Dec 2026 16:02:49Z: Talk pressed, the clip ended 0.87 s later, 485 ms long: the button's own click.
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("button");
    await feed(join2(quiet(0.05), click(), quiet(1.5), talkSound(2), quiet(1.5)));
    const c = ev.commands[0];
    ok("the button's click, then the command 1.5 s later: one command, nothing thrown away", ev.commands.length === 1 && ev.rejected.length === 0 && c.trigger === "button");
    ok("the clip is the command, without the click and the wait", c && c.durationMs >= 2000 && c.durationMs <= 2700, String(c?.durationMs));
  }
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("button");
    await feed(join2(quiet(0.05), click(), quiet(K.TALK_WAIT_S + 0.5)));
    ok("a click and then nothing: 'nothing said' after five seconds, not 'too short' after one", ev.commands.length === 0 && ev.rejected.length === 1 && ev.rejected[0][0] === "nothing_said" && ev.states[ev.states.length - 1] === "listening");
  }
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("key");
    await feed(join2(click(), quiet(1), click(), quiet(1), talkSound(2), quiet(1.5)));
    ok("two knocks before the command are both let go", ev.commands.length === 1 && ev.rejected.length === 0 && ev.commands[0].durationMs <= 2700, String(ev.commands[0]?.durationMs));
  }
  {
    // 10 Dec 2026 16:03:17Z: a 955 ms clip was sent after a 0.9 s pause.
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("key");
    await feed(join2(quiet(0.3), talkSound(0.6), quiet(1.3), talkSound(1.5)));
    ok("'add twenty' ... 1.3 s to find the name ...: still the same command", ev.commands.length === 0 && ev.rejected.length === 0);
    await feed(quiet(1.2));
    const c = ev.commands[0];
    ok("and it goes out whole, the pause inside it", ev.commands.length === 1 && c.durationMs >= 3300 && c.durationMs <= 4100, String(c?.durationMs));
  }
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("key");
    await feed(join2(quiet(0.3), talkSound(0.6), quiet(1.5)));
    ok("a short word waits longer than 0.9 s for more", ev.commands.length === 0 && ev.rejected.length === 0);
    await feed(quiet(0.6));
    ok("and is sent after 1.8 s of quiet (a 'yes' to a card)", ev.commands.length === 1 && ev.commands[0].durationMs <= 1300, String(ev.commands[0]?.durationMs));
  }
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("key");
    await feed(join2(quiet(0.3), talkSound(2.2), quiet(1.1)));
    ok("a whole command still ends after 0.9 s of quiet, as before", ev.commands.length === 1 && ev.commands[0].durationMs >= 2300 && ev.commands[0].durationMs <= 2900, String(ev.commands[0]?.durationMs));
  }
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("button");
    await feed(quiet(4));
    ok("pressed again after four silent seconds: the wait starts again", eng.talk("button") === "started" && ev.rejected.length === 0);
    await feed(quiet(4));
    ok("so four more silent seconds are not yet 'nothing said'", ev.rejected.length === 0 && ev.states[ev.states.length - 1] === "recording");
    await feed(join2(talkSound(2), quiet(1.5)));
    ok("and the command said then is heard", ev.commands.length === 1 && ev.commands[0].trigger === "button");
  }
  ok("the numbers: a knock is under 0.2 s, 'little said' is under 1.2 s and may pause 1.8 s", K.TALK_BLIP_FRAMES === 20 && K.TALK_SHORT_FRAMES === 120 && K.TALK_SHORT_END_FRAMES === 180 && K.TALK_SHORT_END_FRAMES > K.END_SILENCE_FRAMES);
}

console.log("what it heard, for the record of tries");
{
  const lead = quiet(2);
  const spot = fakeSpot([{ at: lead.length + 1600 }]);
  const { eng, feed } = rig(null, { spot });
  await feed(lead);
  const none = eng.heard();
  ok("a silent room: no speech, no phrase", none.speechS === 0 && none.hits === 0 && none.hitsUnused === 0 && none.dropped === 0, JSON.stringify(none));
  await feed(join2(talkSound(2), quiet(2)));
  await tick();
  const h = eng.heard();
  ok("two seconds of talk with the phrase in it: speech counted in seconds, one phrase heard and used", h.speechS >= 2 && h.speechS <= 3 && h.hits === 1 && h.hitsUnused === 0, JSON.stringify(h));
}

{
  const lead = quiet(1);
  const spot = fakeSpot([{ at: lead.length + 1600 }]);
  const { ev, eng, feed } = rig(null, { spot });
  await feed(join2(lead, talkSound(1.2)));
  ok("while a spoken command is being recorded the key waits its turn", ev.heard.length === 1 && eng.talk("key") === "busy");
  await feed(quiet(2));
  ok("and the spoken command still goes out", ev.commands.length === 1 && ev.commands[0].trigger === "phrase");
}
{
  // No spotter and no voiceprint (the model could not load): only the key works, and nothing else ever records.
  const { ev, eng, feed } = rig(null, {});
  await feed(join2(quiet(1), talkSound(2), quiet(2)));
  ok("with neither spotter nor voiceprint, speech alone starts nothing", ev.heard.length === 0 && ev.commands.length === 0);
  eng.talk("key");
  await feed(join2(talkSound(1.5), quiet(1.5)));
  ok("the talk key still works there", ev.commands.length === 1 && ev.commands[0].trigger === "key");
}

console.log("a spotter that is late, behind or broken");
{
  // Late: the answer comes when 6 s more sound has passed.
  let release = null;
  const spot = { calls: 0, accept(s, at) { this.calls++; if (this.calls === 3) return new Promise((r) => { release = () => r([{ phrase: "HEC ADD", wakeStart: at, wakeEnd: at + 3200, end: at + 6400, prob: 0.5 }]); }); return Promise.resolve([]); } };
  const { ev, feed } = rig(null, { spot });
  await feed(join2(quiet(1), talkSound(2), quiet(6)));
  release?.();
  await tick(); await tick();
  ok("a phrase reported more than five seconds late starts nothing", ev.spots.length === 1 && ev.spots[0] === false && ev.heard.length === 0 && ev.commands.length === 0);
}
{
  const spot = { accept: () => new Promise(() => {}) };
  const { ev, eng, feed } = rig(null, { spot });
  await feed(join2(quiet(1), talkSound(2), quiet(0.5), talkSound(2), quiet(0.5), talkSound(2)));
  ok("a spotter that never answers: sound is dropped past 12 pieces, nothing piles up, nothing breaks", eng.spotDropped > 0 && ev.commands.length === 0 && !ev.states.some((s) => s.startsWith("error")), String(eng.spotDropped));
  ok("and the talk key still works", eng.talk("key") === "started");
}
{
  const spot = { accept: () => Promise.reject(new Error("worker gone")) };
  const { ev, feed } = rig(null, { spot });
  await feed(join2(quiet(1), talkSound(2), quiet(1)));
  await tick();
  ok("three failures in a row are reported once, so the listener is started again", ev.states.filter((s) => s === `error:${K.SPOT_STOPPED}`).length === 1, ev.states.join(","));
}
{
  // A phrase heard in sound that was already a command is not a second command.
  const lead = quiet(1);
  const spot = fakeSpot([{ at: lead.length + 1600 }]);
  const { ev, eng, feed } = rig(null, { spot });
  await feed(join2(lead, talkSound(2), quiet(2)));
  const before = ev.heard.length;
  // an answer about the same place arrives again (a restarted worker fed the tail once more)
  spot.accept = (s, at) => Promise.resolve([{ phrase: "HEC ADD", wakeStart: lead.length + 1600, wakeEnd: lead.length + 4800, end: lead.length + 8000, prob: 0.5 }]);
  await feed(join2(talkSound(0.5), quiet(2)));
  ok("the same words are never a second command", before === 1 && ev.heard.length === 1 && ev.commands.length === 1 && eng.spotDropped === 0, `${ev.heard.length} heard`);
}

// ---------------------------------------------------------------- who may be listened to
console.log("who may be listened to");
{
  const base = () => {
    let s = K.initialAlwaysOn();
    s = K.reduceAlwaysOn(s, { type: "USER_CHANGED", allowed: true });
    return s;
  };
  const step = (s, ...es) => es.reduce((a, e) => K.reduceAlwaysOn(a, e), s);
  const notChosen = step(base(), { type: "PREF", on: true }, { type: "PROFILE", status: "missing" });
  ok("signed in, never switched on, no voiceprint: the microphone stays shut", !K.wantsLock(notChosen) && notChosen.state === "hidden" && !K.mayListen(notChosen));
  const chosen = step(base(), { type: "PREF", on: true, chosen: true }, { type: "PROFILE", status: "missing" });
  ok("switched on by the person, no voiceprint: it listens", K.wantsLock(chosen) && chosen.state !== "hidden" && chosen.optedIn);
  const outdated = step(base(), { type: "PREF", on: true, chosen: true }, { type: "PROFILE", status: "outdated" });
  ok("an old voiceprint no longer blocks it", K.wantsLock(outdated));
  const waiting = step(base(), { type: "PREF", on: true, chosen: true });
  ok("while the voiceprint is still being looked up it waits (one start, with the voiceprint if there is one)", !K.wantsLock(waiting) && K.wantsLock(step(waiting, { type: "PROFILE", status: "ready" })));
  const withPrint = step(base(), { type: "PREF", on: true }, { type: "PROFILE", status: "ready" });
  ok("a voiceprint and not switched off: it listens, as before", K.wantsLock(withPrint) && !withPrint.optedIn);
  const off = step(chosen, { type: "PREF", on: false });
  ok("switched off: hidden, and the yes is gone", !K.wantsLock(off) && off.state === "hidden" && !off.optedIn);
  ok("off, then a plain 'not off' from another tab: still not a yes", !K.wantsLock(step(off, { type: "PREF", on: true })));
  const other = step(chosen, { type: "USER_CHANGED", allowed: true });
  ok("another person signs in: the last one's yes does not carry over", !other.optedIn && !K.wantsLock(step(other, { type: "PROFILE", status: "missing" })));
  const family = step(K.initialAlwaysOn(), { type: "USER_CHANGED", allowed: false }, { type: "PREF", on: true, chosen: true }, { type: "PROFILE", status: "missing" });
  ok("a parent or a child: never", !K.wantsLock(family) && family.state === "hidden");
  const never = step(chosen, { type: "ROUTE", mode: "never" });
  ok("a page that never listens (the board window): never", !K.wantsLock(never));
  const started = step(chosen, { type: "LOCK", status: "held" }, { type: "PERMISSION", state: "granted" }, { type: "GESTURE" });
  ok("with the lock, the permission and a tap it starts", started.run.kind === "starting", started.run.kind);
}

// ---------------------------------------------------------------- the key itself
console.log("the talk key's rules");
{
  const T = K.TK;
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const st = mem();
  ok("F9 until the person picks one", T.readTalkKey("u1", st) === "F9" && T.TALK_KEY_DEFAULT === "F9");
  T.writeTalkKey("u1", "PageDown", st);
  ok("a clicker's button can be the key", T.readTalkKey("u1", st) === "PageDown" && T.talkKeyLabel("PageDown") === "Page Down");
  ok("it is kept per person", T.readTalkKey("u2", st) === "F9");
  T.writeTalkKey("u1", "", st);
  ok("no talk key at all is a choice", T.readTalkKey("u1", st) === "");
  T.writeTalkKey("u1", null, st);
  ok("back to F9", T.readTalkKey("u1", st) === "F9");
  T.writeTalkKey("u1", "Escape", st);
  ok("Escape, Tab, Enter, Space and the modifier keys can never be it", T.readTalkKey("u1", st) === "F9" && ["Escape", "Tab", "Enter", "Space", "ShiftLeft", "ControlRight", "AltLeft", "MetaLeft", "CapsLock", "", null, "Unidentified"].every((c) => !T.talkKeyOk(c)));
  ok("letters, digits, function and paging keys can", ["F9", "KeyB", "Digit5", "PageDown", "PageUp", "ArrowRight", "F13", "Period"].every((c) => T.talkKeyOk(c)));
  ok("names: B, 5, F9, Arrow Right", T.talkKeyLabel("KeyB") === "B" && T.talkKeyLabel("Digit5") === "5" && T.talkKeyLabel("F9") === "F9" && T.talkKeyLabel("ArrowRight") === "Arrow Right");
  ok("the key pressed is a talk press", T.isTalkPress({ code: "F9" }, "F9"));
  ok("another key is not", !T.isTalkPress({ code: "F8" }, "F9"));
  ok("a key held down counts once", !T.isTalkPress({ code: "F9", repeat: true }, "F9"));
  ok("with Ctrl, Alt or the Windows key it is a shortcut, not a talk press", !T.isTalkPress({ code: "KeyB", ctrlKey: true }, "KeyB") && !T.isTalkPress({ code: "KeyB", altKey: true }, "KeyB") && !T.isTalkPress({ code: "KeyB", metaKey: true }, "KeyB"));
  ok("a letter typed into a text box is a letter", !T.isTalkPress({ code: "KeyB", typing: true }, "KeyB") && !T.isTalkPress({ code: "PageDown", typing: true }, "PageDown"));
  ok("a function key works while typing too", T.isTalkPress({ code: "F9", typing: true }, "F9"));
  ok("no talk key: nothing is a talk press", !T.isTalkPress({ code: "F9" }, ""));
}

// ---------------------------------------------------------------- wiring
console.log("wiring");
{
  const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
  ok("switching on no longer opens the voice set-up", !/if \(on && profileRef\.current\.state !== "ready"\)/.test(ctx));
  ok("switching on is recorded as the person's yes", ctx.includes('dispatch({ type: "PREF", on: true, chosen: true });'));
  ok("at start-up only a stored \"on\" is a yes", ctx.includes('dispatch({ type: "PREF", on: stored !== "off", chosen: stored === "on" });'));
  ok("the listener starts without a voiceprint, and only where it may listen", ctx.includes("if (startBusy.current || !mayListen(aoRef.current)) return;") && /startListener\(p, makeEvents\(token\)/.test(ctx));
  ok("a key press never opens the microphone: it needs a running listener", /if \(!h\?\.talk \|\| cur\.state !== "listening"\)/.test(ctx));
  ok("the talk key listens only where voice points is on", /if \(!voiceOn \|\| !talkKey\) return;/.test(ctx));
  ok("the service is told when the talk key started it", ctx.includes('clip.trigger === "key" || clip.trigger === "button" ? { trigger: clip.trigger } : {}'));
  const fn = readFileSync(resolve(repo, "supabase/functions/voice-award/index.ts"), "utf8");
  ok("the function passes it to the prompt", fn.includes('buildPrompt(roster, { talkKey: body?.trigger === "key" || body?.trigger === "button" })'));
  const roster = [{ id: "a", fullName: "Bella", nicknames: [] }];
  const p0 = K.buildPrompt(roster), p1 = K.buildPrompt(roster, { talkKey: true });
  ok("a spoken command's prompt is as it was", p0.includes('has just said the wake word "HEC"') && !p0.includes("talk button"));
  ok("the talk key's prompt says the wake word may be missing", p1.includes("talk button") && p1.includes('may or may not come first') && p1.split("\n").slice(1).join("\n") === p0.split("\n").slice(1).join("\n"));
  const idx = readFileSync(resolve(repo, "src/lib/voiceAward/listener/index.ts"), "utf8");
  ok("the 26 MB voice model is fetched only for a teacher with a voiceprint", /const embedder = profile\s*\?/.test(idx));
  ok("a spotter that cannot load leaves the old wake word (with a voiceprint) or the talk key", idx.includes('if (!spotter) mode = profile ? "samples" : "key";'));
  const tool = readFileSync(resolve(repo, "src/components/classroom-tools/VoiceAwardTool.tsx"), "utf8");
  ok("the card has a Talk button and shows the talk key", tool.includes("onClick={talk}") && tool.includes("talkKeyLabel(talkKey)"));
  ok("picking a key marks itself, so the press is not also a talk press", tool.includes("data-hec-picking-talk-key") && ctx.includes("[data-hec-picking-talk-key]"));
  const strip = readFileSync(resolve(repo, "src/components/voiceAward/VoiceListeningStrip.tsx"), "utf8");
  ok("floating listening strip is mounted and clickable over Radix sheets", ctx.includes("<VoiceListeningStrip />") && strip.includes('pointerEvents: "auto"') && strip.includes("data-voice-strip-done") && strip.includes("data-voice-strip-cancel"));
}

// ---------------------------------------------------------------- four classroom upgrades (16 Dec 2026)
console.log("classroom upgrades: relative-peak silence, hold-to-talk, and app TTS self-mute");
{
  // 1. Relative-to-peak silence detection: background chatter 22 dB below the teacher does not hold the clip open
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("button");
    // Teacher speaks at amp 0.2 (~ -18.8 dB) for 1.8 s, then kids chatter at amp 0.015 (~ -41 dB, 30 dB above quiet floor!) for 4.5 s
    await feed(join2(quiet(0.1), talkSound(1.8, 0.2), talkSound(4.5, 0.015)));
    await tick();
    const c = ev.commands[0];
    ok("relative-peak VAD ends the clip during quieter background chatter instead of waiting for silence", ev.commands.length === 1 && c.trigger === "button", String(ev.commands.length));
    ok("trailing background chatter is trimmed off the clip", c && c.durationMs >= 1800 && c.durationMs <= 2650, String(c?.durationMs));
  }
  {
    // Same relative-peak cutoff on a wake-phrase command
    const lead = quiet(1.5);
    const spot = fakeSpot([{ at: lead.length + 1600 }]);
    const { ev, feed } = rig(null, { spot });
    await feed(lead);
    await feed(join2(talkSound(2.0, 0.2), talkSound(4.5, 0.015)));
    await tick();
    const c = ev.commands[0];
    ok("wake-phrase command also trims trailing background chatter cleanly", ev.commands.length === 1 && c && c.durationMs >= 2000 && c.durationMs <= 2950, String(c?.durationMs));
  }

  // 1b. No live words to go by (1 Jan 2027): in the lessons of 31 Dec 21 of 63 commands ran to the 7 s limit.
  {
    const run = async (...sound) => {
      const lead = quiet(1.5);
      const { ev, feed, at } = rig(null, { spot: fakeSpot([{ at: lead.length + 1600 }]), endSilenceFrames: () => null });
      await feed(lead);
      let sentAt = null;
      const all = join2(...sound);
      for (let o = 0; o < all.length; o += 1600) {
        await feed(all.subarray(o, o + 1600));
        if (sentAt === null && ev.commands.length) sentAt = (at() - lead.length) / RATE;
      }
      return { ev, sentAt };
    };
    // amp 0.2 against 0.038 = the class 14 dB under the teacher: inside the 17 dB that kept the clip open.
    let r = await run(talkSound(2.2, 0.2), talkSound(7, 0.038));
    ok("a whole command in a noisy class ends about 1 s after the teacher stops", r.ev.commands.length === 1 && r.sentAt >= 3 && r.sentAt <= 3.7, String(r.sentAt));
    r = await run(talkSound(1.0, 0.2), talkSound(1.4, 0.038), talkSound(1.2, 0.2), talkSound(5, 0.038));
    ok("little said yet: a 1.4 s look for the name does not cut the command, noise or not", r.ev.commands.length === 1 && r.sentAt > 4.3 && r.sentAt <= 5.3, String(r.sentAt));
    r = await run(talkSound(2.2, 0.2), quiet(0.7), talkSound(1.0, 0.2), quiet(4));
    ok("a 0.7 s breath in a longer command does not cut it", r.ev.commands.length === 1 && r.ev.commands[0].durationMs >= 3900, String(r.ev.commands[0]?.durationMs));
    r = await run(talkSound(2.2, 0.2), talkSound(0.5, 0.038), quiet(4));
    ok("a last word said 14 dB softer stays in the clip", r.ev.commands.length === 1 && r.ev.commands[0].durationMs >= 2700, String(r.ev.commands[0]?.durationMs));
    ok("live words still decide when there are some", readFileSync(resolve(repo, "src/lib/voiceAward/listener/index.ts"), "utf8").includes("words.trim() ? adaptiveSilenceFrames(words, getActiveLiveRoster()) : null"));
  }

  // 2. Hold-to-talk: stays open across long pauses while held, sends immediately on release (or cancels if silent)
  {
    const { ev, eng, feed } = rig(null, {});
    await feed(quiet(1));
    eng.talk("button");
    eng.setHolding(true);
    // 2.2 s quiet before speaking, 1.0 s speech, 2.4 s mid-sentence pause (> 1.8 s), 1.0 s speech
    await feed(join2(quiet(2.2), talkSound(1.0, 0.2), quiet(2.4), talkSound(1.0, 0.2)));
    ok("while held down, a 2.4 s mid-sentence pause does not cut the command", ev.commands.length === 0 && ev.rejected.length === 0);
    const rel = eng.releaseHold();
    ok("releasing hold sends the whole command immediately with zero silence wait", rel === "sent" && ev.commands.length === 1 && ev.commands[0].durationMs >= 4200 && ev.commands[0].durationMs <= 4900, `${rel} / ${ev.commands[0]?.durationMs}`);

    // Silent hold -> release cancels cleanly without sending
    eng.talk("key");
    eng.setHolding(true);
    await feed(quiet(6.0));
    ok("holding past 5 s without speaking does not time out while still held", ev.rejected.length === 0 && ev.states[ev.states.length - 1] === "recording");
    const relSilent = eng.releaseHold();
    ok("releasing a silent hold cancels cleanly back to listening", relSilent === "cancelled" && ev.commands.length === 1 && ev.states[ev.states.length - 1] === "listening");

    // finishOrCancelTalk (floating strip Done button)
    eng.talk("button");
    await feed(quiet(0.5));
    ok("Done on floating strip with nothing said yet cancels cleanly", eng.finishOrCancelTalk() === "cancelled" && ev.states[ev.states.length - 1] === "listening");
    eng.talk("button");
    await feed(talkSound(1.4, 0.2));
    ok("Done on floating strip after speaking sends immediately", eng.finishOrCancelTalk() === "sent" && ev.commands.length === 2);
  }

  // 3. App TTS self-mute (ttsActivity + appSpeaking hook)
  {
    K.TTS.resetAppSpeechForTests();
    let nowMs = 10_000;
    ok("idle: app is not speaking", K.TTS.isAppSpeaking(nowMs) === false);
    const stopSpeech = K.TTS.beginAppSpeech(nowMs);
    ok("while TTS plays: isAppSpeaking is true", K.TTS.isAppSpeaking(nowMs + 500) === true);

    const lead = quiet(1);
    const spot = fakeSpot([{ at: lead.length + 1600 }]);
    const { ev, eng, feed } = rig(null, { spot, appSpeaking: () => K.TTS.isAppSpeaking(nowMs) });
    await feed(join2(lead, talkSound(2, 0.2), quiet(1)));
    ok("while app TTS plays, laptop speaker audio never feeds the wake spotter", spot.calls.length === 0 && ev.heard.length === 0 && ev.commands.length === 0);

    // Manual Talk button still works even if game audio is playing
    eng.talk("button");
    await feed(join2(talkSound(1.5, 0.2), quiet(1.2)));
    ok("manual Talk button still works while app audio plays", ev.commands.length === 1 && ev.commands[0].trigger === "button");

    // End TTS: 350 ms acoustic tail stays muted, then wake spotting resumes
    nowMs = 20_000;
    stopSpeech(nowMs);
    ok("200 ms after TTS ends: still muted for room echo tail", K.TTS.isAppSpeaking(nowMs + 200) === true);
    nowMs += K.TTS.APP_SPEECH_TAIL_MS + 20;
    ok("past 350 ms tail: wake spotting resumes", K.TTS.isAppSpeaking(nowMs) === false);

    const spot2 = fakeSpot([{ at: RATE + 1600 }]);
    const r2 = rig(null, { spot: spot2, appSpeaking: () => K.TTS.isAppSpeaking(nowMs) });
    await r2.feed(join2(quiet(1), talkSound(2, 0.2), quiet(1.5)));
    ok("spoken wake phrase triggers normally again once TTS tail ends", spot2.calls.length > 0 && r2.ev.commands.length === 1);
    K.TTS.resetAppSpeechForTests();
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
