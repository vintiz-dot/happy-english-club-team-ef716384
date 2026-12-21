/**
 * Speak Sprint (Athletic Stopwatch Relay Track, with the voice as the baton): 90 seconds, short tasks, and a run of
 * right answers multiplies the score. The clock runs only while the child can act (the microphone is open, or a
 * phrase is being remembered): never while the screen reads a task aloud or shows what was missed.
 *
 * Tasks are picked a dozen at a time near the child's level, and the level moves with every answer, so a child on
 * a roll meets harder tasks before the minute and a half is over.
 *
 * Game feel (11 Dec 2026): every right answer pops its points and climbs a note higher with the run; runs of 3, 5,
 * 8 and 12 are cheered; every 5 in a row wins 5 seconds back on the clock (so a run is worth protecting); the
 * child races their own best score, and passing it is cheered the moment it happens. Sounds play only at a
 * verdict or the countdown, never while the microphone listens (src/lib/speakGames/sfx.ts).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Timer, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import {
  SPRINT_BATCH, SPRINT_BONUS_EVERY, SPRINT_KINDS, SPRINT_MAX_SECONDS, SPRINT_SECONDS, emptyLog, isRunMilestone, logAnswer, sprintBonus, sprintCoins, type GameLog,
} from "@/lib/speakGames/games";
import { nextMastery, nextSkill, pickRound, runMultiplier } from "@/lib/speakGames/ladder";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { sfx } from "@/lib/speakGames/sfx";
import { Cheer, ScorePop, type CheerLine, type Pop } from "./Juice";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnPhase, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";
import type { GameProps } from "./types";

const CLOCK_RUNS: TurnPhase[] = ["look", "listen", "quiet"];

/** The cheer for a run: its own line at 3, 5 and 8, then "{n} in a row!" */
function cheerKey(run: number): { k: SpeakCopyKey; vars?: Record<string, number> } {
  if (run === 3) return { k: "cheer.3" };
  if (run === 5) return { k: "cheer.5" };
  if (run === 8) return { k: "cheer.8" };
  return { k: "cheer.more", vars: { n: run } };
}

function TrackLaneGlyph() {
  return (
    <svg viewBox="0 0 36 24" className="h-5 w-7 shrink-0 text-hec-brass" fill="none" aria-hidden="true">
      <path d="M2 20 C12 20 20 15 28 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M2 14 C10 14 17 10 23 4" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.5" strokeLinecap="round" />
      <path d="M2 8 C8 8 13 6 17 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function FinishFlagGlyph({ lit }: { lit: boolean }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={cn("h-6 w-6 shrink-0 transition-colors duration-hec-1 ease-hec", lit ? "text-hec-leaf" : "text-hec-brass")}
      fill="none"
      aria-hidden="true"
    >
      <path d="M6 4v20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6 5h16v11H6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="6" y="5" width="4" height="5.5" fill="currentColor" />
      <rect x="14" y="5" width="4" height="5.5" fill="currentColor" />
      <rect x="10" y="10.5" width="4" height="5.5" fill="currentColor" />
      <rect x="18" y="10.5" width="4" height="5.5" fill="currentColor" />
    </svg>
  );
}

function MedalGlyph({ won }: { won: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-4 w-4 shrink-0", won ? "text-hec-leaf" : "text-hec-brass")}
      fill="none"
      aria-hidden="true"
    >
      <path d="M8 3l2.5 5.5M16 3l-2.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="14.5" r="6" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="14.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function SpeakSprint({
  bank, skill, mastery, focusUnit, readAloud, ear, best = 0, playerBadge, onEnd,
}: GameProps & { playerBadge?: ReactNode }) {
  const level = useMotionLevel();
  const [count, setCount] = useState(3); // 3, 2, 1, then the first task
  const [queue, setQueue] = useState<SpeakItem[]>([]);
  const [at, setAt] = useState(0);
  const [log, setLog] = useState<GameLog>(emptyLog);
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [timeUp, setTimeUp] = useState(false);
  const [judged, setJudged] = useState(false);
  const [pop, setPop] = useState<Pop | null>(null);
  const [cheer, setCheer] = useState<CheerLine | null>(null);
  const [passedBest, setPassedBest] = useState(false);
  const cheers = useRef(0);
  const say = useCallback((content: ReactNode, tone?: CheerLine["tone"]) => setCheer({ id: ++cheers.current, content, tone }), []);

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

  // 3, 2, 1, each one heard (the last a step higher), then "Go!" on screen only: the microphone opens with the
  // first task, so nothing may sound by then
  useEffect(() => {
    if (count > 1) sfx.count();
    else if (count === 1) sfx.go();
    else say(<T k="go" noVi />);
  }, [count, say]);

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

  // the clock has run out: the microphone is already being closed, so the gong is never heard as an answer
  useEffect(() => { if (timeUp) sfx.timeUp(); }, [timeUp]);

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
      const before = l.log.score;
      l.skill = nextSkill(l.skill, item.level, r.verdict.ok);
      l.mastery[item.id] = nextMastery(l.mastery[item.id], r.verdict.ok, new Date());
      l.log = logAnswer(l.log, item, r.verdict, { secondsLeft: r.secondsLeft, coins: sprintCoins(l.log.run + 1) });
      setLog(l.log);
      if (r.verdict.ok) {
        const run = l.log.run;
        sfx.right(run);
        setPop({ id: l.log.answers.length, text: `+${l.log.score - before}`, sub: run >= 2 ? `x${runMultiplier(run).toFixed(1)}` : undefined });
        const bonus = timeUp ? 0 : sprintBonus(run);
        if (bonus > 0) setLeft((s) => Math.min(SPRINT_MAX_SECONDS, s + bonus));
        const crossed = best > 0 && before <= best && l.log.score > best;
        if (crossed) setPassedBest(true);
        // one cheer at a time: a new best beats a run, and the seconds won ride along with the run's cheer
        if (crossed) {
          setTimeout(() => sfx.best(), 180);
          say(<T k="best.passed" noVi />, "leaf");
        } else if (isRunMilestone(run) || bonus > 0) {
          const c = cheerKey(run);
          setTimeout(() => (bonus > 0 ? sfx.bonus() : sfx.milestone()), 180);
          say(<>{isRunMilestone(run) && <T k={c.k} vars={c.vars} noVi />}{bonus > 0 && <span className="block text-hec-body"><T k="bonus.time" vars={{ n: bonus }} noVi /></span>}</>);
        }
      } else {
        sfx.miss();
      }
    }
    setJudged(true);
    next.current = setTimeout(advance, !counts ? 300 : r.verdict.ok ? 1200 : 3200);
  }, [item, timeUp, advance, best, say]);

  // time ran out while a verdict was already on screen: its own timer ends the game through advance()
  useEffect(() => {
    if (timeUp && count <= 0 && !item) end();
  }, [timeUp, count, item, end]);

  const shownLeft = Math.ceil(left);
  const still = level !== "full";
  const hurry = shownLeft <= 10 && !timeUp;
  const lapFilled = log.run % SPRINT_BONUS_EVERY;
  const toBonus = SPRINT_BONUS_EVERY - lapFilled;
  const timeShare = Math.max(0, Math.min(1, left / SPRINT_SECONDS));
  const beatBestNow = best > 0 && (passedBest || log.score > best);

  return (
    <Stage
      theme="sprint"
      title={en("sprint.name")}
      onQuit={end}
      playerBadge={playerBadge}
      overlay={<><ScorePop pop={pop} /><Cheer cheer={cheer} onDone={() => setCheer(null)} /></>}
      bar={
        <>
          {log.run >= 2 && (
            <motion.span key={log.run} initial={still ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={reward}>
              <BarFigure tone="brass" icon={<Flame className="h-4 w-4" />} value={`x${runMultiplier(log.run).toFixed(1)}`} label={en("run", { n: log.run })} />
            </motion.span>
          )}
          <BarFigure icon={<Trophy className="h-4 w-4" />} value={log.score} label={en("end.score")} />
          {/* the last ten seconds beat once a second (motion full only; calm and off see the colour) */}
          <motion.span key={hurry && !still ? shownLeft : "clock"} initial={hurry && !still ? { scale: 1.18 } : false} animate={{ scale: 1 }} transition={soft}>
            <BarFigure tone={hurry ? "brass" : "ink"} icon={<Timer className="h-4 w-4" />} value={shownLeft} label="seconds left" />
          </motion.span>
        </>
      }
    >
      {count > 0 ? (
        /* Starting-Blocks Stopwatch Dial */
        <div className="flex flex-col items-center gap-5" data-speak-sprint-start>
          <div className="relative flex h-52 w-52 items-center justify-center">
            <svg viewBox="0 0 180 180" className="absolute inset-0 h-full w-full text-hec-brass" fill="none" aria-hidden="true">
              <rect x="78" y="4" width="24" height="10" rx="3" fill="currentColor" />
              <path d="M90 14v8M136 28l9-9" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              <circle cx="90" cy="98" r="74" className="fill-hec-surface" stroke="currentColor" strokeWidth="4" />
              <circle cx="90" cy="98" r="63" stroke="currentColor" strokeWidth="2" strokeDasharray="3 6" />
            </svg>
            <AnimatePresence mode="wait">
              <motion.p
                key={count}
                initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={still ? undefined : { scale: 1.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="relative top-2 font-display text-[5.5rem] font-semibold leading-none tabular-nums text-hec-brass" aria-live="assertive"
              >
                {count}
              </motion.p>
            </AnimatePresence>
          </div>
          <div aria-hidden="true" className="flex items-center gap-2.5">
            {[3, 2, 1].map((light) => (
              <span
                key={light}
                className={cn(
                  "h-3.5 w-10 rounded-full border transition-colors duration-hec-1 ease-hec",
                  count <= light ? "border-hec-brass bg-hec-brass-fill" : "border-hec-line-strong bg-hec-sunken",
                )}
              />
            ))}
          </div>
        </div>
      ) : item ? (
        <div className="flex w-full max-w-2xl flex-col items-center gap-4">
          {/* Segmented Athletic Lap-Track Progress Ribbon & Split-Timer Header */}
          <div
            data-speak-sprint-track
            className="w-full rounded-hec-lg border-2 border-hec-brass/45 bg-hec-surface p-3.5 shadow-hec-1 sm:p-4"
          >
            {/* Stadium clock lane bar */}
            <div className="flex items-center gap-3">
              <TrackLaneGlyph />
              <div className="relative h-3 flex-1 overflow-hidden rounded-full border border-hec-line-strong bg-hec-sunken" aria-hidden="true">
                <div
                  className={cn(
                    "h-full origin-left rounded-full transition-transform duration-100 ease-linear",
                    hurry ? "bg-hec-warn" : "bg-hec-brass-fill",
                  )}
                  style={{ transform: `scaleX(${timeShare})` }}
                />
              </div>
              <FinishFlagGlyph lit={beatBestNow} />
            </div>

            {/* 5-segment relay baton bonus track + split-timer chase strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-hec-line pt-2.5 text-hec-small tabular-nums text-hec-ink-soft" data-speak-chase>
              <div className="inline-flex items-center gap-2">
                {best > 0 ? (
                  <>
                    <MedalGlyph won={beatBestNow} />
                    {beatBestNow ? (
                      <span className="font-medium text-hec-leaf"><T k="best.passed" noVi /></span>
                    ) : (
                      <span><T k="best.beat" vars={{ n: best }} noVi /></span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-hec-ink">
                    <MedalGlyph won={false} />
                    <span>{log.rights} / {log.answers.length}</span>
                  </span>
                )}
              </div>

              {!timeUp && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {Array.from({ length: SPRINT_BONUS_EVERY }, (_, seg) => (
                      <span
                        key={seg}
                        className={cn(
                          "h-2.5 w-5 -skew-x-12 rounded-hec-sm border transition-colors duration-hec-1 ease-hec",
                          seg < lapFilled
                            ? "border-hec-brass bg-hec-brass-fill"
                            : "border-hec-line-strong bg-hec-sunken",
                        )}
                      />
                    ))}
                  </div>
                  <span><T k="bonus.next" vars={{ n: toBonus }} noVi /></span>
                </div>
              )}
            </div>
          </div>

          {/* Brisk Relay-Card Framing */}
          <div className="relative w-full rounded-hec-lg border border-hec-line-strong border-l-4 border-l-hec-brass bg-hec-raised/35 p-4 shadow-hec-1 sm:p-6">
            <TaskTurn
              key={item.id} item={item} ear={ear} readAloud={readAloud} timeUp={timeUp}
              onPhase={(p) => { live.current.phase = p; }} onVerdict={onVerdict}
            >
              {judged && !timeUp && <button type="button" className={BUTTON_QUIET} onClick={advance}><T k="next" /></button>}
            </TaskTurn>
          </div>
        </div>
      ) : null}
      {log.run >= 3 && !still && <p className="sr-only" aria-live="polite"><T k="run" vars={{ n: log.run }} noVi /></p>}
    </Stage>
  );
}
