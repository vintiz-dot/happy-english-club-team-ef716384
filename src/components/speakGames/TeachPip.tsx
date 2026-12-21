/**
 * Teach Pip (Pen-Pal Story Postcard & Cozy Desk with Pip): one talk, on the games' stage (owner, 10 Dec 2026). Pip,
 * the mascot, asks; the child explains out loud; Pip asks again. The screen holds one thing at a time: Pip's
 * question inside a warm pen-pal letter bubble, and under it the child's own words as the microphone hears them.
 *
 * The rhythm of a turn: Pip's question is read aloud (never while the microphone listens), then the microphone
 * opens and stays open while the child talks. A child explaining stops to think, so the turn ends only after a
 * few quiet seconds once something was said, or on "I have finished". Nothing here says how the child did: Pip
 * only asks, and the end screen says the teacher will read the talk.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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

function AirmailStripeBar({ reverse = false }: { reverse?: boolean }) {
  return (
    <div aria-hidden="true" className="flex h-2.5 w-full overflow-hidden bg-hec-sunken">
      {Array.from({ length: 22 }, (_, i) => {
        const slot = reverse ? (i + 1) % 3 : i % 3;
        return (
          <span
            key={i}
            className={cn(
              "h-full flex-1 -skew-x-12",
              slot === 0 ? "bg-hec-brass-fill/85" : slot === 1 ? "bg-hec-surface" : "bg-hec-leaf/75",
            )}
          />
        );
      })}
    </div>
  );
}

function PostcardCancelSvg() {
  return (
    <svg viewBox="0 0 112 40" className="h-9 w-24 shrink-0 text-hec-brass/65" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="15" stroke="currentColor" strokeWidth="1.7" strokeDasharray="3 2.5" />
      <circle cx="20" cy="20" r="10" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M42 12c8-4 16 4 24 0s16 4 24 0M42 20c8-4 16 4 24 0s16 4 24 0M42 28c8-4 16 4 24 0s16 4 24 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function QuillSealSvg() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-hec-brass" fill="none" aria-hidden="true">
      <path d="M20 4C14 4 9 8.5 7 14.5L4 20l5.5-3C15.5 15 20 10 20 4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8 16l7-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function TeachPip({
  line, topic, ear, playerBadge, onEnd,
}: {
  line: PipLine;
  topic: PipTopic;
  ear: Ear;
  playerBadge?: ReactNode;
  onEnd: () => void;
}) {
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
      theme="pip"
      title={en("pip.name")}
      onQuit={quit}
      playerBadge={playerBadge}
      bar={left !== null && phase !== "ended" ? <BarFigure icon={<MessageCircleQuestion className="h-4 w-4" />} value={left} label={en("pip.left", { n: left })} /> : null}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface shadow-hec-2"
        data-pip-talk
        data-pip-phase={phase}
      >
        <AirmailStripeBar />

        <div className="flex flex-col items-center gap-5 p-5 text-center sm:p-7">
          {/* Postcard Masthead: Story Journal Topic + Postal Cancellation + Pip Postage Stamp Crest */}
          <div className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-dashed border-hec-line pb-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-hec-brass/45 bg-hec-brass/10 px-3.5 py-1.5 text-left text-hec-small font-medium text-hec-ink">
              <QuillSealSvg />
              <T k="pip.about" vars={{ title: topic.title }} noVi />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <PostcardCancelSvg />
              <div className="rounded-hec-md border-2 border-dashed border-hec-brass/65 bg-hec-raised p-1.5 shadow-hec-1">
                <PipImage pose={pose} size={phase === "ended" ? 112 : 84} cheer={phase === "ended"} />
              </div>
            </div>
          </div>

          {phase === "ended" ? (
            <div className="space-y-4 py-2">
              <h2 className="font-display text-hec-h1 font-medium text-hec-ink"><T k="pip.end.title" /></h2>
              <p className="text-hec-body text-hec-ink-soft sm:text-hec-h3"><T k="pip.end.body" /></p>
              {points > 0 && (
                <p><span className={cn(BADGE_BRASS, "px-4 py-2 text-hec-body")}><Star className="h-4 w-4" aria-hidden="true" /><T k="pip.end.points" vars={{ n: points }} noVi /></span></p>
              )}
              <button type="button" className={BUTTON_BRASS} onClick={onEnd} data-pip-back><T k="pip.back" viClassName="text-hec-on-brass/80" /></button>
            </div>
          ) : (
            <>
              {/* Pip's question: framed as an illustrated pen-pal speech letter bubble */}
              <div className="min-h-[7rem] w-full" aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  {pip && (
                    <motion.div
                      key={pip}
                      initial={calm ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={calm ? undefined : { opacity: 0, y: -8 }} transition={soft}
                      className="relative rounded-hec-lg border-2 border-hec-brass/45 bg-hec-raised px-5 py-5 text-left shadow-hec-1 sm:px-7 sm:py-6"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-2.5 right-10 h-4 w-4 rotate-45 border-l-2 border-t-2 border-hec-brass/45 bg-hec-raised"
                      />
                      <p
                        className="text-center font-display text-hec-h2 font-medium leading-snug text-hec-ink sm:text-3xl"
                        data-pip-says
                      >
                        {pip}
                      </p>
                    </motion.div>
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
                <div className="relative w-full rounded-hec-lg border border-hec-leaf/50 bg-hec-leaf-tint/45 px-4 py-3.5 text-left text-hec-body text-hec-ink shadow-hec-1" data-pip-heard>
                  <span className="mb-1 block text-hec-caption font-medium uppercase tracking-wider text-hec-leaf"><T k="pip.you" noVi /></span>
                  <p>{heard}</p>
                </div>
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

        <AirmailStripeBar reverse />
      </div>
    </Stage>
  );
}
