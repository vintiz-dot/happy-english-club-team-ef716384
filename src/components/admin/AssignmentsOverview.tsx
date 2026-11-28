import { useMemo, useState } from "react";
import { useAssignmentAnalytics } from "@/hooks/useAssignmentAnalytics";
import type { ClassStats } from "@/hooks/useAssignmentAnalytics";
import { dayjs } from "@/lib/date";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  SkeletonText,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { NAME } from "@/components/aurelia/shared";
import { Link } from "react-router-dom";
import { AssignmentGlobalView } from "./assignments/AssignmentGlobalView";
import { AssignmentByClassView } from "./assignments/AssignmentByClassView";
import { AssignmentByTeacherView } from "./assignments/AssignmentByTeacherView";
import { AssignmentByStudentView } from "./assignments/AssignmentByStudentView";

const VIEWS = [
  { value: "global", label: "Overall" },
  { value: "class", label: "By class" },
  { value: "teacher", label: "By teacher" },
  { value: "student", label: "By student" },
];

interface OversightRow {
  classId: string;
  className: string;
  teacherName: string;
  assignmentCount: number;
  handedIn: number;
  expected: number;
  waiting: number;
  /** The oldest hand-in nobody has graded yet (ISO), or null. */
  oldestWaiting: string | null;
}

/**
 * Reads only what the analytics already hold. "Waiting to be graded" and "oldest
 * waiting" use ONE definition: a hand-in whose status is "submitted" (review R1
 * minor 16; waiting used to be every hand-in minus the graded ones, so any other
 * status counted as waiting while the oldest date ignored it).
 */
function oversightRow(cs: ClassStats): OversightRow {
  let oldest: string | null = null;
  let waiting = 0;
  for (const a of cs.assignments) {
    for (const s of a.submissions) {
      if (s.status !== "submitted") continue;
      waiting += 1;
      if (s.submitted_at && (oldest === null || dayjs(s.submitted_at).isBefore(dayjs(oldest)))) oldest = s.submitted_at;
    }
  }
  return {
    classId: cs.classId,
    className: cs.className,
    teacherName: cs.teacherName,
    assignmentCount: cs.assignmentCount,
    handedIn: cs.actualSubmissions,
    expected: cs.expectedSubmissions,
    waiting,
    oldestWaiting: oldest,
  };
}

function waitingSince(iso: string | null): string {
  if (!iso) return "Nothing waiting";
  const days = dayjs().diff(dayjs(iso), "day");
  const date = dayjs(iso).format("D MMM YYYY");
  if (days <= 0) return `Since ${date} (today)`;
  return `Since ${date} (${days} ${days === 1 ? "day" : "days"})`;
}

export function AssignmentsOverview() {
  const { data, isLoading, isError, refetch, isFetching } = useAssignmentAnalytics();
  const [query, setQuery] = useState("");

  const rows = useMemo<OversightRow[]>(() => {
    if (!data) return [];
    return [...data.byClass.values()]
      .map(oversightRow)
      .sort((a, b) => {
        if (b.waiting !== a.waiting) return b.waiting - a.waiting;
        // Same count: the class whose work has waited longest first.
        if (a.oldestWaiting && b.oldestWaiting && a.oldestWaiting !== b.oldestWaiting) {
          return a.oldestWaiting < b.oldestWaiting ? -1 : 1;
        }
        return a.className.localeCompare(b.className);
      });
  }, [data]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.className.toLowerCase().includes(q) || r.teacherName.toLowerCase().includes(q));
  }, [rows, query]);

  /** The answer in one read: how many classes have work waiting, and which has waited longest. */
  const summary = useMemo(() => {
    const waitingRows = rows.filter((r) => r.waiting > 0);
    if (waitingRows.length === 0) return "No hand-in is waiting to be graded.";
    const total = waitingRows.reduce((n, r) => n + r.waiting, 0);
    let longest: OversightRow | null = null;
    for (const r of waitingRows) {
      if (r.oldestWaiting && (!longest || !longest.oldestWaiting || r.oldestWaiting < longest.oldestWaiting)) longest = r;
    }
    const head = `${total} hand-in${total === 1 ? " is" : "s are"} waiting to be graded in ${waitingRows.length} class${waitingRows.length === 1 ? "" : "es"}.`;
    if (!longest || !longest.oldestWaiting) return head;
    const days = dayjs().diff(dayjs(longest.oldestWaiting), "day");
    return `${head} The longest wait is in ${longest.className}: ${days <= 0 ? "since today" : `${days} ${days === 1 ? "day" : "days"}`}.`;
  }, [rows]);

  const header = (
    <PageHeader
      title="Assignments"
      description="Which classes have homework out, and what is waiting to be graded."
    />
  );

  if (isLoading) {
    return (
      <Page variant="workspace" enter={false}>
        {header}
        <SkeletonText lines={2} label="Loading the assignments" />
        <SkeletonRows rows={6} label="Loading the classes" />
      </Page>
    );
  }

  if (isError || !data) {
    return (
      <Page variant="workspace" enter={false}>
        {header}
        <ErrorState
          title="The assignments could not be loaded"
          body="This is not an empty list: the homework did not arrive. Nothing was changed."
          onRetry={() => {
            void refetch();
          }}
          retrying={isFetching}
        />
      </Page>
    );
  }

  return (
    <Page variant="workspace" enter={false}>
      {header}

      <Section
        title="Classes with homework"
        description="Most pieces of work waiting for a grade first. Open a class to see its homework."
        divided={false}
      >
        {rows.length === 0 ? (
          <EmptyState kind="none" title="No homework has been set yet" body="Homework appears here once a teacher sets it for a class." />
        ) : (
          <div className="space-y-4">
            <p className="max-w-prose text-hec-body text-hec-ink" aria-live="polite">{summary}</p>
            <FilterBar
              query={query}
              onQueryChange={setQuery}
              searchLabel="Search classes"
              placeholder="Class or teacher"
              resultCount={shown.length}
              formatResultCount={(n) => (n === 1 ? "1 class" : `${n} classes`)}
              onReset={query ? () => setQuery("") : undefined}
            />
            {shown.length === 0 ? (
              <EmptyState
                kind="filtered"
                title="No class matches"
                action={
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong px-4 text-hec-small font-medium text-hec-ink hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                  >
                    Clear the search
                  </button>
                }
              />
            ) : (
              <>
                <div className="hidden sm:block">
                  <Table caption="Classes with homework, and the work waiting to be graded">
                    <Thead>
                      <tr>
                        <Th>Class</Th>
                        <Th>Teacher</Th>
                        <Th numeric>Homework set</Th>
                        <Th numeric>Handed in</Th>
                        <Th numeric>Waiting to be graded</Th>
                        <Th>Oldest waiting</Th>
                      </tr>
                    </Thead>
                    <Tbody>
                      {shown.map((r) => (
                        <Tr key={r.classId}>
                          <Td className={NAME}>
                            <Link
                              to={`/admin/classes/${r.classId}?tab=homework`}
                              className="rounded-hec-sm font-medium text-hec-ink underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                            >
                              {r.className}
                            </Link>
                          </Td>
                          <Td className={NAME}>{r.teacherName}</Td>
                          <TdNum>{r.assignmentCount}</TdNum>
                          <TdNum>
                            {r.handedIn} of {r.expected}
                          </TdNum>
                          <TdNum>{r.waiting}</TdNum>
                          <Td>{waitingSince(r.oldestWaiting)}</Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </div>
                <RowList className="sm:hidden">
                  {shown.map((r) => (
                    <RowItem
                      key={r.classId}
                      title={r.className}
                      description={r.teacherName}
                      to={`/admin/classes/${r.classId}?tab=homework`}
                      fields={[
                        { label: "Homework set", value: r.assignmentCount, numeric: true },
                        { label: "Handed in", value: `${r.handedIn} of ${r.expected}`, numeric: true },
                        { label: "Waiting to be graded", value: r.waiting, numeric: true },
                        { label: "Oldest waiting", value: waitingSince(r.oldestWaiting) },
                      ]}
                    />
                  ))}
                </RowList>
              </>
            )}
            <p className="max-w-prose text-hec-caption text-hec-ink-soft">
              What this page can and cannot know: the figures come from one read of all homework, hand-ins and enrolments. A part of that read
              that is refused comes back empty rather than as an error, so a class missing here, or a count of 0, may mean it could not be
              read. Open the class to be sure.
            </p>
          </div>
        )}
      </Section>

      <Section
        title="Rates, grades and turnaround"
        description="The same homework seen four ways: the whole school, each class, each teacher and each child."
      >
        <UnderlineTabs label="Assignment views" items={VIEWS} defaultValue="global">
          <UnderlineTabsContent value="global">
            <AssignmentGlobalView
              global={data.global}
              assignments={data.assignments}
              pointBuckets={data.pointBuckets || []}
              byClass={data.byClass}
            />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="class">
            <AssignmentByClassView byClass={data.byClass} enrolledPerClass={data.enrolledPerClass} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="teacher">
            <AssignmentByTeacherView byTeacher={data.byTeacher} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="student">
            <AssignmentByStudentView
              byStudent={data.byStudent}
              assignments={data.assignments}
              homeworkPointsMap={data.homeworkPointsMap || new Map()}
            />
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Section>
    </Page>
  );
}
