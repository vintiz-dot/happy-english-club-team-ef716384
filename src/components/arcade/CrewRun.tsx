/**
 * Hushbreakers, Crew Run: the class-screen game (owner, 11 Dec 2026). The rules are crewRun.ts, the city is
 * world/HushWorld.ts; this file is the screen between them: who is up, the question, the way it is answered,
 * the answer and its explanation, the crates, the fight, the podium.
 *
 * The question itself (think time, the way of answering, the teacher's keys, the answer and its explanation) is
 * QuestionPanel.tsx, the card every game of the arcade shows. What is this screen's own: only crews are ranked,
 * and praise names the crew and what it did.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { answer, arrive, begin, pick, proceed, riderOf, shouted, skip, standings, start, summary, SHOUT, type RunState, type RunSummary, type RiderIn } from "@/lib/arcade/crewRun";
import type { Plan } from "@/lib/arcade/levels";
import type { GameAnswers, Question } from "@/lib/arcade/types";
import { spokenWords } from "@/lib/speakGames/hear";
import type { Ear } from "@/lib/speakGames/listen";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, JuicyStamp, Shield, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { useGateLog } from "./GateLog";
import { QuestionPanel, usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import { HushWorld, type Quality } from "./world/HushWorld";
import "./hush.css";

/** Crew Run takes what every mode takes (modes/mode.ts). */
export type CrewRunProps = ModeProps;

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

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
  const [sound, setSound] = useState<SoundMode>("all");
  const [meter, setMeter] = useState(0);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);
  const [side, setSide] = useState(true);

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
    const fit = () => { const s = window.innerWidth / window.innerHeight >= 1; setSide(s); world.setSideHud(s); };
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

  // every question that ends is reported to the page (GateLog: spacing across lessons, the teacher's own view)
  const gateLog = useGateLog();
  const logRef = useRef(gateLog);
  logRef.current = gateLog;
  const report = (before: RunState, ok: boolean, skipped: boolean, teacher = false) => {
    const t = before.current;
    if (!t) return;
    const rider = riderOf(before, t.rider);
    const crew = before.crews[t.crew];
    logRef.current?.({ q: t.q, ok, tryNo: t.tryNo, together: t.together, by: t.way.by, teacher, skipped, credit: !ok ? 0 : t.together ? 0.25 : t.tryNo > 1 ? 0.5 : 1 },
      { name: rider?.name ?? crew?.name ?? "", group: crew?.name ?? "" });
  };

  const submit = useCallback((a: { ok: boolean; teacher?: boolean; picked?: string }) => {
    const before = runRef.current;
    if (before.phase !== "gate" || !before.current) return;
    tryAbort.current?.abort();
    stopVoice();
    const next = answer(before, a);
    if (next.phase === "echo") report(before, !!next.last?.ok, false, !!a.teacher);
    const world = worldRef.current, audio = audioRef.current;
    const boss = before.current.boss;
    if (next.phase === "echo" && next.last?.ok) {
      if (boss) { world?.bossHit(next.boss?.hp ?? 0, next.boss?.max ?? 1); audio?.bossHit(); }
      else { world?.smash(); audio?.smash(); }
      audio?.hush(false);
    } else {
      if (boss) world?.bossMiss(); else world?.hold();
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

  // what the question card tells the city and the music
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

  // the ride to the next gate
  useEffect(() => {
    if (run.phase !== "ride" || !run.current) return;
    const world = worldRef.current;
    world?.setActive(run.current.crew);
    audioRef.current?.hush(false);
    let done = false;
    const arriveNow = () => { if (done) return; done = true; const next = arrive(runRef.current); runRef.current = next; setRun(next); };
    world?.ride(arriveNow, run.current.boss);
    // the world calls back when the riders stop; this is only for a tab that was hidden the whole way
    const guard = setTimeout(arriveNow, 12000);
    return () => clearTimeout(guard);
  }, [run.phase, run.gate, run.current?.q.id, run.log.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // crates: a number said aloud picks one too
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

  // the prize is seen for a moment, then the ride goes on by itself
  useEffect(() => {
    if (run.phase !== "prize" || paused) return;
    const id = setTimeout(goOn, 2800);
    return () => clearTimeout(id);
  }, [run.phase, run.log.length, paused, goOn]);

  // the shout: the class's own noise fills the meter (or the teacher's key does)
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

  // the podium, and keeping the game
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
      else if (s.phase === "shout" && space) wake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------------ the screen

  const boss = !!t?.boss || run.phase === "shout";
  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    return { name: c.riders[c.next]?.name ?? c.name, colour: c.colour };
  }, [t, run.crews]);
  const lastCrew = run.last ? run.crews[run.last.crew] : null;
  const praise = !run.last || !t || !lastCrew ? "" : run.last.together ? "Everyone together!" : run.last.tryNo > 1 ? `Second try, well done, ${lastCrew.name}!` : t.q.type === "fix" ? `You fixed it, ${lastCrew.name}!` : t.way.by === "say" ? `Clear voice, ${lastCrew.name}!` : `Great teamwork, ${lastCrew.name}!`;
  const firsts = run.log.filter((l) => l.tryNo === 1 && !l.together);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";

  return (
    <div className="hb-root" ref={rootRef} role="application" aria-label="Hushbreakers, Crew Run">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass hb-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}>
                  <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
                  {c.shield && <Shield />}
                </div>
              ))}
            </div>
            {run.phase !== "podium" && (
              <div className="hb-track">
                {boss && run.boss ? (
                  <>
                    <div className="hb-track-top"><span>The Hush</span><span>{run.boss.hp} of {run.boss.max}</span></div>
                    <div className="hb-boss-bar" role="progressbar" aria-valuemin={0} aria-valuemax={run.boss.max} aria-valuenow={run.boss.hp}><b style={{ width: `${(run.boss.hp / run.boss.max) * 100}%` }} /></div>
                  </>
                ) : (
                  <>
                    <div className="hb-track-top"><span>Neon Harbour</span><span>Gate {run.gate} of {run.gates}</span></div>
                    <div className="hb-track-bar">
                      <div className="hb-track-fill" style={{ width: `${(Math.max(0, run.gate - (run.phase === "echo" || run.phase === "crate" || run.phase === "prize" ? 0 : 1)) / run.gates) * 100}%` }} />
                      {Array.from({ length: run.gates }, (_, i) => <i key={i} style={{ left: `${((i + 1) / run.gates) * 100}%` }} data-done={i + 1 < run.gate ? "true" : "false"} />)}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="hb-tools">
              <button type="button" className="hb-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="hb-tool" onClick={() => { const m = audioRef.current?.cycle(); if (m) setSound(m); }}>{soundLabel} (M)</button>
              <button type="button" className="hb-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && (
          <div className="hb-center">
            <div className="hb-d hb-title">HUSHBREAKERS</div>
            <div className="hb-sub">Crew Run · {p.title}</div>
            <div className="hb-roster">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass" style={tint(c.colour)}>
                  <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} />
                  <p>{c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => r.name).join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={go} autoFocus>START</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 22)" }}>
              {run.gates} gates · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 18)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {run.phase === "ride" && t && crew && rider && (
            <motion.div
              key={`ride-${run.gate}-${rider.id}`}
              initial={still ? false : { opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={still ? undefined : { opacity: 0, scale: 0.95 }}
              transition={soft}
              className="hb-ready"
              style={tint(crew.colour)}
            >
              <GameAvatar name={rider.name} avatarUrl={lookupPlayerAvatar(p.players, rider)} colour={crew.colour} className="hb-face hb-face-lg" />
              <small>{t.boss ? "Hit the Hush" : `Gate ${t.gate}`} · {crew.name}</small>
              <div className="hb-name">{rider.name}</div>
              <small style={{ color: "var(--hb-white)" }}>get ready!</small>
            </motion.div>
          )}
        </AnimatePresence>

        {(run.phase === "gate" || run.phase === "echo") && t && crew && rider && (
          <QuestionPanel
            ask={t} phase={run.phase === "gate" ? "ask" : "echo"} askKey={`${run.gate}:${run.log.length}:${t.q.id}`}
            echo={run.phase === "echo" && run.last ? {
              ok: run.last.ok, together: run.last.together,
              headline: run.last.ok ? (t.boss ? "A HIT!" : run.last.together ? "TOGETHER!" : "GATE BROKEN!") : t.boss ? "THE HUSH HOLDS" : "THE GATE HELD",
              note: !run.last.ok && !t.boss ? "This one comes back later." : undefined,
            } : null}
            who={{ id: rider.id, name: rider.name, avatarUrl: lookupPlayerAvatar(p.players, rider), group: crew.name, colour: crew.colour }} label={t.boss ? "Hit the Hush" : `Gate ${t.gate}`}
            plan={plan} ear={p.ear} paused={paused} shake={shake} fx={fx}
            onAnswer={submit} onSkip={pass} onNext={goOn}
          />
        )}

        {run.phase === "echo" && run.last && lastCrew && (
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.86, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={reward}
            className="hb-banner"
            style={tint(lastCrew.colour)}
            key={run.log.length}
          >
            {run.last.ok ? (
              <>
                <JuicyStamp word={t.boss ? "KABOOM!" : "SMASH!"} />
                <div className="hb-d">+{run.last.gems}</div>
                <small className="hb-d">{praise}{run.last.fullCrew ? " Every rider has had a turn: +100" : ""}</small>
              </>
            ) : <small className="hb-d" style={{ color: "var(--hb-soft-violet)" }}>Nearly. Listen to the answer.</small>}
          </motion.div>
        )}

        {(run.phase === "crate" || run.phase === "prize") && lastCrew && (
          <>
            <motion.div
              initial={still ? false : { opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={soft}
              className="hb-crate-top"
              style={tint(lastCrew.colour)}
              key={run.phase}
            >
              {run.phase === "crate" ? (
                <>
                  <div className="hb-d">{lastCrew.name.toUpperCase()}, PICK A CRATE!</div>
                  <small>{micOn && plan.mic ? "Say one, two or three" : "Tap one, or press 1, 2 or 3"}</small>
                </>
              ) : <div className="hb-d hb-prize" role="status">{run.prize?.text}</div>}
            </motion.div>
            {run.phase === "crate" && (
              <div className="hb-crates">
                {[0, 1, 2].map((i) => (
                  <motion.button
                    key={i}
                    type="button"
                    className="hb-crate"
                    initial={still ? false : { opacity: 0, y: 30, scale: 0.88 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...reward, delay: still ? 0 : stagger(i) }}
                    whileTap={still ? undefined : { scale: 0.94 }}
                    style={tint(["var(--hb-cyan)", "var(--hb-gold)", "var(--hb-pink)"][i])}
                    onClick={() => choose(i)}
                    aria-label={`Crate ${i + 1}`}
                  >
                    <b className="hb-d">{i + 1}</b>
                  </motion.button>
                ))}
              </div>
            )}
          </>
        )}

        {run.phase === "shout" && (
          <div className="hb-center">
            <div className="hb-sub">Everyone together, as loud as you can</div>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 120)" }}>{SHOUT.toUpperCase()}</div>
            {micOn ? <div className="hb-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meter * 100)}><b style={{ width: `${meter * 100}%` }} /></div> : null}
            <button type="button" className="hb-d hb-cta" onClick={wake}>{micOn ? "WE SAID IT!" : "WE SAID IT!"}</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }}>Teacher: <kbd>Space</kbd> when the class has shouted</div>
          </div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 120)" }}>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 96)" }}>ECHO CITY IS AWAKE!</div>
            <div className="hb-sub">{firsts.filter((l) => l.ok).length} of {firsts.length} right first time · well played, everyone</div>
            <div className="hb-podium">
              {standings(run).map((s, idx) => (
                <motion.div
                  key={s.crew.id}
                  initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                  className="hb-glass"
                  style={tint(s.crew.colour)}
                >
                  <small>{["1st", "2nd", "3rd", "4th"][s.place - 1]}</small>
                  <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                  <div className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</div>
                </motion.div>
              ))}
            </div>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 20)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? "This game is saved for the class." : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && run.phase !== "shout" && (
          <div className="hb-foot">
            {crew && crew.streak >= 2 && <div className="hb-glass hb-streak"><div className="hb-d">x{crew.streak}</div><small>STREAK</small></div>}
            {nextUp && <div className="hb-glass hb-chip hb-next"><span style={{ opacity: 0.7 }}>NEXT RIDER</span><span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span></div>}
          </div>
        )}

        {paused && (
          <div className="hb-paused" role="dialog" aria-label="Paused">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 90)" }}>PAUSED</div>
            <button type="button" className="hb-d hb-cta" onClick={() => setPaused(false)} autoFocus>GO ON</button>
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
