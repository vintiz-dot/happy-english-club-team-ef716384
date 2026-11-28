import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FilterBar } from "@/components/aurelia";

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
  /** Shown only when something is filtered. */
  onReset?: () => void;
}

const FIELD_LABEL = "block text-hec-small font-medium text-hec-ink";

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
  onReset,
}: StudentsPageFiltersProps) => {
  const { data: classes } = useQuery({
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
      resultCount={resultCount}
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
      </div>

      <div className="flex min-h-hec-target items-center gap-2">
        <Switch id="show-inactive" checked={showInactive} onCheckedChange={onShowInactiveChange} />
        <label htmlFor="show-inactive" className="cursor-pointer text-hec-small font-medium text-hec-ink">
          Show inactive
        </label>
      </div>

      <label
        htmlFor="students-no-dob"
        className="inline-flex min-h-hec-target cursor-pointer items-center gap-2 text-hec-small text-hec-ink"
      >
        <input
          id="students-no-dob"
          type="checkbox"
          checked={noDobOnly}
          onChange={(e) => onNoDobChange(e.target.checked)}
          className="h-5 w-5 rounded-hec-sm border-hec-line-strong accent-hec-ink"
        />
        <span className="tabular-nums">
          No date of birth{noDobCount !== undefined ? ` (${noDobCount})` : ""}
        </span>
      </label>
    </FilterBar>
  );
};
