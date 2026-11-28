import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";

interface FilterChip {
  key: string;
  label: string;
  count: number;
}

interface TuitionPageFiltersProps {
  filters: FilterChip[];
  activeFilter: string;
  onFilterChange: (key: string) => void;
}

/**
 * The bill-state filter as a row of toggle chips (the parent keeps the value,
 * on /tuition in `?filter=`). Each chip is a real button: 44 px, focus ring,
 * `aria-pressed`, the count in words beside the label.
 */
export const TuitionPageFilters = ({
  filters,
  activeFilter,
  onFilterChange,
}: TuitionPageFiltersProps) => {
  return (
    <div role="group" aria-label="Filter the bills by state" className="flex flex-wrap gap-2 border-b border-hec-line pb-3">
      {filters.map((filter) => {
        const on = activeFilter === filter.key;
        return (
          <button
            key={filter.key}
            type="button"
            aria-pressed={on}
            onClick={() => onFilterChange(filter.key)}
            className={cn(
              "inline-flex min-h-hec-target items-center gap-1 rounded-full border px-3 text-hec-caption font-medium tabular-nums transition-colors duration-hec-hover ease-hec",
              on ? "border-hec-ink bg-hec-action text-hec-on-action" : "border-hec-line bg-hec-raised text-hec-ink hover:bg-hec-sunken",
              FOCUS,
            )}
          >
            {filter.label} ({filter.count})
          </button>
        );
      })}
    </div>
  );
};
