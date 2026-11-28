import Layout from "@/components/Layout";
import { TeacherJournalViewEnhanced } from "@/components/teacher/TeacherJournalViewEnhanced";
import { Page, PageHeader } from "@/components/aurelia";

export default function TeacherJournal() {
  return (
    <Layout title="Student Journals">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Class notes and reports"
          title="Student journals"
          description="Read and write journal entries for a student, for a class, or for yourself."
        />
        <TeacherJournalViewEnhanced />
      </Page>
    </Layout>
  );
}
