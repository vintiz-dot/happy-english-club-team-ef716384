/**
 * Table parts: a thin shell over src/components/ui/table, not a data grid.
 * No sorting, paging or selection logic lives here: the screen owns its rows
 * and passes the state in (`sort`, `selected`).
 *
 * Below `sm` a table is not scrolled sideways: render a `RowList` instead
 * (label above value). The usual pair:
 *
 *   <div className="hidden sm:block"><Table>...</Table></div>
 *   <RowList className="sm:hidden">...</RowList>
 */
import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { TableBody, TableCell, TableHead } from "@/components/ui/table";
import { FOCUS, NAME } from "./shared";

// ---------------------------------------------------------------- Table

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  /** What the table is, for screen readers (rendered as a visually hidden caption). */
  caption?: string;
  /** Classes for the bordered wrapper around the table. */
  wrapperClassName?: string;
}

/**
 * The table and its container: a hairline, the surface, rounded corners.
 * The wrapper clips (overflow: clip) without becoming a scroll box, so a
 * sticky `Thead` sticks to the page as it scrolls.
 */
export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ caption, wrapperClassName, className, children, ...rest }, ref) => {
    return (
      <div
        className={cn(
          "w-full min-w-0 overflow-clip rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1",
          wrapperClassName,
        )}
      >
        <table ref={ref} className={cn("w-full border-collapse text-hec-small text-hec-ink", className)} {...rest}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          {children}
        </table>
      </div>
    );
  },
);
Table.displayName = "AureliaTable";

export interface TheadProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  /** Stick under the top of the page while the rows scroll. Default true. */
  sticky?: boolean;
}

/** True when a box between this element and the page scrolls by itself (overflow auto / scroll). */
function insideScrollBox(el: HTMLElement): boolean {
  const root = el.ownerDocument?.scrollingElement;
  for (let p = el.parentElement; p && p !== root && p !== el.ownerDocument?.body; p = p.parentElement) {
    const o = getComputedStyle(p);
    if (/(auto|scroll)/.test(`${o.overflowY} ${o.overflow}`)) return true;
  }
  return false;
}

/**
 * The header group. Sticky by default, on the surface colour, with the one hairline under it.
 * On the page it sticks BELOW the shell's sticky header (Layout measures --hec-sticky-top; R10-ADMIN N8). Inside a
 * box that scrolls by itself (a dialog's list, the audit log) it sticks to that box's top instead: the page's header
 * is not over it there, and the offset pushed the head 61 px down over the first rows (R11-ADMIN N11).
 */
export const Thead = React.forwardRef<HTMLTableSectionElement, TheadProps>(
  ({ sticky = true, className, ...rest }, ref) => {
    const own = React.useRef<HTMLTableSectionElement | null>(null);
    const [inBox, setInBox] = React.useState(false);
    React.useLayoutEffect(() => {
      if (sticky && own.current) setInBox(insideScrollBox(own.current));
    }, [sticky]);
    return (
      <thead
        ref={(node) => {
          own.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) (ref as React.MutableRefObject<HTMLTableSectionElement | null>).current = node;
        }}
        className={cn(
          "bg-hec-surface shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))]",
          sticky && (inBox ? "sticky top-0 z-10" : "sticky top-[var(--hec-sticky-top,0px)] z-10"),
          className,
        )}
        {...rest}
      />
    );
  },
);
Thead.displayName = "Thead";

/** The body. Re-exported so a screen imports every part from one place. */
export const Tbody = TableBody;

export type SortDirection = "ascending" | "descending" | "none";

export interface ThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  /** Right-aligned, for a column of figures. */
  numeric?: boolean;
  /** The header is a button that sorts the column. Needs `onSort`. */
  sortable?: boolean;
  /** The column's current sort, written to `aria-sort`. Default "none". */
  sort?: SortDirection;
  /** Called when the person asks to sort by this column. */
  onSort?: () => void;
}

/** A header cell. `sortable` makes it a 44 px button and sets `aria-sort` on the cell. */
export const Th = React.forwardRef<HTMLTableCellElement, ThProps>(
  ({ numeric = false, sortable = false, sort = "none", onSort, className, children, ...rest }, ref) => {
    const SortIcon = sort === "ascending" ? ChevronUp : sort === "descending" ? ChevronDown : ChevronsUpDown;
    return (
      <TableHead
        ref={ref}
        scope="col"
        aria-sort={sortable ? sort : undefined}
        className={cn("h-auto", numeric && "text-right", sortable && "py-0", className)}
        {...rest}
      >
        {sortable ? (
          <button
            type="button"
            onClick={onSort}
            className={cn(
              "-mx-2 inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm px-2 uppercase tracking-wider transition-colors duration-hec-hover ease-hec hover:text-hec-ink",
              sort !== "none" && "text-hec-ink",
              numeric && "flex-row-reverse",
              FOCUS,
            )}
          >
            <span>{children}</span>
            <SortIcon aria-hidden="true" className={cn("h-4 w-4 shrink-0", sort === "none" && "text-hec-ink-faint")} />
          </button>
        ) : (
          children
        )}
      </TableHead>
    );
  },
);
Th.displayName = "Th";

export interface TrProps extends React.HTMLAttributes<HTMLTableRowElement> {
  /** The row is chosen (a checkbox in it says so in words for screen readers). */
  selected?: boolean;
  /** The row responds to the pointer (it holds a link or opens a detail). */
  interactive?: boolean;
}

/** A body row: a hairline under it, no zebra. */
export const Tr = React.forwardRef<HTMLTableRowElement, TrProps>(
  ({ selected = false, interactive = false, className, ...rest }, ref) => (
    <tr
      ref={ref}
      data-state={selected ? "selected" : undefined}
      className={cn(
        "border-b border-hec-line transition-colors duration-hec-hover ease-hec last:border-b-0",
        selected && "bg-hec-sunken",
        interactive && "cursor-pointer hover:bg-hec-sunken/60",
        className,
      )}
      {...rest}
    />
  ),
);
Tr.displayName = "Tr";

/** A body cell. Text in it wraps; a name is never cut. */
export const Td = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...rest }, ref) => (
    <TableCell ref={ref} className={cn("min-w-0 whitespace-normal break-words align-top", className)} {...rest} />
  ),
);
Td.displayName = "Td";

/** A cell holding a figure: right-aligned, tabular digits, never wrapped. */
export const TdNum = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...rest }, ref) => (
    <TableCell ref={ref} className={cn("whitespace-nowrap text-right align-top tabular-nums", className)} {...rest} />
  ),
);
TdNum.displayName = "TdNum";

/** The last cell's buttons, right-aligned, 8 px apart. Put 44 px buttons in it. */
export function RowActions({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center justify-end gap-2", className)} {...rest}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- RowList (the phone form)

/** The phone form of a table: a list in one container, a hairline between rows. */
export const RowList = React.forwardRef<HTMLUListElement, React.HTMLAttributes<HTMLUListElement>>(
  ({ className, ...rest }, ref) => (
    <ul
      ref={ref}
      className={cn(
        "min-w-0 divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1",
        className,
      )}
      {...rest}
    />
  ),
);
RowList.displayName = "RowList";

/** One label / value pair of a RowItem. */
export interface RowField {
  label: React.ReactNode;
  value: React.ReactNode;
  /** A figure: tabular digits, never wrapped. */
  numeric?: boolean;
}

export interface RowItemProps extends Omit<React.LiHTMLAttributes<HTMLLIElement>, "title"> {
  /** The row's name: a child, a class, an invoice. Wraps, never truncates. */
  title: React.ReactNode;
  /** One line under the title. */
  description?: React.ReactNode;
  /** An avatar or an icon before the title (shrinks never). */
  leading?: React.ReactNode;
  /** A badge or an amount at the title's right (shrinks never; the title wraps instead). */
  trailing?: React.ReactNode;
  /** The table's other columns, each with its label above the value. */
  fields?: RowField[];
  /** Buttons for this row, under everything. */
  actions?: React.ReactNode;
  /** The whole row opens this route (the title is the link; the row is its target). */
  to?: string;
  /** History state carried by the `to` link (e.g. the list to come back to). */
  state?: unknown;
  /** The whole row opens this link. */
  href?: string;
  /** The row is chosen. */
  selected?: boolean;
}

/**
 * One row of a RowList. With `to` / `href` the title is a link stretched over
 * the row, so the row is one 44 px-or-taller target and the buttons in
 * `actions` stay pressable above it.
 */
export const RowItem = React.forwardRef<HTMLLIElement, RowItemProps>(
  ({ title, description, leading, trailing, fields, actions, to, state, href, selected = false, className, ...rest }, ref) => {
    const linked = to !== undefined || href !== undefined;
    const stretch =
      "rounded-hec-sm after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-hec-ring";
    let titleNode: React.ReactNode = title;
    if (to !== undefined) {
      titleNode = (
        <Link to={to} state={state} className={stretch}>
          {title}
        </Link>
      );
    } else if (href !== undefined) {
      titleNode = (
        <a href={href} className={stretch}>
          {title}
        </a>
      );
    }
    return (
      <li
        ref={ref}
        data-state={selected ? "selected" : undefined}
        className={cn(
          "relative min-h-hec-target space-y-3 px-4 py-3 first:rounded-t-hec-lg last:rounded-b-hec-lg",
          selected && "bg-hec-sunken",
          linked && "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
          className,
        )}
        {...rest}
      >
        <div className="flex min-w-0 items-start gap-3">
          {leading ? <div className="shrink-0">{leading}</div> : null}
          <div className="min-w-0 flex-1">
            <p className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{titleNode}</p>
            {description ? <p className="text-hec-small text-hec-ink-soft">{description}</p> : null}
          </div>
          {trailing ? <div className="shrink-0 whitespace-nowrap tabular-nums">{trailing}</div> : null}
        </div>
        {fields && fields.length > 0 ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {fields.map((f, i) => (
              <div key={i} className="min-w-0">
                <dt className="text-hec-caption font-medium text-hec-ink-soft">{f.label}</dt>
                <dd
                  className={cn(
                    "text-hec-small text-hec-ink",
                    // A numeric value wraps at its spaces when its half-width cell is too narrow, never over the next
                    // field (R10-ADMIN P6: an ended class's dates were drawn over its session rate on a phone). The
                    // digits of one figure stay together; nothing is cut.
                    f.numeric ? "whitespace-normal break-normal tabular-nums" : "whitespace-normal break-words",
                  )}
                >
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {actions ? <div className="relative z-10 flex flex-wrap gap-2">{actions}</div> : null}
      </li>
    );
  },
);
RowItem.displayName = "RowItem";
