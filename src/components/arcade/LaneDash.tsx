/**
 * Hushbreakers, Lane Dash: Hanoi Street Sprint & Spark Tachometer (owner, 11 Dec 2026).
 * Rules live in laneDash.ts, 3D street in world/HushWorld.ts, and every question opens through QuestionGate.
 * Styled as a vintage Hanoi Street-Racer / Cyclo Sprint with a checkered starting-arch banner, painted road-lane
 * chevrons & tactile LEFT / CENTRE / RIGHT lane guides, active sprinter <GameAvatar> pill, and analog spark dial.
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
import "./cityModes.css";
import { useGuards } from "./guards";

const LANE_NAMES = ["LEFT", "CENTRE", "RIGHT"] as const;
const LANE_ARIA = ["Left lane", "Middle lane", "Right lane"] as const;
const LANE_HINTS = ["← / A", "CENTRE", "→ / D"] as const;

function LaneChevronSvg({ lane }: { lane: number }) {
  return (
    <svg viewBox="0 0 64 28" aria-hidden="true">
      {lane === 0 ? (
        <path d="M28 5L14 14l14 9M44 5L30 14l14 9" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      ) : lane === 2 ? (
        <path d="M20 5l14 9-14 9M36 5l14 9-14 9" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M18 19L32 7l14 12M22 25l10-8 10 8" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function SparkTachometerSvg({ ratio }: { ratio: number }) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const arcLen = 284.8;
  const needleDeg = -120 + clamped * 240;
  return (
    <svg viewBox="0 0 180 180" aria-hidden="true">
      {/* Background 240-degree sweep track */}
      <circle
        cx="90"
        cy="94"
        r="68"
        fill="none"
        stroke="rgba(250, 243, 225, 0.16)"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${arcLen} 430`}
        transform="rotate(150 90 94)"
      />
      {/* Lit spark arc */}
      <circle
        cx="90"
        cy="94"
        r="68"
        fill="none"
        stroke="var(--cm-saffron)"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${Math.max(4, arcLen * clamped)} 430`}
        transform="rotate(150 90 94)"
      />
      {/* Major dial ticks */}
      {[-120, -80, -40, 0, 40, 80, 120].map((deg) => (
        <line
          key={deg}
          x1="90"
          y1="18"
          x2="90"
          y2={deg % 80 === 0 ? "30" : "26"}
          stroke={deg >= 80 ? "var(--cm-vermilion)" : "var(--cm-kerb-ivory)"}
          strokeWidth={deg % 80 === 0 ? "3" : "2"}
          strokeLinecap="round"
          transform={`rotate(${deg} 90 94)`}
        />
      ))}
      {/* Pivoting analog needle */}
      <g transform={`rotate(${needleDeg} 90 94)`}>
        <polygon points="90,32 94,94 86,94" fill="var(--cm-vermilion)" />
        <circle cx="90" cy="94" r="8" fill="var(--cm-kerb-ivory)" stroke="var(--cm-kerb-dark)" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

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
  const guard = useGuards(paused);
  const [sound, setSound] = useState<SoundMode>("all");
  const [sparks, setSparks] = useState(0);
  const [left, setLeft] = useState(0);
  const [activeLane, setActiveLane] = useState(1);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);

  const t = run.current;
  const plan = run.plan;
  const solo = !!plan.solo;
  const crew = t ? run.crews[t.crew] : null;
  const rider = t ? riderOf(run, t.rider) : null;
  const soloChild = p.players[0] ?? run.crews[0]?.riders[0] ?? { id: "solo", name: "Sprinter" };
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
    const hook = { stats: () => world.stats(), state: () => runRef.current, dash: () => world.dashState(), world };
    const win = window as unknown as { __hush?: unknown; __dash?: unknown };
    win.__hush = hook;
    win.__dash = hook;
    const fit = () => world.setSideHud(window.innerWidth / window.innerHeight >= 1);
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      stopVoice();
      world.dispose();
      audio.dispose();
      worldRef.current = null; audioRef.current = null;
      delete win.__hush;
      delete win.__dash;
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

  const endDash = useCallback((n: number) => {
    const before = runRef.current;
    if (before.phase !== "dash") return;
    set(dashed(before, n));
  }, [set]);

  useEffect(() => {
    if (run.phase !== "dash" || !run.dash) return;
    const world = worldRef.current;
    setSparks(0);
    setActiveLane(1);
    setLeft(run.dash.seconds);
    let got = 0;
    world?.dash(run.dash, {
      spark: (n) => { got = n; setSparks(n); audioRef.current?.gem(); },
      bump: () => audioRef.current?.thud(0.5),
      done: (n) => endDash(n),
    });
    const tick = setInterval(() => {
      const ds = world?.dashState();
      setLeft(Math.ceil(ds?.left ?? 0));
      if (ds) setActiveLane(ds.lane);
    }, 180);
    const stop = guard(() => endDash(got), (run.dash.seconds + 6) * 1000);
    return () => { clearInterval(tick); stop(); };
  }, [run.phase, run.asked]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (run.phase !== "held" || paused) return;
    const id = setTimeout(() => { if (runRef.current.phase === "held") set(released(runRef.current)); }, 1800);
    return () => clearTimeout(id);
  }, [run.phase, run.asked, paused, set]);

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
        if (k === "arrowleft" || k === "a") {
          e.preventDefault();
          worldRef.current?.steer(-1);
          setActiveLane((cur) => Math.max(0, cur - 1));
        } else if (k === "arrowright" || k === "d") {
          e.preventDefault();
          worldRef.current?.steer(1);
          setActiveLane((cur) => Math.min(2, cur + 1));
        }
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
    if (solo || !t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    const r = c.riders[c.next];
    return { id: r?.id, name: r?.name ?? c.name, colour: c.colour };
  }, [solo, t, run.crews]);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const done = run.phase === "ask" ? run.asked - 1 : run.asked;

  return (
    <div className="hb-root cm-dash" ref={rootRef} role="application" aria-label="Hushbreakers, Lane Dash">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="cm-dash-boards" aria-label={solo ? "Sprinter" : "Crews"}>
              {solo ? (
                <div className="cm-dash-pit" style={tint(run.crews[0]?.colour ?? "var(--cm-saffron)")} data-on={run.phase !== "podium" ? "true" : "false"}>
                  <GameAvatar
                    name={soloChild.name}
                    avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                    colour={run.crews[0]?.colour}
                    className="hb-face hb-face-xs"
                  />
                  <span className="hb-name cm-dash-pit-name">{soloChild.name}</span>
                  <Gem colour={run.crews[0]?.colour} />
                  <span className="hb-d cm-dash-pit-gems">{(run.crews[0]?.gems ?? 0).toLocaleString("en")}</span>
                </div>
              ) : (
                run.crews.map((c) => (
                  <div
                    key={c.id}
                    className="cm-dash-pit"
                    style={tint(c.colour)}
                    data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}
                  >
                    <span className="cm-dash-pit-led" aria-hidden="true" />
                    <span className="hb-d cm-dash-pit-name">{c.name.toUpperCase()}</span>
                    <Gem colour={c.colour} />
                    <span className="hb-d cm-dash-pit-gems">{c.gems.toLocaleString("en")}</span>
                  </div>
                ))
              )}
            </div>

            {run.phase !== "podium" && (
              <div className="cm-dash-sector">
                <div className="cm-dash-sector-top">
                  <span>Hanoi Lantern Mile</span>
                  <span>Barrier {run.asked} of {run.total}</span>
                </div>
                <div className="cm-dash-roadbar">
                  <div className="cm-dash-roadbar-fill" style={{ width: `${(done / Math.max(1, run.total)) * 100}%` }} />
                  <div className="cm-dash-roadbar-flag" aria-hidden="true" />
                </div>
              </div>
            )}

            <div className="cm-dash-tools">
              <button type="button" className="cm-dash-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="cm-dash-tool" onClick={() => { const m = audioRef.current?.cycle(); if (m) setSound(m); }}>{soundLabel} (M)</button>
              <button type="button" className="cm-dash-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && (
          <div className="hb-center">
            <div className="cm-dash-gantry">
              <div className="cm-dash-checkers" aria-hidden="true" />
              <div className="cm-dash-gantry-body">
                <div className="cm-dash-lights" aria-hidden="true">
                  <i className="cm-dash-bulb" data-c="red" />
                  <i className="cm-dash-bulb" data-c="amber" />
                  <i className="cm-dash-bulb" data-c="green" />
                  <span>Starting Gantry · {run.total} Barriers</span>
                </div>
                <div className="hb-d cm-dash-title">LANE DASH</div>
                <div className="cm-dash-sub">Hanoi Street Sprint · {p.title}</div>

                <div className="cm-dash-grid">
                  {solo ? (
                    <div className="cm-dash-team" style={tint(run.crews[0]?.colour ?? "var(--cm-saffron)")}>
                      <span className="hb-d cm-dash-team-bib">Solo Sprinter #01</span>
                      <GameAvatar
                        name={soloChild.name}
                        avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                        colour={run.crews[0]?.colour}
                        className="hb-face hb-face-lg"
                      />
                      <h3 className="hb-name">{soloChild.name}</h3>
                    </div>
                  ) : (
                    run.crews.map((c, idx) => (
                      <div key={c.id} className="cm-dash-team" style={tint(c.colour)}>
                        <span className="hb-d cm-dash-team-bib">Lane Pit 0{idx + 1}</span>
                        <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                        <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} />
                        <p>{c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => r.name).join(" · ") || "Everyone"}</p>
                      </div>
                    ))
                  )}
                </div>

                <button type="button" className="hb-d cm-dash-cta" onClick={go} autoFocus>START</button>
                <div className="cm-dash-notes">
                  {run.total} barriers · {plan.name} · answer right to earn a street sprint · steer with <kbd>←</kbd> <kbd>→</kbd> or tap LEFT / CENTRE / RIGHT · {micOn && plan.mic ? "microphone on" : solo ? "no microphone: tap, build or type" : "no microphone: spoken answers are confirmed in class"}
                </div>
                <button type="button" className="cm-dash-back" onClick={p.onClose}>Back</button>
              </div>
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
              className="cm-dash-callout"
              style={tint(crew.colour)}
            >
              <div className="hb-d cm-dash-callout-tag">
                Barrier {run.asked}{solo ? "" : ` · ${crew.name}`}
              </div>
              <GameAvatar name={rider.name} avatarUrl={lookupPlayerAvatar(p.players, rider)} colour={crew.colour} className="hb-face hb-face-lg" />
              <div className="hb-name cm-dash-callout-name">{rider.name}</div>
              <small style={{ color: "var(--cm-saffron-hi)", letterSpacing: "0.16em", textTransform: "uppercase" }}>On the starting line!</small>
            </motion.div>
          )}
        </AnimatePresence>

        {run.phase === "ask" && atWall && t && crew && rider && (
          <QuestionGate
            key={`${run.asked}:${t.q.id}`} q={t.q} set={run.questions} plan={plan} answers={run.answers} ear={p.ear} paused={paused} fx={fx} seed={p.seed ? p.seed + run.asked : undefined}
            who={{ id: rider.id, name: rider.name, avatarUrl: lookupPlayerAvatar(p.players, rider), group: solo ? "Solo Sprinter" : crew.name, colour: crew.colour }} label={`Barrier ${run.asked}`}
            words={{ right: "BARRIER CLEAR!", missed: "BARRIER HELD", missedNote: "This one comes back later.", say: "say it to clear the road" }}
            onAnswer={onAnswer} onDone={onDone}
          />
        )}

        {run.phase === "dash" && run.dash && crew && rider && (
          <>
            <div className="cm-dash-sprinter-pill" style={tint(crew.colour)} key={run.asked}>
              <GameAvatar
                name={rider.name}
                avatarUrl={lookupPlayerAvatar(p.players, rider)}
                colour={crew.colour}
                className="hb-face hb-face-sm"
              />
              <div className="cm-dash-sprinter-info">
                <div className="hb-d cm-dash-sprinter-title">{rider.name.toUpperCase()}, SPRINT!</div>
                <span className="cm-dash-sprinter-sub">Tap a painted lane guide or steer with ← →</span>
              </div>
            </div>

            <div className="cm-dash-lanes" aria-label="Lanes">
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  className="cm-dash-lane"
                  data-active={activeLane === i ? "true" : "false"}
                  aria-label={LANE_ARIA[i]}
                  onPointerDown={() => {
                    worldRef.current?.steerTo(i);
                    setActiveLane(i);
                  }}
                >
                  <span className="cm-dash-lane-guide">
                    <LaneChevronSvg lane={i} />
                    <span className="hb-d cm-dash-lane-label">{LANE_NAMES[i]}</span>
                    <span className="cm-dash-lane-hint">{LANE_HINTS[i]}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="cm-dash-timer-strip" style={tint(crew.colour)} aria-hidden="true">
              <b style={{ animationDuration: `${run.dash.seconds}s`, animationPlayState: paused ? "paused" : "running" }} />
            </div>

            <div className="cm-dash-tacho" style={tint(crew.colour)} role="status" aria-label={`${sparks} sparks, ${left} seconds left`}>
              <SparkTachometerSvg ratio={sparks / Math.max(1, run.dash.sparks)} />
              <div className="cm-dash-tacho-readout">
                <div className="hb-d cm-dash-tacho-num">{sparks}</div>
                <span className="hb-d cm-dash-tacho-unit">Sparks</span>
                <span className="hb-d cm-dash-tacho-sec">{left}s left</span>
              </div>
            </div>
          </>
        )}

        {run.phase === "held" && crew && (
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={soft}
            className="hb-d cm-dash-held"
            style={tint(crew.colour)}
            key={`held-${run.asked}`}
          >
            The barrier held. It comes back on a later lap.
          </motion.div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 84)" }}>
            <div className="cm-dash-gantry">
              <div className="cm-dash-checkers" aria-hidden="true" />
              <div className="cm-dash-gantry-body">
                <div className="hb-d cm-dash-title" style={{ fontSize: "calc(var(--u) * 84)" }}>THE MILE IS AWAKE!</div>
                <div className="cm-dash-sub">
                  {run.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length} of {run.log.length} right first time · well sprinted, {solo ? soloChild.name : "everyone"}
                </div>

                <div className="cm-dash-podium-steps">
                  {solo ? (
                    <motion.div
                      initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={reward}
                      className="cm-dash-step"
                      style={tint(run.crews[0]?.colour ?? "var(--cm-saffron)")}
                    >
                      <span className="hb-d cm-dash-step-place">Your gems</span>
                      <div style={{ marginTop: "calc(var(--u) * 10)" }}>
                        <GameAvatar
                          name={soloChild.name}
                          avatarUrl={lookupPlayerAvatar(p.players, soloChild)}
                          colour={run.crews[0]?.colour}
                          className="hb-face hb-face-lg"
                        />
                      </div>
                      <h3 className="hb-name">{soloChild.name}</h3>
                      <div className="hb-d cm-dash-step-gems">{(run.crews[0]?.gems ?? 0).toLocaleString("en")}</div>
                    </motion.div>
                  ) : (
                    standings(run).map((s, idx) => (
                      <motion.div
                        key={s.crew.id}
                        initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                        className="cm-dash-step"
                        style={tint(s.crew.colour)}
                      >
                        <span className="hb-d cm-dash-step-place">{["1st", "2nd", "3rd", "4th"][s.place - 1]}</span>
                        <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                        <CrewAvatarStack members={s.crew.riders} players={p.players} colour={s.crew.colour} />
                        <div className="hb-d cm-dash-step-gems">{s.crew.gems.toLocaleString("en")}</div>
                      </motion.div>
                    ))
                  )}
                </div>

                <div className="cm-dash-notes" role="status">
                  {saved === "saving" ? "Saving the game..." : saved === "saved" ? (solo ? "Saved. Your teacher can see that you played." : "This game is saved for the class.") : saved ? `Not saved: ${saved}` : ""}
                </div>
                <button type="button" className="hb-d cm-dash-cta" onClick={p.onClose}>DONE</button>
              </div>
            </div>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && (
          <div className="cm-dash-foot">
            {crew && crew.streak >= 2 && (
              <div className="cm-dash-streak">
                <div className="hb-d">x{crew.streak}</div>
                <small>STREAK</small>
              </div>
            )}
            {nextUp && run.phase !== "dash" && (
              <div className="cm-dash-next">
                <GameAvatar
                  name={nextUp.name}
                  avatarUrl={lookupPlayerAvatar(p.players, nextUp)}
                  colour={nextUp.colour}
                  className="hb-face hb-face-xs"
                />
                <span style={{ opacity: 0.72, letterSpacing: "0.1em", textTransform: "uppercase", fontSize: "calc(var(--u) * 15)" }}>On deck</span>
                <span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span>
              </div>
            )}
          </div>
        )}

        {paused && (
          <div className="hb-paused" role="dialog" aria-label="Paused">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 90)" }}>PAUSED</div>
            <button type="button" className="hb-d cm-dash-cta" onClick={() => setPaused(false)} autoFocus>GO ON</button>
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
