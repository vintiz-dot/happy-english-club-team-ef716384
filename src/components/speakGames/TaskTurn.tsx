/**
 * One task of a speaking game, from the moment it appears to the moment it is judged:
 *
 *   look     (say-from-memory only) the phrase is on screen for a few seconds, then hidden
 *   read     a class still learning to read hears the task first; the game never listens to its own voice
 *   listen   the microphone is open for the task's seconds; the ring swells with the child's voice
 *   quiet    nothing was heard: one more go, said once ("say it a bit louder"), never counted as wrong
 *   verdict  what hear.ts decided, the right words when it was missed, and what the engine heard
 *
 * The game around it (Speak Sprint, Treasure Talk) decides what happens after the verdict and draws its own
 * controls there (`children`). A new task, or another go at the same one, is a new `key`.
 *
 * Motion (apple-design): the card answers a press at once, enters on a critically damped spring and leaves the
 * way it came; only a right answer bounces. Calm and off: no movement, the same information.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, RotateCcw, Star, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_QUIET, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { enoughFor, judgeItem, lookSeconds, modelAnswer, phrasesFor, readAloudText } from "@/lib/speakGames/games";
import { spokenWords, type Heard, type Verdict } from "@/lib/speakGames/hear";
import type { Ear } from "@/lib/speakGames/listen";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { MicRing } from "./MicRing";
import { T, en } from "./text";

export type TurnPhase = "look" | "read" | "listen" | "quiet" | "verdict";
export interface TurnResult { verdict: Verdict; heard: Heard; secondsLeft: number }

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

const OPEN = new Set(["use", "answer", "talk"]);

export function TaskTurn({
  item, ear, readAloud, timeUp = false, plain = false, onPhase, onVerdict, children,
}: {
  item: SpeakItem;
  ear: Ear;
  /** the class is still learning to read: the screen says the task first */
  readAloud: boolean;
  /** the game's clock has run out: take what has been said so far */
  timeUp?: boolean;
  /**
   * Team Showdown: the teacher decides, so the microphone's verdict is not drawn (no tick, no right words on the
   * class's screen) and nothing heard is not asked again; the game's own controls (`children`) are always shown.
   */
  plain?: boolean;
  onPhase?: (phase: TurnPhase) => void;
  /** called once, when the task has been judged */
  onVerdict: (r: TurnResult) => void;
  /** the game's controls under the verdict */
  children?: ReactNode;
}) {
  const level = useMotionLevel();
  const [phase, setPhaseState] = useState<TurnPhase>(item.kind === "recall" ? "look" : readAloud && readAloudText(item) ? "read" : "listen");
  const [partial, setPartial] = useState("");
  const [result, setResult] = useState<{ verdict: Verdict; heard: Heard } | null>(null);
  const [typed, setTyped] = useState("");
  const partialRef = useRef("");
  const stopRef = useRef<AbortController | null>(null);
  const skipped = useRef(false);
  const timeUpRef = useRef(timeUp);
  const cb = useRef({ onPhase, onVerdict });
  cb.current = { onPhase, onVerdict };

  useEffect(() => {
    const life = new AbortController();
    let gone = false;
    const setPhase = (p: TurnPhase) => { if (!gone) { setPhaseState(p); cb.current.onPhase?.(p); } };
    const said = readAloud ? readAloudText(item) : null;

    void (async () => {
      if (item.kind === "recall") {
        setPhase("look");
        await Promise.all([wait(lookSeconds(item) * 1000, life.signal), said ? sayAloud(said, { signal: life.signal }) : null]);
      } else if (said) {
        setPhase("read");
        await sayAloud(said, { signal: life.signal });
      }
      for (let go = 0; go < 2 && !gone; go++) {
        setPhase("listen");
        partialRef.current = "";
        setPartial("");
        const stop = new AbortController();
        stopRef.current = stop;
        const pass = () => stop.abort();
        life.signal.addEventListener("abort", pass, { once: true });
        if (timeUpRef.current) stop.abort();
        const started = performance.now();
        const heard = await ear.hear({
          kind: item.kind, say: item.say ?? null, phrases: phrasesFor(item), seconds: item.seconds,
          onPartial: (text) => { partialRef.current = text; if (!gone) setPartial(text); },
          enough: (text) => enoughFor(item, text),
          signal: stop.signal,
        });
        life.signal.removeEventListener("abort", pass);
        if (gone) return;
        // Stopped mid-sentence (the child's "finished", the clock): the words so far still count.
        const text = heard.text.trim() ? heard.text : partialRef.current;
        const full: Heard = { ...heard, text };
        const secondsLeft = Math.max(0, item.seconds - (performance.now() - started) / 1000);
        const verdict: Verdict = skipped.current ? { ok: false, stars: 0, why: "not-it" } : judgeItem(item, full);
        if (verdict.why === "silent" && go === 0 && !skipped.current && !timeUpRef.current && !plain) {
          setPhase("quiet");
          await wait(1500, life.signal);
          continue;
        }
        if (verdict.ok) { try { navigator.vibrate?.(12); } catch { /* no buzzer */ } }
        setResult({ verdict, heard: full });
        setPhase("verdict");
        cb.current.onVerdict({ verdict, heard: full, secondsLeft });
        // A child who cannot read yet cannot read the right word either: on a miss the screen says it (the photo
        // stays beside it, below). Not in Team Showdown, where the teacher decides and says it.
        const right = modelAnswer(item);
        if (!verdict.ok && readAloud && right && !plain) void sayAloud(right, { slow: true, signal: life.signal });
        return;
      }
    })();
    return () => { gone = true; life.abort(); stopVoice(); };
    // One run per mounted task: the game gives a new key for a new task or another go.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    timeUpRef.current = timeUp;
    if (timeUp) stopRef.current?.abort();
  }, [timeUp]);

  const listening = phase === "listen";
  const hidden = item.kind === "recall" && (phase === "listen" || phase === "quiet");
  const verdict = result?.verdict ?? null;
  const model = modelAnswer(item);
  const doKey: SpeakCopyKey = item.gap ? "do.gap" : item.kind === "recall" ? (phase === "look" ? "do.recall.look" : "do.recall") : (`do.${item.kind}` as SpeakCopyKey);
  const words = spokenWords(partial).length;
  const still = level !== "full";

  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={soft}
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 text-center"
    >
      <p className="text-hec-small font-medium uppercase tracking-wider text-hec-brass"><T k={doKey} viClassName="normal-case tracking-normal" /></p>

      <div className="w-full rounded-hec-lg border border-hec-line bg-hec-surface p-5 shadow-hec-2 sm:p-8">
        {item.picture && (phase !== "verdict" || (readAloud && verdict !== null && !verdict.ok)) && (
          <img src={`/deck-photos/${item.picture}`} alt="" width={320} height={240} className="mx-auto mb-4 h-40 w-auto max-w-full rounded-hec-md object-contain sm:h-52" />
        )}
        {hidden ? (
          <p className="flex flex-wrap justify-center gap-2" aria-label="The phrase is hidden">
            {(item.say ?? item.show).trim().split(/\s+/).map((w, i) => (
              <span key={i} className="h-3 rounded-full bg-hec-line-strong" style={{ width: `${Math.max(1.5, w.length * 0.7)}rem` }} />
            ))}
          </p>
        ) : item.gap ? (
          // Grammar Coach, "choose it": the sentence with its gap and the words to choose from. The words are
          // not buttons (only the voice answers); once judged, the gap holds the right word.
          <div data-speak-gap>
            <p className={cn("text-balance font-display font-medium text-hec-ink", item.gap.text.length > 60 ? "text-hec-h2" : "text-hec-h1")}>
              {item.gap.text.split(/_{2,}/).map((part, i, all) => (
                <span key={i}>
                  {part}
                  {i < all.length - 1 && (verdict && !plain
                    ? <span className="rounded-hec-sm bg-hec-leaf/20 px-2 text-hec-leaf">{item.gap!.answer}</span>
                    : <span aria-label="gap" className="mx-1 inline-block h-[0.9em] w-16 translate-y-1 rounded-hec-sm border-b-4 border-hec-brass bg-hec-brass/10 align-baseline sm:w-24" />)}
                </span>
              ))}
            </p>
            {item.gap.options.length > 0 && (!verdict || plain) && (
              <p className="mt-4 flex flex-wrap items-center justify-center gap-3" aria-label="Words to choose from">
                {item.gap.options.map((o) => (
                  <span key={o} className="rounded-full border border-hec-brass/60 bg-hec-raised px-4 py-1.5 font-display text-hec-h3 font-medium text-hec-ink">{o}</span>
                ))}
              </p>
            )}
          </div>
        ) : (
          <p
            className={cn(
              "text-balance font-display font-medium text-hec-ink",
              item.kind === "name" ? "text-hec-h2" : (item.show.length > 60 ? "text-hec-h2" : "text-hec-h1"),
              item.kind === "fix" && (!verdict || plain) && "underline decoration-hec-danger decoration-wavy decoration-2 underline-offset-8",
            )}
          >
            {item.show}
          </p>
        )}
        {item.hint && item.kind !== "use" && item.kind !== "recall" && !verdict && (
          <p className="mt-3 text-hec-small text-hec-ink-soft">{item.hint}</p>
        )}
        {OPEN.has(item.kind) && !verdict && item.minWords ? (
          <p className="mt-3 text-hec-small text-hec-ink-soft"><T k="hint.words" vars={{ n: item.minWords }} /></p>
        ) : null}
      </div>

      {(!verdict || plain) && (
        <div className="flex w-full flex-col items-center gap-3">
          {/* the task's own seconds, drawn down while the microphone is open */}
          <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-hec-line" aria-hidden="true">
            <div
              key={phase}
              className="h-full origin-left rounded-full bg-hec-brass-fill"
              style={listening ? { animation: `speak-drain ${item.seconds}s linear forwards` } : { transform: "scaleX(1)" }}
            />
          </div>
          <MicRing level={ear.level} listening={listening} />
          <p className="min-h-[3rem] max-w-prose text-hec-body text-hec-ink-soft" aria-live="off">
            {phase === "quiet" ? <T k="why.silent" /> : phase === "read" ? <Volume2 className="mx-auto h-6 w-6" aria-label="Reading the task aloud" /> : phase === "look" ? null : partial ? (
              <span className="text-hec-ink">{partial}</span>
            ) : (
              <T k="listening" />
            )}
            {listening && OPEN.has(item.kind) && words > 0 && (
              <span className="mt-1 block text-hec-caption tabular-nums text-hec-ink-faint"><T k="words.count" vars={{ n: words }} noVi /></span>
            )}
          </p>
          {ear.name === "typed" && listening && (
            <form className="w-full max-w-md" onSubmit={(e) => { e.preventDefault(); ear.type?.(typed); setTyped(""); }}>
              <label className="block text-left text-hec-caption text-hec-ink-soft">
                <T k="typed.label" />
                <input
                  autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false}
                  data-speak-typed
                  className={cn("mt-1 w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-3 text-hec-body text-hec-ink", FOCUS)}
                />
              </label>
            </form>
          )}
          <div className={cn("flex flex-wrap items-center justify-center gap-2", plain && "hidden")}>
            {listening && OPEN.has(item.kind) && (
              <button type="button" className={BUTTON_SECONDARY} onClick={() => stopRef.current?.abort()}><T k="done" /></button>
            )}
            {(listening || phase === "quiet") && (
              <button type="button" className={BUTTON_QUIET} onClick={() => { skipped.current = true; stopRef.current?.abort(); }}><T k="skip" /></button>
            )}
          </div>
        </div>
      )}

      {plain && children}
      {verdict && result && !plain && (
        <div className="flex w-full flex-col items-center gap-3" role="status" aria-live="polite">
          <motion.span
            initial={still ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={verdict.ok ? reward : soft}
            className={cn(
              "inline-flex h-16 w-16 items-center justify-center rounded-full",
              verdict.ok ? "bg-hec-leaf text-hec-paper" : "border border-hec-line-strong bg-hec-raised text-hec-ink-soft",
            )}
          >
            {verdict.ok ? <Check className="h-8 w-8" aria-hidden="true" /> : <RotateCcw className="h-7 w-7" aria-hidden="true" />}
          </motion.span>
          {verdict.ok && (
            <span className="flex gap-1" aria-label={`${verdict.stars} of 3 stars`}>
              {[1, 2, 3].map((n) => (
                <motion.span key={n} initial={still ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...reward, delay: still ? 0 : 0.08 * n }}>
                  <Star className={cn("h-7 w-7", n <= verdict.stars ? "fill-hec-brass text-hec-brass" : "text-hec-line-strong")} aria-hidden="true" />
                </motion.span>
              ))}
            </span>
          )}
          <p className="text-hec-h3 font-medium text-hec-ink">
            {/* the Coach draws wrong and right side by side below, so its line points there, not at grey words */}
            <T k={verdict.ok ? (`why.ok.${verdict.stars || 1}` as SpeakCopyKey) : item.why ? "why.look" : (`why.${verdict.why === "ok" ? "not-it" : verdict.why}` as SpeakCopyKey)} />
          </p>
          {!verdict.ok && model && !item.why && (
            <p className="text-balance font-display text-hec-h2 font-medium text-hec-ink">
              {verdict.marks && verdict.why === "nearly"
                ? verdict.marks.map((m, i) => (
                    <span key={i} className={m.heard ? undefined : "text-hec-ink-faint underline decoration-dotted underline-offset-4"}>{m.word}{" "}</span>
                  ))
                : model}
            </p>
          )}
          {!verdict.ok && item.kind === "use" && item.hint && (
            <p className="max-w-prose text-hec-body text-hec-ink-soft">{item.hint}</p>
          )}
          {!verdict.ok && result.heard.text.trim() && (
            <p className="max-w-prose text-hec-small text-hec-ink-soft"><T k="heard" noVi /> <span className="italic">{result.heard.text}</span></p>
          )}
          {children}
        </div>
      )}
      <span className="sr-only">{en(doKey)}</span>
    </motion.div>
  );
}
