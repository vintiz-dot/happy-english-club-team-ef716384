import Layout from "@/components/Layout";
import { TeacherExamReportsSection } from "@/components/exam-reports/TeacherExamReportsSection";
import { Page } from "@/components/aurelia";

export default function TeacherExamReports() {
  return (
    <Layout title="Exam reports">
      <Page variant="workspace">
        <TeacherExamReportsSection />
      </Page>
    </Layout>
  );
}
