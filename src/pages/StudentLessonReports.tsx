import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { LessonReports } from "@/components/student/LessonReports";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { Page, PageHeader } from "@/components/aurelia";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";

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
  const { studentId: selected } = useStudentProfile();
  const [params] = useSearchParams();
  const named = params.get("student");
  const studentId = named && /^[0-9a-fA-F-]{36}$/.test(named) ? named : selected;
  // STU-PAGES-R2 (ruling 5): the child's own sign-in (role student, no child named in the link) reads the reports
  // in words addressed to the child; a family sign-in, a parent arriving with ?student= and staff keep the family
  // wording exactly. Presentation only: the read is the same for both.
  const { role } = useAuth();
  const audience = role === "student" && !named ? "child" : "family";
  return (
    <Layout title="Class Reports">
      <Page variant="reading" className={LOOK_FIT}>
        <PageHeader
          title={<BiText k="reports.title" always />}
          description={<LkText k="lk.reports.sub" always />}
        />
        <LessonReports studentId={studentId} audience={audience} />
      </Page>
    </Layout>
  );
}
