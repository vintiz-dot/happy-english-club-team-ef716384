/**
 * Grammar Coach (Artisan Notebook & Chalkboard Rule Workshop): a grammar teacher built as a game (owner, 11 Dec 2026:
 * "very illustrative and highly explanatory"). One rule of the class's own lesson decks at a time (src/lib/speakGames/coach.ts).
 *
 *   see it   ONE idea a screen (owner, 11 Dec 2026: "Breaking it down to one piece per screen would make more
 *            sense"), stepped through at the child's own pace (`seeScreens` in coach.ts): the rule in one line, then
 *            each row of the pattern as blocks with the example it makes right after it, then each of the teacher's
 *            reasons, the Vietnamese-speakers tip last. "Listen" reads a screen aloud; a class still learning to
 *            read hears the rule and the examples without asking.
 *   play     say it, choose it, fix it: every answer is the child's voice (TaskTurn). After each choose-it and
 *            fix-it the screen explains, one piece at a time: on a right answer the slide's reason; on a miss first
 *            wrong and right side by side with the changed words marked, then the reason, then "Say it once more"
 *            with the right sentence in view ("See the rule" brings the pattern back in place of the reason). Only
 *            the first try is filed, so a guess that needed help does not count as known.
 *
 * Nothing on these screens is written by a model, and no button is an answer: the buttons only turn the page.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowRight, Check, Coins, Lightbulb, ListChecks, Volume2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_BRASS, BUTTON_QUIET, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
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

const BLOCK_TONES = [
  "border-2 border-hec-brass/65 bg-hec-brass/15 shadow-hec-1",
  "border-2 border-hec-leaf/65 bg-hec-leaf-tint shadow-hec-1",
  "border-2 border-hec-line-strong bg-hec-raised shadow-hec-1",
];
const ARROW = /^(?:→|->|=>)$/;
const stepOf = (t: SpeakItem): "say" | "choose" | "fix" => (t.gap ? "choose" : t.kind === "echo" ? "say" : "fix");

function SpiralBinderSpine() {
  return (
    <div
      aria-hidden="true"
      className="hidden w-9 shrink-0 flex-col items-center justify-around border-r-2 border-hec-brass/35 bg-hec-sunken/75 py-6 sm:flex"
    >
      {[0, 1, 2, 3, 4, 5, 6].map((ring) => (
        <span key={ring} className="relative flex items-center">
          <span className="h-3 w-3 rounded-full border-2 border-hec-line-strong bg-hec-paper" />
        </span>
      ))}
    </div>
  );
}

/** The pattern as blocks: one row a form, a plus sign between its parts. */
export function PatternBlocks({ form, compact = false }: { form: CoachLesson["form"]; compact?: boolean }) {
  const still = useMotionLevel() !== "full";
  if (form.length === 0) return null;
  return (
    <ul className={cn("w-full text-left", compact ? "space-y-2.5" : "space-y-3.5")} data-coach-pattern>
      {form.map((row, r) => (
        <li key={r} className="rounded-hec-md border border-hec-line bg-hec-sunken/45 p-3">
          <p className="mb-1.5 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{row.label}</p>
          <p className="flex flex-wrap items-center gap-2">
            {row.parts.map((part, i) => (
              <span key={i} className="inline-flex items-center gap-2">
                {i > 0 && <span aria-hidden="true" className="font-display text-hec-h3 text-hec-brass">+</span>}
                <motion.span
                  initial={still ? false : { opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...soft, delay: still ? 0 : stagger(r * 3 + i) }}
                  className={cn(
                    "rounded-hec-md font-display font-medium text-hec-ink",
                    compact ? "px-2.5 py-1 text-hec-body" : "px-3.5 py-1.5 text-hec-h3",
                    BLOCK_TONES[i % BLOCK_TONES.length],
                  )}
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
      className="relative w-full rounded-hec-lg border-2 border-hec-line-strong bg-hec-raised/65 p-6 shadow-hec-2 sm:p-8"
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
                  className="inline-block rounded-hec-sm bg-hec-brass/20 px-1.5 text-hec-brass ring-1 ring-hec-brass/40"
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
        <p className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-dashed border-hec-line pt-3 text-hec-body text-hec-ink-soft">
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
          <span className={w.changed ? (tone === "wrong" ? "text-hec-danger line-through decoration-2" : "rounded-hec-sm bg-hec-leaf/20 px-1.5 text-hec-leaf ring-1 ring-hec-leaf/35") : undefined}>{w.word}</span>{" "}
        </span>
      ))}
    </span>
  );
}

const PANEL = "w-full max-w-xl rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface p-4 text-left shadow-hec-1 sm:p-5";

/**
 * After a choose-it or a fix-it, one piece at a time: "diff" is the wrong and the right sentence side by side as
 * clear editorial stamp cards with the changed words marked; "reason" is the slide's own reason; "rule" is the
 * pattern again (asked for on a miss).
 */
export function WhyPanel({ item, part, form }: { item: SpeakItem; part: FeedbackPart; form: CoachLesson["form"] }) {
  const still = useMotionLevel() !== "full";
  const diff = useMemo(() => wordDiff(item.show, item.say ?? ""), [item]);
  const showWrong = diff.wrong.some((w) => w.changed);
  return (
    <motion.div key={part} initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={soft} className={PANEL} data-coach-why={part}>
      {part === "diff" && (
        <dl className={cn("grid gap-3", showWrong && "sm:grid-cols-2")}>
          {showWrong && (
            <div className="rounded-hec-md border border-hec-danger/40 bg-hec-danger-tint/55 p-3.5">
              <dt className="mb-1.5 inline-flex items-center gap-1.5 text-hec-caption font-semibold uppercase tracking-wider text-hec-danger">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <T k="grammar.why.wrong" noVi />
              </dt>
              <dd><DiffLine words={diff.wrong} tone="wrong" /></dd>
            </div>
          )}
          <div className="rounded-hec-md border border-hec-leaf/50 bg-hec-leaf-tint/65 p-3.5">
            <dt className="mb-1.5 inline-flex items-center gap-1.5 text-hec-caption font-semibold uppercase tracking-wider text-hec-leaf">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <T k="grammar.why.right" noVi />
            </dt>
            <dd><DiffLine words={diff.right} tone="right" /></dd>
          </div>
        </dl>
      )}
      {part === "reason" && item.why && (
        <div className="flex items-start gap-3 rounded-hec-md border border-hec-brass/45 bg-hec-brass/10 p-3.5">
          <span aria-hidden="true" className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hec-brass-fill text-hec-on-brass">
            <Lightbulb className="h-4 w-4" />
          </span>
          <p className="text-hec-h3 text-hec-ink">
            <span className="font-medium text-hec-brass"><T k="grammar.why" noVi /></span> {item.why}
          </p>
        </div>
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
      return (
        <div className="w-full rounded-hec-lg border-2 border-hec-leaf/45 bg-hec-leaf-tint/35 p-6 shadow-hec-1 sm:p-8">
          <p className="text-balance font-display text-hec-h1 font-medium text-hec-ink">{s.text}</p>
        </div>
      );
    case "pattern":
      return (
        <div className="w-full rounded-hec-lg border-2 border-hec-line-strong bg-hec-raised/60 p-6 shadow-hec-2 sm:p-8">
          <PatternBlocks form={[s.row]} />
        </div>
      );
    case "example":
      return <ExampleCard {...s.example} />;
    case "why": case "tip":
      return (
        <motion.p
          initial={still ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={soft}
          className={cn(
            "w-full rounded-hec-lg border-2 p-6 text-left text-hec-h3 text-hec-ink sm:p-8",
            s.kind === "tip" ? "border-hec-brass/55 bg-hec-brass/10" : "border-hec-line-strong bg-hec-raised/60",
          )}
        >
          {s.text}
        </motion.p>
      );
  }
}

export function GrammarCoach({
  rule, mastery, readAloud, ear, playerBadge, onEnd,
}: GameProps & { rule: CoachLesson; playerBadge?: ReactNode }) {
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
  const practiceSteps = useMemo(
    () => (["say", "choose", "fix"] as const).filter((s) => tasks.some((t) => stepOf(t) === s)),
    [tasks],
  );
  const currentPracticeIdx = see === null ? practiceSteps.indexOf(step) : -1;

  return (
    <Stage
      theme="coach"
      title={en("grammar.name")}
      onQuit={end}
      playerBadge={playerBadge}
      bar={
        see === null ? (
          <>
            <BarFigure icon={<ListChecks className="h-4 w-4" />} value={`${Math.min(at + 1, tasks.length)}/${tasks.length}`} label={en("tasks.left", { n: tasks.length - at })} />
            <BarFigure tone="brass" icon={<Coins className="h-4 w-4" />} value={log.coins} label={en("coins", { n: log.coins })} />
          </>
        ) : undefined
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col">
        {/* Tactile 4-stage pressboard notebook index tabs */}
        <ol
          data-coach-tabs
          className="flex flex-wrap items-end gap-1.5 pl-2 pr-2 text-hec-caption font-medium uppercase tracking-wider sm:pl-10"
          aria-label={see !== null ? en("grammar.see.rule") : en(`grammar.step.${step}` as const)}
        >
          <li
            className={cn(
              "inline-flex items-center gap-1.5 rounded-t-hec-md border-2 border-b-0 px-3.5 py-1.5 transition-colors",
              see !== null
                ? "border-hec-leaf bg-hec-surface text-hec-leaf"
                : "border-hec-line bg-hec-sunken/70 text-hec-ink-soft",
            )}
          >
            {see === null && <Check className="h-3.5 w-3.5 text-hec-leaf" aria-hidden="true" />}
            <T k="grammar.see.rule" noVi />
          </li>
          {practiceSteps.map((s, idx) => {
            const active = see === null && s === step;
            const done = see === null && currentPracticeIdx > idx;
            return (
              <li
                key={s}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-t-hec-md border-2 border-b-0 px-3.5 py-1.5 transition-colors",
                  active
                    ? "border-hec-brass bg-hec-surface text-hec-brass"
                    : done
                      ? "border-hec-line bg-hec-sunken/70 text-hec-leaf"
                      : "border-hec-line bg-hec-sunken/50 text-hec-ink-faint",
                )}
              >
                {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                <T k={`grammar.step.${s}` as const} noVi />
              </li>
            );
          })}
        </ol>

        {/* Artisan spiral-bound ruled workshop sheet */}
        <div className="flex w-full overflow-hidden rounded-b-hec-lg rounded-tr-hec-lg border-2 border-hec-line-strong bg-hec-surface shadow-hec-2">
          <SpiralBinderSpine />

          <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-6">
            {screen && see !== null && (
              <motion.section
                key={see} data-coach-see={screen.kind}
                initial={still ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={soft}
                className="mx-auto flex min-h-[54vh] w-full flex-col items-center gap-6 text-center"
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-dashed border-hec-line pb-2.5 text-left">
                  <p className="text-hec-small font-medium uppercase tracking-wider text-hec-brass">
                    {rule.title} · <T k={SEE_TITLE[screen.kind]} noVi />
                  </p>
                  <span className="rounded-full border border-hec-line-strong bg-hec-raised px-2.5 py-0.5 text-hec-caption tabular-nums text-hec-ink-soft">
                    {see + 1} / {screens.length}
                  </span>
                </div>

                <div className="flex w-full flex-1 flex-col items-center justify-center">
                  <SeeOne s={screen} still={still} />
                </div>

                {/* The way on stays in reach under a long screen: it holds to the bottom of the stage while the page scrolls. */}
                <div className="sticky bottom-0 z-[5] flex w-full flex-col items-center gap-3 border-t border-hec-line/60 bg-hec-surface py-3" data-coach-way>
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
                <div className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-dashed border-hec-line pb-2.5">
                  <p className="font-display text-hec-body font-medium text-hec-ink-soft">{rule.title}</p>
                  <span className="rounded-full border border-hec-brass/45 bg-hec-brass/15 px-3 py-0.5 text-hec-caption font-medium uppercase tracking-wider text-hec-brass">
                    <T k={`grammar.step.${step}` as const} noVi />
                  </span>
                </div>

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
          </div>
        </div>
      </div>
    </Stage>
  );
}
