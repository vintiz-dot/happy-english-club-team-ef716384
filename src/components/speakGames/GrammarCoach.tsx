/**
 * Grammar Coach: a grammar teacher built as a game (owner, 11 Dec 2026: "very illustrative and highly
 * explanatory"). One rule of the class's own lesson decks at a time (src/lib/speakGames/coach.ts).
 *
 *   see it   three screens the child steps through at their own pace: the rule and its pattern as blocks, why we
 *            say it so (the teacher's own paragraphs), and examples with the words that matter lit. "Listen" reads
 *            a screen aloud; a class still learning to read hears the rule and the examples without asking.
 *   play     say it, choose it, fix it: every answer is the child's voice (TaskTurn). After each choose-it and
 *            fix-it the screen shows WHY: wrong and right side by side with the changed words marked, the slide's
 *            own reason, and on a miss the pattern again (under the buttons). A miss may be said once more with the right sentence in
 *            view; only the first try is filed, so a guess that needed help does not count as known.
 *
 * Nothing on these screens is written by a model, and no button is an answer: the buttons only turn the page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowRight, Coins, Lightbulb, ListChecks, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_BRASS, BUTTON_QUIET, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { lessonRound, noteSides, ruleProgress, wordDiff, type CoachLesson, type DiffWord } from "@/lib/speakGames/coach";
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

const TIP = /^vietnamese tip:\s*/i;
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

/** An example with the words that matter lit, and the slide's own note beside it. */
function ExampleLine({ text, note, marks, onListen }: CoachLesson["examples"][number] & { onListen: () => void }) {
  const sides = noteSides(note);
  return (
    <li className="rounded-hec-md border border-hec-line bg-hec-raised p-4 text-left" data-coach-example>
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-balance font-display text-hec-h2 font-medium text-hec-ink">
          {text.trim().split(/\s+/).map((w, i) => (
            // "a → b" in a slide is a sentence and what it becomes: drawn as two lines with the arrow between them
            ARROW.test(w) ? (
              <span key={i} className="my-1 flex items-center" aria-label="becomes"><ArrowDown className="h-5 w-5 text-hec-brass" aria-hidden="true" /></span>
            ) : (
              <span key={i}>
                <span className={marks[i] ? "rounded-hec-sm bg-hec-brass/20 px-1 text-hec-brass" : undefined}>{w}</span>{" "}
              </span>
            )
          ))}
        </p>
        <button type="button" onClick={onListen} aria-label={en("grammar.see.listen")} title={en("grammar.see.listen")}
          className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hec-line-strong text-hec-ink hover:bg-hec-sunken", FOCUS)}>
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {note && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-hec-small text-hec-ink-soft">
          {sides ? (<><span>{sides.from}</span><ArrowRight className="h-4 w-4 text-hec-brass" aria-label="becomes" /><span className="font-medium text-hec-ink">{sides.to}</span></>) : note}
        </p>
      )}
    </li>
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

/** After a choose-it or a fix-it: wrong and right side by side with the changed words marked, and the reason. */
export function WhyPanel({ item }: { item: SpeakItem }) {
  const still = useMotionLevel() !== "full";
  const diff = useMemo(() => wordDiff(item.show, item.say ?? ""), [item]);
  const showWrong = diff.wrong.some((w) => w.changed);
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={soft}
      className="w-full max-w-xl space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left sm:p-5" data-coach-why
    >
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
      {item.why && (
        <p className="flex items-start gap-2 text-hec-body text-hec-ink">
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-hec-brass" aria-hidden="true" />
          <span><span className="font-medium"><T k="grammar.why" noVi /></span> {item.why}</span>
        </p>
      )}
    </motion.div>
  );
}

const SEE: { title: SpeakCopyKey }[] = [{ title: "grammar.see.rule" }, { title: "grammar.see.why" }, { title: "grammar.see.examples" }];

export function GrammarCoach({ rule, mastery, readAloud, ear, onEnd }: GameProps & { rule: CoachLesson }) {
  const still = useMotionLevel() !== "full";
  // Fixed when the game opens: the record may be read again behind a game, and its tasks must not change under it.
  const [tasks] = useState(() => lessonRound(rule, mastery));
  const [known] = useState(() => ruleProgress(rule, mastery).tried > 0);
  // the screens of "see it" that have something on them
  const screens = useMemo(() => [0, 1, 2].filter((s) => (s === 0 ? true : s === 1 ? rule.explanation.length > 0 : rule.examples.length > 0)), [rule]);
  const [see, setSee] = useState<number | null>(0); // index into `screens`; null once the tasks have begun
  const [at, setAt] = useState(0);
  const [again, setAgain] = useState(false); // the missed task said once more, with the right sentence in view
  const [last, setLast] = useState<TurnResult | null>(null);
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

  const screen = see === null ? null : screens[see];
  const linesOf = useCallback((s: number) => (s === 0 ? [rule.hook ?? rule.title] : s === 1 ? rule.explanation.map((p) => p.replace(TIP, "")) : rule.examples.map((e) => e.text)), [rule]);
  // A class still learning to read hears the rule and the examples without asking (not the long reasons).
  useEffect(() => {
    if (screen === null || !readAloud || screen === 1) return;
    void read(linesOf(screen));
  }, [screen, readAloud, read, linesOf]);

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
      {screen !== null && see !== null && (
        <motion.section
          key={screen} data-coach-see={screen}
          initial={still ? false : { opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={soft}
          className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 text-center"
        >
          <p className="text-hec-small font-medium uppercase tracking-wider text-hec-brass"><T k={SEE[screen].title} viClassName="normal-case tracking-normal" /></p>
          <h2 className="text-balance font-display text-hec-h2 font-medium text-hec-ink">{rule.title}</h2>

          {screen === 0 && (
            <div className="w-full space-y-5 rounded-hec-lg border border-hec-line bg-hec-surface p-5 shadow-hec-2 sm:p-8">
              {rule.hook && <p className="text-balance font-display text-hec-h1 font-medium text-hec-ink">{rule.hook}</p>}
              <PatternBlocks form={rule.form} />
            </div>
          )}
          {screen === 1 && (
            <ul className="w-full space-y-3 text-left">
              {rule.explanation.map((p, i) => {
                const tip = TIP.test(p);
                return (
                  <motion.li
                    key={i} initial={still ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...soft, delay: still ? 0 : stagger(i * 3) }}
                    className={cn("rounded-hec-md border p-4 text-hec-body text-hec-ink", tip ? "border-hec-brass/50 bg-hec-brass/10" : "border-hec-line bg-hec-raised")}
                  >
                    {tip && <span className="mb-1 block text-hec-caption font-medium uppercase tracking-wider text-hec-brass"><T k="grammar.tip" noVi /></span>}
                    {p.replace(TIP, "")}
                  </motion.li>
                );
              })}
            </ul>
          )}
          {screen === 2 && (
            <ul className="w-full space-y-3">
              {rule.examples.map((e, i) => <ExampleLine key={i} {...e} onListen={() => void read([e.text])} />)}
            </ul>
          )}

          {/* The way on stays in reach under a long screen: it holds to the bottom of the stage while the page scrolls. */}
          <div className="sticky bottom-0 z-[5] flex w-full flex-col items-center gap-3 bg-hec-paper/95 py-3 backdrop-blur" data-coach-way>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {screen !== 2 && (
              <button type="button" className={BUTTON_SECONDARY} onClick={() => void read(linesOf(screen))}>
                <Volume2 className="h-5 w-5" aria-hidden="true" /><T k="grammar.see.listen" />
              </button>
            )}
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
          <ol className="flex items-center gap-2" aria-label={`${see + 1} / ${screens.length}`}>
            {screens.map((s, i) => <li key={s} className={cn("h-2 rounded-full transition-all duration-hec-1 ease-hec", i === see ? "w-6 bg-hec-brass" : "w-2 bg-hec-line-strong")} />)}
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
                {!again && (item.gap || item.kind === "fix") && <WhyPanel item={item} />}
                {again && last.verdict.ok && (
                  <motion.p initial={still ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={reward} className="text-hec-small text-hec-ink-soft">
                    <T k="comes.back" />
                  </motion.p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!again && !last.verdict.ok && item.say && (
                    <button type="button" className={BUTTON_SECONDARY} onClick={() => { hush(); setLast(null); setAgain(true); }} data-coach-again>
                      <T k="grammar.again" />
                    </button>
                  )}
                  <button type="button" className={BUTTON_BRASS} onClick={next} data-coach-task-next><T k="next" viClassName="text-hec-on-brass/80" /></button>
                </div>
                {/* On a miss the pattern is there again, under the buttons so they never leave the screen. */}
                {!again && !last.verdict.ok && (item.gap || item.kind === "fix") && rule.form.length > 0 && (
                  <div className="w-full max-w-xl rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left" data-coach-rule-again>
                    <p className="mb-2 text-hec-caption font-medium uppercase tracking-wider text-hec-brass"><T k="grammar.rule.again" noVi /></p>
                    <PatternBlocks form={rule.form} compact />
                  </div>
                )}
              </div>
            )}
          </TaskTurn>
        </div>
      )}
    </Stage>
  );
}
