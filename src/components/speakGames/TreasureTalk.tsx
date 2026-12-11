/**
 * Treasure Talk (the collect-and-keep game): ten tasks, no clock. An answer said right opens one of three chests.
 * A missed task goes to the back of the line and returns in the same game (twice at most), and it is filed as
 * missed, so it also opens the next game: the same task keeps coming back until it is said right.
 *
 * Coins buy one thing: another go at a missed task, straight away ("Hear it" first plays the right words for a
 * say-it task). The game's own purse pays first; saved coins pay through the database, which refuses to go
 * below zero.
 */
import { useCallback, useRef, useState } from "react";
import { Coins, ListChecks } from "lucide-react";
import { BUTTON_BRASS, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { POWER_PRICE, TREASURE_RETURNS, TREASURE_TASKS, chestHand, emptyLog, logAnswer, modelAnswer, treasureQueue, type GameLog } from "@/lib/speakGames/games";
import { pickRound } from "@/lib/speakGames/ladder";
import { sayAloud } from "@/lib/speakGames/voice";
import { Chests } from "./Chests";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";
import type { GameProps } from "./types";

export function TreasureTalk({ bank, skill, mastery, focusUnit, readAloud, ear, savedCoins, store, onEnd }: GameProps) {
  const [queue, setQueue] = useState<SpeakItem[]>(() =>
    pickRound(bank, { count: TREASURE_TASKS, skill, mastery, now: new Date(), focusUnit, seed: Date.now() % 100000 }));
  const [go, setGo] = useState(0); // another go at the same task
  const [log, setLog] = useState<GameLog>(emptyLog);
  const [saved, setSaved] = useState(savedCoins);
  const [last, setLast] = useState<TurnResult | null>(null);
  const [paying, setPaying] = useState(false);
  const live = useRef({ log: emptyLog(), returns: {} as Record<string, number>, started: performance.now(), ended: false, seed: Date.now() % 9973 });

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
  }, [item]);

  const move = useCallback((ok: boolean) => {
    if (!item) return;
    const l = live.current;
    const before = l.returns[item.id] ?? 0;
    if (!ok) l.returns[item.id] = before + 1;
    const rest = treasureQueue(queue, item, ok, before);
    setLast(null);
    setGo(0);
    if (rest.length === 0) { end(); return; }
    setQueue(rest);
  }, [item, queue, end]);

  const onChest = useCallback((coins: number) => {
    const l = live.current;
    l.log = { ...l.log, coins: l.log.coins + coins };
    setLog(l.log);
    move(true);
  }, [move]);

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
  const comesBack = !!item && (live.current.returns[item.id] ?? 0) < TREASURE_RETURNS;

  return (
    <Stage
      title={en("treasure.name")}
      onQuit={end}
      bar={
        <>
          <BarFigure icon={<ListChecks className="h-4 w-4" />} value={queue.length} label={en("tasks.left", { n: queue.length })} />
          <BarFigure tone="brass" icon={<Coins className="h-4 w-4" />} value={log.coins} label={en("coins", { n: log.coins })} />
        </>
      }
    >
      {item && (
        <TaskTurn key={`${item.id}:${go}:${live.current.returns[item.id] ?? 0}`} item={item} ear={ear} readAloud={readAloud} onVerdict={onVerdict}>
          {last?.verdict.ok && <Chests hand={chestHand(last.verdict.stars, live.current.seed + log.answers.length)} onPicked={onChest} />}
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
      )}
    </Stage>
  );
}
