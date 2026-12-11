/**
 * Speak Sprint (the quiz-show race, with the voice as the buzzer): 90 seconds, short tasks, and a run of right
 * answers multiplies the score. The clock runs only while the child can act (the microphone is open, or a phrase
 * is being remembered): never while the screen reads a task aloud or shows what was missed.
 *
 * Tasks are picked a dozen at a time near the child's level, and the level moves with every answer, so a child on
 * a roll meets harder tasks before the minute and a half is over.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Timer, Trophy } from "lucide-react";
import { reward, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { SPRINT_BATCH, SPRINT_KINDS, SPRINT_SECONDS, emptyLog, logAnswer, sprintCoins, type GameLog } from "@/lib/speakGames/games";
import { nextMastery, nextSkill, pickRound, runMultiplier } from "@/lib/speakGames/ladder";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnPhase, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";
import type { GameProps } from "./types";

const CLOCK_RUNS: TurnPhase[] = ["look", "listen", "quiet"];

export function SpeakSprint({ bank, skill, mastery, focusUnit, readAloud, ear, onEnd }: GameProps) {
  const level = useMotionLevel();
  const [count, setCount] = useState(3); // 3, 2, 1, then the first task
  const [queue, setQueue] = useState<SpeakItem[]>([]);
  const [at, setAt] = useState(0);
  const [log, setLog] = useState<GameLog>(emptyLog);
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [timeUp, setTimeUp] = useState(false);
  const [judged, setJudged] = useState(false);

  const live = useRef({ skill, mastery: { ...mastery }, asked: new Set<string>(), seed: Date.now() % 100000, phase: "listen" as TurnPhase, started: 0, ended: false, log: emptyLog() });
  const next = useRef<ReturnType<typeof setTimeout> | null>(null);

  const more = useCallback(() => {
    const l = live.current;
    const picked = pickRound(bank, { count: SPRINT_BATCH, skill: l.skill, mastery: l.mastery, now: new Date(), focusUnit, kinds: SPRINT_KINDS, skip: l.asked, seed: l.seed++ });
    for (const it of picked) l.asked.add(it.id);
    return picked;
  }, [bank, focusUnit]);

  const end = useCallback(() => {
    const l = live.current;
    if (l.ended) return;
    l.ended = true;
    if (next.current) clearTimeout(next.current);
    onEnd(l.log, l.started ? (performance.now() - l.started) / 1000 : 0);
  }, [onEnd]);

  // 3, 2, 1
  useEffect(() => {
    if (count <= 0) return;
    const t = setTimeout(() => {
      if (count === 1) { live.current.started = performance.now(); setQueue(more()); }
      setCount(count - 1);
    }, 700);
    return () => clearTimeout(t);
  }, [count, more]);

  // the clock
  useEffect(() => {
    if (count > 0 || timeUp) return;
    const t = setInterval(() => {
      if (!CLOCK_RUNS.includes(live.current.phase)) return;
      setLeft((s) => {
        const n = Math.max(0, s - 0.1);
        if (n <= 0) setTimeUp(true);
        return n;
      });
    }, 100);
    return () => clearInterval(t);
  }, [count, timeUp]);

  useEffect(() => () => { if (next.current) clearTimeout(next.current); }, []);

  const item = count > 0 ? null : queue[at] ?? null;

  const advance = useCallback(() => {
    if (next.current) { clearTimeout(next.current); next.current = null; }
    if (timeUp || live.current.ended) { end(); return; }
    setJudged(false);
    if (at + 1 < queue.length) { setAt(at + 1); return; }
    const picked = more();
    if (picked.length === 0) { end(); return; }
    setQueue(picked);
    setAt(0);
  }, [at, queue.length, more, end, timeUp]);

  const onVerdict = useCallback((r: TurnResult) => {
    if (!item) return;
    const l = live.current;
    // The clock ran out before the child could say this one: it is not an answer.
    const counts = !(timeUp && r.verdict.why === "silent");
    if (counts) {
      l.skill = nextSkill(l.skill, item.level, r.verdict.ok);
      l.mastery[item.id] = nextMastery(l.mastery[item.id], r.verdict.ok, new Date());
      l.log = logAnswer(l.log, item, r.verdict, { secondsLeft: r.secondsLeft, coins: sprintCoins(l.log.run + 1) });
      setLog(l.log);
    }
    setJudged(true);
    next.current = setTimeout(advance, !counts ? 300 : r.verdict.ok ? 1200 : 3200);
  }, [item, timeUp, advance]);

  // time ran out while a verdict was already on screen: its own timer ends the game through advance()
  useEffect(() => {
    if (timeUp && count <= 0 && !item) end();
  }, [timeUp, count, item, end]);

  const shownLeft = Math.ceil(left);
  const still = level !== "full";

  return (
    <Stage
      title={en("sprint.name")}
      onQuit={end}
      bar={
        <>
          {log.run >= 2 && (
            <motion.span key={log.run} initial={still ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={reward}>
              <BarFigure tone="brass" icon={<Flame className="h-4 w-4" />} value={`x${runMultiplier(log.run).toFixed(1)}`} label={en("run", { n: log.run })} />
            </motion.span>
          )}
          <BarFigure icon={<Trophy className="h-4 w-4" />} value={log.score} label={en("end.score")} />
          <BarFigure tone={shownLeft <= 10 ? "brass" : "ink"} icon={<Timer className="h-4 w-4" />} value={shownLeft} label="seconds left" />
        </>
      }
    >
      <div className="absolute inset-x-0 top-[3.75rem] h-1 bg-hec-line" aria-hidden="true">
        <div className="h-full origin-left bg-hec-brass-fill transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${left / SPRINT_SECONDS})` }} />
      </div>
      {count > 0 ? (
        <AnimatePresence mode="wait">
          <motion.p
            key={count}
            initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={still ? undefined : { scale: 1.4, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="font-display text-[7rem] font-semibold leading-none text-hec-brass tabular-nums" aria-live="assertive"
          >
            {count}
          </motion.p>
        </AnimatePresence>
      ) : item ? (
        <TaskTurn
          key={item.id} item={item} ear={ear} readAloud={readAloud} timeUp={timeUp}
          onPhase={(p) => { live.current.phase = p; }} onVerdict={onVerdict}
        >
          {judged && !timeUp && <button type="button" className={BUTTON_QUIET} onClick={advance}><T k="next" /></button>}
        </TaskTurn>
      ) : null}
      {log.run >= 3 && !still && <p className="sr-only" aria-live="polite"><T k="run" vars={{ n: log.run }} noVi /></p>}
    </Stage>
  );
}
