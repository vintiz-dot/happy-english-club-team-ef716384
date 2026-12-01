/**
 * What a family page says when nobody on the account studies now (Aurelia C6 FAM, R9 Major 1 and Minor 1; C7 FAM, R10
 * Major 1, Minors 1, 2, 4). Presentational: which state applies is decided by the one rule every family page shares
 * (childSelection.emptyRosterState, wired by useEmptyRoster, or by Tuition itself) and the page hands in what the read
 * of children who have left returned; nothing is read or worked out here, and no amount is shown (a bill's figures are
 * calculate-tuition's, on Tuition).
 *  - NobodyStudying (the home, the class reports, Homework, the Schedule): the one switch over the five states.
 *  - AllLeftWithBills: they have left and their bills are on Tuition: whether anything is still to pay (from the newest
 *    bill's trigger-kept carry, never an amount; R10 Minor 2), and one link there (one child: that child's own bill,
 *    `/tuition?student=<id>`; several: the list on Tuition). On a page about one child (reports, Homework, Schedule)
 *    it also says the page is only for children studying now: LAST, as a quieter caption (C8 FAM, R11 Minor 3: the
 *    money line and where the bills are come first, so what to do is not under a paragraph about the page's rule).
 *  - AllLeftNoBills (Tuition and the others): they have left, and none has a bill holding money in the twelve months
 *    read: said plainly, never "No children are linked", and an older bill is the school office's.
 *  - NoChildrenLinked: the ONLY place that draws "No children are linked to this account yet" (home.noChildren), and
 *    only for the "noChildren" state (family-child-switch.test.mjs holds every page to that).
 * C7 FAM (R10 Minor 4): the has-left states carry an icon that says what happened (an open door: has left), not the
 * "nothing here yet" inbox of EmptyState's default; their body wraps without an orphan word (`text-pretty`); the
 * button's Vietnamese sits beneath its English, so a long name is never split from its words.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, DoorOpen, type LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { RetryNote } from "@/components/family/ChildPageStates";
import { leftBillsPath, leftMoneyView, type LeftChild } from "@/components/family/childSelection";
import type { EmptyRoster } from "@/components/family/useEmptyRoster";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { dayjs } from "@/lib/date";

/** The family page a state is drawn on: decides the "only for children studying now" line and its words. */
export type FamilyPage = "home" | "reports" | "homework" | "schedule" | "examReports" | "child";

/** What a page about one child shows, in a sentence ("This page shows {what} only for ..."). */
const WHAT: Partial<Record<FamilyPage, FamilyCopyKey>> = {
  reports: "page.what.reports",
  homework: "page.what.homework",
  schedule: "page.what.schedule",
  examReports: "page.what.examReports",
};

/** The one child's full name when exactly one child is meant and the record holds a name; otherwise null. */
function soleName(rows: ReadonlyArray<{ full_name?: string | null }>): string | null {
  if (rows.length !== 1) return null;
  const name = typeof rows[0].full_name === "string" ? rows[0].full_name.trim() : "";
  return name || null;
}

/**
 * EmptyState's recipe (centred, a serif h2, one short body, one action) with an icon that says what happened. The
 * shared primitive takes no icon of its own yet (lead lines in docs/project-aurelia/status/C7-FAM.md); fold this back
 * into it when it does.
 */
export function StateFrame({ icon: Icon, title, body, action }: { icon: LucideIcon; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto flex min-w-0 max-w-md flex-col items-center gap-3 py-12 text-center">
      <span aria-hidden="true" className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
        <Icon className="h-5 w-5" />
      </span>
      <h2 className="min-w-0 whitespace-normal break-words text-balance font-display text-hec-h2 font-medium text-hec-ink">{title}</h2>
      {body ? <div className="min-w-0 space-y-2 text-pretty text-hec-small text-hec-ink-soft">{body}</div> : null}
      {action ? <div className="pt-3">{action}</div> : null}
    </div>
  );
}

function LeftTitle({ name }: { name: string | null }) {
  return name ? (
    <FamilyBi k="left.oneLeftTitle" vars={{ name }} className="break-words" viClassName="font-sans text-hec-small" />
  ) : (
    <FamilyBi k="left.allLeftTitle" viClassName="font-sans text-hec-small" />
  );
}

/**
 * "This page shows class reports only for children studying at the school now." Nothing on the home. C8 FAM (R11 Minor
 * 3): the body's LAST line, in caption size (English and Vietnamese alike), so it reads as the reason under what to do.
 */
function OnlyStudying({ page }: { page?: FamilyPage }) {
  if (!page || page === "home") return null;
  const what = WHAT[page];
  return (
    <p className="text-hec-caption">
      {what ? (
        <FamilyBi
          k="left.onlyStudying"
          vars={{ what: familyCopy[what].en }}
          viVars={{ what: familyCopy[what].vi }}
          viClassName="text-hec-caption"
        />
      ) : (
        <FamilyBi k="left.onlyStudyingPage" viClassName="text-hec-caption" />
      )}
    </p>
  );
}

/**
 * `students`: every child who has left that the read returned (with a bill or not). `page`: where it is drawn (Tuition
 * passes none: the page is about bills, so no "only for children studying now" line).
 */
export function AllLeftNoBills({ students, page }: { students: ReadonlyArray<{ full_name?: string | null }>; page?: FamilyPage }) {
  return (
    <StateFrame
      icon={DoorOpen}
      title={<LeftTitle name={soleName(students)} />}
      body={
        <>
          <p>
            <FamilyBi k="left.noBillsBody" viClassName="text-hec-caption" />
          </p>
          <OnlyStudying page={page} />
        </>
      }
    />
  );
}

/** `kids`: the children who have left with a bill holding money (childSelection.leftChildrenWithBills), at least one. */
export function AllLeftWithBills({ kids, page }: { kids: ReadonlyArray<Pick<LeftChild, "id" | "full_name" | "months" | "owing">>; page: FamilyPage }) {
  const name = soleName(kids);
  const one = name ? kids[0] : null;
  const money = leftMoneyView(kids);
  const owingKids = kids.filter((k) => money.owingIds.includes(k.id));
  // the one child's one month with money ("The bill for September 2026"); several months keep "the bills"
  const oneMonth = one && one.months.length === 1 ? one.months[0] : null;

  let moneyLine: ReactNode = null;
  if (money.state === "owing") {
    moneyLine = one ? (
      <FamilyBi k="left.owingNow" viClassName="text-hec-caption" />
    ) : owingKids.length === 1 ? (
      <FamilyBi k="left.owingLine" vars={{ name: owingKids[0].full_name }} className="break-words" viClassName="text-hec-caption" />
    ) : (
      <FamilyBi k="left.owingLineMany" vars={{ n: owingKids.length }} viClassName="text-hec-caption" />
    );
  } else if (money.state === "clear") {
    moneyLine = <FamilyBi k={one ? "left.clearNow" : "left.clearNowMany"} viClassName="text-hec-caption" />;
  }

  return (
    <StateFrame
      icon={DoorOpen}
      title={<LeftTitle name={name} />}
      body={
        <>
          {/* R10 Minor 2: what the page already knows about money, said; no amount (the statement has it). C8 FAM (R11
              Minor 3): first, then where the bills are, then the page's rule as a caption. */}
          {moneyLine ? <p className="font-medium text-hec-ink">{moneyLine}</p> : null}
          <p>
            {oneMonth ? (
              <FamilyBi
                k="home.oneLeftBodyMonth"
                vars={{ month: dayjs(oneMonth).format("MMMM YYYY") }}
                viVars={{ month: dayjs(oneMonth).format("MM/YYYY") }}
                viClassName="text-hec-caption"
              />
            ) : (
              <FamilyBi k={name ? "home.oneLeftBody" : "home.allLeftBody"} viClassName="text-hec-caption" />
            )}
          </p>
          <OnlyStudying page={page} />
        </>
      }
      action={
        // A link that looks like the page's one action: the bills are another page (Tuition), not something done here.
        // Filled while something may be due; quieter when nothing is left to pay for anyone. Long names wrap inside
        // it, never cut; the Vietnamese beneath, so a name is never split from its words.
        <Button asChild variant={money.primary ? "default" : "outline"} className="h-auto min-h-hec-target whitespace-normal py-2 text-left">
          <Link to={leftBillsPath(kids.map((k) => k.id))}>
            {/* the Vietnamese in the button's own ink (the page's faint ink is not readable on the action colour) */}
            {name ? (
              <FamilyBi
                k={oneMonth ? "home.seeBillOne" : "home.seeBillsOne"}
                vars={{ name }}
                className="break-words"
                viClassName="text-hec-caption text-current"
              />
            ) : (
              <FamilyBi k="home.seeBills" viClassName="text-hec-caption text-current" />
            )}
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
        </Button>
      }
    />
  );
}

/**
 * "No children are linked to this account yet": nothing studies now AND nobody who has left is on record (the
 * "noChildren" state, never anything else). The one thing the page can do: look again once the office has linked the
 * account (no contact is invented: the app holds no school phone or Zalo link); `onCheckAgain` asks every read the
 * sentence rests on.
 */
export function NoChildrenLinked({ onCheckAgain, checking }: { onCheckAgain: () => void; checking: boolean }) {
  return (
    <EmptyState
      as="h2"
      kind="none"
      title={<FamilyBi k="home.noChildren" viClassName="font-sans text-hec-small" />}
      body={<FamilyBi k="home.noChildrenSteps" className="text-pretty" viClassName="text-hec-caption" />}
      action={
        <Button type="button" variant="outline" className="min-h-hec-target" onClick={onCheckAgain} disabled={checking}>
          {checking ? biText("home.retrying") : biText("home.checkAgain")}
        </Button>
      }
    />
  );
}

/**
 * The one switch for a family page whose roster lists nobody studying now (not Tuition, which lists the bills itself).
 * `empty`: useEmptyRoster's answer; `pending`: what the page shows while it cannot tell yet (its own skeleton);
 * `onRetryRoster` / `rosterRetrying`: the page's own read of the children studying now, asked again with the read of
 * those who have left by Check again. Draws nothing when the roster lists someone (`empty.state` null).
 */
export function NobodyStudying({
  empty,
  page,
  pending,
  onRetryRoster,
  rosterRetrying,
}: {
  empty: EmptyRoster;
  page: FamilyPage;
  pending: ReactNode;
  onRetryRoster: () => void;
  rosterRetrying: boolean;
}) {
  switch (empty.state) {
    case "pending":
      return <>{pending}</>;
    // every child on the account has left: said, whether anything is still to pay, one way to their bills
    case "allLeft":
      return <AllLeftWithBills kids={empty.kids} page={page} />;
    // they have left, and none has a bill holding money in the twelve months read
    case "allLeftNoBills":
      return <AllLeftNoBills students={empty.onRecord} page={page} />;
    // the read of children who have left failed: it cannot be said that nobody is linked; Try again
    case "unchecked":
      return (
        <RetryNote onRetry={empty.retryLeft} retrying={empty.retrying}>
          <FamilyBi k="left.allLeftUnchecked" viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
        </RetryNote>
      );
    // "No children are linked" only when NEITHER a child studying now nor one who has left is on record
    case "noChildren":
      return (
        <NoChildrenLinked
          onCheckAgain={() => {
            onRetryRoster();
            if (empty.asked) empty.retryLeft();
          }}
          checking={rosterRetrying || empty.retrying}
        />
      );
    default:
      return null;
  }
}
