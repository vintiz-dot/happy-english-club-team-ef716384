import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, Mic, Users } from "lucide-react";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { useSpinnerClasses, useSpinnerLesson, useSpinnerPool } from "@/components/classroom-tools/useSpinnerClass";
import { useClassDeckState } from "@/components/lessonDecks/useClassDeckState";
import { PipReview } from "@/components/speakGames/PipReview";
import { ClassMicPicker, useClassMic } from "@/components/speakGames/ClassMicPicker";
import { TeamShowdown, type ShowdownSave } from "@/components/speakGames/TeamShowdown";
import { SpeakWords, T } from "@/components/speakGames/text";
import { BUTTON_BRASS, BUTTON_SECONDARY, CARD } from "@/components/student/nova/ivory";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { fetchClassGameProfiles, readTeacherFacePolicy, writeTeacherFacePolicy } from "@/lib/arcade/gameProfilesApi";
import { resolveStudentGameFace, type TeacherFacePolicy } from "@/lib/arcade/playerAvatars";
import { noPlayIdYet, type SpeakAnswer } from "@/lib/speakGames/api";
import { sw } from "@/lib/speakGames/copy";
import { useGameVoiceLog } from "@/lib/speakGames/gameVoiceClient";
import { newGameRunId } from "@/lib/speakGames/gameVoiceLog";
import { START_SKILL } from "@/lib/speakGames/ladder";
import { readsAloud } from "@/lib/speakGames/level";
import { noEar, openEar, type Ear, type EarProblem } from "@/lib/speakGames/listen";
import { useClassBank, type GameClass } from "@/lib/speakGames/useClassBank";
import { cn } from "@/lib/utils";

// The speak_* tables and functions are newer than the generated types.
const db = supabase as any;

interface WeekRow { student_id: string; said_right: number; plays: number; days: number; seconds: number }

/**
 * /teacher/speak-games: Team Showdown on the class's big screen, the class's Teach Pip talks to read and approve
 * (and, for an admin, the switch that turns Teach Pip on), and who has been speaking this week.
 *
 * The page opens on the lesson in progress (the Spinner's rule) and plays with the children marked present in
 * it, or everyone enrolled until the register is marked. The tasks come from the unit the class's deck is on
 * (the teacher can pick another). The microphone is asked for by the teacher's tap on Start; without one the
 * game still runs and the teacher judges every answer.
 */
export function TeacherSpeakContent() {
  const qc = useQueryClient();
  const { user, role } = useAuth();
  const { lesson, ready } = useSpinnerLesson();
  const classes = useSpinnerClasses();
  const [picked, setPicked] = useState<string | null>(null);
  const classId = picked ?? lesson?.classId ?? classes.data?.[0]?.id ?? null;
  const onLesson = !!lesson && lesson.classId === classId;
  const pool = useSpinnerPool(classId, onLesson ? lesson!.sessionId : null, onLesson && lesson!.live);
  const deck = useClassDeckState(classId);
  const [unit, setUnit] = useState<number | null>(null);
  useEffect(() => setUnit(null), [classId]);
  const classMic = useClassMic(user?.id ?? null, true);
  const voiceLog = useGameVoiceLog(user?.id ?? null);
  const runMetaRef = useRef<{ runId: string; turns: number; matched: number; saved: number } | null>(null);

  const cls = useQuery({
    queryKey: ["speak-class", classId],
    enabled: !!classId,
    queryFn: async (): Promise<GameClass | null> => {
      const { data, error } = await supabase.from("classes").select("id, name, curriculum, age_range").eq("id", classId!).maybeSingle();
      if (error) throw error;
      return data ? { id: data.id, name: data.name || "Class", curriculum: data.curriculum, ageRange: data.age_range } : null;
    },
  });
  const book = useClassBank(cls.data ?? null, deck.state?.deck_id ?? null, unit);

  // The class's place on the ladder: the average of its children who have played, or the start.
  const skill = useQuery({
    queryKey: ["speak-class-skill", classId],
    enabled: !!classId,
    queryFn: async () => {
      const { data, error } = await db.from("speak_players").select("skill").eq("class_id", classId);
      if (error || !data?.length) return START_SKILL;
      return data.reduce((s: number, r: { skill: number | string }) => s + Number(r.skill), 0) / data.length;
    },
  });
  const week = useQuery({
    queryKey: ["speak-class-week", classId],
    enabled: !!classId,
    queryFn: async () => {
      const { data, error } = await db.rpc("speak_class_week", { p_class: classId });
      if (error) throw error;
      return { total: Number(data?.class_said_right ?? 0), rows: (data?.children ?? []) as WeekRow[] };
    },
  });

  const [ear, setEar] = useState<Ear | null>(null);
  const [problem, setProblem] = useState<EarProblem | null>(null);
  const [opening, setOpening] = useState(false);
  const close = useCallback(() => {
    const m = runMetaRef.current;
    if (m && ear && ear.name !== "none") {
      voiceLog.add({
        runId: m.runId,
        step: "close",
        game: "showdown",
        classId,
        sessionId: onLesson ? lesson!.sessionId : null,
        detail: { turns: m.turns, matched: m.matched, saved: m.saved },
      });
      voiceLog.flush();
    }
    runMetaRef.current = null;
    setEar((e) => { e?.close(); return null; });
    void qc.invalidateQueries({ queryKey: ["speak-class-week", classId] });
    void qc.invalidateQueries({ queryKey: ["speak-class-skill", classId] });
  }, [qc, classId, ear, lesson, onLesson, voiceLog]);
  useEffect(() => () => { setEar((e) => { e?.close(); return null; }); }, []);

  const start = async () => {
    setOpening(true);
    setProblem(null);
    const runId = newGameRunId();
    const sessionId = onLesson ? lesson!.sessionId : null;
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
        game: "showdown",
        classId,
        sessionId,
        detail: { problem: e },
      });
      setProblem(e);
      return;
    }
    runMetaRef.current = { runId, turns: 0, matched: 0, saved: 0 };
    voiceLog.add({
      runId,
      step: "open",
      game: "showdown",
      classId,
      sessionId,
      detail: {
        ear: e.name,
        mic: e.micLabel ?? "unknown",
        micWhy: e.micWhy ?? "auto",
        classroom: !!e.classroom,
      },
    });
    setEar(e);
  };

  const onSave = useCallback(async (seconds: number, results: { student_id: string; score: number; answers: SpeakAnswer[] }[], playId?: string): Promise<ShowdownSave> => {
    const send = (id?: string) => db.rpc("speak_class_finish", { p_class: classId, p_game: "showdown", p_seconds: Math.round(seconds), p_results: results, ...(id ? { p_play: id } : {}) });
    let { data, error } = await send(playId);
    if (playId && noPlayIdYet(error)) ({ data, error } = await send());
    if (error) throw new Error(error.message);
    const saved = (data?.saved ?? []).length;
    if (runMetaRef.current) runMetaRef.current.saved += saved;
    return { saved, skipped: (data?.skipped ?? []).length };
  }, [classId]);

  const onShowdownVoiceTurn = useCallback((turn: { kind: string; matched: boolean; why: string; hasText: boolean; hasError: boolean; error?: string | null }) => {
    const m = runMetaRef.current;
    if (!m) return;
    m.turns += 1;
    if (turn.matched) m.matched += 1;
    if (turn.error) {
      voiceLog.add({
        runId: m.runId,
        step: "error",
        game: "showdown",
        classId,
        sessionId: onLesson ? lesson!.sessionId : null,
        detail: { error: turn.error, kind: turn.kind },
      });
    }
    voiceLog.add({
      runId: m.runId,
      step: "turn",
      game: "showdown",
      classId,
      sessionId: onLesson ? lesson!.sessionId : null,
      detail: {
        kind: turn.kind,
        matched: turn.matched,
        why: turn.why,
        hasText: turn.hasText,
        hasError: turn.hasError,
      },
    });
  }, [classId, lesson, onLesson, voiceLog]);

  const [facePolicy, setFacePolicy] = useState<TeacherFacePolicy>(() => readTeacherFacePolicy(classId));
  useEffect(() => { setFacePolicy(readTeacherFacePolicy(classId)); }, [classId]);
  const changeFacePolicy = (next: TeacherFacePolicy) => {
    setFacePolicy(next);
    writeTeacherFacePolicy(classId, next);
  };
  const rawStudentIds = useMemo(() => (pool.data?.students ?? []).map((s) => s.id), [pool.data]);
  const classProfiles = useQuery({
    queryKey: ["class-game-profiles", classId, rawStudentIds.join(",")],
    enabled: !!classId && rawStudentIds.length > 0,
    queryFn: () => fetchClassGameProfiles(rawStudentIds),
  });
  const rosterWithFaces = useMemo(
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
        });
        return { ...s, avatarUrl: face.src, face, studentOptOut: !!prof?.hidePhotoOnClassScreen };
      }),
    [pool.data, classProfiles.data, facePolicy],
  );
  const players = useMemo(() => rosterWithFaces.map(({ id, name, label, avatarUrl }) => ({ id, name, label, avatarUrl })), [rosterWithFaces]);
  const names = useMemo(() => new Map(players.map((p) => [p.id, p.label])), [players]);
  const title = sw("showdown.name");

  if (ear && cls.data) {
    return (
      <SpeakWords vi={false}>
        <TeamShowdown
          players={players} bank={book.bank} skill={skill.data ?? START_SKILL} focusUnit={book.focusUnit}
          readAloud={readsAloud(book.level)} ear={ear} onVoiceTurn={onShowdownVoiceTurn} onSave={onSave} onClose={close}
        />
      </SpeakWords>
    );
  }

  const loading = !ready || classes.isLoading || (!!classId && (cls.isLoading || pool.isLoading));
  return (
    <SpeakWords vi={false}>
      {classes.isError ? (
        <ErrorState title="Your classes could not be loaded" onRetry={() => { void classes.refetch(); }} retrying={classes.isFetching} />
      ) : loading ? (
        <SkeletonRows rows={4} label="Loading the class" />
      ) : !classId ? (
        <EmptyState kind="none" title="No class to play with yet" />
      ) : (
        <div className="space-y-8">
              {(classes.data?.length ?? 0) > 1 && (
                <div role="group" aria-label="Class" className="flex flex-wrap gap-2">
                  {classes.data!.map((c) => (
                    <button
                      key={c.id} type="button" aria-pressed={classId === c.id} onClick={() => setPicked(c.id)}
                      className={cn("min-h-hec-target rounded-full border px-4 py-2 text-hec-small font-medium transition-colors duration-hec-hover ease-hec", FOCUS,
                        classId === c.id ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken")}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              {book.status === "none" ? (
                <EmptyState kind="processing" title={<T k="noBook" />} body={<T k="noBook.body" />} />
              ) : (
                <section className={cn(CARD, "space-y-4")}>
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass"><Users className="h-7 w-7" /></span>
                    <h2 className="font-display text-hec-h2 font-medium text-hec-ink">{title.en}</h2>
                  </div>
                  <p className="text-hec-body text-hec-ink-soft"><T k="showdown.body" /></p>
                  {book.firstWords && <p className="text-hec-small text-hec-ink-soft" data-first-words-note><T k="firstWords.teacher" /></p>}
                  <div className="space-y-3 rounded-hec-md border border-hec-line bg-hec-sunken/50 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-hec-small font-medium text-hec-ink">
                        {players.length} children{pool.data?.from === "present" ? " marked present" : " enrolled (the register is not marked yet)"}
                      </p>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Classroom faces">
                        {([
                          ["student_choice", "Student choice"],
                          ["avatars_only", "Avatars only"],
                          ["photos_allowed", "Real photos"],
                          ["initials_only", "Initials only"],
                        ] as const).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            aria-pressed={facePolicy === val}
                            onClick={() => changeFacePolicy(val)}
                            className={cn(
                              "rounded-full border px-3 py-1 text-hec-caption font-medium transition-colors",
                              facePolicy === val
                                ? "border-hec-action bg-hec-action text-hec-on-action"
                                : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-paper",
                            )}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    {rosterWithFaces.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {rosterWithFaces.map((p) => (
                          <span key={p.id} className="inline-flex items-center gap-2 rounded-full border border-hec-line-strong bg-hec-raised py-1 pl-1.5 pr-3 text-hec-small text-hec-ink">
                            <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-brass/60 bg-hec-sunken text-hec-caption font-bold">
                              {p.face.src ? <img src={p.face.src} alt="" className="h-full w-full object-cover" /> : p.face.initials}
                            </span>
                            <span>{p.label}</span>
                            {p.studentOptOut && <EyeOff className="h-3.5 w-3.5 text-hec-ink-soft" aria-label="Photo privacy active" />}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <label className="block text-hec-small font-medium text-hec-ink" htmlFor="showdown-unit"><T k="unit.pick" /></label>
                  <select
                    id="showdown-unit" value={book.focusUnit ?? ""} onChange={(e) => setUnit(Number(e.target.value))}
                    className={cn("min-h-hec-target w-full max-w-xl rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink", FOCUS)}
                  >
                    {book.units.map((u) => <option key={u.unit} value={u.unit}>{u.unit}. {u.title}{u.unit === book.nowUnit ? " (the deck the class is on)" : ""}</option>)}
                  </select>
                  <ClassMicPicker mic={classMic} id="showdown-class-mic" />
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" className={BUTTON_BRASS} disabled={opening || book.status !== "ready" || players.length < 2} onClick={() => void start()} data-showdown-open>
                      <Mic className="h-5 w-5" aria-hidden="true" />Open the game
                    </button>
                    {problem && <button type="button" className={BUTTON_SECONDARY} onClick={() => setEar(noEar())}><T k="showdown.nomic" /></button>}
                  </div>
                  {problem ? (
                    <p role="alert" className="text-hec-small text-hec-ink-soft">The microphone could not be opened on this computer. You can still play: you judge every answer.</p>
                  ) : (
                    <p className="text-hec-small text-hec-ink-soft">The microphone listens only while a child answers and nothing is recorded. It suggests; you decide every answer. Each child gets 5 class points for a task said right, at most 40 a game and 100 a day.</p>
                  )}
                </section>
              )}

              {book.status !== "none" && <PipReview classId={classId} isAdmin={role === "admin"} names={names} />}

              <section className="space-y-3">
                <h2 className="font-display text-hec-h3 font-medium text-hec-ink">Who has been speaking this week</h2>
                {week.isLoading ? <SkeletonRows rows={3} label="Loading the week" /> : week.isError ? (
                  <p className="text-hec-small text-hec-ink-soft">This week's plays could not be loaded.</p>
                ) : (week.data?.rows.length ?? 0) === 0 ? (
                  <p className="text-hec-small text-hec-ink-soft">No games played yet this week, in class or at home.</p>
                ) : (
                  <table className="w-full max-w-2xl text-left text-hec-small">
                    <thead className="text-hec-ink-soft">
                      <tr><th className="py-2 pr-4 font-medium">Child</th><th className="py-2 pr-4 font-medium">Said right</th><th className="py-2 pr-4 font-medium">Games</th><th className="py-2 pr-4 font-medium">Days</th><th className="py-2 font-medium">Minutes</th></tr>
                    </thead>
                    <tbody className="divide-y divide-hec-line border-y border-hec-line tabular-nums text-hec-ink">
                      {week.data!.rows.map((r) => (
                        <tr key={r.student_id}>
                          <td className="py-2 pr-4">{names.get(r.student_id) ?? "A child not in the room today"}</td>
                          <td className="py-2 pr-4">{r.said_right}</td><td className="py-2 pr-4">{r.plays}</td><td className="py-2 pr-4">{r.days}</td><td className="py-2">{Math.round(r.seconds / 60)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}
    </SpeakWords>
  );
}

export default function TeacherSpeakGames() {
  return <Navigate to="/teacher/arcade?tab=speaking" replace />;
}
