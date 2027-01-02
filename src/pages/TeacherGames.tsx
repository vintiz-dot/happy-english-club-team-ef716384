import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gamepad2, Mic, EyeOff, ShieldCheck } from "lucide-react";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia/UnderlineTabs";
import { FOCUS } from "@/components/aurelia/shared";
import { TeacherSpeakContent } from "./TeacherSpeakGames";
import { GateLog, ArcadeSessionCtx, type GateReport, type VoiceTurnReport } from "@/components/arcade/GateLog";
import { MODES, type Mode, type ModeProps, type ModeSummary } from "@/components/arcade/modes";
import { WeatherBackdrop, WeatherPill } from "@/components/fx/WeatherAtmosphere";
import { HomeGames } from "@/components/arcade/teacher/HomeGames";
import { MissionsPanel } from "@/components/arcade/teacher/Missions";
import { ProgressPanel } from "@/components/arcade/teacher/Progress";
import { QuestionSets } from "@/components/arcade/teacher/QuestionSets";
import { ClassMicPicker, useClassMic } from "@/components/speakGames/ClassMicPicker";
import { useSpinnerClasses, useSpinnerLesson, useSpinnerPool } from "@/components/classroom-tools/useSpinnerClass";
import { BUTTON_BRASS, BUTTON_SECONDARY, CARD } from "@/components/student/nova/ivory";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { archiveSet, assign, listAssignments, listSets, missionPlays, notReady, playHistory, recentPlays, renameSet, savePlay, saveSet, setDue, setsByIds, unassign, type ClockChoice } from "@/lib/arcade/api";
import { parseCustomConfig } from "@/lib/arcade/customTemplate";
import { planFor, withChoices, type Shift } from "@/lib/arcade/levels";
import { LOOKS, chooseLook } from "@/lib/arcade/looks";
import { childRecords, mixIn, reviewPicks, type ItemResult, type Origins, type ReviewPick } from "@/lib/arcade/record";
import { CREW_LOOKS } from "@/lib/arcade/crews";
import { CONCEPT_GAMES } from "@/lib/arcade/conceptGames";
import { fetchClassGameProfiles, readTeacherFacePolicy, writeTeacherFacePolicy } from "@/lib/arcade/gameProfilesApi";
import { resolveStudentGameFace, type TeacherFacePolicy } from "@/lib/arcade/playerAvatars";
import {
  SIMULTANEOUS_LIST,
  beatLastWeekGoal,
  isCooperativeFinalRound,
  pacingSummary,
  type ClassGoal,
  type SimultaneousMode,
} from "@/lib/arcade/phase2";
import { READY_BOOKS, curriculumToBookKey, earlierReadyQuestions, listReadySets, readyCopy } from "@/lib/arcade/ready";
import { SAMPLE_SETS, sampleFor } from "@/lib/arcade/sample";
import type { GameAnswers, Question, QuestionSet } from "@/lib/arcade/types";
import { classBook } from "@/lib/lessonDecks/views";
import { useGameVoiceLog } from "@/lib/speakGames/gameVoiceClient";
import { newGameRunId } from "@/lib/speakGames/gameVoiceLog";
import { classLevel } from "@/lib/speakGames/level";
import { openEar, type Ear, type EarProblem } from "@/lib/speakGames/listen";
import { useClassBank, type GameClass } from "@/lib/speakGames/useClassBank";
import { cn } from "@/lib/utils";

const SELECT = cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink", FOCUS);
const PILL = (on: boolean) => cn("min-h-hec-target rounded-full border px-4 py-2 text-hec-small font-medium transition-colors duration-hec-hover ease-hec", FOCUS,
  on ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken");

/** A mode's screen, loaded the first time a game of that mode starts. */
const screens = new Map<string, ComponentType<ModeProps>>();
const screenOf = (m: Mode) => {
  let s = screens.get(m.id);
  if (!s) { s = lazy(() => m.load().then((C) => ({ default: C }))); screens.set(m.id, s); }
  return s;
};

interface Running {
  runId: string;
  mode: Mode; set: QuestionSet; ear: Ear | null; props: Pick<ModeProps, "plan" | "crews" | "gates" | "answers" | "look">;
  /** the set's questions with the earlier ones mixed in (record.ts), and where each came from */
  questions: Question[]; origins: Origins;
  simultaneous: SimultaneousMode;
  crewNames: string[];
  goal: ClassGoal | null;
}

function Choice<T extends string | number>(p: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-hec-small font-medium text-hec-ink">{p.label}</legend>
      <div className="flex flex-wrap gap-2">
        {p.options.map((o) => <button key={String(o.value)} type="button" aria-pressed={p.value === o.value} className={PILL(p.value === o.value)} onClick={() => p.onChange(o.value)}>{o.label}</button>)}
      </div>
    </fieldset>
  );
}

/**
 * /teacher/games: every game in one place, for teachers only (owner, 11 Dec 2026: "all games must be accessible
 * by the teacher and only the teacher can assign a game").
 *
 * Three jobs: start a game on the class screen with the teacher's own questions; keep those questions (upload a
 * spreadsheet, paste rows, download the template); and set which games a class may play at home. It opens on
 * the lesson in progress and plays with the children marked present in it, as the Spinner does.
 */
export default function TeacherGames() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "speaking" ? "speaking" : "arcade";
  const qc = useQueryClient();
  const { user } = useAuth();
  const { lesson, ready } = useSpinnerLesson();
  const classes = useSpinnerClasses();
  const [picked, setPicked] = useState<string | null>(null);
  const classId = picked ?? lesson?.classId ?? classes.data?.[0]?.id ?? null;
  const onLesson = !!lesson && lesson.classId === classId;
  const pool = useSpinnerPool(classId, onLesson ? lesson!.sessionId : null, onLesson && lesson!.live);

  const cls = useQuery({
    queryKey: ["speak-class", classId],
    enabled: !!classId,
    queryFn: async (): Promise<GameClass | null> => {
      const { data, error } = await supabase.from("classes").select("id, name, curriculum, age_range").eq("id", classId!).maybeSingle();
      if (error) throw error;
      return data ? { id: data.id, name: data.name || "Class", curriculum: data.curriculum, ageRange: data.age_range } : null;
    },
  });
  const level = useMemo(() => classLevel(cls.data?.curriculum, cls.data?.ageRange), [cls.data]);
  const book = useClassBank(cls.data ?? null, null, null);

  // ------------------------------------------------------------------ the teacher's sets
  const saved = useQuery({ queryKey: ["arcade-sets", user?.id], enabled: !!user, retry: false, queryFn: listSets });
  const canSave = !notReady(saved.error);
  const [visit, setVisit] = useState<QuestionSet[]>([]); // read on this visit while nothing can be saved yet
  const own = useMemo(() => [...visit, ...(saved.data ?? [])], [visit, saved.data]);
  const refreshSets = useCallback(() => qc.invalidateQueries({ queryKey: ["arcade-sets", user?.id] }), [qc, user?.id]);

  const [setId, setSetId] = useState<string | null>(null);
  const onSaveSet = useCallback(async (s: { id?: string; title: string; questions: Question[]; custom?: Record<string, unknown> | null }) => {
    if (!canSave) {
      const id = `visit-${Date.now()}`;
      setVisit((v) => [{ id, title: s.title.trim(), questions: s.questions, custom: s.custom ?? null }, ...v]);
      setSetId(id);
      return;
    }
    const id = await saveSet(s);
    await refreshSets();
    setSetId(id);
  }, [canSave, refreshSets]);

  // ------------------------------------------------------------------ what is set for home, and what was played
  const assigned = useQuery({ queryKey: ["arcade-assignments", classId], enabled: !!classId, retry: false, queryFn: () => listAssignments(classId!) });
  const plays = useQuery({ queryKey: ["arcade-plays", classId], enabled: !!classId, retry: false, queryFn: () => recentPlays(classId!) });
  const refreshAssigned = useCallback(() => qc.invalidateQueries({ queryKey: ["arcade-assignments", classId] }), [qc, classId]);
  // missions: the arcade's games on a question set, at home (hidden until the update that brings them is in)
  const homeModes = useMemo(() => MODES.filter((m) => m.places.includes("home")), []);
  const missionGames = useQuery({ queryKey: ["arcade-mission-plays", classId], enabled: !!classId, retry: false, queryFn: () => missionPlays(classId!) });
  // each answer of the last four weeks (record.ts): missed questions come back, and the teacher's own view of each child
  const history = useQuery({ queryKey: ["arcade-history", classId], enabled: !!classId, retry: false, queryFn: () => playHistory(classId!) });
  const historySetIds = useMemo(() => [...new Set((history.data ?? []).flatMap((p) => [p.setId, ...p.items.map((i) => i.s)]).filter((x): x is string => !!x))].sort(), [history.data]);
  const pastSets = useQuery({ queryKey: ["arcade-past-sets", historySetIds.join(",")], enabled: historySetIds.length > 0, retry: false, queryFn: () => setsByIds(historySetIds) });
  const questionOf = useCallback((setId: string, q: string) => {
    const from = [...(pastSets.data ?? []), ...(saved.data ?? [])].find((x) => x.id === setId);
    return from?.questions.find((x) => x.id === q);
  }, [pastSets.data, saved.data]);
  const [spaced, setSpaced] = useState(true);

  // ------------------------------------------------------------------ the game about to start
  const [modeId, setModeId] = useState<string>(MODES[0]?.id ?? "");
  const mode = MODES.find((m) => m.id === modeId) ?? MODES[0];
  const [shift, setShift] = useState<Shift>(0);
  const [crews, setCrews] = useState(2);
  const [gates, setGates] = useState(12);
  const [answers, setAnswers] = useState<GameAnswers>("question");
  const [clock, setClock] = useState<ClockChoice>("auto");
  const [mic, setMic] = useState<boolean | null>(null);
  const [simultaneous, setSimultaneous] = useState<SimultaneousMode>("off");
  const [classGoalOn, setClassGoalOn] = useState(true);
  const [liveProgress, setLiveProgress] = useState<{ asked: number; right: number; secSum: number; secCount: number }>({
    asked: 0,
    right: 0,
    secSum: 0,
    secCount: 0,
  });
  // the look of the city: one the teacher picks, or a different one from the last game
  const [look, setLook] = useState<string>(() => { try { return localStorage.getItem("hush-look") ?? "surprise"; } catch { return "surprise"; } });
  const pickLook = (v: string) => { setLook(v); try { localStorage.setItem("hush-look", v); } catch { /* a private window: the choice lasts for this visit */ } };
  useEffect(() => { setShift(0); setMic(null); setClock("auto"); setSetId(null); }, [classId]);

  const base = useMemo(() => planFor(level, shift), [level, shift]);
  // a mode with a lowest band (Spell Vault types every try) is not started for a class below it, whatever the shift
  const tooYoung = mode?.minBand != null && planFor(level, 0).band < mode.minBand;
  const micOn = mode?.noMic || answers === "quiet" ? false : mic ?? base.mic;
  // a mode that counts its own length (Spell Vault: words) starts on its middle choice
  const lengths = mode?.lengths ?? [{ value: 8, label: "Short: 8 questions" }, { value: 12, label: "Usual: 12" }, { value: 20, label: "Long: 20" }];
  useEffect(() => { if (!lengths.some((l) => l.value === gates)) setGates(lengths[Math.min(1, lengths.length - 1)].value); }, [mode?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => withChoices(base, { clock: base.seconds == null || clock === "auto" ? null : clock, mic: micOn }), [base, clock, micOn]);
  const sample = sampleFor(base.band);
  const classReadyBook = useMemo(() => curriculumToBookKey(cls.data?.curriculum), [cls.data?.curriculum]);
  const readyEntries = useMemo(() => listReadySets(), []);
  const orderedBooks = useMemo(() => (
    classReadyBook
      ? [...READY_BOOKS.filter((b) => b.key === classReadyBook), ...READY_BOOKS.filter((b) => b.key !== classReadyBook)]
      : [...READY_BOOKS]
  ), [classReadyBook]);
  const classReadyFirst = useMemo(
    () => (classReadyBook ? readyEntries.find((e) => e.book === classReadyBook)?.set ?? null : null),
    [classReadyBook, readyEntries],
  );
  // a mission's questions are read from the teacher's own sets, so a ready-made set sent home is kept as a copy first
  const homeReady = useMemo(() => (classReadyBook ? readyEntries.filter((e) => e.book === classReadyBook).map((e) => e.set) : []), [classReadyBook, readyEntries]);
  const keptSetId = useCallback(async (id: string) => {
    const from = homeReady.find((s) => s.id === id);
    if (!from) return id;
    const kept = readyCopy(from, saved.data ?? []) ?? await saveSet({ title: from.title, questions: from.questions });
    await refreshSets();
    return kept;
  }, [homeReady, saved.data, refreshSets]);
  const all = useMemo(() => [...own, ...readyEntries.map((e) => e.set), ...SAMPLE_SETS], [own, readyEntries]);
  const set = all.find((s) => s.id === setId) ?? own[0] ?? classReadyFirst ?? sample;

  // Teacher classroom face & privacy controls (per selected class)
  const [facePolicy, setFacePolicy] = useState<TeacherFacePolicy>(() => readTeacherFacePolicy(classId));
  const [maskedIds, setMaskedIds] = useState<Set<string>>(() => new Set());
  const [showConceptLabs, setShowConceptLabs] = useState(false);
  useEffect(() => {
    setFacePolicy(readTeacherFacePolicy(classId));
    setMaskedIds(new Set());
  }, [classId]);
  const changeFacePolicy = (next: TeacherFacePolicy) => {
    setFacePolicy(next);
    writeTeacherFacePolicy(classId, next);
  };
  const toggleMaskStudent = (id: string) => {
    setMaskedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rawStudentIds = useMemo(() => (pool.data?.students ?? []).map((s) => s.id), [pool.data]);
  const classProfiles = useQuery({
    queryKey: ["class-game-profiles", classId, rawStudentIds.join(",")],
    enabled: !!classId && rawStudentIds.length > 0,
    queryFn: () => fetchClassGameProfiles(rawStudentIds),
  });

  const resolvedRoster = useMemo(
    () =>
      (pool.data?.students ?? []).map((s) => {
        const prof = classProfiles.data?.get(s.id) ?? null;
        const face = resolveStudentGameFace({
          id: s.id,
          name: s.label,
          uploadedOrDbAvatarUrl: s.avatarUrl,
          profile: prof,
          context: "class_board",
          teacherPolicy: facePolicy,
          sessionMaskedIds: maskedIds,
        });
        return {
          id: s.id,
          name: s.label,
          fullName: s.name,
          face,
          studentOptOut: !!prof?.hidePhotoOnClassScreen,
          masked: maskedIds.has(s.id),
        };
      }),
    [pool.data, classProfiles.data, facePolicy, maskedIds],
  );

  const players = useMemo(
    () => resolvedRoster.map((s) => ({ id: s.id, name: s.name, avatarUrl: s.face.src })),
    [resolvedRoster],
  );
  const names = useMemo(() => new Map(players.map((x) => [x.id, x.name])), [players]);
  // a child's answer is kept with their id only when their name is unique in the class today
  const idOfName = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const x of players) m.set(x.name, m.has(x.name) ? null : x.id);
    return m;
  }, [players]);
  const answered = useRef<ItemResult[]>([]);
  const [running, setRunning] = useState<Running | null>(null);
  const [problem, setProblem] = useState<EarProblem | null>(null);
  const [opening, setOpening] = useState(false);
  const classMic = useClassMic(user?.id ?? null, activeTab === "arcade" && micOn && !mode?.noMic);
  const voiceLog = useGameVoiceLog(user?.id ?? null);
  const playMetaRef = useRef<{ runId: string; game: string; classId: string | null; sessionId: string | null; asked: number; right: number; saved: boolean } | null>(null);

  const realSet = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(set.id);
  const comeBack = useMemo(() => {
    if (!spaced || !history.data) return [] as { pick: ReviewPick; q: Question }[];
    // the set on screen first: the saved copy of it may be older than what is about to be played
    const find = (setId: string, q: string) => (realSet && setId === set.id ? set.questions.find((x) => x.id === q) : questionOf(setId, q));
    const usable = (p: { setId: string; q: string }) => { const q = find(p.setId, p.q); return !!q && q.type !== "talk"; };
    return reviewPicks(history.data, new Date(), gates, { setId: realSet ? set.id : null }, usable)
      .map((pick) => ({ pick, q: find(pick.setId, pick.q)! }));
  }, [spaced, history.data, gates, set.id, set.questions, realSet, questionOf]);

  const launch = (ear: Ear | null, existingRunId?: string) => {
    if (!mode) return;
    const runId = existingRunId ?? newGameRunId();
    const customCfg = parseCustomConfig(set.custom);
    const setup = customCfg?.setup;
    const mixed = mixIn(set.questions, realSet ? set.id : null, comeBack);
    answered.current = [];
    let last: string | null = null;
    try { last = localStorage.getItem("hush-look-last"); } catch { /* no memory of the last game: any look will do */ }
    const desiredLook = setup?.cityTheme && setup.cityTheme !== "auto" ? setup.cityTheme : look;
    const city = mode.looks ? chooseLook(desiredLook, last, Math.random()).id : undefined;
    if (city) try { localStorage.setItem("hush-look-last", city); } catch { /* as above */ }
    const basePlan = ear ? plan : withChoices(plan, { mic: false });
    const tunedPlan = setup
      ? {
          ...basePlan,
          ...(setup.thinkSeconds !== undefined ? { think: setup.thinkSeconds } : {}),
          ...(setup.questionSeconds !== undefined ? { seconds: setup.questionSeconds } : {}),
          ...(setup.readAloud !== undefined ? { readAloud: setup.readAloud } : {}),
        }
      : basePlan;
    const effectiveCrews = setup?.crewCount ?? crews;
    const effectiveGates = setup?.rounds ?? gates;
    const clampedCrews = Math.max(1, Math.min(effectiveCrews, Math.max(1, players.length)));
    const crewNames = Array.from({ length: clampedCrews }, (_, i) => setup?.crewNames?.[i] || CREW_LOOKS[i % CREW_LOOKS.length].name);
    const goal = classGoalOn ? beatLastWeekGoal(history.data ?? [], effectiveGates) : null;
    playMetaRef.current = {
      runId,
      game: mode.id,
      classId,
      sessionId: onLesson ? lesson!.sessionId : null,
      asked: 0,
      right: 0,
      saved: false,
    };
    setLiveProgress({ asked: 0, right: 0, secSum: 0, secCount: 0 });
    setRunning({
      runId,
      mode,
      set,
      ear,
      questions: mixed.questions,
      origins: mixed.origins,
      simultaneous: mode.noMic ? "off" : simultaneous,
      crewNames,
      goal,
      props: {
        plan: tunedPlan,
        crews: clampedCrews,
        gates: effectiveGates,
        answers,
        look: city,
      },
    });
  };
  const start = async () => {
    setProblem(null);
    const runId = newGameRunId();
    const sessionId = onLesson ? lesson!.sessionId : null;
    if (!micOn) { launch(null, runId); return; }
    setOpening(true);
    const e = await openEar({
      classroom: true,
      deviceId: classMic.targetDeviceId,
      userId: user?.id ?? null,
    });
    setOpening(false);
    void classMic.refresh();
    if (typeof e === "string") {
      voiceLog.add({
        runId,
        step: "open_failed",
        game: mode?.id ?? "arcade",
        classId,
        sessionId,
        detail: { problem: e, band: plan.band, answers },
      });
      setProblem(e);
      return;
    }
    voiceLog.add({
      runId,
      step: "open",
      game: mode?.id ?? "arcade",
      classId,
      sessionId,
      detail: {
        ear: e.name,
        mic: e.micLabel ?? "unknown",
        micWhy: e.micWhy ?? "auto",
        classroom: !!e.classroom,
        band: plan.band,
        answers,
      },
    });
    launch(e, runId);
  };
  const close = useCallback(() => {
    const meta = playMetaRef.current;
    if (meta && running?.ear) {
      voiceLog.add({
        runId: meta.runId,
        step: "close",
        game: meta.game,
        classId: meta.classId,
        sessionId: meta.sessionId,
        detail: { asked: meta.asked, right: meta.right, saved: meta.saved },
      });
      voiceLog.flush();
    }
    playMetaRef.current = null;
    setRunning((r) => { r?.ear?.close(); return null; });
    void qc.invalidateQueries({ queryKey: ["arcade-plays", classId] });
    void qc.invalidateQueries({ queryKey: ["arcade-history", classId] });
  }, [qc, classId, running?.ear, voiceLog]);
  useEffect(() => () => { setRunning((r) => { r?.ear?.close(); return null; }); }, []);

  const keep = useCallback(async (summary: ModeSummary, seconds: number) => {
    if (!running || !classId) return;
    const real = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(running.set.id);
    // each answer, with the child who gave it, for the spacing and the teacher's own view (staff of the class only)
    const items = answered.current.slice(0, 120);
    try {
      await savePlay({ classId, game: running.mode.id, setId: real ? running.set.id : null, setTitle: running.set.title, seconds, summary: { ...summary, items } });
      if (playMetaRef.current?.runId === running.runId) playMetaRef.current.saved = true;
    } catch (e) {
      throw new Error(notReady(e) ? "This game was not kept: keeping games starts with the next update of the app." : e instanceof Error ? e.message : "This game could not be kept.");
    }
  }, [running, classId]);

  const onVoiceTurn = useCallback((turn: VoiceTurnReport) => {
    const meta = playMetaRef.current;
    if (!meta) return;
    if (turn.error) {
      voiceLog.add({
        runId: meta.runId,
        step: "error",
        game: meta.game,
        classId: meta.classId,
        sessionId: meta.sessionId,
        detail: { error: turn.error, kind: turn.kind, qType: turn.qType },
      });
    }
    voiceLog.add({
      runId: meta.runId,
      step: "turn",
      game: meta.game,
      classId: meta.classId,
      sessionId: meta.sessionId,
      detail: {
        qType: turn.qType,
        kind: turn.kind,
        scripted: turn.scripted,
        together: turn.together,
        tryNo: turn.tryNo,
        matched: turn.matched,
        outcome: turn.outcome,
        why: turn.why,
        utterances: turn.utterances,
        heardWords: turn.heardWords,
        ms: turn.ms,
        ...(turn.error ? { error: turn.error } : {}),
      },
    });
  }, [voiceLog]);

  const onGate: GateReport = useCallback((r, who) => {
    const from = running?.origins.get(r.q.id);
    const kid = idOfName.get(who.name) ?? undefined;
    answered.current.push({
      s: from?.s ?? null,
      q: from?.q ?? r.q.id,
      ok: r.ok,
      t: r.tryNo,
      ...(r.together ? { g: 1 as const } : {}),
      ...(r.skipped ? { x: 1 as const } : {}),
      ...(kid ? { k: kid } : {}),
      ...(typeof r.elapsedSec === "number" ? { sec: r.elapsedSec } : {}),
      ...(r.simultaneous ? { sim: 1 as const } : {}),
    });
    if (!r.skipped) {
      if (playMetaRef.current) {
        playMetaRef.current.asked += 1;
        if (r.ok) playMetaRef.current.right += 1;
      }
      setLiveProgress((cur) => ({
        asked: cur.asked + 1,
        right: cur.right + (r.ok ? 1 : 0),
        secSum: cur.secSum + (typeof r.elapsedSec === "number" ? r.elapsedSec : 0),
        secCount: cur.secCount + (typeof r.elapsedSec === "number" ? 1 : 0),
      }));
    }
  }, [running, idOfName]);

  if (running) {
    const Screen = screenOf(running.mode);
    const coopNow = !!running.goal && isCooperativeFinalRound(liveProgress.asked, running.props.gates);
    const goalBeaten = !!running.goal && liveProgress.right >= running.goal.targetRight;
    const livePace = liveProgress.secCount >= 2 ? pacingSummary(answered.current) : null;
    return (
      <GateLog.Provider value={onGate}>
        <ArcadeSessionCtx.Provider
          value={{
            simultaneous: running.simultaneous,
            crewNames: running.crewNames,
            cooperativeNow: coopNow,
            goal: running.goal,
            onVoiceTurn,
            players,
          }}
        >
          <Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-[#1c2230] text-white" role="status">Loading the game</div>}>
            <Screen title={running.set.title} classId={classId ?? undefined} players={players} questions={running.questions} earlier={earlierReadyQuestions(running.set.id)} custom={running.set.custom} ear={running.ear} onSave={keep} onClose={close} {...running.props} />
            {(running.goal || livePace) && (
              <div className="hb-goal-hud" data-beaten={goalBeaten ? "true" : "false"} data-coop={coopNow ? "true" : "false"} role="status">
                {running.goal && (
                  <span>
                    {goalBeaten
                      ? `CLASS GOAL BEATEN · ${liveProgress.right}/${running.goal.targetRight}`
                      : coopNow
                        ? `FINAL CO-OP ROUND · ${liveProgress.right}/${running.goal.targetRight} together`
                        : `${running.goal.headline} · ${liveProgress.right}/${running.goal.targetRight}`}
                  </span>
                )}
                {livePace && (
                  <span className="hb-goal-hud-pace">
                    {Math.round(livePace.avgSec)}s/Q · ~{livePace.estimatedIn15Min} in 15m
                  </span>
                )}
              </div>
            )}
            <WeatherBackdrop surface="dark" fixed placement="bottom" className="z-30" />
          </Suspense>
        </ArcadeSessionCtx.Provider>
      </GateLog.Provider>
    );
  }

  const loading = !ready || classes.isLoading || (!!classId && (cls.isLoading || pool.isLoading));
  const name = cls.data?.name ?? "this class";
  // the preview's name for this class's book (GamesPreview BOOKS)
  const bk = classBook(cls.data?.curriculum ?? null);
  const tryKey = bk?.curriculum === "oxford-discover-2e" && bk.level >= 1 && bk.level <= 3 ? `od${bk.level}` : bk?.curriculum === "reach-higher" ? "rh3" : bk?.curriculum === "hec-ielts-sl" ? "ielts" : level <= 1 ? "first" : "od1";
  const noBook = book.status === "none" ? "This class has no lesson slides in the app yet, so this game has nothing to ask." : undefined;
  return (
    <Layout title="Games">
      <Page variant="workspace">
        <PageHeader title="Games" description="Play a game on the class screen with your own questions, keep your question sets, set games for home, or play Speaking games together." />
        <UnderlineTabs
          value={activeTab}
          onValueChange={(v) => setSearchParams(v === "speaking" ? { tab: "speaking" } : {}, { replace: true })}
          label="Games views"
          items={[
            { value: "arcade", label: "Class arcade" },
            { value: "speaking", label: "Speaking games" },
          ]}
        >
          <UnderlineTabsContent value="arcade" className="pt-6">
            {classes.isError ? (
              <ErrorState title="Your classes could not be loaded" onRetry={() => { void classes.refetch(); }} retrying={classes.isFetching} />
            ) : loading ? (
              <SkeletonRows rows={4} label="Loading the class" />
            ) : !classId ? (
              <EmptyState kind="none" title="No class to play with yet" />
            ) : (
              <div className="space-y-10">
            {(classes.data?.length ?? 0) > 1 && (
              <div role="group" aria-label="Class" className="flex flex-wrap gap-2">
                {classes.data!.map((c) => <button key={c.id} type="button" aria-pressed={classId === c.id} onClick={() => setPicked(c.id)} className={PILL(classId === c.id)}>{c.name}</button>)}
              </div>
            )}

            <section className={cn(CARD, "space-y-6")} aria-labelledby="arcade-play-title">
              <div className="flex flex-wrap items-center gap-3">
                <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass"><Gamepad2 className="h-7 w-7" /></span>
                <h2 id="arcade-play-title" className="font-display text-hec-h2 font-medium text-hec-ink">Play on the class screen</h2>
                <WeatherPill allowOverride className="ml-auto" />
              </div>

              {(() => {
                const classModes = MODES.filter((m) => m.places.includes("class"));
                const flagshipModes = classModes.filter((m) => !(m.id in CONCEPT_GAMES));
                const conceptModes = classModes.filter((m) => m.id in CONCEPT_GAMES);
                const selectedIsConcept = !!mode && mode.id in CONCEPT_GAMES;
                return (
                  <div className="space-y-4">
                    <div role="radiogroup" aria-label="Game" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {flagshipModes.map((m) => (
                        <button key={m.id} type="button" role="radio" aria-checked={mode?.id === m.id} onClick={() => setModeId(m.id)} data-arcade-mode={m.id}
                          className={cn("rounded-hec-md border p-4 text-left transition-colors duration-hec-hover ease-hec", FOCUS, mode?.id === m.id ? "border-hec-action bg-hec-sunken ring-1 ring-hec-action" : "border-hec-line-strong bg-hec-raised hover:bg-hec-sunken")}>
                          <span className="block text-hec-body font-semibold text-hec-ink">{m.name.replace(/^Hushbreakers:\s*/i, "")}</span>
                          <span className="mt-1 block text-hec-small text-hec-ink-soft">{m.about}</span>
                        </button>
                      ))}
                    </div>

                    {conceptModes.length > 0 && (
                      <div className="rounded-hec-md border border-hec-line bg-hec-sunken/40 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-hec-small font-semibold text-hec-ink">
                              Thinking &amp; Concept Challenges ({conceptModes.length} topic-deepening modes)
                            </p>
                            <p className="text-hec-caption text-hec-ink-soft">
                              Pairs your question set with cause-and-effect, perspective, evidence, and logic debates.
                            </p>
                          </div>
                          <button
                            type="button"
                            className={PILL(showConceptLabs || selectedIsConcept)}
                            onClick={() => setShowConceptLabs((v) => !v)}
                          >
                            {showConceptLabs || selectedIsConcept ? "Hide thinking challenges" : "Browse thinking challenges"}
                          </button>
                        </div>
                        {(showConceptLabs || selectedIsConcept) && (
                          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                            {conceptModes.map((m) => (
                              <button key={m.id} type="button" role="radio" aria-checked={mode?.id === m.id} onClick={() => setModeId(m.id)} data-arcade-mode={m.id}
                                className={cn("rounded-hec-md border p-3.5 text-left transition-colors duration-hec-hover ease-hec", FOCUS, mode?.id === m.id ? "border-hec-action bg-hec-raised ring-1 ring-hec-action" : "border-hec-line bg-hec-paper hover:bg-hec-raised")}>
                                <span className="block text-hec-small font-semibold text-hec-ink">{m.name}</span>
                                <span className="mt-0.5 block text-hec-caption text-hec-ink-soft">{m.about}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="max-w-xl">
                <label className="block text-hec-small font-medium text-hec-ink" htmlFor="arcade-set">Questions</label>
                <select id="arcade-set" className={cn(SELECT, "mt-1")} value={set.id} onChange={(e) => setSetId(e.target.value)}>
                  {own.length > 0 && <optgroup label="Your sets">{own.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.questions.length})</option>)}</optgroup>}
                  {orderedBooks.map((b) => {
                    const units = readyEntries.filter((e) => e.book === b.key);
                    const groupLabel = b.key === classReadyBook ? `${b.label} (this class)` : b.label;
                    return (
                      <optgroup key={b.key} label={groupLabel}>
                        {units.map((u) => <option key={u.id} value={u.id}>{u.title} ({u.questionCount})</option>)}
                      </optgroup>
                    );
                  })}
                  <optgroup label="Samples to try">{SAMPLE_SETS.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.questions.length})</option>)}</optgroup>
                </select>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <Choice<Shift> label={`Level (${name} plays at “${base.name}”)`} value={shift} onChange={setShift} options={[{ value: -1 as Shift, label: "Easier" }, { value: 0 as Shift, label: "The class's level" }, { value: 1 as Shift, label: "Harder" }]} />
                <Choice<number> label="Crews" value={crews} onChange={setCrews} options={[2, 3, 4].map((n) => ({ value: n, label: `${n} crews` }))} />
                <Choice<number> label="Length" value={gates} onChange={setGates} options={lengths} />
                {!mode?.noMic && <Choice<GameAnswers> label="Answers" value={answers} onChange={setAnswers} options={[{ value: "question" as GameAnswers, label: "As each question says" }, { value: "say" as GameAnswers, label: "Everything aloud" }, { value: "quiet" as GameAnswers, label: "Quiet: tap, build, type" }]} />}
                {base.seconds != null && !mode?.noMic && (
                  <Choice<ClockChoice> label="Clock" value={clock} onChange={setClock} options={[{ value: "auto" as ClockChoice, label: "Usual" }, { value: "off" as ClockChoice, label: "No clock" }, { value: "relaxed" as ClockChoice, label: "Relaxed" }, { value: "fast" as ClockChoice, label: "Fast" }]} />
                )}
                {mode?.looks && (
                  <Choice<string> label="City" value={look} onChange={pickLook} options={[{ value: "surprise", label: "A different one each game" }, ...LOOKS.map((l) => ({ value: l.id, label: l.name }))]} />
                )}
                <Choice<"on" | "off"> label="Earlier questions" value={spaced ? "on" : "off"} onChange={(v) => setSpaced(v === "on")} options={[{ value: "on", label: "Bring some back" }, { value: "off", label: "Only this set" }]} />
                {!mode?.noMic && (
                  <Choice<SimultaneousMode>
                    label="Turns"
                    value={simultaneous}
                    onChange={setSimultaneous}
                    options={SIMULTANEOUS_LIST.map((m) => ({ value: m.id, label: m.label }))}
                  />
                )}
                <Choice<"on" | "off">
                  label="Class goal"
                  value={classGoalOn ? "on" : "off"}
                  onChange={(v) => setClassGoalOn(v === "on")}
                  options={[{ value: "on", label: "Beat last week + final co-op round" }, { value: "off", label: "Off" }]}
                />
                {answers !== "quiet" && !mode?.noMic && (
                  <Choice<"mic" | "teacher"> label="Spoken answers" value={micOn ? "mic" : "teacher"} onChange={(v) => setMic(v === "mic")} options={[{ value: "teacher", label: "I listen and press the key" }, { value: "mic", label: "The microphone listens too" }]} />
                )}
                <Choice<TeacherFacePolicy>
                  label="Student photos & avatars on class screen"
                  value={facePolicy}
                  onChange={changeFacePolicy}
                  options={[
                    { value: "student_choice", label: "Student choice (photo or avatar)" },
                    { value: "avatars_only", label: "Avatars only (hide real photos)" },
                    { value: "photos_allowed", label: "Real photos (respecting opt-outs)" },
                    { value: "initials_only", label: "Initials only (privacy mode)" },
                  ]}
                />
              </div>

              {answers !== "quiet" && !mode?.noMic && micOn && (
                <ClassMicPicker mic={classMic} id="arcade-class-mic" />
              )}

              {/* Personal Class Squad Strip: displays every student's photo / custom avatar / preset avatar for the selected class */}
              <div className="space-y-2.5 rounded-hec-md border border-hec-line bg-hec-sunken/50 p-4" data-class-player-photos>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-hec-small font-medium text-hec-ink">
                    {name} squad ({players.length} {players.length === 1 ? "student" : "students"}
                    {pool.data?.from === "present" ? " marked present" : " enrolled — register not marked yet"})
                  </p>
                  <span className="flex items-center gap-1.5 text-hec-caption text-hec-ink-soft">
                    <ShieldCheck className="h-3.5 w-3.5 text-hec-leaf" aria-hidden="true" />
                    Tap any student chip to mask/unmask for this session · students without photos get a preset avatar
                  </span>
                </div>
                {resolvedRoster.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {resolvedRoster.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleMaskStudent(s.id)}
                        title={s.masked ? "Click to show student's face/avatar again" : "Click to mask to initials for this lesson"}
                        data-roster-student={s.id}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-hec-small transition-colors",
                          s.masked
                            ? "border-hec-line bg-hec-paper opacity-75"
                            : "border-hec-line-strong bg-hec-raised hover:bg-hec-paper",
                        )}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-brass/60 bg-hec-sunken text-hec-caption font-bold text-hec-ink">
                          {s.face.src ? (
                            <img src={s.face.src} alt="" className="h-full w-full object-cover" />
                          ) : (
                            s.face.initials
                          )}
                        </span>
                        <span className="font-medium text-hec-ink">{s.name}</span>
                        {(s.studentOptOut || s.masked) && (
                          <EyeOff className="h-3.5 w-3.5 text-hec-ink-soft" aria-label="Photo privacy active" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-hec-caption text-hec-ink-soft">
                  {base.seconds == null && "No countdown at this level: children this age answer better without one. "}
                  {spaced && comeBack.length > 0 && `${comeBack.length} earlier question${comeBack.length === 1 ? "" : "s"} will come back (${[
                    comeBack.filter((b) => b.pick.why === "missed").length ? `${comeBack.filter((b) => b.pick.why === "missed").length} missed before` : "",
                    comeBack.filter((b) => b.pick.why === "week").length ? `${comeBack.filter((b) => b.pick.why === "week").length} from about a week ago` : "",
                  ].filter(Boolean).join(", ")}): remembering again after a gap is what makes it stick.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={BUTTON_BRASS} disabled={opening || !mode || players.length < 1 || set.questions.length < 1 || tooYoung} onClick={() => void start()} data-arcade-start>
                  {micOn && <Mic className="h-5 w-5" aria-hidden="true" />}Start the game
                </button>
                {problem && <button type="button" className={BUTTON_SECONDARY} onClick={() => launch(null)}>Play without the microphone</button>}
              </div>
              {tooYoung ? (
                <p role="alert" className="text-hec-small text-hec-ink">{mode?.name.replace(/^Hushbreakers:\s*/i, "")} is for classes that read and write: every answer is typed, and the youngest classes never type in a game. Choose another game for {name}.</p>
              ) : mode?.noMic ? (
                <p className="text-hec-small text-hec-ink-soft">
                  No microphone and no clock. The hidden words are the one-word answers in your set (the question is the clue); a set with too few is filled from a word list for the class's level.
                  Every try must be a real English word, spelled right; a word the list does not know is handed back, and you can let it count.
                </p>
              ) : problem ? (
                <p role="alert" className="text-hec-small text-hec-ink">The microphone could not be opened on this computer. You can still play: the children say their answers and you press the key.</p>
              ) : (
                <p className="text-hec-small text-hec-ink-soft">
                  {micOn ? "The microphone listens only while a child answers and nothing is recorded. It never marks an answer wrong: your key decides." : "You are the judge: Space for right, X for one more try."} Crews are ranked, never children: each child's own answers are kept for you below. The right answer and its explanation are shown after every question.
                </p>
              )}
            </section>

            <QuestionSets sets={own} canSave={canSave} selectedMode={mode ? { id: mode.id, name: mode.name } : undefined} onSave={onSaveSet}
              onRename={async (id, title) => { if (id.startsWith("visit-")) setVisit((v) => v.map((s) => (s.id === id ? { ...s, title } : s))); else { await renameSet(id, title); await refreshSets(); } }}
              onRemove={async (id) => { if (id.startsWith("visit-")) setVisit((v) => v.filter((s) => s.id !== id)); else { await archiveSet(id); await refreshSets(); } }} />
            {!canSave && <p className="text-hec-small text-hec-ink-soft">Keeping question sets and setting games for home start with the next update of the app. Until then a sheet you upload plays on this visit only.</p>}

            {canSave && (assigned.isError ? (
              <p className="text-hec-small text-hec-ink-soft">The games set for home could not be loaded.</p>
            ) : assigned.data && (
              <HomeGames className={name} assignments={assigned.data} tryHref={`/games-preview?book=${tryKey}`} cannot={{ sprint: noBook, treasure: noBook, grammar: noBook }}
                onSet={async (game, dueOn) => { await assign({ classId, game, place: "home", dueOn }); await refreshAssigned(); }}
                onDue={async (id, dueOn) => { await setDue(id, dueOn); await refreshAssigned(); }}
                onEnd={async (id) => { await unassign(id); await refreshAssigned(); }} />
            ))}

            {canSave && assigned.data && missionGames.data && (
              <MissionsPanel key={classId} className={name} modes={homeModes} sets={saved.data ?? []} ready={homeReady} assignments={assigned.data} plays={missionGames.data} names={names}
                onSet={async (m) => { await assign({ classId, game: m.game, place: "home", setId: await keptSetId(m.setId), dueOn: m.dueOn, shift: m.shift, answers: m.answers }); await refreshAssigned(); }}
                onDue={async (id, dueOn) => { await setDue(id, dueOn); await refreshAssigned(); }}
                onEnd={async (id) => { await unassign(id); await refreshAssigned(); }} />
            )}

            {canSave && history.data && (
              <ProgressPanel className={name} history={history.data} questionOf={questionOf}
                records={childRecords(players, history.data, (missionGames.data ?? []).filter((m) => Date.parse(m.playedAt) >= Date.now() - 28 * 86_400_000))} />
            )}

            {canSave && (plays.data?.length ?? 0) > 0 && (
              <section className="space-y-3" aria-labelledby="arcade-plays-title">
                <h2 id="arcade-plays-title" className="font-display text-hec-h3 font-medium text-hec-ink">Class games played</h2>
                <ul className="divide-y divide-hec-line border-y border-hec-line text-hec-small text-hec-ink">
                  {plays.data!.map((g) => (
                    <li key={g.id} className="flex flex-wrap gap-x-4 gap-y-1 py-2">
                      <span className="w-28 text-hec-ink-soft">{new Date(g.playedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                      <span className="min-w-0 flex-1 basis-56">{MODES.find((m) => m.id === g.game)?.name ?? g.game}: {g.setTitle || "questions"}</span>
                      <span>{g.right} of {g.asked} right first time</span>
                      <span className="text-hec-ink-soft">{g.crews.map((c) => `${c.name} ${c.gems}`).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
          </UnderlineTabsContent>
          <UnderlineTabsContent value="speaking" className="pt-6">
            <TeacherSpeakContent />
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Page>
    </Layout>
  );
}
