/**
 * Hushbreakers, Lane Dash: the three-lane runner for the class screen (owner, 11 Dec 2026). The rules are
 * laneDash.ts, the city is world/HushWorld.ts (the same street as Crew Run, seen from behind the rider), and the
 * question is QuestionGate, as in every mode.
 *
 * A turn: the crew's rider rides up to a wall of silence; the question opens; a right answer breaks the wall and
 * the rider dashes down three lanes, steering to pick up sparks and slip past lumps of the Hush. The child whose
 * turn it is steers: the arrow keys or A and D, or a tap on the left, middle or right of the picture. The dash is
 * a fixed few seconds, so nothing is won by being fast.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { answered, begin, dashed, released, riderOf, standings, start, summary, type DashState } from "@/lib/arcade/laneDash";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { QuestionGate, type GateResult } from "./QuestionGate";
import { usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import { HushWorld } from "./world/HushWorld";
import "./hush.css";

export function LaneDash(p: ModeProps) {
  const still = useMotionLevel() !== "full";
  const micOn = usable(p.ear);
  const [run, setRun] = useState<DashState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, answers: p.answers, seed: p.seed ?? Math.floor(Math.random() * 1e9) + 1 }));
  const runRef = useRef(run);
  runRef.current = run;
  const set = useCallback((next: DashState) => { runRef.current = next; setRun(next); }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HushWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const startedAt = useRef(0);

  const [atWall, setAtWall] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [sparks, setSparks] = useState(0);
  const [left, setLeft] = useState(0);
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
      stopVoice();
      world.dispose();
      audio.dispose();
      worldRef.current = null; audioRef.current = null;
      delete (window as unknown as { __hush?: unknown }).__hush;
    };
    // the world is built once for the game's crews
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) stopVoice(); }, [paused]);

  // ------------------------------------------------------------------ moves

  const go = useCallback(() => {
    if (runRef.current.phase !== "ready") return;
    audioRef.current?.start();
    startedAt.current = Date.now();
    set(begin(runRef.current));
  }, [set]);

  // the ride up to the wall
  useEffect(() => {
    if (run.phase !== "ask" || !run.current) return;
    setAtWall(false);
    const world = worldRef.current;
    world?.setActive(run.current.crew);
    audioRef.current?.hush(false);
    let done = false;
    const arrive = () => { if (!done) { done = true; setAtWall(true); } };
    world?.ride(arrive);
    const guard = setTimeout(arrive, 12000); // only for a tab that was hidden the whole way
    return () => clearTimeout(guard);
  }, [run.phase, run.asked]); // eslint-disable-line react-hooks/exhaustive-deps

  // the wall answers at once, before the answer card: it shatters or it holds
  const onAnswer = useCallback((a: { ok: boolean }, ask: { together: boolean; tryNo: number }) => {
    const world = worldRef.current, audio = audioRef.current;
    if (a.ok || ask.together) { world?.smash(); audio?.smash(); audio?.hush(false); }
    else { world?.hold(); audio?.notYet(); }
  }, []);

  const onDone = useCallback((r: GateResult) => {
    const before = runRef.current;
    if (before.phase !== "ask") return;
    stopVoice();
    setAtWall(false);
    set(answered(before, r));
  }, [set]);

  const endDash = useCallback((n: number) => {
    const before = runRef.current;
    if (before.phase !== "dash") return;
    set(dashed(before, n));
  }, [set]);

  // the dash itself
  useEffect(() => {
    if (run.phase !== "dash" || !run.dash) return;
    const world = worldRef.current;
    setSparks(0);
    setLeft(run.dash.seconds);
    let got = 0;
    world?.dash(run.dash, {
      spark: (n) => { got = n; setSparks(n); audioRef.current?.gem(); },
      bump: () => audioRef.current?.thud(0.5), // a knock, not the sound of a wrong answer
      done: (n) => endDash(n),
    });
    const tick = setInterval(() => setLeft(Math.ceil(world?.dashState().left ?? 0)), 250);
    const guard = setTimeout(() => endDash(got), (run.dash.seconds + 6) * 1000); // a hidden tab never runs the world
    return () => { clearInterval(tick); clearTimeout(guard); };
  }, [run.phase, run.asked]); // eslint-disable-line react-hooks/exhaustive-deps

  // a wall that held: a breath, then the next crew
  useEffect(() => {
    if (run.phase !== "held" || paused) return;
    const id = setTimeout(() => { if (runRef.current.phase === "held") set(released(runRef.current)); }, 1800);
    return () => clearTimeout(id);
  }, [run.phase, run.asked, paused, set]);

  // the podium, and keeping the game
  useEffect(() => {
    if (run.phase !== "podium") return;
    const order = standings(run).map((s) => s.crew.id);
    const id = setTimeout(() => { worldRef.current?.podium(order); audioRef.current?.win(); setPodiumShown(true); }, 500);
    if (p.onSave && saved === "") {
      setSaved("saving");
      p.onSave(summary(run), Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
    }
    return () => clearTimeout(id);
  }, [run.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const fx = useMemo(() => ({
    voice: (level: number) => worldRef.current?.voice(level),
    charge: (v: number) => worldRef.current?.charge(v),
    pulse: () => worldRef.current?.pulse(),
    hush: (on: boolean) => audioRef.current?.hush(on),
    duck: (on: boolean) => audioRef.current?.duck(on),
    tick: () => audioRef.current?.tick(),
    tap: () => audioRef.current?.tap(),
  }), []);

  // ------------------------------------------------------------------ keys and taps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      const k = e.key.toLowerCase();
      const s = runRef.current;
      if (k === "escape") { setPaused((v) => !v); return; }
      if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "m") { const mode = audioRef.current?.cycle(); if (mode) setSound(mode); return; }
      if (k === "f") { void toggleFull(rootRef.current); return; }
      if (paused) return;
      if (s.phase === "dash") {
        if (k === "arrowleft" || k === "a") { e.preventDefault(); worldRef.current?.steer(-1); }
        else if (k === "arrowright" || k === "d") { e.preventDefault(); worldRef.current?.steer(1); }
        return;
      }
      const space = k === " " || k === "enter";
      if (s.phase === "ready" && space) { e.preventDefault(); go(); }
      else if (s.phase === "held" && space) { e.preventDefault(); set(released(s)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    return { name: c.riders[c.next]?.name ?? c.name, colour: c.colour };
  }, [t, run.crews]);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const done = run.phase === "ask" ? run.asked - 1 : run.asked;

  return (
    <div className="hb-root" ref={rootRef} role="application" aria-label="Hushbreakers, Lane Dash">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass hb-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}>
                  <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
                </div>
              ))}
            </div>
            {run.phase !== "podium" && (
              <div className="hb-track">
                <div className="hb-track-top"><span>Lantern Mile</span><span>Wall {run.asked} of {run.total}</span></div>
                <div className="hb-track-bar">
                  <div className="hb-track-fill" style={{ width: `${(done / run.total) * 100}%` }} />
                  {Array.from({ length: run.total }, (_, i) => <i key={i} style={{ left: `${((i + 1) / run.total) * 100}%` }} data-done={i + 1 <= done ? "true" : "false"} />)}
                </div>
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
            <div className="hb-sub">Lane Dash · {p.title}</div>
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
              {run.total} walls · {plan.name} · answer right to earn a dash · steer with <kbd>←</kbd> <kbd>→</kbd> or tap a lane · {micOn && plan.mic ? "microphone on" : plan.solo ? "no microphone: tap, build or type" : "no microphone: the teacher confirms spoken answers"}
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 18)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {run.phase === "ask" && !atWall && t && crew && rider && (
            <motion.div
              key={`ready-${run.asked}-${rider.id}`}
              initial={still ? false : { opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={still ? undefined : { opacity: 0, scale: 0.95 }}
              transition={soft}
              className="hb-ready"
              style={tint(crew.colour)}
            >
              <GameAvatar name={rider.name} avatarUrl={lookupPlayerAvatar(p.players, rider)} colour={crew.colour} className="hb-face hb-face-lg" />
              <small>Wall {run.asked} · {crew.name}</small>
              <div className="hb-name">{rider.name}</div>
              <small style={{ color: "var(--hb-white)" }}>get ready!</small>
            </motion.div>
          )}
        </AnimatePresence>

        {run.phase === "ask" && atWall && t && crew && rider && (
          <QuestionGate
            key={`${run.asked}:${t.q.id}`} q={t.q} set={run.questions} plan={plan} answers={run.answers} ear={p.ear} paused={paused} fx={fx} seed={p.seed ? p.seed + run.asked : undefined}
            who={{ id: rider.id, name: rider.name, avatarUrl: lookupPlayerAvatar(p.players, rider), group: crew.name, colour: crew.colour }} label={`Wall ${run.asked}`}
            words={{ right: "WALL BROKEN!", missed: "THE WALL HELD", missedNote: "This one comes back later.", say: "say it to break it" }}
            onAnswer={onAnswer} onDone={onDone}
          />
        )}

        {run.phase === "dash" && run.dash && crew && rider && (
          <>
            <div className="hb-crate-top" style={tint(crew.colour)} key={run.asked}>
              <div className="hb-d">{rider.name.toUpperCase()}, DASH!</div>
              <small>Steer with ← → or tap a lane</small>
            </div>
            <div className="hb-lanes" aria-label="Lanes">
              {[0, 1, 2].map((i) => <button key={i} type="button" className="hb-lane" aria-label={["Left lane", "Middle lane", "Right lane"][i]} onPointerDown={() => worldRef.current?.steerTo(i)} />)}
            </div>
            <div className="hb-dash-time" style={tint(crew.colour)} aria-hidden="true"><b style={{ animationDuration: `${run.dash.seconds}s`, animationPlayState: paused ? "paused" : "running" }} /></div>
            <div className="hb-dash-count" style={tint(crew.colour)} role="status" aria-label={`${sparks} sparks, ${left} seconds left`}>
              <div className="hb-d">{sparks}</div>
              <small>sparks</small>
            </div>
          </>
        )}

        {run.phase === "held" && crew && (
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={soft}
            className="hb-banner hb-wide"
            style={tint(crew.colour)}
            key={`held-${run.asked}`}
          >
            <small className="hb-d" style={{ color: "var(--hb-soft-violet)" }}>The wall held. It comes back later.</small>
          </motion.div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 120)" }}>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 96)" }}>THE MILE IS AWAKE!</div>
            <div className="hb-sub">{run.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length} of {run.log.length} right first time · well played, {plan.solo ? p.players[0]?.name || "you" : "everyone"}</div>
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
                  <small>{plan.solo ? "your gems" : ["1st", "2nd", "3rd", "4th"][s.place - 1]}</small>
                  <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                  <div className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</div>
                </motion.div>
              ))}
            </div>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 20)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? (plan.solo ? "Saved. Your teacher can see that you played." : "This game is saved for the class.") : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && (
          <div className="hb-foot">
            {crew && crew.streak >= 2 && <div className="hb-glass hb-streak"><div className="hb-d">x{crew.streak}</div><small>STREAK</small></div>}
            {nextUp && run.phase !== "dash" && <div className="hb-glass hb-chip hb-next"><span style={{ opacity: 0.7 }}>NEXT RIDER</span><span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span></div>}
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
