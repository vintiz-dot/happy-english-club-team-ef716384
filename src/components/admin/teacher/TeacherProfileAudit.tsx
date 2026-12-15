import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dateTimeText } from "@/lib/schoolDateTime";
import {
  EmptyState,
  ErrorState,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import type { Tone } from "@/components/aurelia";

interface TeacherProfileAuditProps {
  teacherId: string;
  entity?: string;
}

function toneOf(action: string): Tone {
  switch (action) {
    case "create":
      return "success";
    case "delete":
      return "danger";
    default:
      return "neutral";
  }
}

/**
 * Who made a change, as a person reads it (C11, R14-ADMIN Minor D4): the account's name, never eight characters of its
 * id ("user-pre", "3f9c2a1b"), which no one on the page could map to a person. "System" when no account made it;
 * "Unknown account" when the name is not found (the id stays in the cell's title for the owner); "…" while the names
 * load; a plain sentence when they could not be read.
 */
function actorText(id: string | null | undefined, names: { data?: Map<string, string>; failed: boolean }): string {
  if (!id) return "System";
  if (names.data) return names.data.get(id) || "Unknown account";
  return names.failed ? "Name could not be read" : "…";
}

function Diff({ value }: { value: unknown }) {
  return (
    <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-hec-sm bg-hec-sunken p-2 text-hec-caption text-hec-ink [overflow-wrap:anywhere]">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function TeacherProfileAudit({ teacherId, entity = "teacher" }: TeacherProfileAuditProps) {
  const { data: auditLogs, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-audit", entity, teacherId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_log")
        .select("*")
        .eq("entity", entity)
        .eq("entity_id", teacherId)
        .order("occurred_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      return data;
    },
  });

  // C11 (R14-ADMIN Minor D4): the names of the accounts that made these changes, read with the caller's own client
  // (RLS decides), as ApprovalInbox, MoneyChangesReview and CancelOverridesReview read them. Only the names: nothing
  // else of the account is read or shown.
  const actorIds = [...new Set((auditLogs ?? []).map((log) => log.actor_user_id).filter((id): id is string => !!id))].sort();
  const actorNames = useQuery({
    queryKey: ["teacher-audit-actor-names", actorIds.join(",")],
    enabled: actorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, display_name").in("id", actorIds);
      if (error) throw error;
      const names = new Map<string, string>();
      for (const row of data ?? []) if (row.display_name) names.set(row.id, row.display_name);
      return names;
    },
  });
  const names = { data: actorNames.data, failed: actorNames.isError };

  return (
    <Section
      title="Audit log"
      description="History of changes to this teacher's profile (the latest 50)"
      size="md"
      divided={false}
    >
      {isLoading ? (
        <SkeletonRows rows={3} label="Loading the audit log" />
      ) : isError ? (
        <ErrorState
          title="The audit log could not be loaded"
          body="Nothing was changed."
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : !auditLogs || auditLogs.length === 0 ? (
        <EmptyState kind="none" compact title="No audit records" body="No change to this profile has been recorded." />
      ) : (
        <>
          <div className="hidden sm:block">
            <Table caption="Changes to this teacher's profile">
              <Thead>
                <tr>
                  <Th>Date and time</Th>
                  <Th>Action</Th>
                  <Th>Changes</Th>
                  <Th>Changed by</Th>
                </tr>
              </Thead>
              <Tbody>
                {auditLogs.map((log) => (
                  <Tr key={log.id}>
                    {/* C10 (R13-ADMIN Minor D2): the same audit records as the Data log, written the same way, on
                        Hanoi's clock ("2 Dec 2026, 07:27:34"), never the device's ("12/2/2026, 7:27:34 AM"). */}
                    <Td className="whitespace-nowrap tabular-nums">{dateTimeText(log.occurred_at, { seconds: true })}</Td>
                    <Td>
                      <StatusBadge tone={toneOf(log.action)} icon={null}>
                        {log.action}
                      </StatusBadge>
                    </Td>
                    <Td className="max-w-md">
                      <Diff value={log.diff} />
                    </Td>
                    <Td className="text-hec-ink-soft" title={log.actor_user_id ?? undefined}>
                      {actorText(log.actor_user_id, names)}
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {auditLogs.map((log) => (
              <RowItem
                key={log.id}
                title={dateTimeText(log.occurred_at, { seconds: true })}
                trailing={
                  <StatusBadge tone={toneOf(log.action)} icon={null}>
                    {log.action}
                  </StatusBadge>
                }
                description={`Changed by: ${actorText(log.actor_user_id, names)}`}
                fields={[{ label: "Changes", value: <Diff value={log.diff} /> }]}
              />
            ))}
          </RowList>
        </>
      )}
    </Section>
  );
}
