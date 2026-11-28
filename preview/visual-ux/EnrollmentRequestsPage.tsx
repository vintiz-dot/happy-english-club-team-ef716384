// /admin/enrollment-requests exactly as src/App.tsx builds it (the manager inside the shell, with its heading).
import Layout from "@/components/Layout";
import { EnrollmentRequestsManager } from "@/components/admin/EnrollmentRequestsManager";

export default function EnrollmentRequestsPage() {
  return (
    <Layout title="Enrolment requests">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-hec-h1 font-medium text-hec-ink">Enrolment requests</h1>
          <p className="text-hec-small text-hec-ink-soft">
            Classes that families have asked to join, to approve or decline. When no request is waiting, nothing is listed below.
          </p>
        </div>
        <EnrollmentRequestsManager />
      </div>
    </Layout>
  );
}
