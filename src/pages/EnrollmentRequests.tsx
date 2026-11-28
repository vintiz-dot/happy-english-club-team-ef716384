/**
 * /admin/enrollment-requests: the requests families make from the class
 * catalogue, inside the shell, with a real page heading (review R2 M5: the
 * route drew only the manager, so the page had no h1 and no explanation).
 *
 * Its own file so the visual preview can mount THIS page instead of
 * re-drawing it (`preview/visual-ux/EnrollmentRequestsPage.tsx`). App.tsx
 * lazy-loads it; the manager's reads and writes are unchanged.
 */
import Layout from "@/components/Layout";
import { Page, PageHeader } from "@/components/aurelia";
import { EnrollmentRequestsManager } from "@/components/admin/EnrollmentRequestsManager";

export default function EnrollmentRequests() {
  return (
    <Layout title="Enrolment requests">
      <Page variant="workspace">
        <PageHeader
          eyebrow="People"
          title="Enrolment requests"
          description="Classes families have asked to join. Approving enrols the child in that class from today; declining closes the request without enrolling."
        />
        <EnrollmentRequestsManager />
      </Page>
    </Layout>
  );
}
