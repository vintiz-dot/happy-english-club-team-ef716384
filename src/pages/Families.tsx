import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/aurelia";
import { FamilyForm } from "@/components/admin/FamilyForm";
import { FamiliesList } from "@/components/admin/FamiliesList";
import { CreateDialog } from "@/components/admin/people/CreateDialog";

const Families = () => {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);

  return (
    <Layout>
      <Page variant="wide">
        <PageHeader
          title="Families"
          description="The households behind the bills: who to contact, and whether the account is active. Open a family to see its children."
          actions={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New family
            </Button>
          }
        />

        <FamiliesList onCreate={() => setCreating(true)} />

        <CreateDialog
          open={creating}
          onOpenChange={setCreating}
          title="New family"
          description="Add a household, and its children if you have them now."
        >
          <FamilyForm
            embedded
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["families-list"] });
              setCreating(false);
            }}
          />
        </CreateDialog>
      </Page>
    </Layout>
  );
};

export default Families;
