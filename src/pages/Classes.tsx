import { Link, useLocation } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Page, PageHeader, EmptyState, SkeletonText, TextLink } from "@/components/aurelia";
import { EnrollmentManager } from "@/components/admin/EnrollmentManager";
import { classesDirectoryHref, readReturnTo } from "@/components/admin/class/returnPath";

const Classes = () => {
  const { role, loading } = useAuth();
  // The way back (Aurelia C1, brief s.1 "visit Enrolment changes, and return"): to the class or the
  // list that opened this page (history state `returnTo`, so it survives a reload), and "View classes"
  // opens the Classes list as it was last left in this tab (its search kept).
  const location = useLocation();
  const cameFrom = readReturnTo(location.state);
  const directory = classesDirectoryHref();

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
        <div className="space-y-2">
          {cameFrom ? (
            <div>
              <TextLink to={cameFrom.href}>
                <span aria-hidden="true">← </span>Back to {cameFrom.label}
              </TextLink>
            </div>
          ) : null}
          <PageHeader
            title="Enrolment changes"
            description="Enrol a student in a class or end an existing enrolment, in any class. Who is in one class now is on that class's Enrolments tab."
            actions={
              <Button variant="outline" asChild>
                <Link to={directory}>View classes</Link>
              </Button>
            }
          />
        </div>
        <EnrollmentManager />
      </Page>
    </Layout>
  );
};

export default Classes;
