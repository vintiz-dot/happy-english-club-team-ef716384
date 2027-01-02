/**
 * Hushbreakers, Boom Shot: Artisan Catapult & Brass Protractor Workshop (owner, 11 Dec 2026).
 * Rules live in boomShot.ts, planck physics in boomSim.ts, 3D stage in world/BoomStage.ts, and every question
 * opens through QuestionGate. Styled as an Engineer's Blueprint & Brass Trajectory Workshop with vellum corner
 * marks, an engraved brass protractor degree quadrant, notched spring-tension console, and tactile release lever.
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
import "./cityModes.css";
import { useGuards } from "./guards";

interface Aim { deg: number; power: number }
const clampPower = (v: number) => Math.max(0, Math.min(1, v));

function BrassProtractorSvg({ deg }: { deg: number }) {
  const cx = 26;
  const cy = 178;
  const r = 132;
  const ticks = [0, 15, 30, 45, 60, 75, 90];
  return (
    <svg viewBox="0 0 210 196" aria-hidden="true">
      {/* Outer & inner engraved brass quadrant arcs */}
      <path
        d={`M ${cx + r} ${cy} A ${r} ${r} 0 0 0 ${cx} ${cy - r}`}
        fill="none"
        stroke="var(--cm-brass-gauge)"
        strokeWidth="12"
        strokeLinecap="round"
        opacity="0.92"
      />
      <path
        d={`M ${cx + r - 18} ${cy} A ${r - 18} ${r - 18} 0 0 0 ${cx} ${cy - r + 18}`}
        fill="none"
        stroke="var(--cm-brass-gauge-hi)"
        strokeWidth="2.2"
        strokeDasharray="5 4"
        opacity="0.7"
      />
      {/* Base L-rule frame */}
      <path
        d={`M ${cx} ${cy - r - 6} V ${cy} H ${cx + r + 8}`}
        fill="none"
        stroke="var(--cm-brass-gauge-hi)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Engraved degree ticks & numerals */}
      {ticks.map((d) => {
        const rad = (d * Math.PI) / 180;
        const x1 = cx + (r - 8) * Math.cos(rad);
        const y1 = cy - (r - 8) * Math.sin(rad);
        const x2 = cx + (r + 8) * Math.cos(rad);
        const y2 = cy - (r + 8) * Math.sin(rad);
        const lx = cx + (r + 22) * Math.cos(rad);
        const ly = cy - (r + 22) * Math.sin(rad);
        return (
          <g key={d}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--cm-iron)" strokeWidth="2.4" />
            {d > 0 && d < 90 && (
              <text x={lx} y={ly + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="var(--cm-brass-gauge-hi)">
                {d}°
              </text>
            )}
          </g>
        );
      })}
      {/* Live pivoting brass Vernier sighting arm */}
      <g transform={`rotate(${-deg} ${cx} ${cy})`}>
        <line x1={cx} y1={cy} x2={cx + r + 14} y2={cy} stroke="var(--cm-lever-red-hi)" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx={cx + r} cy={cy} r="6.5" fill="var(--cm-brass-gauge-hi)" stroke="var(--cm-iron)" strokeWidth="2.2" />
      </g>
      <circle cx={cx} cy={cy} r="9" fill="var(--cm-brass-gauge-hi)" stroke="var(--cm-iron)" strokeWidth="3" />
    </svg>
  );
}

function LeverIconSvg() {
  return (
    <svg viewBox="0 0 32 36" aria-hidden="true">
      <rect x="4" y="26" width="24" height="7" rx="3" fill="var(--cm-iron)" />
      <line x1="16" y1="27" x2="23" y2="8" stroke="var(--cm-brass-gauge-hi)" strokeWidth="4.2" strokeLinecap="round" />
      <circle cx="24" cy="7" r="5" fill="var(--cm-vellum-hi)" stroke="var(--cm-iron)" strokeWidth="2" />
    </svg>
  );
}

function BellSilhouetteSvg({ free }: { free: boolean }) {
  return (
    <svg className="cm-boom-bell-icon" data-free={free ? "true" : "false"} viewBox="0 0 28 30" aria-hidden="true">
      <path
        d="M14 3a2 2 0 0 1 2 2v1.2c4.2.9 7 4.6 7 9.3v4.5l2.4 2.6v1.4H2.6v-1.4L5 20v-4.5c0-4.7 2.8-8.4 7-9.3V5a2 2 0 0 1 2-2Z"
        fill="currentColor"
      />
      <circle cx="14" cy="26.5" r="2.6" fill="currentColor" />
    </svg>
  );
}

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
  const guard = useGuards(paused);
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
  const solo = !!plan.solo;
  const crew = t ? run.crews[t.crew] : null;
  const rider = t ? riderOf(run, t.rider) : null;
  const soloChild = p.players[0] ?? run.crews[0]?.riders[0] ?? { id: "solo", name: "Engineer" };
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
    const hook = {
      stats: () => world.stats(), state: () => runRef.current, world,
      boom: () => ({ aim: aimRef.current, flying: flyingRef.current, tally: tallyRef.current, freed: simRef.current?.freed ?? 0, pieces: simRef.current?.pieces() ?? [] }),
    };
    const win = window as unknown as { __hush?: unknown; __boom?: unknown };
    win.__hush = hook;
    win.__boom = hook;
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
      delete win.__hush;
      delete win.__boom;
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
    return guard(arrive, 12000);
  }, [run.phase, run.asked]); // eslint-disable-line react-hooks/exhaustive-deps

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
    guard(() => { if (flyingRef.current && simRef.current === sim && sim) onRest(sim.freed); }, (SIM.longest + 6) * 1000);
  }, [onRest, guard]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run.asked]);

  useEffect(() => {
    if (run.phase !== "held" || paused) return;
    const id = setTimeout(() => { if (runRef.current.phase === "held") set(released(runRef.current)); }, 1800);
    return () => clearTimeout(id);
  }, [run.phase, run.asked, paused, set]);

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
    if (solo || !t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    const r = c.riders[c.next];
    return { id: r?.id, name: r?.name ?? c.name, colour: c.colour };
  }, [solo, t, run.crews]);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const done = run.phase === "ask" ? run.asked - 1 : run.asked;
  const litNotches = Math.max(1, Math.round((0.08 + aim.power * 0.92) * 10));
  const totalBellsFreed = run.crews.reduce((n, c) => n + c.bells, 0);

  return (
    <div className="hb-root cm-boom" ref={rootRef} role="application" aria-label="Hushbreakers, Boom Shot">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="cm-boom-plates" aria-label={solo ? "Engineer" : "Crews"}>
              {solo ? (
                <div className="cm-boom-plate" style={tint(run.crews[0]?.colour ?? "var(--cm-brass-gauge)")} data-on={run.phase !== "podium" ? "true" : "false"}>
                  <GameAvatar
                    name={soloChild.name}
                    avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                    colour={run.crews[0]?.colour}
                    className="hb-face hb-face-xs"
                  />
                  <span className="hb-name cm-boom-plate-name">{soloChild.name}</span>
                  <Gem colour={run.crews[0]?.colour} />
                  <span className="hb-d cm-boom-plate-gems">{(run.crews[0]?.gems ?? 0).toLocaleString("en")}</span>
                  <span className="hb-d cm-boom-plate-bells">{run.crews[0]?.bells ?? 0} bells</span>
                </div>
              ) : (
                run.crews.map((c) => (
                  <div
                    key={c.id}
                    className="cm-boom-plate"
                    style={tint(c.colour)}
                    data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}
                  >
                    <span className="cm-boom-rivet" aria-hidden="true" />
                    <span className="hb-d cm-boom-plate-name">{c.name.toUpperCase()}</span>
                    <Gem colour={c.colour} />
                    <span className="hb-d cm-boom-plate-gems">{c.gems.toLocaleString("en")}</span>
                    <span className="hb-d cm-boom-plate-bells">{c.bells} bells</span>
                  </div>
                ))
              )}
            </div>

            {run.phase !== "podium" && (
              <div className="cm-boom-elevation">
                <div className="cm-boom-elevation-top">
                  <span>Bell Street Blueprint</span>
                  <span>Fort {run.asked} of {run.total}</span>
                </div>
                <div className="cm-boom-caliper">
                  <div className="cm-boom-caliper-fill" style={{ width: `${(done / Math.max(1, run.total)) * 100}%` }} />
                  {Array.from({ length: run.total }, (_, i) => (
                    <i key={i} style={{ left: `${((i + 1) / run.total) * 100}%` }} data-done={i + 1 <= done ? "true" : "false"} />
                  ))}
                </div>
              </div>
            )}

            <div className="cm-boom-tools">
              <button type="button" className="cm-boom-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="cm-boom-tool" onClick={() => { const m = audioRef.current?.cycle(); if (m) setSound(m); }}>{soundLabel} (M)</button>
              <button type="button" className="cm-boom-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && (
          <div className="hb-center">
            <div className="cm-boom-sheet">
              <span className="cm-boom-sheet-corner" data-pos="tl" />
              <span className="cm-boom-sheet-corner" data-pos="tr" />
              <span className="cm-boom-sheet-corner" data-pos="bl" />
              <span className="cm-boom-sheet-corner" data-pos="br" />

              <div className="hb-d cm-boom-spec-stamp">
                <span>Workshop Blueprint · Acoustic Launcher Mk. IV</span>
              </div>
              <div className="hb-d cm-boom-title">BOOM SHOT</div>
              <div className="cm-boom-sub">Artisan Catapult &amp; Bell Workshop · {p.title}</div>

              <div className="cm-boom-benches">
                {solo ? (
                  <div className="cm-boom-bench" style={tint(run.crews[0]?.colour ?? "var(--cm-copper)")}>
                    <GameAvatar
                      name={soloChild.name}
                      avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                      colour={run.crews[0]?.colour}
                      className="hb-face hb-face-lg"
                    />
                    <h3 className="hb-name">{soloChild.name}</h3>
                    <p>Chief Bell-Tower Engineer</p>
                  </div>
                ) : (
                  run.crews.map((c) => (
                    <div key={c.id} className="cm-boom-bench" style={tint(c.colour)}>
                      <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                      <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} />
                      <p>{c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => r.name).join(" · ") || "Everyone"}</p>
                    </div>
                  ))
                )}
              </div>

              <button type="button" className="hb-d cm-boom-cta" onClick={go} autoFocus>START</button>
              <div className="cm-boom-notes">
                {run.total} forts · {plan.name} · answer right to load the horn · drag to aim and let go, or <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> and <kbd>Space</kbd> · {micOn && plan.mic ? "microphone on" : solo ? "no microphone: tap, build or type" : "no microphone: spoken answers are confirmed in class"}
              </div>
              <button type="button" className="cm-boom-back" onClick={p.onClose}>Back</button>
            </div>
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
              className="cm-boom-ticket"
              style={tint(crew.colour)}
            >
              <div className="hb-d cm-boom-ticket-tag">
                Fort {run.asked}{solo ? "" : ` · ${crew.name}`}
              </div>
              <GameAvatar name={rider.name} avatarUrl={lookupPlayerAvatar(p.players, rider)} colour={crew.colour} className="hb-face hb-face-lg" />
              <div className="hb-name cm-boom-ticket-name">{rider.name}</div>
              <small style={{ color: "var(--cm-copper)", letterSpacing: "0.14em", textTransform: "uppercase" }}>Step up to the launcher!</small>
            </motion.div>
          )}
        </AnimatePresence>

        {run.phase === "ask" && atWall && t && crew && rider && (
          <QuestionGate
            key={`${run.asked}:${t.q.id}`} q={t.q} set={run.questions} plan={plan} answers={run.answers} ear={p.ear} paused={paused} fx={fx} seed={p.seed ? p.seed + run.asked : undefined}
            who={{ id: rider.id, name: rider.name, avatarUrl: lookupPlayerAvatar(p.players, rider), group: solo ? "Chief Engineer" : crew.name, colour: crew.colour }} label={`Fort ${run.asked}`}
            words={{ right: "HORN LOADED!", missed: "THE WALL HELD", missedNote: "This one comes back later.", say: "say it to load the horn" }}
            onAnswer={onAnswer} onDone={onDone}
          />
        )}

        {run.phase === "aim" && run.shot && crew && rider && (
          <>
            {/* Vellum & blueprint drafting corner brackets framing the catapult range */}
            <div className="cm-boom-draft-frame" aria-hidden="true">
              <span className="cm-boom-corner-mark" data-pos="tl" />
              <span className="cm-boom-corner-mark" data-pos="tr" />
              <span className="cm-boom-corner-mark" data-pos="bl" />
              <span className="cm-boom-corner-mark" data-pos="br" />
              <div className="hb-d cm-boom-spec-readout">
                <span>Elev {Math.round(aim.deg)}°</span>
                <span>·</span>
                <span>Tension {Math.round(aim.power * 100)}%</span>
                <span>·</span>
                <span>{flying ? "In Flight" : `Shot ${Math.min(run.shot.booms, run.shot.fired + 1)}/${run.shot.booms}`}</span>
              </div>
            </div>

            {/* Engraved Brass Protractor Degree Quadrant */}
            <div className="cm-boom-protractor" aria-hidden="true">
              <BrassProtractorSvg deg={aim.deg} />
              <span className="hb-d cm-boom-deg-badge">{Math.round(aim.deg)}°</span>
            </div>

            {/* Full-stage drag-and-release aiming pad */}
            <div
              className="cm-boom-aimpad"
              aria-label="Aim: drag and let go to fire"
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
                setAim({ deg: d.from.deg + (dy / window.innerHeight) * 110, power: d.from.power + (dx / window.innerWidth) * 1.3 });
              }}
              onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) fire(); }}
              onPointerCancel={() => { drag.current = null; }}
            />

            {/* Notched Mechanical Spring-Tension Console + Engineer Badge + Tactile Release Lever */}
            <div className="cm-boom-console" style={tint(crew.colour)}>
              <div className="cm-boom-engineer">
                <GameAvatar
                  name={rider.name}
                  avatarUrl={lookupPlayerAvatar(p.players, rider)}
                  colour={crew.colour}
                  className="hb-face hb-face-sm"
                />
                <div className="cm-boom-engineer-meta">
                  <span className="hb-name cm-boom-engineer-name">{rider.name}</span>
                  <div className="cm-boom-shells" aria-label={`${Math.max(0, run.shot.booms - run.shot.fired)} booms loaded`}>
                    {Array.from({ length: run.shot.booms }, (_, i) => (
                      <i key={i} className="cm-boom-shell-dot" data-spent={i < run.shot!.fired ? "true" : "false"} />
                    ))}
                    <span>{flying ? "Boom away!" : "Drag or ↑↓←→"}</span>
                  </div>
                </div>
              </div>

              {!flying && !tally && (
                <>
                  <div className="cm-boom-tension" aria-hidden="true">
                    <div className="cm-boom-tension-head">
                      <span>Spring Tension</span>
                      <span className="hb-d">{Math.round(aim.power * 100)}%</span>
                    </div>
                    <div className="cm-boom-notches">
                      {Array.from({ length: 10 }, (_, i) => (
                        <i key={i} className="cm-boom-notch" data-lit={i < litNotches ? "true" : "false"} />
                      ))}
                    </div>
                  </div>

                  <button type="button" className="hb-d cm-boom-lever" onClick={fire}>
                    <LeverIconSvg />
                    <span>LAUNCH · FIRE!</span>
                  </button>
                </>
              )}
            </div>

            {/* Workshop Bell Rack Counter */}
            <div className="cm-boom-bells" style={tint(crew.colour)} role="status" aria-label={`${bells} of ${BOOM.bells} bells free`}>
              <div className="cm-boom-bell-icons">
                {Array.from({ length: BOOM.bells }, (_, i) => (
                  <BellSilhouetteSvg key={i} free={i < bells} />
                ))}
              </div>
              <div className="hb-d cm-boom-bells-num">{bells}<span className="hb-of">/{BOOM.bells}</span></div>
              <small>bells free</small>
            </div>

            {tally && (
              <motion.div
                initial={still ? false : { opacity: 0, scale: 0.86 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reward}
                className="cm-boom-tally"
                style={tint(crew.colour)}
                key={`tally-${run.asked}`}
              >
                <div className="hb-d">{tally.bells === 0 ? "SO CLOSE!" : tally.bells === 1 ? "1 BELL FREE!" : `${tally.bells} BELLS FREE!`}</div>
                <small className="hb-d">
                  {tally.bells === 0
                    ? "The answer was right, and that is what counts."
                    : solo
                      ? `+${tally.worth} gems for ${soloChild.name}`
                      : `+${tally.worth} gems for ${crew.name}`}
                </small>
              </motion.div>
            )}
          </>
        )}

        {run.phase === "held" && crew && (
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={soft}
            className="cm-boom-tally"
            style={tint(crew.colour)}
            key={`held-${run.asked}`}
          >
            <small className="hb-d">The fort wall held. This blueprint comes back later.</small>
          </motion.div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 84)" }}>
            <div className="cm-boom-sheet">
              <span className="cm-boom-sheet-corner" data-pos="tl" />
              <span className="cm-boom-sheet-corner" data-pos="tr" />
              <span className="cm-boom-sheet-corner" data-pos="bl" />
              <span className="cm-boom-sheet-corner" data-pos="br" />

              <div className="hb-d cm-boom-title" style={{ fontSize: "calc(var(--u) * 82)" }}>THE BELLS ARE RINGING!</div>
              <div className="cm-boom-sub">
                {run.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length} of {run.log.length} right first time · {totalBellsFreed} bells set free · well played, {solo ? soloChild.name : "everyone"}
              </div>

              <div className="cm-boom-podium-cards">
                {solo ? (
                  <motion.div
                    initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={reward}
                    className="cm-boom-podium-card"
                    style={tint(run.crews[0]?.colour ?? "var(--cm-copper)")}
                  >
                    <span className="hb-d cm-boom-podium-rank">Your gems</span>
                    <div style={{ marginTop: "calc(var(--u) * 10)" }}>
                      <GameAvatar
                        name={soloChild.name}
                        avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                        colour={run.crews[0]?.colour}
                        className="hb-face hb-face-lg"
                      />
                    </div>
                    <h3 className="hb-name">{soloChild.name}</h3>
                    <div className="hb-d cm-boom-podium-gems">{(run.crews[0]?.gems ?? 0).toLocaleString("en")}</div>
                  </motion.div>
                ) : (
                  standings(run).map((s, idx) => (
                    <motion.div
                      key={s.crew.id}
                      initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                      className="cm-boom-podium-card"
                      style={tint(s.crew.colour)}
                    >
                      <span className="hb-d cm-boom-podium-rank">{["1st", "2nd", "3rd", "4th"][s.place - 1]}</span>
                      <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                      <CrewAvatarStack members={s.crew.riders} players={p.players} colour={s.crew.colour} />
                      <div className="hb-d cm-boom-podium-gems">{s.crew.gems.toLocaleString("en")}</div>
                    </motion.div>
                  ))
                )}
              </div>

              <div className="cm-boom-notes" role="status">
                {saved === "saving" ? "Saving the game..." : saved === "saved" ? (solo ? "Saved. Your teacher can see that you played." : "This game is saved for the class.") : saved ? `Not saved: ${saved}` : ""}
              </div>
              <button type="button" className="hb-d cm-boom-cta" onClick={p.onClose}>DONE</button>
            </div>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && (
          <div className="cm-boom-foot">
            {crew && crew.streak >= 2 && (
              <div className="cm-boom-streak">
                <div className="hb-d">x{crew.streak}</div>
                <small>STREAK</small>
              </div>
            )}
            {nextUp && run.phase !== "aim" && (
              <div className="cm-boom-next">
                <GameAvatar
                  name={nextUp.name}
                  avatarUrl={lookupPlayerAvatar(p.players, nextUp)}
                  colour={nextUp.colour}
                  className="hb-face hb-face-xs"
                />
                <span style={{ opacity: 0.72, letterSpacing: "0.1em", textTransform: "uppercase", fontSize: "calc(var(--u) * 15)" }}>Next engineer</span>
                <span className="hb-name">{nextUp.name}</span>
              </div>
            )}
          </div>
        )}

        {paused && (
          <div className="hb-paused" role="dialog" aria-label="Paused">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 90)" }}>PAUSED</div>
            <button type="button" className="hb-d cm-boom-cta" onClick={() => setPaused(false)} autoFocus>GO ON</button>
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
