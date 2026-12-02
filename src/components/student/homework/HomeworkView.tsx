/**
 * What the homework page draws (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5; Aurelia STU-DOING). StudentAssignments
 * keeps every hook, query, group and page of the list; this only renders them, by the child's band. It sits inside
 * <Layout> so it can read the band (age decides form, never access: every band reaches the same tabs).
 *   early   Pip, one large card, the finish line; today's tabs behind a closed "Grown-ups" disclosure
 *   young   the page as below, with the Vietnamese beneath the key labels
 *   junior  the same, the finish line, and a line about vocabulary cards only when a count is already in the cache
 *   teen    no emoji; the same page
 * The page: a serif title and ONE sentence from what it holds (how many things are open, and when the next is due),
 * then three tabs. The groups are exactly the ones `groupHomework` returns, in its order, shown as calm sections with
 * their counts. Overdue work is never red and never called late: it sits under "Waiting for you" as the next thing.
 * Four states, each its own: loading (cards shaped like the list), failed (says so, with Retry, never "all done"),
 * empty (no homework at all, or nothing handed in yet) and ready.
 */
import { useId, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  Section,
  SkeletonCard,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { PagedListControls, type usePagedList } from "@/components/shared/PagedListControls";
import { AssignmentCalendar } from "@/components/assignments/AssignmentCalendar";
import HomeworkDetailDialog from "@/components/student/HomeworkDetailDialog";
import HomeworkStreakCard from "@/components/student/HomeworkStreakCard";
import { GradeCelebration } from "@/components/student/GradeCelebration";
import { HomeworkCard } from "@/components/student/homework/HomeworkCard";
import { EarlyHomework } from "@/components/student/homework/EarlyHomework";
import { Bi } from "@/components/student/band/Bi";
import { BiText } from "@/components/student/walls/BiText";
import { useChildAudience } from "@/components/student/familyAudience";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { FinishState } from "@/components/student/home/FinishState";
import { dueKind } from "@/components/student/home/dueWords";
import { shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import { Disclosure } from "@/components/fx/Disclosure";
import { pressClass } from "@/components/fx/Pressable";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { nextAction, type HomeworkGroups, type HomeworkItem } from "@/lib/studentHomework";
import { cn } from "@/lib/utils";
import { BUTTON_SECONDARY } from "@/components/student/nova/ivory";

type Paged = ReturnType<typeof usePagedList<any>>;

/** The shell's <main> already carries the gutters and the top padding (as the home's Pages do). */
const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/** A section heading in the page's words, with its count after it. */
function Heading({ k, count }: { k: StudentCopyKey; count?: number }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-3">
      <Bi k={k} />
      {count !== undefined && <span className="font-sans text-hec-body font-normal tabular-nums text-hec-ink-soft">{count}</span>}
    </span>
  );
}

/** `lead`: this list holds the first homework on the screen, which gets the one brass button (DS s.15). */
function PagedCards({ paged, onOpen, lead = false }: { paged: Paged; onOpen: (a: any) => void; lead?: boolean }) {
  return (
    <>
      {/* STU-PAGES-R3 (R2 craft, Homework): a list of ONE is not half a row with an empty half beside it; the card
          takes the row, held to a readable width. */}
      <ul className={cn("grid gap-3 sm:gap-4", paged.slice.length === 1 ? "max-w-3xl" : "md:grid-cols-2")}>
        {paged.slice.map((a: any, i: number) => (
          <li key={a.id} className="long-list-item min-w-0">
            <HomeworkCard homework={a} index={lead && paged.page === 1 ? i : i + 1} onOpen={() => onOpen(a)} />
          </li>
        ))}
      </ul>
      <PagedListControls
        page={paged.page}
        totalPages={paged.totalPages}
        total={paged.total}
        rangeLabel={paged.rangeLabel}
        onPageChange={paged.setPage}
      />
    </>
  );
}

export interface HomeworkViewProps {
  studentId: string;
  assignments: any[];
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
  groups: HomeworkGroups;
  todoCount: number;
  latePaged: Paged;
  nextPaged: Paged;
  oldPaged: Paged;
  donePaged: Paged;
  showOldMisses: boolean;
  onToggleOldMisses: () => void;
  /** the open homework: the LIVE list's own item (looked up by the id in the URL), so a refetch updates it */
  selectedHomework: any;
  onSelectHomework: (hw: any | null) => void;
  /** C1 STU-HW: the student's own sign-in gets "Back to Home" in the dialog (a parent does not) */
  homeHref?: string;
  /** C2 STU (R5 m1): where the dialog's quiet way back goes: Home (the child came from Home) or this list */
  backTo?: "home" | "list";
  /** what to do after the open one (same rule as the home's hero), and how to open it in place */
  nextHomework?: HomeworkItem | null;
  onOpenNext?: (hw: HomeworkItem) => void;
}

export function HomeworkView(p: HomeworkViewProps) {
  const { band } = useAgeBand();
  const { en, vi, beneath } = useCopy();
  const queryClient = useQueryClient();
  const oldId = useId();
  const { assignments, groups, todoCount, isLoading, isError } = p;
  const audience = useChildAudience();
  const open = (a: any) => p.onSelectHomework(a);
  // the grade moment is up: the page's own Pip steps out (one Pip per screen)
  const [momentUp, setMomentUp] = useState(false);
  // C2 STU (R5 M2): the grade moment waits while a homework is open (the sheet would cover it), and its "See it"
  // opens the marked homework in the same sheet
  const sheetOpen = !!p.selectedHomework;
  const openById = (homeworkId: string) => {
    const hw = assignments.find((a: any) => a.id === homeworkId);
    if (hw) p.onSelectHomework(hw);
  };

  // ONE sentence from what the page holds: how many things are open, and when the next is due. STU-PAGES-R3 (m7): the
  // date words come from the first homework that is not yet past its date (the "Coming up" list), so "7 things are
  // open." still says "One is due tomorrow" when the first item on the screen is already past due. Work past its date
  // never gets date words.
  const nextItem = groups.next[0] ?? groups.late[0] ?? null;
  // C10 STU (R13 A6): the date in each language's own form, as the cards and the sheet write it ("Thu 3 Dec" over
  // "3/12"; the Vietnamese line used to carry the English date)
  const say = (t: (k: StudentCopyKey, v?: Record<string, string | number>) => string, viLine = false): string => {
    if (assignments.length === 0) return t("hwl.sub.none");
    if (todoCount === 0) return t("status.allDone");
    const first = todoCount === 1 ? t("status.openOne") : t("status.openMany", { n: todoCount });
    const due = nextItem?.due_date ? String(nextItem.due_date) : null;
    const kind = dueKind(due);
    const second =
      kind === "today" ? t("status.dueToday")
      : kind === "tomorrow" ? t("status.dueTomorrow")
      : kind === "later" && due ? t("status.dueOn", { date: viLine ? shortDateVi(due) : shortDate(due) })
      : "";
    return second ? `${first} ${second}` : first;
  };
  // R13 A5: pretty, so the line never ends on one word ("...có hạn hôm / nay.")
  const sentence = (
    <>
      <span className="block text-pretty">{say(en)}</span>
      {beneath && (
        <span lang="vi" className="block text-pretty text-hec-small text-hec-ink-soft">
          {say(vi, true)}
        </span>
      )}
    </>
  );

  const errorBlock = (
    <ErrorState
      as="h2"
      title={<Bi k="next.error" />}
      body={<Bi k="hwl.error.body" />}
      onRetry={p.refetch}
      retrying={p.isFetching}
      retryLabel={en("next.retry")}
      retryingLabel={en("next.retrying")}
    />
  );

  // The junior line about vocabulary cards: only when a count is ALREADY in the cache (no request for it).
  const cachedDue = band === "junior" ? queryClient.getQueryData<any[]>(["srs-due-cards", p.studentId]) : undefined;
  const dueCards = Array.isArray(cachedDue) ? cachedDue.length : 0;

  const finish = (
    <div className="space-y-3">
      <FinishState band={band} />
      {band === "junior" && dueCards > 0 && (
        <p className="text-center text-hec-body text-hec-ink-soft">
          <Bi k="hw.moreCards" vars={{ n: dueCards }} />
        </p>
      )}
    </div>
  );

  const tabs =
    assignments.length === 0 ? (
      <EmptyState kind="none" as="h2" title={<Bi k="hwl.empty.title" />} body={<Bi k="hwl.empty.body" />} />
    ) : (
      <UnderlineTabs
        label={en("hw.title")}
        defaultValue={todoCount > 0 ? "todo" : "done"}
        items={[
          { value: "todo", label: <Bi k="hw.tab.todo" />, count: todoCount },
          { value: "done", label: <Bi k="hw.tab.done" />, count: groups.done.length },
          { value: "calendar", label: <Bi k="hw.tab.calendar" /> },
        ]}
      >
        <UnderlineTabsContent value="todo" className="space-y-8">
          {todoCount === 0 && finish}
          {groups.late.length > 0 && (
            <Section divided={false} size="md" title={<Heading k="hwl.section.waiting" count={groups.late.length} />}>
              <PagedCards paged={p.latePaged} onOpen={open} lead />
            </Section>
          )}
          {groups.next.length > 0 && (
            <Section divided={groups.late.length > 0} size="md" title={<Heading k="hw.section.next" count={groups.next.length} />}>
              <PagedCards paged={p.nextPaged} onOpen={open} lead={groups.late.length === 0} />
            </Section>
          )}
          {groups.oldMisses.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={p.onToggleOldMisses}
                aria-expanded={p.showOldMisses}
                aria-controls={oldId}
                className={cn(BUTTON_SECONDARY, pressClass, "h-auto w-full justify-between py-3 text-left")}
              >
                <span className="min-w-0">
                  <Bi k={p.showOldMisses ? "hwl.old.hide" : "hwl.old.show"} />
                  <span className="ml-2 tabular-nums text-hec-ink-soft">{groups.oldMisses.length}</span>
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn("h-5 w-5 shrink-0 transition-transform duration-hec-tab ease-hec", p.showOldMisses && "rotate-180")}
                />
              </button>
              <Disclosure id={oldId} open={p.showOldMisses}>
                <div className="pt-1">
                  <PagedCards paged={p.oldPaged} onOpen={open} />
                </div>
              </Disclosure>
            </section>
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="done" className="space-y-4">
          {groups.done.length === 0 ? (
            <EmptyState kind="none" as="h2" title={<Bi k="hwl.done.title" />} body={<Bi k="hwl.done.body" />} />
          ) : (
            <Section divided={false} size="md" title={<Heading k="hwl.section.done" count={groups.done.length} />}>
              <PagedCards paged={p.donePaged} onOpen={open} />
            </Section>
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="calendar">
          <AssignmentCalendar
            role="student"
            onSelectAssignment={(assignment) => {
              const hw = assignments.find((h: any) => h.id === assignment.id);
              if (hw) p.onSelectHomework(hw);
            }}
          />
        </UnderlineTabsContent>
      </UnderlineTabs>
    );

  const streak: ReactNode = assignments.length > 0 ? <HomeworkStreakCard studentId={p.studentId} assignments={assignments} /> : null;
  // C1 STU-HW: the dialog holds the live item, so after a hand-in it stays on the saved result read back from the list;
  // it is drawn in every state of the page (a failed refetch after a hand-in must not take the dialog away).
  // C8 STU (R11 section 7, readback-fail-390): drawn is not enough, it must be the SAME dialog. The failed page is a
  // shorter list of siblings (no grade moment, no tabs), so without a key React met the dialog at another place, took
  // it down and built a new one: the hand-in's state was gone and the child saw an empty form ("Write my answer"), as
  // if nothing had been handed in, instead of "It is handed in, but it could not be shown yet." The key keeps it.
  const dialog = p.selectedHomework ? (
    <HomeworkDetailDialog
      key="homework-sheet"
      homework={p.selectedHomework}
      studentId={p.studentId}
      onClose={() => p.onSelectHomework(null)}
      live
      homeHref={p.homeHref}
      backTo={p.backTo}
      nextHomework={p.nextHomework ?? null}
      onOpenNext={p.onOpenNext}
      // an earlier failed read keeps react-query's error while the hand-in's own refetch runs: only a settled failure
      listFailed={isError && !p.isFetching}
      listRetrying={p.isFetching}
      onRetryList={p.refetch}
    />
  ) : null;

  if (band === "early") {
    // the one card is the home's hero: the earliest actionable homework (nextAction, C1 STU-HW)
    const card = nextAction(groups);
    return (
      <>
        {assignments.length > 0 && (
          <GradeCelebration
            studentId={p.studentId}
            assignments={assignments}
            onActiveChange={setMomentUp}
            paused={sheetOpen}
            onOpenHomework={openById}
          />
        )}
        <EarlyHomework
          ready={!isLoading && !isError}
          todoCount={todoCount}
          card={isLoading || isError ? null : card}
          onOpen={open}
          dialogOpen={!!p.selectedHomework || momentUp}
          loading={isLoading ? <SkeletonCard lines={2} label={en("next.loading")} /> : null}
          errorBlock={isError ? errorBlock : null}
          grownUps={
            <>
              {tabs}
              {streak}
            </>
          }
        />
        {dialog}
      </>
    );
  }

  // STU-PAGES-R3 (m15): a family sign-in reads "Châu's homework" (English and Vietnamese, as every family page does).
  const header = (
    <PageHeader
      title={
        audience.family ? (
          <BiText
            entry={audience.childName ? P["hw.titleFamily"] : P["hw.titleFamilyNoName"]}
            vars={audience.childName ? { name: audience.childName } : undefined}
            always
          />
        ) : (
          <Bi k="hw.title" />
        )
      }
      description={isLoading || isError ? undefined : sentence}
    />
  );

  if (isLoading) {
    return (
      <Page variant="workspace" className={FIT}>
        {header}
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2" aria-busy="true">
          <SkeletonCard lines={2} label={en("next.loading")} />
          <SkeletonCard lines={2} label={en("next.loading")} />
        </div>
      </Page>
    );
  }
  if (isError) {
    return (
      <>
        <Page variant="workspace" className={FIT}>
          {header}
          {errorBlock}
        </Page>
        {dialog}
      </>
    );
  }

  return (
    <>
      {assignments.length > 0 && (
        <GradeCelebration studentId={p.studentId} assignments={assignments} paused={sheetOpen} onOpenHomework={openById} />
      )}
      <Page variant="workspace" className={FIT}>
        {header}
        {tabs}
        {streak}
      </Page>
      {dialog}
    </>
  );
}
