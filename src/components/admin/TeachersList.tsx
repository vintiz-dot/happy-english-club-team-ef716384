import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "react-router-dom";
import { describeRate } from "@/lib/payRate";
import { flushSync } from "react-dom";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { profileHref } from "@/components/admin/profile/returnPath";
import {
  applyParams,
  searchString,
  useDirectoryParams,
  useSearchText,
} from "@/components/admin/people/useDirectoryParams";
import {
  DIRECTORY_CHECKBOX,
  DIRECTORY_CHECK_LABEL,
  DIRECTORY_NAME_LINK,
} from "@/components/admin/people/directoryStyles";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  RowItem,
  RowList,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface TeachersListProps {
  /** The page's "New teacher" action, offered when there are no teachers at all. */
  onCreate?: () => void;
}

export function TeachersList({ onCreate }: TeachersListProps) {
  // Carry: the pressed row's name travels to the profile heading. Only that row holds the name.
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState<string | null>(null);
  // Archiving used to be a one-way trip. This list filtered is_active and is
  // the only screen in the app that links to /teachers/:id, so the moment a
  // teacher was switched off they could not be opened again - not to correct
  // anything, and not to put them back. That dead end is why a Delete button
  // looked like the only way to tidy up the list.
  // Aurelia C1: "Show archived" and the search live in the address (`?archived=1&q=`),
  // so the way back from a teacher's profile shows this same list.
  const [params, update] = useDirectoryParams();
  const showArchived = params.get("archived") === "1";
  const setShowArchived = (next: boolean) => update({ archived: next ? "1" : null });
  // A search over the rows already held: nothing is fetched for it. It filters at once;
  // the address follows after a short pause.
  const search = useSearchText("q", 250);
  const query = search.text;
  const setQuery = search.setText;
  // A row's link carries the list as it is on screen now (search and filter), when it is filtered.
  const location = useLocation();
  const listSearch = searchString(
    applyParams(location.search, { q: query.trim() !== "" ? query : null, archived: showArchived ? "1" : null }),
  );
  const hrefOf = (id: string) => profileHref("teachers", id, listSearch);

  const { data: teachers, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["teachers", showArchived],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("*")
        .eq("is_active", !showArchived)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  // Fetched separately from the list so the count on the toggle is right even
  // while the other view is showing.
  const { data: archivedCount = 0 } = useQuery({
    queryKey: ["teachers-archived-count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("teachers")
        .select("id", { count: "exact", head: true })
        .eq("is_active", false);
      return count ?? 0;
    },
  });

  const needle = query.trim().toLowerCase();
  const shown = (teachers ?? []).filter(
    (t) =>
      needle === "" ||
      t.full_name?.toLowerCase().includes(needle) ||
      t.email?.toLowerCase().includes(needle) ||
      t.phone?.toLowerCase().includes(needle),
  );

  const open = (e: React.MouseEvent, id: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    flushSync(() => setCarrying(id));
    carryNavigate(hrefOf(id));
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={5} figure={false} label="Loading teachers" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="The teacher list could not be loaded"
        body="Nothing has been changed. Check the connection and try again."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (shown.length === 0) {
    body =
      needle !== "" ? (
        <EmptyState
          kind="filtered"
          title="No teacher matches"
          action={
            <Button variant="outline" onClick={() => search.clear()}>
              Clear filters
            </Button>
          }
        />
      ) : showArchived ? (
        <EmptyState kind="none" title="Nobody has been archived" />
      ) : (
        <EmptyState
          kind="none"
          title="No teachers yet"
          body="Add the first teacher to start building the timetable."
          action={onCreate ? <Button onClick={onCreate}>New teacher</Button> : undefined}
        />
      );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption={showArchived ? "Archived teachers" : "Teachers on the staff"}>
            <Thead>
              <tr>
                <Th>Teacher</Th>
                <Th>Phone</Th>
                <Th>Pay rate</Th>
                {/* Round 3 (review finding 11): each list holds one state (staff or archived), so the
                    word is shown only on the archived list, where it is the exception. */}
                {showArchived ? <Th>Status</Th> : null}
              </tr>
            </Thead>
            <Tbody>
              {shown.map((teacher) => (
                <Tr key={teacher.id}>
                  <Td>
                    <Link
                      to={hrefOf(teacher.id)}
                      onClick={(e) => open(e, teacher.id)}
                      style={carrying === teacher.id ? { viewTransitionName: carry(`teacher-${teacher.id}`) } : undefined}
                      className={DIRECTORY_NAME_LINK}
                    >
                      {teacher.full_name}
                    </Link>
                    {teacher.email ? <p className="break-all text-hec-ink-soft">{teacher.email}</p> : null}
                  </Td>
                  <Td className="tabular-nums">{teacher.phone || <span className="text-hec-ink-soft">No phone</span>}</Td>
                  <Td className="tabular-nums">{describeRate(teacher)}</Td>
                  {showArchived ? (
                    <Td>
                      <StatusBadge tone={teacher.is_active ? "success" : "neutral"}>
                        {teacher.is_active ? "Active" : "Archived"}
                      </StatusBadge>
                    </Td>
                  ) : null}
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label={showArchived ? "Archived teachers" : "Teachers on the staff"}>
          {shown.map((teacher) => (
            <RowItem
              key={teacher.id}
              to={hrefOf(teacher.id)}
              title={teacher.full_name}
              description={teacher.email}
              trailing={
                !teacher.is_active ? <StatusBadge tone="neutral">Archived</StatusBadge> : undefined
              }
              fields={[
                { label: "Phone", value: teacher.phone || "No phone", numeric: true },
                { label: "Pay rate", value: describeRate(teacher) },
              ]}
            />
          ))}
        </RowList>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <FilterBar
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search teachers"
        placeholder="Name, email or phone"
        resultCount={isLoading || isError ? undefined : shown.length}
        onReset={query !== "" ? () => search.clear() : undefined}
      >
        <label htmlFor="teachers-show-archived" className={DIRECTORY_CHECK_LABEL}>
          <input
            id="teachers-show-archived"
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className={DIRECTORY_CHECKBOX}
          />
          <span className="tabular-nums">Show archived ({archivedCount})</span>
        </label>
      </FilterBar>
      {body}
    </div>
  );
}
