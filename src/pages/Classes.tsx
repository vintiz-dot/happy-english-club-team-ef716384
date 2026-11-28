import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Page, PageHeader, EmptyState, SkeletonText, Section } from "@/components/aurelia";
import { ClassForm } from "@/components/admin/ClassForm";
import { ClassesList } from "@/components/admin/ClassesList";
import { EnrollmentManager } from "@/components/admin/EnrollmentManager";
import { CreateDialog } from "@/components/admin/people/CreateDialog";

const Classes = () => {
  const queryClient = useQueryClient();
  const { role, loading } = useAuth();
  const [creating, setCreating] = useState(false);

  if (loading) {
    return (
      <Layout>
        <Page variant="wide">
          <SkeletonText lines={4} heading label="Loading classes" />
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
    <Layout>
      <Page variant="wide">
        <PageHeader
          title="Classes"
          description="The active classes, and below them the tool that enrols a child in a class or ends an enrolment."
          actions={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New class
            </Button>
          }
        />

        <ClassesList onCreate={() => setCreating(true)} />

        <Section title="Enrollment management" description="Enrol a child in a class, set a discount or end an enrolment.">
          <EnrollmentManager />
        </Section>

        <CreateDialog
          open={creating}
          onOpenChange={setCreating}
          title="New class"
          description="Name the class, choose its teacher and add its weekly sessions."
        >
          <ClassForm
            embedded
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["classes"] });
              setCreating(false);
            }}
          />
        </CreateDialog>
      </Page>
    </Layout>
  );
};

export default Classes;
