/**
 * The children of this account as a row of links under a page's child name (Aurelia C1 FAM): the page stays where it
 * is and only its `?student=` changes, so Back returns to the child before and a refresh or a shared link opens the
 * same one. Each child is named in full (never cut), with the age under it so two siblings whose names start alike
 * are told apart at a glance; the child on screen is marked with `aria-current` and a brass rule, never colour alone.
 *
 * Renders nothing for a family with one child (no switcher noise). It reads nothing: the page hands it the roster it
 * already holds (useShellQueries), and the page decides which child is shown (childSelection.ts).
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
    <nav aria-label={`${familyCopy["child.switch"].en} · ${familyCopy["child.switch"].vi}`} className={cn("min-w-0", className)}>
      <ul className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))]">
        {kids.map((kid) => {
          const current = kid.id === currentId;
          const age = ageLine(kid.date_of_birth, today);
          const body = (
            <>
              <span className={cn(NAME, "block text-hec-small font-medium")}>{kid.full_name}</span>
              {age ? (
                <span className="block text-hec-caption font-normal tabular-nums text-hec-ink-faint">
                  {age.en}
                  <span lang="vi"> · {age.vi}</span>
                </span>
              ) : null}
              {current ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-hec-brass" /> : null}
            </>
          );
          const shape = "relative flex min-h-hec-target min-w-0 max-w-full flex-col justify-center rounded-hec-sm px-1 py-2 text-left";
          return (
            <li key={kid.id} className="min-w-0 max-w-full">
              {current ? (
                // The child on screen: not a link to itself; its state is said in words to a screen reader.
                <span aria-current="page" className={cn(shape, "text-hec-ink")}>
                  {body}
                  <span className="sr-only">
                    {" "}
                    ({familyCopy["switcher.viewing"].en} · <span lang="vi">{familyCopy["switcher.viewing"].vi}</span>)
                  </span>
                </span>
              ) : (
                <Link
                  to={{ pathname: location.pathname, search: `?${searchWithChild(location.search, kid.id) ?? location.search.replace(/^\?/, "")}` }}
                  className={cn(shape, "text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink", FOCUS, "focus-visible:outline-offset-[-2px]")}
                >
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
