import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Check, X } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  RowItem,
  RowList,
  SkeletonRows,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  StatusBadge,
  Tr,
} from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { todayKey } from "@/lib/date";

const dateOf = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * The last requests an admin decided, so a request that left the queue can still be found. Read separately from the
 * queue and never blocking it: if this read fails the queue is unaffected and a line says the history is missing.
 * The row records when it was decided and the account that decided it (resolved_by, an id); that account's name is
 * not read here, so "who" shows only that an administrator decided.
 */
function RecentlyDecided() {
  const q = useQuery({
    queryKey: ["admin-enrollment-requests-decided"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollment_requests" as any)
        .select("id, status, resolved_at, resolved_by, students(full_name), classes(name)")
        .neq("status", "pending")
        .order("resolved_at", { ascending: false, nullsFirst: false })
        .limit(8);
      if (error) throw error;
      return (data as any[]) || [];
    },
  });
  if (q.isLoading) return <SkeletonRows rows={2} label="Loading decided requests" />;
  if (q.isError) {
    return (
      <p role="alert" className="text-hec-small text-hec-ink-soft">
        The list of decided requests could not be loaded. The waiting requests are not affected.{" "}
        <button type="button" className="min-h-hec-target underline underline-offset-2" onClick={() => { void q.refetch(); }}>Try again</button>
      </p>
    );
  }
  const rows = q.data ?? [];
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="enrol-decided" className="space-y-2 border-t border-hec-line pt-4">
      <h2 id="enrol-decided" className="text-hec-h3 font-medium text-hec-ink">Recently decided</h2>
      <ul className="divide-y divide-hec-line">
        {rows.map((r: any) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
            <p className="min-w-0 flex-1 basis-60 text-hec-small text-hec-ink">
              <span className="font-medium">{r.students?.full_name ?? "A child"}</span>
              {" for "}{r.classes?.name ?? "a class"}
              <span className="block text-hec-ink-soft">
                {/* R5 Minor: "Decision date not recorded by an administrator" read as if nobody recorded it. */}
                {r.resolved_at
                  ? `Decided on ${dateOf(r.resolved_at)}${r.resolved_by ? " by an administrator" : ""}`
                  : r.resolved_by
                    ? "Decided by an administrator; the date was not recorded"
                    : "Decided; the date was not recorded"}
              </span>
            </p>
            <StatusBadge tone={r.status === "approved" ? "success" : "neutral"}>
              {r.status === "approved" ? "Approved" : r.status === "declined" ? "Declined" : String(r.status)}
            </StatusBadge>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EnrollmentRequestsManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: requests, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["admin-enrollment-requests"],
    queryFn: async () => {
      // A failed read must not look like "no requests": it is thrown so the page can say so.
      const { data, error } = await supabase
        .from("enrollment_requests" as any)
        .select("*, students(full_name), classes(name)")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as any[]) || [];
    },
  });

  const markResolved = async (requestId: string, action: "approved" | "declined") => {
    const { error } = await supabase
      .from("enrollment_requests" as any)
      .update({
        status: action,
        resolved_at: new Date().toISOString(),
        resolved_by: user?.id,
      })
      .eq("id", requestId);
    if (error) throw error;
  };
  const announce = (action: "approved" | "declined") => {
    toast({
      title: action === "approved" ? "Student enrolled" : "Request declined",
      description: action === "approved"
        ? "The student has been enrolled in the class."
        : "The request has been declined.",
    });
    queryClient.invalidateQueries({ queryKey: ["admin-enrollment-requests"] });
    queryClient.invalidateQueries({ queryKey: ["admin-enrollment-requests-decided"] });
    queryClient.invalidateQueries({ queryKey: ["students"] });
    // C2 H3: the counts of waiting requests elsewhere, so the home's queue and Reception's "Next at the desk" do not
    // still show this request when the admin goes back (both are react-query keys owned by those screens).
    queryClient.invalidateQueries({ queryKey: ["admin-alerts-queues"] });
    queryClient.invalidateQueries({ queryKey: ["reception", "enrolment-waiting"] });
  };

  // D4 step 3B (G-13): approving enrols through the checked path as the
  // signed-in admin, from today. That is tier 0 unless a bill of this month is
  // already signed off for the family; then the dialog asks for a reason. The
  // request is marked approved only AFTER the child is enrolled.
  const approving = useRef<string | null>(null);
  const money = useMoneyInput(async () => {
    const requestId = approving.current;
    approving.current = null;
    if (!requestId) return;
    try {
      await markResolved(requestId, "approved");
      announce("approved");
    } catch (err: any) {
      toast({ title: "Enrolled, but the request is still listed", description: err.message, variant: "destructive" });
    }
  });

  const resolveMutation = useMutation({
    mutationFn: async ({ requestId, action, studentId, classId }: {
      requestId: string;
      action: "approved" | "declined";
      studentId: string;
      classId: string;
    }): Promise<"done" | "dialog"> => {
      if (action === "declined") {
        await markResolved(requestId, action);
        return "done";
      }
      const r = await money.run({
        entity: "enrollment",
        op: "enroll",
        // Starts today in Hanoi, not UTC (R11-FINANCE Minor 5: between 00:00 and 07:00 Hanoi the UTC day is yesterday).
        args: { student_id: studentId, class_id: classId, start_date: todayKey() },
      });
      if (r.status === "refused") throw new Error(r.message);
      if (r.status === "dialog") {
        approving.current = requestId;
        return "dialog";
      }
      await markResolved(requestId, action);
      return "done";
    },
    onSuccess: (state, vars) => {
      if (state === "done") announce(vars.action);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const [declining, setDeclining] = useState<any | null>(null);
  const busyId: string | null = resolveMutation.isPending ? (resolveMutation.variables?.requestId ?? null) : null;
  const askedOn = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

  if (isLoading) {
    return <SkeletonRows rows={4} label="Loading enrolment requests" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Enrolment requests could not be loaded"
        body="This is a failed read, not an empty list. Nothing was changed."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (!requests || requests.length === 0) {
    return (
      <div className="space-y-6">
        <EmptyState kind="none" title="No request is waiting" body="When a family asks for a class, the request appears here to approve or decline." />
        <RecentlyDecided />
      </div>
    );
  }

  // C4 (R7-ADMIN Minor, carried): one filled button on the screen, the first row's "Approve and enrol"; every other
  // row's is outline, so the page has one first step. C5 (R8-ADMIN Minor R2): the rows are shown longest-waiting first
  // (the read is newest first), so that one step is the request that has waited longest, not the newest.
  // A request with no date is listed last: it cannot be said to have waited longest.
  const askedAt = (req: any): string => (req.created_at ? String(req.created_at) : "￿");
  const waiting = [...requests].sort((a: any, b: any) => askedAt(a).localeCompare(askedAt(b)));
  const approveButton = (req: any, index: number) => (
    <Button
      size="sm"
      variant={index === 0 ? "default" : "outline"}
      onClick={() => resolveMutation.mutate({
        requestId: req.id,
        action: "approved",
        studentId: req.student_id,
        classId: req.class_id,
      })}
      disabled={resolveMutation.isPending}
    >
      <Check className="h-4 w-4" aria-hidden />
      {busyId === req.id && resolveMutation.variables?.action === "approved" ? "Approving..." : "Approve and enrol"}
    </Button>
  );
  const declineButton = (req: any) => (
    <Button
      size="sm"
      variant="outline"
      onClick={() => setDeclining(req)}
      disabled={resolveMutation.isPending}
    >
      <X className="h-4 w-4" aria-hidden />
      Decline
    </Button>
  );

  return (
    <div className="space-y-4">
      <p className="text-hec-small text-hec-ink-soft" role="status">
        <span className="tabular-nums font-medium text-hec-ink">{requests.length}</span> request{requests.length === 1 ? "" : "s"} waiting
        {requests.length > 1 ? ", the one waiting longest first." : "."}
      </p>

      <div className="hidden sm:block">
        <Table caption="Enrolment requests waiting for a decision">
          <Thead>
            <tr>
              <Th>Child</Th>
              <Th>Class</Th>
              <Th>Asked on</Th>
              <Th>Message</Th>
              <Th><span className="sr-only">Decision</span></Th>
            </tr>
          </Thead>
          <Tbody>
            {waiting.map((req: any, index: number) => (
              <Tr key={req.id}>
                <Td className="font-medium text-hec-ink">{req.students?.full_name}</Td>
                <Td>{req.classes?.name}</Td>
                <Td className="whitespace-nowrap tabular-nums">{askedOn(req.created_at)}</Td>
                <Td className="max-w-xs break-words text-hec-ink-soft">{req.message ? `"${req.message}"` : ""}</Td>
                <Td>
                  <div className="flex justify-end gap-2">
                    {declineButton(req)}
                    {approveButton(req, index)}
                  </div>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>

      <RowList className="sm:hidden">
        {waiting.map((req: any, index: number) => (
          <RowItem
            key={req.id}
            title={req.students?.full_name ?? "A child"}
            description={<>Wants to join {req.classes?.name}</>}
            fields={[
              { label: "Asked on", value: askedOn(req.created_at) },
              ...(req.message ? [{ label: "Message", value: `"${req.message}"` }] : []),
            ]}
            actions={<div className="flex flex-wrap gap-2">{approveButton(req, index)}{declineButton(req)}</div>}
          />
        ))}
      </RowList>

      <ConfirmDestructiveDialog
        open={declining !== null}
        onOpenChange={(o) => { if (!o) setDeclining(null); }}
        title={`Decline ${declining?.students?.full_name ?? "this request"}?`}
        description={`The request to join ${declining?.classes?.name ?? "the class"} is marked declined and leaves this list. The child is not enrolled.`}
        keepLabel="Keep the request"
        actionLabel="Decline the request"
        busyLabel="Declining..."
        onConfirm={() => {
          if (!declining) return;
          resolveMutation.mutate({
            requestId: declining.id,
            action: "declined",
            studentId: declining.student_id,
            classId: declining.class_id,
          });
        }}
      />
      <RecentlyDecided />
      <MoneyInputDialog
        guard={money.guard}
        names={Object.fromEntries((requests ?? []).map((r: any) => [r.student_id, r.students?.full_name ?? "A child"]))}
      />
    </div>
  );
}
