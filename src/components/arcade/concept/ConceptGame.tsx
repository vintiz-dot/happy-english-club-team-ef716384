/**
 * Handcrafted Storybook & Diorama Screen for HEC's 10 Conceptual Thinking Games.
 *
 * Every turn pairs:
 *   1. Standard language accuracy through the arcade's shared <QuestionGate> (think time,
 *      retry hints, trap explanations, ages 4-6 tap/say floor, GateLog spaced return).
 *   2. A bespoke interactive tabletop/diorama Conceptual Thinking Board (<ConceptBoard>)
 *      with A / B / C tactile & spoken letter selection (`p.ear` + `spokenMcqLetterIndex`),
 *      woven to the active turn's question and driving real-time 3D monument breakthroughs.
 *
 * Works on both the class projector screen and solo Home Missions (`plan.solo`). Zero emoji.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2 } from "lucide-react";
import { PipImage } from "@/components/fx/PipImage";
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
import { CONCEPT_MECHANICS, linkConceptToQuestion } from "@/lib/arcade/conceptMechanics";
import {
  arcadeMcqHearPlan,
  createSpokenMcqChoiceGate,
  spokenMcqLetterIndex,
  type SpokenMcqChoiceGate,
} from "@/lib/arcade/judge";
import type { Question } from "@/lib/arcade/types";
import type { Ear } from "@/lib/speakGames/listen";
import { prefetchGameSpeech, sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "../GameAvatar";
import { Gem, JuicyStamp, MicDot, tint } from "../HudBits";
import type { ModeProps, ModeSummary } from "../modes/mode";
import { QuestionGate, type GateResult } from "../QuestionGate";
import { HushAudio, type SoundMode } from "../world/audio";
import { CONCEPT_LETTERS, ConceptBoard, type OptionSlot } from "./ConceptBoards";
import { NeonWorld3D } from "./NeonWorld3D";
import "../hush.css";
import "./concept.css";

interface ConceptScreenProps extends ModeProps {
  gameId: ConceptGameId;
}

const isUsableEar = (ear: Ear | null): ear is Ear => !!ear && ear.name !== "none";

export function ConceptGame(p: ConceptScreenProps) {
  const spec = CONCEPT_GAMES[p.gameId];
  const mechanic = CONCEPT_MECHANICS[p.gameId];
  const still = useMotionLevel() !== "full";
  const solo = !!p.plan.solo;
  const micOn = isUsableEar(p.ear);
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
  const [liveHeard, setLiveHeard] = useState("");
  const [voiceHeardIdx, setVoiceHeardIdx] = useState<number | null>(null);
  const [voiceNote, setVoiceNote] = useState("");
  const [listening, setListening] = useState(false);
  const [hearNonce, setHearNonce] = useState(0);
  const conceptChoiceGateRef = useRef<{ key: string; gate: SpokenMcqChoiceGate } | null>(null);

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
    (idx: OptionSlot) => {
      if (runRef.current.phase !== "concept") return;
      stopVoice();
      setListening(false);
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
    if (runRef.current.phase === "concept") {
      // Restart the TTS -> mic sequence cleanly so the microphone never hears its own read-aloud.
      setHearNonce((n) => n + 1);
      return;
    }
    if (runRef.current.phase === "feedback") {
      void sayAloud(ap.prompt.explanation, { slow: p.plan.band <= 1 });
    }
  }, [ap, p.plan.band]);

  // Stage 2 & Stage 3 studio TTS + Stage 2 Voice Letter/Option Selection (waits for TTS before opening mic)
  useEffect(() => {
    if (paused) {
      setListening(false);
      return;
    }
    const ac = new AbortController();
    const { signal } = ac;

    if (run.phase === "concept" && ap) {
      const promptSnap = ap.prompt;
      const ear = p.ear;
      setLiveHeard("");
      setVoiceHeardIdx(null);
      setVoiceNote("");
      setListening(false);
      prefetchGameSpeech([promptSnap.explanation, ...promptSnap.options]);

      void (async () => {
        audioRef.current?.duck(true);
        await sayAloud(`${promptSnap.situation} ${promptSnap.prompt}`, {
          slow: p.plan.band <= 1,
          signal,
        });
        audioRef.current?.duck(false);
        if (signal.aborted || !isUsableEar(ear)) return;

        const conceptQ: Question = {
          id: promptSnap.id,
          q: promptSnap.prompt,
          type: "choose",
          answer: promptSnap.options[promptSnap.correctIndex],
          accept: [],
          options: [...promptSnap.options],
          explain: promptSnap.explanation,
          picture: "",
          level: p.plan.band >= 2 ? 2 : 1,
          seconds: null,
          keywords: [],
          by: "tap",
        };
        const hp = arcadeMcqHearPlan(conceptQ, p.plan, promptSnap.options);
        const phrases = hp.phrases;
        const gateKey = `${run.turn}:${promptSnap.id}`;
        if (!conceptChoiceGateRef.current || conceptChoiceGateRef.current.key !== gateKey) {
          conceptChoiceGateRef.current = { key: gateKey, gate: createSpokenMcqChoiceGate() };
        }
        const choiceGate = conceptChoiceGateRef.current.gate;
        if (choiceGate.lockedVerdict && !choiceGate.lockedVerdict.ok) {
          const prevIdx =
            choiceGate.lockedVerdict.letterIndex ??
            (choiceGate.lockedVerdict.picked ? promptSnap.options.indexOf(choiceGate.lockedVerdict.picked) : -1);
          if (prevIdx >= 0 && prevIdx <= 2) {
            setVoiceHeardIdx(prevIdx);
            const L = CONCEPT_LETTERS[prevIdx as OptionSlot];
            setVoiceNote(`Heard ${L} — one spoken choice per question; tap an option to choose`);
          }
          return;
        }

        const checkVoice = (text: string, isPartial = false) =>
          choiceGate.hear(conceptQ, promptSnap.options, { text }, p.plan, [], { partial: isPartial });
        const isCorrectVoice = (text: string, isPartial = false): boolean => checkVoice(text, isPartial).ok;

        const since = Date.now();
        let tries = 0;
        setListening(true);
        audioRef.current?.duck(true);
        while (!signal.aborted) {
          const got = await ear.hear({
            kind: "name",
            say: null,
            phrases,
            scripted: false,
            seconds: 14,
            onPartial: (text) => {
              if (signal.aborted) return;
              setLiveHeard(text);
              const pv = checkVoice(text, true);
              if (pv.letterIndex != null && pv.letterIndex <= 2) setVoiceHeardIdx(pv.letterIndex);
            },
            enough: (text, isPartial) => {
              if (isCorrectVoice(text, isPartial)) return true;
              if (!isPartial) {
                checkVoice(text, false);
                return choiceGate.lockedVerdict !== null;
              }
              return false;
            },
            signal,
          });
          if (signal.aborted) break;
          const v = checkVoice(got.text, false);
          if (v.ok) {
            audioRef.current?.tap();
            setListening(false);
            audioRef.current?.duck(false);
            pickOption(promptSnap.correctIndex);
            return;
          }
          // HEC mic safety rule: never auto-penalize background noise; allow only one spoken choice per question.
          if (got.text.trim()) {
            tries += 1;
            setLiveHeard(got.text);
            if (!v.ok && v.picked) {
              const idx = v.letterIndex ?? promptSnap.options.indexOf(v.picked);
              if (idx >= 0 && idx <= 2) {
                setVoiceHeardIdx(idx);
                const L = CONCEPT_LETTERS[idx as OptionSlot];
                setVoiceNote(`Heard ${L} — one spoken choice per question; tap an option to choose`);
              }
              break;
            }
          }
          if (tries >= 6 || Date.now() - since > 35_000) break;
        }
        if (!signal.aborted) {
          setListening(false);
          audioRef.current?.duck(false);
        }
      })();
    } else if (run.phase === "feedback" && ap) {
      setVoiceHeardIdx(null);
      setVoiceNote("");
      setListening(false);
      void (async () => {
        audioRef.current?.duck(true);
        await sayAloud(ap.prompt.explanation, { slow: p.plan.band <= 1, signal });
        audioRef.current?.duck(false);
      })();
    } else {
      setVoiceHeardIdx(null);
      setVoiceNote("");
      setListening(false);
    }

    return () => {
      ac.abort();
      setListening(false);
      stopVoice();
      audioRef.current?.duck(false);
    };
  }, [run.phase, ap?.prompt.id, paused, p.plan, p.ear, hearNonce, pickOption]);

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

  // Keyboard shortcuts for teacher & classroom (A/B/C and 1/2/3 on Stage 2)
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
        if (k === "a" || k === "1") pickOption(0);
        else if (k === "b" || k === "2") pickOption(1);
        else if (k === "c" || k === "3") pickOption(2);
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

  const activePlayerName = solo ? (named ? me : "Player") : (rider?.name ?? crew?.name ?? "Player");
  const activePlayerAvatar = solo
    ? (p.players[0]?.avatarUrl ?? null)
    : rider
      ? lookupPlayerAvatar(p.players, rider)
      : null;

  const voicePickedIdx =
    run.phase === "concept" && ap && liveHeard ? spokenMcqLetterIndex(ap.prompt.options, liveHeard) : null;
  const activeVoiceIdx = voiceHeardIdx ?? voicePickedIdx;
  const bridgeLine = ap ? linkConceptToQuestion(ap.prompt, t?.q.q) : "";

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

      {/* Top Storybook HUD Bar */}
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

      {/* Crew Score Strip (Bottom Left — class mode only) */}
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
                <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={4} />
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
                <span className="cg-artifact-banner">{mechanic.artifactName} · {mechanic.stepBadge}</span>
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
                      name={named ? me : "Player"}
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
                <div className="cg-turn-bar">
                  <div className="cg-turn-who">
                    <GameAvatar
                      name={activePlayerName}
                      avatarUrl={activePlayerAvatar}
                      colour={crew.colour}
                      className="hb-face hb-face-sm"
                    />
                    <div className="cg-turn-identity">
                      <div className="cg-turn-name">{activePlayerName}</div>
                      <span className="cg-turn-crew">
                        {solo ? `Solo Mission · ${mechanic.stepBadge}` : `${crew.name} · ${mechanic.stepBadge}`}
                      </span>
                    </div>
                  </div>
                  <button type="button" className="hb-tool cg-hear" onClick={hearConcept} aria-label="Hear challenge">
                    <Volume2 className="h-4 w-4" aria-hidden="true" /> Hear it
                  </button>
                </div>

                {bridgeLine && <div className="cg-question-link">{bridgeLine}</div>}

                <div className="cg-situation-box">
                  <p className="cg-kicker">{spec.actionTitle}</p>
                  <div className="cg-situation">{ap.prompt.situation}</div>
                  <h2 className="hb-d cg-sub">{ap.prompt.prompt}</h2>
                </div>

                <ConceptBoard
                  gameId={spec.id}
                  prompt={ap.prompt}
                  mechanic={mechanic}
                  voiceIndex={activeVoiceIdx}
                  onPick={pickOption}
                  disabled={paused}
                />

                {micOn && (
                  <div className="cg-voice-strip">
                    <div className="cg-voice-left">
                      <MicDot off={!listening} />
                      <span className="cg-voice-status">
                        {voiceNote || (listening ? "Voice on · say A, B, or C (or tap)" : "Listening after read-aloud")}
                      </span>
                    </div>
                    <div className="cg-heard" aria-live="polite">
                      {liveHeard
                        ? activeVoiceIdx != null && activeVoiceIdx <= 2
                          ? `“${liveHeard}” → ${CONCEPT_LETTERS[activeVoiceIdx as OptionSlot]}`
                          : `“${liveHeard}”`
                        : ""}
                    </div>
                  </div>
                )}

                <div className="cg-frame-box">
                  <small>Explain your thinking aloud</small>
                  <span>{ap.prompt.speakFrame}</span>
                </div>
                {keys(<>Teacher: <kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd> or <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> pick choice · <kbd>H</kbd> hear aloud</>)}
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
                    <div className="cg-feedback-hero">
                      <PipImage
                        pose={ap.ok ? "celebrating" : "encouraging"}
                        size={68}
                        cheer={Boolean(ap.ok)}
                        still
                      />
                      <div>
                        <JuicyStamp word={ap.ok ? "BREAKTHROUGH!" : "DEEP LINK"} ok={Boolean(ap.ok)} />
                        <p className="cg-kicker">
                          {ap.ok ? `${spec.successVerb} (+${ap.bonusGems} bonus gems)` : "Deep Concept Check"}
                        </p>
                        <h2 className="hb-d cg-sub">
                          {ap.ok ? "Sharp conceptual thinking!" : "Here is the strongest link:"}
                        </h2>
                      </div>
                    </div>
                    <div className="cg-best-ans">
                      {CONCEPT_LETTERS[ap.prompt.correctIndex]} · {ap.prompt.options[ap.prompt.correctIndex]}
                    </div>
                    <p className="cg-explain">{ap.prompt.explanation}</p>
                    <div className="cg-frame-box">
                      <small>{solo ? "Say the reason aloud" : "Say the reason together"}</small>
                      <span>{ap.prompt.speakFrame}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="cg-feedback-hero">
                      <PipImage pose="encouraging" size={68} still />
                      <div>
                        <JuicyStamp word="HOLD STEADY" ok={false} />
                        <p className="cg-kicker">The mechanism waits for the next spark</p>
                        <h2 className="hb-d cg-sub">That question will return soon!</h2>
                      </div>
                    </div>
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
                  {solo ? (
                    <GameAvatar
                      name={named ? me : "Player"}
                      avatarUrl={p.players[0]?.avatarUrl ?? null}
                      colour={c.colour}
                      className="hb-face"
                    />
                  ) : (
                    <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={6} />
                  )}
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
