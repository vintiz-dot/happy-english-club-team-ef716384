import { useState, useEffect } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { JournalEditor } from "@/components/journal/JournalEditor";
import { JournalList } from "@/components/journal/JournalList";
import { JournalViewer } from "@/components/journal/JournalViewer";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Page,
  PageHeader,
  SkeletonRows,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";

interface Student {
  id: string;
  full_name: string;
}

interface Class {
  id: string;
  name: string;
}

interface JournalEntry {
  id: string;
  title: string;
  content_rich: string;
  type: string;
  owner_user_id: string;
  created_at: string;
  updated_at: string;
  student_id?: string;
  class_id?: string;
  is_deleted: boolean;
}

type ReadState = "loading" | "ready" | "failed";

const TAB_ITEMS = [
  { value: "student", label: "Student journals" },
  { value: "class", label: "Class journals" },
  { value: "private", label: "Private journals" },
];

export function AdminJournalViewEnhanced() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<JournalEntry | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<"student" | "class" | "private">("student");
  const [studentSearch, setStudentSearch] = useState("");
  const [classSearch, setClassSearch] = useState("");
  const [studentsState, setStudentsState] = useState<ReadState>("loading");
  const [classesState, setClassesState] = useState<ReadState>("loading");
  const { toast } = useToast();

  useEffect(() => {
    loadStudents();
    loadClasses();
  }, []);

  const loadStudents = async () => {
    setStudentsState("loading");
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name")
      .eq("is_active", true)
      .order("full_name");

    if (error) {
      setStudentsState("failed");
      toast({
        title: "Error loading students",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setStudents(data || []);
      setStudentsState("ready");
    }
  };

  const loadClasses = async () => {
    setClassesState("loading");
    const { data, error } = await supabase
      .from("classes")
      .select("id, name")
      .eq("is_active", true)
      .order("name");

    if (error) {
      setClassesState("failed");
      toast({
        title: "Error loading classes",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setClasses(data || []);
      setClassesState("ready");
    }
  };

  const handleSave = () => {
    setIsCreating(false);
    setEditingId(null);
    setRefreshKey((k) => k + 1);
  };

  if (isCreating || editingId) {
    return (
      <Page variant="reading" enter={false}>
        <JournalEditor
          type={activeTab === "private" ? "personal" : activeTab === "student" ? "student" : "class"}
          studentId={activeTab === "student" ? selectedStudentId : undefined}
          classId={activeTab === "class" ? selectedClassId : undefined}
          entryId={editingId || undefined}
          onSave={handleSave}
          onCancel={() => {
            setIsCreating(false);
            setEditingId(null);
          }}
        />
      </Page>
    );
  }

  // The search only narrows the choices; a chosen child or class always stays in the list.
  const studentQuery = studentSearch.trim().toLowerCase();
  const visibleStudents = students.filter(
    (s) => !studentQuery || s.id === selectedStudentId || s.full_name.toLowerCase().includes(studentQuery),
  );
  const classQuery = classSearch.trim().toLowerCase();
  const visibleClasses = classes.filter(
    (c) => !classQuery || c.id === selectedClassId || c.name.toLowerCase().includes(classQuery),
  );

  return (
    <Page variant="reading" enter={false}>
      <PageHeader
        eyebrow="Learning"
        title="Journal"
        description="Entries about a child, entries for a class, and your own private notes."
      />

      <UnderlineTabs
        label="Journal views"
        items={TAB_ITEMS}
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "student" | "class" | "private")}
      >
        <UnderlineTabsContent value="student" className="space-y-6">
          {studentsState === "loading" ? (
            <SkeletonRows rows={2} figure={false} label="Loading the children" />
          ) : studentsState === "failed" ? (
            <ErrorState
              title="The children could not be loaded"
              body="This is not an empty list: the names did not arrive. Nothing was changed."
              onRetry={() => {
                void loadStudents();
              }}
            />
          ) : (
            <>
              <FilterBar
                query={studentSearch}
                onQueryChange={setStudentSearch}
                searchLabel="Find a child"
                placeholder="Part of a name"
                resultCount={visibleStudents.length}
                formatResultCount={(n) => (n === 1 ? "1 child" : `${n} children`)}
                onReset={studentSearch ? () => setStudentSearch("") : undefined}
              >
                <div className="min-w-0 space-y-2 sm:w-72 sm:max-w-full">
                  <span id="journal-child-label" className="block text-hec-small font-medium text-hec-ink">Child</span>
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger aria-labelledby="journal-child-label" className="min-h-hec-target">
                      <SelectValue placeholder="Choose a child" />
                    </SelectTrigger>
                    <SelectContent>
                      {visibleStudents.map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {student.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </FilterBar>

              {selectedStudentId ? (
                <>
                  <div className="flex justify-end">
                    <Button className="min-h-hec-target" onClick={() => setIsCreating(true)}>
                      <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
                      Write an entry about this child
                    </Button>
                  </div>
                  <JournalList
                    key={refreshKey}
                    studentId={selectedStudentId}
                    onEdit={setEditingId}
                    onView={setViewingEntry}
                  />
                  <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
                </>
              ) : (
                <EmptyState
                  kind="none"
                  title="Choose a child to read their journal"
                  body="Their entries appear here, newest first."
                />
              )}
            </>
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="class" className="space-y-6">
          {classesState === "loading" ? (
            <SkeletonRows rows={2} figure={false} label="Loading the classes" />
          ) : classesState === "failed" ? (
            <ErrorState
              title="The classes could not be loaded"
              body="This is not an empty list: the classes did not arrive. Nothing was changed."
              onRetry={() => {
                void loadClasses();
              }}
            />
          ) : (
            <>
              <FilterBar
                query={classSearch}
                onQueryChange={setClassSearch}
                searchLabel="Find a class"
                placeholder="Part of a class name"
                resultCount={visibleClasses.length}
                formatResultCount={(n) => (n === 1 ? "1 class" : `${n} classes`)}
                onReset={classSearch ? () => setClassSearch("") : undefined}
              >
                <div className="min-w-0 space-y-2 sm:w-72 sm:max-w-full">
                  <span id="journal-class-label" className="block text-hec-small font-medium text-hec-ink">Class</span>
                  <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                    <SelectTrigger aria-labelledby="journal-class-label" className="min-h-hec-target">
                      <SelectValue placeholder="Choose a class" />
                    </SelectTrigger>
                    <SelectContent>
                      {visibleClasses.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </FilterBar>

              {selectedClassId ? (
                <>
                  <div className="flex justify-end">
                    <Button className="min-h-hec-target" onClick={() => setIsCreating(true)}>
                      <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
                      Write an entry for this class
                    </Button>
                  </div>
                  <JournalList
                    key={refreshKey}
                    classId={selectedClassId}
                    onEdit={setEditingId}
                    onView={setViewingEntry}
                  />
                  <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
                </>
              ) : (
                <EmptyState
                  kind="none"
                  title="Choose a class to read its journal"
                  body="Its entries appear here, newest first."
                />
              )}
            </>
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="private" className="space-y-6">
          <div className="flex justify-end">
            <Button className="min-h-hec-target" onClick={() => setIsCreating(true)}>
              <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
              Write a private entry
            </Button>
          </div>
          <JournalList
            key={refreshKey}
            type="personal"
            onEdit={setEditingId}
            onView={setViewingEntry}
          />
          <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
        </UnderlineTabsContent>
      </UnderlineTabs>
    </Page>
  );
}
