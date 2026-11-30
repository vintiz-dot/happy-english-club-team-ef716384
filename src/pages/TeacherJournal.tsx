import Layout from "@/components/Layout";
import { TeacherJournalViewEnhanced } from "@/components/teacher/TeacherJournalViewEnhanced";
import { Page, PageHeader } from "@/components/aurelia";

export default function TeacherJournal() {
  return (
    // One name for the page: the menu's and the breadcrumb's "Journal" (R2 design consistency); its tabs are the
    // student, class and private journals.
    <Layout title="Journal">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Class notes and reports"
          title="Journal"
          description="Read and write journal entries for a student, for a class, or for yourself."
        />
        <TeacherJournalViewEnhanced />
      </Page>
    </Layout>
  );
}
