/**
 * Teacher Vocabulary Audit — monthly dashboard
 * =============================================
 * Read-only view for teachers to audit vocabulary engagement in the classes
 * they teach. (It lists what children saved and practised; it approves nothing.
 * Words read off a page wait for approval in Smart Upload.)
 *
 * Macro view ("Whole Class"):
 *   - Total saves, total practice answers, accuracy, total points awarded
 *   - Leaderboard of students by saves + practice points this month
 *
 * Micro view ("Individual Student"):
 *   - Picks a student from the class
 *   - Shows that student's saved words this month (with their own examples)
 *   - Shows their practice answer history
 *
 * Access control is enforced at the DB layer via RLS policies that check
 * `is_teacher_of_class(auth.uid(), class_id)`. The frontend additionally
 * gates the page to users with the "teacher" role.
 *
 * Aurelia TCH-MATERIALS: presentation only. The three reads below are the
 * same requests in the same order as before (they stay hand-rolled effects);
 * they now also keep their error, and "Try again" re-runs them.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Layout from "@/components/Layout";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { contextNote, effectiveClassId, readPageContext, withClass } from "@/lib/teacherPageContext";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  Section,
  SkeletonRows,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  RowList,
  RowItem,
  UnderlineTabs,
  UnderlineTabsContent,
  NAME,
} from "@/components/aurelia";
import { cn } from "@/lib/utils";

interface ClassRow { id: string; name: string }
interface StudentRow { id: string; user_id: string | null; full_name: string }
interface ClassMember { studentId: string; userId: string | null; fullName: string }

interface ActivityRow {
  id: string;
  user_id: string;
  student_id: string | null;
  word: string | null;
  activity_type: "save" | "practice_correct" | "practice_incorrect" | "edit" | "delete";
  points_awarded: number;
  created_at: string;
}

interface EntryRow {
  id: string;
  user_id: string;
  student_id: string | null;
  word: string;
  root_word: string;
  cefr: string | null;
  definition_en: string | null;
  definition_vi: string | null;
  user_examples: string[];
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

function monthBounds(yyyymm: string): { start: string; end: string } {
  const [y, m] = yyyymm.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

function currentYyyyMm(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(yyyymm: string, delta: number): string {
  const [y, m] = yyyymm.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "2026-11" as "November 2026" (display only). */
function monthLabel(yyyymm: string): string {
  const [y, m] = yyyymm.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function TeacherVocabularyAudit() {
  const { user, role, loading: authLoading } = useAuth();

  // Class + month state
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedClass, setSelectedClass] = useState<string | "">("");
  const [month, setMonth] = useState<string>(currentYyyyMm());

  // View mode
  const [viewMode, setViewMode] = useState<"macro" | "micro">("macro");
  const [selectedStudent, setSelectedStudent] = useState<string | "">("");

  // Data state
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [members, setMembers] = useState<ClassMember[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [entries, setEntries] = useState<EntryRow[]>([]);
  // A failed read is its own state, never "no classes" or "no activity".
  const [classesFailed, setClassesFailed] = useState(false);
  const [membersFailed, setMembersFailed] = useState(false);
  const [dataFailed, setDataFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // C1 (30 Nov 2026): opened from a lesson (`?class=` / `?session=`), the audit starts on that class when it is
  // one of the classes listed here, and says so; picking another class drops the link. The reads are the same.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkCtx = readPageContext(searchParams);
  const { lesson: linkLesson } = useLessonContext(linkCtx.sessionId);
  const linkClassId = effectiveClassId(linkCtx, linkLesson && linkLesson !== "failed" ? linkLesson.class_id : null);
  const linkNote = contextNote({
    ctx: linkCtx,
    classes: loadingClasses || classesFailed ? null : classes,
    lesson: linkLesson,
  });
  const linkApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!linkClassId || linkApplied.current === linkClassId) return;
    if (!classes.some((c) => c.id === linkClassId)) return;
    linkApplied.current = linkClassId;
    setSelectedClass(linkClassId);
  }, [linkClassId, classes]);
  const pickClass = (id: string) => {
    setSelectedClass(id);
    if (linkCtx.classId || linkCtx.sessionId) setSearchParams((prev) => withClass(prev, null), { replace: true });
  };
  // "Use my first class": the link and its class go, back to the first class (the page's own start, as before).
  const clearLink = () => {
    const linked = linkApplied.current ?? linkCtx.classId;
    if (linked && selectedClass === linked && classes.length > 0) setSelectedClass(classes[0].id);
    setSearchParams((prev) => withClass(prev, null), { replace: true });
  };

  // ── Load teacher's classes ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.id) { setLoadingClasses(false); return; }
      setLoadingClasses(true);
      setClassesFailed(false);

      const { data: teacher, error: teacherError } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (teacherError) {
        if (cancelled) return;
        setClassesFailed(true);
        setLoadingClasses(false);
        return;
      }

      if (!teacher) {
        setClasses([]);
        setLoadingClasses(false);
        return;
      }

      const { data: cls, error: classesError } = await supabase
        .from("classes")
        .select("id, name, is_active")
        .eq("default_teacher_id", teacher.id)
        .eq("is_active", true)
        .order("name");

      if (cancelled) return;
      if (classesError) {
        setClassesFailed(true);
        setLoadingClasses(false);
        return;
      }
      const rows = (cls || []).map((c: any) => ({ id: c.id, name: c.name }));
      setClasses(rows);
      // A lesson link's class first (C1), else the first class, as before.
      const fromLink = linkCtx.classId && rows.some((r) => r.id === linkCtx.classId) ? linkCtx.classId : null;
      if (rows.length > 0 && !selectedClass) setSelectedClass(fromLink ?? rows[0].id);
      setLoadingClasses(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, reloadKey]);

  // ── Load class members ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!selectedClass) { setMembers([]); return; }
      setMembersFailed(false);
      const today = new Date().toISOString().slice(0, 10);
      const { data, error: membersError } = await (supabase as any)
        .from("enrollments")
        .select("students!inner(id, full_name, linked_user_id)")
        .eq("class_id", selectedClass)
        .or(`end_date.is.null,end_date.gte.${today}`);
      if (cancelled) return;
      if (membersError) { setMembersFailed(true); return; }
      const rows: ClassMember[] = (data || []).map((row: any) => ({
        studentId: row.students.id,
        userId: row.students.linked_user_id,
        fullName: row.students.full_name,
      }));
      setMembers(rows);
      if (rows.length > 0 && !selectedStudent) setSelectedStudent(rows[0].studentId);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClass, reloadKey]);

  // ── Load activity + entries for the selected class+month ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!selectedClass) { setActivity([]); setEntries([]); return; }
      setLoadingData(true);
      setDataFailed(false);
      const { start, end } = monthBounds(month);

      const [{ data: actData, error: actError }, { data: entryData, error: entryError }] = await Promise.all([
        (supabase as any)
          .from("vocab_activity_log")
          .select("id, user_id, student_id, word, activity_type, points_awarded, created_at")
          .eq("class_id", selectedClass)
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false }),
        (supabase as any)
          .from("student_vocabulary_entries")
          .select("id, user_id, student_id, word, root_word, cefr, definition_en, definition_vi, user_examples, image_url, created_at, updated_at")
          .eq("class_id", selectedClass)
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false }),
      ]);

      if (cancelled) return;
      if (actError || entryError) {
        setDataFailed(true);
        setLoadingData(false);
        return;
      }
      setActivity((actData as ActivityRow[]) || []);
      setEntries((entryData as EntryRow[]) || []);
      setLoadingData(false);
    })();
    return () => { cancelled = true; };
  }, [selectedClass, month, reloadKey]);

  // ── Aggregations ──
  const macroStats = useMemo(() => {
    const totalSaves = activity.filter((a) => a.activity_type === "save").length;
    const totalCorrect = activity.filter((a) => a.activity_type === "practice_correct").length;
    const totalIncorrect = activity.filter((a) => a.activity_type === "practice_incorrect").length;
    const totalAnswers = totalCorrect + totalIncorrect;
    const accuracy = totalAnswers > 0 ? (totalCorrect / totalAnswers) * 100 : 0;
    const totalPoints = activity.reduce((sum, a) => sum + (a.points_awarded || 0), 0);

    // Per-student rollup
    const byStudent = new Map<string, { studentId: string; saves: number; correct: number; incorrect: number; points: number }>();
    for (const a of activity) {
      const sid = a.student_id ?? `user-${a.user_id}`;
      const cur = byStudent.get(sid) || { studentId: sid, saves: 0, correct: 0, incorrect: 0, points: 0 };
      if (a.activity_type === "save") cur.saves++;
      if (a.activity_type === "practice_correct") cur.correct++;
      if (a.activity_type === "practice_incorrect") cur.incorrect++;
      cur.points += a.points_awarded || 0;
      byStudent.set(sid, cur);
    }
    const leaderboard = Array.from(byStudent.values()).sort((a, b) => b.points - a.points);

    return { totalSaves, totalCorrect, totalIncorrect, totalAnswers, accuracy, totalPoints, leaderboard };
  }, [activity]);

  const microData = useMemo(() => {
    if (!selectedStudent) return { entries: [] as EntryRow[], activity: [] as ActivityRow[] };
    return {
      entries: entries.filter((e) => e.student_id === selectedStudent),
      activity: activity.filter((a) => a.student_id === selectedStudent),
    };
  }, [selectedStudent, entries, activity]);

  // ── Render guards ──
  if (authLoading) {
    return (
      <Layout title="Vocabulary audit">
        <Page variant="workspace">
          <SkeletonRows rows={3} figure={false} label="Loading" />
        </Page>
      </Layout>
    );
  }

  if (role !== "teacher" && role !== "admin") {
    return (
      <Layout title="Vocabulary audit">
        <Page variant="workspace">
          <EmptyState kind="forbidden" title="Teachers only" body="This page is reserved for class teachers." />
        </Page>
      </Layout>
    );
  }

  const retry = () => setReloadKey((k) => k + 1);

  const dataBody = (view: ReactNodeView) => {
    if (membersFailed || dataFailed) {
      return (
        <ErrorState
          title="This month could not be loaded"
          body="Nothing was changed. This is not the same as no activity."
          onRetry={retry}
        />
      );
    }
    if (loadingData) return <SkeletonRows rows={4} figure label="Loading this month" />;
    return view();
  };

  let body;
  if (loadingClasses) {
    body = <SkeletonRows rows={3} figure={false} label="Loading your classes" />;
  } else if (classesFailed) {
    body = (
      <ErrorState
        title="Your classes could not be loaded"
        body="Nothing was changed. This is not the same as having no classes."
        onRetry={retry}
      />
    );
  } else if (classes.length === 0) {
    body = (
      <EmptyState
        kind="none"
        title="No classes assigned"
        body="You are not the primary teacher of any class yet, so there is nothing to audit."
      />
    );
  } else {
    body = (
      <UnderlineTabs
        label="Audit views"
        value={viewMode}
        onValueChange={(v) => setViewMode(v as "macro" | "micro")}
        items={[
          { value: "macro", label: "Whole class" },
          { value: "micro", label: "One student" },
        ]}
      >
        <UnderlineTabsContent value="macro">
          {dataBody(() => <MacroView stats={macroStats} members={members} />)}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="micro">
          <div className="space-y-6">
            <div className="max-w-sm space-y-2">
              <Label htmlFor="vocab-audit-student">Student</Label>
              <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                <SelectTrigger id="vocab-audit-student" className="w-full">
                  <SelectValue placeholder="Select a student" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.studentId} value={m.studentId}>{m.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {dataBody(() => <MicroView entries={microData.entries} activity={microData.activity} />)}
          </div>
        </UnderlineTabsContent>
      </UnderlineTabs>
    );
  }

  return (
    <Layout title="Vocabulary audit">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Class notes and reports"
          title="Vocabulary audit"
          description="What your students saved and practised in a month, class by class. This page is for reading only; words read off a page are approved in Smart upload."
        />

        <PageContextNote
          note={linkNote}
          what="the audit"
          instead="the audit shows your first class"
          clearLabel="Use my first class"
          onClear={clearLink}
        />

        {/* Class + month picker */}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,18rem)_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="vocab-audit-class">Class</Label>
            <Select value={selectedClass} onValueChange={pickClass}>
              <SelectTrigger id="vocab-audit-class" className="w-full">
                <SelectValue placeholder={loadingClasses ? "Loading..." : "Select a class"} />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <p className="text-hec-small font-medium text-hec-ink" id="vocab-audit-month-label">Month</p>
            <div role="group" aria-labelledby="vocab-audit-month-label" className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="min-h-hec-target min-w-hec-target" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
                <ChevronLeft className="h-5 w-5" aria-hidden={true} />
              </Button>
              <span className="min-w-[9rem] px-2 text-center text-hec-body font-medium text-hec-ink tabular-nums" aria-live="polite">
                {monthLabel(month)}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="min-h-hec-target min-w-hec-target"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                disabled={month >= currentYyyyMm()}
                aria-label="Next month"
              >
                <ChevronRight className="h-5 w-5" aria-hidden={true} />
              </Button>
            </div>
          </div>
        </div>

        {body}
      </Page>
    </Layout>
  );
}

type ReactNodeView = () => React.ReactNode;

// ─── Macro view ──────────────────────────────────────────────────────────

function MacroView({
  stats,
  members,
}: {
  stats: {
    totalSaves: number;
    totalCorrect: number;
    totalIncorrect: number;
    totalAnswers: number;
    accuracy: number;
    totalPoints: number;
    leaderboard: Array<{ studentId: string; saves: number; correct: number; incorrect: number; points: number }>;
  };
  members: ClassMember[];
}) {
  const memberName = (sid: string) => members.find((m) => m.studentId === sid)?.fullName ?? "Unknown";

  // Nothing at all this month: say it once (R1 m12), not as four zero figures, a line and an empty state.
  const nothing =
    stats.totalSaves === 0 && stats.totalAnswers === 0 && stats.totalPoints === 0 && stats.leaderboard.length === 0;
  if (nothing) {
    return (
      <EmptyState
        kind="none"
        title="No vocabulary activity this month yet"
        body="Words the children save and their practice answers appear here as they happen."
      />
    );
  }

  return (
    <div className="space-y-8">
      <StatRow columns={4} phoneColumns={2}>
        <Stat label="Words saved" value={stats.totalSaves} />
        <Stat label="Practice answers correct" value={stats.totalCorrect} />
        <Stat label="Practice answers incorrect" value={stats.totalIncorrect} />
        <Stat label="Points awarded" value={stats.totalPoints} />
      </StatRow>

      <Section
        as="h2"
        size="md"
        title="Most active this month, by points"
        description={
          stats.totalAnswers > 0
            ? `${stats.accuracy.toFixed(0)}% of ${stats.totalAnswers} practice answers were correct.`
            : undefined
        }
      >
        {stats.leaderboard.length === 0 ? (
          <EmptyState kind="none" compact title="No activity for this month yet" />
        ) : (
          <>
            <div className="hidden sm:block">
              <Table caption="Vocabulary activity by student this month">
                <Thead>
                  <tr>
                    <Th numeric>Rank</Th>
                    <Th>Student</Th>
                    <Th numeric>Saved</Th>
                    <Th numeric>Correct</Th>
                    <Th numeric>Incorrect</Th>
                    <Th numeric>Points</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {stats.leaderboard.map((row, i) => (
                    <Tr key={row.studentId}>
                      <TdNum>{i + 1}</TdNum>
                      <Td className={NAME}>{memberName(row.studentId)}</Td>
                      <TdNum>{row.saves}</TdNum>
                      <TdNum>{row.correct}</TdNum>
                      <TdNum>{row.incorrect}</TdNum>
                      <TdNum>{row.points}</TdNum>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="sm:hidden">
              {stats.leaderboard.map((row, i) => (
                <RowItem
                  key={row.studentId}
                  title={`${i + 1}. ${memberName(row.studentId)}`}
                  fields={[
                    { label: "Saved", value: row.saves, numeric: true },
                    { label: "Correct", value: row.correct, numeric: true },
                    { label: "Incorrect", value: row.incorrect, numeric: true },
                    { label: "Points", value: row.points, numeric: true },
                  ]}
                />
              ))}
            </RowList>
          </>
        )}
      </Section>
    </div>
  );
}

// ─── Micro view ─────────────────────────────────────────────────────────

function MicroView({
  entries,
  activity,
}: {
  entries: EntryRow[];
  activity: ActivityRow[];
}) {
  const correctCount = activity.filter((a) => a.activity_type === "practice_correct").length;
  const incorrectCount = activity.filter((a) => a.activity_type === "practice_incorrect").length;
  const pointsTotal = activity.reduce((sum, a) => sum + (a.points_awarded || 0), 0);

  return (
    <div className="space-y-8">
      <StatRow columns={4} phoneColumns={2}>
        <Stat label="Words saved" value={entries.length} />
        <Stat label="Practice answers correct" value={correctCount} />
        <Stat label="Practice answers incorrect" value={incorrectCount} />
        <Stat label="Points awarded" value={pointsTotal} />
      </StatRow>

      <Section as="h2" size="md" title="Words saved this month">
        {entries.length === 0 ? (
          <EmptyState kind="none" compact title="No words saved this month" />
        ) : (
          <ul className="space-y-3">
            {entries.map((e) => (
              <li key={e.id}>
                <Surface padding="md" className="flex gap-3">
                  {e.image_url && (
                    <img
                      src={e.image_url}
                      alt=""
                      width={56}
                      height={56}
                      className="h-14 w-14 shrink-0 rounded-hec-sm object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={cn(NAME, "text-hec-body font-semibold capitalize text-hec-ink")}>{e.word}</h3>
                      {e.cefr && <StatusBadge tone="neutral" icon={null}>CEFR {e.cefr}</StatusBadge>}
                      <span className="ml-auto text-hec-caption text-hec-ink-soft tabular-nums">{new Date(e.created_at).toLocaleDateString()}</span>
                    </div>
                    {e.definition_vi && <p className="text-hec-small text-hec-ink-soft">Vietnamese: {e.definition_vi}</p>}
                    {Array.isArray(e.user_examples) && e.user_examples.length > 0 && (
                      <ul className="space-y-1 text-hec-small">
                        {e.user_examples.map((ex, i) => (
                          <li key={i} className="italic text-hec-ink">"{ex}"</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Surface>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
