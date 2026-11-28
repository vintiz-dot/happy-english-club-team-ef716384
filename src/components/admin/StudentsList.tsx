import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatars";
import { inputErrorText, needsInputDialog } from "@/lib/moneyInputs";
import { previewMoneyChange } from "@/components/admin/money-guard/api";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import {
  EmptyState,
  ErrorState,
  RowActions,
  RowItem,
  RowList,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface StudentsListProps {
  searchQuery?: string;
  sortBy?: string;
  filterClass?: string;
  /** Show the inactive children instead of the active ones. */
  showInactive?: boolean;
  /** Only the children with no date of birth, among the rows held (nothing is fetched for it). */
  noDobOnly?: boolean;
  /** The page's "New student" action, offered when there are no students at all. */
  onCreate?: () => void;
  /** "Clear filters" in the filtered-empty state. */
  onClearFilters?: () => void;
  /** Tells the page what is on screen, for its result count; undefined while there are no rows yet. */
  onSummary?: (summary: { shown: number; noDob: number } | undefined) => void;
}

const BUTTON_QUIET_TEXT = "px-3 text-hec-small";

export function StudentsList({
  searchQuery = "",
  sortBy = "name-asc",
  filterClass = "all",
  showInactive = false,
  noDobOnly = false,
  onCreate,
  onClearFilters,
  onSummary,
}: StudentsListProps) {
  const queryClient = useQueryClient();
  // Carry: the pressed row's name travels to the profile heading. Only that row holds the name.
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState<string | null>(null);

  const { data: students, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["students-list", searchQuery, sortBy, filterClass, showInactive],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from("students")
        .select(`
          *,
          families:family_id(name),
          enrollments(class_id, start_date, classes!inner(name, is_active))
        `)
        .eq("enrollments.classes.is_active", true)
        .is("enrollments.end_date", null);

      if (showInactive) {
        query = query.eq("is_active", false);
      } else {
        query = query.eq("is_active", true);
      }

      // Apply class filter
      if (filterClass && filterClass !== "all") {
        query = query.eq("enrollments.class_id", filterClass);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Error fetching students:", error);
        throw error;
      }

      // Client-side filtering
      let filtered = data || [];

      // Search filter
      if (searchQuery) {
        const lower = searchQuery.toLowerCase();
        filtered = filtered.filter(
          (s) =>
            s.full_name?.toLowerCase().includes(lower) ||
            s.email?.toLowerCase().includes(lower) ||
            (s.families as any)?.name?.toLowerCase().includes(lower) ||
            s.id?.toLowerCase().includes(lower)
        );
      }

      // Sort
      if (sortBy === "name-asc") {
        filtered.sort((a, b) => a.full_name.localeCompare(b.full_name));
      } else if (sortBy === "name-desc") {
        filtered.sort((a, b) => b.full_name.localeCompare(a.full_name));
      } else if (sortBy === "updated") {
        filtered.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      } else if (sortBy === "enrollment") {
        filtered.sort((a, b) => {
          const aDate = (a.enrollments as any)?.[0]?.start_date || "9999-12-31";
          const bDate = (b.enrollments as any)?.[0]?.start_date || "9999-12-31";
          return bDate.localeCompare(aDate);
        });
      }

      return filtered;
    },
  });

  // D4 step 3B (b.5): deactivating a child ends their open enrolments today
  // (a database trigger does it). The button asks the server first what that
  // reaches ('enrollment' / 'end_all'). The usual answer is nothing - the
  // child is deactivated as before. When this month's bill is already signed
  // off, the dialog asks for a reason, ends the enrolments through the
  // checked path, and only then deactivates.
  // The active flag itself is a money input too (review N-2: the family
  // discount counts only active children, for every month it is worked out
  // for), so it goes through ('family_link', 'set_active') as the signed-in
  // admin: at once when nothing billed is reached - a child with no sibling,
  // the usual case - and with its own reason dialog when it is.
  const setActive = async (studentId: string, isActive: boolean): Promise<"done" | "dialog"> => {
    const r = await money.run({ entity: "family_link", op: "set_active", args: { student_id: studentId, is_active: isActive } });
    if (r.status === "refused") throw new Error(r.message);
    return r.status === "dialog" ? "dialog" : "done";
  };
  const deactivated = () => {
    queryClient.invalidateQueries({ queryKey: ["students-list"] });
    toast.success("Student deactivated successfully");
  };
  const reactivated = () => {
    queryClient.invalidateQueries({ queryKey: ["students-list"] });
    toast.success("Student reactivated successfully");
  };
  const deactivating = useRef<string | null>(null);
  const money = useMoneyInput(async (_result, request) => {
    if (request.entity === "family_link") {
      // the active flag, confirmed in its own dialog
      if (request.args?.is_active === true) reactivated(); else deactivated();
      return;
    }
    // the enrolments were ended through the checked path: now the flag
    const studentId = deactivating.current;
    deactivating.current = null;
    if (!studentId) return;
    try {
      if ((await setActive(studentId, false)) === "done") deactivated();
    } catch (error: any) {
      toast.error("The enrolments were ended, but the student is still active: " + error.message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (studentId: string): Promise<"done" | "dialog"> => {
      const request = { entity: "enrollment", op: "end_all", args: { student_id: studentId } };
      const p = await previewMoneyChange(request.entity, request.op, request.args);
      if ("error" in p) throw new Error(inputErrorText(p.error.code, p.error.message));
      if (p.plan.allowed && needsInputDialog(p.plan)) {
        deactivating.current = studentId;
        money.openDialog(request, p.plan);
        return "dialog";
      }
      // nothing billed is reached by ending the enrolments (or there is none open): the flag
      return setActive(studentId, false);
    },
    onSuccess: (state) => {
      if (state === "done") deactivated();
    },
    onError: (error) => {
      toast.error("Failed to deactivate student: " + error.message);
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: async (studentId: string) => setActive(studentId, true),
    onSuccess: (state) => {
      if (state === "done") reactivated();
    },
    onError: (error) => {
      toast.error("Failed to reactivate student: " + error.message);
    },
  });


  const rows = students ?? [];
  const noDobCount = rows.filter((s) => !s.date_of_birth).length;
  const shown = noDobOnly ? rows.filter((s) => !s.date_of_birth) : rows;

  useEffect(() => {
    if (!onSummary) return;
    onSummary(students ? { shown: shown.length, noDob: noDobCount } : undefined);
  }, [onSummary, students, shown.length, noDobCount]);

  if (isLoading) {
    return <SkeletonRows rows={6} avatar figure={false} label="Loading students" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="The student list could not be loaded"
        body="Nothing has been changed. Check the connection and try again."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const classNames = (student: any): string =>
    [...new Set(((student.enrollments as any[]) ?? []).map((e: any) => e.classes?.name).filter(Boolean))].join(", ");

  const initials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const open = (e: React.MouseEvent, studentId: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    flushSync(() => setCarrying(studentId));
    carryNavigate(`/students/${studentId}`);
  };

  const rowAction = (student: any) =>
    showInactive ? (
      <Button
        variant="outline"
        size="sm"
        onClick={() => reactivateMutation.mutate(student.id)}
        disabled={reactivateMutation.isPending}
        aria-label={`Reactivate ${student.full_name}`}
      >
        {reactivateMutation.isPending ? "Saving..." : "Reactivate"}
      </Button>
    ) : (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="quiet" size="sm" className={BUTTON_QUIET_TEXT} aria-label={`Deactivate ${student.full_name}`}>
            Deactivate
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate Student</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to deactivate {student.full_name}? They can be reactivated later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(student.id)}>Deactivate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );

  const filtered = searchQuery !== "" || filterClass !== "all" || noDobOnly;

  let body: React.ReactNode;
  if (shown.length === 0) {
    body = filtered ? (
      <EmptyState
        kind="filtered"
        title="No student matches"
        body="Try a different name, another class, or clear the filters."
        action={
          onClearFilters ? (
            <Button variant="outline" onClick={onClearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      />
    ) : showInactive ? (
      <EmptyState kind="none" title="No inactive students" body="Nobody has been deactivated." />
    ) : (
      <EmptyState
        kind="none"
        title="No students yet"
        body="Add the first student to start enrolling and billing."
        action={onCreate ? <Button onClick={onCreate}>New student</Button> : undefined}
      />
    );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption={showInactive ? "Inactive students" : "Active students"}>
            <Thead>
              <tr>
                <Th>Student</Th>
                <Th>Classes</Th>
                <Th>Family</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {shown.map((student) => (
                <Tr key={student.id}>
                  <Td>
                    <div className="flex min-w-0 items-start gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarImage src={getAvatarUrl(student.avatar_url) || undefined} alt="" className="object-cover" />
                        <AvatarFallback className="bg-hec-sunken font-semibold text-hec-ink-soft">
                          {initials(student.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <Link
                          to={`/students/${student.id}`}
                          onClick={(e) => open(e, student.id)}
                          style={carrying === student.id ? { viewTransitionName: carry(`student-${student.id}`) } : undefined}
                          className="whitespace-normal break-words font-medium text-hec-ink underline-offset-4 [hyphens:none] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                        >
                          {student.full_name}
                        </Link>
                        {student.email ? <p className="break-all text-hec-ink-soft">{student.email}</p> : null}
                      </div>
                    </div>
                  </Td>
                  <Td>{classNames(student) || <span className="text-hec-ink-soft">Not enrolled</span>}</Td>
                  <Td>{(student.families as any)?.name || <span className="text-hec-ink-soft">No family</span>}</Td>
                  <Td>
                    <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                      {student.is_active ? "Active" : "Inactive"}
                    </StatusBadge>
                  </Td>
                  <Td>
                    <RowActions>{rowAction(student)}</RowActions>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label={showInactive ? "Inactive students" : "Active students"}>
          {shown.map((student) => (
            <RowItem
              key={student.id}
              to={`/students/${student.id}`}
              title={student.full_name}
              leading={
                <Avatar className="h-10 w-10">
                  <AvatarImage src={getAvatarUrl(student.avatar_url) || undefined} alt="" className="object-cover" />
                  <AvatarFallback className="bg-hec-sunken font-semibold text-hec-ink-soft">
                    {initials(student.full_name)}
                  </AvatarFallback>
                </Avatar>
              }
              trailing={
                <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                  {student.is_active ? "Active" : "Inactive"}
                </StatusBadge>
              }
              fields={[
                { label: "Classes", value: classNames(student) || "Not enrolled" },
                { label: "Family", value: (student.families as any)?.name || "No family" },
              ]}
              actions={rowAction(student)}
            />
          ))}
        </RowList>
      </>
    );
  }

  return (
    <>
      {body}
      <MoneyInputDialog
        guard={money.guard}
        subject={students?.find((s) => s.id === money.guard.request?.args?.student_id)?.full_name}
        names={Object.fromEntries((students ?? []).map((s) => [s.id, s.full_name]))}
      />
    </>
  );
}
