import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { dayjs, monthKey, todayKey } from "@/lib/date";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { AdminTuitionList } from "@/components/admin/AdminTuitionList";
import { MonthPicker } from "@/components/MonthPicker";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { InvoiceDownloadButton } from "@/components/invoice/InvoiceDownloadButton";
import { useStudentMonthFinance, formatVND } from "@/hooks/useStudentMonthFinance";
import { getPaymentStatus, ivoryTuitionStatus, type PaymentStatus } from "@/lib/tuitionStatus";
import { Badge } from "@/components/ui/badge";
import { SmartFamilyPaymentModal } from "@/components/admin/SmartFamilyPaymentModal";
import { Button } from "@/components/ui/button";
import { CalendarX2, Receipt, Wallet } from "lucide-react";
import { TuitionBi, ReceivedWithThanks } from "@/components/family/tuition/TuitionCopy";
import { TuitionLine, TuitionStatementSkeleton, UnresolvedPanel } from "@/components/family/tuition/TuitionStatement";
import { sincePaidLine } from "@/lib/sincePaidLine";
import { familyTuitionCopy, type FamilyTuitionCopyKey } from "@/lib/copy/familyTuition";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { Page, EmptyState, ErrorState, StatusBadge, Section, SkeletonRows } from "@/components/aurelia";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { SiblingLinks } from "@/components/family/SiblingLinks";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import {
  ChildHeading,
  ChildLeftNote,
  ChildLinkNote,
  ChildNamePlaceholder,
  ChildUnconfirmed,
  RetryNote,
  RosterFailedNote,
  SiblingLinksPlaceholder,
} from "@/components/family/ChildPageStates";
import {
  CHILD_PARAM,
  answerIsFor,
  asksLeftChildren,
  emptyRosterState,
  leftChildMonth,
  leftChildrenWithBills,
  leftPartView,
  leftReadOf,
  monthFromAddress,
  monthsOffered,
  normalizeChildId,
  resolveChild,
  saysAllLeft,
  soleLeftChild,
  type LeftRead,
} from "@/components/family/childSelection";
import { lessonsToCheck, lineWord, type LessonWordKey } from "@/components/family/tuitionLessonMarks";
import { useLessonMarks } from "@/components/family/tuition/useLessonMarks";
import { leftKnownFor, useLeftChildren } from "@/components/family/tuition/useLeftChildren";
import { LeftChildren, LeftOwingNote } from "@/components/family/tuition/LeftChildren";
import { AllLeftNoBills, NoChildrenLinked } from "@/components/family/AllLeftStates";
import { billShownInMonth } from "@/lib/finance/monthRoster";
import { cn } from "@/lib/utils";

/**
 * The bill's state in the family's words (the rule that picks the state is lib/tuitionStatus getPaymentStatus,
 * unchanged). C7 FAM (R10 Minor 3): the English is the family copy's too, no longer the admin badge's, so the two
 * languages say the same thing; a month the function names is written as on the rest of the statement.
 */
function familyStateWords(status: PaymentStatus, settledInMonth: string | null | undefined): { en: string; vi: string } {
  if (status === "settled_later" && settledInMonth) {
    const entry = familyTuitionCopy["tuition.state.settled_in"];
    const isMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(settledInMonth);
    return {
      en: fill(entry.en, { month: isMonth ? dayjs(settledInMonth).format("MMMM YYYY") : settledInMonth }),
      vi: fill(entry.vi, { month: isMonth ? dayjs(settledInMonth).format("MM/YYYY") : settledInMonth }),
    };
  }
  const entry = familyTuitionCopy[STATE_KEY[status] ?? "tuition.state.open"];
  return { en: entry.en, vi: entry.vi };
}

/** The family copy key of each state. */
const STATE_KEY: Record<string, FamilyTuitionCopyKey> = {
  settled: "tuition.state.settled",
  overpaid: "tuition.state.overpaid",
  settled_later: "tuition.state.settled_later",
  underpaid: "tuition.state.underpaid",
  unpaid: "tuition.state.unpaid",
  open: "tuition.state.open",
};

/**
 * A lesson line's word with its Vietnamese and tone (C2 FAM, R5 Minor 8). The tone follows the register's everywhere
 * else (Absent red, with its word). Presentation only: which lessons are listed and their prices are the function's.
 *
 * C3 FAM (R6 Major 1): WHICH word is tuitionLessonMarks.lineWord's (pure, tested). calculate-tuition sends "Present"
 * for a held lesson whose only row is the seed nobody made, so the page reads the child's own marks for those lessons
 * (useLessonMarks): "Present" (green) only for a person's mark (or a system mark with a reason, as the home counts it),
 * "No mark yet" for the seed or the function's `unmarked`, "Scheduled" for a lesson still to come, and "Held" (neutral,
 * saying nothing about attendance) for a lesson whose mark could not be checked. Late, Absent, Excused as they are.
 */
function wordFor(key: LessonWordKey, status: string): { en: string; vi: string | null; tone: "success" | "warn" | "danger" | "neutral" } {
  switch (key) {
    case "present":
      return { en: familyCopy["att.Present"].en, vi: familyCopy["att.Present"].vi, tone: "success" };
    case "late":
      return { en: familyCopy["att.Late"].en, vi: familyCopy["att.Late"].vi, tone: "warn" };
    case "absent":
      return { en: familyCopy["att.Absent"].en, vi: familyCopy["att.Absent"].vi, tone: "danger" };
    case "excused":
      return { en: familyCopy["att.Excused"].en, vi: familyCopy["att.Excused"].vi, tone: "neutral" };
    case "noMark":
      return { en: familyTuitionCopy["tuition.session.noMark"].en, vi: familyTuitionCopy["tuition.session.noMark"].vi, tone: "neutral" };
    case "scheduled":
      return { en: familyTuitionCopy["tuition.session.Scheduled"].en, vi: familyTuitionCopy["tuition.session.Scheduled"].vi, tone: "neutral" };
    case "held":
      return { en: familyTuitionCopy["tuition.session.Held"].en, vi: familyTuitionCopy["tuition.session.Held"].vi, tone: "neutral" };
    default:
      return { en: status, vi: null, tone: "neutral" };
  }
}

/** A bill holds money for a child who was not enrolled that month (lib/finance/monthRoster's one rule). */
const NOT_ENROLLED: Set<string> = new Set();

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
 *
 * C3 FAM (R6 Major 2): a child who has LEFT and whose bill, in a month this page offers, holds a charge or a payment is
 * listed in a quiet part of its own ("Children who have left", useLeftChildren: three reads as the caller) and a link
 * to them (`?student=<id>`) shows their statement under their full name, with a line saying they have left. The header
 * roster is unchanged; the app's selection is never set to a left child. R6 Major 1: the lesson words follow the
 * child's own marks (useLessonMarks). R6 Minors 3, 4, 5, 7, 9: the lead only when a child is named, the h1 says what
 * the page is for a screen reader, one Retry-note recipe, one "choose a child" line, a link this page cannot show is
 * replaced in the address by the child shown (the note stays for that child), its reason behind "Why?".
 */
function ChildTuition() {
  const { user, role, loading: authLoading } = useAuth();
  const { studentId: selected, setStudentId } = useStudentProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  // C7 FAM (R10 Minor 4): the school's month (Hanoi), not the device's, as the home's (useEmptyRoster): the two pages
  // read the same entry for the children who have left.
  const currentMonth = monthKey();
  const rawMonth = searchParams.get("month");
  const addressedMonth = monthFromAddress(rawMonth, currentMonth);

  // This login's own children: the shell's cached lookup (ProfileSwitcher and ProfilePicker ask the same question),
  // with this login's last complete answer held to NAME the child when the read fails (useFamilyRoster, C2 FAM).
  const family = useFamilyRoster();
  const { kids, live } = family;

  // C3 FAM (R6 Major 2): this family's children who have left with a bill holding money in a month the page offers.
  // Asked only once the roster answered (a failed roster names nobody new); refused or failed: nothing said or added.
  // Only a family login has children who have left (a child's own login reads none): no read, nothing to wait for.
  // R8 Minor 9: a login whose role could not be read gets the family rule here too, as the class reports do.
  // C6 FAM: the one rule the family home uses too (childSelection.asksLeftChildren).
  const leftEnabled = live && asksLeftChildren(role, authLoading);
  const offered = monthsOffered(currentMonth, addressedMonth ?? currentMonth);
  const leftQuery = useLeftChildren({ userId: user?.id, first: offered?.first ?? null, last: offered?.last ?? null, enabled: leftEnabled });
  const leftKids =
    leftQuery.data && offered
      ? leftChildrenWithBills({
          students: leftQuery.data.students,
          bills: leftQuery.data.bills,
          rosterIds: kids.map((k) => k.id),
          months: offered,
          holdsMoney: (bill) => billShownInMonth(bill, NOT_ENROLLED),
        })
      : [];
  // C4 lead (review): while the sign-in still settles the role, a link to a left child must wait, not be read as
  // "nobody has left" and replaced by a current child. C6 FAM: built by the rule the family home uses too.
  const leftIds = leftKids.map((k) => k.id);
  const left: LeftRead | undefined = !live
    ? undefined
    : leftReadOf({ settling: authLoading, asked: leftEnabled, answered: !!leftQuery.data, failed: leftQuery.isError, ids: leftIds });

  const linkedRaw = searchParams.get(CHILD_PARAM);
  const hasChildParam = searchParams.has(CHILD_PARAM);
  // C5 FAM (R8 Major 1): nobody studies now and exactly one child has left: open that child's bill directly.
  const emptyRoster = live && kids.length === 0;
  const soleLeftId = soleLeftChild({ emptyRoster, left, linked: linkedRaw, leftIds });
  const choice = resolveChild({ linked: soleLeftId ?? linkedRaw, selected, roster: family.roster, left });
  const shownId = choice.kind === "child" ? choice.id : undefined;
  const leftKid = choice.kind === "child" && choice.left ? leftKids.find((k) => k.id === choice.id) ?? null : null;
  const childName = shownId
    ? kids.find((k) => k.id === shownId)?.full_name.trim() || leftKid?.full_name.trim() || null
    : null;
  // R5 Major 1: a child's figures are asked for and drawn only under that child's full name. No name: no figures.
  const studentId = childName ? shownId : undefined;
  const unnamed = choice.kind === "unconfirmed" || (choice.kind === "child" && !childName);
  const linkIgnored = (choice.kind === "child" || choice.kind === "none") && choice.linkIgnored;
  const rosterFailed = choice.kind === "child" && choice.rosterFailed === true;
  const shownLeft = !!leftKid && !!studentId;
  // R8 Minor 1: the address names no month for a left child (the row links the child only): that child's newest month
  // with money. A month the parent picks is written to the address, so it stays when it is this month.
  const month = leftChildMonth(shownLeft ? leftKid : null, addressedMonth) ?? currentMonth;
  const setMonth = (m: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (m === currentMonth && !shownLeft) next.delete("month");
        else next.set("month", m);
        return next;
      },
      { replace: true },
    );
  };
  // R8 Major 1: every child on the account has left (the roster is empty and their bills are listed).
  // (not said twice when the one left child is already on screen under its own "has left" line)
  const allLeft = saysAllLeft({ emptyRoster, left, leftIds, shownLeftId: shownLeft ? studentId : null });
  // C6 FAM (R9 Major 1, Minor 1): what the page says with nobody studying now, decided as on the family home: "is
  // anyone linked" counts every child who has left that the read returned, not only those with a bill holding money.
  const emptyState = emptyRoster
    ? emptyRosterState({ left, leftCount: leftKids.length, leftOnRecord: leftQuery.data?.students.length ?? 0 })
    : null;
  // R8 Minor 4: a child who has left, other than the one on screen, still has something to pay.
  const owingElsewhere = leftKids.filter((k) => k.owing === "owing" && k.id !== studentId);

  // The app's one selection follows the child on screen (Back to the other child, a shared link, the only child).
  // Never a child who has left: the header, Homework and Schedule list the children studying now (R6 Major 2).
  useEffect(() => {
    if (studentId && studentId !== selected && !shownLeft) setStudentId(studentId);
  }, [studentId, selected, shownLeft, setStudentId]);

  // The address follows the page (replace: no new history step). Once a child is shown the address names it, so a
  // switch swaps it and Back returns here. A month the picker does not allow (later than this month, or not a month) is
  // shown as this month, so it leaves the address too (R5 Minor 8). C3 FAM (R6 Minor 9): a link this page cannot show
  // is replaced by the child shown, so a refresh or a copied link opens what is on screen; the note stays for that
  // child (`linkNoteFor`) until another is chosen. Only once the left children's read ANSWERED: while it is failed the
  // link is kept, so a later successful read can still open the left child it names. One update for all, so none
  // overwrites another.
  const badMonth = rawMonth !== null && monthFromAddress(rawMonth, currentMonth) === null;
  const leftAnswered = left?.status === "ready";
  const [linkNoteFor, setLinkNoteFor] = useState<string | null>(null);
  useEffect(() => {
    const addChild = !!studentId && !hasChildParam;
    const replaceChild = !!studentId && linkIgnored && leftAnswered;
    if (!addChild && !replaceChild && !badMonth) return;
    if (replaceChild && studentId) setLinkNoteFor(studentId);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (studentId && (replaceChild || (addChild && !next.has(CHILD_PARAM)))) next.set(CHILD_PARAM, studentId);
        const m = next.get("month");
        if (m !== null && monthFromAddress(m, currentMonth) === null) next.delete("month");
        return next;
      },
      { replace: true },
    );
  }, [studentId, hasChildParam, linkIgnored, leftAnswered, badMonth, currentMonth, setSearchParams]);
  useEffect(() => {
    if (linkNoteFor && studentId && studentId !== linkNoteFor) setLinkNoteFor(null);
  }, [linkNoteFor, studentId]);
  const showLinkNote = (linkIgnored && (!!childName || kids.length > 0)) || (!!linkNoteFor && linkNoteFor === studentId);

  // calculate-tuition, exactly as before; keyed by child and month.
  const { data, error: tuitionError, isError, refetch, isFetching } = useStudentMonthFinance(studentId, month);
  const waitSeconds =
    (tuitionError as { status?: unknown; retryAfterSeconds?: unknown } | null)?.status === 429
      ? Math.max(1, Math.ceil(Number((tuitionError as { retryAfterSeconds?: unknown }).retryAfterSeconds) || 60))
      : null;
  const waitBody: ReactNode =
    waitSeconds === null ? null : waitSeconds < 60 ? (
      waitSeconds === 1 ? <TuitionBi k="tuition.wait.oneSecond" /> : <TuitionBi k="tuition.wait.seconds" vars={{ seconds: String(waitSeconds) }} />
    ) : Math.ceil(waitSeconds / 60) === 1 ? (
      <TuitionBi k="tuition.wait.oneMinute" />
    ) : (
      <TuitionBi k="tuition.wait.minutes" vars={{ minutes: String(Math.ceil(waitSeconds / 60)) }} />
    );
  // The late-answer guard: only an answer for the child and month on screen is drawn.
  const tuitionData = answerIsFor(data, studentId, month) ? data : undefined;
  // R6 Major 1: the child's own marks behind the held lessons the function sends as "Present" (asked once its answer
  // for this child and month is on screen; no figure comes from it).
  const lessonMarks = useLessonMarks(tuitionData ? studentId : undefined, lessonsToCheck(tuitionData?.lessons));

  const monthLabel = dayjs(month).format("MMMM YYYY");
  // The Vietnamese lines carry the month as numbers ("tháng 11/2026"), never an English month name.
  const viMonthLabel = dayjs(month).format("MM/YYYY");
  const viMonth = { month: viMonthLabel };
  // C10 FAM (R13-FAMILY Minor 4): in a TITLE the month and its year are one unit ("December 2026", a no-break space),
  // so a balanced heading at 390 never reads "December / 2026"; the Vietnamese keeps "tháng 12/2026" whole in its copy.
  const monthTitle = monthLabel.replace(/ /g, "\u00A0");
  // ...and the Vietnamese under a serif title is set in the sans, as under every other family title
  const TITLE_VI = "font-sans text-hec-small";
  // The live region below speaks only after a real switch of child (not on opening the page or changing the month).
  const switched = useChildSwitched(childName ? studentId : null);

  // The links' row: the children studying now and, while a child who has left is on screen, that child too (current),
  // so a family with one child at the school still has a way back from the left child's bill (R6 Major 2).
  const linkKids =
    leftKid && studentId
      ? [...kids, { id: leftKid.id, full_name: leftKid.full_name, date_of_birth: null, note: { en: familyCopy["left.tabNote"].en, vi: familyCopy["left.tabNote"].vi } }]
      : kids;

  // Month control, the account's children (two or more: the page's ONE child control, the header switcher steps
  // aside here), then the child's full name: the page's anchor, on screen before the statement and through a switch
  // (DS s.14: what is owed is found in one second). The links stay at this place in the tree through a switch, so the
  // link a keyboard user pressed keeps focus.
  const header = (
    <>
      {/* C6 FAM (R9 Minor 5): the month changes a child's statement, so it is offered only when a child is shown (an
          all-left page opens on its title, its sentence and the list). No child is shown, so no picker, also when
          several children wait to be chosen above or when no child can be named: a month there changes nothing on
          screen, and the name chosen next is drawn with its picker. While the page waits to name a child (the list of
          children, or the child a link names, is still being read) its place is held, so the name does not move
          down when the picker arrives. C7 FAM (R10 Minor 4): held at the picker's own height (44 px, the trigger's
          min-h-hec-target; was 40), and no longer while an all-left page reads its children who have left: that page
          usually lists their bills with no picker, so the held row only went away again and moved the title up. */}
      {studentId ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <MonthPicker value={month} onChange={setMonth} maxMonth={currentMonth} />
        </div>
      ) : choice.kind === "waiting" ? (
        <span aria-hidden="true" className="hec-skeleton block h-11 w-[220px] max-w-full rounded-hec-md bg-hec-sunken" />
      ) : null}
      {live && linkKids.length > 1 && (choice.kind === "child" || choice.kind === "none") ? (
        <SiblingLinks kids={linkKids} currentId={studentId ?? ""} />
      ) : choice.kind === "waiting" && family.expected > 1 ? (
        // R5 Minor 8: the links' row is held while the list is read, when this login is known to have two or more
        // children, so the name does not jump down when they arrive.
        <SiblingLinksPlaceholder />
      ) : null}
      {/* The same anchor as the class reports (ChildHeading). Said once when the child on the page changes (the
          heading changes with it); silent on the first load. R6 Minor 3: the lead line only above a child's name (or
          its placeholder); with no child named the title "Tuition" says it already. */}
      <ChildHeading
        // C6 FAM (R9 Minor 7): one line (the Vietnamese after a dot, in caption size), so at 200 % zoom the lead costs
        // the figure one line, not two.
        lead={childName || choice.kind === "waiting" ? <TuitionBi k="tuition.lead" inline /> : undefined}
        title={
          choice.kind === "waiting" ? (
            // Identity first: until this account's children are read, the name's place is held, never guessed.
            <ChildNamePlaceholder label={familyTuitionCopy["tuition.title"].en} />
          ) : childName ? (
            <>
              {childName}
              {/* R6 Minor 4: what the page is stays in the heading for a screen reader too (as on the class reports) */}
              <span className="sr-only">
                {" "}
                · <span lang="vi">{fill(familyTuitionCopy["tuition.forMonth"].vi, viMonth)}</span> · {fill(familyTuitionCopy["tuition.forMonth"].en, { month: monthLabel })}
              </span>
            </>
          ) : (
            <TuitionBi k="tuition.title" />
          )
        }
        announce={switched && childName ? `${fill(familyTuitionCopy["tuition.showing"].vi, { name: childName })} · ${fill(familyTuitionCopy["tuition.showing"].en, { name: childName })}` : ""}
      />
      {/* R6 Major 2: a child who has left, shown from a bill that holds money: said under the name. */}
      {shownLeft && childName ? (
        <ChildLeftNote
          name={childName}
          // "this is their bill for <month>" only for a month whose bill holds money; otherwise only that they left
          month={leftKid?.months.includes(month) ? monthLabel : null}
          viMonth={viMonthLabel}
        />
      ) : null}
      {/* R8 Major 1: every child on the account has left: said plainly, in place of "no children are linked". */}
      {allLeft ? (
        <p role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
          <FamilyBi k="left.allLeft" viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        </p>
      ) : null}
      {/* R8 Minor 4: a child who has left still has a bill to pay; no amount here, the bill has it. */}
      {studentId && owingElsewhere.length > 0 ? <LeftOwingNote kids={owingElsewhere} /> : null}
      {/* R5 Major 1: the list of children failed, the child is named from the list read earlier: said, with Retry. */}
      {rosterFailed && childName ? (
        <RosterFailedNote name={childName} onRetry={family.retry} retrying={family.retrying} />
      ) : null}
      {/* R5 Minor 1: true for another family's child AND for the parent's own child who has left without a bill. */}
      {showLinkNote ? <ChildLinkNote name={childName} page="tuition" /> : null}
    </>
  );

  // R6 Major 2: the quiet part for the children who have left, after whatever the page shows (only once the roster
  // answered; nothing when the read was refused or failed, or there is no such child).
  // R8 Minor 5: a failed read is said only to a family this session already knew had a child who left.
  const leftReadFailedKnown = leftQuery.isError && !leftQuery.data && leftKnownFor(user?.id);
  const retryLeft = () => {
    void leftQuery.refetch();
  };
  // C6 FAM (R9 Minor 2, Minor 8): never a list of only the child on screen (a link to itself), and a failed read said
  // once: when the body already says it could not check this account's children, the part says nothing more.
  const leftPart = live
    ? leftPartView({ leftIds, shownId: studentId, failedKnown: leftReadFailedKnown, bodySaysUnchecked: emptyState === "unchecked" && !studentId })
    : "none";
  const frame = (body: ReactNode) => (
    <Layout title="Tuition">
      {/* The shell's <main> already sets the 16 px gutter, so the Page adds none of its own. */}
      <Page variant="reading" className="px-0 pt-0 sm:px-0 lg:px-0">
        {header}
        {body}
        {leftPart === "list" ? (
          <LeftChildren kids={leftKids} currentId={studentId} />
        ) : leftPart === "failed" ? (
          <LeftChildren kids={[]} currentId={studentId} readFailed={{ onRetry: retryLeft, retrying: leftQuery.isFetching }} />
        ) : null}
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
    // No child studying now (R5 Minor 8: there is no name at the top to choose from).
    if (emptyRoster) {
      // R8 Major 1: "No children are linked" belongs only to a login with NEITHER current nor left children.
      // C6 FAM: the same decision as the family home (childSelection.emptyRosterState).
      const state = emptyState ?? "noChildren";
      if (state === "pending") return frame(<TuitionStatementSkeleton label={biText("link.loadingChild")} />);
      // every child has left: the note above and the list of their bills below say it all
      if (state === "allLeft") return frame(null);
      // R9 Minor 1: they have left, and no bill of theirs holds money in the twelve months read
      if (state === "allLeftNoBills") return frame(<AllLeftNoBills students={leftQuery.data?.students ?? []} />);
      // the left read failed: it cannot be said that nobody is linked
      if (state === "unchecked") {
        return frame(
          <RetryNote onRetry={retryLeft} retrying={leftQuery.isFetching}>
            <FamilyBi k="left.allLeftUnchecked" viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
          </RetryNote>,
        );
      }
      // state "noChildren": nobody studying now and nobody who has left on record. C7 FAM: the one component that says
      // "No children are linked" (AllLeftStates.NoChildrenLinked, shared with the home, the reports, Homework and the
      // Schedule). C6 FAM: that rests on both reads (the children studying now and those who have left), so Check
      // again asks both, as on the family home.
      return frame(
        <NoChildrenLinked
          onCheckAgain={() => {
            family.retry();
            if (leftEnabled) retryLeft();
          }}
          checking={family.retrying || leftQuery.isFetching}
        />,
      );
    }
    // R6 Minor 7: the class reports' own words for the same state (one family key, a parent addressed).
    return frame(<EmptyState kind="none" title={<FamilyBi k="child.chooseAbove" viClassName="font-sans text-hec-small" />} />);
  }

  // A failed read is never "no tuition": a parent would read it as nothing owed.
  if (isError && !tuitionData) {
    return frame(
      <ErrorState
        as="h2"
        title={<TuitionBi k="tuition.failed.title" vars={{ month: monthTitle }} viVars={viMonth} viClassName={TITLE_VI} />}
        body={waitBody ?? <TuitionBi k="tuition.failed.body" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />,
    );
  }

  // This child's answer for this month is not in yet (a first visit, or just after a switch): the name above is
  // already the new child's; the statement waits for its own answer and is then drawn whole.
  if (!tuitionData) {
    // Vietnamese with the English (Vietnamese month in numbers).
    const loading = familyTuitionCopy["tuition.loading"];
    return frame(
      <TuitionStatementSkeleton label={`${fill(loading.vi, viMonth)} · ${fill(loading.en, { month: monthLabel })}`} />,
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
  // C7 FAM (R10 Minor 3): the same state, icon and tone as the admin lists, in the family's own words, so the English
  // and the Vietnamese beneath it say the same thing ("Part paid" / "Đã thanh toán một phần"; familyStateWords).
  const stateWords = familyStateWords(paymentStatus, tuitionData.settledInMonth);
  const stateLook = ivoryTuitionStatus[paymentStatus] ?? ivoryTuitionStatus.open;
  const StateIcon = stateLook.Icon;
  const statusBadge = (
    <Badge variant={stateLook.variant} className="whitespace-nowrap">
      <StateIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span lang="vi">{stateWords.vi}</span>
    </Badge>
  );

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
    <Section title={<TuitionBi k="tuition.documents" vars={{ month: monthTitle }} viVars={viMonth} viClassName={TITLE_VI} />} size="md">
      {unresolved ? (
        <p className="text-hec-body text-hec-ink-soft">
          <TuitionBi k="tuition.documents.later" />
        </p>
      ) : (
        <InvoiceDownloadButton studentId={studentId} month={month} bilingual />
      )}
    </Section>
  );

  // R5 Minor 9 (R2 check g): a background re-read failed while this answer stays on screen. The figures are still the
  // function's earlier answer, unchanged; the page says they could not be checked again, with Retry. C3 FAM (R6 Minor
  // 5): the one RetryNote recipe, the same as the roster's note.
  const refreshFailed = isError ? (
    <RetryNote onRetry={() => { void refetch(); }} retrying={isFetching}>
      {waitBody ?? <TuitionBi k="tuition.refreshFailed" />}
    </RetryNote>
  ) : null;

  if (tuitionData.totalAmount === 0) {
    // R8 Minor 2: calculate-tuition made no bill for this month (no lessons): never "the bill", never a download of one.
    const noBill = tuitionData.noBill === true && !!childName;
    return frame(
      <>
        {refreshFailed}
        {/* C9 FAM (R12 Minor 4): an icon that says what is true of the month (no lessons: a calendar crossed out; a
            bill that charges nothing: a receipt), not the "nothing here yet" inbox */}
        <EmptyState
          kind="none"
          as="h2"
          icon={noBill ? CalendarX2 : Receipt}
          title={
            noBill ? (
              // R9 Minor 4: the heading above names the child; this says only what is true of the month
              <TuitionBi k="tuition.noBill.title" vars={{ month: monthTitle }} viVars={viMonth} viClassName={TITLE_VI} />
            ) : (
              <TuitionBi k="tuition.none.title" vars={{ month: monthTitle }} viVars={viMonth} viClassName={TITLE_VI} />
            )
          }
          body={
            <>
              {noBill ? null : <TuitionBi k="tuition.none.body" />}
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
        {noBill ? null : documents}
      </>,
    );
  }

  const since = sincePaidLine(tuitionData.sincePaid);
  const hasCarryIn = tuitionData.carryInDebt > 0 || tuitionData.carryInCredit > 0;
  // "Lessons" is printed only when something sits between it and the month's total
  // (a discount, or any other difference the function reports); otherwise it would
  // repeat the same figure on the next line (R1 m5).
  const showLessonsLine = tuitionData.totalDiscount !== 0 || tuitionData.baseAmount !== tuitionData.totalAmount;
  // R6 Major 1: each line's word from the function's own lesson list (held or not) and the child's own marks (a
  // person's mark, the untouched seed, or not checked). Words only: the lines, their order and prices are the function's.
  const today = todayKey();
  const lessonLines = (tuitionData.sessionDetails ?? []).map((session) => {
    const line = session as typeof session & { unmarked?: boolean; class_id?: string };
    const w = lineWord(
      { status: session.status, date: String(session.date), class_id: line.class_id ?? null, unmarked: line.unmarked === true },
      { lessons: tuitionData.lessons, today, marks: lessonMarks.marks },
    );
    return { session, w, word: wordFor(w.key, session.status) };
  });
  const marksUnchecked = lessonLines.some((l) => l.w.unchecked);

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
                  <span className="text-hec-caption text-hec-ink-soft">
                    {stateWords.en}
                  </span>
                </div>
              )}
            </div>
            <p className="mt-2 whitespace-nowrap font-sans text-hec-display font-semibold tabular-nums text-hec-ink">{getBalanceDisplay()}</p>
          </div>

          {/* The lines that make it up, in the order the data gives (calculate-tuition's figures, as given). */}
          <div>
            <h3 className="sr-only">
              {familyTuitionCopy["tuition.lines"].vi} · {familyTuitionCopy["tuition.lines"].en}
            </h3>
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
              <p lang="vi" className="text-hec-body text-hec-ink">{since.vi}</p>
              <p className="mt-1 text-hec-small text-hec-ink-soft">{since.en}</p>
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
          id="tuition-lessons"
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
          {lessonMarks.marks.status === "pending" ? (
            // R6 Major 1: the teacher's marks are being read; the lines wait for them (one short read) rather than
            // showing a word that might change. The figures above are already the function's.
            <SkeletonRows
              rows={Math.min(Math.max(tuitionData.sessionDetails.length, 1), 6)}
              label={`${fill(familyTuitionCopy["tuition.marksChecking"].vi, viMonth)} · ${fill(familyTuitionCopy["tuition.marksChecking"].en, { month: monthLabel })}`}
            />
          ) : (
            <div className="space-y-4">
              {/* R6 Major 1: a lesson whose mark could not be checked reads "Held", never "Present"; said once. Retry
                  only when the read itself failed (it cannot help a lesson the family's read does not cover). */}
              {marksUnchecked ? (
                lessonMarks.marks.status === "failed" ? (
                  <RetryNote onRetry={lessonMarks.retry} retrying={lessonMarks.retrying}>
                    <TuitionBi k="tuition.marksUnchecked" />
                  </RetryNote>
                ) : (
                  <p role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
                    <TuitionBi k="tuition.marksUnchecked" />
                  </p>
                )
              ) : null}
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {lessonLines.map(({ session, word }, idx) => (
                  <li key={idx} className="flex min-h-hec-target items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      {/* R9 Minor 6: the date in a cell of its own width, so the state words form a column; they wrap
                          under the date only when the row cannot hold them */}
                      <span className="min-w-[6.5em] shrink-0 whitespace-nowrap text-hec-body tabular-nums text-hec-ink">{dayjs(session.date).format("D MMM YYYY")}</span>
                      {/* the lesson's state word, Vietnamese first; Absent red with its word, as elsewhere */}
                      <StatusBadge tone={word.tone}>
                        {word.vi ? <span lang="vi">{word.vi} · </span> : null}
                        {word.en}
                      </StatusBadge>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-hec-body tabular-nums text-hec-ink">{formatVND(session.rate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      )}
    </>,
  );
}
