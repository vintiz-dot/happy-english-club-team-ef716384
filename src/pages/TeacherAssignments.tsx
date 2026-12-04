import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { AssignmentUpload } from "@/components/teacher/AssignmentUpload";
import { HomeworkGradingList } from "@/components/teacher/HomeworkGradingList";
import { ClassSelector, useAssignmentClasses } from "@/components/assignments/ClassSelector";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { Page, PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { contextNote, effectiveClassId, readPageContext, withClass } from "@/lib/teacherPageContext";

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
 *
 * C1 (30 Nov 2026): the class is in the URL too, `?class=<id>` (missing = every
 * class), and a lesson link's `?session=<id>` preselects that lesson's class;
 * the page says which class it shows and why, with "Show every class". The
 * grading list keeps its own filters and the open piece of work in the URL
 * (src/lib/teacherPageContext.ts), so Back and "Back to grading" return to the
 * exact filtered list. Old links (`?tab=grade`, no class) are the defaults.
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

  // The class this page shows: the link's class, else the link's lesson's class, else every class. A class that
  // is not one of this teacher's (checked against the selector's own list, the same cached read) shows every
  // class and the note says so.
  const ctx = readPageContext(searchParams);
  const { lesson } = useLessonContext(ctx.sessionId);
  const classesQuery = useAssignmentClasses();
  const myClasses = classesQuery.isSuccess ? classesQuery.data : null;
  const wanted = effectiveClassId(ctx, lesson && lesson !== "failed" ? lesson.class_id : null);
  const selectedClassId =
    wanted && (classesQuery.isPending || (myClasses ?? []).some((c) => c.id === wanted)) ? wanted : "all";
  const note = contextNote({ ctx, classes: myClasses, lesson });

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

  const changeClass = (next: string) => {
    setSearchParams((prev) => withClass(prev, next === "all" ? null : next), { replace: true });
  };

  // The chosen class's name, for the grading list's folded "Filters" summary on a phone.
  const selectedClassName =
    selectedClassId === "all" ? null : (myClasses ?? []).find((c) => c.id === selectedClassId)?.name ?? null;
  // On the Grade tab a chosen class is undone by the filter bar's "Reset filters"; the note then offers no second
  // button for the same thing (R5 Minor 15). A link that could not be used keeps its own way out.
  const noteClear = tab === "grade" && note.kind === "class" ? undefined : () => changeClass("all");

  return (
    <Layout title="Assignments">
      {/* No entrance: a teacher opens this page every day (R5 Minor 7; teacher motion budget 200 ms). */}
      <Page variant="workspace" enter={false}>
        <PageHeader
          eyebrow="Homework"
          title="Assignments"
          // Left out on a phone, so the work to grade starts on the first screen (R5 Major 4).
          description={<span className="hidden sm:inline">Set homework for your classes and grade what children hand in.</span>}
        />

        <PageContextNote
          note={note}
          what={tab === "grade" ? "the grading list" : "this page"}
          onClear={noteClear}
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
            {/* C11 (R14 N7): "Show class" sits with the list it filters ("Your homework", under the form), so the form's
                own "Class (required)" is the first choice on Create. Above the form it read as the form's first field,
                two class pickers 160 px apart. It still fills in the form's Class while the teacher has not picked one
                (said under that field), as before. */}
            <AssignmentUpload
              classFilter={selectedClassId}
              contextClassId={selectedClassId === "all" ? null : selectedClassId}
              listFilter={<ClassSelector value={selectedClassId} onChange={changeClass} className="max-w-sm" />}
            />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="grade" className="space-y-6">
            <HomeworkGradingList
              classFilter={selectedClassId}
              classLabel={selectedClassName}
              onShowAllClasses={() => changeClass("all")}
              renderClassControl={({ listFailed }) => (
                <ClassSelector
                  value={selectedClassId}
                  onChange={changeClass}
                  hideError={listFailed}
                  // R14 N7: the grading list's filter row sizes it (its class column), not a width of its own.
                  className="w-full"
                />
              )}
            />
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Page>
    </Layout>
  );
}
