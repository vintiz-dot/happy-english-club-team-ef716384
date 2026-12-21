/**
 * Hushbreakers, Boom Shot: the launcher for the class screen (owner, 11 Dec 2026: "an angry bird version that also
 * takes my questions"). An original game in the Hushbreakers city. The rules are boomShot.ts, the physics is
 * boomSim.ts, the picture is world/BoomStage.ts on the street of world/HushWorld.ts, and the question is
 * QuestionGate, as in every mode.
 *
 * A turn: the crew's rider rides up to a wall of silence; the question opens; a right answer breaks the wall and
 * loads the crew's horn. Down the street the Hush has caged three bells in a fort. The child whose turn it is
 * aims and fires: drag anywhere and let go, or the arrow keys and Space. There is no clock on the aim, and a boom
 * that frees nothing takes nothing away.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { BOOM, answered, begin, bellsWorth, landed, released, riderOf, standings, start, summary, type BoomState } from "@/lib/arcade/boomShot";
import { BoomSim, SIM, angleOf, firstAim } from "@/lib/arcade/boomSim";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { QuestionGate, type GateResult } from "./QuestionGate";
import { usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import { BoomStage } from "./world/BoomStage";
import { HushWorld } from "./world/HushWorld";
import "./hush.css";

interface Aim { deg: number; power: number }
const clampPower = (v: number) => Math.max(0, Math.min(1, v));

export function BoomShot(p: ModeProps) {
  const still = useMotionLevel() !== "full";
  const micOn = usable(p.ear);
  const [run, setRun] = useState<BoomState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, answers: p.answers, seed: p.seed ?? Math.floor(Math.random() * 1e9) + 1 }));
  const runRef = useRef(run);
  runRef.current = run;
  const set = useCallback((next: BoomState) => { runRef.current = next; setRun(next); }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HushWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const startedAt = useRef(0);

  const [atWall, setAtWall] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const stageRef = useRef<BoomStage | null>(null);
  const simRef = useRef<BoomSim | null>(null);
  const [aim, setAimState] = useState<Aim>({ deg: 40, power: 0.5 });
  const aimRef = useRef(aim);
  const [flying, setFlying] = useState(false);
  const flyingRef = useRef(false);
  const [bells, setBells] = useState(0);
  const [tally, setTally] = useState<{ bells: number; worth: number } | null>(null);
  const tallyRef = useRef(false);
  const drag = useRef<{ x: number; y: number; from: Aim; moved: boolean } | null>(null);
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
    (window as unknown as { __hush?: unknown }).__hush = {
      stats: () => world.stats(), state: () => runRef.current, world,
      boom: () => ({ aim: aimRef.current, flying: flyingRef.current, tally: tallyRef.current, freed: simRef.current?.freed ?? 0, pieces: simRef.current?.pieces() ?? [] }),
    };
    const fit = () => world.setSideHud(window.innerWidth / window.innerHeight >= 1);
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      stopVoice();
      stageRef.current?.dispose();
      stageRef.current = null; simRef.current = null;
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
    stageRef.current?.close();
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

  // ------------------------------------------------------------------ the horn

  const setAim = useCallback((next: Aim) => {
    const a = { deg: angleOf(next.deg), power: clampPower(next.power) };
    aimRef.current = a;
    setAimState(a);
    const shot = runRef.current.shot;
    stageRef.current?.aim(a.deg, a.power, shot?.gentle ? 1 : 0.5);
  }, []);

  /** A boom has come to rest: more booms for this child, or the bells are counted and the next crew rides up. */
  const onRest = useCallback((freed: number) => {
    const before = runRef.current;
    if (before.phase !== "aim" || !before.shot || !flyingRef.current) return;
    flyingRef.current = false;
    setFlying(false);
    setBells(freed);
    const after = landed(before, freed);
    if (after.phase === "aim" && after.asked === before.asked) {
      set(after);
      stageRef.current?.ready();
      setAim(aimRef.current);
      return;
    }
    // the turn is over: show what the bells were worth for a breath, then move on
    const got = Math.min(BOOM.bells, Math.max(before.shot.bells, freed));
    tallyRef.current = true;
    setTally({ bells: got, worth: bellsWorth(before.shot, got) });
    if (got > 0) audioRef.current?.gem();
    setTimeout(() => {
      tallyRef.current = false;
      setTally(null);
      if (runRef.current === before) set(after);
    }, 1900);
  }, [set, setAim]);

  const fire = useCallback(() => {
    const s = runRef.current;
    if (s.phase !== "aim" || flyingRef.current || tallyRef.current || !stageRef.current) return;
    if (!stageRef.current.fire(aimRef.current.deg, aimRef.current.power)) return;
    flyingRef.current = true;
    setFlying(true);
    audioRef.current?.launch();
    const sim = simRef.current;
    // only for a tab that was hidden while the boom flew: the world does not run there
    setTimeout(() => { if (flyingRef.current && simRef.current === sim && sim) onRest(sim.freed); }, (SIM.longest + 6) * 1000);
  }, [onRest]);

  // a new fort for each turn
  useEffect(() => {
    if (run.phase !== "aim" || !run.shot) return;
    const world = worldRef.current;
    if (!world) return;
    const crewNow = run.crews[run.current?.crew ?? 0];
    if (!stageRef.current) stageRef.current = new BoomStage(world, crewNow.colour);
    const stage = stageRef.current;
    const sim = new BoomSim(run.shot.layout, run.shot.gentle);
    simRef.current = sim;
    stage.setColour(crewNow.colour);
    stage.open(sim);
    stage.hooks = {
      ring: () => { audioRef.current?.bell(Math.max(0, sim.freed - 1)); setBells(sim.freed); },
      thud: (power) => audioRef.current?.thud(power),
      rest: (freed) => onRest(freed),
    };
    flyingRef.current = false; setFlying(false);
    setBells(0);
    setAim(firstAim(run.shot.layout, run.shot.gentle));
    // one fort a turn: the second boom of a turn must not rebuild it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run.asked]);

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
    const id = setTimeout(() => { stageRef.current?.close(); worldRef.current?.podium(order); audioRef.current?.win(); setPodiumShown(true); }, 500);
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
      const space = k === " " || k === "enter";
      if (s.phase === "aim") {
        if (flyingRef.current || tallyRef.current) return;
        const a = aimRef.current;
        if (k === "arrowup" || k === "w") { e.preventDefault(); setAim({ deg: a.deg + 2, power: a.power }); }
        else if (k === "arrowdown" || k === "s") { e.preventDefault(); setAim({ deg: a.deg - 2, power: a.power }); }
        else if (k === "arrowright" || k === "d") { e.preventDefault(); setAim({ deg: a.deg, power: a.power + 0.03 }); }
        else if (k === "arrowleft" || k === "a") { e.preventDefault(); setAim({ deg: a.deg, power: a.power - 0.03 }); }
        else if (space) { e.preventDefault(); fire(); }
        return;
      }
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
    <div className="hb-root" ref={rootRef} role="application" aria-label="Hushbreakers, Boom Shot">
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
                <div className="hb-track-top"><span>Bell Street</span><span>Wall {run.asked} of {run.total}</span></div>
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
            <div className="hb-sub">Boom Shot · {p.title}</div>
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
              {run.total} walls · {plan.name} · answer right to load the horn · drag to aim and let go, or <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> and <kbd>Space</kbd> · {micOn && plan.mic ? "microphone on" : plan.solo ? "no microphone: tap, build or type" : "no microphone: the teacher confirms spoken answers"}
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
            words={{ right: "WALL BROKEN!", missed: "THE WALL HELD", missedNote: "This one comes back later.", say: "say it to load the horn" }}
            onAnswer={onAnswer} onDone={onDone}
          />
        )}

        {run.phase === "aim" && run.shot && crew && rider && (
          <>
            {!tally && (
              <div className="hb-crate-top" style={tint(crew.colour)} key={`${run.asked}-${run.shot.fired}`}>
                <div className="hb-d">{flying ? "BOOM!" : `${rider.name.toUpperCase()}, FIRE!`}</div>
                <small>
                  {run.shot.booms > 1 ? `Boom ${Math.min(run.shot.booms, run.shot.fired + 1)} of ${run.shot.booms} · ` : ""}
                  {flying ? "watch the bells" : "drag to aim and let go · or ↑ ↓ ← → and Space"}
                  
                </small>
              </div>
            )}
            <div
              className="hb-aimpad" aria-label="Aim: drag and let go to fire"
              onPointerDown={(e) => {
                if (flyingRef.current || tallyRef.current || paused) return;
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, from: aimRef.current, moved: false };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const dx = e.clientX - d.x, dy = e.clientY - d.y;
                if (Math.hypot(dx, dy) > 12) d.moved = true;
                // pull back and down, like drawing a catapult: down lifts the aim, back (to the right) adds power
                setAim({ deg: d.from.deg + (dy / window.innerHeight) * 110, power: d.from.power + (dx / window.innerWidth) * 1.3 });
              }}
              onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) fire(); }}
              onPointerCancel={() => { drag.current = null; }}
            />
            {!flying && !tally && (
              <>
                <div className="hb-power" style={tint(crew.colour)} aria-hidden="true"><b style={{ transform: `scaleX(${0.08 + aim.power * 0.92})` }} /><small>power</small></div>
                <button type="button" className="hb-d hb-cta hb-fire" onClick={fire}>FIRE!</button>
              </>
            )}
            <div className="hb-dash-count" style={tint(crew.colour)} role="status" aria-label={`${bells} of ${BOOM.bells} bells free`}>
              <div className="hb-d">{bells}<span className="hb-of">/{BOOM.bells}</span></div>
              <small>bells free</small>
            </div>
            {tally && (
              <motion.div
                initial={still ? false : { opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reward}
                className="hb-banner hb-wide"
                style={tint(crew.colour)}
                key={`tally-${run.asked}`}
              >
                <div className="hb-d">{tally.bells === 0 ? "SO CLOSE!" : tally.bells === 1 ? "1 BELL FREE!" : `${tally.bells} BELLS FREE!`}</div>
                <small className="hb-d">{tally.bells === 0 ? "The answer was right, and that is what counts." : `+${tally.worth} gems for ${crew.name}`}</small>
              </motion.div>
            )}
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
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 96)" }}>THE BELLS ARE RINGING!</div>
            <div className="hb-sub">{run.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length} of {run.log.length} right first time · {run.crews.reduce((n, c) => n + c.bells, 0)} bells set free · well played, {plan.solo ? p.players[0]?.name || "you" : "everyone"}</div>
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
            {nextUp && run.phase !== "aim" && <div className="hb-glass hb-chip hb-next"><span style={{ opacity: 0.7 }}>NEXT RIDER</span><span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span></div>}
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
