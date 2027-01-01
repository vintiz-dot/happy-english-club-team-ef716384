/**
 * StudentLessonDetail: everything about THIS student for one lesson, its class report first (owner, 2 Jan 2027).
 *
 * Keyed by a lesson_overviews id, or by a lesson_reports id when the lesson has no overview. Aggregates the student's own data for
 * that lesson: the shared overview (summary, materials, homework), their
 * personal participation from the transcript (contribution, teacher
 * feedback, next step), the grammar/vocab
 * points flagged for them, the points they earned that day, and any work
 * artifacts (theirs or their team's) from that lesson. RLS guarantees a
 * student only ever sees their own rows.
 *
 * Project Aurelia (STU-LOOKING): the lesson reads as one article at reading width: a serif title, the class and date
 * above it, then sections divided by hairlines (no stack of cards). The published text has a clear type ladder
 * (body for what we did, small for the rest). Pictures open in the lightbox. The queries are unchanged.
 *
 * STU-PAGES-R2: the participation notes (contribution, feedback, next step) are written by
 * analyze-transcript from a model's answer, so they sit under one heading that says so and are never labelled as
 * the teacher's words. Section titles carry the Vietnamese beneath for the younger bands. Every read stops on its
 * error.
 *
 * Not shown, because the row carries neither: "From <teacher>, <date>" (lesson_overviews has no teacher and no
 * published date: status file, "Needs backend"). Nothing is made up in its place.
 *
 * C11 STU (R14-STUDENT 2.4): the lesson's day carries its Vietnamese beneath for the bands that read it ("2/12/2026"),
 * the team-work label is in both languages, a failed read says Try again in the child's languages (PageError), and the
 * reads are quicker (m14: the first two together, each bucket's picture links in one request, kept ten minutes).
 */
import { useMemo } from "react";
import type * as React from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Compass, ExternalLink, NotebookPen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import {
  EmptyState, Page, PageHeader, Section, SkeletonText, StatusBadge, TextLink,
} from "@/components/aurelia";
import { studentLessonsCopy } from "@/lib/copy/studentLessons";
import { pageRef } from "@/components/student/looking/pageRef";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Button } from "@/components/ui/button";
import { LessonReportBody } from "@/components/student/LessonReports";
import { dayAfter, readLessonReports } from "@/components/student/lessonReportPages";
import { useReportClips } from "@/components/student/useReportClips";
import { useReportHomeworkState } from "@/components/student/useReportHomeworkState";
import type { LessonReportView } from "@/lib/lessonReportView";
import type { ReportClip } from "@/lib/reportClips";
import { joinLessons } from "@/lib/studentLessonRows";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { BiLines } from "@/components/student/band/Bi";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { PictureGrid, type PictureItem } from "@/components/student/looking/PictureGrid";
import { dayjs } from "@/lib/date";

const NO_CLIPS: ReportClip[] = [];

/** A report by its own id: the database gives a child's reports by day, so they are read back until it is there. */
async function findReport(studentId: string, reportId: string): Promise<LessonReportView | null> {
  const SIZE = 30;
  let before: string | null = null;
  const seen = new Set<string>();
  for (;;) {
    const page = await readLessonReports(studentId, before, SIZE);
    const hit = page.find((r) => r.reportId === reportId);
    if (hit) return hit;
    const fresh = page.filter((r) => !seen.has(r.reportId));
    fresh.forEach((r) => seen.add(r.reportId));
    before = dayAfter(page[page.length - 1]?.date);
    if (page.length < SIZE || !fresh.length || !before) return null;
  }
}

export default function StudentLessonDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const carryNavigate = useCarryNavigate();

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-lesson-detail", id, user?.id],
    enabled: !!id && !!user?.id,
    // C11 STU (m14): a published lesson does not change while it is read, and its picture links last an hour; a tab
    // brought back to the front within ten minutes keeps them instead of signing every picture again
    staleTime: 10 * 60_000,
    queryFn: async () => {
      // Aurelia STU-PAGES-R2 (ruling 3): every read stops on its error, so a failed read shows the ErrorState
      // with Retry instead of "this lesson isn't available" or an empty section. Tables, filters and columns
      // are as they were.
      // C11 STU (R14, m14): the two first reads do not depend on each other, so they run together (the same reads)
      const [studentRes, overviewRes] = await Promise.all([
        supabase.from("students").select("id, full_name").eq("linked_user_id", user!.id).maybeSingle(),
        (supabase as any).from("lesson_overviews").select("*, classes(name)").eq("id", id).maybeSingle(),
      ]);
      const { data: student, error: studentError } = studentRes;
      if (studentError) throw studentError;
      if (!student) return null;
      const { data: found, error: overviewError } = overviewRes as { data: any; error: unknown };
      if (overviewError) throw overviewError;

      // The lesson and its class report are one page (owner, 2 Jan 2027). The address holds the overview's id, or the
      // report's when the lesson has no overview. They belong together by class and day, and only when there is exactly
      // one of each (src/lib/studentLessonRows.ts).
      const byId = found ? null : await findReport(student.id, id!);
      if (!found && !byId) return { student, overview: null, report: null };
      const classId: string | null = found?.class_id ?? byId?.classId ?? null;
      const day: string = (found?.lesson_date ?? byId?.date ?? "").slice(0, 10);
      const [sameDay, reportsThatDay] = await Promise.all([
        classId && day
          ? (supabase as any).from("lesson_overviews").select("*, classes(name)").eq("class_id", classId).eq("lesson_date", day)
          : Promise.resolve({ data: found ? [found] : [] }),
        readLessonReports(student.id, dayAfter(day)).catch(() => null),
      ]);
      // The report alone failing never hides the lesson: the page says it is missing.
      const reportFailed = reportsThatDay === null;
      const pair = joinLessons((sameDay.error ? (found ? [found] : []) : sameDay.data ?? []) as any[], reportsThatDay ?? (byId ? [byId] : []))
        .find((row) => (found ? row.overview?.id === found.id : row.report?.reportId === byId!.reportId));
      const overview: any = found ?? pair?.overview ?? null;
      const report: LessonReportView | null = byId ?? pair?.report ?? null;
      const transcriptId = overview?.transcript_id ?? null;

      const [metricsRes, errorsRes, pointsRes, workRes, resourcesRes] = await Promise.all([
        transcriptId
          ? (supabase as any)
              .from("transcript_speaker_metrics")
              // the written notes only: the counted figures are for staff and are not even sent here
              .select("contribution, teacher_feedback, recommendation, edited_by_teacher")
              .eq("transcript_id", transcriptId)
              .eq("student_id", student.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        transcriptId
          ? (supabase as any)
              .from("student_error_log")
              .select("error_text, corrected_text, error_type, cefr_topic")
              .eq("source", "transcript")
              .eq("source_id", transcriptId)
              .eq("student_id", student.id)
          : Promise.resolve({ data: [] }),
        (supabase as any)
          .from("point_transactions")
          .select("points, type, notes")
          .eq("student_id", student.id)
          .eq("class_id", classId)
          .eq("date", day),
        (supabase as any)
          .from("student_work")
          .select("id, storage_path, external_url, is_teamwork, teacher_notes, workflow, approved_at, created_at")
          .eq("status", "approved")
          .eq("class_id", classId)
          .or(`student_id.eq.${student.id},member_student_ids.cs.{${student.id}}`)
          .gte("created_at", `${day}T00:00:00`)
          .lte("created_at", `${day}T23:59:59`),
        transcriptId
          ? (supabase as any)
              .from("lesson_resources")
              .select("id, storage_path, caption")
              .eq("transcript_id", transcriptId)
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [] }),
      ]);
      for (const res of [metricsRes, errorsRes, pointsRes, workRes, resourcesRes] as any[]) {
        if (res?.error) throw res.error;
      }

      // C11 STU (R14, m14): each bucket's links are asked for ONCE, for all of its paths together (they were one
      // request per picture), and the two buckets at the same time. Same paths, same hour; a picture whose link could
      // not be made shows without one, as before; a failed student-work read still fails the page, as before.
      const resourceRows = (((resourcesRes as any).data as any[]) || []);
      const workRows = (workRes.data as any[]) || [];
      const resourcePaths = [...new Set(resourceRows.map((r) => r.storage_path).filter(Boolean))] as string[];
      const workPaths = [...new Set(workRows.map((w) => w.storage_path).filter(Boolean))] as string[];
      const [resourceUrls, workUrls] = await Promise.all([
        resourcePaths.length
          ? supabase.storage
              .from("lesson-resources")
              .createSignedUrls(resourcePaths, 3600)
              .then(({ data: signedList }) => {
                const out: Record<string, string> = {};
                for (const d of signedList ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
                return out;
              })
          : Promise.resolve({} as Record<string, string>),
        workPaths.length ? fileStore.signedUrls("student-work", workPaths, 3600) : Promise.resolve({} as Record<string, string>),
      ]);
      // Signed URLs for the resource images the teacher attached.
      const resources = resourceRows.map((r) => ({ ...r, url: (r.storage_path && resourceUrls[r.storage_path]) || null }));
      // Signed URLs for any photo artifacts.
      const work = workRows.map((w) => ({ ...w, url: (w.storage_path && workUrls[w.storage_path]) || null }));

      return {
        student,
        overview,
        report,
        reportFailed,
        day,
        metric: metricsRes.data,
        errors: (errorsRes.data as any[]) || [],
        points: (pointsRes.data as any[]) || [],
        work,
        resources,
      };
    },
  });

  const studentId = data?.student?.id;
  const reportId = data?.report?.reportId;
  const clips = useReportClips(studentId, useMemo(() => (reportId ? [reportId] : []), [reportId]), null);
  const hwState = useReportHomeworkState(reportId ? studentId : undefined);

  const back = (
    <TextLink onClick={() => carryNavigate("/student/lessons")}>
      <span className="inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" aria-hidden="true" /><BiText k="lesson.back" /></span>
    </TextLink>
  );

  if (isLoading) {
    return (
      <Layout title="Lesson">
        <Page variant="reading" className={LOOK_FIT}>
          <SkeletonText heading lines={5} label="Opening your lesson" />
        </Page>
      </Layout>
    );
  }

  const overview = data?.overview ?? null;
  const report = data?.report ?? null;
  if (!overview && !report) {
    return (
      <Layout title="Lesson">
        <Page variant="reading" className={LOOK_FIT}>
          {back}
          {isError ? (
            <PageError
              title={<BiText k="lesson.error" />}
              body={<LkText k="lk.loadFailedBody" />}
              onRetry={() => { void refetch(); }}
              retrying={isFetching}
            />
          ) : (
            <EmptyState
              kind="none"
              title={<BiText k="lesson.unavailable" />}
              action={<TextLink onClick={() => carryNavigate("/student/lessons")} arrow><BiText k="lesson.backToList" /></TextLink>}
            />
          )}
        </Page>
      </Layout>
    );
  }

  const m = data?.metric;
  const points: any[] = data?.points || [];
  const errors: any[] = data?.errors || [];
  const totalPoints = points.reduce((s: number, p: any) => s + (p.points || 0), 0);
  const materials: any[] = Array.isArray(overview?.materials) ? overview.materials : [];
  // Said once: with a report, its own summary and homework (a teacher checked them) stand, and the lesson's fill in only
  // where the report has none.
  const summary: string | null = report?.summary ? null : overview?.summary || null;
  const homework: string | null = report && (report.homework.length > 0 || report.reviewHomeworkId) ? null : overview?.homework || null;
  const hasWhatWeDid = !!summary || materials.length > 0 || !!homework;
  const className = overview?.classes?.name || report?.className || null;
  const lessonDay = data?.day ? dayjs(data.day) : null;
  const dateText = lessonDay?.isValid() ? lessonDay.format("dddd D MMMM YYYY") : "";
  /** C11 STU: the same day for the Vietnamese line beneath, in the portal's form (2/12/2026) */
  const dateVi = lessonDay?.isValid() ? lessonDay.format("D/M/YYYY") : "";
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

  const resourceItems: PictureItem[] = ((data?.resources as any[]) || []).map((r: any) => ({
    id: r.id,
    url: r.url,
    alt: r.caption || "Picture used in class",
    caption: r.caption || undefined,
  }));

  // Work: a photo opens in the lightbox, a link opens through safeHttpUrl, nothing else is drawn as a picture.
  // The report already shows the pieces the teacher put in it.
  const inReport = new Set(report?.child?.workIds ?? []);
  const workRows: any[] = (data?.work || []).filter((w: any) => !inReport.has(w.id));
  const workPictures: PictureItem[] = workRows
    .filter((w: any) => w.url || !w.external_url)
    .map((w: any) => ({
      id: w.id,
      url: w.url,
      alt: `Your work${w.workflow ? `, ${w.workflow}` : ""}`,
      caption: (w.is_teamwork || w.teacher_notes) ? (
        <span className="space-y-1">
          {w.is_teamwork ? <span className="block"><StatusBadge tone="neutral"><BiText k="lesson.teamWork" viClassName="text-hec-caption" /></StatusBadge></span> : null}
          {w.teacher_notes ? <span className="block">{w.teacher_notes}</span> : null}
        </span>
      ) : undefined,
    }));
  const workLinks = workRows.filter((w: any) => !w.url && w.external_url && safeHttpUrl(w.external_url));

  return (
    <Layout title="Lesson">
      <Page variant="reading" className={LOOK_FIT}>
        <div className="-mb-4">{back}</div>

        <PageHeader
          // C2 STU (R5 m14): two plain lines (class, then date) in their own case, not one uppercase line that wraps
          eyebrow={
            className || dateText ? (
              <>
                {className ? <span className="block break-words normal-case tracking-normal">{className}</span> : null}
                {dateText ? (
                  <BiLines
                    en={dateText}
                    vi={dateVi}
                    className="block normal-case tracking-normal tabular-nums"
                    viClassName="text-hec-caption font-medium"
                  />
                ) : null}
              </>
            ) : undefined
          }
          title={<span style={{ viewTransitionName: carry(`lesson-${id}`) }}>
            {report
              ? <BiLines en={report.title.en} vi={report.title.vi ?? ""} className="block" viClassName="text-hec-small font-normal" />
              : overview?.title || "Lesson"}
          </span>}
        />

        {data?.reportFailed && !report ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-4 py-3 text-hec-small text-hec-ink">
            <span className="min-w-0 flex-1 basis-48"><BiText k="lesson.noReport" viClassName="text-hec-caption" /></span>
            <Button type="button" variant="outline" onClick={() => { void refetch(); }} disabled={isFetching} className="h-auto min-h-hec-target">
              <BiText k="lessons.tryAgain" viClassName="text-hec-caption" />
            </Button>
          </div>
        ) : null}

        {/* The class report first, exactly as the Reports page draws it, then what only the lesson page has. */}
        {report && studentId ? (
          <div data-lesson-report={report.reportId} className="min-w-0 space-y-5">
            <LessonReportBody
              active={report}
              clips={clips.get(report.reportId) ?? NO_CLIPS}
              studentId={studentId}
              audience="child"
              homeworkStatuses={hwState.homeworkStatuses}
              lastHomeworkScore={hwState.lastHomeworkScore}
            />
          </div>
        ) : null}

        {hasWhatWeDid && (
          <Section title={summary || homework || !report ? <BiText k="lesson.whatWeDid" /> : <LkText k="lk.lesson.materials" />} divided={!!report}>
            <div className="space-y-4">
              {summary && <p className="max-w-prose whitespace-pre-line break-words text-hec-body text-hec-ink">{summary}</p>}
              {materials.length > 0 && (
                <div className="space-y-1">
                  {summary || homework || !report ? <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft"><LkText k="lk.lesson.materials" /></p> : null}
                  <ul className="space-y-1 text-hec-small text-hec-ink">
                    {materials.map((mat: any, i: number) => (
                      <li key={i} className="break-words">{mat.name}{pageRef(mat.pages) ? <span className="tabular-nums text-hec-ink-soft"> · {pageRef(mat.pages)}</span> : null}</li>
                    ))}
                  </ul>
                </div>
              )}
              {homework && (
                <div className="flex items-start gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-4 py-3">
                  <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
                  <p className="min-w-0 break-words text-hec-small text-hec-ink">
                    <span className="block font-medium"><BiText k="lesson.homeworkLabel" /></span>{homework}
                  </p>
                </div>
              )}
            </div>
          </Section>
        )}

        {resourceItems.length > 0 && (
          <Section title={<BiText k="lesson.usedInClass" />}>
            <PictureGrid items={resourceItems} title={studentLessonsCopy["lesson.usedInClass"].en} />
          </Section>
        )}

        {/* Aurelia STU-PAGES-R2 (ruling 1, R1-STUDENT-PAGES finding 1). Everything in this block was written or counted
            by analyze-transcript from the model's answer (transcript_speaker_metrics), so it is never shown as the
            teacher's words: one heading says it is the computer's notes from the recording, not checked by the
            teacher, and may be wrong. Rows a teacher edited (edited_by_teacher) are titled as checked by the teacher.
            The counted figures (times spoke, questions, share of the class) and the model's level are for staff only and
            never shown here (owner, 2 Jan 2027: "students should never see this"; AGENTS.md, "Who may see and write
            what"). A row with figures and no notes draws nothing. */}
        {m && (m.contribution || m.teacher_feedback || m.recommendation) && (
          <Section
            title={<BiText k={m.edited_by_teacher ? "lesson.machine.titleChecked" : "lesson.machine.title"} />}
            description={<BiText k={m.edited_by_teacher ? "lesson.machine.bodyChecked" : "lesson.machine.body"} />}
          >
            <div className="space-y-4">
              {m.contribution && <p className="max-w-prose break-words text-hec-body text-hec-ink-soft">{m.contribution}</p>}
              {m.teacher_feedback && <p className="max-w-prose break-words text-hec-body text-hec-ink-soft">{m.teacher_feedback}</p>}
              {m.recommendation && (
                <p className="flex max-w-prose items-start gap-2 text-hec-body">
                  <Compass className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    <span className="block font-medium text-hec-ink"><BiText k="lesson.machine.tryNext" /></span>
                    <span className="text-hec-ink-soft">{m.recommendation}</span>
                  </span>
                </p>
              )}
            </div>
          </Section>
        )}

        {points.length > 0 && (
          <Section
            title={<BiText k="lesson.points" />}
            action={<span className="text-hec-body font-semibold tabular-nums text-hec-ink">{signed(totalPoints)}</span>}
          >
            <ul className="divide-y divide-hec-line">
              {points.map((p: any, i: number) => (
                <li key={i} className="flex items-baseline gap-4 py-2 text-hec-body">
                  <span className="w-12 shrink-0 font-semibold tabular-nums text-hec-ink">{signed(p.points || 0)}</span>
                  <span className="min-w-0 break-words text-hec-ink-soft">{p.notes || p.type}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {errors.length > 0 && (
          <Section title={<BiText k="lesson.practice" />} description={<BiText k="lesson.practiceHelp" />}>
            <ul className="space-y-3">
              {errors.map((e: any, i: number) => (
                <li key={i} className="space-y-1 border-l-2 border-hec-line pl-4">
                  <p className="flex flex-wrap items-center gap-2 text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <span>{String(e.error_type || "").replace(/_/g, " ")}</span>
                    {e.cefr_topic ? <span>· {e.cefr_topic}</span> : null}
                  </p>
                  <p className="break-words text-hec-small text-hec-ink-soft line-through"><span className="sr-only">You said: </span>{e.error_text}</p>
                  <p className="break-words text-hec-body text-hec-ink"><span className="sr-only">Better: </span>{e.corrected_text}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {workRows.length > 0 && (
          <Section title={<BiText k="lesson.yourWork" />}>
            <div className="space-y-4">
              {workPictures.length > 0 && <PictureGrid items={workPictures} title={studentLessonsCopy["lesson.yourWork"].en} />}
              {workLinks.length > 0 && (
                <ul className="space-y-1">
                  {workLinks.map((w: any) => (
                    <li key={w.id}>
                      <TextLink href={safeHttpUrl(w.external_url)} external>
                        <span className="inline-flex items-center gap-1"><BiText k="lesson.openLink" /><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></span>
                      </TextLink>
                      {w.teacher_notes ? <p className="break-words text-hec-caption text-hec-ink-soft">{w.teacher_notes}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        )}
      </Page>
    </Layout>
  );
}
