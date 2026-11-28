import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Page, PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { TeacherForm } from "@/components/admin/TeacherForm";
import { TeachersList } from "@/components/admin/TeachersList";
import { TeachingAssistantForm } from "@/components/admin/TeachingAssistantForm";
import { TeachingAssistantsList } from "@/components/admin/TeachingAssistantsList";
import { AdminUsersManager } from "@/components/admin/AdminUsersManager";
import { ManualPointAdjustment } from "@/components/admin/ManualPointAdjustment";
import { LeaderboardResetControl } from "@/components/admin/LeaderboardResetControl";
import { TeacherScheduleTransfer } from "@/components/admin/TeacherScheduleTransfer";
import { CreateDialog } from "@/components/admin/people/CreateDialog";

const TABS = [
  { value: "teachers", label: "Teachers" },
  { value: "assistants", label: "Teaching assistants" },
  { value: "transfer", label: "Schedule transfer" },
  { value: "admins", label: "Admins" },
  { value: "points", label: "Points" },
  { value: "leaderboard", label: "Leaderboard" },
];

const Teachers = () => {
  const queryClient = useQueryClient();
  // The tab is in the address (?tab=assistants), so a refresh or a shared link lands on the same one.
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab = TABS.some((t) => t.value === asked) ? (asked as string) : "teachers";
  const [creating, setCreating] = useState<"teacher" | "assistant" | null>(null);

  const changeTab = (next: string) => {
    const copy = new URLSearchParams(params);
    if (next === "teachers") copy.delete("tab");
    else copy.set("tab", next);
    setParams(copy, { replace: true });
  };

  return (
    <Layout>
      <Page variant="wide">
        <PageHeader
          title="Teachers and staff"
          description="The teaching staff and their assistants, who can sign in as an admin, and the tools that work across them."
          actions={
            tab === "teachers" ? (
              <Button onClick={() => setCreating("teacher")}>
                <Plus aria-hidden="true" />
                New teacher
              </Button>
            ) : tab === "assistants" ? (
              <Button onClick={() => setCreating("assistant")}>
                <Plus aria-hidden="true" />
                New assistant
              </Button>
            ) : undefined
          }
        />

        <UnderlineTabs label="Staff views" value={tab} onValueChange={changeTab} items={TABS}>
          <UnderlineTabsContent value="teachers">
            <TeachersList onCreate={() => setCreating("teacher")} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="assistants">
            <TeachingAssistantsList onCreate={() => setCreating("assistant")} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="transfer">
            <TeacherScheduleTransfer />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="admins">
            <AdminUsersManager />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="points">
            <ManualPointAdjustment />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="leaderboard">
            <LeaderboardResetControl />
          </UnderlineTabsContent>
        </UnderlineTabs>

        <CreateDialog
          open={creating === "teacher"}
          onOpenChange={(open) => setCreating(open ? "teacher" : null)}
          title="New teacher"
          description="Creates the teacher's profile and sign-in. A temporary password is shown once, after saving."
        >
          <TeacherForm
            embedded
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["teachers"] });
              setCreating(null);
            }}
          />
        </CreateDialog>

        <CreateDialog
          open={creating === "assistant"}
          onOpenChange={(open) => setCreating(open ? "assistant" : null)}
          title="New teaching assistant"
          description="Add an assistant. A sign-in is created only if you switch it on."
        >
          <TeachingAssistantForm
            embedded
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["teaching-assistants"] });
              setCreating(null);
            }}
          />
        </CreateDialog>
      </Page>
    </Layout>
  );
};

export default Teachers;
