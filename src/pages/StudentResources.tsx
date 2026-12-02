import { useState, useMemo } from "react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { readingLine, useReadingCopy } from "@/lib/copy/studentReading";
import { useStudentResources, useResourceSearch, usePagination } from "@/hooks/useResources";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { EmptyState, ErrorState, FilterBar, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { ResourceRow } from "@/components/student/looking/ResourceRow";
import { useCopy } from "@/lib/copy/useCopy";
import { asksLeftChildren } from "@/components/family/childSelection";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";
import { FamilyBi } from "@/components/family/FamilyBi";
import { useChildAudience } from "@/components/student/familyAudience";

/**
 * Resources: what the teachers shared with the child's classes. Project Aurelia (STU-LOOKING): the workspace frame
 * (Page + PageHeader), a FilterBar (search with a live result line, class chips), resources as rows with a type icon
 * and the type in words, and the four states: a skeleton of rows, an EmptyState ("none" or "filtered"), an ErrorState
 * with Retry when the read fails (it used to show the empty sentence), the list. The queries are the hooks' own.
 * C9 FAM (R12-FAMILY Minor 2): the child comes through the remembered-child rule, as on Homework and the Schedule. A
 * family login with no child shown reads what is true (FamilyNoChildShown), and the `linked_user_id` lookup below never
 * runs for it: that lookup has no "studying now" test, so it opened a departed child's resources for a family reached
 * through that link even after the shell had forgotten him. The rule decides for a family; a child's own login keeps
 * the lookup, once the sign-in has said whose login it is.
 */
export default function StudentResources() {
  const { user, role, loading: authLoading } = useAuth();
  const { studentId, view } = useRememberedChildShown();
  const t = useReadingCopy();
  const { en } = useCopy();
  // C10 FAM (R13-FAMILY Minor 1): a family login reads the page as the parent: "Khôi's resources" (the menu's
  // "Resources" until the list names him), "The teachers add things here ...", both languages; never "My resources",
  // "Your teacher will add things soon" or the child's "Con thử từ khác nhé". A child's own login: as before.
  const { family, childName } = useChildAudience();
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  // Resolve studentId from the linked user if not set (a child's own login only: never for a family login, C9 FAM)
  const { data: resolvedStudentId } = useQuery({
    queryKey: ["resolve-student-id", user?.id, studentId],
    enabled: !!user && !studentId && !authLoading && !asksLeftChildren(role, false),
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id")
        .eq("linked_user_id", user!.id)
        .maybeSingle();
      return data?.id || null;
    },
  });

  const activeStudentId = studentId || resolvedStudentId;

  const { data: resources = [], isLoading, isError, refetch, isFetching } = useStudentResources(activeStudentId || undefined);

  // Get enrolled classes for filter chips
  const { data: enrolledClasses = [] } = useQuery({
    queryKey: ["student-enrolled-classes", activeStudentId],
    enabled: !!activeStudentId,
    queryFn: async () => {
      const { data } = await supabase
        .from("enrollments")
        .select("class_id, classes!inner(id, name)")
        .eq("student_id", activeStudentId!)
        .is("end_date", null);
      return (data || []).map((e: any) => ({
        id: e.classes?.id,
        name: e.classes?.name || "Class",
      })).filter((c: any) => c.id);
    },
  });

  // Class name map
  const classNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of enrolledClasses) map.set(c.id, c.name);
    return map;
  }, [enrolledClasses]);

  // Apply class filter
  const classFiltered = useMemo(() => {
    if (!classFilter) return resources;
    return resources.filter((r) => r.class_ids?.includes(classFilter));
  }, [resources, classFilter]);

  // Search
  const searched = useResourceSearch(classFiltered, query);

  // Paginate
  const { paged, totalPages, currentPage, totalItems } = usePagination(searched, page);

  const filtered = query.trim() !== "" || classFilter !== null;
  const reset = () => { setQuery(""); setClassFilter(null); setPage(1); };

  // C9 FAM: a family login with no child shown: what is true, in the parent's words (nothing of a child is read).
  if (view === "family") {
    return (
      <Layout title="Resources">
        <Page variant="reading" className={LOOK_FIT}>
          <FamilyNoChildShown page="resources" />
        </Page>
      </Layout>
    );
  }

  const chip = (selected: boolean) =>
    cn(
      "min-h-hec-target max-w-full whitespace-normal break-words rounded-full border px-4 py-2 text-hec-small font-medium transition-colors duration-hec-hover ease-hec",
      FOCUS,
      selected
        ? "border-hec-action bg-hec-action text-hec-on-action"
        : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
    );

  return (
    <Layout title="Resources">
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader
          title={
            family ? (
              childName ? (
                <FamilyBi k="childPage.res.title" vars={{ name: childName }} viClassName="font-sans" />
              ) : (
                <FamilyBi k="childPage.res.titleNoName" viClassName="font-sans" />
              )
            ) : (
              readingLine(t.en("res.title"), t.vi("res.title"), t.beneath)
            )
          }
          description={readingLine(
            t.en(totalItems === 1 ? "res.countOne" : "res.countMany", { n: totalItems }),
            t.vi(totalItems === 1 ? "res.countOne" : "res.countMany", { n: totalItems }),
            t.beneath,
          )}
        />

        <FilterBar
          query={query}
          onQueryChange={(v) => { setQuery(v); setPage(1); }}
          searchLabel={t.en("res.search")}
          placeholder={t.en("res.search")}
          resultCount={filtered && !isLoading && !isError ? totalItems : undefined}
          formatResultCount={(n) => t.en(n === 1 ? "res.countOne" : "res.countMany", { n })}
          onReset={filtered ? reset : undefined}
          resetLabel={en("lk.res.clear")}
        >
          {enrolledClasses.length > 1 && (
            <div role="group" aria-label="Class" className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={!classFilter}
                onClick={() => { setClassFilter(null); setPage(1); }}
                className={chip(!classFilter)}
              >
                {readingLine(t.en("res.all"), t.vi("res.all"), t.beneath)}
              </button>
              {enrolledClasses.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={classFilter === c.id}
                  onClick={() => { setClassFilter(c.id); setPage(1); }}
                  className={chip(classFilter === c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </FilterBar>

        {isLoading || (view === "wait" && !activeStudentId) ? (
          <SkeletonRows rows={5} figure label={en("lk.loading")} />
        ) : isError ? (
          <ErrorState
            title={family ? <FamilyBi k="childPage.res.errorTitle" viClassName="font-sans text-hec-small" /> : <LkText k="lk.res.errorTitle" />}
            body={<LkText k="lk.loadFailedBody" />}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : paged.length === 0 ? (
          resources.length === 0 ? (
            <EmptyState
              kind="none"
              title={
                family
                  ? <FamilyBi k="childPage.res.emptyNone" viClassName="font-sans text-hec-small" />
                  : readingLine(t.en("res.emptyNone"), t.vi("res.emptyNone"), t.beneath)
              }
            />
          ) : (
            <EmptyState
              kind="filtered"
              title={
                family
                  ? <FamilyBi k="childPage.res.emptyNoMatch" viClassName="font-sans text-hec-small" />
                  : readingLine(t.en("res.emptyNoMatch"), t.vi("res.emptyNoMatch"), t.beneath)
              }
              body={<LkText k="lk.res.noMatchBody" />}
              action={
                <Button variant="outline" className="min-h-hec-target" onClick={reset}>
                  <LkText k="lk.res.clear" />
                </Button>
              }
            />
          )
        ) : (
          <ul className="divide-y divide-hec-line border-y border-hec-line">
            {paged.map((resource) => (
              <ResourceRow key={resource.id} resource={resource} classNameMap={classNameMap} />
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="lg"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="min-h-hec-target gap-2 px-6"
            >
              <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
              {readingLine(t.en("res.back"), t.vi("res.back"), t.beneath)}
            </Button>
            <span className="rounded-hec-sm bg-hec-sunken px-3 py-2 text-hec-small font-medium tabular-nums text-hec-ink-soft">
              {currentPage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="lg"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-hec-target gap-2 px-6"
            >
              {readingLine(t.en("res.next"), t.vi("res.next"), t.beneath)}
              <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </Button>
          </nav>
        )}
      </Page>
    </Layout>
  );
}
