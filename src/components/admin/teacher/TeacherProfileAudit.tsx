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

function Diff({ value }: { value: unknown }) {
  return (
    <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-hec-sm bg-hec-sunken p-2 text-hec-caption text-hec-ink [overflow-wrap:anywhere]">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function TeacherProfileAudit({ teacherId }: TeacherProfileAuditProps) {
  const { data: auditLogs, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-audit", teacherId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_log")
        .select("*")
        .eq("entity", "teacher")
        .eq("entity_id", teacherId)
        .order("occurred_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      return data;
    },
  });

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
                  <Th>Actor</Th>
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
                    <Td className="tabular-nums text-hec-ink-soft">{log.actor_user_id?.slice(0, 8) || "System"}</Td>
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
                description={`Actor: ${log.actor_user_id?.slice(0, 8) || "System"}`}
                fields={[{ label: "Changes", value: <Diff value={log.diff} /> }]}
              />
            ))}
          </RowList>
        </>
      )}
    </Section>
  );
}
