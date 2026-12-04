/**
 * StudentLessons — the student's full lesson history.
 *
 * Lists every published lesson overview for the classes the student is
 * enrolled in, newest first, each linking to the per-lesson detail page
 * with their personal breakdown. RLS scopes rows to the student's classes.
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
import { useState } from "react";
import { flushSync } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { NotebookPen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAgeBand } from "@/hooks/useAgeBand";
import Layout from "@/components/Layout";
import {
  EmptyState, Page, PageHeader, SkeletonRows, StatusBadge, TextLink, Timeline, TimelineItem,
} from "@/components/aurelia";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { BiText } from "@/components/student/lessons/BiText";
import { BiLines } from "@/components/student/band/Bi";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { pageRef } from "@/components/student/looking/pageRef";
import { studentLessonsCopy } from "@/lib/copy/studentLessons";
import { dayjs } from "@/lib/date";

export default function StudentLessons() {
  const { user } = useAuth();
  const carryNavigate = useCarryNavigate();
  const { band } = useAgeBand();
  const little = band === "early" || band === "young";
  const [carrying, setCarrying] = useState<string | null>(null);

  const { data: lessons = [], isLoading, isError, refetch, isFetching } = useQuery<any[]>({
    queryKey: ["student-lessons-all", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      // STU-PAGES-R2 (ruling 3): each read stops on its error, so a failed read shows the ErrorState, never
      // "No lessons yet". Same tables, filters and columns.
      const { data: student, error: studentError } = await supabase
        .from("students").select("id").eq("linked_user_id", user!.id).maybeSingle();
      if (studentError) throw studentError;
      if (!student) return [];
      const today = new Date().toISOString().slice(0, 10);
      const { data: enrollments, error: enrollmentsError } = await (supabase as any)
        .from("enrollments")
        .select("class_id")
        .eq("student_id", student.id)
        .or(`end_date.is.null,end_date.gte.${today}`);
      if (enrollmentsError) throw enrollmentsError;
      const classIds = [...new Set((enrollments || []).map((e: any) => e.class_id))];
      if (!classIds.length) return [];

      const { data, error } = await (supabase as any)
        .from("lesson_overviews")
        .select("id, title, lesson_date, summary, materials, homework, classes(name)")
        .in("class_id", classIds)
        .order("lesson_date", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data || [];
    },
  });

  // Carry: only the pressed lesson's title holds the view-transition name, so one thing travels.
  const openLesson = (id: string) => {
    flushSync(() => setCarrying(id));
    carryNavigate(`/student/lessons/${id}`);
  };

  return (
    <Layout title="My lessons">
      <Page variant="reading" className={LOOK_FIT}>
        <PageHeader
          title={<BiText k="lessons.title" />}
          description={<BiText k={little ? "lessons.subtitleShort" : "lessons.subtitle"} />}
          actions={
            <TextLink to="/student/lesson-reports" arrow>
              <BiText k={little ? "lessons.reportsShort" : "lessons.reports"} viClassName="text-hec-caption" />
            </TextLink>
          }
        />

        {isLoading ? (
          <SkeletonRows rows={5} figure={false} label="Loading your lessons" />
        ) : isError ? (
          <PageError
            title={<BiText k="lessons.error" />}
            body={<LkText k="lk.loadFailedBody" />}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : lessons.length === 0 ? (
          <div className="space-y-2">
            {little ? <div className="flex justify-center"><MascotCompanion pendingHomework={null} silent /></div> : null}
            <EmptyState
              kind="none"
              title={<BiText k="lessons.empty" />}
              body={<BiText k={little ? "lessons.emptyShort" : "lessons.emptyHelp"} />}
            />
          </div>
        ) : (
          <Timeline aria-label={studentLessonsCopy["lessons.title"].en}>
            {lessons.map((l) => {
              const materials: any[] = Array.isArray(l.materials) ? l.materials : [];
              return (
                <TimelineItem
                  key={l.id}
                  as="h2"
                  date={l.lesson_date && dayjs(l.lesson_date).isValid() ? (
                    <BiLines
                      en={shortDate(l.lesson_date)}
                      vi={shortDateVi(l.lesson_date)}
                      className="inline-block"
                      viClassName="text-hec-caption font-medium"
                    />
                  ) : ""}
                  dateTime={l.lesson_date || undefined}
                  title={
                    <span style={carrying === l.id ? { viewTransitionName: carry(`lesson-${l.id}`) } : undefined}>
                      {l.title || "Lesson"}
                    </span>
                  }
                  body={
                    <div className="space-y-2">
                      {l.classes?.name ? <p className="break-words text-hec-ink-soft">{l.classes.name}</p> : null}
                      {l.summary ? <p className="break-words text-hec-ink">{l.summary}</p> : null}
                      {materials.length > 0 ? (
                        // C11 STU: the label on a line of its own (its Vietnamese beneath it for the young), then what was
                        // used; the ": " used to follow the Vietnamese line ("Dùng trong lớp: Oxford ...")
                        <p className="break-words text-hec-caption text-hec-ink-soft">
                          <LkText k="lk.lesson.materials" className="block font-medium" />
                          <span className="block">
                            {materials.map((m: any) => `${m.name}${pageRef(m.pages) ? ` · ${pageRef(m.pages)}` : ""}`).join(", ")}
                          </span>
                        </p>
                      ) : null}
                      {l.homework ? (
                        <StatusBadge tone="neutral" icon={NotebookPen}>
                          <BiText k="lessons.homework" viClassName="text-hec-caption" />
                        </StatusBadge>
                      ) : null}
                    </div>
                  }
                  action={
                    <TextLink onClick={() => openLesson(l.id)} arrow>
                      <BiText k="lessons.open" viClassName="text-hec-caption" />
                    </TextLink>
                  }
                />
              );
            })}
          </Timeline>
        )}
      </Page>
    </Layout>
  );
}
