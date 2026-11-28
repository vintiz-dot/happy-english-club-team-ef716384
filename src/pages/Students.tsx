import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/aurelia";
import { StudentForm } from "@/components/admin/StudentForm";
import { StudentsList } from "@/components/admin/StudentsList";
import { StudentsPageFilters } from "@/components/admin/StudentsPageFilters";
import { CreateDialog } from "@/components/admin/people/CreateDialog";

/** How long the typing must pause before the list asks for its rows (the same query as before, asked once per pause). */
const SEARCH_PAUSE_MS = 300;

const Students = () => {
  const queryClient = useQueryClient();

  // What is typed shows at once; the list sees it after a pause, so a name of
  // eight letters is one read of the table, not eight.
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("name-asc");
  const [filterClass, setFilterClass] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [noDobOnly, setNoDobOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [summary, setSummary] = useState<{ shown: number; noDob: number } | undefined>(undefined);

  useEffect(() => {
    if (searchInput === searchQuery) return;
    const timer = window.setTimeout(() => setSearchQuery(searchInput), SEARCH_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery]);

  const filtered = searchInput !== "" || filterClass !== "all" || noDobOnly;
  const clearFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setFilterClass("all");
    setNoDobOnly(false);
  };

  return (
    <Layout>
      <Page variant="wide">
        <PageHeader
          title="Students"
          description="Every child on the school's books: who they are, which classes they are in, and which family they belong to."
          meta={
            summary && !filtered ? (
              <span>
                {summary.shown.toLocaleString("en-US")} {showInactive ? "inactive" : "active"}{" "}
                {summary.shown === 1 ? "student" : "students"}
              </span>
            ) : undefined
          }
          actions={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New student
            </Button>
          }
        />

        <div className="space-y-6">
          <StudentsPageFilters
            searchQuery={searchInput}
            onSearchChange={setSearchInput}
            sortBy={sortBy}
            onSortChange={setSortBy}
            filterClass={filterClass}
            onFilterClassChange={setFilterClass}
            showInactive={showInactive}
            onShowInactiveChange={setShowInactive}
            noDobOnly={noDobOnly}
            onNoDobChange={setNoDobOnly}
            noDobCount={summary?.noDob}
            resultCount={summary?.shown}
            onReset={filtered ? clearFilters : undefined}
          />
          <StudentsList
            searchQuery={searchQuery}
            sortBy={sortBy}
            filterClass={filterClass}
            showInactive={showInactive}
            noDobOnly={noDobOnly}
            onCreate={() => setCreating(true)}
            onClearFilters={clearFilters}
            onSummary={setSummary}
          />
        </div>

        <CreateDialog
          open={creating}
          onOpenChange={setCreating}
          title="New student"
          description="Add a child to the school. You can enrol them in classes now or later."
        >
          <StudentForm
            embedded
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["students-list"] });
              setCreating(false);
            }}
          />
        </CreateDialog>
      </Page>
    </Layout>
  );
};

export default Students;
