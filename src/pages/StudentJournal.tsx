import Layout from "@/components/Layout";
import { StudentJournal as StudentJournalComponent } from "@/components/student/StudentJournal";
import { EmptyState, Page, SkeletonRows } from "@/components/aurelia";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { readingLine, useReadingCopy } from "@/lib/copy/studentReading";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";

/** The journal, at reading width on the shared frame (Project Aurelia STU-LOOKING). */
export default function StudentJournal() {
  // C9 FAM (R12-FAMILY Minor 2): the child comes through the remembered-child rule, as on Homework and the Schedule. A
  // family login with no child shown (every child has left, several to choose from, the list failed) reads what is
  // true (FamilyNoChildShown), never "Choose a student profile"; nothing is drawn until it is known whose page it is.
  // A child's own login: the remembered child and the page's own words, as before.
  const { studentId, view } = useRememberedChildShown();
  const t = useReadingCopy();

  if (!studentId) {
    return (
      <Layout title="Journal">
        <Page variant="reading" className={LOOK_FIT}>
          {view === "wait" ? (
            <SkeletonRows rows={3} figure={false} />
          ) : view === "family" ? (
            <FamilyNoChildShown page="journal" />
          ) : (
            <EmptyState kind="none" title={readingLine(t.en("jr.pick"), t.vi("jr.pick"), t.beneath)} />
          )}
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
