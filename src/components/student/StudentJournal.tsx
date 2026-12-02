import { useState } from "react";
import { Button } from "@/components/ui/button";
import { JournalEditor } from "@/components/journal/JournalEditor";
import { JournalList } from "@/components/journal/JournalList";
import { JournalViewer } from "@/components/journal/JournalViewer";
import { PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { LkText } from "@/components/student/looking/LkText";
import { useChildAudience } from "@/components/student/familyAudience";
import { FamilyBi } from "@/components/family/FamilyBi";
import { Plus, Users } from "lucide-react";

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
 */
export function StudentJournal({ studentId }: StudentJournalProps) {
  const [journalType, setJournalType] = useState<"personal" | "collab_student_teacher">("personal");
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<JournalEntry | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<JournalTab>("personal");
  // C10 FAM (R13-FAMILY Minor 1): a family login reads the child's journal as the parent: "Khôi's journal", "About your
  // child", both languages; never "My journals" / "the journals you write with your teacher". A child's own login: as before.
  const { family, childName } = useChildAudience();

  const handleSave = () => {
    setIsCreating(false);
    setEditingId(null);
    setRefreshKey((k) => k + 1);
  };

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
        title={
          family ? (
            childName ? (
              <FamilyBi k="childPage.journal.title" vars={{ name: childName }} viClassName="font-sans" />
            ) : (
              <FamilyBi k="childPage.journal.titleNoName" viClassName="font-sans" />
            )
          ) : (
            <LkText k="lk.journal.title" />
          )
        }
        description={family ? <FamilyBi k="childPage.journal.sub" /> : <LkText k="lk.journal.sub" />}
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
          { value: "student", label: family ? <FamilyBi k="childPage.journal.aboutChild" /> : <LkText k="lk.journal.aboutMe" /> },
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
