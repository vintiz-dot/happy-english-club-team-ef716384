import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ClassAdminActions } from "@/components/admin/class/ClassAdminActions";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Money,
  RowActions,
  RowItem,
  RowList,
  SkeletonRows,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { Link } from "react-router-dom";
import { parseWeeklySlots } from "@/lib/classSchedule";
import { DIRECTORY_ACTIONS_CELL, DIRECTORY_NAME_LINK } from "@/components/admin/people/directoryStyles";

/** One class as the directory shows it. Built by the screen from the rows it already reads. */
export interface ClassDirectoryRow {
  id: string;
  name: string;
  /** The default teacher's name, when the screen's query reads it. */
  teacher?: string | null;
  /** Active enrolments, when the screen's query counts them. */
  students?: number;
  rate: number | null;
  /** The raw `schedule_template` and the fallback length, turned into words here. */
  scheduleTemplate: unknown;
  defaultSessionLengthMinutes?: number | null;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A figure the screen's read did not bring: a dash with a spoken reason, never a believable 0 or "No teacher". */
function NotLoaded() {
  return (
    <span className="text-hec-ink-soft" aria-label="Not loaded">
      -
    </span>
  );
}

function teacherCell(row: ClassDirectoryRow) {
  if (row.teacher === undefined) return <NotLoaded />;
  return row.teacher || <span className="text-hec-ink-soft">No teacher</span>;
}

function scheduleLines(row: ClassDirectoryRow): string[] {
  const slots = parseWeeklySlots(row.scheduleTemplate);
  if (slots.length > 0) return slots.map((s) => `${DAY[s.dayOfWeek]} ${s.startTime}-${s.endTime}`);
  return row.defaultSessionLengthMinutes ? [`${row.defaultSessionLengthMinutes} min`] : [];
}

interface ClassesDirectoryProps {
  rows: ClassDirectoryRow[] | undefined;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  onCreate?: () => void;
  /** Show the Teacher / Students columns only where the screen's query has them. */
  showTeacher?: boolean;
  showStudents?: boolean;
  /** The search, when the screen keeps it (the classes list keeps it in the address, C1 ADM-CLASSES). */
  query?: string;
  onQueryChange?: (next: string) => void;
}

/** The classes of the school as one directory: table from `sm`, row list on a phone, the four states. */
export function ClassesDirectory({
  rows,
  isLoading,
  isError,
  isFetching,
  onRetry,
  onCreate,
  showTeacher = false,
  showStudents = false,
  query: controlledQuery,
  onQueryChange,
}: ClassesDirectoryProps) {
  // A search over the rows already held: nothing is fetched for it. Kept by the screen when it passes it.
  const [ownQuery, setOwnQuery] = useState("");
  const query = controlledQuery ?? ownQuery;
  const setQuery = onQueryChange ?? setOwnQuery;
  const needle = query.trim().toLowerCase();
  const shown = (rows ?? []).filter(
    (r) => needle === "" || r.name.toLowerCase().includes(needle) || (r.teacher ?? "").toLowerCase().includes(needle),
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={5} figure={false} label="Loading classes" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="The class list could not be loaded"
        body="Nothing has been changed. Check the connection and try again."
        onRetry={onRetry}
        retrying={isFetching}
      />
    );
  } else if (shown.length === 0) {
    body =
      needle !== "" ? (
        <EmptyState
          kind="filtered"
          title="No class matches"
          action={
            <Button variant="outline" onClick={() => setQuery("")}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          kind="none"
          title="No active classes"
          body="Create the first class to start scheduling sessions."
          action={onCreate ? <Button onClick={onCreate}>New class</Button> : undefined}
        />
      );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption="Active classes">
            <Thead>
              <tr>
                <Th>Class</Th>
                {showTeacher ? <Th>Teacher</Th> : null}
                {/* Round 3 (ruling M1c): the figure is open enrolments (rows with no end date, a later
                    start included), not children enrolled today; the column says what it counts. */}
                {showStudents ? (
                  <Th numeric>Open enrolments</Th>
                ) : null}
                <Th>Schedule</Th>
                <Th numeric>Rate per session</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {shown.map((cls) => (
                <Tr key={cls.id}>
                  <Td>
                    <Link to={`/admin/classes/${cls.id}`} className={DIRECTORY_NAME_LINK}>
                      {cls.name}
                    </Link>
                  </Td>
                  {showTeacher ? (
                    <Td>{teacherCell(cls)}</Td>
                  ) : null}
                  {showStudents ? <TdNum>{cls.students === undefined ? <NotLoaded /> : cls.students}</TdNum> : null}
                  <Td className="tabular-nums">
                    {scheduleLines(cls).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </Td>
                  <TdNum>
                    <Money amount={cls.rate} />
                  </TdNum>
                  <Td className={DIRECTORY_ACTIONS_CELL}>
                    <RowActions>
                      <ClassAdminActions classId={cls.id} classLabel={cls.name} layout="menu" />
                    </RowActions>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label="Active classes">
          {shown.map((cls) => (
            <RowItem
              key={cls.id}
              to={`/admin/classes/${cls.id}`}
              title={cls.name}
              description={showTeacher ? (cls.teacher === undefined ? "Teacher not loaded" : cls.teacher || "No teacher") : undefined}
              trailing={<Money amount={cls.rate} />}
              fields={[
                ...(showStudents
                  ? [{ label: "Open enrolments", value: cls.students === undefined ? <NotLoaded /> : String(cls.students), numeric: true }]
                  : []),
                { label: "Schedule", value: scheduleLines(cls).join(", ") || "Not scheduled" },
              ]}
              actions={<ClassAdminActions classId={cls.id} classLabel={cls.name} layout="menu" />}
            />
          ))}
        </RowList>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <FilterBar
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search classes"
        placeholder="Class or teacher"
        resultCount={isLoading || isError ? undefined : shown.length}
        onReset={query !== "" ? () => setQuery("") : undefined}
      />
      {body}
    </div>
  );
}
