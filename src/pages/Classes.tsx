import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Page, PageHeader, EmptyState, SkeletonText } from "@/components/aurelia";
import { EnrollmentManager } from "@/components/admin/EnrollmentManager";

const Classes = () => {
  const { role, loading } = useAuth();

  if (loading) {
    return (
      <Layout>
        <Page variant="wide">
          <SkeletonText lines={4} heading label="Loading enrolment changes" />
        </Page>
      </Layout>
    );
  }

  // Only admins can access this page
  if (role !== "admin") {
    return (
      <Layout>
        <Page variant="reading">
          <EmptyState
            kind="forbidden"
            title="Access restricted"
            body="Class management is for administrators. If you need to manage your classes, please contact an administrator."
          />
        </Page>
      </Layout>
    );
  }

  return (
    <Layout title="Enrolment changes">
      <Page variant="wide">
        <PageHeader
          title="Enrolment changes"
          description="Enrol a student in a class or end an existing enrolment."
          actions={
            <Button variant="outline" asChild>
              <Link to="/admin?tab=classes">View classes</Link>
            </Button>
          }
        />
        <EnrollmentManager />
      </Page>
    </Layout>
  );
};

export default Classes;
