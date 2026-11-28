/**
 * The few classes every people / class directory shares, so the four lists
 * read as one system (Aurelia ADM r2, ruling 5 and the craft pass).
 */

/** A row's name: the link to its profile. Wraps, never cut. */
export const DIRECTORY_NAME_LINK =
  "whitespace-normal break-words font-medium text-hec-ink underline-offset-4 [hyphens:none] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/**
 * The actions cell: top-aligned like every other cell, with less padding so a
 * 44 px button's label sits on the first line of the row instead of below it.
 */
export const DIRECTORY_ACTIONS_CELL = "w-px whitespace-nowrap py-1.5 align-top";

/** The label above a filter control in a directory's FilterBar. */
export const DIRECTORY_FIELD_LABEL = "block text-hec-small font-medium text-hec-ink";

/** A filter checkbox in a directory's FilterBar ("Show inactive", "Show archived"). */
export const DIRECTORY_CHECK_LABEL =
  "inline-flex min-h-hec-target cursor-pointer items-center gap-2 text-hec-small font-medium text-hec-ink";
export const DIRECTORY_CHECKBOX = "h-5 w-5 rounded-hec-sm border-hec-line-strong accent-hec-ink";

/** "Searching..." in place of the count while the rows on screen are being replaced. */
export const searchingCount = () => "Searching...";
