/**
 * Grammar Coach: a grammar teacher built as a game (owner, 11 Dec 2026: "very illustrative and highly
 * explanatory"). One rule of the class's own lesson decks at a time (src/lib/speakGames/coach.ts).
 *
 *   see it   ONE idea a screen (owner, 11 Dec 2026: "Breaking it down to one piece per screen would make more
 *            sense"), stepped through at the child's own pace (`seeScreens` in coach.ts): the rule in one line, then
 *            each row of the pattern as blocks with the example it makes right after it, then each of the teacher's
 *            reasons, the Vietnamese-speakers tip last. "Listen" reads a screen aloud; a class still learning to
 *            read hears the rule and the examples without asking.
 *   play     say it, choose it, fix it: every answer is the child's voice (TaskTurn). After each choose-it and
 *            fix-it the screen explains, one piece at a time: on a right answer the slide's reason; on a miss first
 *            wrong and right with the changed words marked, then the reason, then "Say it once more" with the right
 *            sentence in view ("See the rule" brings the pattern back in place of the reason). Only the first try is
 *            filed, so a guess that needed help does not count as known.
 *
 * Nothing on these screens is written by a model, and no button is an answer: the buttons only turn the page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowRight, Coins, Lightbulb, ListChecks, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_BRASS, BUTTON_QUIET, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { lessonRound, noteSides, ruleProgress, feedbackParts, screenLines, seeScreens, wordDiff, type CoachLesson, type DiffWord, type FeedbackPart, type SeeScreen } from "@/lib/speakGames/coach";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { emptyLog, logAnswer, type GameLog } from "@/lib/speakGames/games";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";
import type { GameProps } from "./types";

/** Coins for a task said right at the first try; a little more when it was said clearly. */
export const COACH_COINS = 10;
export const COACH_COINS_CLEAR = 15;

const BLOCK_TONES = ["border-hec-brass/60 bg-hec-brass/10", "border-hec-leaf/60 bg-hec-leaf/10", "border-hec-line-strong bg-hec-raised"];
const ARROW = /^(?:→|->|=>)$/;
const stepOf = (t: SpeakItem): "say" | "choose" | "fix" => (t.gap ? "choose" : t.kind === "echo" ? "say" : "fix");

/** The pattern as blocks: one row a form, a plus sign between its parts. */
export function PatternBlocks({ form, compact = false }: { form: CoachLesson["form"]; compact?: boolean }) {
  const still = useMotionLevel() !== "full";
  if (form.length === 0) return null;
  return (
    <ul className={cn("w-full text-left", compact ? "space-y-2" : "space-y-3")} data-coach-pattern>
      {form.map((row, r) => (
        <li key={r}>
          <p className="mb-1 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{row.label}</p>
          <p className="flex flex-wrap items-center gap-1.5">
            {row.parts.map((part, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true" className="font-display text-hec-h3 text-hec-ink-faint">+</span>}
                <motion.span
                  initial={still ? false : { opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...soft, delay: still ? 0 : stagger(r * 3 + i) }}
                  className={cn("rounded-hec-md border font-display font-medium text-hec-ink", compact ? "px-2.5 py-1 text-hec-body" : "px-3 py-1.5 text-hec-h3", BLOCK_TONES[i % BLOCK_TONES.length])}
                >
                  {part}
                </motion.span>
              </span>
            ))}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** One example, big, with the words that matter lit and the slide's own note under it. */
function ExampleCard({ text, note, marks }: CoachLesson["examples"][number]) {
  const still = useMotionLevel() !== "full";
  const sides = noteSides(note);
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={soft}
      className="w-full rounded-hec-lg border border-hec-line bg-hec-surface p-6 shadow-hec-2 sm:p-8"
      data-coach-example
    >
      <p className="text-balance font-display text-hec-h1 font-medium text-hec-ink">
        {text.trim().split(/\s+/).map((w, i) => (
          // "a → b" in a slide is a sentence and what it becomes: drawn as two lines with the arrow between them
          ARROW.test(w) ? (
            <span key={i} className="my-1 flex justify-center" aria-label="becomes"><ArrowDown className="h-6 w-6 text-hec-brass" aria-hidden="true" /></span>
          ) : (
            <span key={i}>
              {marks[i] ? (
                <motion.span
                  initial={still ? false : { scale: 0.88, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ ...reward, delay: still ? 0 : stagger(i % 6) }}
                  className="inline-block rounded-hec-sm bg-hec-brass/20 px-1.5 text-hec-brass ring-1 ring-hec-brass/30"
                >
                  {w}
                </motion.span>
              ) : (
                <span>{w}</span>
              )}{" "}
            </span>
          )
        ))}
      </p>
      {note && (
        <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-hec-body text-hec-ink-soft">
          {sides ? (<><span>{sides.from}</span><ArrowRight className="h-5 w-5 text-hec-brass" aria-label="becomes" /><span className="font-medium text-hec-ink">{sides.to}</span></>) : note}
        </p>
      )}
    </motion.div>
  );
}

function DiffLine({ words, tone }: { words: DiffWord[]; tone: "wrong" | "right" }) {
  return (
    <span className="text-balance font-display text-hec-h3 font-medium text-hec-ink">
      {words.map((w, i) => (
        <span key={i}>
          <span className={w.changed ? (tone === "wrong" ? "text-hec-danger line-through decoration-2" : "rounded-hec-sm bg-hec-leaf/20 px-1 text-hec-leaf") : undefined}>{w.word}</span>{" "}
        </span>
      ))}
    </span>
  );
}

const PANEL = "w-full max-w-xl rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left sm:p-5";

/**
 * After a choose-it or a fix-it, one piece at a time: "diff" is the wrong and the right sentence with the changed
 * words marked; "reason" is the slide's own reason; "rule" is the pattern again (asked for on a miss).
 */
export function WhyPanel({ item, part, form }: { item: SpeakItem; part: FeedbackPart; form: CoachLesson["form"] }) {
  const still = useMotionLevel() !== "full";
  const diff = useMemo(() => wordDiff(item.show, item.say ?? ""), [item]);
  const showWrong = diff.wrong.some((w) => w.changed);
  return (
    <motion.div key={part} initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={soft} className={PANEL} data-coach-why={part}>
      {part === "diff" && (
        <dl className="space-y-2">
          {showWrong && (
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
              <dt className="w-20 shrink-0 text-hec-caption font-medium uppercase tracking-wider text-hec-danger"><T k="grammar.why.wrong" noVi /></dt>
              <dd><DiffLine words={diff.wrong} tone="wrong" /></dd>
            </div>
          )}
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <dt className="w-20 shrink-0 text-hec-caption font-medium uppercase tracking-wider text-hec-leaf"><T k="grammar.why.right" noVi /></dt>
            <dd><DiffLine words={diff.right} tone="right" /></dd>
          </div>
        </dl>
      )}
      {part === "reason" && item.why && (
        <p className="flex items-start gap-3 text-hec-h3 text-hec-ink">
          <Lightbulb className="mt-1 h-6 w-6 shrink-0 text-hec-brass" aria-hidden="true" />
          <span><span className="font-medium"><T k="grammar.why" noVi /></span> {item.why}</span>
        </p>
      )}
      {part === "rule" && (
        <div data-coach-rule-again>
          <p className="mb-2 text-hec-caption font-medium uppercase tracking-wider text-hec-brass"><T k="grammar.rule.again" noVi /></p>
          <PatternBlocks form={form} compact />
        </div>
      )}
    </motion.div>
  );
}

const SEE_TITLE: Record<SeeScreen["kind"], SpeakCopyKey> = {
  hook: "grammar.see.rule", pattern: "grammar.see.pattern", example: "grammar.see.examples", why: "grammar.see.why", tip: "grammar.tip",
};

/** One screen of "see it": a single piece of the rule, as large as the screen allows. */
function SeeOne({ s, still }: { s: SeeScreen; still: boolean }) {
  switch (s.kind) {
    case "hook":
      return <p className="text-balance font-display text-hec-h1 font-medium text-hec-ink">{s.text}</p>;
    case "pattern":
      return (
        <div className="w-full rounded-hec-lg border border-hec-line bg-hec-surface p-6 shadow-hec-2 sm:p-8">
          <PatternBlocks form={[s.row]} />
        </div>
      );
    case "example":
      return <ExampleCard {...s.example} />;
    case "why": case "tip":
      return (
        <motion.p
          initial={still ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={soft}
          className={cn("w-full rounded-hec-lg border p-6 text-left text-hec-h3 text-hec-ink sm:p-8", s.kind === "tip" ? "border-hec-brass/50 bg-hec-brass/10" : "border-hec-line bg-hec-surface")}
        >
          {s.text}
        </motion.p>
      );
  }
}

export function GrammarCoach({ rule, mastery, readAloud, ear, onEnd }: GameProps & { rule: CoachLesson }) {
  const still = useMotionLevel() !== "full";
  // Fixed when the game opens: the record may be read again behind a game, and its tasks must not change under it.
  const [tasks] = useState(() => lessonRound(rule, mastery));
  const [known] = useState(() => ruleProgress(rule, mastery).tried > 0);
  // "see it", one idea a screen
  const screens = useMemo(() => seeScreens(rule), [rule]);
  const [see, setSee] = useState<number | null>(0); // index into `screens`; null once the tasks have begun
  const [at, setAt] = useState(0);
  const [again, setAgain] = useState(false); // the missed task said once more, with the right sentence in view
  const [last, setLast] = useState<TurnResult | null>(null);
  const [fb, setFb] = useState(0); // which feedback piece is on screen
  const [ruleShown, setRuleShown] = useState(false);
  const [log, setLog] = useState<GameLog>(emptyLog);
  const live = useRef({ log: emptyLog(), started: performance.now(), ended: false });
  const voice = useRef<AbortController | null>(null);

  const hush = useCallback(() => { voice.current?.abort(); voice.current = null; stopVoice(); }, []);
  const read = useCallback(async (lines: string[]) => {
    hush();
    const mine = new AbortController();
    voice.current = mine;
    for (const line of lines) { if (mine.signal.aborted) return; await sayAloud(line, { signal: mine.signal }); }
  }, [hush]);
  useEffect(() => hush, [hush]);

  const screen = see === null ? null : screens[see] ?? null;
  // A class still learning to read hears the rule and the examples without asking (not the patterns or the reasons).
  useEffect(() => {
    if (!screen || !readAloud || (screen.kind !== "hook" && screen.kind !== "example")) return;
    void read(screenLines(screen));
  }, [screen, readAloud, read]);

  const end = useCallback(() => {
    const l = live.current;
    if (l.ended) return;
    l.ended = true;
    hush();
    onEnd(l.log, (performance.now() - l.started) / 1000);
  }, [onEnd, hush]);

  const item = tasks[at] ?? null;
  const onVerdict = useCallback((r: TurnResult) => {
    if (!item) return;
    if (!again) {
      const l = live.current;
      l.log = logAnswer(l.log, item, r.verdict, { runCounts: false, coins: r.verdict.stars >= 3 ? COACH_COINS_CLEAR : COACH_COINS });
      setLog(l.log);
    }
    setFb(0);
    setRuleShown(false);
    setLast(r);
  }, [item, again]);

  const next = useCallback(() => {
    hush();
    setLast(null);
    setAgain(false);
    if (at + 1 >= tasks.length) { end(); return; }
    setAt(at + 1);
  }, [at, tasks.length, end, hush]);

  const begin = useCallback(() => { hush(); setSee(null); if (tasks.length === 0) end(); }, [hush, tasks.length, end]);

  // Said once more: the right sentence is on screen and only has to be said. Not filed: the first try was.
  const shown: SpeakItem | null = useMemo(() => (item && again ? { ...item, kind: "echo", show: item.say ?? item.show, gap: undefined, why: undefined, hint: undefined } : item), [item, again]);
  const step = item ? stepOf(item) : "say";
  const parts = item && last && !again ? feedbackParts(item, last.verdict.ok) : [];
  const lastPart = fb >= parts.length - 1;
  const missed = !!last && !last.verdict.ok;

  return (
    <Stage
      title={en("grammar.name")}
      onQuit={end}
      bar={
        see === null ? (
          <>
            <BarFigure icon={<ListChecks className="h-4 w-4" />} value={`${Math.min(at + 1, tasks.length)}/${tasks.length}`} label={en("tasks.left", { n: tasks.length - at })} />
            <BarFigure tone="brass" icon={<Coins className="h-4 w-4" />} value={log.coins} label={en("coins", { n: log.coins })} />
          </>
        ) : undefined
      }
    >
      {screen && see !== null && (
        <motion.section
          key={see} data-coach-see={screen.kind}
          initial={still ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={soft}
          className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col items-center gap-6 text-center"
        >
          <p className="text-hec-small font-medium uppercase tracking-wider text-hec-brass">
            {rule.title} · <T k={SEE_TITLE[screen.kind]} noVi />
          </p>
          <div className="flex w-full flex-1 flex-col items-center justify-center">
            <SeeOne s={screen} still={still} />
          </div>

          {/* The way on stays in reach under a long screen: it holds to the bottom of the stage while the page scrolls. */}
          <div className="sticky bottom-0 z-[5] flex w-full flex-col items-center gap-3 border-t border-hec-line/60 bg-hec-paper py-3" data-coach-way>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {see > 0 && (
              <button type="button" className={BUTTON_QUIET} onClick={() => { hush(); setSee(see - 1); }} data-coach-back aria-label={en("grammar.see.back")}>
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            <button type="button" className={BUTTON_SECONDARY} onClick={() => void read(screenLines(screen))}>
              <Volume2 className="h-5 w-5" aria-hidden="true" /><T k="grammar.see.listen" />
            </button>
            {see + 1 < screens.length ? (
              <button type="button" className={BUTTON_BRASS} onClick={() => { hush(); setSee(see + 1); }} data-coach-next>
                <T k="grammar.see.next" viClassName="text-hec-on-brass/80" />
              </button>
            ) : (
              <button type="button" className={BUTTON_BRASS} onClick={begin} data-coach-start>
                <T k="grammar.see.start" viClassName="text-hec-on-brass/80" />
              </button>
            )}
          </div>
          {known && see + 1 < screens.length && (
            <button type="button" className={BUTTON_QUIET} onClick={begin} data-coach-skip><T k="grammar.see.skip" /></button>
          )}
          <ol className="flex flex-wrap items-center justify-center gap-1.5" aria-label={`${see + 1} / ${screens.length}`}>
            {screens.map((_, i) => <li key={i} className={cn("h-2 rounded-full transition-all duration-hec-1 ease-hec", i === see ? "w-6 bg-hec-brass" : i < see ? "w-2 bg-hec-brass/50" : "w-2 bg-hec-line-strong")} />)}
          </ol>
          </div>
        </motion.section>
      )}

      {see === null && item && shown && (
        <div className="flex w-full flex-col items-center gap-4">
          <ol className="flex items-center gap-2 text-hec-caption font-medium uppercase tracking-wider" aria-label={en(`grammar.step.${step}` as const)}>
            {(["say", "choose", "fix"] as const).filter((s) => tasks.some((t) => stepOf(t) === s)).map((s) => (
              <li key={s} className={cn("rounded-full border px-3 py-1", s === step ? "border-hec-brass bg-hec-brass/15 text-hec-brass" : "border-hec-line text-hec-ink-faint")}>
                <T k={`grammar.step.${s}` as const} noVi />
              </li>
            ))}
          </ol>
          <TaskTurn key={`${item.id}:${again ? "again" : "first"}`} item={shown} ear={ear} readAloud={readAloud} onVerdict={onVerdict}>
            {last && (
              <div className="flex w-full flex-col items-center gap-3">
                {parts.length > 0 && <WhyPanel item={item} part={ruleShown ? "rule" : parts[Math.min(fb, parts.length - 1)]} form={rule.form} />}
                {again && last.verdict.ok && (
                  <motion.p initial={still ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={reward} className="text-hec-small text-hec-ink-soft">
                    <T k="comes.back" />
                  </motion.p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!lastPart ? (
                    // one piece at a time: what changed first, then why
                    <button type="button" className={BUTTON_BRASS} onClick={() => setFb(fb + 1)} data-coach-why-next>
                      <Lightbulb className="h-5 w-5" aria-hidden="true" /><T k="grammar.why" viClassName="text-hec-on-brass/80" />
                    </button>
                  ) : (
                    <>
                      {!again && missed && item.say && (
                        <button type="button" className={BUTTON_BRASS} onClick={() => { hush(); setLast(null); setAgain(true); }} data-coach-again>
                          <T k="grammar.again" viClassName="text-hec-on-brass/80" />
                        </button>
                      )}
                      <button type="button" className={!again && missed && item.say ? BUTTON_SECONDARY : BUTTON_BRASS} onClick={next} data-coach-task-next>
                        <T k="next" viClassName={!again && missed && item.say ? undefined : "text-hec-on-brass/80"} />
                      </button>
                    </>
                  )}
                </div>
                {/* On a miss the pattern can come back, in place of the reason, never under it. */}
                {!again && missed && lastPart && parts.length > 0 && rule.form.length > 0 && (
                  <button type="button" className={BUTTON_QUIET} onClick={() => setRuleShown(!ruleShown)} data-coach-rule-toggle>
                    <T k={ruleShown ? "grammar.rule.hide" : "grammar.rule.again"} />
                  </button>
                )}
              </div>
            )}
          </TaskTurn>
        </div>
      )}
    </Stage>
  );
}
