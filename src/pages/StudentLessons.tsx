/**
 * StudentLessons: the student's lessons AND class reports, one list (owner, 2 Jan 2027: "put lessons and class reports
 * together in the students account").
 *
 * One row per lesson, newest first: the published lesson overviews of the student's classes joined with the approved
 * reports (src/lib/studentLessonRows.ts). Each opens one page for that lesson. Both lists come in pages, and a lesson
 * older than what is loaded of either waits under "Show older lessons", so none is ever shown as having no report only
 * because its report is not here yet. When one of the two reads fails the other is shown, with a line that says so.
 * Under the list: the class leaderboard and the phone alerts, as on the parents' Reports page.
 *
 * Project Aurelia (STU-LOOKING): the page wears the shared reading frame (Page + PageHeader), the lessons are a dated
 * Timeline, and the four states are designed: a skeleton shaped like the list, an EmptyState in a child's words, an
 * ErrorState with Retry (a failed read is no longer a blank list). Each lesson still opens with Carry (its title travels
 * to the lesson page). Early and young bands keep the Vietnamese beneath and Pip on the empty state; teen gets no mascot.
 *
 * Not on the page, because the row does not carry it: the teacher's name and the date a lesson was published
 * (lesson_overviews has neither: see the status file, "Needs backend").
 *
 * C11 STU (R14-STUDENT 2.4): every line follows the ONE band rule (BiText: the Vietnamese beneath when the band or the
 * device switch reads it). The young and early bands still get the shorter words, but a junior or teen with the switch
 * on no longer reads the title in two languages over an English-only sentence, link and badge. Each lesson's day is
 * the portal's one day line ("Wed 2 Dec", the year only when it is not this year; "2/12" beneath), its link "Open the
 * lesson / Mở bài học", and a failed read says Try again in the child's languages (PageError).
 */
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Camera, FileCheck2, NotebookPen, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import Layout from "@/components/Layout";
import {
  EmptyState, Page, PageHeader, SkeletonRows, StatusBadge, TextLink, Timeline, TimelineItem,
} from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { RememberedAlerts } from "@/components/parent/RememberedAlerts";
import { StudentReportLeaderboards } from "@/components/parent/ReportLeaderboards";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { useLessonReportPages } from "@/components/student/lessonReportPages";
import { useOwnStudent } from "@/components/student/useOwnStudent";
import { useReportClips } from "@/components/student/useReportClips";
import { BiText } from "@/components/student/lessons/BiText";
import { BiLines } from "@/components/student/band/Bi";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { fill } from "@/lib/copy/student";
import { studentLessonsCopy, type StudentLessonsKey } from "@/lib/copy/studentLessons";
import { dayjs } from "@/lib/date";
import { joinLessons, laterOf, type LessonOverviewRow } from "@/lib/studentLessonRows";

const PAGE = 60;

/** The published lessons of the classes the student is in today, newest first, in pages by day. */
function useLessonOverviews(studentId: string | undefined) {
  const q = useInfiniteQuery({
    queryKey: ["student-lessons-all", studentId],
    enabled: !!studentId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<LessonOverviewRow[]> => {
      // STU-PAGES-R2 (ruling 3): each read stops on its error, so a failed read is never "No lessons yet".
      const today = new Date().toISOString().slice(0, 10);
      const { data: enrollments, error: enrollmentsError } = await (supabase as any)
        .from("enrollments")
        .select("class_id")
        .eq("student_id", studentId)
        .or(`end_date.is.null,end_date.gte.${today}`);
      if (enrollmentsError) throw enrollmentsError;
      const classIds = [...new Set((enrollments || []).map((e: any) => e.class_id))];
      if (!classIds.length) return [];
      let read = (supabase as any)
        .from("lesson_overviews")
        .select("id, class_id, title, lesson_date, summary, homework, classes(name)")
        .in("class_id", classIds);
      if (pageParam) read = read.lte("lesson_date", pageParam);
      const { data, error } = await read.order("lesson_date", { ascending: false }).limit(PAGE);
      if (error) throw error;
      return data || [];
    },
    // The next page starts on the last day read (that day may have been cut in two); what comes twice is dropped below.
    getNextPageParam: (last, all) => {
      const day = last[last.length - 1]?.lesson_date;
      if (last.length < PAGE || !day) return undefined;
      const earlier = new Set(all.slice(0, -1).flat().map((o) => o.id));
      return last.some((o) => !earlier.has(o.id)) ? day : undefined;
    },
  });
  const overviews = useMemo(() => [...new Map((q.data?.pages ?? []).flat().map((o) => [o.id, o])).values()], [q.data]);
  return { q, overviews };
}

/** "3 photos / 3 ảnh" from a line with {n}. */
function Count({ one, many, n }: { one: StudentLessonsKey; many: StudentLessonsKey; n: number }) {
  const words = studentLessonsCopy[n === 1 ? one : many];
  return <BiLines en={fill(words.en, { n })} vi={fill(words.vi, { n })} className="inline-block" viClassName="text-hec-caption" />;
}

/** One line that says what is missing, with its own Try again. */
function Missing({ k, onRetry, busy }: { k: StudentLessonsKey; onRetry: () => void; busy: boolean }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-4 py-3 text-hec-small text-hec-ink">
      <span className="min-w-0 flex-1 basis-48"><BiText k={k} viClassName="text-hec-caption" /></span>
      <Button type="button" variant="outline" onClick={onRetry} disabled={busy} aria-busy={busy || undefined} className="h-auto min-h-hec-target">
        <BiText k="lessons.tryAgain" viClassName="text-hec-caption" />
      </Button>
    </div>
  );
}

export default function StudentLessons() {
  const carryNavigate = useCarryNavigate();
  const { band } = useAgeBand();
  const little = band === "early" || band === "young";
  const { studentId: chosen } = useStudentProfile();
  const [carrying, setCarrying] = useState<string | null>(null);

  const own = useOwnStudent();
  const studentId = own.data?.id;
  const { q: lessonsQ, overviews } = useLessonOverviews(studentId);
  const { q: reportsQ, reports } = useLessonReportPages(studentId);
  const clips = useReportClips(studentId, useMemo(() => reports.map((r) => r.reportId), [reports]), null);

  // A read that failed with nothing to show; a later page that failed keeps what is there and says so at the end.
  const noLessons = lessonsQ.isError && !lessonsQ.data;
  const noReports = reportsQ.isError && !reportsQ.data;
  const loading = own.isLoading || (!!studentId && ((lessonsQ.isLoading) || (reportsQ.isLoading)));

  const moreLessons = !!lessonsQ.hasNextPage, moreReports = !!reportsQ.hasNextPage;
  const after = laterOf(
    moreLessons ? overviews[overviews.length - 1]?.lesson_date?.slice(0, 10) ?? null : null,
    moreReports ? reports[reports.length - 1]?.date ?? null : null,
  );
  const rows = useMemo(() => joinLessons(overviews, reports, after), [overviews, reports, after]);
  const fetchingMore = lessonsQ.isFetchingNextPage || reportsQ.isFetchingNextPage;
  const olderFailed = lessonsQ.isFetchNextPageError || reportsQ.isFetchNextPageError;

  // Load the list that ends first: the other one already reaches further back.
  const loadOlder = () => {
    const lastLesson = overviews[overviews.length - 1]?.lesson_date?.slice(0, 10) ?? "", lastReport = reports[reports.length - 1]?.date ?? "";
    if (moreLessons && (!moreReports || lastLesson >= lastReport)) void lessonsQ.fetchNextPage();
    if (moreReports && (!moreLessons || lastReport >= lastLesson)) void reportsQ.fetchNextPage();
  };
  // Everything loaded so far is of one day: nothing can be shown yet, so read on without waiting for a press.
  const stuck = !loading && rows.length === 0 && (moreLessons || moreReports) && !fetchingMore && !olderFailed;
  useEffect(() => {
    if (stuck) loadOlder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck, after]);

  // Carry: only the pressed lesson's title holds the view-transition name, so one thing travels.
  const openLesson = (id: string) => {
    flushSync(() => setCarrying(id));
    carryNavigate(`/student/lessons/${id}`);
  };

  return (
    <Layout title="Lessons and reports">
      <Page variant="reading" className={LOOK_FIT}>
        <PageHeader
          title={<BiText k="lessons.title" />}
          description={<BiText k={little ? "lessons.subtitleShort" : "lessons.subtitle"} />}
          actions={
            // This page is the login's own child; another child chosen in the switcher keeps the Reports page.
            studentId && chosen && chosen !== studentId ? (
              <TextLink to={`/student/lesson-reports?student=${encodeURIComponent(chosen)}`} arrow>
                <BiText k="lessons.reports" viClassName="text-hec-caption" />
              </TextLink>
            ) : undefined
          }
        />
        {studentId ? <RememberedAlerts key={`al-top-${studentId}`} studentId={studentId} slot="top" /> : null}

        {loading || stuck || (rows.length === 0 && fetchingMore) ? (
          <SkeletonRows rows={5} figure={false} label="Loading your lessons" />
        ) : own.isError || (noLessons && noReports) || (rows.length === 0 && (noLessons || noReports || olderFailed)) ? (
          <PageError
            title={<BiText k="lessons.error" />}
            body={<LkText k="lk.loadFailedBody" />}
            onRetry={() => { if (own.isError) void own.refetch(); if (lessonsQ.isError) void lessonsQ.refetch(); if (reportsQ.isError) void reportsQ.refetch(); }}
            retrying={own.isFetching || lessonsQ.isFetching || reportsQ.isFetching}
          />
        ) : rows.length === 0 ? (
          <div className="space-y-2">
            {little ? <div className="flex justify-center"><MascotCompanion pendingHomework={null} silent /></div> : null}
            <EmptyState
              kind="none"
              title={<BiText k="lessons.empty" />}
              body={<BiText k={little ? "lessons.emptyShort" : "lessons.emptyHelp"} />}
            />
          </div>
        ) : (
          <div className="space-y-5">
            {noReports ? <Missing k="lessons.noReports" onRetry={() => { void reportsQ.refetch(); }} busy={reportsQ.isFetching} /> : null}
            {noLessons ? <Missing k="lessons.noLessons" onRetry={() => { void lessonsQ.refetch(); }} busy={lessonsQ.isFetching} /> : null}
            <Timeline aria-label={studentLessonsCopy["lessons.title"].en}>
              {rows.map(({ id, date, overview, report }) => {
                // When there is a report, its words win (a teacher checked them).
                const title = report?.title.en || overview?.title || "Lesson";
                const className = overview?.classes?.name || report?.className;
                const summary = report?.summary?.en || overview?.summary;
                const homework = !!overview?.homework || !!report?.homework.length || !!report?.reviewHomeworkId;
                const photos = report?.photos.length ?? 0;
                const videos = report ? clips.get(report.reportId)?.length ?? 0 : 0;
                return (
                  <TimelineItem
                    key={id}
                    as="h2"
                    data-lesson-row={id}
                    date={date && dayjs(date).isValid() ? (
                      <BiLines en={shortDate(date)} vi={shortDateVi(date)} className="inline-block" viClassName="text-hec-caption font-medium" />
                    ) : ""}
                    dateTime={date || undefined}
                    title={
                      <span style={carrying === id ? { viewTransitionName: carry(`lesson-${id}`) } : undefined}>
                        {title}
                      </span>
                    }
                    body={
                      <div className="space-y-2">
                        {className ? <p className="break-words text-hec-ink-soft">{className}</p> : null}
                        {summary ? <p className="line-clamp-1 break-words text-hec-ink">{summary}</p> : null}
                        {report || homework || photos || videos ? (
                          <div className="flex flex-wrap gap-2">
                            {report ? <StatusBadge tone="success" icon={FileCheck2}><BiText k="lessons.report" viClassName="text-hec-caption" /></StatusBadge> : null}
                            {homework ? <StatusBadge tone="neutral" icon={NotebookPen}><BiText k="lessons.homework" viClassName="text-hec-caption" /></StatusBadge> : null}
                            {photos ? <StatusBadge tone="neutral" icon={Camera}><Count one="lessons.photo" many="lessons.photos" n={photos} /></StatusBadge> : null}
                            {videos ? <StatusBadge tone="neutral" icon={Video}><Count one="lessons.video" many="lessons.videos" n={videos} /></StatusBadge> : null}
                          </div>
                        ) : null}
                      </div>
                    }
                    action={
                      <TextLink onClick={() => openLesson(id)} arrow>
                        <BiText k="lessons.open" viClassName="text-hec-caption" />
                      </TextLink>
                    }
                  />
                );
              })}
            </Timeline>
            {olderFailed ? (
              <Missing k="lessons.olderFailed" onRetry={loadOlder} busy={fetchingMore} />
            ) : moreLessons || moreReports ? (
              <div className="flex justify-center">
                <Button type="button" variant="outline" onClick={loadOlder} disabled={fetchingMore} aria-busy={fetchingMore || undefined} className="h-auto min-h-hec-target">
                  <BiText k="lessons.older" viClassName="text-hec-caption" />
                </Button>
              </div>
            ) : null}
          </div>
        )}

        {studentId && !loading ? <StudentReportLeaderboards key={`lb-${studentId}`} studentId={studentId} /> : null}
        {studentId && !loading ? <RememberedAlerts key={`al-set-${studentId}`} studentId={studentId} slot="settings" /> : null}
      </Page>
    </Layout>
  );
}
