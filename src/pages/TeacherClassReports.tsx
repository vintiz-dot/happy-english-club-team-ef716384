import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Mic } from "lucide-react";
import Layout from "@/components/Layout";
import {
  EmptyState, ErrorState, Page, PageHeader, Section, SkeletonRows, StatusBadge, SurfaceLink, type Tone,
} from "@/components/aurelia";
import ClassReportDownloadButton from "@/components/lessonReports/ClassReportDownload";
import { MonitorStrip } from "@/components/lessonWorkspace/MonitorStrip";
import { useRecordingRows } from "@/components/lessonWorkspace/recordingRows";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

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
 */
const db = supabase as any;
const DAYS = 21;

type Row = { id: string; date: string; start: string; end: string; className: string; state: "approved" | "ready" | "building" | "failed" | "none" };

async function myLessons(userId: string, isAdmin: boolean): Promise<Row[]> {
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const from = new Date(Date.now() + 7 * 3600_000 - DAYS * 86400_000).toISOString().slice(0, 10);
  let q = db.from("sessions").select("id, date, start_time, end_time, status, classes(name)")
    .gte("date", from).lte("date", today).neq("status", "Canceled")
    .order("date", { ascending: false }).order("start_time", { ascending: false }).limit(200);
  if (!isAdmin) {
    const [{ data: t }, { data: ta }] = await Promise.all([
      db.from("teachers").select("id").eq("user_id", userId),
      db.from("teaching_assistants").select("id").eq("user_id", userId),
    ]);
    const tIds = (t ?? []).map((r: any) => r.id);
    const taIds = (ta ?? []).map((r: any) => r.id);
    let taSessions: string[] = [];
    if (taIds.length) {
      const { data: sp } = await db.from("session_participants").select("session_id").in("teaching_assistant_id", taIds);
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
  const [{ data: drafts }, { data: reports }] = await Promise.all([
    db.from("lesson_report_drafts").select("session_id, status").in("session_id", ids),
    db.from("lesson_reports").select("session_id").in("session_id", ids),
  ]);
  const approved = new Set((reports ?? []).map((r: any) => r.session_id));
  const draft = new Map((drafts ?? []).map((d: any) => [d.session_id, d.status]));
  return (sessions ?? []).map((s: any) => ({
    id: s.id, date: s.date, start: String(s.start_time).slice(0, 5), end: String(s.end_time).slice(0, 5),
    className: s.classes?.name ?? "",
    state: approved.has(s.id) ? "approved" : ((draft.get(s.id) as Row["state"]) ?? "none"),
  }));
}

// The same words as before; the tone is the system's, and the word is always beside it.
const LABEL: Record<Row["state"], { text: string; tone: Tone }> = {
  approved: { text: "Approved - families can see it", tone: "success" },
  // Something for the teacher to do, not something wrong: brass, not a warning triangle.
  ready: { text: "Draft ready to review", tone: "brass" },
  building: { text: "Draft being written", tone: "neutral" },
  failed: { text: "Draft failed - rebuild", tone: "danger" },
  none: { text: "No report yet", tone: "neutral" },
};

export default function TeacherClassReports() {
  const { user, role } = useAuth() as any;
  const lessons = useQuery({
    queryKey: ["teacher-class-reports", user?.id, role],
    queryFn: () => myLessons(user.id, role === "admin"),
    enabled: !!user?.id,
    staleTime: 30_000,
  });
  const rows = lessons.data ?? [];
  // The recorder's state of each lesson, for the lesson's own teacher only (Project Aurelia, LI-INTEGRATION).
  const isTeacher = role === "teacher";
  const recording = useRecordingRows(user?.id, rows.map((r) => r.id), isTeacher && lessons.isSuccess);
  const recBy = recording.data?.bySession ?? {};
  // A teacher's question here is "which report needs me": drafts ready to review, and drafts that failed.
  const needsMe = rows.filter((r) => r.state === "ready" || r.state === "failed");
  const rest = rows.filter((r) => r.state !== "ready" && r.state !== "failed");

  const renderRow = (r: Row) => {
    const rec = recBy[r.id];
    return (
      <li key={r.id} className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <SurfaceLink to={`/teacher/lesson-report/${r.id}`} padding="sm" className="flex flex-1 min-w-0 items-center gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-medium text-hec-ink break-words">{r.className || "Lesson"}</div>
            <div className="text-hec-small text-hec-ink-soft tabular-nums">{r.date} · {r.start}-{r.end}</div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={LABEL[r.state].tone}>{LABEL[r.state].text}</StatusBadge>
              {rec ? (
                <StatusBadge tone={rec.tone} icon={Mic}>
                  <span className="sr-only">Recording: </span>{rec.title}: {rec.stateWord.toLowerCase()}
                </StatusBadge>
              ) : null}
            </div>
            {/* The sentence only when it adds to the badge: "Transcribed: done" needs no "The transcript was saved." */}
            {rec && rec.tone !== "success" ? <p className="text-hec-caption text-hec-ink-soft">{rec.detail}</p> : null}
          </div>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-hec-ink-soft" />
        </SurfaceLink>
        {r.state === "approved" && (
          <div className="flex items-center sm:shrink-0">
            <ClassReportDownloadButton sessionId={r.id} label="Download reports" />
          </div>
        )}
      </li>
    );
  };

  return (
    <Layout title="Lesson reports">
      <Page variant="reading">
        <PageHeader
          title="Lesson reports"
          description={`Your lessons of the last ${DAYS} days. Open one to add photos, build the AI draft, edit it and approve it for families. Once a report is approved, download every child's report as one zip.`}
        />

        <MonitorStrip enabled={isTeacher} withoutLesson={recording.data?.withoutLesson ?? null} />

        {lessons.isLoading ? (
          <SkeletonRows rows={5} label="Loading your lessons" />
        ) : lessons.error ? (
          <ErrorState title="Your lessons could not be loaded" body="Nothing was changed." onRetry={() => void lessons.refetch()} retrying={lessons.isFetching} />
        ) : rows.length === 0 ? (
          <EmptyState kind="none" title={`No lessons of yours in the last ${DAYS} days`}
            body="A lesson you teach or assist appears here on its day, with its report's state." />
        ) : (
          <>
            {needsMe.length ? (
              <Section title={`Ready for you to review (${needsMe.length})`} as="h2" divided={false}
                description="Drafts written and waiting for you, and drafts that failed and need building again.">
                <ul className="space-y-2" aria-label="Lesson reports ready for you to review">
                  {needsMe.map(renderRow)}
                </ul>
              </Section>
            ) : null}
            {rest.length ? (
              <Section title={needsMe.length ? "Your other lessons" : "Your lessons"} as="h2" divided={needsMe.length > 0}>
                <ul className="space-y-2" aria-label={needsMe.length ? "Your other lessons" : "Your lessons"}>
                  {rest.map(renderRow)}
                </ul>
              </Section>
            ) : null}
          </>
        )}
      </Page>
    </Layout>
  );
}
