import { useAuth } from "@/hooks/useAuth";
import { ExamReportsManager } from "@/components/exam-reports/ExamReportsManager";
import { Page } from "@/components/aurelia";

/**
 * Admin frame around the shared manager (src/components/exam-reports, which the
 * teacher-materials package owns). The manager draws its own visible heading,
 * filters and states, so this adds only the page frame and the page's h1.
 */
export default function ExamReportsTab() {
  const { user } = useAuth();
  return (
    <Page variant="workspace" enter={false}>
      <h1 className="sr-only">Exam reports</h1>
      <ExamReportsManager
        isAdmin={true}
        currentUserId={user?.id}
        staffClassIds={null}
      />
    </Page>
  );
}
