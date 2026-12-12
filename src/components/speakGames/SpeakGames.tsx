/**
 * The speaking games for one child in one class: the games home (streak, coins, today's minutes, the two games,
 * what to play with), then a game on the stage, then its result. The same component serves the signed-in page
 * and the no-sign-in preview; only the `store` differs (the school's database, or a record in the page's memory).
 *
 * The microphone is asked for by the child's own tap on Play (a browser gives it only to a tap), is open only
 * while a game is, and is closed the moment the game ends.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Coins, Flame, Gem, Hourglass, Mic, Shapes, Star, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { PipImage } from "@/components/fx/PipImage";
import { BUTTON_BRASS, BUTTON_SECONDARY, CARD, FOCUS } from "@/components/student/nova/ivory";
import { PHOTO_CREDITS } from "@/lib/lessonDecks/pictures";
import type { FinishResult, HomeGame, SpeakState, SpeakStore } from "@/lib/speakGames/api";
import { coachLessons, nextRule, ruleProgress, type CoachLesson } from "@/lib/speakGames/coach";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { SPRINT_KINDS, minutesLeft, speakerRank, type GameLog } from "@/lib/speakGames/games";
import { unitProgress } from "@/lib/speakGames/ladder";
import { readsAloud } from "@/lib/speakGames/level";
import { openEar, type Ear, type EarProblem } from "@/lib/speakGames/listen";
import { pipTopic, type PipLine, type PipTopic } from "@/lib/speakGames/pip";
import { useClassBank, type GameClass } from "@/lib/speakGames/useClassBank";
import { GrammarCoach } from "./GrammarCoach";
import { Results } from "./Results";
import { SpeakSprint } from "./SpeakSprint";
import { TeachPip } from "./TeachPip";
import { TreasureTalk } from "./TreasureTalk";
import { T, en } from "./text";

const PROBLEM: Record<EarProblem, [SpeakCopyKey, SpeakCopyKey]> = {
  "no-mic": ["mic.none", "mic.none.body"],
  denied: ["mic.denied", "mic.denied.body"],
  "no-engine": ["mic.engine", "mic.engine.body"],
  "in-app-browser": ["mic.inapp", "mic.inapp.body"],
};

type Mode =
  | { at: "home" }
  | { at: "game"; game: HomeGame; ear: Ear; round: number; rule?: CoachLesson }
  | { at: "pip"; ear: Ear; topic: PipTopic }
  | { at: "result"; game: HomeGame; log: GameLog; seconds: number; rule?: CoachLesson };

const unitKey = (classId: string) => `hec-speak-unit:${classId}`;

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2 rounded-full border border-hec-line-strong bg-hec-raised px-4 py-2 text-hec-small font-medium text-hec-ink">
      <span aria-hidden="true" className="inline-flex text-hec-brass">{icon}</span>
      {children}
    </li>
  );
}

export function SpeakGames({
  store, storeKey, cls, nowDeckId, pip, preview = false, typed = false, allowed,
}: {
  /** the games this child's teacher has set (owner, 11 Dec 2026: only the teacher assigns); left out, every game shows (the teacher's preview) */
  allowed?: string[];
  store: SpeakStore;
  /** Teach Pip for this child; left out, the page has no Pip */
  pip?: PipLine;
  /** names the record in the page's cache: the child and the class */
  storeKey: string;
  cls: GameClass;
  /** the deck the teacher last presented to this class, when known */
  nowDeckId: string | null;
  /** the no-sign-in preview: the browser's own listening, never the school's Azure key */
  preview?: boolean;
  /** no microphone: a text box plays the voice (preview and tests) */
  typed?: boolean;
}) {
  const qc = useQueryClient();
  const [chosenUnit, setChosenUnit] = useState<number | null>(() => {
    try { const v = Number(localStorage.getItem(unitKey(cls.id))); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
  });
  const book = useClassBank(cls, nowDeckId, chosenUnit);
  const state = useQuery({ queryKey: ["speak-state", storeKey], queryFn: () => store.load(), staleTime: 30_000 });
  const week = useQuery({ queryKey: ["speak-week", storeKey], queryFn: () => store.classWeek(), staleTime: 5 * 60_000, enabled: store.saves });
  const pipHome = useQuery({ queryKey: ["speak-pip", storeKey], queryFn: () => pip!.home(), staleTime: 30_000, enabled: !!pip });
  const [mode, setMode] = useState<Mode>({ at: "home" });
  const [problem, setProblem] = useState<EarProblem | null>(null);
  const [opening, setOpening] = useState<HomeGame | "pip" | null>(null);
  const earRef = useRef<Ear | null>(null);

  const closeEar = useCallback(() => { earRef.current?.close(); earRef.current = null; }, []);
  useEffect(() => closeEar, [closeEar]);

  const play = useCallback(async (game: HomeGame, rule?: CoachLesson) => {
    if (opening) return;
    setOpening(game);
    setProblem(null);
    closeEar();
    const ear = await openEar({ preview, typed });
    setOpening(null);
    if (typeof ear === "string") { setProblem(ear); return; }
    earRef.current = ear;
    setMode((m) => ({ at: "game", game, ear, rule, round: m.at === "game" ? m.round + 1 : Date.now() }));
  }, [opening, closeEar, preview, typed]);

  const teach = useCallback(async (topic: PipTopic) => {
    if (opening) return;
    setOpening("pip");
    setProblem(null);
    closeEar();
    const ear = await openEar({ preview, typed });
    setOpening(null);
    if (typeof ear === "string") { setProblem(ear); return; }
    earRef.current = ear;
    setMode({ at: "pip", ear, topic });
  }, [opening, closeEar, preview, typed]);

  const onEnd = useCallback((game: HomeGame, rule?: CoachLesson) => (log: GameLog, seconds: number) => {
    closeEar();
    // Stopped before anything was said: there is nothing to save or show.
    setMode(log.answers.length === 0 ? { at: "home" } : { at: "result", game, log, seconds, rule });
  }, [closeEar]);

  const home = useCallback(() => {
    setMode({ at: "home" });
    void qc.invalidateQueries({ queryKey: ["speak-state", storeKey] });
    void qc.invalidateQueries({ queryKey: ["speak-week", storeKey] });
    void qc.invalidateQueries({ queryKey: ["speak-pip", storeKey] });
  }, [qc, storeKey]);

  const s: SpeakState | undefined = state.data;
  const progress = useMemo(() => (s ? unitProgress(book.bank, s.mastery) : []), [book.bank, s]);
  const sprintReady = useMemo(() => book.bank.some((b) => SPRINT_KINDS.includes(b.kind)), [book.bank]);
  const topic = useMemo(() => pipTopic(book.focus, book.level, book.bank), [book.focus, book.level, book.bank]);
  // Grammar Coach: the rules of the unit in play that have enough to say aloud (none for a first-words class).
  const rules = useMemo(() => (book.focus ? coachLessons(book.focus, book.bank) : []), [book.focus, book.bank]);
  const startRule = useMemo(() => (s ? nextRule(rules, s.mastery) : null), [rules, s]);

  if (book.status === "none") {
    return <EmptyState kind="processing" title={<T k="noBook" />} body={<T k="noBook.body" />} />;
  }
  if (!s) {
    return state.isError
      ? <ErrorState title={<T k="end.save.fail" />} onRetry={() => { void state.refetch(); }} retrying={state.isFetching} />
      : <SkeletonRows rows={4} label={en("loading")} />;
  }
  if (book.status === "loading" && mode.at === "home") {
    return <SkeletonRows rows={4} label={en("loading")} />;
  }

  const left = minutesLeft(s.secondsToday, s.limits.secondsADay);
  const dayDone = store.saves && left <= 0;
  const canPlayAgain = (r: FinishResult) => !store.saves || minutesLeft(r.secondsToday, s.limits.secondsADay) > 0;
  const common = { bank: book.bank, skill: s.skill, mastery: s.mastery, focusUnit: book.focusUnit, readAloud: readsAloud(book.level), savedCoins: s.coins, store };

  if (mode.at === "game" && mode.game === "grammar") {
    if (!mode.rule) return null;
    return <GrammarCoach key={mode.round} {...common} rule={mode.rule} ear={mode.ear} onEnd={onEnd("grammar", mode.rule)} />;
  }
  if (mode.at === "game") {
    const Game = mode.game === "sprint" ? SpeakSprint : TreasureTalk;
    return <Game key={mode.round} {...common} best={s.best[mode.game] ?? 0} ear={mode.ear} onEnd={onEnd(mode.game)} />;
  }
  if (mode.at === "pip" && pip) {
    return <TeachPip line={pip} topic={mode.topic} ear={mode.ear} onEnd={() => { closeEar(); home(); }} />;
  }
  if (mode.at === "result") {
    return (
      <Results
        game={mode.game} log={mode.log} seconds={mode.seconds} store={store} bank={mode.rule ? [...book.bank, ...mode.rule.tasks] : book.bank}
        bestBefore={s.best[mode.game] ?? 0} saidBefore={s.saidRight}
        canPlayAgain={canPlayAgain}
        onAgain={() => { void qc.invalidateQueries({ queryKey: ["speak-state", storeKey] }); void play(mode.game, mode.rule); }}
        onHome={home}
      />
    );
  }

  const everyGame: { game: HomeGame; name: SpeakCopyKey; body: SpeakCopyKey; icon: React.ReactNode; ready: boolean }[] = [
    { game: "sprint", name: "sprint.name", body: "sprint.body", icon: <Timer className="h-7 w-7" />, ready: sprintReady },
    { game: "treasure", name: "treasure.name", body: "treasure.body", icon: <Gem className="h-7 w-7" />, ready: book.bank.length > 0 },
  ];
  const games = everyGame.filter((g) => !allowed || allowed.includes(g.game));
  const may = (game: string) => !allowed || allowed.includes(game);
  const [problemTitle, problemBody] = problem ? PROBLEM[problem] : [null, null];
  const rank = speakerRank(s.saidRight);
  const streakAtRisk = s.streak > 0 && !s.playedToday && store.saves;

  return (
    <div className="space-y-8" data-speak-home>
      <div className="flex flex-wrap items-center gap-4">
        <PipImage pose={s.streak > 0 ? "excited" : "hello"} size={84} />
        <ul className="flex flex-1 flex-wrap gap-2">
          <Chip icon={<Flame className="h-4 w-4" />}>{s.streak > 0 ? <T k={s.streak === 1 ? "streak.one" : "streak"} vars={{ n: s.streak }} noVi /> : <T k="streak.none" noVi />}</Chip>
          <Chip icon={<Coins className="h-4 w-4" />}><T k="coins" vars={{ n: s.coins }} noVi /></Chip>
          {store.saves && <Chip icon={<Hourglass className="h-4 w-4" />}><T k="today.left" vars={{ n: left }} noVi /></Chip>}
          {store.saves && <Chip icon={<Star className="h-4 w-4" />}><T k="points.today" vars={{ n: s.pointsToday, max: s.limits.pointsADay }} noVi /></Chip>}
        </ul>
      </div>

      {/* the speaker rank: from everything ever said right, so it only grows (never a score, never a classmate) */}
      <section className={cn(CARD, "flex items-center gap-4 shadow-hec-1 transition-shadow duration-hec-2 ease-hec hover:shadow-hec-2")} data-speak-rank>
        <span aria-hidden="true" className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-hec-brass-fill text-hec-on-brass shadow-hec-1"><Award className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="flex flex-wrap items-baseline gap-x-2 text-hec-small text-hec-ink-soft">
            <T k="rank.title" noVi />
            <span className="font-display text-hec-h3 font-medium text-hec-ink">{en(rank.key as SpeakCopyKey)}</span>
          </p>
          <div className="h-2.5 overflow-hidden rounded-full bg-hec-line" aria-hidden="true">
            <div className="h-full origin-left rounded-full bg-hec-brass-fill transition-transform duration-hec-3 ease-hec" style={{ transform: `scaleX(${Math.max(0.02, rank.share)})` }} />
          </div>
          <p className="text-hec-caption tabular-nums text-hec-ink-soft">
            {rank.nextKey ? <T k="rank.next" vars={{ n: rank.toNext, name: en(rank.nextKey as SpeakCopyKey) }} noVi /> : <T k="rank.top" noVi />}
          </p>
        </div>
      </section>

      {streakAtRisk && !dayDone && (
        <p className="flex items-center gap-2 rounded-hec-md border border-hec-brass/50 bg-hec-brass/10 px-4 py-3 text-hec-body font-medium text-hec-ink" data-speak-streak-keep>
          <Flame className="h-5 w-5 shrink-0 text-hec-brass" aria-hidden="true" />
          <T k="streak.keep" vars={{ n: s.streak }} />
        </p>
      )}

      {dayDone ? (
        <EmptyState kind="none" icon={null} title={<T k="today.done" />} body={<T k="today.done.body" />} />
      ) : games.length === 0 ? null : (
        <div className="grid gap-4 sm:grid-cols-2">
          {games.map((g) => (
            <section key={g.game} className={cn(CARD, "flex flex-col gap-3 transition-all duration-hec-2 ease-hec hover:-translate-y-0.5 hover:shadow-hec-2")}>
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass shadow-hec-1">{g.icon}</span>
                <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k={g.name} /></h2>
              </div>
              <p className="flex-1 text-hec-body text-hec-ink-soft"><T k={g.body} /></p>
              <div className="flex items-center justify-between gap-3">
                <span className="text-hec-small tabular-nums text-hec-ink-soft">{s.best[g.game] ? <T k="best" vars={{ n: s.best[g.game] ?? 0 }} noVi /> : null}</span>
                <button type="button" className={BUTTON_BRASS} disabled={!g.ready || opening !== null} onClick={() => void play(g.game)} data-speak-play={g.game}>
                  <Mic className="h-5 w-5" aria-hidden="true" />
                  <T k="play" viClassName="text-hec-on-brass/80" />
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      {!dayDone && rules.length > 0 && may("grammar") && (
        <section className={cn(CARD, "flex flex-col gap-4")} data-coach-card>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass"><Shapes className="h-7 w-7" /></span>
            <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k="grammar.name" /></h2>
          </div>
          <p className="text-hec-body text-hec-ink-soft"><T k="grammar.body" /></p>
          <ul className="divide-y divide-hec-line border-y border-hec-line" aria-label={en("grammar.rules")}>
            {rules.map((r) => {
              const p = ruleProgress(r, s.mastery);
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-medium text-hec-ink">{r.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-hec-small tabular-nums text-hec-ink-soft">
                      <span className="inline-flex gap-0.5" aria-label={en("grammar.stars", { n: p.stars })}>
                        {[1, 2, 3].map((n) => <Star key={n} className={cn("h-4 w-4", n <= p.stars ? "fill-hec-brass text-hec-brass" : "text-hec-line-strong")} aria-hidden="true" />)}
                      </span>
                      {p.tried === 0
                        ? <T k={r.id === startRule?.id ? "grammar.rule.next" : "grammar.rule.new"} noVi />
                        : <T k="grammar.rule.progress" vars={{ tried: p.tried, all: p.tasks, kept: p.learned }} noVi />}
                    </p>
                  </div>
                  <button type="button" className={r.id === startRule?.id ? BUTTON_BRASS : BUTTON_SECONDARY} disabled={opening !== null} onClick={() => void play("grammar", r)} data-coach-play={r.id}>
                    <Mic className="h-5 w-5" aria-hidden="true" />
                    <T k="play" viClassName={r.id === startRule?.id ? "text-hec-on-brass/80" : undefined} />
                  </button>
                </li>
              );
            })}
          </ul>
          {s.best.grammar ? <p className="text-hec-small tabular-nums text-hec-ink-soft"><T k="best" vars={{ n: s.best.grammar }} noVi /></p> : null}
        </section>
      )}

      {/* Teach Pip asks about a unit's big idea; a first-words class (photos only) has none, so no card. */}
      {pip && pipHome.data?.enabled && !book.firstWords && may("pip") && (
        <section className={cn(CARD, "flex flex-col gap-4 sm:flex-row sm:items-center")} data-pip-card>
          <PipImage pose="encouraging" size={96} still />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k="pip.name" /></h2>
            {pipHome.data.today && pipHome.data.today.status !== "open" ? (
              <p className="text-hec-body text-hec-ink-soft"><T k="pip.done.today" /></p>
            ) : !topic ? (
              <p className="text-hec-body text-hec-ink-soft"><T k="pip.none" /></p>
            ) : (
              <>
                <p className="text-hec-body text-hec-ink-soft"><T k="pip.body" /></p>
                <p className="text-hec-small font-medium text-hec-ink"><T k="pip.about" vars={{ title: topic.title }} noVi /></p>
              </>
            )}
          </div>
          {topic && !(pipHome.data.today && pipHome.data.today.status !== "open") && (
            <button type="button" className={cn(BUTTON_BRASS, "shrink-0")} disabled={opening !== null} onClick={() => void teach(topic)} data-pip-start>
              <Mic className="h-5 w-5" aria-hidden="true" />
              <T k={pipHome.data.today ? "pip.resume" : "pip.start"} viClassName="text-hec-on-brass/80" />
            </button>
          )}
        </section>
      )}
      {pip && !pip.saves && !book.firstWords && <p className="text-hec-caption text-hec-ink-soft"><T k="pip.preview" /></p>}

      {problemTitle && problemBody ? (
        <div role="alert" className="rounded-hec-lg border border-hec-warn/40 bg-hec-warn-tint p-4 sm:p-5">
          <p className="text-hec-body font-medium text-hec-ink"><T k={problemTitle} /></p>
          <p className="mt-1 text-hec-small text-hec-ink-soft"><T k={problemBody} /></p>
        </div>
      ) : !dayDone ? (
        <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
          <Mic className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <T k="mic.ask.body" />
        </p>
      ) : null}

      <section className="space-y-3">
        <label className="block text-hec-small font-medium text-hec-ink" htmlFor="speak-unit"><T k="unit.pick" /></label>
        <select
          id="speak-unit"
          value={book.focusUnit ?? ""}
          onChange={(e) => {
            const u = Number(e.target.value);
            setChosenUnit(u);
            try { localStorage.setItem(unitKey(cls.id), String(u)); } catch { /* not remembered; fine */ }
          }}
          className={cn("min-h-hec-target w-full max-w-xl rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink", FOCUS)}
        >
          {book.units.map((u) => (
            <option key={u.unit} value={u.unit}>
              {u.unit}. {u.title}{u.unit === book.nowUnit ? ` (${en("unit.now")})` : ""}
            </option>
          ))}
        </select>
        <ul className="max-w-xl space-y-3">
          {[...progress].reverse().map((p) => {
            const u = book.units.find((x) => x.unit === p.unit);
            return (
              <li key={p.unit}>
                <div className="flex items-baseline justify-between gap-3 text-hec-small">
                  <span className="font-medium text-hec-ink">{p.unit}. {u?.title}</span>
                  <span className="shrink-0 tabular-nums text-hec-ink-soft"><T k="unit.progress" vars={{ said: p.tried, all: p.tasks, kept: p.mastered }} noVi /></span>
                </div>
                <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-hec-line" aria-hidden="true">
                  <div className="absolute inset-0 origin-left rounded-full bg-hec-brass/40 transition-transform duration-hec-3 ease-hec" style={{ transform: `scaleX(${p.tasks ? p.tried / p.tasks : 0})` }} />
                  <div className="absolute inset-0 origin-left rounded-full bg-hec-leaf transition-transform duration-hec-3 ease-hec" style={{ transform: `scaleX(${p.tasks ? p.mastered / p.tasks : 0})` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {pip && pipHome.data && pipHome.data.talks.length > 0 && (
        <section className="max-w-xl space-y-3" data-pip-talks>
          <h2 className="text-hec-small font-medium text-hec-ink"><T k="pip.talks" /></h2>
          <ul className="space-y-3">
            {pipHome.data.talks.map((t) => (
              <li key={t.id} className="rounded-hec-md border border-hec-line bg-hec-raised p-4">
                <p className="flex items-baseline justify-between gap-3 text-hec-small">
                  <span className="font-medium text-hec-ink">{t.unitTitle}</span>
                  <span className="shrink-0 tabular-nums text-hec-ink-soft">{t.day}</span>
                </p>
                {t.status === "reviewed" ? (
                  <div className="mt-2 space-y-1 text-hec-body text-hec-ink">
                    <p className="text-hec-small text-hec-leaf"><T k="pip.learned" vars={{ n: t.learned ?? 0, all: t.ideas }} /></p>
                    {t.note && <p><span className="text-hec-small text-hec-ink-soft"><T k="pip.teacher" noVi /></span> {t.note}</p>}
                  </div>
                ) : (
                  <p className="mt-2 text-hec-small text-hec-ink-soft"><T k="pip.waiting" /></p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="space-y-1 text-hec-small text-hec-ink-soft">
        {s.saidRight > 0 && <p><T k="said.total" vars={{ n: s.saidRight }} /></p>}
        {typeof week.data === "number" && week.data > 0 && <p><T k="class.week" vars={{ n: week.data }} /></p>}
        <p><a href={PHOTO_CREDITS} className={cn("underline underline-offset-4", FOCUS)}>Photo credits</a></p>
        {preview && <p className={cn(BUTTON_SECONDARY, "pointer-events-none min-h-0 border-dashed px-3 py-1 text-hec-caption")}>Preview: nothing is saved and no class points are given.</p>}
      </footer>
    </div>
  );
}
