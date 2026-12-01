import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookOpen, Plus, X } from "lucide-react";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { serverDetail } from "@/lib/lessonWorkspace";
import { type CurriculumLesson, courseOf, lessonLabel, nextLesson, sortLessons } from "@/lib/curriculumLessons";

// The tables are new (20261121150000) and not in the generated types yet.
const db = supabase as any;

/**
 * "What did this lesson cover?" The teacher picks the course book lesson(s);
 * lesson-report-draft reads them and starts the report's objectives from the
 * book's. Suggests the lesson after the one this class covered last time.
 *
 * Aurelia C3 (R6 Major 1, the Report region): shaped loading, hec type, hairline rows, 44 px controls with names, a
 * failed read said as failed with Try again (never "not switched on"), a refused save in the house's words with the
 * server's own behind "Details". The reads and both writes are unchanged.
 *
 * Aurelia C4: a failed read of the class's book is said as failed with Try again (R7 Minor 6), and "Add" is an outline
 * button (R7 Minor 4).
 */
export default function LessonPlanPicker({ sessionId, classId, date, canEdit }: { sessionId: string; classId: string; date: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const planKey = ["session-lesson-plan", sessionId];

  // The class's own course and level, from its curriculum text. A class whose book
  // is unset, or is not one of ours, gets no picker; the IELTS class (Sun Class) has
  // no course-book lessons to pick from. Never another course's lessons.
  // A refused or dropped read is a failure, said as one (C4, R7 Minor 6): never "this class's book is not set".
  const book = useQuery({
    queryKey: ["lesson-plan-book", classId],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await db.from("classes").select("curriculum").eq("id", classId).maybeSingle();
      if (error) throw error;
      return { text: (data?.curriculum as string | null) ?? null, ...courseOf(data?.curriculum) };
    },
  });
  const curriculum = book.data?.curriculum ?? null;
  const classLevel = book.data?.level ?? null;
  const hasLessonRows = curriculum === "oxford-discover-2e" || curriculum === "reach-higher";

  const lessons = useQuery({
    queryKey: ["curriculum-lessons", curriculum],
    enabled: hasLessonRows,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<CurriculumLesson[]> => {
      const { data, error } = await db.from("curriculum_lessons").select("*").eq("curriculum", curriculum);
      if (error) throw error;
      return sortLessons(data ?? []);
    },
  });

  const plan = useQuery({
    queryKey: planKey,
    queryFn: async (): Promise<{ id: string; position: number; lesson: CurriculumLesson }[]> => {
      const { data, error } = await db.from("session_lesson_plans").select("id, position, curriculum_lessons(*)")
        .eq("session_id", sessionId).order("position");
      if (error) throw error;
      return (data ?? []).map((r: any) => ({ id: r.id, position: r.position, lesson: r.curriculum_lessons }));
    },
  });

  // The last lesson this class covered before this one.
  const context = useQuery({
    queryKey: ["lesson-plan-context", classId, date],
    queryFn: async () => {
      const { data: prev } = await db.from("session_lesson_plans").select("lesson_id, position, sessions!inner(class_id, date)")
        .eq("sessions.class_id", classId).lt("sessions.date", date)
        .order("date", { referencedTable: "sessions", ascending: false }).order("position", { ascending: false }).limit(1);
      return { lastId: (prev?.[0]?.lesson_id as string | undefined) ?? null };
    },
  });

  // Only the class's own level when its book names one (Oxford Discover 3 sees Level 3 only).
  const rows = lessons.data ?? [];
  const all = useMemo(() => (classLevel === null ? rows : rows.filter((l) => l.level === classLevel)), [rows, classLevel]);
  const levels = useMemo(() => [...new Set(all.map((l) => l.level))].sort((a, b) => a - b), [all]);
  const last = all.find((l) => l.id === context.data?.lastId) ?? null;
  const [level, setLevel] = useState<number | null>(null);
  const [pick, setPick] = useState<string>("");
  useEffect(() => {
    if (level !== null || !levels.length || context.isLoading) return;
    setLevel(last?.level ?? classLevel ?? (levels.length === 1 ? levels[0] : null));
  }, [levels, last, classLevel, context.isLoading, level]);
  const inLevel = all.filter((l) => l.level === level);
  const suggestion = level !== null ? nextLesson(inLevel, last && last.level === level ? last.id : null) : null;
  useEffect(() => { if (!pick && suggestion) setPick(suggestion.id); }, [suggestion, pick]);

  /** The last save that was refused, in the house's words; the server's own message goes behind "Details". */
  const [saveFailure, setSaveFailure] = useState<{ text: string; detail: string | null } | null>(null);

  const add = useMutation({
    mutationFn: async (lessonId: string) => {
      const position = (plan.data?.reduce((m, p) => Math.max(m, p.position), 0) ?? 0) + 1;
      // set_by / set_at are the server's (session_lesson_plans_fill).
      const { error } = await db.from("session_lesson_plans").insert({ session_id: sessionId, lesson_id: lessonId, position });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: planKey }); setPick(""); setSaveFailure(null); },
    onError: (e: any) => setSaveFailure(e?.code === "23505"
      ? { text: "That lesson is already listed.", detail: null }
      : { text: "The lesson was not added. Try again; if it keeps failing, tell the office.", detail: serverDetail(e) }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("session_lesson_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: planKey }); setSaveFailure(null); },
    onError: (e: any) => setSaveFailure({ text: "The lesson was not removed; it is still listed. Try again.", detail: serverDetail(e) }),
  });

  const note = "text-hec-small text-hec-ink-soft";
  if (book.isLoading) return <SkeletonRows rows={1} figure={false} label="Loading the class's course book" />;
  if (book.error) {
    return (
      <ErrorState title="The class's course book could not be read"
        body="So the course-book lessons cannot be offered. Nothing was changed, and the report can still be built."
        onRetry={() => void book.refetch()} retrying={book.isFetching} />
    );
  }
  if (curriculum === "hec-ielts-sl") {
    return <p className={note}>This class follows HEC's own IELTS Speaking &amp; Listening programme, which has no course-book lesson to choose. The report is written from the lesson itself.</p>;
  }
  if (!hasLessonRows) {
    return <p className={note}>This class's book is {book.data?.text ? `"${book.data.text}", which has no lesson list here` : "not set"}. Set it in Admin &gt; class &gt; Settings to choose a course-book lesson.</p>;
  }
  if (lessons.error || plan.error) {
    // A failed read is said as failed, with Try again; never as "not switched on" (it may be a dropped connection).
    return (
      <ErrorState title="The course-book lessons could not be loaded"
        body="Nothing was changed. If it keeps failing, tell the school's admin: the database may need its latest update."
        onRetry={() => { if (lessons.error) void lessons.refetch(); if (plan.error) void plan.refetch(); }}
        retrying={lessons.isFetching || plan.isFetching} />
    );
  }
  if (lessons.isLoading || plan.isLoading) return <SkeletonRows rows={2} figure={false} label="Loading the course-book lessons" />;
  // Who it waits on and what happens meanwhile (C5, R8 Major 1: the line had no owner and no step).
  if (!all.length) return <p className={note}>The school has not added this book's lessons yet, so none can be chosen. The report is built from the lesson itself.</p>;

  const chosen = plan.data ?? [];
  return (
    <div className="space-y-3">
      {chosen.length === 0 ? (
        <p className={note}>
          Not set. Choose the {curriculum === "reach-higher" ? "Reach Higher" : "Oxford Discover"} lesson you taught, and the report starts from its objectives.
        </p>
      ) : (
        <ul className="divide-y divide-hec-line border-y border-hec-line">
          {chosen.map((p) => (
            <li key={p.id} className="space-y-1 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="flex min-w-0 items-start gap-2 pt-2 text-hec-body font-medium text-hec-ink">
                  <BookOpen aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" />
                  <span className="min-w-0 break-words">Level {p.lesson.level} · {lessonLabel(p.lesson)}</span>
                </p>
                {canEdit && (
                  <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Remove ${lessonLabel(p.lesson)}`}
                    onClick={() => remove.mutate(p.id)} disabled={remove.isPending}>
                    <X aria-hidden="true" className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {p.lesson.big_question && <p className="text-hec-caption text-hec-ink-soft">Big Question: {p.lesson.big_question}</p>}
              <ul className="list-disc space-y-0.5 pl-5 text-hec-small text-hec-ink">{p.lesson.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
              {(p.lesson.grammar || p.lesson.vocabulary.length > 0) && (
                <p className="text-hec-caption text-hec-ink-soft">
                  {p.lesson.grammar ? `Grammar: ${p.lesson.grammar}. ` : ""}{p.lesson.vocabulary.length ? `Words: ${p.lesson.vocabulary.join(", ")}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {saveFailure && (
        <div role="alert" className="space-y-1 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <p className="font-medium text-hec-danger">{saveFailure.text}</p>
          <ServerDetails detail={saveFailure.detail} />
        </div>
      )}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={level !== null ? String(level) : ""} onValueChange={(v) => { setLevel(Number(v)); setPick(""); }}>
            <SelectTrigger className="w-32" aria-label="Level"><SelectValue placeholder="Level" /></SelectTrigger>
            <SelectContent>{levels.map((l) => <SelectItem key={l} value={String(l)}>Level {l}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={pick} onValueChange={setPick} disabled={level === null}>
            <SelectTrigger className="min-w-0 flex-1 basis-56" aria-label="Course-book lesson"><SelectValue placeholder="Choose the lesson" /></SelectTrigger>
            <SelectContent>
              {inLevel.map((l) => (
                <SelectItem key={l.id} value={l.id}>{lessonLabel(l)}{suggestion?.id === l.id ? "  ← next" : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* Outline (C4, R7 Minor 4): the Report region keeps one filled button, Build report or Approve. */}
          <Button size="sm" variant="outline" onClick={() => { if (pick) add.mutate(pick); }} disabled={!pick || add.isPending} aria-busy={add.isPending || undefined}>
            <Plus aria-hidden="true" className="h-4 w-4" />{add.isPending ? "Adding…" : "Add"}
          </Button>
        </div>
      )}
    </div>
  );
}
