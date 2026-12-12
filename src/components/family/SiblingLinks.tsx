/**
 * The children of this account as a row of links under a page's child name (Aurelia C1 FAM): the page stays where it
 * is and only its `?student=` changes, so Back returns to the child before and a refresh or a shared link opens the
 * same one. Each child is named in full (never cut), with the age under it so two siblings whose names start alike
 * are told apart at a glance; the child on screen is marked with `aria-current` and a brass rule, never colour alone.
 *
 * Renders nothing for a family with one child (no switcher noise). It reads nothing: the page hands it the roster it
 * already holds (useShellQueries), and the page decides which child is shown (childSelection.ts).
 *
 * C2 FAM: on Tuition and the class reports this row is the page's ONE child control (the header switcher steps aside
 * there, ProfileSwitcher); the page keeps it at the same place in its tree through a switch, so focus stays on it.
 */
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { todayKey } from "@/lib/date";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { ageInYears, searchWithChild } from "@/components/family/childSelection";

export interface SiblingLinkChild {
  id: string;
  full_name: string;
  date_of_birth?: string | null;
  /**
   * C5 FAM (R8 Minor 3): a second line in place of the age, e.g. "Has left · Đã nghỉ học" for a child who has left, so
   * the row says which child is not studying now and every tab has two lines.
   */
  note?: { en: string; vi: string } | null;
}

/** "Age 10 · 10 tuổi" for a child whose date of birth the roster holds; null otherwise. */
export function ageLine(dob: string | null | undefined, today: string = todayKey()): { en: string; vi: string } | null {
  const n = ageInYears(dob, today);
  if (n === null) return null;
  return { en: fill(familyCopy["child.age"].en, { n }), vi: fill(familyCopy["child.age"].vi, { n }) };
}

export function SiblingLinks({
  kids,
  currentId,
  className,
}: {
  kids: SiblingLinkChild[];
  currentId: string;
  className?: string;
}) {
  const location = useLocation();
  if (kids.length < 2) return null;
  const today = todayKey();
  return (
    <nav aria-label={`${familyCopy["child.switch"].vi} · ${familyCopy["child.switch"].en}`} className={cn("min-w-0", className)}>
      <ul className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))]">
        {kids.map((kid) => {
          const current = kid.id === currentId;
          const age = kid.note ?? ageLine(kid.date_of_birth, today);
          const body = (
            <>
              <span className={cn(NAME, "block text-hec-small font-medium")}>{kid.full_name}</span>
              {age ? (
                <span className="block text-hec-caption font-normal tabular-nums text-hec-ink-faint">
                  <span lang="vi">{age.vi}</span>
                  <span> · {age.en}</span>
                </span>
              ) : null}
              {current ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-hec-brass" /> : null}
            </>
          );
          const shape = "relative flex min-h-hec-target min-w-0 max-w-full flex-col justify-center self-stretch rounded-hec-sm px-1 py-2 text-left";
          // C2 FAM (R5 Minor 4): every child is the SAME kind of element, a link (the child on screen links to its own
          // address, `aria-current="page"`), so the link a keyboard user activated is still the focused element after
          // the switch (WCAG 2.4.3); it used to become a <span> and focus fell to the page. Following the current one
          // changes nothing (the same address, replaced).
          return (
            // flex: the link fills the item's height, so the brass rule sits on the row's line for a tab with one line too
            <li key={kid.id} className="flex min-w-0 max-w-full">
              <Link
                to={{ pathname: location.pathname, search: `?${searchWithChild(location.search, kid.id) ?? location.search.replace(/^\?/, "")}` }}
                aria-current={current ? "page" : undefined}
                className={cn(
                  shape,
                  current ? "text-hec-ink" : "text-hec-ink-soft hover:text-hec-ink",
                  "transition-colors duration-hec-hover ease-hec",
                  FOCUS,
                  "focus-visible:outline-offset-[-2px]",
                )}
              >
                {body}
                {current ? (
                  // its state in words, for a screen reader (the brass rule is not colour alone either: it is a mark)
                  <span className="sr-only">
                    {" "}
                    (<span lang="vi">{familyCopy["switcher.viewing"].vi}</span> · {familyCopy["switcher.viewing"].en})
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
