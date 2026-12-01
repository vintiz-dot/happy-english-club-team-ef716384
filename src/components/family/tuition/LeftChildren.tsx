/**
 * Tuition's quiet part for this family's children who have LEFT with a bill that still holds a charge or a payment
 * (Aurelia C3 FAM, R6 Major 2; AGENTS.md: a bill with money on it is never hidden). Each child is a link to their own
 * statement for the newest such month (`?student=<id>&month=<YYYY-MM>`), so a parent asked to settle a left child's
 * last month can open it. Presentational: the page hands in the list (useLeftChildren + leftChildrenWithBills) and
 * renders nothing when there is none, or when the read was refused or failed. No amount is shown here: the amount is
 * the statement's, from calculate-tuition, once the link is opened.
 */
import type { MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Section, StatusBadge } from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { RetryNote } from "@/components/family/ChildPageStates";
import { CHILD_PARAM, type LeftChild } from "@/components/family/childSelection";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";

/**
 * The address of a left child's statement, every other parameter kept except the month. C5 FAM (R8 Minor 1): the link
 * names the child only; the page opens a left child on that child's newest month with money (leftChildMonth), so the
 * tabs back to a current child land on the current month and not on an old one.
 */
function leftChildSearch(search: string, id: string): string {
  const next = new URLSearchParams(search.replace(/^\?/, ""));
  next.set(CHILD_PARAM, id);
  next.delete("month");
  return `?${next.toString()}`;
}

/**
 * C4 FAM (R7 Minor 3): the part sits below the whole statement, so following a left child would leave the parent at the
 * bottom of a page whose top has just changed. Go to the top (instantly: no motion to switch off) and put focus on the
 * page's heading, which is the child's name.
 */
function goToPageTop(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  window.scrollTo({ top: 0, behavior: "auto" });
  window.setTimeout(() => {
    const h1 = document.querySelector<HTMLElement>("main h1");
    if (!h1) return;
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }, 0);
}

/**
 * C5 FAM (R8 Minor 4, R7 FM2 fix c): a calm line under the current child's name when a child who has left still has
 * something to pay. It points at the bill and shows NO amount: one child opens that child's bill, several go to the
 * list below. The state is the NEWEST bill's trigger-maintained carry (childSelection `owing`), never worked out here.
 */
export function LeftOwingNote({ kids }: { kids: LeftChild[] }) {
  const location = useLocation();
  if (!kids.length) return null;
  const one = kids.length === 1 ? kids[0] : null;
  const linkClass = cn("inline-flex min-h-hec-target items-center rounded-hec-sm px-1 font-medium text-hec-ink underline underline-offset-4", FOCUS);
  return (
    <div role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
      <p>
        {one ? (
          <FamilyBi k="left.owingOne" vars={{ name: one.full_name }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        ) : (
          <FamilyBi k="left.owingMany" vars={{ n: kids.length }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        )}
      </p>
      {one ? (
        <Link to={{ pathname: location.pathname, search: leftChildSearch(location.search, one.id) }} onClick={goToPageTop} className={linkClass}>
          <FamilyBi k="left.seeBill" inline />
        </Link>
      ) : (
        <a
          href="#left-children"
          onClick={(e) => {
            const target = document.getElementById("left-children");
            if (!target) return;
            e.preventDefault();
            target.scrollIntoView({ block: "start", behavior: "auto" });
          }}
          className={linkClass}
        >
          <FamilyBi k="left.seeList" inline />
        </a>
      )}
    </div>
  );
}

const OWING_KEY = { owing: "left.owing", clear: "left.clear", unknown: "left.unknown" } as const;

export function LeftChildren({
  kids,
  currentId,
  readFailed,
}: {
  kids: LeftChild[];
  /** C4 FAM: the read itself failed (so nobody is listed): say it could not be checked, with Try again, never "nothing". */
  readFailed?: { onRetry: () => void; retrying: boolean };
  /** the child on screen (marked `aria-current` when it is one of these) */
  currentId?: string;
}) {
  const location = useLocation();
  if (!kids.length && readFailed) {
    return (
      <Section id="left-children" size="md" as="h2" title={<FamilyBi k="left.title" viClassName="font-sans text-hec-small" />}>
        <RetryNote onRetry={readFailed.onRetry} retrying={readFailed.retrying}>
          <FamilyBi k="left.readFailed" viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
        </RetryNote>
      </Section>
    );
  }
  if (!kids.length) return null;
  return (
    <Section
      id="left-children"
      size="md"
      as="h2"
      title={<FamilyBi k="left.title" viClassName="font-sans text-hec-small" />}
      description={<FamilyBi k="left.body" viClassName="text-hec-caption text-hec-ink-faint" />}
    >
      <ul className="divide-y divide-hec-line border-y border-hec-line">
        {kids.map((kid) => {
          const newest = kid.months[0];
          const more = kid.months.length - 1;
          const current = kid.id === currentId;
          const en = fill(familyCopy["left.latest"].en, { month: dayjs(newest).format("MMMM YYYY") });
          const vi = fill(familyCopy["left.latest"].vi, { month: dayjs(newest).format("MM/YYYY") });
          return (
            <li key={kid.id}>
              <Link
                to={{ pathname: location.pathname, search: leftChildSearch(location.search, kid.id) }}
                aria-current={current ? "page" : undefined}
                onClick={goToPageTop}
                className={cn(
                  "flex min-h-hec-target min-w-0 items-center justify-between gap-3 rounded-hec-sm py-3 text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                  "focus-visible:outline-offset-[-2px]",
                )}
              >
                <span className="min-w-0">
                  <span className={cn(NAME, "block text-hec-body font-medium")}>{kid.full_name}</span>
                  <span className="block text-hec-small tabular-nums text-hec-ink-soft">
                    {en}
                    {more > 0 ? ` ${fill(familyCopy["left.more"].en, { n: more })}` : ""}
                    <span lang="vi" className="text-hec-ink-faint">
                      {" · "}
                      {vi}
                      {more > 0 ? ` ${fill(familyCopy["left.more"].vi, { n: more })}` : ""}
                    </span>
                  </span>
                  <StatusBadge tone={kid.owing === "owing" ? "warn" : "neutral"} className="mt-1">
                    {familyCopy[OWING_KEY[kid.owing]].en}
                    <span lang="vi" className="font-normal">
                      {" · "}
                      {familyCopy[OWING_KEY[kid.owing]].vi}
                    </span>
                  </StatusBadge>
                  {current ? (
                    <span className="sr-only">
                      {" "}
                      ({familyCopy["switcher.viewing"].en} · <span lang="vi">{familyCopy["switcher.viewing"].vi}</span>)
                    </span>
                  ) : null}
                </span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-hec-ink-faint" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
