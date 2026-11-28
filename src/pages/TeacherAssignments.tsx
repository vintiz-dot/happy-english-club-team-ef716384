import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import Layout from "@/components/Layout";
import { AssignmentUpload } from "@/components/teacher/AssignmentUpload";
import { HomeworkGradingList } from "@/components/teacher/HomeworkGradingList";
import { ClassSelector } from "@/components/assignments/ClassSelector";
import { Page, PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

/**
 * The teacher's homework: create it, see its due dates, grade it.
 *
 * The active tab lives in the URL as `?tab=create | calendar | grade`, so the
 * teacher home's "Grade homework" link (`/teacher/assignments?tab=grade`)
 * opens the grading tab. A missing or unknown value falls back to "create",
 * the page's default before. The parameter is written with `replace` (no
 * history entry per tab) and every other parameter is kept.
 *
 * Round 2 (R1 m9): the Calendar tab is hidden for teachers. AssignmentCalendar
 * returns no rows for staff by design (TCH-GRADING "Needs the lead" 2), so the
 * tab was a dead end. An old `?tab=calendar` link falls back to Create, like
 * any unknown value. Bring the tab back with the calendar's teacher data.
 */
const TABS = ["create", "grade"] as const;
type TabId = (typeof TABS)[number];
const DEFAULT_TAB: TabId = "create";

function readTab(raw: string | null): TabId {
  return (TABS as readonly string[]).includes(raw ?? "") ? (raw as TabId) : DEFAULT_TAB;
}

export default function TeacherAssignments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = readTab(searchParams.get("tab"));
  const [selectedClassId, setSelectedClassId] = useState<string>("all");

  const changeTab = (next: string) => {
    const value = readTab(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", value);
        return params;
      },
      { replace: true },
    );
  };

  return (
    <Layout title="Assignments">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Homework"
          title="Assignments"
          description="Set homework for your classes and grade what children hand in."
        />

        <UnderlineTabs
          label="Assignment views"
          value={tab}
          onValueChange={changeTab}
          items={[
            { value: "create", label: "Create" },
            { value: "grade", label: "Grade" },
          ]}
        >
          <UnderlineTabsContent value="create" className="space-y-8">
            <div className="max-w-sm">
              <ClassSelector value={selectedClassId} onChange={setSelectedClassId} />
            </div>
            <AssignmentUpload classFilter={selectedClassId} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="grade" className="space-y-6">
            <div className="max-w-sm">
              <ClassSelector value={selectedClassId} onChange={setSelectedClassId} />
            </div>
            <HomeworkGradingList classFilter={selectedClassId} onShowAllClasses={() => setSelectedClassId("all")} />
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Page>
    </Layout>
  );
}
