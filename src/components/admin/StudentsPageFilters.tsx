import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FilterBar } from "@/components/aurelia";
import {
  DIRECTORY_CHECKBOX,
  DIRECTORY_CHECK_LABEL,
  DIRECTORY_FIELD_LABEL,
  searchingCount,
} from "@/components/admin/people/directoryStyles";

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

  return (
    <FilterBar
      query={searchQuery}
      onQueryChange={onSearchChange}
      searchLabel="Search students"
      placeholder="Name, email or family"
      resultCount={searching ? 0 : resultCount}
      formatResultCount={searching ? searchingCount : undefined}
      onReset={onReset}
    >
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
    </FilterBar>
  );
};
