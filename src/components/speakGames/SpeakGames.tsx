/**
 * The speaking games for one child in one class: the games home (streak, coins, today's minutes, the four distinct
 * speaking games, what to play with), then a game on the stage, then its result. The same component serves the
 * signed-in page and the no-sign-in preview; only the `store` differs (the school's database, or a record in the
 * page's memory).
 *
 * Strictly solo privacy: fetches ONLY the active child's own student record and game avatar profile when `studentId`
 * is a real UUID (falling back cleanly on `/games-preview` with zero database queries), never reading any classmate.
 *
 * The microphone is asked for by the child's own tap on Play (a browser gives it only to a tap), is open only
 * while a game is, and is closed the moment the game ends.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Coins, Flame, Hourglass, Mic, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { PipImage } from "@/components/fx/PipImage";
import { BUTTON_BRASS, BUTTON_SECONDARY, CARD, FOCUS } from "@/components/student/nova/ivory";
import { supabase } from "@/integrations/supabase/client";
import { fetchStudentGameProfile } from "@/lib/arcade/gameProfilesApi";
import { resolveStudentGameFace, type ResolvedGameFace } from "@/lib/arcade/playerAvatars";
import { givenName } from "@/lib/givenName";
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Strictly the active child's own resolved face medallion (photo, custom paper-cut avatar, preset character, or initials). */
function ChildFaceBadge({
  face,
  name,
  compact = false,
}: {
  face: ResolvedGameFace;
  name: string;
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => { setImgFailed(false); }, [face.src]);
  const showImg = !!face.src && !imgFailed;

  if (compact) {
    return (
      <span
        data-speak-player-badge
        className="inline-flex items-center gap-2 rounded-full border border-hec-brass/50 bg-hec-raised py-1 pl-1 pr-2.5 text-hec-small font-medium text-hec-ink"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-brass bg-hec-sunken text-hec-caption font-bold text-hec-ink">
          {showImg ? (
            <img src={face.src!} alt="" className="h-full w-full object-cover" draggable={false} onError={() => setImgFailed(true)} />
          ) : (
            <span>{face.initials}</span>
          )}
        </span>
        {name ? <span className="hidden max-w-[7rem] truncate sm:inline">{name}</span> : null}
      </span>
    );
  }

  return (
    <div
      data-speak-player-badge
      className="inline-flex items-center gap-3 rounded-full border-2 border-hec-brass/50 bg-hec-surface py-1.5 pl-1.5 pr-4 shadow-hec-1"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-hec-brass bg-hec-sunken font-display text-hec-h3 font-bold text-hec-ink">
        {showImg ? (
          <img src={face.src!} alt="" className="h-full w-full object-cover" draggable={false} onError={() => setImgFailed(true)} />
        ) : (
          <span>{face.initials}</span>
        )}
      </span>
      {name ? <span className="font-display text-hec-h3 font-medium text-hec-ink">{name}</span> : null}
    </div>
  );
}

/** Speak Sprint crest: winged athletic stopwatch over a curved 3-lane stadium relay track. */
function SprintCrestSvg() {
  return (
    <svg viewBox="0 0 88 64" className="h-14 w-20 shrink-0 text-hec-brass" fill="none" aria-hidden="true">
      <path d="M6 52 C24 52 40 44 52 24" stroke="currentColor" strokeWidth="2" strokeOpacity="0.45" />
      <path d="M6 58 C28 58 46 48 60 24" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 3" strokeOpacity="0.6" />
      <path d="M4 22h14M1 30h15M7 38h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.65" />
      <rect x="44" y="6" width="10" height="4" rx="1.5" fill="currentColor" />
      <path d="M49 10v4M63 14l4-4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="49" cy="34" r="19" className="fill-hec-paper" stroke="currentColor" strokeWidth="2.6" />
      <circle cx="49" cy="34" r="14.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 3" />
      <path d="M49 34V23M49 34l8 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="49" cy="34" r="2.5" fill="currentColor" />
    </svg>
  );
}

/** Treasure Talk crest: 8-point explorer compass rose, dotted stepping-stone trail, and banded wooden chest. */
function TreasureCrestSvg() {
  return (
    <svg viewBox="0 0 88 64" className="h-14 w-20 shrink-0 text-hec-brass" fill="none" aria-hidden="true">
      <circle cx="22" cy="24" r="15" className="fill-hec-paper" stroke="currentColor" strokeWidth="2" />
      <polygon points="22,11 25,21 35,24 25,27 22,37 19,27 9,24 19,21" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M24 46 C34 54 44 50 50 42" stroke="currentColor" strokeWidth="2.2" strokeDasharray="3 4" strokeLinecap="round" />
      <rect x="48" y="28" width="34" height="24" rx="3.5" className="fill-hec-brass-fill/20" stroke="currentColor" strokeWidth="2.2" />
      <path d="M48 28 V22 a9 9 0 0 1 9 -9 h16 a9 9 0 0 1 9 9 V28 Z" className="fill-hec-paper" stroke="currentColor" strokeWidth="2.2" />
      <line x1="57" y1="14" x2="57" y2="52" stroke="currentColor" strokeWidth="2" />
      <line x1="73" y1="14" x2="73" y2="52" stroke="currentColor" strokeWidth="2" />
      <rect x="62" y="26" width="6" height="8" rx="1.5" fill="currentColor" />
    </svg>
  );
}

/** Grammar Coach crest: spiral artisan rulebook with interlocking sentence blocks and fountain nib. */
function CoachCrestSvg() {
  return (
    <svg viewBox="0 0 88 64" className="h-14 w-20 shrink-0 text-hec-leaf" fill="none" aria-hidden="true">
      <rect x="10" y="10" width="54" height="44" rx="5" className="fill-hec-paper" stroke="currentColor" strokeWidth="2.2" />
      <path d="M6 18h8M6 28h8M6 38h8M6 46h8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="10" x2="20" y2="54" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.45" />
      <rect x="25" y="18" width="14" height="11" rx="2.5" className="fill-hec-brass/20 stroke-hec-brass" strokeWidth="1.8" />
      <path d="M43 23.5h4M45 21.5v4" className="stroke-hec-ink-soft" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="50" y="18" width="10" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M25 38h32M25 45h22" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.6" />
      <path d="M74 14l8 8-13 24-7 2 2-7 10-27Z" className="fill-hec-paper stroke-hec-brass" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Teach Pip postmark crest: wavy postal cancellation marks beside Pip's stamp portrait. */
function PostmarkSvg() {
  return (
    <svg viewBox="0 0 96 44" className="h-9 w-20 text-hec-brass/65" fill="none" aria-hidden="true">
      <circle cx="22" cy="22" r="16" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2.5" />
      <circle cx="22" cy="22" r="11" stroke="currentColor" strokeWidth="1.3" />
      <path d="M44 13c7-4 14 4 21 0s14 4 21 0M44 22c7-4 14 4 21 0s14 4 21 0M44 31c7-4 14 4 21 0s14 4 21 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SpeakGames({
  store, storeKey, cls, nowDeckId, pip, preview = false, typed = false, allowed, studentId,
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
  /** optional explicit student UUID; otherwise read from storeKey when it starts with a real UUID */
  studentId?: string;
}) {
  const qc = useQueryClient();
  const [chosenUnit, setChosenUnit] = useState<number | null>(() => {
    try { const v = Number(localStorage.getItem(unitKey(cls.id))); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
  });
  const book = useClassBank(cls, nowDeckId, chosenUnit);
  const state = useQuery({ queryKey: ["speak-state", storeKey], queryFn: () => store.load(), staleTime: 30_000 });
  const week = useQuery({ queryKey: ["speak-week", storeKey], queryFn: () => store.classWeek(), staleTime: 5 * 60_000, enabled: store.saves });
  const pipHome = useQuery({ queryKey: ["speak-pip", storeKey], queryFn: () => pip!.home(), staleTime: 30_000, enabled: !!pip });

  // Strictly ONLY the active child's own student record & game avatar profile when playing as a real signed-in child.
  const candidateId = studentId ?? storeKey.split(":")[0] ?? "";
  const realStudentId = !preview && store.saves && UUID_RE.test(candidateId) ? candidateId : null;

  const selfStudent = useQuery({
    queryKey: ["speak-student-self", realStudentId],
    enabled: !!realStudentId,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      try {
        const { data } = await supabase
          .from("students")
          .select("full_name, avatar_url")
          .eq("id", realStudentId!)
          .maybeSingle();
        return {
          fullName: data?.full_name ?? "",
          given: givenName(data?.full_name ?? ""),
          avatarUrl: data?.avatar_url ?? null,
        };
      } catch {
        return { fullName: "", given: "", avatarUrl: null };
      }
    },
  });

  const gameProfile = useQuery({
    queryKey: ["student-game-profile", realStudentId],
    enabled: !!realStudentId,
    staleTime: 60_000,
    queryFn: () => fetchStudentGameProfile(realStudentId!),
  });

  const childDisplayName = realStudentId
    ? (selfStudent.data?.given || selfStudent.data?.fullName || "")
    : "";

  const playerFace = useMemo(
    () =>
      resolveStudentGameFace({
        id: realStudentId ?? `preview-${cls.id}`,
        name: childDisplayName || "Speaker",
        uploadedOrDbAvatarUrl: realStudentId ? (selfStudent.data?.avatarUrl ?? null) : null,
        profile: realStudentId ? (gameProfile.data ?? null) : null,
        context: "home_mission",
      }),
    [realStudentId, cls.id, childDisplayName, selfStudent.data?.avatarUrl, gameProfile.data],
  );

  const stagePlayerBadge = useMemo(
    () => <ChildFaceBadge face={playerFace} name={childDisplayName} compact />,
    [playerFace, childDisplayName],
  );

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
    return <GrammarCoach key={mode.round} {...common} rule={mode.rule} ear={mode.ear} playerBadge={stagePlayerBadge} onEnd={onEnd("grammar", mode.rule)} />;
  }
  if (mode.at === "game") {
    const Game = mode.game === "sprint" ? SpeakSprint : TreasureTalk;
    return <Game key={mode.round} {...common} best={s.best[mode.game] ?? 0} ear={mode.ear} playerBadge={stagePlayerBadge} onEnd={onEnd(mode.game)} />;
  }
  if (mode.at === "pip" && pip) {
    return <TeachPip line={pip} topic={mode.topic} ear={mode.ear} playerBadge={stagePlayerBadge} onEnd={() => { closeEar(); home(); }} />;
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

  const everyGame: { game: HomeGame; name: SpeakCopyKey; body: SpeakCopyKey; crest: React.ReactNode; ready: boolean }[] = [
    { game: "sprint", name: "sprint.name", body: "sprint.body", crest: <SprintCrestSvg />, ready: sprintReady },
    { game: "treasure", name: "treasure.name", body: "treasure.body", crest: <TreasureCrestSvg />, ready: book.bank.length > 0 },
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
        <ChildFaceBadge face={playerFace} name={childDisplayName} />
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
        <div className="grid gap-5 sm:grid-cols-2">
          {games.map((g) => (
            g.game === "sprint" ? (
              /* Speak Sprint: Athletic Stopwatch Relay Stadium Card */
              <section
                key={g.game}
                data-speak-card="sprint"
                className="relative flex flex-col overflow-hidden rounded-hec-lg border-2 border-hec-brass/50 bg-hec-surface shadow-hec-1 transition-all duration-hec-2 ease-hec hover:-translate-y-0.5 hover:shadow-hec-2"
              >
                <div className="flex items-center justify-between gap-3 border-b border-hec-brass/30 bg-hec-sunken/70 px-5 py-3.5">
                  <div className="min-w-0">
                    <span aria-hidden="true" className="inline-flex items-center gap-1.5 rounded-full border border-hec-brass/40 bg-hec-brass/15 px-2.5 py-0.5 text-hec-caption font-semibold tabular-nums text-hec-brass">
                      90s · x2.0
                    </span>
                    <h2 className="mt-1 font-display text-hec-h2 font-medium text-hec-ink"><T k={g.name} /></h2>
                  </div>
                  {g.crest}
                </div>
                <div className="flex flex-1 flex-col gap-4 border-l-4 border-hec-brass p-5">
                  <p className="flex-1 text-hec-body text-hec-ink-soft"><T k={g.body} /></p>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-hec-small font-medium tabular-nums text-hec-brass">
                      {s.best[g.game] ? <T k="best" vars={{ n: s.best[g.game] ?? 0 }} noVi /> : null}
                    </span>
                    <button type="button" className={BUTTON_BRASS} disabled={!g.ready || opening !== null} onClick={() => void play(g.game)} data-speak-play={g.game}>
                      <Mic className="h-5 w-5" aria-hidden="true" />
                      <T k="play" viClassName="text-hec-on-brass/80" />
                    </button>
                  </div>
                </div>
              </section>
            ) : (
              /* Treasure Talk: Explorer's Illustrated Island Map & Wooden Chest Card */
              <section
                key={g.game}
                data-speak-card="treasure"
                className="relative flex flex-col overflow-hidden rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface p-5 shadow-hec-1 transition-all duration-hec-2 ease-hec hover:-translate-y-0.5 hover:shadow-hec-2"
              >
                {/* Cartographic corner ticks */}
                <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 h-3 w-3 border-l-2 border-t-2 border-hec-brass/60" />
                <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 h-3 w-3 border-r-2 border-t-2 border-hec-brass/60" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 border-hec-brass/60" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-hec-brass/60" />

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div aria-hidden="true" className="mb-1.5 flex items-center gap-1.5">
                      {[0, 1, 2, 3, 4].map((stepIdx) => (
                        <span
                          key={stepIdx}
                          className={cn(
                            "inline-block h-2 rounded-full",
                            stepIdx < 2 ? "w-4 bg-hec-brass-fill" : stepIdx === 2 ? "w-5 border border-hec-brass bg-hec-brass/30" : "w-3 bg-hec-line-strong",
                          )}
                        />
                      ))}
                    </div>
                    <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k={g.name} /></h2>
                  </div>
                  {g.crest}
                </div>

                <div aria-hidden="true" className="my-3 border-t border-dashed border-hec-brass/40" />

                <p className="flex-1 text-hec-body text-hec-ink-soft"><T k={g.body} /></p>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-hec-small font-medium tabular-nums text-hec-ink-soft">
                    {s.best[g.game] ? <T k="best" vars={{ n: s.best[g.game] ?? 0 }} noVi /> : null}
                  </span>
                  <button type="button" className={BUTTON_BRASS} disabled={!g.ready || opening !== null} onClick={() => void play(g.game)} data-speak-play={g.game}>
                    <Mic className="h-5 w-5" aria-hidden="true" />
                    <T k="play" viClassName="text-hec-on-brass/80" />
                  </button>
                </div>
              </section>
            )
          ))}
        </div>
      )}

      {/* Grammar Coach: Artisan Spiral Rulebook & Chalkboard Workshop Card */}
      {!dayDone && rules.length > 0 && may("grammar") && (
        <section
          className="relative flex overflow-hidden rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface shadow-hec-1"
          data-coach-card
        >
          {/* Spiral notebook binding spine */}
          <div aria-hidden="true" className="hidden w-9 shrink-0 flex-col items-center justify-around border-r-2 border-hec-brass/35 bg-hec-sunken/80 py-5 sm:flex">
            {[0, 1, 2, 3, 4, 5].map((hole) => (
              <span key={hole} className="h-3 w-3 rounded-full border-2 border-hec-line-strong bg-hec-paper" />
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hec-line pb-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5 text-hec-caption font-medium text-hec-leaf">
                  <span className="rounded-t-hec-sm border border-hec-leaf/40 bg-hec-leaf-tint px-2.5 py-0.5"><T k="grammar.see.rule" noVi /></span>
                  <span aria-hidden="true">·</span>
                  <span className="rounded-t-hec-sm border border-hec-line-strong bg-hec-raised px-2.5 py-0.5 text-hec-ink-soft"><T k="grammar.step.say" noVi /></span>
                  <span aria-hidden="true">·</span>
                  <span className="rounded-t-hec-sm border border-hec-line-strong bg-hec-raised px-2.5 py-0.5 text-hec-ink-soft"><T k="grammar.step.choose" noVi /></span>
                  <span aria-hidden="true">·</span>
                  <span className="rounded-t-hec-sm border border-hec-line-strong bg-hec-raised px-2.5 py-0.5 text-hec-ink-soft"><T k="grammar.step.fix" noVi /></span>
                </div>
                <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k="grammar.name" /></h2>
              </div>
              <CoachCrestSvg />
            </div>
            <p className="text-hec-body text-hec-ink-soft"><T k="grammar.body" /></p>
            <ul className="divide-y divide-hec-line border-y border-hec-line" aria-label={en("grammar.rules")}>
              {rules.map((r) => {
                const p = ruleProgress(r, s.mastery);
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="font-display text-hec-h3 font-medium text-hec-ink">{r.title}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-hec-small tabular-nums text-hec-ink-soft">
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
          </div>
        </section>
      )}

      {/* Teach Pip asks about a unit's big idea; a first-words class (photos only) has none, so no card. */}
      {pip && pipHome.data?.enabled && !book.firstWords && may("pip") && (
        <section
          className="relative overflow-hidden rounded-hec-lg border-2 border-hec-line-strong bg-hec-surface shadow-hec-1"
          data-pip-card
        >
          {/* Top airmail stripe trim */}
          <div aria-hidden="true" className="flex h-2 w-full overflow-hidden bg-hec-sunken">
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-full flex-1 -skew-x-12",
                  i % 3 === 0 ? "bg-hec-brass-fill/80" : i % 3 === 1 ? "bg-hec-surface" : "bg-hec-leaf/75",
                )}
              />
            ))}
          </div>

          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
            {/* Postage-stamp portrait frame for Pip */}
            <div className="flex shrink-0 flex-col items-center gap-1.5 self-start sm:self-center">
              <div className="rounded-hec-md border-2 border-dashed border-hec-brass/60 bg-hec-raised p-2 shadow-hec-1">
                <PipImage pose="encouraging" size={92} still />
              </div>
              <PostmarkSvg />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5 border-hec-line sm:border-l sm:pl-5">
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink"><T k="pip.name" /></h2>
              {pipHome.data.today && pipHome.data.today.status !== "open" ? (
                <p className="text-hec-body text-hec-ink-soft"><T k="pip.done.today" /></p>
              ) : !topic ? (
                <p className="text-hec-body text-hec-ink-soft"><T k="pip.none" /></p>
              ) : (
                <>
                  <p className="text-hec-body text-hec-ink-soft"><T k="pip.body" /></p>
                  <p className="inline-flex items-center rounded-full border border-hec-brass/40 bg-hec-brass/10 px-3 py-1 text-hec-small font-medium text-hec-ink">
                    <T k="pip.about" vars={{ title: topic.title }} noVi />
                  </p>
                </>
              )}
            </div>

            {topic && !(pipHome.data.today && pipHome.data.today.status !== "open") && (
              <button type="button" className={cn(BUTTON_BRASS, "shrink-0")} disabled={opening !== null} onClick={() => void teach(topic)} data-pip-start>
                <Mic className="h-5 w-5" aria-hidden="true" />
                <T k={pipHome.data.today ? "pip.resume" : "pip.start"} viClassName="text-hec-on-brass/80" />
              </button>
            )}
          </div>

          {/* Bottom airmail stripe trim */}
          <div aria-hidden="true" className="flex h-1.5 w-full overflow-hidden bg-hec-sunken">
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-full flex-1 -skew-x-12",
                  i % 3 === 0 ? "bg-hec-leaf/75" : i % 3 === 1 ? "bg-hec-surface" : "bg-hec-brass-fill/80",
                )}
              />
            ))}
          </div>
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
