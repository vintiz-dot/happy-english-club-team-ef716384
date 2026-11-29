import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { LessonReports } from "@/components/student/LessonReports";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { shellStudentsQuery } from "@/hooks/useShellQueries";

/**
 * Daily class reports for one child. The child's own login and a shared
 * login use the selected child; a parent arriving from the family dashboard
 * names the child (?student=). The database decides whether the caller may
 * read that child (get_lesson_reports_for_student asks can_view_student).
 *
 * Project Aurelia (STU-LOOKING): the reading frame (Page + PageHeader). Child and parent read the same page, so it is
 * bilingual for everyone and not banded beyond type and motion.
 */
export default function StudentLessonReports() {
  const { studentId: selected, setStudentId, isHydrated } = useStudentProfile();
  const [params] = useSearchParams();
  const named = params.get("student");
  const { role, user } = useAuth();
  const familyLink = role === "family" && !!named;
  const studentId = named && (familyLink || /^[0-9a-fA-F-]{36}$/.test(named)) ? named.toLowerCase() : selected;
  const needsSelection = familyLink && (!isHydrated || studentId !== selected);
  // A bookmarked portrait link may name a sibling other than the saved choice. Only
  // select an ID from this login's own roster, so the shell and Review Quiz follow it.
  const roster = useQuery({
    ...shellStudentsQuery(user?.id ?? ""),
    enabled: !!user && needsSelection && !!isHydrated,
  });
  const linkedChild = roster.data?.complete && roster.data.students?.find((child) => child.id === studentId);
  useEffect(() => {
    if (isHydrated && needsSelection && roster.isSuccess && linkedChild) setStudentId(linkedChild.id);
  }, [isHydrated, needsSelection, roster.isSuccess, linkedChild, setStudentId]);
  // STU-PAGES-R2 (ruling 5): the child's own sign-in (role student, no child named in the link) reads the reports
  // in words addressed to the child; a family sign-in, a parent arriving with ?student= and staff keep the family
  // wording exactly. Presentation only: the read is the same for both.
  const audience = role === "student" && !named ? "child" : "family";
  let content = <LessonReports key={studentId} studentId={studentId} audience={audience} />;
  if (needsSelection) {
    if (roster.isError || roster.data?.complete === false) {
      content = <ErrorState title={<BiText k="reports.error" always />} onRetry={() => void roster.refetch()} retrying={roster.isFetching} />;
    } else if (isHydrated && roster.isSuccess && !linkedChild) {
      content = <EmptyState kind="forbidden" title={<BiText k="reports.childUnavailable" always />} />;
    } else {
      content = <SkeletonRows rows={3} figure={false} />;
    }
  }
  return (
    <Layout title="Class Reports">
      <Page variant="reading" className={LOOK_FIT}>
        <PageHeader
          title={<BiText k="reports.title" always />}
          description={<LkText k="lk.reports.sub" always />}
        />
        {content}
      </Page>
    </Layout>
  );
}
