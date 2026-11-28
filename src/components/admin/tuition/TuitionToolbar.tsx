import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ArrowUpDown,
  Filter,
  X,
  AlertCircle,
  RefreshCw
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { FilterBar, FOCUS } from "@/components/aurelia";
import { cn } from "@/lib/utils";

interface FilterChip {
  key: string;
  label: string;
  count: number;
}

interface TuitionToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  filters: FilterChip[];
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  confirmationFilter: string;
  onConfirmationFilterChange: (filter: string) => void;
  reviewQueueCount: number;
  month: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  /** Rows shown now; undefined while loading or when the read failed (nothing wrong is announced). */
  resultCount?: number;
  /** Rows before search and filters, for "N of M children". */
  totalCount?: number;
}

export function TuitionToolbar({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  filters,
  activeFilter,
  onFilterChange,
  confirmationFilter,
  onConfirmationFilterChange,
  reviewQueueCount,
  month,
  onRefresh,
  isRefreshing,
  resultCount,
  totalCount,
}: TuitionToolbarProps) {
  const navigate = useNavigate();
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const activeFilters = [
    activeFilter !== 'all' ? filters.find(f => f.key === activeFilter)?.label : null,
    confirmationFilter !== 'all' ? confirmationFilter.replace('_', ' ') : null,
  ].filter(Boolean);
  const anythingFiltered = activeFilters.length > 0 || searchQuery.trim() !== "";

  return (
    <div className="space-y-3">
      <FilterBar
        query={searchQuery}
        onQueryChange={onSearchChange}
        searchLabel="Search the bills"
        placeholder="Child's name or class"
        resultCount={resultCount}
        formatResultCount={(n) =>
          totalCount !== undefined && totalCount !== n
            ? `${n} of ${totalCount} ${totalCount === 1 ? "child" : "children"}`
            : `${n} ${n === 1 ? "child" : "children"}`
        }
        onReset={
          anythingFiltered
            ? () => {
                onSearchChange("");
                onFilterChange("all");
                onConfirmationFilterChange("all");
              }
            : undefined
        }
        resetLabel="Show every bill"
      >
        {/* Review Queue Button */}
        <Button
          variant="outline"
          onClick={() => navigate(`/admin/tuition-review?month=${month}`)}
          className="min-h-hec-target gap-2 whitespace-nowrap"
        >
          <AlertCircle className="h-4 w-4" aria-hidden />
          Review Queue
          {reviewQueueCount > 0 && (
            <Badge variant="warning" className="ml-1 tabular-nums">
              {reviewQueueCount} to review
            </Badge>
          )}
        </Button>

        {/* Refresh Button */}
        {onRefresh && (
          <Button
            variant="outline"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? "Refreshing the bills" : "Refresh the bills"}
            className="min-h-hec-target min-w-hec-target gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
            <span className="sm:sr-only">{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </Button>
        )}

        {/* Sort Dropdown */}
        <Select value={sortBy} onValueChange={onSortChange}>
          <SelectTrigger aria-label="Sort the bills" className="min-h-hec-target w-full gap-2 sm:w-[190px]">
            <ArrowUpDown className="h-4 w-4" aria-hidden />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="class">Class</SelectItem>
            <SelectItem value="balance">Owes most first</SelectItem>
            <SelectItem value="total">Total</SelectItem>
          </SelectContent>
        </Select>

        {/* Filter Popover */}
        <Popover open={isFilterOpen} onOpenChange={setIsFilterOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="min-h-hec-target gap-2">
              <Filter className="h-4 w-4" aria-hidden />
              Filter
              {activeFilters.length > 0 && (
                <Badge variant="secondary" className="ml-1 tabular-nums">
                  {activeFilters.length} on
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 max-w-[calc(100vw-2rem)]" align="end">
            <div className="space-y-4">
              <div>
                <h4 className="mb-2 text-hec-small font-medium text-hec-ink">Payment Status</h4>
                <div className="flex flex-wrap gap-2">
                  {filters.map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      aria-pressed={activeFilter === filter.key}
                      onClick={() => onFilterChange(filter.key)}
                      className={cn(
                        "inline-flex min-h-hec-target items-center gap-1 rounded-full border px-3 text-hec-caption font-medium tabular-nums transition-colors duration-hec-hover ease-hec",
                        activeFilter === filter.key
                          ? "border-hec-ink bg-hec-action text-hec-on-action"
                          : "border-hec-line bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                        FOCUS,
                      )}
                    >
                      {filter.label} ({filter.count})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-hec-small font-medium text-hec-ink">Confirmation Status</h4>
                <Select value={confirmationFilter} onValueChange={onConfirmationFilterChange}>
                  <SelectTrigger aria-label="Confirmation status" className="min-h-hec-target">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="needs_review">Needs Review</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="auto_approved">Auto Approved</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {activeFilters.length > 0 && (
                <Button
                  variant="ghost"
                  className="min-h-hec-target w-full"
                  onClick={() => {
                    onFilterChange("all");
                    onConfirmationFilterChange("all");
                  }}
                >
                  Clear All Filters
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </FilterBar>

      {/* Active Filters Pills */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterChange("all")}
              aria-label={`Remove the filter ${filters.find(f => f.key === activeFilter)?.label ?? activeFilter}`}
              className={cn("inline-flex min-h-hec-target items-center gap-1 rounded-full border border-hec-line bg-hec-sunken px-3 text-hec-caption font-medium text-hec-ink", FOCUS)}
            >
              {filters.find(f => f.key === activeFilter)?.label}
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
          {confirmationFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onConfirmationFilterChange("all")}
              aria-label={`Remove the filter ${confirmationFilter.replace('_', ' ')}`}
              className={cn("inline-flex min-h-hec-target items-center gap-1 rounded-full border border-hec-line bg-hec-sunken px-3 text-hec-caption font-medium capitalize text-hec-ink", FOCUS)}
            >
              {confirmationFilter.replace('_', ' ')}
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
