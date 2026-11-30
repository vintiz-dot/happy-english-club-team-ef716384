import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/aurelia";
import { StudentForm } from "@/components/admin/StudentForm";
import { StudentsList, studentsSummaryKey, type StudentsSummary } from "@/components/admin/StudentsList";
import { StudentsPageFilters } from "@/components/admin/StudentsPageFilters";
import { CreateDialog } from "@/components/admin/people/CreateDialog";
import { useDirectoryParams, useSearchText } from "@/components/admin/people/useDirectoryParams";

/** How long the typing must pause before the list asks for its rows (the same query as before, asked once per pause). */
const SEARCH_PAUSE_MS = 300;

/** The list's sort orders; anything else in the address reads as the default. */
const SORTS = ["name-asc", "name-desc", "updated", "enrollment"];

const Students = () => {
  const queryClient = useQueryClient();

  // Aurelia C1: every filter lives in the address (`?sort=&class=&inactive=1&nodob=1`), so the way back from a
  // child's profile, a refresh or a shared link shows this same list. No parameter is the plain list, as before.
  // C2 (QA-ENGINEERING-2 Minor 7): the typed search is a child's name, so it is kept out of the address, in this
  // tab's memory of the list (it comes back with Back, a reload and the profile's "Back to students (filtered)").
  const [params, update] = useDirectoryParams();
  // What is typed shows at once; the list sees it after a pause, so a name of
  // eight letters is one read of the table, not eight.
  const search = useSearchText("q", SEARCH_PAUSE_MS, "students");
  const searchInput = search.text;
  const searchQuery = search.asked;
  const sortParam = params.get("sort");
  const sortBy = sortParam !== null && SORTS.includes(sortParam) ? sortParam : "name-asc";
  const filterClass = params.get("class") || "all";
  const showInactive = params.get("inactive") === "1";
  const noDobOnly = params.get("nodob") === "1";
  const [creating, setCreating] = useState(false);
  const [summary, setSummary] = useState<StudentsSummary | undefined>(undefined);

  const filtered = searchInput !== "" || filterClass !== "all" || noDobOnly;
  // Ruling 1 (Aurelia ADM r2): typed text not asked for yet, or rows on screen
  // that answer an older search or filter. Then no count is shown or spoken:
  // the line says "Searching..." until the read for what is asked now answers.
  const pending = search.pending;
  const askedKey = studentsSummaryKey(searchQuery, sortBy, filterClass, showInactive, noDobOnly);
  const searching = pending || summary?.stale === true || (summary !== undefined && summary.forKey !== askedKey);
  const current = summary && !searching ? summary : undefined;
  // Search, class and "no date of birth" are cleared in one write (sort and "Show inactive" stay, as before).
  const clearFilters = () => search.clear({ class: null, nodob: null });

  return (
    <Layout>
      <Page variant="wide">
        <PageHeader
          title="Students"
          description="Every child on the school's books: who they are, which classes they are in, and which family they belong to."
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
            onSearchChange={search.setText}
            sortBy={sortBy}
            onSortChange={(value) => update({ sort: value === "name-asc" ? null : value })}
            filterClass={filterClass}
            onFilterClassChange={(value) => update({ class: value === "all" ? null : value })}
            showInactive={showInactive}
            onShowInactiveChange={(value) => update({ inactive: value ? "1" : null })}
            noDobOnly={noDobOnly}
            onNoDobChange={(value) => update({ nodob: value ? "1" : null })}
            noDobCount={current?.noDob}
            resultCount={current?.shown}
            searching={searching}
            onReset={filtered ? clearFilters : undefined}
          />
          <StudentsList
            searchQuery={searchQuery}
            sortBy={sortBy}
            filterClass={filterClass}
            showInactive={showInactive}
            noDobOnly={noDobOnly}
            pending={pending}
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
