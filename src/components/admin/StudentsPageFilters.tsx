import { useEffect, useId, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FilterBar, FOCUS } from "@/components/aurelia";
import { Disclosure } from "@/components/fx/Disclosure";
import { cn } from "@/lib/utils";
import {
  DIRECTORY_CHECKBOX,
  DIRECTORY_CHECK_LABEL,
  DIRECTORY_FIELD_LABEL,
  searchingCount,
} from "@/components/admin/people/directoryStyles";

/** True from `px` wide (the `sm` breakpoint is 640), following the window as it changes. */
function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : true,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener?.("change", onChange);
    return () => list.removeEventListener?.("change", onChange);
  }, [query]);
  return matches;
}

interface StudentsPageFiltersProps {
  /** What is typed in the box right now (the page applies it to the list after a short pause). */
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: string;
  onSortChange: (value: string) => void;
  filterClass: string;
  onFilterClassChange: (value: string) => void;
  showInactive: boolean;
  onShowInactiveChange: (value: boolean) => void;
  noDobOnly: boolean;
  onNoDobChange: (value: boolean) => void;
  /** Children without a date of birth in the rows held; undefined while loading. */
  noDobCount?: number;
  /** Rows shown now; undefined while loading, so no wrong count is announced. */
  resultCount?: number;
  /** The rows on screen are being replaced: the count line says "Searching..." instead of a number. */
  searching?: boolean;
  /** Shown only when something is filtered. */
  onReset?: () => void;
}

const FIELD_LABEL = DIRECTORY_FIELD_LABEL;

export const StudentsPageFilters = ({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  filterClass,
  onFilterClassChange,
  showInactive,
  onShowInactiveChange,
  noDobOnly,
  onNoDobChange,
  noDobCount,
  resultCount,
  searching = false,
  onReset,
}: StudentsPageFiltersProps) => {
  // Round 3 (review check h): a failed read is said under the picker, never an empty list.
  const { data: classes, isError: classesError, refetch: refetchClasses, isFetching: classesFetching } = useQuery({
    queryKey: ["active-classes-filter"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  // Aurelia C1 (review R2, phone): the four filters pushed the first child about 740 px down a
  // phone. Below 640 px they fold behind one "Filters" button that says how many are on; from
  // 640 px they show in a row, as before. The controls and what they do are unchanged.
  const wide = useMinWidth(640);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const onCount =
    (sortBy !== "name-asc" ? 1 : 0) + (filterClass !== "all" ? 1 : 0) + (showInactive ? 1 : 0) + (noDobOnly ? 1 : 0);

  const controls = (
    <>
      <div className="min-w-0 space-y-2 sm:w-52">
        <label htmlFor="students-sort" className={FIELD_LABEL}>
          Sort by
        </label>
        <Select value={sortBy} onValueChange={onSortChange}>
          <SelectTrigger id="students-sort">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name-asc">Name (A-Z)</SelectItem>
            <SelectItem value="name-desc">Name (Z-A)</SelectItem>
            <SelectItem value="updated">Recently Updated</SelectItem>
            <SelectItem value="enrollment">Enrollment Date</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="min-w-0 space-y-2 sm:w-52">
        <label htmlFor="students-class" className={FIELD_LABEL}>
          Class
        </label>
        <Select value={filterClass} onValueChange={onFilterClassChange}>
          <SelectTrigger id="students-class">
            <SelectValue placeholder="All classes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Classes</SelectItem>
            {classes?.map((cls) => (
              <SelectItem key={cls.id} value={cls.id}>
                {cls.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {classesError ? (
          <p role="alert" className="text-hec-small text-hec-danger">
            The classes could not be loaded.{" "}
            <button
              type="button"
              className="inline-flex min-h-hec-target items-center font-medium text-hec-brass underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring disabled:opacity-60"
              disabled={classesFetching}
              onClick={() => { void refetchClasses(); }}
            >
              {classesFetching ? "Trying again..." : "Try again"}
            </button>
          </p>
        ) : null}
      </div>

      {/* A plain checkbox like the one beside it: the old switch's "off" was nearly invisible (review R1). */}
      <label htmlFor="show-inactive" className={DIRECTORY_CHECK_LABEL}>
        <input
          id="show-inactive"
          type="checkbox"
          checked={showInactive}
          onChange={(e) => onShowInactiveChange(e.target.checked)}
          className={DIRECTORY_CHECKBOX}
        />
        <span>Show inactive</span>
      </label>

      <label htmlFor="students-no-dob" className={DIRECTORY_CHECK_LABEL}>
        <input
          id="students-no-dob"
          type="checkbox"
          checked={noDobOnly}
          onChange={(e) => onNoDobChange(e.target.checked)}
          className={DIRECTORY_CHECKBOX}
        />
        <span className="tabular-nums">
          No date of birth{noDobCount !== undefined ? ` (${noDobCount})` : ""}
        </span>
      </label>
    </>
  );

  return (
    <FilterBar
      query={searchQuery}
      onQueryChange={onSearchChange}
      searchLabel="Search students"
      placeholder="Name, email or family"
      resultCount={searching ? 0 : resultCount}
      formatResultCount={searching ? searchingCount : undefined}
      // On a phone "Reset filters" sits beside "Filters" (C2, R5 Minor: it floated alone, centred, under them).
      onReset={wide ? onReset : undefined}
    >
      {wide ? (
        controls
      ) : (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((v) => !v)}
              className={cn(
                "inline-flex min-h-hec-target flex-wrap items-center gap-x-2 rounded-hec-md border border-hec-line-strong px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                FOCUS,
              )}
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{open ? "Hide filters" : "Filters"}</span>
              {onCount > 0 ? <span className="tabular-nums text-hec-ink-soft">({onCount} on)</span> : null}
              {/* A failed class list is said on the button too, so it is not hidden while the panel is shut. */}
              {classesError && !open ? <span className="text-hec-danger">- classes could not be loaded</span> : null}
            </button>
            {onReset ? (
              <button
                type="button"
                onClick={onReset}
                className={cn(
                  "inline-flex min-h-hec-target items-center rounded-hec-md px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                )}
              >
                Reset filters
              </button>
            ) : null}
          </div>
          {/* The ring of a focused control needs room inside the panel's clip: a 4 px pad, cancelled outside. */}
          <Disclosure id={panelId} open={open} className="-m-1" contentClassName="p-1">
            <div className="flex min-w-0 flex-col gap-3">{controls}</div>
          </Disclosure>
        </>
      )}
    </FilterBar>
  );
};
