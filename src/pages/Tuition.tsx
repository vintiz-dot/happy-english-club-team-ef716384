import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { dayjs } from "@/lib/date";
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
import { shellStudentsQuery } from "@/hooks/useShellQueries";
import { sincePaidLine } from "@/lib/sincePaidLine";
import { familyTuitionCopy, type FamilyTuitionCopyKey } from "@/lib/copy/familyTuition";
import { fill } from "@/lib/copy/student";
import { Page, EmptyState, ErrorState, StatusBadge, Section, NAME } from "@/components/aurelia";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { SiblingLinks, type SiblingLinkChild } from "@/components/family/SiblingLinks";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import {
  CHILD_PARAM,
  answerIsFor,
  monthFromAddress,
  resolveChild,
  type Roster,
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
 */
function ChildTuition() {
  const { user } = useAuth();
  const { studentId: selected, setStudentId, isHydrated } = useStudentProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = dayjs().format("YYYY-MM");
  const month = monthFromAddress(searchParams.get("month"), currentMonth) ?? currentMonth;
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

  // This login's own children: the shell's lookup (ProfileSwitcher and ProfilePicker ask the same cached question).
  const roster = useQuery({
    ...shellStudentsQuery(user?.id ?? ""),
    enabled: !!user && isHydrated === true,
  });
  const answer = roster.data;
  const rosterState: Roster =
    !user || isHydrated !== true
      ? { status: "pending" }
      : answer && answer.complete
        ? { status: "ready", ids: (answer.students ?? []).map((s: { id: string }) => String(s.id)) }
        : roster.isError || answer?.complete === false
          ? { status: "failed" }
          : { status: "pending" };
  const kids: SiblingLinkChild[] =
    answer && answer.complete
      ? (answer.students ?? []).map((s: { id: string; full_name?: string | null; date_of_birth?: string | null }) => ({
          id: String(s.id),
          full_name: s.full_name ?? "",
          date_of_birth: s.date_of_birth ?? null,
        }))
      : [];

  const hasChildParam = searchParams.has(CHILD_PARAM);
  const choice = resolveChild({ linked: searchParams.get(CHILD_PARAM), selected, roster: rosterState });
  const studentId = choice.kind === "child" ? choice.id : undefined;
  const linkIgnored = (choice.kind === "child" || choice.kind === "none") && choice.linkIgnored;

  // The app's one selection follows the child on screen (Back to the other child, a shared link, the only child).
  useEffect(() => {
    if (studentId && studentId !== selected) setStudentId(studentId);
  }, [studentId, selected, setStudentId]);

  // Once a child is shown, the address names it (replace: no new history step), so a switch from the header swaps it
  // (ProfileSwitcher) and Back returns here. A link this account does not have is left as it was opened.
  useEffect(() => {
    if (!studentId || hasChildParam) return;
    setSearchParams(
      (prev) => {
        if (prev.has(CHILD_PARAM)) return prev;
        const next = new URLSearchParams(prev);
        next.set(CHILD_PARAM, studentId);
        return next;
      },
      { replace: true },
    );
  }, [studentId, hasChildParam, setSearchParams]);

  // calculate-tuition, exactly as before; keyed by child and month.
  const { data, isError, refetch, isFetching } = useStudentMonthFinance(studentId, month);
  // The late-answer guard: only an answer for the child and month on screen is drawn.
  const tuitionData = answerIsFor(data, studentId, month) ? data : undefined;

  const monthLabel = dayjs(month).format("MMMM YYYY");
  // The Vietnamese lines carry the month as numbers ("tháng 11/2026"), never an English month name.
  const viMonthLabel = dayjs(month).format("MM/YYYY");
  const viMonth = { month: viMonthLabel };
  const childName = studentId ? kids.find((k) => k.id === studentId)?.full_name || null : null;
  // The live region below speaks only after a real switch of child (not on opening the page or changing the month).
  const switched = useChildSwitched(childName ? studentId : null);

  // Month control, the account's children (two or more), then the child's full name: the page's anchor, on screen
  // before the statement and through a switch (DS s.14: what is owed is found in one second).
  const header = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthPicker value={month} onChange={setMonth} maxMonth={currentMonth} />
      </div>
      {kids.length > 1 && (choice.kind === "child" || choice.kind === "none") ? (
        <SiblingLinks kids={kids} currentId={studentId ?? ""} />
      ) : null}
      <header className="space-y-2">
        <p className="text-hec-body text-hec-ink-soft">
          <TuitionBi k="tuition.forMonth" vars={{ month: monthLabel }} viVars={viMonth} />
        </p>
        {choice.kind === "waiting" ? (
          // Identity first: until this account's children are read, the name's place is held, never guessed.
          <h1 className="font-display text-hec-display font-medium text-hec-ink">
            <span className="sr-only">{familyTuitionCopy["tuition.title"].en}</span>
            <span aria-hidden="true" className="hec-skeleton block h-10 w-2/3 max-w-sm rounded-hec-sm bg-hec-sunken" />
          </h1>
        ) : (
          <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink")}>
            {childName ?? <TuitionBi k="tuition.title" />}
          </h1>
        )}
        {/* Said once when the child on the page changes (the heading changes with it); silent on the first load. */}
        <p className="sr-only" aria-live="polite">
          {switched && childName ? fill(familyTuitionCopy["tuition.showing"].en, { name: childName }) : ""}
        </p>
      </header>
      {linkIgnored ? (
        <p role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
          <FamilyBi k="link.notThisAccount" viClassName="text-hec-caption text-hec-ink-faint" />
        </p>
      ) : null}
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

  if (choice.kind === "unconfirmed") {
    return frame(
      <ErrorState
        as="h2"
        title={<FamilyBi k="link.unconfirmed" viClassName="text-hec-small" />}
        body={<FamilyBi k="link.unconfirmedBody" viClassName="text-hec-caption" />}
        onRetry={() => { void roster.refetch(); }}
        retrying={roster.isFetching}
        retryLabel={biText("home.retry")}
        retryingLabel={biText("home.retrying")}
      />,
    );
  }

  if (!studentId) {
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
    return frame(<TuitionStatementSkeleton label={fill(familyTuitionCopy["tuition.loading"].en, { month: monthLabel })} />);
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

  if (tuitionData.totalAmount === 0) {
    return frame(
      <>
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

  return frame(
    <>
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
            {tuitionData.sessionDetails.map((session, idx) => (
              <li key={idx} className="flex min-h-hec-target items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-hec-body tabular-nums text-hec-ink">{dayjs(session.date).format("D MMM YYYY")}</span>
                  <StatusBadge tone={session.status === "Held" ? "success" : "neutral"}>{session.status}</StatusBadge>
                </div>
                <span className="shrink-0 whitespace-nowrap text-hec-body tabular-nums text-hec-ink">{formatVND(session.rate)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>,
  );
}
