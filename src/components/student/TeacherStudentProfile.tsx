import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { Page, PageHeader } from "@/components/aurelia";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProfileLoadFailed, ProfileNotFound, ProfileSkeleton, initialsOf } from "@/components/admin/profile/profileKit";
import { StudentJourneyTab } from "@/components/student/StudentJourneyTab";
import { supabase } from "@/integrations/supabase/client";
import { getAvatarUrl } from "@/lib/avatars";
import { joinedOn } from "@/lib/learningJourney";

/**
 * A child's profile as a TEACHER sees it (owner, 7 Dec 2026): the name, the photo, the classes of theirs the child is
 * in, and the Journey. Nothing about money, the family or the account. The student row is read under "Teachers can
 * view students in their classes" and only its name, photo and dates are asked for; enrolments only for the classes
 * the teacher may see. A child the teacher does not teach reads as not found.
 */
const db = supabase as any;

export function TeacherStudentProfile() {
  const { id = "" } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["teacher-student-profile", id],
    enabled: !!id,
    queryFn: async () => {
      const s = await db.from("students").select("id, full_name, avatar_url, created_at").eq("id", id).maybeSingle();
      if (s.error) throw s.error;
      if (!s.data) return null;
      const e = await db.from("enrollments").select("start_date, end_date, class:classes(id, name)").eq("student_id", id);
      return { student: s.data, enrollments: (e.data ?? []) as any[] };
    },
  });

  const back = { to: "/teacher/speaking-journey", label: "Class speaking" };

  if (q.isLoading) return <Layout><ProfileSkeleton label="Loading the child" /></Layout>;
  if (q.isError) return <Layout><ProfileLoadFailed what="student" onRetry={() => void q.refetch()} retrying={q.isFetching} /></Layout>;
  if (!q.data) {
    return <Layout><ProfileNotFound what="student" listTo={back.to} listLabel={back.label} /></Layout>;
  }

  const { student, enrollments } = q.data;
  const classNames = [...new Set(enrollments.map((e) => (Array.isArray(e.class) ? e.class[0] : e.class)?.name).filter(Boolean))] as string[];

  return (
    <Layout title={student.full_name}>
      <Page variant="workspace" className="pb-24 sm:pb-16">
        <PageHeader
          breadcrumb={[{ label: back.label, to: back.to }]}
          eyebrow="Student"
          title={
            <span className="flex items-center gap-4">
              <Avatar className="h-14 w-14 shrink-0 ring-1 ring-hec-line">
                <AvatarImage src={getAvatarUrl(student.avatar_url) || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-hec-sunken text-hec-h3 text-hec-ink-soft">{initialsOf(student.full_name)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0">{student.full_name}</span>
            </span>
          }
          description={classNames.length ? `In your ${classNames.length === 1 ? "class" : "classes"}: ${classNames.join(", ")}` : undefined}
        />
        <StudentJourneyTab
          studentId={student.id}
          studentName={student.full_name}
          joined={joinedOn(enrollments.map((e) => e.start_date), student.created_at)}
          canNameVoices
        />
      </Page>
    </Layout>
  );
}
