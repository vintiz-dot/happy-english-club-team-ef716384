import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, ChevronDown, AlertTriangle, Timer, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { type ClassColor } from "@/lib/classColors";
import { STATUS_META_IVORY, type StatusKey } from "./lib/calendarStatus";

/** The `FOCUS` ring of docs/DESIGN_SYSTEM.md s.15. */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export interface CalendarFilterValue {
  classes: string[];
  teachers: string[];
  statuses: StatusKey[];
  actionableOnly: boolean;
  /** Only sessions whose length disagrees with their class setting. */
  varianceOnly: boolean;
}

export const EMPTY_FILTERS: CalendarFilterValue = {
  classes: [],
  teachers: [],
  statuses: [],
  actionableOnly: false,
  varianceOnly: false,
};

export const hasActiveFilters = (v: CalendarFilterValue) =>
  v.classes.length > 0 ||
  v.teachers.length > 0 ||
  v.statuses.length > 0 ||
  v.actionableOnly ||
  v.varianceOnly;

export interface ClassOption {
  name: string;
  /** Stable key the colour is derived from (the class id). */
  colorKey: string;
}

function MultiSelect({
  label,
  options,
  selected,
  onChange,
  swatches,
  colorFor,
  dots,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  /** Optional colour key per option, shown as a dot. */
  swatches?: Record<string, string>;
  colorFor?: (key: string) => ClassColor;
  /** Optional dot class per option (the state list: each state's own dot, as its chip draws it). */
  dots?: Record<string, string>;
}) {
  if (options.length === 0) return null;

  const toggle = (option: string) =>
    onChange(
      selected.includes(option)
        ? selected.filter((o) => o !== option)
        : [...selected, option],
    );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={
            cn("gap-2", selected.length > 0 && "border-hec-brass bg-hec-sunken")
          }
        >
          {label}
          {selected.length > 0 && (
            <span className="rounded-full border border-hec-brass/40 px-2 text-hec-caption font-medium tabular-nums text-hec-brass">
              {selected.length}
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-hec-ink-soft" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-72 max-w-[calc(100vw-2rem)] p-2">
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {options.map((option) => (
            <label
              key={option}
              className="flex min-h-hec-target cursor-pointer items-start gap-3 rounded-hec-sm px-2 py-3 text-hec-small text-hec-ink hover:bg-hec-sunken"
            >
              <Checkbox
                checked={selected.includes(option)}
                onCheckedChange={() => toggle(option)}
                className="mt-0.5"
              />
              {swatches?.[option] && colorFor && (
                <span
                  aria-hidden
                  className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", colorFor(swatches[option]).rail)}
                />
              )}
              {dots?.[option] && (
                <span aria-hidden className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", dots[option])} />
              )}
              <span className="min-w-0 flex-1 whitespace-normal break-words hyphens-none">{option}</span>
            </label>
          ))}
        </div>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className={cn("mt-1 flex min-h-hec-target w-full items-center rounded-hec-sm px-2 text-left text-hec-small text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink", FOCUS)}
          >
            Clear
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

interface CalendarFiltersProps {
  classes: ClassOption[];
  teachers: string[];
  statuses: StatusKey[];
  value: CalendarFilterValue;
  onChange: (next: CalendarFilterValue) => void;
  actionableCount: number;
  /** Sessions whose length disagrees with their class setting. */
  varianceCount: number;
  colorFor: (key: string) => ClassColor;
  /**
   * The "N registers not marked" control. Default true. A page that already counts the registers
   * waiting (the teacher's attendance page and its queue) passes false, so the count is said once
   * (Aurelia R4-TEACHER-DAILY Minor 5).
   */
  showRegisterChip?: boolean;
  /**
   * Which controls to draw (C3, R6 Major S1). "all" (default): as before. A folded calendar (a phone, or a page
   * about one class) draws "alerts" in the open, the register and wrong-length chips, and only when they have
   * something to say, and "choices" (Class, Teacher, the states, Clear) behind its "Filters" button.
   */
  part?: "all" | "alerts" | "choices";
  /** A page about one class: no Class or Teacher filter (they could only offer that one class and its teacher). */
  fixedClass?: boolean;
  /** The "N wrong length" chip. Default true; a teacher's class page leaves it out (the lesson's own timer says it). */
  showVarianceChip?: boolean;
}

/**
 * The state chips to draw (C4, R7-ADMIN Minor: "1 register not marked" and "● Register not marked" sat side by
 * side, two controls for one idea). While the register chip is on screen it is the control for that state, so the
 * state chip of the same name is left out, unless that state filter is on (it keeps its chip so it can be undone).
 */
export function stateChipsShown({
  statuses,
  value,
  actionableCount,
  showRegisterChip = true,
}: Pick<CalendarFiltersProps, "statuses" | "value" | "actionableCount"> & { showRegisterChip?: boolean }): StatusKey[] {
  const registerChipOnScreen = (showRegisterChip && actionableCount > 0) || value.actionableOnly;
  if (!registerChipOnScreen) return statuses;
  return statuses.filter((key) => key !== "needsAttention" || value.statuses.includes(key));
}

/** True when `part` of the filters would draw anything (so a folded calendar does not leave an empty row). */
export function filtersHaveContent({
  part = "all",
  classes,
  teachers,
  statuses,
  value,
  actionableCount,
  varianceCount,
  showRegisterChip = true,
  fixedClass = false,
  showVarianceChip = true,
}: Partial<CalendarFiltersProps> &
  Pick<CalendarFiltersProps, "classes" | "teachers" | "statuses" | "value" | "actionableCount" | "varianceCount">): boolean {
  const alerts =
    part !== "choices" &&
    ((showRegisterChip && (part === "all" || actionableCount > 0)) ||
      value.actionableOnly ||
      (showVarianceChip && varianceCount > 0) ||
      value.varianceOnly);
  const choices =
    part !== "alerts" &&
    ((!fixedClass && (classes.length > 0 || teachers.length > 0)) ||
      (statuses.length > 1 && stateChipsShown({ statuses, value, actionableCount, showRegisterChip }).length > 0) ||
      (part === "all" ? hasActiveFilters(value) : choiceFiltersOn(value)));
  return alerts || choices;
}

/** A class, teacher or state filter is on (the folded "Filters" panel's own; the two chips are drawn in the open). */
export function choiceFiltersOn(value: CalendarFilterValue): boolean {
  return value.classes.length > 0 || value.teachers.length > 0 || value.statuses.length > 0;
}

export default function CalendarFilters({
  classes,
  teachers,
  statuses,
  value,
  onChange,
  actionableCount,
  varianceCount,
  colorFor,
  showRegisterChip = true,
  part = "all",
  fixedClass = false,
  showVarianceChip = true,
}: CalendarFiltersProps) {
  const classNames = classes.map((c) => c.name);
  const classSwatches = Object.fromEntries(classes.map((c) => [c.name, c.colorKey]));
  const toggleStatus = (key: StatusKey) =>
    onChange({
      ...value,
      statuses: value.statuses.includes(key)
        ? value.statuses.filter((s) => s !== key)
        : [...value.statuses, key],
    });
  const alertsPart = part !== "choices";
  const choicesPart = part !== "alerts";
  // Drawn in the open (folded mode), the register chip speaks only when a register waits or its filter is on:
  // "No register waiting", a disabled button, is a quiet fact the full row keeps and the folded row leaves out.
  // A filter that is ON always shows its chip (pressed), even where the page leaves the chip out, so nothing hides
  // lessons without a control to say so and undo it (an old ?todo=1 / ?len=1 link on a class page).
  const registerShown =
    alertsPart && ((showRegisterChip && (part === "all" || actionableCount > 0)) || value.actionableOnly);
  const varianceShown = alertsPart && ((showVarianceChip && varianceCount > 0) || value.varianceOnly);
  const clearShown = choicesPart && (part === "all" ? hasActiveFilters(value) : choiceFiltersOn(value));
  const stateChips = stateChipsShown({ statuses, value, actionableCount, showRegisterChip });
  if (
    !filtersHaveContent({
      part,
      classes,
      teachers,
      statuses,
      value,
      actionableCount,
      varianceCount,
      showRegisterChip,
      fixedClass,
      showVarianceChip,
    })
  ) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* The one state that needs acting on gets a dedicated control, not a
          legend entry. If nothing is outstanding it stays quiet. */}
      {/* The label stays on `text-foreground` and the colour is carried by the
          icon, border and a solid count pill.
          `text-warning-foreground` is the colour meant to sit ON solid amber —
          used over a 10% tint it rendered white-on-white and the button looked
          empty. Only the pill pairs warning with warning-foreground, which is
          the combination those two tokens are actually defined for. */}
      {/* The teacher day's words for the same state ("Register not marked"; "No register is waiting"). */}
      {registerShown ? (
      <Button
        variant={value.actionableOnly ? "default" : "outline"}
        size="sm"
        onClick={() => onChange({ ...value, actionableOnly: !value.actionableOnly })}
        disabled={actionableCount === 0 && !value.actionableOnly}
        aria-pressed={value.actionableOnly}
        className={
          cn(
            "gap-2",
            actionableCount > 0 && !value.actionableOnly && "border-hec-warn/30 bg-hec-warn-tint text-hec-ink hover:bg-hec-warn-tint/80",
            // C5 (R8-ADMIN Major S3): "No register waiting", a quiet fact on a disabled button, is said from 1280 px; below
            // it the row keeps its room for the filters (a folded calendar already leaves it out).
            part === "all" && actionableCount === 0 && !value.actionableOnly && "max-xl:hidden",
          )}
      >
        <AlertTriangle
          aria-hidden
          className={
            cn("h-4 w-4", actionableCount > 0 && !value.actionableOnly && "text-hec-warn")}
        />
        {actionableCount > 0 ? (
          <>
            <span
              className={
                cn("rounded-full px-2 text-hec-caption font-semibold tabular-nums", value.actionableOnly ? "bg-hec-on-action/20" : "bg-hec-warn text-hec-warn-tint")}
            >
              {actionableCount}
            </span>
            {actionableCount === 1 ? "register not marked" : "registers not marked"}
          </>
        ) : (
          "No register waiting"
        )}
      </Button>
      ) : null}

      {/* Duration mismatches are a money problem, not a cosmetic one: pay is
          hourly, so a session running longer than its class is configured for
          is an overpayment. Surfaced next to attendance for the same reason. */}
      {varianceShown && (
        <Button
          variant={value.varianceOnly ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ ...value, varianceOnly: !value.varianceOnly })}
          aria-pressed={value.varianceOnly}
          className={
            cn("gap-2", !value.varianceOnly && "border-hec-warn/30 bg-hec-warn-tint text-hec-ink hover:bg-hec-warn-tint/80")
          }
        >
          <Timer className={cn("h-4 w-4", !value.varianceOnly && "text-hec-warn")} />
          <span
            className={
              cn("rounded-full px-2 text-hec-caption font-semibold tabular-nums", value.varianceOnly ? "bg-hec-on-action/20" : "bg-hec-warn text-hec-warn-tint")}
          >
            {varianceCount}
          </span>
          wrong length
        </Button>
      )}

      {choicesPart && !fixedClass ? (
        <>
          <MultiSelect
            label="Class"
            options={classNames}
            selected={value.classes}
            onChange={(classes) => onChange({ ...value, classes })}
            swatches={classSwatches}
            colorFor={colorFor}
          />
          <MultiSelect
            label="Teacher"
            options={teachers}
            selected={value.teachers}
            onChange={(teachers) => onChange({ ...value, teachers })}
          />
        </>
      ) : null}

      {/* Only statuses actually present in the visible range, so this is a
          working filter rather than a six-item legend that never changes. */}
      {/* Offered when the period holds more than one state (a working filter); the register's own state is left to
          the register chip, so this may draw a single chip (filter to "Held" alone, say). */}
      {/* C5 (R8-ADMIN Major S3): below 1280 px the states are one "State" list beside Class and Teacher, so the filters
          are one row at 1024 (the chips took a second row there, above the lessons); from 1280 they are chips, as
          before. A folded calendar keeps its chips in its own panel. */}
      {part === "all" && statuses.length > 1 && stateChips.length > 0 ? (
        <div className="xl:hidden">
          <MultiSelect
            label="State"
            options={stateChips.map((key) => STATUS_META_IVORY[key].label)}
            selected={value.statuses.filter((key) => stateChips.includes(key)).map((key) => STATUS_META_IVORY[key].label)}
            onChange={(labels) =>
              onChange({
                ...value,
                // A state filter on for a state this period does not show stays on, as its chip would leave it.
                statuses: [
                  ...value.statuses.filter((key) => !stateChips.includes(key)),
                  ...stateChips.filter((key) => labels.includes(STATUS_META_IVORY[key].label)),
                ],
              })
            }
            dots={Object.fromEntries(stateChips.map((key) => [STATUS_META_IVORY[key].label, STATUS_META_IVORY[key].dot]))}
          />
        </div>
      ) : null}
      {choicesPart && statuses.length > 1 && stateChips.length > 0 && (
        <div className={cn("flex flex-wrap items-center gap-2", part === "all" && "max-xl:hidden")}>
          {stateChips.map((key) => {
            const meta = STATUS_META_IVORY[key];
            const active = value.statuses.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleStatus(key)}
                aria-pressed={active}
                className={cn(
                  "flex min-h-hec-target items-center gap-2 rounded-hec-md border px-3 text-hec-caption font-medium transition-colors duration-hec-1 ease-hec",
                  FOCUS,
                  active
                    ? "border-hec-brass bg-hec-sunken text-hec-ink"
                    : "border-hec-line-strong text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink",
                )}
              >
                <span className={cn("h-2.5 w-2.5 rounded-full", meta.dot)} />
                {meta.label}
                {active && <Check className="h-4 w-4" />}
              </button>
            );
          })}
        </div>
      )}

      {clearShown && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange(EMPTY_FILTERS)}
          className="gap-2 text-hec-ink-soft"
        >
          <X className="h-4 w-4" />
          Clear
        </Button>
      )}
    </div>
  );
}
