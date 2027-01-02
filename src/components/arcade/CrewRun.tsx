/**
 * Hushbreakers, Crew Run: Grand Expedition Relay & Wooden Chest Post (owner, 11 Dec 2026).
 * The rules are crewRun.ts, the city is world/HushWorld.ts; this screen wraps the relay in a handcrafted
 * Expedition Route Map & Brass Compass HUD with passport-stamp charter cards, oak & brass-strapped expedition
 * chests (engraved I / II / III with the unlocking explorer's <GameAvatar>), and <CrewAvatarStack> honours.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { answer, arrive, begin, pick, proceed, riderOf, shouted, skip, standings, start, summary, SHOUT, type RunState } from "@/lib/arcade/crewRun";
import { spokenWords } from "@/lib/speakGames/hear";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, JuicyStamp, Shield, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { useGateLog } from "./GateLog";
import { QuestionPanel, usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import { HushWorld } from "./world/HushWorld";
import "./hush.css";
import "./cityModes.css";
import { useGuards } from "./guards";

/** Crew Run takes what every mode takes (modes/mode.ts). */
export type CrewRunProps = ModeProps;

const ROMAN = ["I", "II", "III"] as const;
const CHEST_ACCENTS = ["var(--hb-gold)", "var(--hb-right)", "var(--hb-pink)"] as const;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

function BrassCompassSvg({ angle }: { angle: number }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.55" />
      <path d="M32 7v6M32 51v6M7 32h6M51 32h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <g transform={`rotate(${angle} 32 32)`}>
        <polygon points="32,12 37,32 32,29 27,32" fill="var(--cm-wax)" />
        <polygon points="32,52 37,32 32,35 27,32" fill="var(--cm-walnut)" />
        <circle cx="32" cy="32" r="3.5" fill="var(--cm-parchment-hi)" stroke="var(--cm-walnut)" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

function PassportStampSvg() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray="4 2.5" />
      <circle cx="18" cy="18" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M18 9l2.4 5.4 5.8.6-4.3 3.9 1.2 5.7L18 21.7l-5.1 2.9 1.2-5.7-4.3-3.9 5.8-.6Z" fill="currentColor" />
    </svg>
  );
}

function ChestStrapsSvg() {
  return (
    <svg className="cm-rally-chest-straps" viewBox="0 0 380 430" preserveAspectRatio="none" aria-hidden="true">
      {/* Horizontal lid rim band */}
      <rect x="6" y="138" width="368" height="18" fill="var(--cm-brass)" stroke="var(--cm-walnut)" strokeWidth="3" />
      {/* Left and right vertical riveted brass straps */}
      <rect x="44" y="8" width="26" height="414" rx="4" fill="var(--cm-brass)" stroke="var(--cm-walnut)" strokeWidth="3" />
      <rect x="310" y="8" width="26" height="414" rx="4" fill="var(--cm-brass)" stroke="var(--cm-walnut)" strokeWidth="3" />
      {/* Brass rivets along the straps */}
      {[36, 92, 147, 206, 276, 346, 396].map((y) => (
        <g key={y} fill="var(--cm-brass-hi)" stroke="var(--cm-walnut)" strokeWidth="1.8">
          <circle cx="57" cy={y} r="4.2" />
          <circle cx="323" cy={y} r="4.2" />
        </g>
      ))}
    </svg>
  );
}

function ChestLockSvg() {
  return (
    <svg className="cm-rally-chest-lock" viewBox="0 0 96 110" aria-hidden="true">
      <path
        d="M22 14h52l12 16v38c0 20-16 34-38 38-22-4-38-18-38-38V30Z"
        fill="var(--cm-brass)"
        stroke="var(--cm-walnut)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M28 22h40l8 11v33c0 15-12 26-28 29-16-3-28-14-28-29V33Z"
        fill="var(--cm-brass-hi)"
        opacity="0.45"
      />
      <circle cx="48" cy="48" r="10" fill="var(--cm-walnut)" />
      <path d="M44 52l-3 22h14l-3-22Z" fill="var(--cm-walnut)" />
      <circle cx="28" cy="34" r="3.2" fill="var(--cm-walnut)" />
      <circle cx="68" cy="34" r="3.2" fill="var(--cm-walnut)" />
    </svg>
  );
}

export function CrewRun(p: CrewRunProps) {
  const still = useMotionLevel() !== "full";
  const micOn = usable(p.ear);
  const [run, setRun] = useState<RunState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, answers: p.answers, mic: micOn, seed: p.seed ?? Math.floor(Math.random() * 1e9) + 1 }));
  const runRef = useRef(run);
  runRef.current = run;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HushWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const tryAbort = useRef<AbortController | null>(null);
  const startedAt = useRef(0);

  const [shake, setShake] = useState(false);
  const [paused, setPaused] = useState(false);
  const guard = useGuards(paused);
  const [sound, setSound] = useState<SoundMode>("all");
  const [meter, setMeter] = useState(0);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);

  const t = run.current;
  const plan = run.plan;
  const crew = t ? run.crews[t.crew] : null;
  const rider = t ? riderOf(run, t.rider) : null;
  const colours = useMemo(() => run.crews.map((c) => c.colour), [run.crews]);

  // ------------------------------------------------------------------ the world and the sound

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const world = new HushWorld(canvas, { crews: colours, quality: p.quality, calm, look: p.look });
    worldRef.current = world;
    const audio = new HushAudio();
    audioRef.current = audio;
    setSound(audio.mode);
    (window as unknown as { __hush?: unknown }).__hush = { stats: () => world.stats(), state: () => runRef.current, world };
    const fit = () => world.setSideHud(window.innerWidth / window.innerHeight >= 1);
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      tryAbort.current?.abort();
      stopVoice();
      world.dispose();
      audio.dispose();
      worldRef.current = null; audioRef.current = null;
      delete (window as unknown as { __hush?: unknown }).__hush;
    };
    // the world is built once for the game's crews
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) { tryAbort.current?.abort(); stopVoice(); } }, [paused]);

  // ------------------------------------------------------------------ moves

  const gateLog = useGateLog();
  const logRef = useRef(gateLog);
  logRef.current = gateLog;
  const report = (before: RunState, ok: boolean, skipped: boolean, teacher = false) => {
    const turn = before.current;
    if (!turn) return;
    const r = riderOf(before, turn.rider);
    const c = before.crews[turn.crew];
    logRef.current?.({ q: turn.q, ok, tryNo: turn.tryNo, together: turn.together, by: turn.way.by, teacher, skipped, credit: !ok ? 0 : turn.together ? 0.25 : turn.tryNo > 1 ? 0.5 : 1 },
      { name: r?.name ?? c?.name ?? "", group: c?.name ?? "" });
  };

  const submit = useCallback((a: { ok: boolean; teacher?: boolean; picked?: string }) => {
    const before = runRef.current;
    if (before.phase !== "gate" || !before.current) return;
    tryAbort.current?.abort();
    stopVoice();
    const next = answer(before, a);
    if (next.phase === "echo") report(before, !!next.last?.ok, false, !!a.teacher);
    const world = worldRef.current, audio = audioRef.current;
    const isBoss = before.current.boss;
    if (next.phase === "echo" && next.last?.ok) {
      if (isBoss) { world?.bossHit(next.boss?.hp ?? 0, next.boss?.max ?? 1); audio?.bossHit(); }
      else { world?.smash(); audio?.smash(); }
      audio?.hush(false);
    } else {
      if (isBoss) world?.bossMiss(); else world?.hold();
      audio?.notYet();
      if (next.phase === "gate") { setShake(true); setTimeout(() => setShake(false), 650); }
    }
    runRef.current = next;
    setRun(next);
  }, []);

  const goOn = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "echo" && before.phase !== "prize") return;
    stopVoice();
    const next = proceed(before);
    if (next.phase === "crate") { worldRef.current?.setCrates(true); audioRef.current?.crateDrop(); }
    runRef.current = next;
    setRun(next);
  }, []);

  const choose = useCallback((i: number) => {
    const before = runRef.current;
    if (before.phase !== "crate") return;
    tryAbort.current?.abort();
    const next = pick(before, i);
    if (next === before || !next.prize) return;
    const good = next.prize.kind !== "trap" && !next.prize.blocked;
    worldRef.current?.openCrate(i, good);
    audioRef.current?.crateOpen(good);
    runRef.current = next;
    setRun(next);
  }, []);

  // set where the phase changes, before the next key can arrive
  const shoutAt = useRef(0);
  const wasPhase = useRef(run.phase);
  if (wasPhase.current !== run.phase) { wasPhase.current = run.phase; if (run.phase === "shout") shoutAt.current = Date.now(); }

  const wake = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "shout") return;
    const next = shouted(before);
    worldRef.current?.bossBreak();
    audioRef.current?.win();
    audioRef.current?.hush(false);
    runRef.current = next;
    setRun(next);
  }, []);

  const go = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "ready") return;
    audioRef.current?.start();
    startedAt.current = Date.now();
    const next = begin(before);
    runRef.current = next;
    setRun(next);
  }, []);

  const fx = useMemo(() => ({
    voice: (level: number) => worldRef.current?.voice(level),
    charge: (v: number) => worldRef.current?.charge(v),
    pulse: () => worldRef.current?.pulse(),
    hush: (on: boolean) => audioRef.current?.hush(on),
    duck: (on: boolean) => audioRef.current?.duck(on),
    tick: () => audioRef.current?.tick(),
    tap: () => audioRef.current?.tap(),
  }), []);

  const pass = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "gate") return;
    tryAbort.current?.abort();
    stopVoice();
    audioRef.current?.hush(false);
    report(before, false, true, true);
    const next = skip(before);
    runRef.current = next;
    setRun(next);
  }, []);

  // ------------------------------------------------------------------ what each phase starts

  useEffect(() => {
    if (run.phase !== "ride" || !run.current) return;
    const world = worldRef.current;
    world?.setActive(run.current.crew);
    audioRef.current?.hush(false);
    let done = false;
    const arriveNow = () => { if (done) return; done = true; const next = arrive(runRef.current); runRef.current = next; setRun(next); };
    world?.ride(arriveNow, run.current.boss);
    return guard(arriveNow, 12000);
  }, [run.phase, run.gate, run.current?.q.id, run.log.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (run.phase !== "crate" || paused || !usable(p.ear) || !plan.mic) return;
    const ac = new AbortController();
    tryAbort.current = ac;
    const which = (text: string) => { const w = spokenWords(text); return w.includes("one") || w.includes("left") || w.includes("first") ? 0 : w.includes("two") || w.includes("middle") || w.includes("second") ? 1 : w.includes("three") || w.includes("right") || w.includes("third") ? 2 : -1; };
    void (async () => {
      await wait(900, ac.signal);
      if (ac.signal.aborted || !usable(p.ear)) return;
      const got = await p.ear.hear({ kind: "name", phrases: ["one", "two", "three", "left", "middle", "right"], seconds: 12, enough: (text) => which(text) >= 0, signal: ac.signal });
      if (!ac.signal.aborted && which(got.text) >= 0) choose(which(got.text));
    })();
    return () => ac.abort();
  }, [run.phase, run.log.length, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (run.phase !== "prize" || paused) return;
    const id = setTimeout(goOn, 2800);
    return () => clearTimeout(id);
  }, [run.phase, run.log.length, paused, goOn]);

  useEffect(() => {
    if (run.phase !== "shout" || paused) return;
    setMeter(0);
    audioRef.current?.hush(true);
    if (!usable(p.ear)) return;
    const ear = p.ear;
    let m = 0;
    const id = setInterval(() => {
      const level = Math.min(1, ear.level() * 2.4);
      worldRef.current?.voice(level);
      m = Math.max(0, Math.min(1, m + (level > 0.3 ? 0.045 * (0.5 + level) : -0.012)));
      setMeter(m);
      if (m >= 1) { clearInterval(id); wake(); }
    }, 80);
    return () => { clearInterval(id); worldRef.current?.voice(0); };
  }, [run.phase, paused, p.ear, wake]);

  useEffect(() => {
    if (run.phase !== "podium") return;
    const order = standings(run).map((s) => s.crew.id);
    const id = setTimeout(() => { worldRef.current?.podium(order); setPodiumShown(true); }, run.boss ? 2600 : 200);
    if (p.onSave && saved === "") {
      setSaved("saving");
      p.onSave(summary(run), Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
    }
    return () => clearTimeout(id);
  }, [run.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ keys

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      const k = e.key.toLowerCase();
      const s = runRef.current;
      if (k === "escape") { setPaused((v) => !v); return; }
      if (inField) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "m") { const mode = audioRef.current?.cycle(); if (mode) setSound(mode); return; }
      if (k === "f") { void toggleFull(rootRef.current); return; }
      if (paused) return;
      const space = k === " " || k === "enter";
      if (space) e.preventDefault();
      if (s.phase === "ready" && space) go();
      else if (s.phase === "prize" && (space || k === "arrowright")) goOn();
      else if (s.phase === "crate" && ["1", "2", "3"].includes(k)) choose(Number(k) - 1);
      // the key that marks the last answer must not also end the class shout: a held key never does, nor one in its first half second
      else if (s.phase === "shout" && space && !e.repeat && Date.now() - shoutAt.current >= 500) wake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------------ the screen

  const boss = !!t?.boss || run.phase === "shout";
  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    const r = c.riders[c.next];
    return { id: r?.id, name: r?.name ?? c.name, colour: c.colour };
  }, [t, run.crews]);
  const lastCrew = run.last ? run.crews[run.last.crew] : null;
  const chestRider = (run.last ? riderOf(run, run.last.rider) : null) ?? rider;
  const praise = !run.last || !t || !lastCrew ? "" : run.last.together ? "Everyone together!" : run.last.tryNo > 1 ? `Second try, well done, ${lastCrew.name}!` : t.q.type === "fix" ? `You fixed it, ${lastCrew.name}!` : t.way.by === "say" ? `Clear voice, ${lastCrew.name}!` : `Great teamwork, ${lastCrew.name}!`;
  const firsts = run.log.filter((l) => l.tryNo === 1 && !l.together);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const routeDone = Math.max(0, run.gate - (run.phase === "echo" || run.phase === "crate" || run.phase === "prize" ? 0 : 1));
  const compassAngle = Math.round((routeDone / Math.max(1, run.gates)) * 135 - 35);

  return (
    <div className="hb-root cm-rally" ref={rootRef} role="application" aria-label="Hushbreakers, Crew Run">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="cm-rally-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div
                  key={c.id}
                  className="cm-rally-pennant"
                  style={tint(c.colour)}
                  data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}
                >
                  <span className="cm-rally-pennant-seal" aria-hidden="true" />
                  <span className="hb-d cm-rally-pennant-name">{c.name.toUpperCase()}</span>
                  <span className="hb-d cm-rally-pennant-gems">
                    <Gem colour={c.colour} />
                    <span>{c.gems.toLocaleString("en")}</span>
                  </span>
                  {c.shield && <Shield />}
                </div>
              ))}
            </div>

            {run.phase !== "podium" && (
              <div className="cm-rally-route" aria-label="Expedition route map">
                <div className="cm-rally-compass" aria-hidden="true">
                  <BrassCompassSvg angle={compassAngle} />
                </div>
                <div className="cm-rally-route-body">
                  {boss && run.boss ? (
                    <>
                      <div className="cm-rally-route-head">
                        <strong>The Hush Citadel</strong>
                        <span>{run.boss.hp} of {run.boss.max} seals left</span>
                      </div>
                      <div className="cm-rally-siege-bar" role="progressbar" aria-valuemin={0} aria-valuemax={run.boss.max} aria-valuenow={run.boss.hp}>
                        <b style={{ width: `${(run.boss.hp / run.boss.max) * 100}%` }} />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="cm-rally-route-head">
                        <strong>Expedition Route · Harbour Trail</strong>
                        <span>Outpost {run.gate} of {run.gates}</span>
                      </div>
                      <div className="cm-rally-trail">
                        <div className="cm-rally-trail-line" />
                        <div className="cm-rally-trail-fill" style={{ width: `calc(${(routeDone / Math.max(1, run.gates)) * 100}% - var(--u) * 16)` }} />
                        <div className="cm-rally-stops">
                          {Array.from({ length: run.gates }, (_, i) => {
                            const stamped = i + 1 <= routeDone;
                            const active = !stamped && i + 1 === run.gate;
                            return (
                              <span
                                key={i}
                                className="hb-d cm-rally-stop"
                                data-done={stamped ? "true" : "false"}
                                data-now={active ? "true" : "false"}
                                aria-hidden="true"
                              >
                                {stamped ? "✓" : i + 1}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="cm-rally-tools">
              <button type="button" className="cm-rally-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="cm-rally-tool" onClick={() => { const m = audioRef.current?.cycle(); if (m) setSound(m); }}>{soundLabel} (M)</button>
              <button type="button" className="cm-rally-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && (
          <div className="hb-center">
            <div className="cm-rally-charter">
              <div className="cm-rally-passport-head">
                <span className="hb-d cm-rally-postmark">
                  <PassportStampSvg />
                  <span>HEC Expedition Charter · {run.gates} Outposts</span>
                </span>
              </div>
              <div className="hb-d cm-rally-title">CREW RUN</div>
              <div className="cm-rally-sub">Grand Expedition Relay · {p.title}</div>

              <div className="cm-rally-parties">
                {run.crews.map((c) => (
                  <div key={c.id} className="cm-rally-party" style={tint(c.colour)}>
                    <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                    <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} />
                    <p>{c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => r.name).join(" · ") || "Everyone"}</p>
                  </div>
                ))}
              </div>

              <button type="button" className="hb-d cm-rally-cta" onClick={go} autoFocus>
                <span>START</span>
              </button>

              <div className="cm-rally-notes">
                {run.gates} outposts · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
              </div>
              <button type="button" className="cm-rally-back" onClick={p.onClose}>Back</button>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          {run.phase === "ride" && t && crew && rider && (
            <motion.div
              key={`ride-${run.gate}-${rider.id}`}
              initial={still ? false : { opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={still ? undefined : { opacity: 0, scale: 0.95 }}
              transition={soft}
              className="cm-rally-dispatch"
              style={tint(crew.colour)}
            >
              <div className="hb-d cm-rally-dispatch-tag">
                {t.boss ? "Final Siege · Hit the Hush" : `Outpost ${t.gate}`} · {crew.name}
              </div>
              <GameAvatar name={rider.name} avatarUrl={lookupPlayerAvatar(p.players, rider)} colour={crew.colour} className="hb-face hb-face-lg" />
              <div className="hb-name cm-rally-dispatch-name">{rider.name}</div>
              <div className="hb-d cm-rally-dispatch-cue">Step up to the post!</div>
            </motion.div>
          )}
        </AnimatePresence>

        {(run.phase === "gate" || run.phase === "echo") && t && crew && rider && (
          <QuestionPanel
            ask={t} phase={run.phase === "gate" ? "ask" : "echo"} askKey={`${run.gate}:${run.log.length}:${run.boss?.tries ?? 0}:${t.q.id}`}
            echo={run.phase === "echo" && run.last ? {
              ok: run.last.ok, together: run.last.together,
              headline: run.last.ok ? (t.boss ? "A HIT!" : run.last.together ? "TOGETHER!" : "OUTPOST STAMPED!") : t.boss ? "THE HUSH HOLDS" : "OUTPOST HELD",
              note: !run.last.ok && !t.boss ? "This one comes back along the trail." : undefined,
            } : null}
            who={{ id: rider.id, name: rider.name, avatarUrl: lookupPlayerAvatar(p.players, rider), group: crew.name, colour: crew.colour }} label={t.boss ? "Hit the Hush" : `Outpost ${t.gate}`}
            plan={plan} ear={p.ear} paused={paused} shake={shake} fx={fx}
            onAnswer={submit} onSkip={pass} onNext={goOn}
          />
        )}

        {run.phase === "echo" && run.last && lastCrew && (
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.88, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={reward}
            className="cm-rally-echo"
            style={tint(lastCrew.colour)}
            key={run.log.length}
          >
            <div className="cm-rally-echo-card">
              {run.last.ok ? (
                <>
                  <JuicyStamp word={t?.boss ? "KABOOM!" : "STAMPED!"} />
                  <div className="hb-d cm-rally-echo-gems">+{run.last.gems}</div>
                  <small className="hb-d cm-rally-echo-praise">{praise}{run.last.fullCrew ? " Every explorer has taken a turn: +100" : ""}</small>
                </>
              ) : (
                <small className="hb-d cm-rally-echo-praise">Hold fast — check the route note on the right.</small>
              )}
            </div>
          </motion.div>
        )}

        {(run.phase === "crate" || run.phase === "prize") && lastCrew && (
          <>
            <motion.div
              initial={still ? false : { opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={soft}
              className="cm-rally-chest-head"
              style={tint(lastCrew.colour)}
              key={run.phase}
            >
              {run.phase === "crate" ? (
                <>
                  {chestRider && (
                    <GameAvatar
                      name={chestRider.name}
                      avatarUrl={lookupPlayerAvatar(p.players, chestRider)}
                      colour={lastCrew.colour}
                      className="hb-face hb-face-sm"
                    />
                  )}
                  <div>
                    <div className="hb-d cm-rally-chest-head-title">{lastCrew.name.toUpperCase()}, UNLOCK AN EXPEDITION CHEST!</div>
                    <small className="cm-rally-chest-head-sub">
                      {micOn && plan.mic ? "Say one, two or three — or tap a wooden chest" : "Tap chest I, II or III — or press 1, 2 or 3"}
                    </small>
                  </div>
                </>
              ) : (
                <div className="hb-d cm-rally-prize-scroll" role="status">{run.prize?.text}</div>
              )}
            </motion.div>

            {run.phase === "crate" && (
              <div className="cm-rally-chests">
                {[0, 1, 2].map((i) => (
                  <motion.button
                    key={i}
                    type="button"
                    className="cm-rally-chest"
                    initial={still ? false : { opacity: 0, y: 30, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...reward, delay: still ? 0 : stagger(i) }}
                    whileTap={still ? undefined : { scale: 0.95 }}
                    style={tint(CHEST_ACCENTS[i])}
                    onClick={() => choose(i)}
                    aria-label={`Crate ${i + 1} · Chest ${ROMAN[i]}`}
                  >
                    <ChestStrapsSvg />
                    <div className="cm-rally-chest-crest">
                      <span className="hb-d cm-rally-chest-roman">{ROMAN[i]}</span>
                      <span className="cm-rally-chest-sub">Chest {ROMAN[i]}</span>
                    </div>
                    <ChestLockSvg />
                    <div className="cm-rally-chest-tag">
                      {chestRider && (
                        <GameAvatar
                          name={chestRider.name}
                          avatarUrl={lookupPlayerAvatar(p.players, chestRider)}
                          colour={lastCrew.colour}
                          className="hb-face hb-face-xs"
                        />
                      )}
                      <div className="cm-rally-chest-tag-text">
                        <small>Keyholder</small>
                        <span>{chestRider?.name ?? lastCrew.name}</span>
                      </div>
                      <b className="hb-d cm-rally-chest-key">{i + 1}</b>
                    </div>
                  </motion.button>
                ))}
              </div>
            )}
          </>
        )}

        {run.phase === "shout" && (
          <div className="hb-center">
            <div className="cm-rally-charter">
              <div className="cm-rally-sub">Every explorer together, sound the expedition horn!</div>
              <div className="hb-d cm-rally-title" style={{ marginTop: "calc(var(--u) * 16)" }}>{SHOUT.toUpperCase()}</div>
              {micOn ? (
                <div className="hb-meter" style={{ margin: "calc(var(--u) * 24) auto 0" }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meter * 100)}>
                  <b style={{ width: `${meter * 100}%` }} />
                </div>
              ) : null}
              <button type="button" className="hb-d cm-rally-cta" onClick={wake}>WE SAID IT!</button>
              <div className="cm-rally-notes">Teacher: <kbd>Space</kbd> when the class has shouted</div>
            </div>
          </div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 86)" }}>
            <div className="cm-rally-podium-card">
              <span className="hb-d cm-rally-postmark">
                <PassportStampSvg />
                <span>Expedition Complete · Route Log Verified</span>
              </span>
              <div className="hb-d cm-rally-title" style={{ fontSize: "calc(var(--u) * 82)" }}>ECHO CITY IS AWAKE!</div>
              <div className="cm-rally-sub">{firsts.filter((l) => l.ok).length} of {firsts.length} right first time · well played, explorers</div>
              <div className="cm-rally-plinths">
                {standings(run).map((s, idx) => (
                  <motion.div
                    key={s.crew.id}
                    initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                    className="cm-rally-plinth"
                    style={tint(s.crew.colour)}
                  >
                    <span className="hb-d cm-rally-medal">{["1st", "2nd", "3rd", "4th"][s.place - 1]}</span>
                    <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                    <CrewAvatarStack members={s.crew.riders} players={p.players} colour={s.crew.colour} />
                    <div className="hb-d cm-rally-plinth-gems">
                      <Gem colour={s.crew.colour} />
                      <span>{s.crew.gems.toLocaleString("en")}</span>
                    </div>
                  </motion.div>
                ))}
              </div>
              <div className="cm-rally-notes" role="status">
                {saved === "saving" ? "Recording expedition log..." : saved === "saved" ? "This expedition is saved for the class." : saved ? `Not saved: ${saved}` : ""}
              </div>
              <button type="button" className="hb-d cm-rally-cta" onClick={p.onClose}>DONE</button>
            </div>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && run.phase !== "shout" && (
          <div className="cm-rally-foot">
            {crew && crew.streak >= 2 && (
              <div className="cm-rally-streak">
                <div className="hb-d">x{crew.streak}</div>
                <small>STREAK</small>
              </div>
            )}
            {nextUp && (
              <div className="cm-rally-next">
                <GameAvatar
                  name={nextUp.name}
                  avatarUrl={lookupPlayerAvatar(p.players, nextUp)}
                  colour={nextUp.colour}
                  className="hb-face hb-face-xs"
                />
                <span className="cm-rally-next-lab">Next explorer</span>
                <span className="hb-name">{nextUp.name}</span>
              </div>
            )}
          </div>
        )}

        {paused && (
          <div className="hb-paused" role="dialog" aria-label="Paused">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 90)" }}>PAUSED</div>
            <button type="button" className="hb-d cm-rally-cta" onClick={() => setPaused(false)} autoFocus>GO ON</button>
            <button type="button" className="hb-ghost" onClick={p.onClose}>Leave the game</button>
          </div>
        )}
      </div>
    </div>
  );
}

async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}
