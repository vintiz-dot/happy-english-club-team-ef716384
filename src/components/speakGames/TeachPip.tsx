/**
 * Teach Pip: one talk, on the games' stage (owner, 10 Dec 2026). Pip, the mascot, asks; the child explains out
 * loud; Pip asks again. The screen holds one thing at a time: Pip's question, large, and under it the child's own
 * words as the microphone hears them.
 *
 * The rhythm of a turn: Pip's question is read aloud (never while the microphone listens), then the microphone
 * opens and stays open while the child talks. A child explaining stops to think, so the turn ends only after a
 * few quiet seconds once something was said, or on "I have finished". Nothing here says how the child did: Pip
 * only asks, and the end screen says the teacher will read the talk.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircleQuestion, Star, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PipImage } from "@/components/fx/PipImage";
import { soft, useMotionLevel } from "@/components/fx/motion";
import { BADGE_BRASS, BUTTON_BRASS, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import type { Ear } from "@/lib/speakGames/listen";
import { PipRefused, type PipLine, type PipTopic } from "@/lib/speakGames/pip";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { MicRing } from "./MicRing";
import { BarFigure, Stage } from "./Stage";
import { T, en } from "./text";

/** One turn listens this long at most. */
export const PIP_LISTEN_SECONDS = 60;
/** After the child has said something, this much quiet ends the turn. */
export const PIP_QUIET_MS = 3500;

type Phase = "starting" | "speaking" | "listening" | "quiet" | "thinking" | "failed" | "ended";

export function TeachPip({ line, topic, ear, onEnd }: { line: PipLine; topic: PipTopic; ear: Ear; onEnd: () => void }) {
  const calm = useMotionLevel() !== "full";
  const [phase, setPhase] = useState<Phase>("starting");
  const [pip, setPip] = useState("");
  const [heard, setHeard] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [points, setPoints] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState("");

  const alive = useRef(true);
  const talk = useRef<string | null>(null);
  const began = useRef(Date.now());
  const stop = useRef<AbortController | null>(null);
  const pending = useRef("");
  const seconds = () => (Date.now() - began.current) / 1000;

  const listen = useCallback(async () => {
    if (!alive.current) return;
    setPhase("listening");
    setHeard("");
    setTyped("");
    const ac = new AbortController();
    stop.current = ac;
    let text = "";
    let last = Date.now();
    const quiet = setInterval(() => { if (text.trim() && Date.now() - last > PIP_QUIET_MS) ac.abort(); }, 250);
    const got = await ear.hear({
      kind: "talk", seconds: PIP_LISTEN_SECONDS, signal: ac.signal,
      onPartial: (t) => { text = t; last = Date.now(); if (alive.current) setHeard(t); },
    });
    clearInterval(quiet);
    if (!alive.current) return;
    // The engine's finished phrases, or (when "I have finished" cut a phrase short) the words seen so far.
    const said = (got.text || text).trim();
    if (!said) { setPhase("quiet"); return; }
    setHeard(said);
    void send(said);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ear]);

  const ask = useCallback(async (question: string) => {
    if (!alive.current) return;
    setPip(question);
    setPhase("speaking");
    const ac = new AbortController();
    stop.current = ac;
    await sayAloud(question, { signal: ac.signal });
    if (alive.current) void listen();
  }, [listen]);

  const send = useCallback(async (said: string) => {
    if (!alive.current || !talk.current) return;
    pending.current = said;
    setPhase("thinking");
    setProblem(null);
    try {
      const r = await line.turn(talk.current, said, seconds());
      if (!alive.current) return;
      pending.current = "";
      setLeft(r.turnsLeft);
      if (r.ended) {
        setPip(r.say);
        setPoints(r.points);
        setPhase("ended");
        void sayAloud(r.say);
        return;
      }
      void ask(r.say);
    } catch (e) {
      if (!alive.current) return;
      setProblem(e instanceof PipRefused ? e.message : null);
      setPhase("failed");
    }
  }, [line, ask]);

  useEffect(() => {
    alive.current = true;
    began.current = Date.now();
    void (async () => {
      try {
        const s = await line.start(topic);
        if (!alive.current) return;
        talk.current = s.talkId;
        setLeft(s.turnsLeft);
        const last = s.turns[s.turns.length - 1];
        // A talk picked up after a break ends on the child's words when Pip's answer never arrived: ask on.
        void ask(last?.who === "pip" ? last.said : "Can you tell me more about that?");
      } catch (e) {
        if (!alive.current) return;
        setProblem(e instanceof PipRefused ? e.message : null);
        setPhase("failed");
      }
    })();
    return () => {
      alive.current = false;
      stop.current?.abort();
      stopVoice();
    };
    // one talk per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quit = useCallback(() => {
    stop.current?.abort();
    stopVoice();
    if (talk.current && phase !== "ended") void line.stop(talk.current, seconds()).catch(() => undefined);
    onEnd();
  }, [line, onEnd, phase]);

  const listening = phase === "listening";
  const pose = phase === "ended" ? "celebrating" : listening ? "encouraging" : phase === "thinking" ? "happy" : "hello";

  return (
    <Stage
      title={en("pip.name")}
      onQuit={quit}
      bar={left !== null && phase !== "ended" ? <BarFigure icon={<MessageCircleQuestion className="h-4 w-4" />} value={left} label={en("pip.left", { n: left })} /> : null}
    >
      <div className="flex w-full max-w-2xl flex-col items-center gap-6 text-center" data-pip-talk data-pip-phase={phase}>
        <PipImage pose={pose} size={phase === "ended" ? 148 : 112} cheer={phase === "ended"} />

        {phase === "ended" ? (
          <div className="space-y-4">
            <h2 className="font-display text-hec-h1 font-medium text-hec-ink"><T k="pip.end.title" /></h2>
            <p className="text-hec-lead text-hec-ink-soft"><T k="pip.end.body" /></p>
            {points > 0 && (
              <p><span className={cn(BADGE_BRASS, "px-4 py-2 text-hec-body")}><Star className="h-4 w-4" aria-hidden="true" /><T k="pip.end.points" vars={{ n: points }} noVi /></span></p>
            )}
            <button type="button" className={BUTTON_BRASS} onClick={onEnd} data-pip-back><T k="pip.back" viClassName="text-hec-on-brass/80" /></button>
          </div>
        ) : (
          <>
            {/* Pip's question: the one thing on the screen */}
            <div className="min-h-[7rem] w-full" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                {pip && (
                  <motion.p
                    key={pip}
                    initial={calm ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={calm ? undefined : { opacity: 0, y: -8 }} transition={soft}
                    className="rounded-hec-lg border border-hec-line-strong bg-hec-raised px-5 py-5 font-display text-hec-h2 font-medium leading-snug text-hec-ink sm:text-3xl"
                    data-pip-says
                  >
                    {pip}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            <MicRing level={ear.level} listening={listening} />

            <p className="min-h-[1.75rem] text-hec-body text-hec-ink-soft" role="status">
              {phase === "starting" || phase === "thinking" ? <T k="pip.thinking" />
                : phase === "speaking" ? <T k="pip.speaking" />
                : listening ? <T k="pip.listening" />
                : phase === "quiet" ? <T k="pip.quiet" />
                : <span>{problem ?? <T k="pip.fail" />}</span>}
            </p>

            {heard && phase !== "quiet" && (
              <p className="w-full rounded-hec-md bg-hec-sunken px-4 py-3 text-left text-hec-body text-hec-ink" data-pip-heard>
                <span className="mr-2 text-hec-small text-hec-ink-soft"><T k="pip.you" noVi /></span>
                {heard}
              </p>
            )}

            {ear.name === "typed" && listening && (
              <form className="w-full max-w-md" onSubmit={(e) => { e.preventDefault(); ear.type?.(typed); }}>
                <label className="block text-left text-hec-caption text-hec-ink-soft">
                  <T k="typed.label" />
                  <input
                    autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false}
                    data-pip-typed
                    className={cn("mt-1 w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-3 text-hec-body text-hec-ink", FOCUS)}
                  />
                </label>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {phase === "speaking" && (
                <button type="button" className={BUTTON_SECONDARY} onClick={() => stop.current?.abort()}><T k="pip.ready" /></button>
              )}
              {listening && ear.name !== "typed" && (
                <button type="button" className={BUTTON_BRASS} onClick={() => stop.current?.abort()} data-pip-done><T k="pip.done" viClassName="text-hec-on-brass/80" /></button>
              )}
              {phase === "quiet" && (
                <>
                  <button type="button" className={BUTTON_BRASS} onClick={() => void listen()}><T k="pip.again" viClassName="text-hec-on-brass/80" /></button>
                  <button type="button" className={BUTTON_SECONDARY} onClick={() => void ask(pip)}><Volume2 className="h-5 w-5" aria-hidden="true" /><T k="pip.hear" /></button>
                </>
              )}
              {phase === "failed" && (
                <button
                  type="button" className={BUTTON_BRASS}
                  onClick={() => { if (pending.current && talk.current) void send(pending.current); else onEnd(); }}
                >
                  {pending.current && talk.current ? <T k="pip.retry" viClassName="text-hec-on-brass/80" /> : <T k="pip.back" viClassName="text-hec-on-brass/80" />}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Stage>
  );
}
