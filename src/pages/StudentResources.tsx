import { lazy, Suspense, useState, useMemo } from "react";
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
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { useChildAudience } from "@/components/student/familyAudience";
import { classBook } from "@/lib/lessonDecks/views";

// Every lesson's slides (student copy) for the child's classes: lazy, the decks are large (LessonSlidesShelf.tsx).
const LessonSlidesShelf = lazy(() => import("@/components/student/lessonSlides/LessonSlidesShelf"));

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
 * C11 FAM (R14-FAMILY Minors 1, 3): for a family login, with nothing shared the page says so once (no "0 things to
 * explore" over a search box that can find nothing; the empty state is a title and one sentence, not a two-sentence
 * title with the primitive's English default under it), and the search, its count, its reset, the class filter's name
 * and Try again are in both languages. A child's own login: as before.
 */
export default function StudentResources() {
  const { user, role, loading: authLoading } = useAuth();
  const { studentId, view } = useRememberedChildShown();
  const t = useReadingCopy();
  const { en, vi } = useCopy();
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
        .select("class_id, classes!inner(id, name, curriculum)")
        .eq("student_id", activeStudentId!)
        .is("end_date", null);
      return (data || []).map((e: any) => ({
        id: e.classes?.id,
        name: e.classes?.name || "Class",
        curriculum: (e.classes?.curriculum as string | null) ?? null,
      })).filter((c: any) => c.id) as { id: string; name: string; curriculum: string | null }[];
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
  // C11 FAM (R14 Minor 3): a parent is told once that nothing is shared: no count of 0 and nothing to search or filter
  // while the list holds nothing (loading, failed or empty: the state below says which)
  // Classes whose course book has lesson slides: the shelf above the list shows them, so an empty teacher list is not
  // "nothing shared" and has nothing to search.
  const hasSlides = enrolledClasses.some((c) => classBook(c.curriculum) !== null);
  const parentNothing = family && resources.length === 0;
  const listHidden = hasSlides && !isLoading && !isError && resources.length === 0;
  const both = (enText: string, viText: string) => `${viText} · ${enText}`;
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
          description={
            parentNothing
              ? undefined
              : listHidden
              ? undefined
              : readingLine(
                  t.en(totalItems === 1 ? "res.countOne" : "res.countMany", { n: totalItems }),
                  t.vi(totalItems === 1 ? "res.countOne" : "res.countMany", { n: totalItems }),
                  t.beneath,
                  undefined,
                  family,
                )
          }
        />

        {activeStudentId && hasSlides && (
          <Suspense fallback={<SkeletonRows rows={3} label={en("lk.loading")} />}>
            <LessonSlidesShelf studentId={activeStudentId} classes={enrolledClasses} beneath={family || t.beneath} viFirst={family} />
          </Suspense>
        )}

        {!listHidden && (hasSlides ? (
          <h2 className="font-display text-xl font-semibold text-hec-ink">
            {readingLine("More from your teachers", "Tài liệu khác từ thầy cô", family || t.beneath, undefined, family)}
          </h2>
        ) : null)}

        {!listHidden && <FilterBar
          hidden={parentNothing}
          query={query}
          onQueryChange={(v) => { setQuery(v); setPage(1); }}
          searchLabel={family ? both(t.en("res.search"), t.vi("res.search")) : t.en("res.search")}
          placeholder={family ? undefined : t.en("res.search")}
          resultCount={filtered && !isLoading && !isError ? totalItems : undefined}
          formatResultCount={(n) =>
            family
              ? both(t.en(n === 1 ? "res.countOne" : "res.countMany", { n }), t.vi(n === 1 ? "res.countOne" : "res.countMany", { n }))
              : t.en(n === 1 ? "res.countOne" : "res.countMany", { n })
          }
          onReset={filtered ? reset : undefined}
          resetLabel={family ? both(en("lk.res.clear"), vi("lk.res.clear")) : en("lk.res.clear")}
          {...(family ? { clearLabel: both(en("lk.res.clear"), vi("lk.res.clear")) } : {})}
        >
          {enrolledClasses.length > 1 && (
            <div role="group" aria-label={family ? biText("childPage.res.classes") : "Class"} className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={!classFilter}
                onClick={() => { setClassFilter(null); setPage(1); }}
                className={chip(!classFilter)}
              >
                {readingLine(t.en("res.all"), t.vi("res.all"), t.beneath, undefined, family)}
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
        </FilterBar>}

        {listHidden ? null : isLoading || (view === "wait" && !activeStudentId) ? (
          <SkeletonRows rows={5} figure label={en("lk.loading")} />
        ) : isError ? (
          <ErrorState
            title={family ? <FamilyBi k="childPage.res.errorTitle" viClassName="font-sans text-hec-small" /> : <LkText k="lk.res.errorTitle" />}
            body={<LkText k="lk.loadFailedBody" />}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
            {...(family ? { retryLabel: biText("home.retry"), retryingLabel: biText("home.retrying") } : {})}
          />
        ) : paged.length === 0 ? (
          resources.length === 0 ? (
            family ? (
              <EmptyState
                kind="none"
                title={<FamilyBi k="childPage.res.emptyNoneTitle" viClassName="font-sans text-hec-small" />}
                body={<FamilyBi k="childPage.res.emptyNoneBody" viClassName="text-hec-caption" />}
              />
            ) : (
              <EmptyState kind="none" title={readingLine(t.en("res.emptyNone"), t.vi("res.emptyNone"), t.beneath)} />
            )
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
              {readingLine(t.en("res.back"), t.vi("res.back"), t.beneath, undefined, family)}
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
              {readingLine(t.en("res.next"), t.vi("res.next"), t.beneath, undefined, family)}
              <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </Button>
          </nav>
        )}
      </Page>
    </Layout>
  );
}
