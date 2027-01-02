/**
 * The end of a home game: the result is saved once (the database gives the class points, coins and streak and
 * says what it gave), the win scene plays, and the tasks that were missed are shown with their right words:
 * they open the next game.
 *
 * A save that fails says so and offers to try again; the answers are kept on this screen until it works, so a
 * dropped connection never throws a game away.
 *
 * Game feel (11 Dec 2026): a fanfare for a good game and another for a new best; the best run; a new speaker rank;
 * a near miss named ("only 40 points from your best"); the streak that tomorrow brings; and "Play again" first.
 * Every comparison is with the child's own past, never with a classmate.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Award, Coins, Flame, Sparkles, Star, TrendingUp, Zap } from "lucide-react";
import { BUTTON_BRASS, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { newPlayId, type FinishResult, type HomeGame, type SpeakStore } from "@/lib/speakGames/api";
import { TREASURE_TASKS, modelAnswer, nearBest, speakerRank, type GameLog } from "@/lib/speakGames/games";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { sfx } from "@/lib/speakGames/sfx";
import { Stage } from "./Stage";
import { T, en } from "./text";

const WinPlayer = lazy(() => import("./remotion/WinPlayer"));

export function Results({
  game, log, seconds, store, bank, canPlayAgain, onAgain, onHome, bestBefore = 0, saidBefore = 0,
}: {
  game: HomeGame;
  log: GameLog;
  seconds: number;
  store: SpeakStore;
  bank: SpeakItem[];
  /** false when today's minutes are used up */
  canPlayAgain: (r: FinishResult) => boolean;
  onAgain: () => void;
  onHome: () => void;
  /** the child's best in this game before this one (0: none yet) */
  bestBefore?: number;
  /** everything said right before this game, for the speaker rank */
  saidBefore?: number;
}) {
  const [saved, setSaved] = useState<FinishResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const once = useRef(false);
  const playId = useRef(newPlayId());

  const save = useCallback(async () => {
    setSaving(true);
    setFailed(false);
    try {
      setSaved(await store.finish(game, seconds, log.score, log.coins, log.answers, playId.current));
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }, [store, game, seconds, log]);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void save();
  }, [save]);

  const tasks = log.answers.length;
  const good = tasks > 0 && log.rights / tasks >= 0.5;

  // one fanfare as the screen opens for a good game; the new best gets its own once the database has said so
  useEffect(() => { if (good) sfx.win(); }, [good]);
  const bestHeard = useRef(false);
  useEffect(() => {
    if (!saved?.newBest || bestHeard.current) return;
    bestHeard.current = true;
    setTimeout(() => sfx.best(), 700);
  }, [saved]);

  const near = nearBest(log.score, bestBefore);
  const rankBefore = speakerRank(saidBefore), rankNow = speakerRank(saidBefore + log.rights);
  const rankUp = rankNow.index > rankBefore.index;
  const perfect = game === "treasure" && tasks >= TREASURE_TASKS && log.rights === tasks;
  // the last word on each task: one missed and then said right is not listed
  const lastOk = new Map<string, boolean>();
  for (const a of log.answers) lastOk.set(a.id, a.ok);
  const missed = [...lastOk].filter(([, ok]) => !ok).map(([id]) => bank.find((b) => b.id === id)).filter((b): b is SpeakItem => !!b && !!modelAnswer(b)).slice(0, 5);
  const said = en("end.said", { right: log.rights, tasks });

  return (
    <Stage title={en(`${game}.name` as const)} onQuit={onHome}>
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 text-center">
        <h2 className="font-display text-hec-h1 font-medium text-hec-ink"><T k={perfect ? "treasure.perfect" : good ? "end.title" : "end.title.low"} /></h2>
        <Suspense fallback={<div className="w-full rounded-hec-lg border border-hec-line bg-hec-surface" style={{ aspectRatio: "800 / 450" }} />}>
          <WinPlayer score={log.score} rights={log.rights} tasks={tasks} coins={log.coins} label={en("end.score")} line={said} />
        </Suspense>
        <p className="sr-only" role="status">{en("end.score")}: {log.score}. {said}.</p>

        {saved && (
          <ul className="flex flex-wrap items-center justify-center gap-2 text-hec-body" data-speak-saved>
            {saved.newBest && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-brass/50 px-3 py-1.5 font-medium text-hec-brass"><Sparkles className="h-4 w-4" aria-hidden="true" /><T k="end.best" noVi /></li>}
            {saved.pointsAwarded > 0 && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-line-strong px-3 py-1.5 font-medium text-hec-ink"><Star className="h-4 w-4" aria-hidden="true" /><T k="end.points" vars={{ n: saved.pointsAwarded }} noVi /></li>}
            {saved.coinsEarned > 0 && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-line-strong px-3 py-1.5 font-medium text-hec-ink"><Coins className="h-4 w-4" aria-hidden="true" /><T k="end.coins" vars={{ n: saved.coinsEarned }} noVi /></li>}
            {rankUp && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-leaf/60 px-3 py-1.5 font-medium text-hec-leaf" data-speak-rank-up><Award className="h-4 w-4" aria-hidden="true" /><T k="rank.up" vars={{ name: en(rankNow.key as SpeakCopyKey) }} noVi /></li>}
            {log.bestRun >= 3 && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-line-strong px-3 py-1.5 font-medium text-hec-ink"><Zap className="h-4 w-4" aria-hidden="true" /><T k="end.run" vars={{ n: log.bestRun }} noVi /></li>}
            {saved.streakGrew && <li className="inline-flex items-center gap-1.5 rounded-full border border-hec-line-strong px-3 py-1.5 font-medium text-hec-ink"><Flame className="h-4 w-4" aria-hidden="true" /><T k={saved.streak === 1 ? "end.streak.one" : "end.streak"} vars={{ n: saved.streak }} noVi /></li>}
          </ul>
        )}
        {saved && store.saves && saved.pointsAwarded === 0 && log.rights > 0 && (
          <p className="max-w-prose text-hec-small text-hec-ink-soft"><T k="end.points.cap" /></p>
        )}
        {saved && saved.skill - saved.skillBefore >= 2 && (
          <p className="inline-flex max-w-prose items-start gap-2 text-left text-hec-small text-hec-ink-soft"><TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" /><T k="end.level.up" /></p>
        )}
        {failed && (
          <div role="alert" className="flex flex-col items-center gap-2 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
            <T k="end.save.fail" />
            <button type="button" className={BUTTON_SECONDARY} disabled={saving} onClick={() => void save()}><T k="end.save.retry" /></button>
          </div>
        )}

        {missed.length > 0 && (
          <section className="w-full rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left sm:p-5">
            <h3 className="text-hec-small font-medium text-hec-ink-soft"><T k="end.missed" /></h3>
            <ul className="mt-2 space-y-1.5">
              {missed.map((m) => <li key={m.id} className="font-display text-hec-h3 text-hec-ink">{modelAnswer(m)}</li>)}
            </ul>
          </section>
        )}

        {saved && canPlayAgain(saved) && near !== null && !saved.newBest && (
          <p className="text-hec-h3 font-medium text-hec-brass" data-speak-near><T k="end.near" vars={{ n: near }} /></p>
        )}
        {saved && saved.streakGrew && <p className="text-hec-small text-hec-ink-soft"><T k="end.tomorrow" vars={{ n: saved.streak + 1 }} /></p>}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {saved && canPlayAgain(saved) && <button type="button" autoFocus className={BUTTON_BRASS} onClick={onAgain} data-speak-again><T k="end.again" viClassName="text-hec-on-brass/80" /></button>}
          <button type="button" className={BUTTON_SECONDARY} disabled={saving && !failed} onClick={onHome}><T k="end.home" /></button>
        </div>
        {saved && !canPlayAgain(saved) && <p className="max-w-prose text-hec-small text-hec-ink-soft"><T k="today.done" /></p>}
      </div>
    </Stage>
  );
}
