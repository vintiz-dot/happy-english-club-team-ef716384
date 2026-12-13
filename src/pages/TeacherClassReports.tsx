import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ChevronRight, Mic, PenLine, RotateCw, type LucideIcon } from "lucide-react";
import Layout from "@/components/Layout";
import {
  EmptyState, ErrorState, FOCUS, FilterBar, Page, PageHeader, Section, SkeletonRows, StatusBadge, TextLink, surfaceClass, type Tone,
} from "@/components/aurelia";
import ClassReportDownloadButton from "@/components/lessonReports/ClassReportDownload";
import QuizAnalyticsCard from "@/components/lessonReports/QuizAnalyticsCard";
import { SECTION_READING_COLUMN } from "@/components/lessonReports/sectionColumn";
import { MonitorStrip } from "@/components/lessonWorkspace/MonitorStrip";
import { useRecordingRows } from "@/components/lessonWorkspace/recordingRows";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { lessonDay, lessonMatches } from "@/lib/lessonWorkspace";
import { cn } from "@/lib/utils";

/**
 * /teacher/class-reports - every lesson report a teacher (or TA, or admin) can
 * work on: their lessons of the last three weeks, newest first, each with its
 * report's state, opening the review screen (/teacher/lesson-report/:id).
 * Reads as the caller; RLS decides which drafts and reports show.
 *
 * Project Aurelia (LI-INTEGRATION): for the lessons the caller teaches, each row also says where the
 * recording stands, in the lesson workspace's lifecycle words (useRecordingRows, reads only); the lesson
 * monitor strip names what still lives only in the lesson monitor and links there. The lesson query
 * below is unchanged.
 *
 * LI r3 (ruling 4): a failed read of the caller's teacher or TA rows, the lessons they assist, the drafts or
 * the reports is an error with Retry. It never reads as "No lessons of yours" or "No report yet".
 *
 * Aurelia C1 LI: a search (class or date) and a class filter live in the URL (`?q=`, `?class=`), filtering the
 * rows already read (no query changes). A row opens the lesson workspace with this page's address as router
 * state, so the workspace's Back returns here with the same search.
 */
const db = supabase as any;
const DAYS = 21;

type Row = {
  id: string; date: string; start: string; end: string; className: string;
  state: "approved" | "ready" | "building" | "failed" | "none";
  /** sessions.status is "Held" (already read by the lesson query). */
  held: boolean;
};

/** A read that failed throws, so the list shows its ErrorState instead of a quiet "none". */
function must<T>(r: { data: T | null; error: any }): T | null {
  if (r.error) throw r.error;
  return r.data;
}

async function myLessons(userId: string, isAdmin: boolean): Promise<Row[]> {
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const from = new Date(Date.now() + 7 * 3600_000 - DAYS * 86400_000).toISOString().slice(0, 10);
  let q = db.from("sessions").select("id, date, start_time, end_time, status, classes(name)")
    .gte("date", from).lte("date", today).neq("status", "Canceled")
    .order("date", { ascending: false }).order("start_time", { ascending: false }).limit(200);
  if (!isAdmin) {
    const [tRes, taRes] = await Promise.all([
      db.from("teachers").select("id").eq("user_id", userId),
      db.from("teaching_assistants").select("id").eq("user_id", userId),
    ]);
    const t = must<any[]>(tRes);
    const ta = must<any[]>(taRes);
    const tIds = (t ?? []).map((r: any) => r.id);
    const taIds = (ta ?? []).map((r: any) => r.id);
    let taSessions: string[] = [];
    if (taIds.length) {
      const sp = must<any[]>(await db.from("session_participants").select("session_id").in("teaching_assistant_id", taIds));
      taSessions = (sp ?? []).map((r: any) => r.session_id);
    }
    const ors = [
      tIds.length ? `teacher_id.in.(${tIds.join(",")})` : null,
      taSessions.length ? `id.in.(${taSessions.join(",")})` : null,
    ].filter(Boolean);
    if (!ors.length) return [];
    q = q.or(ors.join(","));
  }
  const { data: sessions, error } = await q;
  if (error) throw error;
  const ids = (sessions ?? []).map((s: any) => s.id);
  if (!ids.length) return [];
  const [draftRes, reportRes] = await Promise.all([
    db.from("lesson_report_drafts").select("session_id, status").in("session_id", ids),
    db.from("lesson_reports").select("session_id").in("session_id", ids),
  ]);
  const drafts = must<any[]>(draftRes);
  const reports = must<any[]>(reportRes);
  const approved = new Set((reports ?? []).map((r: any) => r.session_id));
  const draft = new Map((drafts ?? []).map((d: any) => [d.session_id, d.status]));
  return (sessions ?? []).map((s: any) => ({
    id: s.id, date: s.date, start: String(s.start_time).slice(0, 5), end: String(s.end_time).slice(0, 5),
    className: s.classes?.name ?? "",
    held: s.status === "Held",
    state: approved.has(s.id) ? "approved" : ((draft.get(s.id) as Row["state"]) ?? "none"),
  }));
}

// The same words as before; the tone is the system's, and the word is always beside it. `icon`: the tone's own icon unless
// named here.
const LABEL: Record<Row["state"], { text: string; tone: Tone; icon?: LucideIcon }> = {
  approved: { text: "Approved - families can see it", tone: "success" },
  // Something for the teacher to do, not something wrong: brass, not a warning triangle. C10 (R13 Minor 7): with a pen (a
  // draft waiting for the teacher's hand), not brass's own rosette, which says a level or a reward.
  ready: { text: "Draft ready to review", tone: "brass", icon: PenLine },
  building: { text: "Draft being written", tone: "neutral" },
  failed: { text: "Draft failed - rebuild", tone: "danger" },
  none: { text: "No report yet", tone: "neutral" },
};

export default function TeacherClassReports() {
  const { user, role } = useAuth() as any;
  const isAdmin = role === "admin";
  const lessons = useQuery({
    queryKey: ["teacher-class-reports", user?.id, role],
    queryFn: () => myLessons(user.id, isAdmin),
    enabled: !!user?.id,
    staleTime: 30_000,
  });
  const allRows = lessons.data ?? [];
  // The recorder's state of each lesson, for the lesson's own teacher only (Project Aurelia, LI-INTEGRATION).
  const isTeacher = role === "teacher";
  const recording = useRecordingRows(user?.id, allRows.map((r) => r.id), isTeacher && lessons.isSuccess);
  const recBy = recording.data?.bySession ?? {};

  // The search and the class filter, in the URL so Back from a lesson returns to them (Aurelia C1 LI).
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const classNames = useMemo(() => [...new Set(allRows.map((r) => r.className).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [allRows]);
  const classParam = params.get("class") ?? "";
  const cls = classNames.includes(classParam) ? classParam : "";
  const setFilter = (key: "q" | "class", value: string) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (value) p.set(key, value); else p.delete(key);
      return p;
    }, { replace: true });
  };
  const filtered = !!query.trim() || !!cls;
  const rows = allRows.filter((r) => (!cls || r.className === cls) && lessonMatches(r, query));
  const from = `${location.pathname}${location.search}`;

  // A teacher's question here is "which report needs me": drafts ready to review and drafts that failed; then
  // lessons marked Held with no report started (R2 finding 14; the session's own status, so a lesson not yet
  // held today is not lifted). For the office every lesson is listed once.
  const needsMe = rows.filter((r) => r.state === "ready" || r.state === "failed");
  const heldNone = isAdmin ? [] : rows.filter((r) => r.state === "none" && r.held);
  const lifted = new Set([...needsMe, ...heldNone].map((r) => r.id));
  const rest = rows.filter((r) => !lifted.has(r.id));

  const recordingBadge = (r: Row) => {
    const rec = recBy[r.id];
    return rec ? (
      <StatusBadge tone={rec.tone} icon={Mic}>
        {/* The record step's own name already says "Recording" (C6, R9 Minor 6: the steps are named as nouns). */}
        {rec.step === "record" ? null : <span className="sr-only">Recording: </span>}{rec.title}: {rec.stateWord.toLowerCase()}
      </StatusBadge>
    ) : null;
  };
  // The sentence only when it adds to the badge: "Transcribed: done" needs no "The transcript was saved."
  const recordingLine = (r: Row) => {
    const rec = recBy[r.id];
    return rec && rec.tone !== "success" ? <p className="text-hec-caption text-hec-ink-soft">{rec.detail}</p> : null;
  };

  /** A lesson that needs the teacher: its own card. */
  const renderCard = (r: Row) => (
    <li key={r.id} className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
      {/* SurfaceLink's own recipe, as a router Link so the row can carry where Back returns to. */}
      <Link to={`/teacher/lesson-report/${r.id}`} state={{ from }}
        className={cn(surfaceClass("plain", "sm", true), "flex min-h-hec-target min-w-0 flex-1 items-center gap-3 text-hec-ink")}>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-medium text-hec-ink break-words">{r.className || "Lesson"}</div>
          <div className="text-hec-small text-hec-ink-soft tabular-nums">{lessonDay(r.date)} · {r.start}-{r.end}</div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={LABEL[r.state].tone} icon={LABEL[r.state].icon}>{LABEL[r.state].text}</StatusBadge>
            {recordingBadge(r)}
          </div>
          {recordingLine(r)}
        </div>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-hec-ink-soft" />
      </Link>
      {r.state === "approved" && (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <ClassReportDownloadButton sessionId={r.id} label="Download reports" context={`${r.className || "Lesson"}, ${lessonDay(r.date)}`} />
        </div>
      )}
    </li>
  );

  /** Every other lesson: a compact row between hairlines, not a card each (the run of identical cards). */
  const renderRow = (r: Row) => (
    <li key={r.id} className="flex flex-col gap-2 py-1 sm:flex-row sm:items-center">
      <Link to={`/teacher/lesson-report/${r.id}`} state={{ from }}
        className={cn("flex min-h-hec-target min-w-0 flex-1 items-center gap-3 rounded-hec-sm px-1 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="font-medium text-hec-ink break-words">{r.className || "Lesson"}</span>
            <span className="text-hec-small text-hec-ink-soft tabular-nums">{lessonDay(r.date)} · {r.start}-{r.end}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={LABEL[r.state].tone} icon={LABEL[r.state].icon}>{LABEL[r.state].text}</StatusBadge>
            {recordingBadge(r)}
          </div>
          {recordingLine(r)}
        </div>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-hec-ink-soft" />
      </Link>
      {r.state === "approved" && (
        <div className="flex flex-wrap items-center gap-2 pb-2 sm:shrink-0 sm:pb-0">
          <ClassReportDownloadButton sessionId={r.id} label="Download reports" context={`${r.className || "Lesson"}, ${lessonDay(r.date)}`} />
        </div>
      )}
    </li>
  );

  const lifts = needsMe.length + heldNone.length > 0;
  const restTitle = isAdmin ? "Lessons" : lifts ? "Your other lessons" : "Your lessons";
  // The search example is this person's own (C3, R6 Minor 11): the first word of their latest lesson's class and its
  // day, short enough not to be cut at 390 px.
  const first = allRows[0];
  const example = first
    ? `e.g. ${(first.className || "").split(/\s+/)[0] || "a class"} or ${lessonDay(first.date).replace(/\s\d{4}$/, "")}`
    : "e.g. a class or a date";

  return (
    <Layout title="Lesson reports">
      {/* One width and one left edge with the lesson workspace and the lesson monitor (C3, R6 Minor 10). C11 (R14-TEACHER
          N1): the section's frame is the Journal's (`workspace`), so the section strip, measured from the Page, stands
          still between its tabs; the reading width (the old reading Page's column, 52rem) is an inner column that starts
          at the frame's left edge, with the strip and the title. */}
      <Page variant="workspace">
        <div className={SECTION_READING_COLUMN}>
        <PageHeader
          // A teacher's section eyebrow, as the Journal and Exam reports say it, so the title stands where theirs does
          // between the strip's tabs (C11, R14-TEACHER N1). An admin reaches this page as one menu entry, with no strip.
          eyebrow={isAdmin ? undefined : "Class notes and reports"}
          title="Lesson reports"
          // Each child's speaking over a period, from these lessons' monitor reports (owner, 5 Dec 2026).
          actions={<TextLink to="/teacher/speaking-journey" arrow>Class speaking</TextLink>}
          // On a phone one line, so the first lesson to review starts in the first screen (C4, R7); the whole sentence
          // from sm up.
          description={(
            <>
              <span className="sm:hidden">{isAdmin ? `Lessons of the last ${DAYS} days, each with its report's state.` : `Your lessons of the last ${DAYS} days, each with its report's state.`}</span>
              <span className="hidden sm:inline">
                {isAdmin
                  ? `Lessons of the last ${DAYS} days. Open one to add photos, build the AI draft, edit it and approve it for families. Once a report is approved, download what families see: every child's report in one zip.`
                  : `Your lessons of the last ${DAYS} days. Open one to add photos, build the AI draft, edit it and approve it for families. Once a report is approved, download what families see: every child's report in one zip.`}
              </span>
            </>
          )}
        />

        <MonitorStrip enabled={isTeacher} withoutLesson={recording.data?.withoutLesson ?? null} />

        {lessons.isLoading ? (
          <SkeletonRows rows={5} label="Loading your lessons" />
        ) : lessons.error ? (
          <ErrorState title="Your lessons could not be loaded" body="Nothing was changed." onRetry={() => void lessons.refetch()} retrying={lessons.isFetching} />
        ) : allRows.length === 0 ? (
          <EmptyState kind="none" title={isAdmin ? `No lessons in the last ${DAYS} days` : `No lessons of yours in the last ${DAYS} days`}
            body={isAdmin ? "A lesson appears here on its day, with its report's state." : "A lesson you teach or assist appears here on its day, with its report's state."} />
        ) : (
          <>
            <FilterBar
              query={query}
              onQueryChange={(v) => setFilter("q", v)}
              searchLabel="Find a lesson by class or date"
              placeholder={example}
              resultCount={rows.length}
              formatResultCount={(n) => (n === 1 ? "1 lesson" : `${n} lessons`)}
              onReset={filtered ? () => setParams((prev) => { const p = new URLSearchParams(prev); p.delete("q"); p.delete("class"); return p; }, { replace: true }) : undefined}
            >
              {classNames.length > 1 ? (
                <label className="min-w-0 space-y-2">
                  <span className="block text-hec-small font-medium text-hec-ink">Class</span>
                  <select value={cls} onChange={(e) => setFilter("class", e.target.value)}
                    className={cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink sm:w-64", FOCUS)}>
                    <option value="">Every class</option>
                    {classNames.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              ) : null}
            </FilterBar>
            {rows.length === 0 ? (
              <EmptyState kind="filtered" title="No lesson matches this search"
                body={`None of ${isAdmin ? "the" : "your"} ${allRows.length} lessons of the last ${DAYS} days matches. Reset the filters to see them all.`} />
            ) : null}
            {recording.isError || recording.data?.incomplete ? (
              // The recorder's lines are extra; their failure is said, never read as "not recorded".
              <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-hec-small text-hec-ink-soft">
                <span>Where some recordings stand could not be loaded, so a lesson without a recording line may still have one.</span>
                <button type="button" onClick={() => void recording.refetch()} disabled={recording.isFetching}
                  className={cn("inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:opacity-60", FOCUS)}>
                  <RotateCw aria-hidden="true" className="h-4 w-4" />
                  {recording.isFetching ? "Trying again…" : "Try again"}
                </button>
              </p>
            ) : null}
            {needsMe.length ? (
              <Section title={`Ready for you to review (${needsMe.length})`} as="h2" divided={false}
                description="Drafts written and waiting for you, and drafts that failed and need building again.">
                <ul className="space-y-2" aria-label="Lesson reports ready for you to review">
                  {needsMe.map(renderCard)}
                </ul>
              </Section>
            ) : null}
            {heldNone.length ? (
              <Section title={`Held, no report yet (${heldNone.length})`} as="h2" divided={needsMe.length > 0}
                description="Lessons marked held, with no report started. Open one to build its draft.">
                <ul className="divide-y divide-hec-line" aria-label="Lessons held with no report yet">
                  {heldNone.map(renderRow)}
                </ul>
              </Section>
            ) : null}
            {rest.length ? (
              <Section title={restTitle} as="h2" divided={lifts}>
                <ul className="divide-y divide-hec-line" aria-label={restTitle}>
                  {rest.map(renderRow)}
                </ul>
              </Section>
            ) : null}
            <QuizAnalyticsCard sessionIds={rows.map((r) => r.id)} />
          </>
        )}
        </div>
      </Page>
    </Layout>
  );
}
