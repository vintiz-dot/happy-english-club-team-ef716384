import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { ModifyEnrollmentModal } from "../ModifyEnrollmentModal";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";

/** True below Tailwind's `sm` (640 px): the phone form of a table is a list. */
function useIsPhone(): boolean {
  const [phone, setPhone] = useState<boolean>(() =>
    typeof window === "undefined" ? false : window.matchMedia("(max-width: 639px)").matches,
  );
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 639px)");
    const onChange = () => setPhone(mql.matches);
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return phone;
}

const DATE_INPUT =
  "min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body tabular-nums text-hec-ink";

/**
 * The student's name, linked to their profile.
 *
 * The roster is the natural place to say "open that child" from, and these
 * names were previously plain text — the only way through was to leave the
 * class, go to Students, and search. Falls back to plain text if the embedded
 * student row is missing, so a broken join cannot produce a link to /students/.
 */
const StudentLink = ({ enrollment }: any) => {
  const studentId = enrollment.students?.id ?? enrollment.student_id;
  const name = enrollment.students?.full_name;

  if (!studentId || !name) {
    return <span className="text-hec-ink-soft">{name || "Unknown student"}</span>;
  }

  return (
    <Link
      to={`/students/${studentId}`}
      className={`${NAME} inline-flex min-h-hec-target items-center rounded-hec-sm font-medium text-hec-ink underline-offset-4 hover:underline ${FOCUS}`}
      title={`Open ${name}'s profile`}
    >
      {name}
    </Link>
  );
};

const EnrollmentRow = ({ enrollment, onUpdate, onModify, phone }: any) => {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(enrollment.start_date);
  const [saving, setSaving] = useState(false);

  // D4 step 3B (G-13): the start date goes through the checked path as the
  // signed-in admin. The server decides whether the days that move reach a
  // billed month; when they do, the dialog asks for a reason.
  const saved = () => {
    toast.success("Enrollment date updated");
    setEditing(false);
    onUpdate();
  };
  const money = useMoneyInput(saved);
  const moneyDialog = (
    <MoneyInputDialog
      guard={money.guard}
      subject={enrollment.students?.full_name}
      names={enrollment.students?.id ? { [enrollment.students.id]: enrollment.students.full_name } : undefined}
    />
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await money.run({
        entity: "enrollment",
        op: "set_start_date",
        args: { enrollment_id: enrollment.id, start_date: date },
      });
      if (r.status === "done") {
        if (r.unchanged) setEditing(false);
        else saved();
      } else if (r.status === "refused") {
        toast.error(r.message);
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to update date");
    } finally {
      setSaving(false);
    }
  };

  const name = enrollment.students?.full_name || "this child";
  const since = format(new Date(enrollment.start_date), "d MMM yyyy");

  const actions = editing ? (
    <>
      <Button className="min-h-hec-target" onClick={handleSave} disabled={saving}>
        {saving ? "Saving..." : "Save the date"}
      </Button>
      <Button
        variant="outline"
        className="min-h-hec-target"
        onClick={() => {
          setDate(enrollment.start_date);
          setEditing(false);
        }}
        disabled={saving}
      >
        Keep the date
      </Button>
    </>
  ) : (
    <>
      <Button variant="outline" className="min-h-hec-target" onClick={() => setEditing(true)}>
        Change start date
      </Button>
      <Button variant="outline" className="min-h-hec-target" onClick={() => onModify(enrollment)}>
        Modify enrolment
      </Button>
    </>
  );

  const dateField = (
    <div className="space-y-2">
      <label htmlFor={`enrollment-start-${enrollment.id}`} className="block text-hec-small font-medium text-hec-ink">
        Start date for {name}
      </label>
      <input
        id={`enrollment-start-${enrollment.id}`}
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className={`${DATE_INPUT} ${FOCUS}`}
      />
    </div>
  );

  if (phone) {
    return (
      <RowItem
        title={<StudentLink enrollment={enrollment} />}
        selected={editing}
        fields={editing ? undefined : [{ label: "Enrolled since", value: since, numeric: true }]}
        actions={
          <>
            {editing ? <div className="w-full">{dateField}</div> : null}
            {actions}
            {moneyDialog}
          </>
        }
      />
    );
  }

  return (
    <Tr selected={editing}>
      <Td className={NAME}>
        <StudentLink enrollment={enrollment} />
      </Td>
      <Td className="tabular-nums">{editing ? dateField : since}</Td>
      <Td>
        <div className="flex flex-wrap justify-end gap-2">{actions}</div>
        {moneyDialog}
      </Td>
    </Tr>
  );
};

const ClassEnrollments = ({ classId }: { classId: string }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [enrolling, setEnrolling] = useState(false);
  const [modifyingEnrollment, setModifyingEnrollment] = useState<any>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const phone = useIsPhone();
  const queryClient = useQueryClient();
  // D4 step 3B (G-13): enrolling is a checked change. From today on it is
  // tier 0 (no dialog); a start date in a month already taught opens the
  // reason dialog, one child at a time.
  const money = useMoneyInput(() => {
    queryClient.invalidateQueries({ queryKey: ["class-enrollments", classId] });
    queryClient.invalidateQueries({ queryKey: ["available-students", classId] });
  });

  // Real-time subscription for enrollment changes
  useEffect(() => {
    const channel = supabase
      .channel(`class-enrollments-admin-${classId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'enrollments',
          filter: `class_id=eq.${classId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["class-enrollments", classId] });
          queryClient.invalidateQueries({ queryKey: ["available-students", classId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [classId, queryClient]);

  const {
    data: enrollments,
    refetch: refetchEnrollments,
    isLoading: enrollmentsLoading,
    isError: enrollmentsError,
    isFetching: enrollmentsFetching,
  } = useQuery({
    queryKey: ["class-enrollments", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(`
          *,
          students(id, full_name),
          classes(name)
        `)
        .eq("class_id", classId)
        .is("end_date", null)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const {
    data: availableStudents,
    isLoading: availableLoading,
    isError: availableError,
    refetch: refetchAvailable,
    isFetching: availableFetching,
  } = useQuery({
    queryKey: ["available-students", classId],
    queryFn: async () => {
      // Get all active students
      const { data: allStudents, error: studentsError } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");

      if (studentsError) throw studentsError;

      // Get currently enrolled student IDs
      const enrolledIds = enrollments?.map((e) => e.student_id) || [];

      // Filter out enrolled students
      return allStudents?.filter((s) => !enrolledIds.includes(s.id)) || [];
    },
    enabled: !!enrollments,
  });

  const handleBulkEnroll = async () => {
    if (selected.length === 0) {
      toast.error("Please select at least one student");
      return;
    }

    setEnrolling(true);
    try {
      const out = await money.runMany(selected.map((studentId) => ({
        entity: "enrollment",
        op: "enroll",
        args: { class_id: classId, student_id: studentId, start_date: startDate },
      })));
      if (out.error) throw new Error(out.error);
      if (out.refused.length > 0) toast.error(`${out.refused.length} could not be enrolled: ${out.refused[0].message}`);
      if (out.done > 0) toast.success(`Successfully enrolled ${out.done} student(s)`);
      if (out.needReason.length > 0) {
        toast.message(`${out.needReason.length} enrolment(s) start in a month already taught: a reason is asked for each`);
      }
      // children still waiting for a reason, or refused, stay ticked
      const left = new Set([...out.needReason, ...out.refused.map((x) => x.item)].map((i) => String(i.args.student_id)));
      setSelected((prev) => prev.filter((id) => left.has(id)));
      refetchEnrollments();
    } catch (error: any) {
      console.error("Error enrolling students:", error);
      toast.error(error.message || "Failed to enroll students");
    } finally {
      setEnrolling(false);
    }
  };

  const handleToggle = (studentId: string) => {
    setSelected((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  const studentQuery = studentSearch.trim().toLowerCase();
  const visibleStudents = (availableStudents ?? []).filter(
    (s) => !studentQuery || s.full_name.toLowerCase().includes(studentQuery),
  );

  return (
    <div className="space-y-8">
      <Section
        title="Enrolled now"
        description={enrollments ? (enrollments.length === 1 ? "1 child is enrolled in this class." : `${enrollments.length} children are enrolled in this class.`) : undefined}
        divided={false}
      >
        {enrollmentsLoading ? (
          <SkeletonRows rows={5} avatar={false} figure={false} label="Loading the enrolments" />
        ) : enrollmentsError ? (
          <ErrorState
            title="The enrolments could not be loaded"
            body="This is not an empty class: the list did not arrive. Nothing was changed."
            onRetry={() => { void refetchEnrollments(); }}
            retrying={enrollmentsFetching}
          />
        ) : !enrollments?.length ? (
          <EmptyState kind="none" title="No children are enrolled yet" body="Enrol children with the form below." />
        ) : phone ? (
          <RowList>
            {enrollments.map((enrollment) => (
              <EnrollmentRow
                key={enrollment.id}
                enrollment={enrollment}
                onUpdate={refetchEnrollments}
                onModify={setModifyingEnrollment}
                phone
              />
            ))}
          </RowList>
        ) : (
          <Table caption="Children enrolled in this class now">
            <Thead>
              <tr>
                <Th>Child</Th>
                <Th>Enrolled since</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </tr>
            </Thead>
            <Tbody>
              {enrollments.map((enrollment) => (
                <EnrollmentRow
                  key={enrollment.id}
                  enrollment={enrollment}
                  onUpdate={refetchEnrollments}
                  onModify={setModifyingEnrollment}
                />
              ))}
            </Tbody>
          </Table>
        )}
      </Section>

      {modifyingEnrollment && (
        <ModifyEnrollmentModal
          open={!!modifyingEnrollment}
          onOpenChange={(open) => !open && setModifyingEnrollment(null)}
          enrollment={modifyingEnrollment}
        />
      )}

      <Section
        title="Enrol children"
        description="Choose a start date and the children to enrol. A start date in a month already taught asks for a reason for each child."
      >
        <div className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="class-enrol-start" className="block text-hec-small font-medium text-hec-ink">Start date</label>
            <Input
              id="class-enrol-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-hec-target w-full tabular-nums sm:w-56"
            />
          </div>

          {enrollmentsError && !availableStudents ? (
            <EmptyState
              kind="failed"
              compact
              title="Children cannot be listed yet"
              body="The enrolments above did not load, so who is already enrolled is not known. Try again above."
            />
          ) : availableLoading || (!availableStudents && !availableError) ? (
            <SkeletonRows rows={4} avatar={false} figure={false} label="Loading the children who can be enrolled" />
          ) : availableError ? (
            <ErrorState
              title="The children who can be enrolled could not be loaded"
              body="This is not an empty list: the names did not arrive. Nothing was changed."
              onRetry={() => { void refetchAvailable(); }}
              retrying={availableFetching}
            />
          ) : (
            <div className="space-y-3">
              <FilterBar
                query={studentSearch}
                onQueryChange={setStudentSearch}
                searchLabel="Find a child to enrol"
                placeholder="Part of a name"
                resultCount={visibleStudents.length}
                formatResultCount={(n) => (n === 1 ? "1 child can be enrolled" : `${n} children can be enrolled`)}
                onReset={studentSearch ? () => setStudentSearch("") : undefined}
              />
              {!availableStudents?.length ? (
                <EmptyState kind="none" compact title="Every active child is already enrolled" />
              ) : visibleStudents.length === 0 ? (
                <EmptyState kind="filtered" compact title="No child matches" />
              ) : (
                <ul
                  aria-label="Children who can be enrolled"
                  className="max-h-80 divide-y divide-hec-line overflow-auto rounded-hec-lg border border-hec-line bg-hec-surface"
                >
                  {visibleStudents.map((student) => (
                    <li key={student.id}>
                      <label
                        htmlFor={student.id}
                        className="flex min-h-hec-target cursor-pointer items-center gap-3 px-4 py-2 hover:bg-hec-sunken/60"
                      >
                        <Checkbox
                          id={student.id}
                          checked={selected.includes(student.id)}
                          onCheckedChange={() => handleToggle(student.id)}
                        />
                        <span className={`${NAME} flex-1 text-hec-body text-hec-ink`}>{student.full_name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <Button
            onClick={handleBulkEnroll}
            disabled={enrolling || selected.length === 0}
            className="min-h-hec-target w-full sm:w-auto"
          >
            {enrolling ? "Enrolling..." : selected.length === 1 ? "Enrol 1 child" : `Enrol ${selected.length} children`}
          </Button>
        </div>
      </Section>
      <MoneyInputDialog
        guard={money.guard}
        subject={availableStudents?.find((s) => s.id === money.guard.request?.args?.student_id)?.full_name}
        names={Object.fromEntries((availableStudents ?? []).map((s) => [s.id, s.full_name]))}
      />
    </div>
  );
};

export default ClassEnrollments;
