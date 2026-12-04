import { useState, useEffect } from "react";
import { DurationVarianceNotice } from "@/components/shared/DurationVarianceNotice";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs, monthKey } from "@/lib/date";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Download, Lock, LockOpen } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  SkeletonCard,
  SkeletonRows,
  Split,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  TextLink,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import TeacherPayrollCalendar from "@/components/teacher/TeacherPayrollCalendar";
import { TeacherBankingInfo } from "@/components/teacher/TeacherBankingInfo";
import { teacherPayrollView, type TeacherPayrollView } from "@/lib/teacherPayrollView";
import { formatVND } from "@/lib/money";
import { TEACHER_PAY_FIGURE, WITHHELD } from "@/lib/copy/payrollReports";
import { payrollMissingSentence } from "@/lib/copy/teacherPayroll";

/** A figure the function decided, or a dash when it did not send one. */
const vnd = (amount: number | null) =>
  amount === null ? "—" : `${formatVND(amount)}`;

/** C4 (A38): a total calculate-payroll did not send is said in words, on the screen and in the CSV, never 0. */
const FIGURE_UNAVAILABLE = "Figure unavailable";
const csvTotal = (amount: number | null | undefined) => (amount === null ? "figure unavailable" : amount ?? 0);

/**
 * The statement's line names, here and in "What these figures are" (R10 N11: they were Title Case, "Held Sessions",
 * "Amount Earned", where the app is in sentence case and says "lessons" everywhere else in the teacher's day).
 */
const STATEMENT_LABEL = {
  held: "Lessons held",
  hours: "Hours",
  earned: "Earned",
  projected: "Projected for the month",
  lost: "Lost income",
} as const;

/** A real month no later than this one: the arrows never go past it, so neither does the address. */
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export default function TeacherPayroll() {
  const queryClient = useQueryClient();
  // The month is in the address (`?month=YYYY-MM`, R5 m10), so a refresh or a
  // shared link opens the same statement; no month = this month in Hanoi
  // (it was the browser's own clock). A value that is not a month, or is after
  // this month, falls back to this month and the address drops it.
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = monthKey();
  const rawMonth = searchParams.get("month");
  const urlMonth =
    rawMonth !== null && MONTH_RE.test(rawMonth) && rawMonth >= "2000-01" && rawMonth <= currentMonth ? rawMonth : null;
  const monthStr = urlMonth ?? currentMonth;
  const monthDate = dayjs(`${monthStr}-01`).toDate();
  useEffect(() => {
    if (rawMonth === null || urlMonth !== null) return;
    const next = new URLSearchParams(window.location.search);
    next.delete("month");
    setSearchParams(next, { replace: true });
  }, [rawMonth, urlMonth, setSearchParams]);
  // Written from the address as it is now, so nothing else in it is lost.
  const setMonthStr = (m: string) => {
    const next = new URLSearchParams(window.location.search);
    next.set("month", m);
    setSearchParams(next, { replace: true });
  };
  // Which way the month last moved; read only by the calendar block's entrance.
  const [travel, setTravel] = useState<0 | 1 | -1>(0);
  const { user } = useAuth();

  const month = monthStr;

  const { data: payrollData, isLoading, isError, error: loadError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-payroll", month, user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("Not authenticated");

      // Only the id, for the banking card and the live-update filter. The
      // rate columns are not read: every figure on this page, Lost Income
      // and the calendar's days included, is calculate-payroll's, priced at
      // the rate in force on each lesson's own date. The function finds the
      // teacher from the sign-in itself; the teacherId sent is ignored for
      // a teacher, so this page cannot ask for anyone else's pay.
      const { data: teacher } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      // A teaching assistant has this page too (TA-PAY). Same rule: the
      // function finds the TA from the sign-in and answers with their own
      // row only; the id is used here to pick that row and for live updates.
      const { data: assistant } = teacher
        ? { data: null }
        : await supabase
            .from("teaching_assistants")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();

      const staffId = teacher?.id ?? assistant?.id;
      if (!staffId) throw new Error("Not a teacher or teaching assistant");

      const { data: payrollResult, error: payrollError } = await supabase.functions.invoke("calculate-payroll", {
        body: { month, teacherId: staffId },
      });

      if (payrollError) throw payrollError;

      return {
        view: teacherPayrollView(payrollResult, staffId) as TeacherPayrollView,
        // Banking details are keyed by teacher_id; a TA has none here.
        teacherId: teacher?.id ?? null,
        assistantId: assistant?.id ?? null,
      };
    },
  });

  // Real-time subscription for sessions changes
  useEffect(() => {
    const teacherId = payrollData?.teacherId;
    const assistantId = payrollData?.assistantId;
    if (!teacherId && !assistantId) return;

    // A TA's lessons are the session_participants rows naming them.
    const channel = supabase
      .channel('teacher-sessions-changes')
      .on(
        'postgres_changes',
        teacherId
          ? { event: '*', schema: 'public', table: 'sessions', filter: `teacher_id=eq.${teacherId}` }
          : { event: '*', schema: 'public', table: 'session_participants', filter: `teaching_assistant_id=eq.${assistantId}` },
        () => {
          // Invalidate query when sessions change
          queryClient.invalidateQueries({ queryKey: ["teacher-payroll", month] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [payrollData?.teacherId, payrollData?.assistantId, month]);

  const prevMonth = () => {
    const newMonth = dayjs(`${month}-01`).subtract(1, "month").format("YYYY-MM");
    setTravel(-1);
    setMonthStr(newMonth);
  };

  const nextMonth = () => {
    const next = dayjs(`${month}-01`).add(1, "month").format("YYYY-MM");
    if (next <= currentMonth) {
      setTravel(1);
      setMonthStr(next);
    }
  };

  const handleMonthChange = (date: Date) => {
    const newMonth = dayjs(date).format("YYYY-MM");
    // The arrows stop at this month; so does a date chosen in the calendar.
    if (newMonth <= currentMonth) setMonthStr(newMonth);
  };

  const exportPayroll = () => {
    const view = payrollData?.view;
    const sessions = view?.sessions || [];

    // Every column is the function's: the rate is the one each lesson was
    // priced at (blank on a deploy that does not report it yet), not the
    // teacher row's rate of today.
    const csv = [
      ["Date", "Class", "Start Time", "End Time", "Status", "Duration (hrs)", "Paid", "Rate", "Amount"].join(","),
      ...sessions.map((s) => {
        const hours = s.minutes === null ? "" : (s.minutes / 60).toFixed(2);
        return [
          s.date,
          s.className,
          s.startTime,
          s.endTime,
          s.status,
          hours,
          s.payRateType === null ? "" : s.payRateType === "per_session" ? "Per session" : "Per hour",
          s.rateVnd ?? "",
          s.amount ?? "",
        ].join(",");
      }),
      ["", "", "", "", "", "", "", "Held Total", csvTotal(view?.earned)].join(","),
      ["", "", "", "", "", "", "", "Projected", csvTotal(view?.stillToCome)].join(","),
      ["", "", "", "", "", "", "", "Total Projected", csvTotal(view?.projectedTotal)].join(",")
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthLabel = dayjs(month).format("MMMM YYYY");

  // The month controls and the CSV, the same in every state. The CSV is
  // offered once the function has answered (it used to be missing while
  // loading, and after a failure it wrote a file of zeros).
  // R13 N9: one row at every width, the month arrows then Export CSV (pushed to the row's end on a phone). On a phone
  // Export was a full-width row of its own above the statement, one of the things a teacher scrolled past to reach Earned.
  const headerActions = (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" onClick={prevMonth} aria-label="Previous month" className="min-h-hec-target min-w-hec-target">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        onClick={nextMonth}
        aria-label="Next month"
        className="min-h-hec-target min-w-hec-target"
        disabled={dayjs(month).add(1, "month").format("YYYY-MM") > currentMonth}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button onClick={exportPayroll} variant="outline" size="sm" className="ml-auto min-h-hec-target sm:ml-1" disabled={isLoading || isError || (!payrollData?.view?.found && !payrollData?.view?.answered)}>
        <Download className="h-4 w-4 mr-2" aria-hidden="true" />
        Export CSV
      </Button>
    </div>
  );

  const header = (
    <PageHeader
      eyebrow="Payroll"
      title={monthLabel}
      description="Every figure on this page is worked out by the school's payroll, at the rate in force on each lesson's own date."
      actions={headerActions}
    />
  );

  if (isLoading) {
    return (
      <Layout title="Payroll">
        <Page variant="workspace">
          {header}
          <div className="space-y-6">
            <p className="text-hec-small text-hec-ink-soft" role="status">Loading payroll for {monthLabel}…</p>
            <SkeletonCard figure lines={3} label="Loading your statement" />
            <SkeletonCard lines={4} label="Loading the calendar" />
            <Surface padding="sm">
              <SkeletonRows rows={5} label="Loading your lessons" />
            </Surface>
          </div>
        </Page>
      </Layout>
    );
  }

  if (isError) {
    return (
      <Layout title="Payroll">
        <Page variant="workspace">
          {header}
          <ErrorState
            title={`Unable to load payroll data for ${monthLabel}`}
            body={
              <>
                {loadError instanceof Error ? loadError.message : "The payroll service did not answer."}
                {" "}No figures are shown rather than figures that might be wrong.
              </>
            }
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        </Page>
      </Layout>
    );
  }

  // Every figure is calculate-payroll's, through teacherPayrollView. In a
  // closed month the totals are what the month was paid at.
  const view = payrollData?.view;
  const heldSessionsCount = view?.heldSessions ?? 0;
  const totalHours = view?.totalHours ?? 0;
  const totalEarned = view ? view.earned : 0;
  const earnedText = formatVND(totalEarned, { fallback: FIGURE_UNAVAILABLE });
  const totalProjected = view ? view.projectedTotal : 0;
  const projectedText = formatVND(totalProjected, { fallback: FIGURE_UNAVAILABLE });
  const projectedEarnings = view ? view.stillToCome : 0;
  const scheduledSessionsCount = view?.scheduledSessions ?? 0;
  // R11 N3: the line under "Projected for the month". With the amount unavailable it says the lessons and that their
  // amount is unavailable, never "Figure unavailable from 2 scheduled lessons" (the fallback put where an amount goes).
  const scheduledLessons = `${scheduledSessionsCount} ${scheduledSessionsCount === 1 ? "lesson" : "lessons"}`;
  const stillToComeUnavailable = scheduledSessionsCount === 0
    ? "No lessons still scheduled"
    : `${scheduledLessons} still scheduled; their amount is unavailable`;
  const lostIncome = view?.lostIncome ?? null;
  // R12 N2: why a figure below reads "Figure unavailable", said once under the statement's title and naming ONLY what
  // payroll did not send (C8's "this month's amounts" stood over a Lost income payroll had sent). The same tests as the
  // lines themselves: Earned's text, the scheduled lessons' amount, Lost income.
  const missingSentence = view?.found
    ? payrollMissingSentence({ earned: earnedText === FIGURE_UNAVAILABLE, scheduled: projectedEarnings === null, lost: lostIncome === null })
    : null;

  // Payroll counted lessons but sent no list of them: said in words, never shown as "no lessons".
  const listMissing = !!view?.found && (view?.sessions.length ?? 0) === 0 && heldSessionsCount + scheduledSessionsCount > 0;

  const discrepancyCount = view?.discrepancyCount ?? 0;
  const varianceAmount = view?.varianceAmount ?? 0;

  // A closed month whose lessons changed after the close: the per-lesson and
  // per-day amounts are withheld by teacherPayrollView (null); said in words
  // here, beside the calendar and above the lesson list.
  const withheld = !!view?.closed && !view.perSessionAvailable;
  const sessionsId = "teacher-payroll-sessions";

  /** The amount cell / line: the function's figure, or "Figure unavailable" (withheld) in words for screen readers. */
  const missingWord = withheld ? "Figure withheld for this closed month" : "Figure unavailable";
  const lessonAmount = (amount: number | null) =>
    amount === null
      ? <span title={missingWord}><span aria-hidden="true">—</span><span className="sr-only">{missingWord}</span></span>
      : `${formatVND(amount)}`;

  // What each line of the statement counts, beside the statement from lg and
  // under it on a phone (the figures are read first). The labels are the
  // statement's own (STATEMENT_LABEL): sentence case, and "lessons", the word
  // of the teacher's whole day (R10 N11). The CSV keeps its column names.
  const definitions = (
    <Section title="What these figures are" as="h3" size="md" divided={false}>
      <dl className="space-y-3 text-hec-small">
        <div>
          <dt className="font-medium text-hec-ink">{STATEMENT_LABEL.held}</dt>
          <dd className="text-hec-ink-soft">{TEACHER_PAY_FIGURE.held}</dd>
        </div>
        <div>
          <dt className="font-medium text-hec-ink">{STATEMENT_LABEL.hours}</dt>
          <dd className="text-hec-ink-soft">{TEACHER_PAY_FIGURE.hours}</dd>
        </div>
        <div>
          <dt className="font-medium text-hec-ink">{STATEMENT_LABEL.earned}</dt>
          <dd className="text-hec-ink-soft">{view?.closed ? TEACHER_PAY_FIGURE.earnedClosed : TEACHER_PAY_FIGURE.earnedOpen}</dd>
        </div>
        <div>
          <dt className="font-medium text-hec-ink">{STATEMENT_LABEL.projected}</dt>
          <dd className="text-hec-ink-soft">{TEACHER_PAY_FIGURE.projected}</dd>
        </div>
        <div>
          <dt className="font-medium text-hec-ink">{STATEMENT_LABEL.lost}</dt>
          <dd className="text-hec-ink-soft">{TEACHER_PAY_FIGURE.lost}</dd>
        </div>
      </dl>
    </Section>
  );

  return (
    <Layout title="Payroll">
      <Page variant="workspace">
        {header}

        {view?.closed && (
          <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft" role="status">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
            <span>
              This month is closed: Earned is what it was paid at; the projection and lost income are worked out today.
              {withheld && ` ${WITHHELD.teacher}`}
            </span>
          </p>
        )}
        {view?.monthLocked && !view.closed && (
          <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft" role="status">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
            <span>This month is closed, but nothing was recorded for you when it closed: the figures below are calculated now, not what was paid.</span>
          </p>
        )}
        {view?.found && !view.monthLocked && (
          <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
            <LockOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
            <span>This month is open: the figures change as lessons are held, cancelled or corrected, until payroll closes it.</span>
          </p>
        )}

        {/* The teacher sees this too: it is their pay that is affected, and
            they are usually the first to know which length is correct. */}
        <DurationVarianceNotice
          variant="block"
          count={discrepancyCount}
          varianceAmount={varianceAmount}
        />

        {!view?.found ? (
          view?.answered ? (
            <EmptyState
              title={`No paid lessons for you in ${monthLabel}`}
              body="Payroll answered for this month and has no lessons of yours in it."
            />
          ) : (
            <ErrorState
              title={`Unable to load payroll data for ${monthLabel}`}
              body="Payroll did not send figures for this month. No figures are shown rather than figures that might be wrong."
              onRetry={() => { void refetch(); }}
              retrying={isFetching}
            />
          )
        ) : (
          <>
            <Split
              phoneOrder="main-first"
              ratio="7-5"
              asideLabel="What these figures are"
              main={
                <Section
                  title={`Statement for ${monthLabel}`}
                  description={`${view.closed ? "Earned is as paid when payroll closed the month; the lines under it are worked out today." : "What payroll has for you so far this month."}${
                    // Said once, why the figures below read "Figure unavailable" (R11 N3), naming only those (R12 N2).
                    missingSentence ? ` ${missingSentence}` : ""
                  }`}
                  divided={false}
                >
                  <Surface>
                    <dl className="space-y-3 text-hec-body text-hec-ink">
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">{STATEMENT_LABEL.held}</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">{heldSessionsCount}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">{STATEMENT_LABEL.hours}</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">{totalHours.toFixed(1)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3">
                        <dt className="min-w-0 font-semibold">{STATEMENT_LABEL.earned}</dt>
                        {/* A figure the function did not send is a quiet line at body size, never an h1-sized string (R7 N7, R9). */}
                        {/* R13 N9: kept on one line (`shrink-0 whitespace-nowrap`, the label gives way instead), as the
                            projection's below, so the two unavailable figures are drawn one way at every width. */}
                        {earnedText === FIGURE_UNAVAILABLE ? (
                          <dd className="ml-auto shrink-0 whitespace-nowrap text-right text-hec-body font-normal text-hec-ink-soft">{FIGURE_UNAVAILABLE}</dd>
                        ) : (
                          <dd className="shrink-0 whitespace-nowrap text-hec-h1 font-semibold tabular-nums">{earnedText}</dd>
                        )}
                      </div>
                    </dl>

                    {/* C11 (R14 N6): the projection's and lost income's captions are a line of their own under the label and
                        the figure, the card's full width (`basis-full` in a wrapping row). Inside the label, beside a figure
                        kept on one line (R13 N9), they were squeezed into a 120 px column at 375: "Projected for the" /
                        "month" / "2 lessons still" / … six lines. The label keeps its line too: when label and figure do not
                        fit side by side, the figure takes the next line at the right edge (`ml-auto`), still one line. */}
                    <dl className="mt-6 space-y-3 border-t border-hec-line pt-4 text-hec-body text-hec-ink">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <dt className="min-w-0 text-hec-ink-soft">{STATEMENT_LABEL.projected}</dt>
                        {/* An unavailable figure is drawn as Earned's is: quiet, body size, soft ink (R11 N3). Before, the
                            same words were soft under Earned and full ink like a figure here. */}
                        {/* R13 N9: one line at 768 too ("Figure" / "unavailable" broke beside the two-line caption). */}
                        {projectedText === FIGURE_UNAVAILABLE ? (
                          <dd className="ml-auto shrink-0 whitespace-nowrap text-right text-hec-body font-normal text-hec-ink-soft">{FIGURE_UNAVAILABLE}</dd>
                        ) : (
                          <dd className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{projectedText}</dd>
                        )}
                        <dd className="basis-full text-pretty text-hec-small tabular-nums text-hec-ink-soft">
                          {projectedEarnings === null ? (
                            stillToComeUnavailable
                          ) : (
                            <><span className="whitespace-nowrap">{`+${formatVND(projectedEarnings)}`}</span> from {scheduledSessionsCount} scheduled {scheduledSessionsCount === 1 ? "lesson" : "lessons"}</>
                          )}
                        </dd>
                      </div>
                      {/* Money that is not pay: a plain row under a hairline, ink-soft, with its caption. It was a
                          warn-tinted card inside the card, the most coloured thing on the statement (R10 N11); Earned
                          is the statement's one emphasis. */}
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-hec-line pt-3 text-hec-ink-soft">
                        <dt className="min-w-0">{STATEMENT_LABEL.lost}</dt>
                        <dd className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{vnd(lostIncome?.amount ?? null)}</dd>
                        <dd className="basis-full text-pretty text-hec-small tabular-nums">
                          {lostIncome
                            // C8 (R11 Minor 6): no made-up "0 h" when payroll sent no hours for them: the bracket is left out.
                            ? `${lostIncome.sessions} ${lostIncome.sessions === 1 ? "lesson" : "lessons"} cancelled${lostIncome.quantityLabel ? ` (${lostIncome.quantityLabel})` : ""}, not part of your pay`
                            : FIGURE_UNAVAILABLE}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4">
                      <TextLink href={`#${sessionsId}`} arrow>See the lessons behind these figures</TextLink>
                    </div>
                  </Surface>
                </Section>
              }
              aside={definitions}
            />

            <TeacherPayrollCalendar
              sessions={view.sessions}
              earnedByDate={view.earnedByDate}
              month={monthDate}
              onMonthChange={handleMonthChange}
              travel={travel}
              listMissing={listMissing}
              withheld={withheld}
            />

            <Section id={sessionsId} className="scroll-mt-24" title="Lesson details" description={`Every lesson payroll counts for ${monthLabel}: held ones are paid, scheduled ones are still to come.`}>
              {withheld && !listMissing && view.sessions.length > 0 && (
                <p className="mb-4 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink" role="note">
                  {WITHHELD.short}
                </p>
              )}
              {listMissing ? (
                <EmptyState
                  compact
                  title="The lesson list was not sent"
                  body={`Payroll sent the totals for ${monthLabel} (${heldSessionsCount} held, ${scheduledSessionsCount} scheduled) but not the lessons behind them. The totals above stand; the list appears here once payroll sends it.`}
                  action={
                    <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => { void refetch(); }} disabled={isFetching}>
                      {isFetching ? "Asking again…" : "Ask payroll again"}
                    </Button>
                  }
                />
              ) : view.sessions.length === 0 ? (
                <EmptyState compact title="No lessons scheduled for this month" body="Lessons on your timetable for this month appear here." />
              ) : (
                <>
                  <div className="hidden sm:block">
                    <Table caption={`Your lessons in ${monthLabel}`}>
                      <Thead>
                        <tr>
                          <Th>Date</Th>
                          <Th>Class</Th>
                          <Th>Time</Th>
                          <Th>Status</Th>
                          <Th numeric>Amount</Th>
                        </tr>
                      </Thead>
                      <Tbody>
                        {view.sessions.map((session) => (
                          <Tr key={session.id} className={session.status === "Scheduled" ? "text-hec-ink-soft" : ""}>
                            <Td className="whitespace-nowrap tabular-nums">
                              {dayjs(session.date).format("D MMM YYYY")}
                            </Td>
                            <Td>{session.className}</Td>
                            <Td className="whitespace-nowrap tabular-nums">
                              {session.startTime.slice(0, 5)} - {session.endTime.slice(0, 5)}
                            </Td>
                            <Td>
                              <Badge variant={session.status === "Held" ? "outline" : "secondary"}>
                                {session.status}
                              </Badge>
                            </Td>
                            <TdNum>{lessonAmount(session.amount)}</TdNum>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden" aria-label={`Your lessons in ${monthLabel}`}>
                    {view.sessions.map((session) => (
                      <RowItem
                        key={session.id}
                        className={session.status === "Scheduled" ? "text-hec-ink-soft" : undefined}
                        title={session.className}
                        description={`${dayjs(session.date).format("D MMM YYYY")} · ${session.startTime.slice(0, 5)} - ${session.endTime.slice(0, 5)}`}
                        trailing={<span className="text-hec-body font-semibold text-hec-ink">{lessonAmount(session.amount)}</span>}
                        fields={[
                          {
                            label: "Status",
                            value: (
                              <Badge variant={session.status === "Held" ? "outline" : "secondary"}>
                                {session.status}
                              </Badge>
                            ),
                          },
                        ]}
                      />
                    ))}
                  </RowList>
                </>
              )}
            </Section>
          </>
        )}

        {payrollData?.teacherId && <TeacherBankingInfo teacherId={payrollData.teacherId} />}
      </Page>
    </Layout>
  );
}
