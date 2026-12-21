/**
 * Treasure Talk (Explorer's Illustrated Island Map Trail): ten tasks, no clock. An answer said right opens one of
 * three wooden chests. A missed task goes to the back of the line and returns in the same game (twice at most), and
 * it is filed as missed, so it also opens the next game: the same task keeps coming back until it is said right.
 *
 * Coins buy one thing: another go at a missed task, straight away ("Hear it" first plays the right words for a
 * say-it task). The game's own purse pays first; saved coins pay through the database, which refuses to go
 * below zero.
 *
 * Game feel (11 Dec 2026): a stepping-stone island map trail across the top fills as tasks are won toward the
 * treasure chest; every right answer chimes, a note higher as the run grows; from three right in a row one of the
 * three chests is golden (the most a right answer may bring), so a run is worth keeping. Coins won pop over the
 * stage. Sounds never play while the microphone listens.
 */
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Check, Coins, ListChecks } from "lucide-react";
import { BUTTON_BRASS, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { cn } from "@/lib/utils";
import { useMotionLevel } from "@/components/fx/motion";
import {
  GOLDEN_RUN, POWER_PRICE, TREASURE_RETURNS, TREASURE_TASKS, chestHand, emptyLog, goldenHand, isRunMilestone, logAnswer, modelAnswer, treasureQueue, type GameLog,
} from "@/lib/speakGames/games";
import { sfx } from "@/lib/speakGames/sfx";
import { Cheer, ScorePop, type CheerLine, type Pop } from "./Juice";
import { pickRound } from "@/lib/speakGames/ladder";
import { sayAloud } from "@/lib/speakGames/voice";
import { Chests } from "./Chests";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";
import type { GameProps } from "./types";

function CompassRoseSvg() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0 text-hec-brass" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="17" className="fill-hec-paper" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.5" />
      <circle cx="20" cy="20" r="12" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.55" />
      <polygon points="20,4 23.2,16.8 36,20 23.2,23.2 20,36 16.8,23.2 4,20 16.8,16.8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="20,5 22.4,17.6 20,20 17.6,17.6" fill="currentColor" />
      <circle cx="20" cy="20" r="2.2" className="fill-hec-paper" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function TrailChestGoalSvg({ goldenReady }: { goldenReady: boolean }) {
  return (
    <svg
      viewBox="0 0 44 38"
      className={cn("h-9 w-10 shrink-0 transition-colors duration-hec-2 ease-hec", goldenReady ? "text-hec-brass" : "text-hec-ink-soft")}
      fill="none"
      aria-hidden="true"
    >
      <rect x="5" y="17" width="34" height="16" rx="3" className={goldenReady ? "fill-hec-brass-fill/30" : "fill-hec-raised"} stroke="currentColor" strokeWidth="2" />
      <path d="M5 17 V12 a7 7 0 0 1 7 -7 h20 a7 7 0 0 1 7 7 V17 Z" className={goldenReady ? "fill-hec-brass/25" : "fill-hec-paper"} stroke="currentColor" strokeWidth="2" />
      <line x1="13" y1="6" x2="13" y2="33" stroke="currentColor" strokeWidth="1.8" />
      <line x1="31" y1="6" x2="31" y2="33" stroke="currentColor" strokeWidth="1.8" />
      <rect x="19" y="16" width="6" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function TreasureTalk({
  bank, skill, mastery, focusUnit, readAloud, ear, savedCoins, store, playerBadge, onEnd,
}: GameProps & { playerBadge?: ReactNode }) {
  const still = useMotionLevel() !== "full";
  const [queue, setQueue] = useState<SpeakItem[]>(() =>
    pickRound(bank, { count: TREASURE_TASKS, skill, mastery, now: new Date(), focusUnit, seed: Date.now() % 100000 }));
  const [go, setGo] = useState(0); // another go at the same task
  const [log, setLog] = useState<GameLog>(emptyLog);
  const [saved, setSaved] = useState(savedCoins);
  const [last, setLast] = useState<TurnResult | null>(null);
  const [paying, setPaying] = useState(false);
  const live = useRef({ log: emptyLog(), returns: {} as Record<string, number>, started: performance.now(), ended: false, seed: Date.now() % 9973, cleared: 0 });
  const [pop, setPop] = useState<Pop | null>(null);
  const [cheer, setCheer] = useState<CheerLine | null>(null);
  const cheers = useRef(0);
  const say = useCallback((content: ReactNode, tone?: CheerLine["tone"]) => setCheer({ id: ++cheers.current, content, tone }), []);

  const item = queue[0] ?? null;

  const end = useCallback(() => {
    const l = live.current;
    if (l.ended) return;
    l.ended = true;
    onEnd(l.log, (performance.now() - l.started) / 1000);
  }, [onEnd]);

  const onVerdict = useCallback((r: TurnResult) => {
    if (!item) return;
    const l = live.current;
    l.log = logAnswer(l.log, item, r.verdict, { runCounts: false });
    setLog(l.log);
    setLast(r);
    if (r.verdict.ok) {
      sfx.right(l.log.run);
      if (l.log.run === GOLDEN_RUN) say(<T k="golden.ready" noVi />);
      else if (isRunMilestone(l.log.run)) say(<T k="cheer.more" vars={{ n: l.log.run }} noVi />);
    } else {
      sfx.miss();
    }
  }, [item, say]);

  const move = useCallback((ok: boolean) => {
    if (!item) return;
    const l = live.current;
    const before = l.returns[item.id] ?? 0;
    if (!ok) l.returns[item.id] = before + 1;
    const rest = treasureQueue(queue, item, ok, before);
    if (!rest.includes(item)) l.cleared += 1;
    setLast(null);
    setGo(0);
    if (rest.length === 0) { end(); return; }
    setQueue(rest);
  }, [item, queue, end]);

  const onChest = useCallback((coins: number, golden: boolean) => {
    const l = live.current;
    l.log = { ...l.log, coins: l.log.coins + coins };
    setLog(l.log);
    setPop({ id: l.log.answers.length, text: `+${coins}` });
    if (golden) say(<T k="golden.won" vars={{ n: coins }} noVi />, "leaf");
    move(true);
  }, [move, say]);

  const again = useCallback(async () => {
    if (!item || paying) return;
    const l = live.current;
    setPaying(true);
    try {
      if (l.log.coins >= POWER_PRICE) {
        l.log = { ...l.log, coins: l.log.coins - POWER_PRICE };
        setLog(l.log);
      } else {
        setSaved(await store.spend(POWER_PRICE));
      }
      const model = modelAnswer(item);
      if (model) await sayAloud(model, { slow: true });
      setLast(null);
      setGo((g) => g + 1);
    } catch {
      setSaved(0); // the database said no: show that there is nothing to spend
    } finally {
      setPaying(false);
    }
  }, [item, paying, store]);

  const canPay = log.coins >= POWER_PRICE || saved >= POWER_PRICE;
  const dealt = last?.verdict.ok ? chestHand(last.verdict.stars, live.current.seed + log.answers.length) : null;
  const hand = dealt && log.run >= GOLDEN_RUN ? goldenHand(dealt) : dealt ? { hand: dealt, golden: null } : null;
  const cleared = live.current.cleared;
  const trail = cleared + queue.length;
  const comesBack = !!item && (live.current.returns[item.id] ?? 0) < TREASURE_RETURNS;
  const goldenReady = log.run >= GOLDEN_RUN;

  return (
    <Stage
      theme="treasure"
      title={en("treasure.name")}
      onQuit={end}
      playerBadge={playerBadge}
      overlay={<><ScorePop pop={pop} /><Cheer cheer={cheer} onDone={() => setCheer(null)} /></>}
      bar={
        <>
          <BarFigure icon={<ListChecks className="h-4 w-4" />} value={queue.length} label={en("tasks.left", { n: queue.length })} />
          <BarFigure tone="brass" icon={<Coins className="h-4 w-4" />} value={log.coins} label={en("coins", { n: log.coins })} />
        </>
      }
    >
      <div className="flex w-full max-w-2xl flex-col items-center gap-4">
        {/* Explorer's Stepping-Stone Island Map Trail */}
        <div
          className="relative flex w-full flex-col gap-2.5 rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface p-3.5 shadow-hec-1 sm:p-4"
          data-speak-trail
        >
          <div className="flex items-center gap-3">
            <CompassRoseSvg />
            <ol
              className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-y-2"
              aria-label={en("tasks.left", { n: queue.length })}
            >
              {Array.from({ length: trail }, (_, i) => {
                const won = i < cleared;
                const here = i === cleared;
                return (
                  <li key={i} className="inline-flex items-center">
                    {i > 0 && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "w-2.5 border-t-2 border-dashed sm:w-4",
                          i <= cleared ? "border-hec-brass" : "border-hec-line-strong",
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "inline-flex h-7 w-7 items-center justify-center rounded-full border text-hec-caption font-semibold tabular-nums transition-all duration-hec-2 ease-hec",
                        won
                          ? "border-hec-brass bg-hec-brass-fill text-hec-on-brass shadow-hec-1"
                          : here
                            ? cn(
                                "border-2 border-hec-brass bg-hec-brass/20 text-hec-brass ring-2 ring-hec-brass/35",
                                !still && "scale-110",
                              )
                            : "border-hec-line-strong bg-hec-sunken text-hec-ink-faint",
                      )}
                    >
                      {won ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
                    </span>
                  </li>
                );
              })}
            </ol>
            <TrailChestGoalSvg goldenReady={goldenReady} />
          </div>

          {log.run > 0 && log.run < GOLDEN_RUN && !last && (
            <p className="border-t border-dashed border-hec-line pt-2 text-center text-hec-small tabular-nums text-hec-ink-soft">
              <T k="golden.next" vars={{ n: GOLDEN_RUN - log.run }} noVi />
            </p>
          )}
          {goldenReady && !last && (
            <p className="border-t border-dashed border-hec-brass/40 pt-2 text-center text-hec-small font-medium text-hec-brass">
              <T k="golden.ready" noVi />
            </p>
          )}
        </div>

        {/* Cartographic Field-Chart Task Frame */}
        {item && (
          <div className="relative w-full rounded-hec-lg border-2 border-hec-line-strong bg-hec-raised/35 p-4 shadow-hec-1 sm:p-6">
            <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 border-l-2 border-t-2 border-hec-brass/60" />
            <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 border-r-2 border-t-2 border-hec-brass/60" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-hec-brass/60" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 border-b-2 border-r-2 border-hec-brass/60" />

            <TaskTurn key={`${item.id}:${go}:${live.current.returns[item.id] ?? 0}`} item={item} ear={ear} readAloud={readAloud} onVerdict={onVerdict}>
              {last?.verdict.ok && hand && <Chests hand={hand.hand} golden={hand.golden} onPicked={onChest} />}
              {last && !last.verdict.ok && (
                <div className="flex flex-col items-center gap-3">
                  {comesBack && <p className="text-hec-small text-hec-ink-soft"><T k="comes.back" /></p>}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {canPay ? (
                      <button type="button" className={BUTTON_SECONDARY} disabled={paying} onClick={() => void again()}>
                        <T k={modelAnswer(item) ? "power.hear" : "power.again"} vars={{ n: POWER_PRICE }} />
                      </button>
                    ) : (
                      <p className="text-hec-caption text-hec-ink-faint"><T k="power.none" /></p>
                    )}
                    <button type="button" className={BUTTON_BRASS} onClick={() => move(false)}><T k="next" viClassName="text-hec-on-brass/80" /></button>
                  </div>
                  {saved > 0 && <p className="text-hec-caption tabular-nums text-hec-ink-faint"><T k="coins.saved" vars={{ n: saved }} noVi /></p>}
                </div>
              )}
            </TaskTurn>
          </div>
        )}
      </div>
    </Stage>
  );
}
