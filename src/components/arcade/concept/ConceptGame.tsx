/**
 * Shared GTA-VI-inspired cinematic screen for all 10 Conceptual Language Games.
 *
 * Every turn pairs:
 *   1. Standard language accuracy through the arcade's shared <QuestionGate> (think time,
 *      retry hints, trap explanations, ages 4-6 tap/say floor, GateLog spaced return).
 *   2. A topic-deepening Conceptual Thinking Challenge tailored to the game's Bloom's pillar
 *      (Cause & Effect, Perspective, Categorization, CER Evidence, Analogies, Temporal Logic,
 *      Morphology, Consequences, Narrative Inference, or Deductive Logic), driving dramatic
 *      real-time 3D monument animations inside NeonWorld3D.
 *
 * Works on both the class projector screen and solo Home Missions (`plan.solo`). Zero emoji.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2 } from "lucide-react";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import {
  CONCEPT_GAMES,
  answered,
  begin,
  chooseConcept,
  continueTurn,
  riderOf,
  standings,
  start,
  summary,
  type ConceptGameId,
  type ConceptState,
} from "@/lib/arcade/conceptGames";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "../GameAvatar";
import { Gem, tint } from "../HudBits";
import type { ModeProps, ModeSummary } from "../modes/mode";
import { QuestionGate, type GateResult } from "../QuestionGate";
import { HushAudio, type SoundMode } from "../world/audio";
import { NeonWorld3D } from "./NeonWorld3D";
import "../hush.css";
import "./concept.css";

interface ConceptScreenProps extends ModeProps {
  gameId: ConceptGameId;
}

export function ConceptGame(p: ConceptScreenProps) {
  const spec = CONCEPT_GAMES[p.gameId];
  const still = useMotionLevel() !== "full";
  const solo = !!p.plan.solo;
  const me = (p.players[0]?.name ?? "").trim();
  const named = solo && !!me && me.toLowerCase() !== "you";

  const [run, setRun] = useState<ConceptState>(() =>
    start({
      gameId: p.gameId,
      players: p.players,
      crews: p.crews,
      questions: p.questions,
      plan: p.plan,
      gates: p.gates,
      answers: p.answers,
      seed: p.seed ?? Math.floor(Math.random() * 1e9) + 1,
    }),
  );
  const runRef = useRef(run);
  runRef.current = run;
  const set = useCallback((next: ConceptState) => {
    runRef.current = next;
    setRun(next);
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<NeonWorld3D | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const startedAt = useRef(0);

  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");

  const t = run.current;
  const crew = t ? run.crews[t.crew] : null;
  const rider = t ? riderOf(run, t.rider) : null;
  const ap = run.activePrompt;

  const keys = (node: ReactNode) => (solo ? null : <div className="hb-keys cg-keys">{node}</div>);

  // ------------------------------------------------------------------ 3D World & Audio

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const calm =
      still ||
      (typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const world = new NeonWorld3D(canvas, { spec, quality: p.quality, calm });
    worldRef.current = world;
    const audio = new HushAudio();
    audioRef.current = audio;
    setSound(audio.mode);
    (window as unknown as { __conceptWorld?: unknown }).__conceptWorld = {
      stats: () => world.stats(),
      state: () => runRef.current,
      world,
    };
    const onResize = () => world.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      stopVoice();
      world.dispose();
      audio.dispose();
      worldRef.current = null;
      audioRef.current = null;
      delete (window as unknown as { __conceptWorld?: unknown }).__conceptWorld;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.gameId]);

  useEffect(() => {
    worldRef.current?.setPaused(paused);
    if (paused) stopVoice();
  }, [paused]);

  // Camera framing & resonance sync
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    w.setResonance(run.resonance);
    if (run.phase === "ready") w.setShot("intro");
    else if (run.phase === "ask") w.setShot("ask");
    else if (run.phase === "concept") w.setShot("concept");
    else if (run.phase === "feedback" || run.phase === "held") w.setShot("celebrate");
    else if (run.phase === "podium") w.setShot("podium");
  }, [run.phase, run.resonance]);

  // Studio TTS read-aloud when conceptual challenge or explanation opens
  useEffect(() => {
    if (paused) return;
    if (run.phase === "concept" && ap) {
      const slow = p.plan.band <= 1;
      void sayAloud(`${ap.prompt.situation} ${ap.prompt.prompt}`, { slow });
    } else if (run.phase === "feedback" && ap) {
      void sayAloud(ap.prompt.explanation, { slow: p.plan.band <= 1 });
    }
    return () => stopVoice();
  }, [run.phase, ap?.prompt.id, paused, p.plan.band]);

  // Save finished game
  useEffect(() => {
    if (run.phase !== "podium") return;
    stopVoice();
    audioRef.current?.smash();
    if (p.onSave && saved === "") {
      setSaved("saving");
      const sec = Math.max(1, Math.round((Date.now() - (startedAt.current || Date.now())) / 1000));
      p.onSave(summary(run) as unknown as ModeSummary, sec).then(
        () => setSaved("saved"),
        (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase]);

  // ------------------------------------------------------------------ Actions

  const go = useCallback(() => {
    if (runRef.current.phase !== "ready") return;
    audioRef.current?.start();
    startedAt.current = Date.now();
    set(begin(runRef.current));
  }, [set]);

  const onAnswer = useCallback((a: { ok: boolean }, ask: { together: boolean; tryNo: number }) => {
    if (a.ok || ask.together) {
      audioRef.current?.smash();
      worldRef.current?.triggerBreakthrough(true);
    } else {
      audioRef.current?.notYet();
      worldRef.current?.triggerBreakthrough(false);
    }
  }, []);

  const onGateDone = useCallback(
    (r: GateResult) => {
      if (runRef.current.phase !== "ask") return;
      stopVoice();
      set(answered(runRef.current, r));
    },
    [set],
  );

  const pickOption = useCallback(
    (idx: 0 | 1 | 2) => {
      if (runRef.current.phase !== "concept") return;
      stopVoice();
      const next = chooseConcept(runRef.current, idx);
      const ok = next.activePrompt?.ok === true;
      worldRef.current?.triggerBreakthrough(ok);
      if (ok) audioRef.current?.smash();
      else audioRef.current?.notYet();
      set(next);
    },
    [set],
  );

  const nextStep = useCallback(() => {
    if (runRef.current.phase !== "feedback" && runRef.current.phase !== "held") return;
    stopVoice();
    set(continueTurn(runRef.current));
  }, [set]);

  const hearConcept = useCallback(() => {
    if (!ap) return;
    const text =
      run.phase === "feedback"
        ? ap.prompt.explanation
        : `${ap.prompt.situation} ${ap.prompt.prompt}`;
    void sayAloud(text, { slow: p.plan.band <= 1 });
  }, [ap, run.phase, p.plan.band]);

  // Keyboard shortcuts for teacher & classroom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.target as HTMLElement | null)?.tagName === "INPUT" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "p") {
        setPaused((v) => !v);
        return;
      }
      if (k === "m") {
        setSound(audioRef.current?.cycle() ?? "all");
        return;
      }
      if (paused) return;
      const ph = runRef.current.phase;
      if (ph === "ask") return; // QuestionGate owns keys while open
      if (ph === "ready" && (k === " " || k === "enter")) {
        e.preventDefault();
        go();
      } else if (ph === "concept") {
        if (k === "1") pickOption(0);
        else if (k === "2") pickOption(1);
        else if (k === "3") pickOption(2);
        else if (k === "h") hearConcept();
      } else if ((ph === "feedback" || ph === "held") && (k === " " || k === "enter" || k === "arrowright")) {
        e.preventDefault();
        nextStep();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, go, pickOption, nextStep, hearConcept]);

  const rootStyle = useMemo(
    () =>
      ({
        ["--cg-accent" as string]: spec.palette.accent,
        ["--cg-secondary" as string]: spec.palette.secondary,
        ["--cg-sun" as string]: spec.palette.sun,
      }) as CSSProperties,
    [spec],
  );

  const resonancePct = Math.round(run.resonance * 100);
  const stars = run.resonance >= 0.9 ? 3 : run.resonance >= 0.55 ? 2 : run.breakthroughs > 0 ? 1 : 0;

  return (
    <div
      className="hb-root cg-root"
      style={rootStyle}
      role="application"
      aria-label={spec.name}
      data-game={spec.id}
      data-phase={run.phase}
      data-solo={solo ? "true" : "false"}
    >
      <canvas ref={canvasRef} className="cg-canvas" />
      <div className="cg-vignette" aria-hidden="true" />

      {/* Top Cinematic HUD Bar */}
      <header className="cg-topbar">
        <div className="cg-brand">
          <span className="cg-bloom-pill">{spec.bloomVerb} · {spec.skillLabel}</span>
          <h1>{spec.name}</h1>
        </div>

        <div className="cg-resonance" aria-label={`World resonance ${resonancePct} percent`}>
          <div className="cg-res-head">
            <span>{solo ? "World Power" : "Class World Power"}</span>
            <b>{resonancePct}% · {run.asked} / {run.total}</b>
          </div>
          <div className="cg-res-track">
            <div className="cg-res-fill" style={{ width: `${resonancePct}%` }} />
          </div>
        </div>

        <div className="cg-tools">
          <button
            type="button"
            className="hb-tool"
            onClick={() => setSound(audioRef.current?.cycle() ?? "all")}
            aria-label="Toggle sound"
          >
            Sound: {sound}
          </button>
          <button type="button" className="hb-tool" onClick={() => setPaused((v) => !v)}>
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="hb-tool" onClick={p.onClose}>
            Leave
          </button>
        </div>
      </header>

      {/* Crew Score Strip (Bottom Left) */}
      {!solo && run.phase !== "podium" && (
        <div className="cg-crews" aria-label="Crews">
          {run.crews.map((c) => {
            const active = t?.crew === c.id && run.phase !== "ready";
            return (
              <div
                key={c.id}
                className="hb-glass cg-crew"
                style={tint(c.colour)}
                data-active={active ? "true" : "false"}
              >
                <span className="cg-crew-name">{c.name}</span>
                <b className="hb-d cg-crew-gems">
                  <span className="cg-gem-ic"><Gem colour={c.colour} /></span>
                  {c.gems}
                </b>
              </div>
            );
          })}
        </div>
      )}

      {/* Stage 0, 2, 3: Non-transformed flex stage so Framer Motion animations never break vertical centering */}
      {(run.phase === "ready" || run.phase === "concept" || run.phase === "feedback" || run.phase === "held") && (
        <div className="cg-stage" data-center={run.phase === "ready" ? "true" : "false"}>
          <AnimatePresence mode="wait">
            {run.phase === "ready" && (
              <motion.section
                key="intro"
                initial={still ? false : { opacity: 0, y: 20, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={still ? undefined : { opacity: 0, y: -12 }}
                transition={soft}
                className="hb-glass cg-panel cg-intro"
              >
                <p className="cg-kicker">{spec.tagline}</p>
                <h2 className="hb-d cg-title">{spec.name}</h2>
                <p className="cg-desc">{spec.about}</p>
                <div className="cg-meta-row">
                  <span><b>Thinking skill:</b> {spec.skillLabel} ({spec.bloomVerb})</span>
                  <span><b>Set:</b> {p.title} ({run.total} turns)</span>
                </div>
                {solo ? (
                  <div className="cg-solo-player">
                    <GameAvatar
                      name={named ? me : "You"}
                      avatarUrl={p.players[0]?.avatarUrl ?? null}
                      colour={run.crews[0]?.colour}
                      className="hb-face hb-face-sm"
                    />
                    <span>{named ? `${me} · Solo Mission` : "Solo Mission"}</span>
                  </div>
                ) : (
                  <div className="cg-intro-crews">
                    {run.crews.map((c) => (
                      <div key={c.id} className="cg-intro-crew" style={tint(c.colour)}>
                        <span className="hb-d">{c.name}</span>
                        <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={5} />
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" className="hb-d hb-go cg-go" onClick={go} autoFocus>
                  START MISSION
                </button>
                {keys(<>Teacher: <kbd>Space</kbd> start · <kbd>P</kbd> pause · <kbd>M</kbd> sound</>)}
              </motion.section>
            )}

            {run.phase === "concept" && ap && crew && (
              <motion.section
                key={`concept-${ap.prompt.id}`}
                initial={still ? false : { opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={still ? undefined : { opacity: 0, x: -18 }}
                transition={soft}
                className="hb-glass cg-panel cg-concept"
                style={tint(crew.colour)}
              >
                <div className="cg-panel-head">
                  <div>
                    <p className="cg-kicker">
                      {solo ? spec.actionTitle : `${crew.name} · ${spec.actionTitle}`}
                    </p>
                    <h2 className="hb-d cg-sub">{ap.prompt.prompt}</h2>
                  </div>
                  <button type="button" className="hb-tool cg-hear" onClick={hearConcept} aria-label="Hear challenge">
                    <Volume2 className="h-5 w-5" aria-hidden="true" /> Hear it
                  </button>
                </div>

                <div className="cg-situation">{ap.prompt.situation}</div>

                <div className="cg-options" role="group" aria-label="Conceptual choices">
                  {ap.prompt.options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      className="cg-opt"
                      onClick={() => pickOption(idx as 0 | 1 | 2)}
                    >
                      <span className="hb-d cg-opt-num">{idx + 1}</span>
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>

                <div className="cg-frame-box">
                  <small>Explain your thinking aloud</small>
                  <span>{ap.prompt.speakFrame}</span>
                </div>
                {keys(<>Teacher: <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> pick choice · <kbd>H</kbd> hear aloud</>)}
              </motion.section>
            )}

            {(run.phase === "feedback" || run.phase === "held") && (
              <motion.section
                key={`fb-${run.asked}-${run.phase}`}
                initial={still ? false : { opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={still ? undefined : { opacity: 0 }}
                transition={reward}
                className="hb-glass cg-panel cg-feedback"
              >
                {run.phase === "feedback" && ap ? (
                  <>
                    <p className="cg-kicker">
                      {ap.ok ? `${spec.successVerb} (+${ap.bonusGems} bonus gems)` : "Deep Concept Check"}
                    </p>
                    <h2 className="hb-d cg-sub">
                      {ap.ok ? "Sharp conceptual thinking!" : "Here is the strongest link:"}
                    </h2>
                    <div className="cg-best-ans">{ap.prompt.options[ap.prompt.correctIndex]}</div>
                    <p className="cg-explain">{ap.prompt.explanation}</p>
                    <div className="cg-frame-box">
                      <small>Say the reason together</small>
                      <span>{ap.prompt.speakFrame}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="cg-kicker">The monument waits for the next spark</p>
                    <h2 className="hb-d cg-sub">That question will return soon!</h2>
                    <p className="cg-explain">
                      Remember the explanation you just saw — answering it next time will unlock the next conceptual breakthrough.
                    </p>
                  </>
                )}

                <button type="button" className="hb-d hb-go cg-go" onClick={nextStep} autoFocus>
                  {run.asked >= run.total ? "SEE FINAL RESULTS" : "NEXT TURN"}
                </button>
                {keys(<>Teacher: <kbd>Space</kbd> next turn</>)}
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Stage 1: Shared QuestionGate (100% consistent accuracy, hints, trap explanations, GateLog) */}
      {run.phase === "ask" && t && crew && rider && (
        <QuestionGate
          key={`${t.q.id}-${run.asked}`}
          q={t.q}
          set={run.questions}
          plan={run.plan}
          answers={p.answers}
          ear={p.ear}
          paused={paused}
          who={{
            id: solo ? p.players[0]?.id : rider.id,
            name: solo ? (named ? me : "Player") : rider.name,
            avatarUrl: solo ? (p.players[0]?.avatarUrl ?? null) : lookupPlayerAvatar(p.players, rider),
            group: solo ? spec.name : crew.name,
            colour: crew.colour,
          }}
          label={`${spec.name} · turn ${run.asked} of ${run.total}`}
          words={{
            right: "UNLOCKED!",
            together: "TOGETHER!",
            missed: "HOLD STEADY",
            missedNote: "Listen to the explanation — this question returns soon.",
            say: "say it to power the scene",
          }}
          fx={{
            duck: (on) => audioRef.current?.duck(on),
            hush: (on) => audioRef.current?.hush(on),
            tick: () => audioRef.current?.tick(),
            tap: () => audioRef.current?.tap(),
          }}
          onAnswer={onAnswer}
          onDone={onGateDone}
        />
      )}

      {/* Stage 4: Final Podium */}
      {run.phase === "podium" && (() => {
        const sum = summary(run);
        return (
          <div className="cg-podium">
            <p className="cg-kicker">{spec.name} · {spec.skillLabel}</p>
            <h2 className="hb-d cg-podium-title">
              {stars >= 3 ? "WORLD AWAKENED!" : stars >= 2 ? "BRIGHT HORIZON!" : "MISSION COMPLETE"}
            </h2>
            <p className="cg-podium-sub">
              {sum.right} of {sum.asked} right first time · {sum.breakthroughs} conceptual breakthroughs · {sum.resonance}% world power
            </p>
            <div className="cg-ranks">
              {standings(run).map(({ crew: c, place }, idx) => (
                <motion.div
                  key={c.id}
                  initial={still ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                  className="hb-glass cg-rank"
                  style={tint(c.colour)}
                >
                  <small>{solo ? "Your gems" : place === 1 ? "Top thinkers" : `Place ${place}`}</small>
                  <h3 className="hb-d">{solo ? (named ? me : "Player") : c.name}</h3>
                  <div className="hb-d cg-rank-gems">
                    <span className="cg-gem-ic"><Gem colour={c.colour} /></span>
                    {c.gems}
                  </div>
                  <p className="cg-rank-note">{c.breakthroughs} conceptual links solved</p>
                </motion.div>
              ))}
            </div>
            <div className="hb-keys" role="status">
              {saved === "saving"
                ? "Saving the game..."
                : saved === "saved"
                  ? solo
                    ? "Saved. Your teacher can see that you played."
                    : "Saved for this class."
                  : saved}
            </div>
            <button type="button" className="hb-d hb-go cg-go" onClick={p.onClose} autoFocus>
              CLOSE
            </button>
          </div>
        );
      })()}

      {/* Pause Modal */}
      {paused && (
        <div className="cg-pause">
          <h2 className="hb-d cg-podium-title">Paused</h2>
          <button type="button" className="hb-d hb-go cg-go" onClick={() => setPaused(false)} autoFocus>
            RESUME
          </button>
          <button type="button" className="hb-tool" onClick={p.onClose}>
            Leave the game
          </button>
          {!solo && <div className="hb-keys">Teacher: <kbd>P</kbd> resume</div>}
        </div>
      )}
    </div>
  );
}

/** Lightweight factory so each `<id>.mode.ts` lazy-loads its exact Conceptual Game cleanly. */
export function makeConceptScreen(gameId: ConceptGameId) {
  return function BoundConceptGame(props: ModeProps) {
    return <ConceptGame {...props} gameId={gameId} />;
  };
}
