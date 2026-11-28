import Layout from "@/components/Layout";
import { StudentJournal as StudentJournalComponent } from "@/components/student/StudentJournal";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { EmptyState, Page } from "@/components/aurelia";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { readingLine, useReadingCopy } from "@/lib/copy/studentReading";

/** The journal, at reading width on the shared frame (Project Aurelia STU-LOOKING). */
export default function StudentJournal() {
  const { studentId } = useStudentProfile();
  const t = useReadingCopy();

  if (!studentId) {
    return (
      <Layout title="Journal">
        <Page variant="reading" className={LOOK_FIT}>
          <EmptyState kind="none" title={readingLine(t.en("jr.pick"), t.vi("jr.pick"), t.beneath)} />
        </Page>
      </Layout>
    );
  }

  return (
    <Layout title="Journal">
      <Page variant="reading" className={LOOK_FIT}>
        <StudentJournalComponent studentId={studentId} />
      </Page>
    </Layout>
  );
}
