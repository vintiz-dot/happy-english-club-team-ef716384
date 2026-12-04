import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { JournalEditor } from "@/components/journal/JournalEditor";
import { JournalList } from "@/components/journal/JournalList";
import { JournalViewer } from "@/components/journal/JournalViewer";
import { PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { LkText } from "@/components/student/looking/LkText";
import { useChildAudience } from "@/components/student/familyAudience";
import { FamilyBi } from "@/components/family/FamilyBi";
import { ClipboardList, Plus, Users } from "lucide-react";

interface StudentJournalProps {
  studentId: string;
}

interface JournalEntry {
  id: string;
  title: string;
  content_rich: string;
  type: string;
  created_at: string;
  updated_at: string;
  owner_user_id: string;
}

type JournalTab = "personal" | "student" | "class";

/**
 * The student's journals. Project Aurelia (STU-LOOKING): the PageHeader every student page wears (the page file gives
 * it the reading-width Page), the three journals as underline tabs instead of a segmented box, and the same lists,
 * editor and viewer as before. The dates and the empty and error states of the lists are the journal package's
 * (components/journal/*, not in this package).
 *
 * C11 FAM (R14-FAMILY Major 1): a family login reads ONE list, the notes about the child shown (the "student" journals of
 * that child, the only list filtered by the child), under a line that says so, and is offered no write. The Personal tab
 * was the signed-in parent's own notes (RLS: the owner only) and the Class tab every class the login can read, neither
 * the named child's; "+ Personal" and "Collaborate" wrote as the parent with no child attached (a Collaborate entry then
 * appeared in no tab). Whether a parent may write as or for the child is the owner's decision (R14 section 4); until it
 * is made the family login is offered nothing to write here. A child's own login: as before.
 */
export function StudentJournal({ studentId }: StudentJournalProps) {
  const [journalType, setJournalType] = useState<"personal" | "collab_student_teacher">("personal");
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<JournalEntry | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<JournalTab>("personal");
  // C10 FAM (R13-FAMILY Minor 1): a family login reads the child's journal as the parent: "Khôi's journal", both
  // languages; never "My journals" / "the journals you write with your teacher". C11 FAM (R14 Major 1): and only the
  // notes about the child, with nothing to write (below). A child's own login: as before.
  const { family, childName } = useChildAudience();

  const handleSave = () => {
    setIsCreating(false);
    setEditingId(null);
    setRefreshKey((k) => k + 1);
  };

  // C11 FAM (R14 Major 1): the family login's page, before the editor, so no write can open for it
  if (family) {
    const named = { name: childName ?? "" };
    return (
      <div className="space-y-6 md:space-y-8">
        <PageHeader
          title={
            childName ? (
              <FamilyBi k="childPage.journal.title" vars={named} viClassName="font-sans" />
            ) : (
              <FamilyBi k="childPage.journal.titleNoName" viClassName="font-sans" />
            )
          }
          description={
            childName ? <FamilyBi k="childPage.journal.subNamed" vars={named} /> : <FamilyBi k="childPage.journal.sub" />
          }
        />
        <JournalList
          key={`student-${studentId}`}
          type="student"
          studentId={studentId}
          onView={setViewingEntry}
          forParent
          emptyTitle={
            childName ? (
              <FamilyBi k="childPage.journal.emptyTitle" vars={named} viClassName="font-sans text-hec-small" />
            ) : (
              <FamilyBi k="childPage.journal.emptyTitleNoName" viClassName="font-sans text-hec-small" />
            )
          }
          emptyBody={<FamilyBi k="childPage.journal.emptyBody" viClassName="text-hec-caption" />}
          emptyAction={
            <Button asChild variant="outline" className="h-auto min-h-hec-target whitespace-normal py-2">
              <Link to={`/student/lesson-reports?student=${studentId}`}>
                <ClipboardList className="mr-2 h-5 w-5 shrink-0" aria-hidden="true" />
                <FamilyBi k="childPage.journal.openReports" viClassName="text-hec-caption" />
              </Link>
            </Button>
          }
        />
        <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
      </div>
    );
  }

  if (isCreating || editingId) {
    return (
      <JournalEditor
        type={isCreating ? journalType : undefined}
        entryId={editingId || undefined}
        onSave={handleSave}
        onCancel={() => {
          setIsCreating(false);
          setEditingId(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title={<LkText k="lk.journal.title" />}
        description={<LkText k="lk.journal.sub" />}
        actions={
          <>
            <Button
              onClick={() => {
                setJournalType("personal");
                setIsCreating(true);
              }}
              className="min-h-hec-target"
              size="lg"
              variant="outline"
            >
              <Plus className="mr-2 h-5 w-5" aria-hidden="true" />
              <LkText k="lk.journal.personal" />
            </Button>
            <Button
              onClick={() => {
                setJournalType("collab_student_teacher");
                setIsCreating(true);
              }}
              className="min-h-hec-target"
              size="lg"
            >
              <Users className="mr-2 h-5 w-5" aria-hidden="true" />
              <LkText k="lk.journal.collab" />
            </Button>
          </>
        }
      />

      <UnderlineTabs
        label="Which journals"
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as JournalTab)}
        items={[
          { value: "personal", label: <LkText k="lk.journal.personal" /> },
          { value: "student", label: <LkText k="lk.journal.aboutMe" /> },
          { value: "class", label: <LkText k="lk.journal.class" /> },
        ]}
      >
        <UnderlineTabsContent value="personal">
          <JournalList
            key={`personal-${refreshKey}`}
            type="personal"
            onEdit={setEditingId}
            onView={setViewingEntry}
          />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="student">
          <JournalList
            key={`student-${refreshKey}`}
            type="student"
            studentId={studentId}
            onEdit={setEditingId}
            onView={setViewingEntry}
          />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="class">
          <JournalList
            key={`class-${refreshKey}`}
            type="class"
            onEdit={setEditingId}
            onView={setViewingEntry}
          />
        </UnderlineTabsContent>
      </UnderlineTabs>

      <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
    </div>
  );
}
