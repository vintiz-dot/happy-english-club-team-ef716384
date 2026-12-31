/**
 * The question card every game of the arcade shows (owner, 11 Dec 2026: one bank of the teacher's questions,
 * played in every mode). It asks one question in the way chosen for it (say, tap, type, build), runs the think
 * time, the clock and the listening, and then shows the answer with the teacher's explanation. It does not decide
 * what a miss leads to or what an answer is worth: it reports each answer (`onAnswer`) and the game's rules
 * (ask.ts, and the mode's own) say what comes next. A mode with no rules of its own mounts QuestionGate.tsx.
 *
 * What this card must always do (the evidence report's rules, named in levels.ts):
 *   - the TEACHER is the last judge: Space = right, X = not yet, at every question and for every way of answering.
 *     The microphone only ever says "right" by itself; it never marks a child wrong (no red cross): when it does
 *     not hear the answer it shows what it heard and waits for the teacher;
 *   - think time before answers open, and no countdown where the class's plan has none;
 *   - after EVERY question the right answer is shown and said, with the teacher's explanation.
 *
 * Nothing is recorded: the microphone's sound goes to the speech engine the speaking games already use
 * (src/lib/speakGames/listen.ts) and only its words come back.
 *
 * ALONE AT HOME (plan.solo, a mission): there is no teacher, so the teacher's keys and buttons are gone and the
 * game is the only judge. It is asked only what it can check (ask.ts soloWay). The microphone still never marks a
 * child wrong: when it does not catch the answer it reports "unheard", and the rules bring the same question back
 * to tap or build. "I don't know" is an honest miss that leads to the hint, never a skip.
 */
import { useEffect, useRef, useState } from "react";
import { PipImage } from "@/components/fx/PipImage";
import type { Answer, Ask } from "@/lib/arcade/ask";
import {
  arcadeHearPlan,
  arcadeMcqHearPlan,
  createSpokenMcqChoiceGate,
  judgeBuilt,
  judgeSaid,
  judgeSpokenMcq,
  judgeTap,
  judgeTyped,
  spokenMcqLetterIndex,
  type ArcadeHearPlan,
  type SpokenMcqChoiceGate,
} from "@/lib/arcade/judge";
import type { Plan } from "@/lib/arcade/levels";
import { rightOption } from "@/lib/arcade/sheet";
import type { Question } from "@/lib/arcade/types";
import { spokenWords } from "@/lib/speakGames/hear";
import type { Ear } from "@/lib/speakGames/listen";
import { prefetchGameSpeech, sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { optionPhotoUrl, optionsReadAloudScript, SIMULTANEOUS_MODES } from "@/lib/arcade/phase2";
import { useArcadeSession, type VoiceTurnReport } from "./GateLog";
import { GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Clock, JuicyStamp, MicDot, Wave, tint } from "./HudBits";
import { WeatherCardAccent } from "@/components/fx/WeatherAtmosphere";
import "./hush.css";

/** What the card tells the world and the sound around it; a mode wires only what it has. */
export interface AskFx {
  /** how loud the voice is right now, 0-1 */
  voice?: (level: number) => void;
  /** how much of the answer is in, 0-1 */
  charge?: (p: number) => void;
  /** a tap, a tile placed, a key typed */
  pulse?: () => void;
  /** the question is open: the music goes quiet behind it */
  hush?: (on: boolean) => void;
  /** a voice is speaking or being listened to: the music ducks */
  duck?: (on: boolean) => void;
  tick?: () => void;
  tap?: () => void;
}

export interface QuestionPanelProps {
  ask: Ask;
  /** "ask" while the question is open, "echo" for the answer and its explanation */
  phase: "ask" | "echo";
  /** changes whenever a new question (not a new try) begins */
  askKey: string;
  /** the result shown on the echo card */
  echo?: { ok: boolean; together?: boolean; headline: string; note?: string } | null;
  who: { id?: string; name: string; group: string; colour: string; avatarUrl?: string | null };
  /** "Gate 3", "Hit the Hush", "Wave 2" */
  label: string;
  /** the words beside the label for a spoken answer; Crew Run's gate says "say it to break it" */
  sayLabel?: string;
  plan: Plan;
  /** a microphone opened on the teacher's tap, or null */
  ear: Ear | null;
  paused?: boolean;
  shake?: boolean;
  fx?: AskFx;
  onAnswer: (a: Answer) => void;
  onSkip: () => void;
  onNext: () => void;
}

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

/** The answer as the class should see it: a Choose with a gap is shown as the whole sentence. */
export function shownAnswer(q: Question): string {
  if (q.type === "choose") {
    const right = rightOption(q) ?? q.answer;
    return /_{2,}/.test(q.q) && spokenWords(q.answer).length < 3 ? q.q.replace(/_{2,}/g, right) : q.answer || right;
  }
  return q.answer;
}

/** A typed ear (the tests' stand-in for a microphone) counts as one; "none" is the teacher judging alone. */
export const usable = (ear: Ear | null): ear is Ear => !!ear && ear.name !== "none";

const LETTERS = ["A", "B", "C", "D"];

export function QuestionPanel(p: QuestionPanelProps) {
  const { ask: t, plan, fx } = p;
  const paused = !!p.paused;
  const solo = !!plan.solo;
  const micOn = usable(p.ear);
  const session = useArcadeSession();
  const simMode = !solo && session?.simultaneous && session.simultaneous !== "off" ? session.simultaneous : "off";
  const simInfo = SIMULTANEOUS_MODES[simMode];
  const coopNow = !solo && !!session?.cooperativeNow;
  const youngOpts = plan.band === 0 && t.way.by === "tap" && !!t.way.options?.length;
  const waveRef = useRef<HTMLDivElement | null>(null);
  const live = useRef(p);
  live.current = p;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const voiceRef = useRef<{
    hp: ArcadeHearPlan;
    together: boolean;
    tryNo: number;
    qType: string;
    startedAt: number;
    utterances: number;
    heardWords: number;
    lastWhy: string;
    lastError: string | null;
    reported: boolean;
  } | null>(null);

  const reportVoice = (outcome: VoiceTurnReport["outcome"]) => {
    const v = voiceRef.current;
    if (!v || v.reported) return;
    v.reported = true;
    sessionRef.current?.onVoiceTurn?.({
      qType: v.qType,
      kind: v.hp.kind,
      scripted: v.hp.scripted,
      together: v.together,
      tryNo: v.tryNo,
      matched: outcome === "matched",
      outcome,
      why: v.lastWhy,
      utterances: v.utterances,
      heardWords: v.heardWords,
      ms: Date.now() - v.startedAt,
      ...(v.lastError ? { error: v.lastError } : {}),
    });
  };

  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinkLeft, setThinkLeft] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [heard, setHeard] = useState("");
  const [voicePickIdx, setVoicePickIdx] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [typed, setTyped] = useState("");
  const [placed, setPlaced] = useState<number[]>([]);
  const [simReadyCrews, setSimReadyCrews] = useState<number[]>([]);
  const mcqChoiceGateRef = useRef<{ askKey: string; gate: SpokenMcqChoiceGate } | null>(null);

  useEffect(() => {
    setSimReadyCrews([]);
  }, [p.askKey, t.q.id, t.tryNo]);

  const submit = (a: Answer) => {
    if (a.teacher) reportVoice(a.ok ? "teacher_right" : "teacher_miss");
    stopVoice();
    live.current.onAnswer(a);
  };

  // the voice on screen: rings in the world and the wave in the panel
  useEffect(() => {
    if (!micOn || !listening) { fx?.voice?.(0); return; }
    const id = setInterval(() => {
      const level = Math.min(1, (live.current.ear?.level() ?? 0) * 2.4);
      live.current.fx?.voice?.(level);
      const bars = waveRef.current?.children;
      if (bars) for (let i = 0; i < bars.length; i++) {
        const sy = 0.08 + level * (0.4 + 0.52 * Math.abs(Math.sin(i * 1.7 + performance.now() / 130)));
        (bars[i] as HTMLElement).style.transform = `scaleY(${sy.toFixed(3)})`;
      }
    }, 70);
    return () => { clearInterval(id); live.current.fx?.voice?.(0); };
  }, [micOn, listening]); // eslint-disable-line react-hooks/exhaustive-deps

  // a try: read, think, open, listen
  useEffect(() => {
    if (p.phase !== "ask" || paused) return;
    const ac = new AbortController();
    const { signal } = ac;
    const q = t.q;
    const ear = p.ear;
    setOpen(false); setListening(false); setHeard(""); setVoicePickIdx(null); setTyped(""); setPlaced([]); setTimeLeft(null);
    voiceRef.current = null;
    setNote(t.together ? "" : t.tryNo > 1 ? t.note ?? "Not yet. One more try!" : "");
    fx?.hush?.(true);
    let clock: ReturnType<typeof setInterval> | null = null;

    const listen = async (
      hp: ArcadeHearPlan,
      seconds: number,
      accept: (text: string, isPartial?: boolean) => boolean,
      onMatch: () => void,
      opts?: { tapAlso?: boolean; mcqOptions?: readonly string[]; mcqGate?: SpokenMcqChoiceGate },
    ) => {
      if (!usable(ear)) return;
      const since = Date.now();
      let tries = 0;
      const tapAlso = !!opts?.tapAlso;
      const mcqOpts = opts?.mcqOptions;
      const mcqGate = opts?.mcqGate;
      const isSolo = !!live.current.plan.solo && !t.together;
      const maxTries = isSolo ? (tapAlso ? 4 : 2) : 6;
      const maxListenMs = isSolo ? 25000 : t.seconds != null ? t.seconds * 1000 : 35000;
      voiceRef.current = {
        hp,
        together: t.together,
        tryNo: t.tryNo,
        qType: q.type,
        startedAt: since,
        utterances: 0,
        heardWords: 0,
        lastWhy: "silent",
        lastError: null,
        reported: false,
      };
      setListening(true);
      fx?.duck?.(true);
      while (!signal.aborted) {
        const got = await ear.hear({
          kind: hp.kind, say: hp.say, phrases: hp.phrases, scripted: hp.scripted, seconds,
          onPartial: (text) => {
            setHeard(text);
            const mcqV = mcqOpts
              ? (mcqGate
                ? mcqGate.hear(q, mcqOpts, { text }, plan, t.struck, { partial: true })
                : judgeSpokenMcq(q, mcqOpts, { text }, plan, t.struck, { partial: true }))
              : null;
            const v = mcqV ?? judgeSaid(q, { text }, plan);
            if (mcqV?.letterIndex != null) setVoicePickIdx(mcqV.letterIndex);
            fx?.charge?.(
              v.ok
                ? 1
                : v.marks?.length
                  ? v.marks.filter((m) => m.heard).length / v.marks.length
                  : Math.min(0.8, spokenWords(text).length / 4),
            );
          },
          enough: (text, isPartial) => {
            if (accept(text, isPartial)) return true;
            if (!isPartial && mcqOpts && mcqGate) {
              mcqGate.hear(q, mcqOpts, { text }, plan, t.struck, { partial: false });
              return mcqGate.lockedVerdict !== null;
            }
            return false;
          },
          signal,
        });
        if (signal.aborted) break;
        const vState = voiceRef.current;
        if (vState) {
          vState.utterances += 1;
          const wordsNow = spokenWords(got.text).length;
          if (wordsNow > vState.heardWords) vState.heardWords = wordsNow;
          if (got.error) vState.lastError = got.error;
        }
        const mcqV = !t.together && mcqOpts
          ? (mcqGate
            ? mcqGate.hear(q, mcqOpts, got, plan, t.struck, { partial: false })
            : judgeSpokenMcq(q, mcqOpts, got, plan, t.struck, { partial: false }))
          : null;
        const v = t.together
          ? { ok: spokenWords(got.text).length > 0, why: spokenWords(got.text).length > 0 ? "ok" : "silent" }
          : (mcqV ?? judgeSaid(q, got, plan));
        if (vState) vState.lastWhy = got.error ? `error:${got.error}` : v.why;
        if (accept(got.text, false) || (hp.kind === "talk" && v.ok)) {
          reportVoice("matched");
          onMatch();
          break;
        }
        if (got.text.trim()) {
          tries++;
          setHeard(got.text);
          if (mcqOpts && mcqV && !mcqV.ok && mcqV.picked) {
            const idx = mcqV.letterIndex ?? mcqOpts.indexOf(mcqV.picked);
            if (idx >= 0) {
              setVoicePickIdx(idx);
              fx?.pulse?.();
              const L = LETTERS[idx] ?? "";
              setNote(
                isSolo
                  ? L
                    ? `Heard ${L} (“${mcqV.picked}”) — one spoken choice per question; tap an answer to continue.`
                    : `Heard “${mcqV.picked}” — one spoken choice per question; tap an answer to continue.`
                  : L
                    ? `Heard ${L} (“${mcqV.picked}”) — one spoken choice per question. (Teacher: tap ${L}, SPACE = right, X = not yet)`
                    : `Heard “${mcqV.picked}” — one spoken choice per question. (Teacher: SPACE = right, X = not yet)`,
              );
            }
            // One spoken choice per question: stop listening for further spoken guesses (B, C, D).
            if (isSolo && !tapAlso) {
              reportVoice("unheard");
              setListening(false);
              fx?.duck?.(false);
              submit({ ok: false, by: "say", unheard: true });
              return;
            }
            break;
          }
        }
        // the microphone never marks a child wrong: after two goes at home (or once a class turn settles) it steps back and the teacher decides
        // (alone at home it says so, and the rules bring the question back in a way the game can check)
        if (tries >= maxTries || hp.kind === "talk" || Date.now() - since > maxListenMs) {
          if (isSolo && !tapAlso) { reportVoice("unheard"); setListening(false); fx?.duck?.(false); submit({ ok: false, by: "say", unheard: true }); return; }
          if (!live.current.plan.solo) {
            setNote(tapAlso ? "Tap an answer, or Teacher decides: SPACE = right, X = not yet" : "Teacher decides: SPACE = right, X = not yet");
          }
          break;
        }
      }
      setListening(false);
      fx?.duck?.(false);
    };

    void (async () => {
      if (t.together) {
        setNote(plan.solo ? "Say it aloud!" : "Say it together!");
        fx?.duck?.(true);
        await sayAloud(q.answer || q.q, { slow: true, signal });
        fx?.duck?.(false);
        if (signal.aborted) return;
        setOpen(true);
        void listen(arcadeHearPlan(q, plan, true), 10, (text) => spokenWords(text).length > 0, () => submit({ ok: true }));
        return;
      }
      const thinkS = t.tryNo === 1 ? plan.think : 1;
      setThinkLeft(thinkS);
      const tick = setInterval(() => setThinkLeft((n) => Math.max(0, n - 1)), 1000);
      const read = plan.readAloud && t.tryNo === 1 && q.type !== "read" ? (async () => {
        fx?.duck?.(true);
        await sayAloud(q.type === "fix" ? `Fix it. ${q.q}` : q.q, { signal });
        // Phase 2 item 2.9: for ages 4–6 (band 0), read picture/tap options aloud automatically.
        if (plan.band === 0 && t.way.by === "tap" && t.way.options?.length && !signal.aborted) {
          await sayAloud(optionsReadAloudScript(t.way.options), { slow: true, signal });
        }
        fx?.duck?.(false);
      })() : Promise.resolve();
      // Warm answer, explanation & tap option audio in the background so studio TTS plays with zero delay.
      prefetchGameSpeech([shownAnswer(q), q.explain, q.trapWhy, ...(t.way.options ?? [])]);
      await Promise.all([read, wait(thinkS * 1000, signal)]);
      clearInterval(tick);
      if (signal.aborted) return;
      setThinkLeft(0);
      setOpen(true);
      const judged = !t.way.teacherOnly;
      if (t.seconds != null) {
        const ends = Date.now() + t.seconds * 1000;
        setTimeLeft(t.seconds);
        clock = setInterval(() => {
          const left = (ends - Date.now()) / 1000;
          setTimeLeft(Math.max(0, left));
          if (left <= 5 && left > 0 && Math.abs(left - Math.round(left)) < 0.13) fx?.tick?.();
          if (left <= 0) {
            if (clock) clearInterval(clock);
            // time is a miss only where the game itself can judge; a talk or an acted answer just ends
            // (alone at home a talk is ended by the listening itself, which runs for the same time)
            if (judged && q.type !== "talk") { reportVoice("time"); submit({ ok: false }); } else if (!plan.solo) setNote("Time! Teacher decides: SPACE = right, X = not yet");
          }
        }, 250);
      }
      const activeMcqOptions =
        t.way.by === "tap" && t.way.options?.length
          ? t.way.options
          : t.way.by === "say" && q.type === "choose" && q.options.length
            ? q.options
            : null;
      if (activeMcqOptions && (t.way.by === "tap" || judged)) {
        if (!mcqChoiceGateRef.current || mcqChoiceGateRef.current.askKey !== p.askKey) {
          mcqChoiceGateRef.current = { askKey: p.askKey, gate: createSpokenMcqChoiceGate() };
        }
        const mcqGate = mcqChoiceGateRef.current.gate;
        if (mcqGate.lockedVerdict && !mcqGate.lockedVerdict.ok) return;
        let voicePicked: string | undefined;
        const accept = (text: string, isPartial = false) => {
          const v = mcqGate.hear(q, activeMcqOptions, { text }, plan, t.struck, { partial: isPartial });
          if (v.ok) voicePicked = v.picked;
          return v.ok;
        };
        const hp = arcadeMcqHearPlan(q, plan, activeMcqOptions, t.struck);
        void listen(
          hp,
          Math.min(15, t.seconds ?? 14),
          accept,
          () => {
            fx?.tap?.();
            fx?.pulse?.();
            submit({ ok: true, by: "say", ...(voicePicked ? { picked: voicePicked } : {}) });
          },
          { tapAlso: t.way.by === "tap", mcqOptions: activeMcqOptions, mcqGate },
        );
      } else if (t.way.by === "say" && judged) {
        const accept = (text: string) => judgeSaid(q, { text }, plan).ok;
        const hp = arcadeHearPlan(q, plan, false);
        void listen(hp, q.type === "talk" ? t.seconds ?? plan.talkSeconds : Math.min(15, t.seconds ?? 14), accept, () => submit({ ok: true }));
      }
    })();

    return () => { ac.abort(); stopVoice(); if (clock) clearInterval(clock); fx?.duck?.(false); };
  }, [p.phase, p.askKey, t.q.id, t.tryNo, t.together, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the answer and its explanation, said aloud
  useEffect(() => {
    if (p.phase !== "echo" || paused) return;
    const ac = new AbortController();
    const q = t.q;
    const ans = shownAnswer(q);
    fx?.hush?.(false);
    void (async () => {
      await wait(p.echo?.ok ? 900 : 500, ac.signal);
      if (ac.signal.aborted) return;
      fx?.duck?.(true);
      if (ans && !p.echo?.together) await sayAloud(ans, { signal: ac.signal });
      if (plan.readAloud && q.explain && !ac.signal.aborted) await sayAloud(q.explain, { signal: ac.signal });
      fx?.duck?.(false);
    })();
    return () => { ac.abort(); stopVoice(); fx?.duck?.(false); };
  }, [p.phase, p.askKey, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ answering by hand

  const tap = (option: string) => {
    if (!open || t.struck.includes(option)) return;
    reportVoice("tap");
    fx?.tap?.(); fx?.pulse?.();
    submit({ ok: judgeTap(t.q, option).ok, picked: option });
  };
  const sendTyped = () => {
    if (!open || !typed.trim()) return;
    submit({ ok: judgeTyped(t.q, typed, plan).ok });
  };
  const tiles = t.way.tiles ?? [];
  const sendBuilt = () => {
    if (!open || placed.length !== tiles.length) return;
    submit({ ok: judgeBuilt(t.q, placed.map((i) => tiles[i])).ok });
  };
  const place = (i: number, before?: number) => {
    if (!open) return;
    fx?.tap?.(); fx?.pulse?.();
    setPlaced((cur) => {
      const rest = cur.filter((x) => x !== i);
      if (before === undefined) return cur.includes(i) ? rest : [...cur, i];
      const at = rest.indexOf(before);
      return at < 0 ? [...rest, i] : [...rest.slice(0, at), i, ...rest.slice(at)];
    });
    fx?.charge?.(Math.min(1, (placed.length + 1) / Math.max(1, tiles.length)));
  };

  // the teacher's keys, and the keys of each way of answering
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused) return;
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const space = k === " " || k === "enter";
      if (p.phase === "echo") {
        if (space || k === "arrowright") { e.preventDefault(); p.onNext(); }
        return;
      }
      if (space) e.preventDefault();
      if (solo) {
        // no teacher's keys at home: only the keys of the way of answering
        if (k === "enter" && t.way.by === "build") sendBuilt();
        else if (t.way.by === "tap" && t.way.options && !t.together) {
          const i = ["1", "2", "3", "4"].indexOf(k) >= 0 ? Number(k) - 1 : ["a", "b", "c", "d"].indexOf(k);
          if (i >= 0 && i < t.way.options.length) tap(t.way.options[i]);
        }
        return;
      }
      if (k === " ") submit({ ok: true, teacher: true });
      else if (k === "x") submit({ ok: false, teacher: true });
      else if (k === "s") { reportVoice("skipped"); stopVoice(); p.onSkip(); }
      else if (k === "enter" && t.way.by === "build") sendBuilt();
      else if (t.way.by === "tap" && t.way.options && !t.together) {
        const i = ["1", "2", "3", "4"].indexOf(k) >= 0 ? Number(k) - 1 : ["a", "b", "c", "d"].indexOf(k);
        if (i >= 0 && i < t.way.options.length) tap(t.way.options[i]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ans = shownAnswer(t.q);
  const faceUrl = simMode !== "off" ? null : lookupPlayerAvatar(session?.players, p.who);
  const mcqOptions = !t.together
    ? t.way.by === "tap" && t.way.options?.length
      ? t.way.options
      : t.way.by === "say" && t.q.type === "choose" && t.q.options.length
        ? t.q.options
        : null
    : null;
  const mcqLettersLabel = mcqOptions ? LETTERS.slice(0, mcqOptions.length).join(", ") : "";
  const heardLetterIdx = mcqOptions && heard ? spokenMcqLetterIndex(mcqOptions, heard) : null;
  const activeVoiceIdx = voicePickIdx ?? heardLetterIdx;
  return (
    <div className={`hb-glass hb-panel${p.shake ? " hb-shake" : ""}`} style={tint(p.who.colour)} data-ask={p.phase}>
      <WeatherCardAccent variant="arcade" />
      <div className="hb-who">
        <GameAvatar
          name={p.who.name}
          avatarUrl={faceUrl}
          colour={p.who.colour}
          badgeText={simMode !== "off" ? "ALL" : undefined}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hb-name hb-who-name">{simMode !== "off" ? "All crews together" : p.who.name}</div>
          <div className="hb-who-crew">
            {simMode !== "off"
              ? simInfo.short
              : `${p.who.group} · ${t.together ? (solo ? "say it too" : "everyone") : "your turn"}`}
          </div>
        </div>
        {p.phase === "ask" && (thinkLeft > 0 ? <Clock left={thinkLeft} of={plan.think} label="Think" colour="var(--hb-think)" /> : timeLeft != null && t.seconds ? <Clock left={timeLeft} of={t.seconds} /> : null)}
      </div>
      {coopNow && (
        <div className="hb-coop-banner" role="status">
          COOPERATIVE FINAL ROUND · WORK TOGETHER FOR THE CLASS GOAL
        </div>
      )}
      {simMode !== "off" && p.phase === "ask" && (
        <div className="hb-sim-banner" role="status">
          <span>{simInfo.cue}</span>
          {session && session.crewNames.length > 1 && (
            <div className="hb-sim-crews" role="group" aria-label="Crews who answered right">
              {session.crewNames.map((cn, idx) => {
                const picked = simReadyCrews.includes(idx);
                return (
                  <button
                    key={cn}
                    type="button"
                    aria-pressed={picked}
                    className="hb-sim-chip"
                    data-picked={picked ? "true" : "false"}
                    onClick={() =>
                      setSimReadyCrews((cur) => (cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx]))
                    }
                  >
                    {picked ? `✓ ${cn}` : cn}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div className="hb-rule" />
      {t.q.picture && <img className="hb-pic" src={t.q.picture} alt="" />}

      {p.phase === "ask" ? (
        <>
          <div>
            <div className="hb-lab">{p.label} · {t.together ? (solo ? "say it aloud" : "say it together") : t.q.type === "fix" && !mcqOptions ? "fix it" : t.q.type === "read" ? "read it aloud" : t.q.type === "act" ? "act it out" : t.q.type === "talk" ? "talk" : t.way.by === "tap" ? (micOn && mcqOptions ? `tap or say ${mcqLettersLabel}` : "tap the answer") : mcqOptions ? `say ${mcqLettersLabel} or the answer` : t.way.by === "type" ? "type the answer" : t.way.by === "build" ? "build the answer" : p.sayLabel ?? "say it to break it"}</div>
            <div className="hb-d hb-q" data-long={t.q.q.length > 70 ? "true" : "false"}>{t.together ? t.q.answer || t.q.q : t.q.q}</div>
            {t.frame && !t.together && <div className="hb-frame">{t.frame}</div>}
          </div>
          <div className="hb-note" role="status">{note}</div>

          {mcqOptions && (
            <div className="hb-opts" role="group" aria-label="Options">
              {mcqOptions.map((o, i) => {
                const pic = youngOpts ? optionPhotoUrl(o) : null;
                const canTap = t.way.by === "tap";
                return (
                  <div key={o} className="hb-opt-row">
                    <button
                      type="button"
                      className="hb-opt"
                      disabled={!open || !canTap || t.struck.includes(o)}
                      data-struck={t.struck.includes(o) ? "true" : "false"}
                      data-voice-picked={activeVoiceIdx === i ? "true" : undefined}
                      onClick={() => { if (canTap) tap(o); }}
                    >
                      <b className="hb-d">{LETTERS[i]}</b>
                      {pic && <img className="hb-opt-pic" src={pic} alt="" />}
                      <span>{o}</span>
                    </button>
                    {youngOpts && !t.struck.includes(o) && (
                      <button
                        type="button"
                        className="hb-opt-hear"
                        aria-label={`Hear option ${LETTERS[i]}: ${o}`}
                        onClick={() => { void sayAloud(o, { slow: true }); }}
                      >
                        Hear
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {!t.together && t.way.by === "type" && (
            <form onSubmit={(e) => { e.preventDefault(); sendTyped(); }}>
              <input className="hb-type" value={typed} onChange={(e) => { setTyped(e.target.value); fx?.pulse?.(); }} disabled={!open} placeholder={open ? "Type the answer" : "Think first"} autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Type the answer" />
              <button type="submit" className="hb-d hb-go" disabled={!open || !typed.trim()}>CHECK</button>
            </form>
          )}
          {!t.together && t.way.by === "build" && (
            <div>
              <div className="hb-slots" aria-label="Your sentence" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const i = Number(e.dataTransfer.getData("text/plain")); if (Number.isInteger(i)) place(i, -1); }}>
                {placed.map((i) => (
                  <button key={i} type="button" className="hb-tile" data-placed="true" draggable={open} onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))} onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const from = Number(e.dataTransfer.getData("text/plain")); if (Number.isInteger(from) && from !== i) place(from, i); }} onClick={() => place(i)}>{tiles[i]}</button>
                ))}
              </div>
              <div className="hb-tiles" aria-label="Words">
                {tiles.map((w, i) => placed.includes(i) ? null : (
                  <button key={i} type="button" className="hb-tile" disabled={!open} draggable={open} onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))} onClick={() => place(i)}>{w}</button>
                ))}
              </div>
              <button type="button" className="hb-d hb-go" disabled={!open || placed.length !== tiles.length} onClick={sendBuilt}>CHECK</button>
            </div>
          )}

          <div className="hb-grow">
            {(t.together || t.way.by === "say" || (micOn && !!mcqOptions)) && (
              <>
                <div className="hb-lab">
                  {mcqOptions && t.way.by === "tap"
                    ? listening
                      ? `Voice on · say ${mcqLettersLabel} (or tap)`
                      : open
                        ? `Tap or say ${mcqLettersLabel}`
                        : "Get ready"
                    : solo
                      ? micOn && listening
                        ? "We hear you"
                        : open
                          ? t.together
                            ? "Say it aloud, then tap"
                            : "Say it loud and clear"
                          : "Get ready"
                      : micOn && !t.way.teacherOnly
                        ? listening
                          ? "We hear you"
                          : open
                            ? "The teacher decides"
                            : "Get ready"
                        : "The teacher listens"}
                </div>
                <div className={mcqOptions ? "hb-mic hb-mic-mcq" : "hb-mic"} style={{ margin: mcqOptions ? "calc(var(--u) * 6) 0 calc(var(--u) * 4)" : "calc(var(--u) * 10) 0 calc(var(--u) * 6)" }}>
                  <MicDot off={!micOn || (t.way.by === "say" && !!t.way.teacherOnly) || !listening} />
                  <Wave ref={waveRef} />
                </div>
                <div className="hb-heard" aria-live="polite">
                  {heard
                    ? activeVoiceIdx != null
                      ? `“${heard}” → ${LETTERS[activeVoiceIdx]}`
                      : `“${heard}”`
                    : ""}
                </div>
              </>
            )}
            {solo ? (
              <div style={{ display: "flex", gap: "calc(var(--u) * 10)", marginTop: "calc(var(--u) * 10)" }}>
                {t.together
                  ? <button type="button" className="hb-d hb-go" style={{ flex: 1 }} disabled={!open} onClick={() => submit({ ok: true })} data-solo="said">I SAID IT</button>
                  : <button type="button" className="hb-tool" style={{ flex: 1 }} disabled={!open} onClick={() => submit({ ok: false })} data-solo="dont-know">I don't know</button>}
              </div>
            ) : (
              <>
                <div className="hb-keys">Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip</div>
                <div style={{ display: "flex", gap: "calc(var(--u) * 10)", marginTop: "calc(var(--u) * 10)" }}>
                  <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={() => submit({ ok: true, teacher: true })}>Right</button>
                  <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={() => submit({ ok: false, teacher: true })}>Not yet</button>
                  <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={() => { reportVoice("skipped"); stopVoice(); p.onSkip(); }}>Skip</button>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: "calc(var(--u) * 12)" }}>
            <PipImage pose={p.echo?.ok ? "celebrating" : "encouraging"} size={84} cheer={!!p.echo?.ok} still />
            <div>
              <JuicyStamp word={p.echo?.ok ? (p.echo?.together ? "CHORUS!" : t.tryNo > 1 ? "GOT IT!" : "SPOT ON!") : "LISTEN IN"} ok={!!p.echo?.ok} />
              <div className="hb-d hb-echo-head" style={{ color: p.echo?.ok ? "var(--hb-right)" : "var(--hb-soft-violet)" }}>{p.echo?.headline}</div>
              {p.echo?.note && <div className="hb-note">{p.echo.note}</div>}
            </div>
          </div>
          {ans && (
            <div>
              <div className="hb-lab">The answer</div>
              <div className="hb-d hb-echo-ans">{ans}</div>
            </div>
          )}
          {t.q.explain && (
            <div>
              <div className="hb-lab">Why</div>
              <div className="hb-echo-why">{t.q.explain}</div>
            </div>
          )}
          <div className="hb-grow">
            <button type="button" className="hb-d hb-go" onClick={p.onNext} autoFocus>NEXT</button>
            {!solo && <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 10)" }}>Teacher: <kbd>Space</kbd> next</div>}
          </div>
        </>
      )}
    </div>
  );
}
