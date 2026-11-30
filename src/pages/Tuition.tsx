import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { dayjs, todayKey } from "@/lib/date";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { AdminTuitionList } from "@/components/admin/AdminTuitionList";
import { MonthPicker } from "@/components/MonthPicker";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { InvoiceDownloadButton } from "@/components/invoice/InvoiceDownloadButton";
import { useStudentMonthFinance, formatVND } from "@/hooks/useStudentMonthFinance";
import { getPaymentStatus, getIvoryTuitionStatusBadge } from "@/lib/tuitionStatus";
import { SmartFamilyPaymentModal } from "@/components/admin/SmartFamilyPaymentModal";
import { Button } from "@/components/ui/button";
import { Wallet } from "lucide-react";
import { TuitionBi, ReceivedWithThanks } from "@/components/family/tuition/TuitionCopy";
import { TuitionLine, TuitionStatementSkeleton, UnresolvedPanel } from "@/components/family/tuition/TuitionStatement";
import { sincePaidLine } from "@/lib/sincePaidLine";
import { familyTuitionCopy, type FamilyTuitionCopyKey } from "@/lib/copy/familyTuition";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { Page, EmptyState, ErrorState, StatusBadge, Section } from "@/components/aurelia";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { SiblingLinks } from "@/components/family/SiblingLinks";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import {
  ChildHeading,
  ChildLinkNote,
  ChildNamePlaceholder,
  ChildUnconfirmed,
  RosterFailedNote,
  SiblingLinksPlaceholder,
} from "@/components/family/ChildPageStates";
import {
  CHILD_PARAM,
  answerIsFor,
  monthFromAddress,
  normalizeChildId,
  resolveChild,
} from "@/components/family/childSelection";
import { cn } from "@/lib/utils";

/** The Vietnamese word shown under the existing English state word (the rule itself is lib/tuitionStatus). */
const STATE_KEY: Record<string, FamilyTuitionCopyKey> = {
  settled: "tuition.state.settled",
  overpaid: "tuition.state.overpaid",
  settled_later: "tuition.state.settled_later",
  underpaid: "tuition.state.underpaid",
  unpaid: "tuition.state.unpaid",
  open: "tuition.state.open",
};

/**
 * A lesson line's state as calculate-tuition gives it, in words with the Vietnamese (C2 FAM, R5 Minor 8). The tone
 * follows the register's everywhere else (Absent red, with its word). Presentation only: which lessons are listed and
 * their prices are the function's.
 *
 * calculate-tuition lists a billed lesson with its mark, and "Present" when the row carries no other mark: every
 * lesson is seeded with a "Present" nobody made, so a lesson still to come, or a held one nobody marked (the function's
 * `unmarked`), also arrives as "Present". Such a line is never called attended: `unmarked` reads "No mark yet"; a lesson
 * the function says was not held (`lessons[].held` false), or one dated after today when it does not say, reads
 * "Scheduled". Any other mark (Late, Absent, Excused) is a person's and is shown as it is.
 */
function lessonWord(
  status: string,
  facts: { unmarked: boolean; held: boolean | undefined; date: string; today: string },
): { en: string; vi: string | null; tone: "success" | "warn" | "danger" | "neutral" } {
  if (status === "Present") {
    if (facts.unmarked) {
      return { en: familyTuitionCopy["tuition.session.noMark"].en, vi: familyTuitionCopy["tuition.session.noMark"].vi, tone: "neutral" };
    }
    const notYet = facts.held === false || (facts.held === undefined && facts.date.slice(0, 10) > facts.today);
    if (notYet) return lessonWord("Scheduled", { ...facts, unmarked: false });
  }
  switch (status) {
    case "Present":
      return { en: familyCopy["att.Present"].en, vi: familyCopy["att.Present"].vi, tone: "success" };
    case "Late":
      return { en: familyCopy["att.Late"].en, vi: familyCopy["att.Late"].vi, tone: "warn" };
    case "Absent":
      return { en: familyCopy["att.Absent"].en, vi: familyCopy["att.Absent"].vi, tone: "danger" };
    case "Excused":
      return { en: familyCopy["att.Excused"].en, vi: familyCopy["att.Excused"].vi, tone: "neutral" };
    case "Held":
      return { en: familyTuitionCopy["tuition.session.Held"].en, vi: familyTuitionCopy["tuition.session.Held"].vi, tone: "success" };
    case "Scheduled":
      return { en: familyTuitionCopy["tuition.session.Scheduled"].en, vi: familyTuitionCopy["tuition.session.Scheduled"].vi, tone: "neutral" };
    default:
      return { en: status, vi: null, tone: "neutral" };
  }
}

export default function Tuition() {
  const { role } = useAuth();
  // Admin tuition page
  if (role === "admin") return <AdminTuition />;

  // Teacher access denied
  if (role === "teacher") {
    return (
      <Layout title="Tuition">
        <Card>
          <CardContent className="py-12 text-center">
            {/* A teacher is never in the Ivory scope here (ivoryScope.ts lists /tuition for student and family only): the old class stays. */}
            <p className="text-muted-foreground">Access denied. This page is for students and families only.</p>
          </CardContent>
        </Card>
      </Layout>
    );
  }

  return <ChildTuition />;
}

/** The admin view keeps month and filters in the URL so Back and shared links return to the same place. Unchanged. */
function AdminTuition() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [ownMonth] = useState(dayjs().format("YYYY-MM"));
  const urlMonth = searchParams.get("month");
  const month = urlMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(urlMonth) ? urlMonth : ownMonth;
  const setParam = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };
  const setMonth = (m: string) => setParam("month", m, "");
  const currentMonth = dayjs().format("YYYY-MM");
  const [smartPayOpen, setSmartPayOpen] = useState(false);

  return (
    <Layout title="Tuition">
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <MonthPicker value={month} onChange={setMonth} maxMonth={currentMonth} />
          <Button onClick={() => setSmartPayOpen(true)} variant="outline" className="gap-2">
            <Wallet className="h-4 w-4" />
            Smart Family Payment
          </Button>
        </div>
        <AdminTuitionList
          month={month}
          filter={searchParams.get("filter") || "all"}
          onFilterChange={(v) => setParam("filter", v, "all")}
          confirmation={searchParams.get("confirmation") || "all"}
          onConfirmationChange={(v) => setParam("confirmation", v, "all")}
        />
      </div>
      <SmartFamilyPaymentModal open={smartPayOpen} onClose={() => setSmartPayOpen(false)} />
    </Layout>
  );
}

/**
 * The family's (and a child's own) tuition statement for ONE named child (Aurelia C1 FAM).
 *
 * Which child: the address names it (`?student=<id>`, the name the class reports already use) and childSelection.ts
 * decides, against this login's own roster (useShellQueries, the shell's cached lookup): a child of this family named
 * in the address is shown, so Back, refresh and a shared link open the same child; another family's child never is
 * (the selected child is shown instead, and the page says so); nothing is shown before the roster answers. The app's
 * one selection (StudentProfileContext, its own storage key) is kept in step through the context's setter, and the
 * address is given the child once it is shown, so the header switcher swaps it and Back returns to the child before.
 * The month is in the address too (`?month=YYYY-MM`, the admin view's name); without it, this month.
 *
 * A late answer never paints over another child: the finance query is keyed by child and month, and the statement is
 * drawn only from an answer for the child and month on screen (`answerIsFor`). While the next child's answer is
 * pending the child's name is already on screen and the statement is a skeleton; then the whole statement is replaced
 * at once. Nothing here moves a figure. calculate-tuition is called exactly as before (useStudentMonthFinance).
 *
 * C2 FAM (R5 Major 1, Minors 1-4, 8): a statement is shown only under the child's full name. When the list of children
 * cannot be read, the child is named from this login's last complete answer (held in memory, useFamilyRoster) with a
 * line saying the list failed and Retry; when nothing names the child, no statement is asked for or shown at all
 * (ChildUnconfirmed). The sibling links are the page's one child control (the header switcher steps aside here) and
 * keep focus through a switch. A link to a child the roster does not list says who is shown instead, true also for the
 * parent's own child who has left. The figures, the call and the late-answer guard are unchanged.
 */
function ChildTuition() {
  const { studentId: selected, setStudentId } = useStudentProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = dayjs().format("YYYY-MM");
  const rawMonth = searchParams.get("month");
  const month = monthFromAddress(rawMonth, currentMonth) ?? currentMonth;
  const setMonth = (m: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (m === currentMonth) next.delete("month");
        else next.set("month", m);
        return next;
      },
      { replace: true },
    );
  };

  // This login's own children: the shell's cached lookup (ProfileSwitcher and ProfilePicker ask the same question),
  // with this login's last complete answer held to NAME the child when the read fails (useFamilyRoster, C2 FAM).
  const family = useFamilyRoster();
  const { kids, live } = family;

  const linkedRaw = searchParams.get(CHILD_PARAM);
  const hasChildParam = searchParams.has(CHILD_PARAM);
  const choice = resolveChild({ linked: linkedRaw, selected, roster: family.roster });
  const shownId = choice.kind === "child" ? choice.id : undefined;
  const childName = shownId ? kids.find((k) => k.id === shownId)?.full_name.trim() || null : null;
  // R5 Major 1: a child's figures are asked for and drawn only under that child's full name. No name: no figures.
  const studentId = childName ? shownId : undefined;
  const unnamed = choice.kind === "unconfirmed" || (choice.kind === "child" && !childName);
  const linkIgnored = (choice.kind === "child" || choice.kind === "none") && choice.linkIgnored;
  const rosterFailed = choice.kind === "child" && choice.rosterFailed === true;

  // The app's one selection follows the child on screen (Back to the other child, a shared link, the only child).
  useEffect(() => {
    if (studentId && studentId !== selected) setStudentId(studentId);
  }, [studentId, selected, setStudentId]);

  // The address follows the page (replace: no new history step). Once a child is shown the address names it, so a
  // switch swaps it and Back returns here; a link this account does not list is left as it was opened. A month the
  // picker does not allow (later than this month, or not a month) is shown as this month, so it leaves the address
  // too (R5 Minor 8). One update for both, so neither overwrites the other.
  const badMonth = rawMonth !== null && monthFromAddress(rawMonth, currentMonth) === null;
  useEffect(() => {
    const addChild = !!studentId && !hasChildParam;
    if (!addChild && !badMonth) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (addChild && studentId && !next.has(CHILD_PARAM)) next.set(CHILD_PARAM, studentId);
        const m = next.get("month");
        if (m !== null && monthFromAddress(m, currentMonth) === null) next.delete("month");
        return next;
      },
      { replace: true },
    );
  }, [studentId, hasChildParam, badMonth, currentMonth, setSearchParams]);

  // calculate-tuition, exactly as before; keyed by child and month.
  const { data, isError, refetch, isFetching } = useStudentMonthFinance(studentId, month);
  // The late-answer guard: only an answer for the child and month on screen is drawn.
  const tuitionData = answerIsFor(data, studentId, month) ? data : undefined;

  const monthLabel = dayjs(month).format("MMMM YYYY");
  // The Vietnamese lines carry the month as numbers ("tháng 11/2026"), never an English month name.
  const viMonthLabel = dayjs(month).format("MM/YYYY");
  const viMonth = { month: viMonthLabel };
  // The live region below speaks only after a real switch of child (not on opening the page or changing the month).
  const switched = useChildSwitched(childName ? studentId : null);

  // Month control, the account's children (two or more: the page's ONE child control, the header switcher steps
  // aside here), then the child's full name: the page's anchor, on screen before the statement and through a switch
  // (DS s.14: what is owed is found in one second). The links stay at this place in the tree through a switch, so the
  // link a keyboard user pressed keeps focus.
  const header = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthPicker value={month} onChange={setMonth} maxMonth={currentMonth} />
      </div>
      {live && kids.length > 1 && (choice.kind === "child" || choice.kind === "none") ? (
        <SiblingLinks kids={kids} currentId={studentId ?? ""} />
      ) : choice.kind === "waiting" && family.expected > 1 ? (
        // R5 Minor 8: the links' row is held while the list is read, when this login is known to have two or more
        // children, so the name does not jump down when they arrive.
        <SiblingLinksPlaceholder />
      ) : null}
      {/* The same anchor as the class reports (ChildHeading). Said once when the child on the page changes (the
          heading changes with it); silent on the first load. */}
      <ChildHeading
        lead={<TuitionBi k="tuition.forMonth" vars={{ month: monthLabel }} viVars={viMonth} />}
        title={
          choice.kind === "waiting" ? (
            // Identity first: until this account's children are read, the name's place is held, never guessed.
            <ChildNamePlaceholder label={familyTuitionCopy["tuition.title"].en} />
          ) : (
            childName ?? <TuitionBi k="tuition.title" />
          )
        }
        announce={switched && childName ? fill(familyTuitionCopy["tuition.showing"].en, { name: childName }) : ""}
      />
      {/* R5 Major 1: the list of children failed, the child is named from the list read earlier: said, with Retry. */}
      {rosterFailed && childName ? (
        <RosterFailedNote name={childName} onRetry={family.retry} retrying={family.retrying} />
      ) : null}
      {/* R5 Minor 1: true for another family's child AND for the parent's own child who has left. */}
      {linkIgnored && (childName || kids.length > 0) ? <ChildLinkNote name={childName} /> : null}
    </>
  );

  const frame = (body: ReactNode) => (
    <Layout title="Tuition">
      {/* The shell's <main> already sets the 16 px gutter, so the Page adds none of its own. */}
      <Page variant="reading" className="px-0 pt-0 sm:px-0 lg:px-0">
        {header}
        {body}
      </Page>
    </Layout>
  );

  if (choice.kind === "waiting") {
    return frame(<TuitionStatementSkeleton label={biText("link.loadingChild")} />);
  }

  // R5 Major 1: nobody can be named (the list of children failed and nothing read earlier names the child): no
  // child's figures at all, the reason, and Retry.
  if (unnamed) {
    return frame(
      <ChildUnconfirmed
        linked={normalizeChildId(linkedRaw) !== null}
        reason={choice.kind === "child" && !rosterFailed ? "name" : "list"}
        onRetry={family.retry}
        retrying={family.retrying}
      />,
    );
  }

  if (!studentId) {
    // No child on the account (R5 Minor 8: there is no name at the top to choose from): the home's own words.
    if (live && kids.length === 0) {
      return frame(
        <EmptyState
          as="h2"
          kind="none"
          title={<FamilyBi k="home.noChildren" viClassName="font-sans text-hec-small" />}
          body={<FamilyBi k="home.noChildrenSteps" viClassName="text-hec-caption" />}
          action={
            <Button type="button" variant="outline" className="min-h-hec-target" onClick={family.retry} disabled={family.retrying}>
              {family.retrying ? biText("home.retrying") : biText("home.checkAgain")}
            </Button>
          }
        />,
      );
    }
    return frame(<EmptyState kind="none" title={<TuitionBi k="tuition.chooseChild" />} body="" />);
  }

  // A failed read is never "no tuition": a parent would read it as nothing owed.
  if (isError && !tuitionData) {
    return frame(
      <ErrorState
        as="h2"
        title={<TuitionBi k="tuition.failed.title" vars={{ month: monthLabel }} viVars={viMonth} />}
        body={<TuitionBi k="tuition.failed.body" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />,
    );
  }

  // This child's answer for this month is not in yet (a first visit, or just after a switch): the name above is
  // already the new child's; the statement waits for its own answer and is then drawn whole.
  if (!tuitionData) {
    // English with the Vietnamese (R5 Minor 8): the Vietnamese month in numbers.
    const loading = familyTuitionCopy["tuition.loading"];
    return frame(
      <TuitionStatementSkeleton label={`${fill(loading.en, { month: monthLabel })} · ${fill(loading.vi, viMonth)}`} />,
    );
  }

  // Calculate status using shared utility
  const paymentStatus = getPaymentStatus({
    carryOutDebt: tuitionData.carryOutDebt,
    carryOutCredit: tuitionData.carryOutCredit,
    totalAmount: tuitionData.totalAmount,
    monthPayments: tuitionData.monthPayments,
    settledInMonth: tuitionData.settledInMonth,
  });
  const statusBadge = getIvoryTuitionStatusBadge(paymentStatus, tuitionData.settledInMonth);

  // Display balance correctly based on debt/credit
  const getBalanceDisplay = () => {
    if (tuitionData.carryOutDebt > 0) {
      return formatVND(tuitionData.carryOutDebt);
    }
    if (tuitionData.carryOutCredit > 0) {
      return `+${formatVND(tuitionData.carryOutCredit)}`;
    }
    return formatVND(0);
  };
  // The words for the figure above, following the same three branches as getBalanceDisplay.
  const balanceKey: FamilyTuitionCopyKey =
    tuitionData.carryOutDebt > 0
      ? "tuition.toPay"
      : tuitionData.carryOutCredit > 0
        ? "tuition.credit"
        : "tuition.nothingToPay";

  // While the family discount is still being worked out the page shows no total, so it
  // offers no bill either (the PDF would print one): it says when the bill comes instead.
  const unresolved = tuitionData.siblingState?.status === "unresolved";
  const documents = (
    <Section title={<TuitionBi k="tuition.documents" vars={{ month: monthLabel }} viVars={viMonth} />} size="md">
      {unresolved ? (
        <p className="text-hec-body text-hec-ink-soft">
          <TuitionBi k="tuition.documents.later" />
        </p>
      ) : (
        <InvoiceDownloadButton studentId={studentId} month={month} />
      )}
    </Section>
  );

  // R5 Minor 9 (R2 check g): a background re-read failed while this answer stays on screen. The figures are still the
  // function's earlier answer, unchanged; the page says they could not be checked again, with Retry.
  const refreshFailed = isError ? (
    <div role="status" className="flex min-w-0 flex-col gap-3 rounded-hec-md border border-hec-warn/40 bg-hec-surface p-4 sm:flex-row sm:items-start">
      <p className="min-w-0 flex-1 text-pretty text-hec-small text-hec-ink">
        <TuitionBi k="tuition.refreshFailed" />
      </p>
      <Button type="button" variant="outline" className="min-h-hec-target shrink-0 self-start" onClick={() => { void refetch(); }} disabled={isFetching}>
        {isFetching ? biText("home.retrying") : biText("home.retry")}
      </Button>
    </div>
  ) : null;

  if (tuitionData.totalAmount === 0) {
    return frame(
      <>
        {refreshFailed}
        <EmptyState
          kind="none"
          as="h2"
          title={<TuitionBi k="tuition.none.title" vars={{ month: monthLabel }} viVars={viMonth} />}
          body={
            <>
              <TuitionBi k="tuition.none.body" />
              {tuitionData.carryOutDebt > 0 && (
                <span className="mt-2 block">
                  <TuitionBi k="tuition.none.openEarlier" vars={{ amount: formatVND(tuitionData.carryOutDebt) }} />
                </span>
              )}
              {tuitionData.carryOutDebt === 0 && tuitionData.carryOutCredit > 0 && (
                <span className="mt-2 block">
                  <TuitionBi k="tuition.none.credit" vars={{ amount: formatVND(tuitionData.carryOutCredit) }} />
                </span>
              )}
            </>
          }
        />
        {documents}
      </>,
    );
  }

  const since = sincePaidLine(tuitionData.sincePaid);
  const hasCarryIn = tuitionData.carryInDebt > 0 || tuitionData.carryInCredit > 0;
  // "Lessons" is printed only when something sits between it and the month's total
  // (a discount, or any other difference the function reports); otherwise it would
  // repeat the same figure on the next line (R1 m5).
  const showLessonsLine = tuitionData.totalDiscount !== 0 || tuitionData.baseAmount !== tuitionData.totalAmount;
  // Whether each listed lesson was held, as the function's own lesson list says (by date and class); the lesson words
  // below use it so a lesson still to come is never called attended. An older answer without the list: by date.
  const heldOf = new Map<string, boolean>();
  for (const l of tuitionData.lessons ?? []) {
    if (typeof l.held === "boolean") heldOf.set(`${String(l.date).slice(0, 10)}|${l.class_id ?? ""}`, l.held);
  }
  const today = todayKey();

  return frame(
    <>
      {refreshFailed}
      {unresolved ? (
        // The family discount is still being worked out (the hook asks again by itself, lib/siblingRetry):
        // words, never a total that may change silently (DS s.14).
        <UnresolvedPanel monthLabel={monthLabel} viMonthLabel={viMonthLabel}>
          {/* The bill sentence lives in the panel, not a section of its own (R2 m9). */}
          <p className="text-hec-small text-hec-ink-soft">
            <TuitionBi k="tuition.documents.later" />
          </p>
        </UnresolvedPanel>
      ) : (
        <section aria-labelledby="tuition-total" className="space-y-6">
          {/* The total: the largest figure on the screen and the only one under the 2 px ink rule (DS s.14). */}
          <div className="border-t-2 border-hec-ink pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 id="tuition-total" className="min-w-0 text-hec-body font-semibold text-hec-ink">
                <TuitionBi k={balanceKey} />
              </h2>
              {statusBadge && (
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {statusBadge}
                  <span lang="vi" className="text-hec-caption text-hec-ink-soft">
                    {familyTuitionCopy[STATE_KEY[paymentStatus] ?? "tuition.state.open"].vi}
                  </span>
                </div>
              )}
            </div>
            <p className="mt-2 whitespace-nowrap font-sans text-hec-display font-semibold tabular-nums text-hec-ink">{getBalanceDisplay()}</p>
          </div>

          {/* The lines that make it up, in the order the data gives (calculate-tuition's figures, as given). */}
          <div>
            <h3 className="sr-only">{familyTuitionCopy["tuition.lines"].en}</h3>
            <dl className="space-y-3 text-hec-body text-hec-ink">
              {showLessonsLine && (
                <TuitionLine label={<TuitionBi k="tuition.lessons" />} value={formatVND(tuitionData.baseAmount)} />
              )}
              {tuitionData.totalDiscount !== 0 && (
                <TuitionLine
                  label={<TuitionBi k="tuition.discounts" />}
                  value={`-${formatVND(tuitionData.totalDiscount)}`}
                  detail={
                    tuitionData.discounts && tuitionData.discounts.length > 0 ? (
                      <ul className="mt-1 space-y-0.5">
                        {tuitionData.discounts.map((d, i) => (
                          <li key={i} className="text-hec-small text-hec-ink-soft">
                            <span className="break-words">{d.name}</span>
                            {": "}
                            <span className="whitespace-nowrap tabular-nums text-hec-ink">-{formatVND(d.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null
                  }
                />
              )}
              <TuitionLine
                label={<TuitionBi k="tuition.monthTotal" />}
                value={formatVND(tuitionData.totalAmount)}
              />
              {tuitionData.carryInDebt > 0 && (
                <TuitionLine label={<TuitionBi k="tuition.carryInDebt" />} value={formatVND(tuitionData.carryInDebt)} />
              )}
              {tuitionData.carryInCredit > 0 && (
                <TuitionLine label={<TuitionBi k="tuition.carryInCredit" />} value={`-${formatVND(tuitionData.carryInCredit)}`} />
              )}
              {hasCarryIn && (
                <TuitionLine
                  label={<TuitionBi k="tuition.payable" vars={{ month: monthLabel }} viVars={viMonth} />}
                  // calculate-tuition's carry.payable, shown as given; never added up here.
                  value={tuitionData.payable === null ? <TuitionBi k="tuition.unavailable" className="text-right" /> : formatVND(tuitionData.payable)}
                  strong
                />
              )}
              <TuitionLine label={<TuitionBi k="tuition.paid" />} value={formatVND(tuitionData.monthPayments)} />
            </dl>
          </div>

          {/* What this month's payment paid for: the function's answer, worded by sincePaidLine. */}
          {since && (
            <div
              role="note"
              className={cn(
                "rounded-hec-md border bg-hec-surface p-4",
                since.tone === "check" ? "border-hec-warn/40" : "border-hec-line",
              )}
            >
              <p className="text-hec-body text-hec-ink">{since.en}</p>
              <p lang="vi" className="mt-1 text-hec-small text-hec-ink-soft">{since.vi}</p>
            </div>
          )}
          {tuitionData.heldMessage && (
            <p className="text-hec-small text-hec-ink-soft">
              <TuitionBi k="tuition.held" />
            </p>
          )}
        </section>
      )}

      {/* H4: a payment the page already holds (Paid this month above). One line and a tick; nothing celebrates. */}
      {/* Not while the discount is unresolved: nothing may read as a settled figure then. */}
      {tuitionData.monthPayments > 0 && !unresolved && <ReceivedWithThanks />}

      {/* While the discount is open the bill sentence is inside the panel above. */}
      {!unresolved && documents}

      {tuitionData.sessionDetails && tuitionData.sessionDetails.length > 0 && (
        <Section
          title={
            // While the family discount is open, each lesson's price is the one
            // before that discount: said in the title, so nobody adds them up as the bill (R2 m9).
            <TuitionBi
              k={unresolved ? "tuition.lessonsTitle.beforeDiscount" : "tuition.lessonsTitle"}
              vars={{ month: monthLabel }}
              viVars={viMonth}
            />
          }
          size="md"
        >
          <ul className="divide-y divide-hec-line border-y border-hec-line">
            {tuitionData.sessionDetails.map((session, idx) => {
              const line = session as typeof session & { unmarked?: boolean; class_id?: string };
              const word = lessonWord(session.status, {
                unmarked: line.unmarked === true,
                held: heldOf.get(`${String(session.date).slice(0, 10)}|${line.class_id ?? ""}`),
                date: String(session.date),
                today,
              });
              return (
              <li key={idx} className="flex min-h-hec-target items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-hec-body tabular-nums text-hec-ink">{dayjs(session.date).format("D MMM YYYY")}</span>
                  {/* the lesson's state word with its Vietnamese (R5 Minor 8); Absent red with its word, as elsewhere */}
                  <StatusBadge tone={word.tone}>
                    {word.en}
                    {word.vi ? <> · <span lang="vi">{word.vi}</span></> : null}
                  </StatusBadge>
                </div>
                <span className="shrink-0 whitespace-nowrap text-hec-body tabular-nums text-hec-ink">{formatVND(session.rate)}</span>
              </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>,
  );
}
