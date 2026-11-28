import { useParams, Link } from "react-router-dom";
import { carry } from "@/components/fx/Carry";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { FamilyLinkDialog } from "@/components/admin/FamilyLinkDialog";
import { FamilyMembersManager } from "@/components/admin/FamilyMembersManager";
import { toast } from "sonner";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { RowMoreMenu } from "@/components/admin/people/RowMoreMenu";
import { DIRECTORY_ACTIONS_CELL, DIRECTORY_NAME_LINK } from "@/components/admin/people/directoryStyles";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import {
  EmptyState,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import {
  Fact,
  FactList,
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  isNoRow,
} from "@/components/admin/profile/profileKit";

const FamilyDetail = () => {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  // The child whose "Remove" was pressed: taken out of the family only on confirm.
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; full_name: string } | null>(null);

  // D4 step 3B (G-19): removing a child from the family is a checked change
  // made as the signed-in admin; it asks for a reason when a billed month of
  // the child or a sibling is reached. Asked first (the confirm above), then
  // the checked change: tier 0 is done at once, tier 1+ opens the reason dialog.
  const removed = () => {
    toast.success("Student removed from family");
    queryClient.invalidateQueries({ queryKey: ["family-detail", id] });
    queryClient.invalidateQueries({ queryKey: ["family-candidates"] });
  };
  const money = useMoneyInput(removed);
  const removeFromFamily = async (student: { id: string }) => {
    const r = await money.run({
      entity: "family_link",
      op: "set_family",
      args: { student_id: student.id, family_id: null },
    });
    if (r.status === "refused") toast.error(r.message);
    else if (r.status === "done") removed();
  };

  // Children whose sibling discount is on hold, and until when. Its own
  // query, not part of the family one: before the column exists (the
  // migration is pasted by hand) this fails quietly instead of taking the
  // whole page down.
  const { data: siblingHolds } = useQuery({
    queryKey: ["family-sibling-holds", id],
    enabled: !!id,
    retry: false,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await (supabase as any)
        .from("students")
        .select("id, sibling_discount_from")
        .eq("family_id", id)
        .not("sibling_discount_from", "is", null);
      if (error) return {};
      const thisMonth = new Date().toISOString().slice(0, 7);
      return Object.fromEntries(
        (data ?? [])
          .filter((s: any) => String(s.sibling_discount_from).slice(0, 7) > thisMonth)
          .map((s: any) => [s.id, s.sibling_discount_from]),
      );
    },
  });


  const {
    data: family,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["family-detail", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select(`
          *,
          students:students(
            id,
            full_name,
            email,
            phone,
            is_active
          )
        `)
        .eq("id", id)
        .single();

      if (error) throw error;

      // If family has primary_user_id, get the user's email
      let linkedUserEmail = null;
      if (data?.primary_user_id) {
        try {
          const response = await supabase.functions.invoke('manage-admin-users', {
            body: { action: 'listUsers' }
          });

          if (!response.error && response.data?.users) {
            const linkedUser = response.data.users.find((u: any) => u.id === data.primary_user_id);
            if (linkedUser) {
              linkedUserEmail = linkedUser.email;
            }
          }
        } catch (e) {
          console.warn("Could not resolve linked user email", e);
        }
      }

      return { ...data, linkedUserEmail };
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <Layout>
        <ProfileSkeleton label="Loading the family" />
      </Layout>
    );
  }

  if (isError && !isNoRow(error)) {
    return (
      <Layout>
        <ProfileLoadFailed what="family" onRetry={() => void refetch()} retrying={isFetching} />
      </Layout>
    );
  }

  if (!family) {
    return (
      <Layout>
        <ProfileNotFound what="family" listTo="/families" listLabel="Back to families" />
      </Layout>
    );
  }

  const members: any[] = family.students ?? [];
  const holdWords = (studentId: string): string | null => {
    const from = siblingHolds?.[studentId];
    if (!from) return null;
    return `Sibling discount from ${new Date(`${from}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    })}`;
  };
  // The directories' row recipe (Aurelia ADM r2, ruling 5): the child's name is
  // the link to the profile (same /students/:id as the old "View details"), and
  // "Remove from family" sits in the row's More menu, opening the same confirm.
  const rowMenu = (student: any) => (
    <RowMoreMenu
      name={student.full_name}
      items={[
        {
          label: "Remove from family...",
          destructive: true,
          onSelect: () => setConfirmRemove({ id: student.id, full_name: student.full_name }),
        },
      ]}
    />
  );

  return (
    <Layout title={family.name}>
      {/* Round 3 (review finding 9): room for the floating tools button on a phone. */}
      <Page variant="workspace" className="pb-24 sm:pb-16">
        <PageHeader
          eyebrow="Family"
          title={
            <span style={{ viewTransitionName: carry(`family-${family.id}`) }} className="inline-block max-w-full">
              {family.name}
            </span>
          }
          description={
            <StatusBadge tone={family.is_active ? "success" : "neutral"}>
              {family.is_active ? "Active" : "Inactive"}
            </StatusBadge>
          }
          meta={
            <>
              <span className="min-w-0">
                <span className="text-hec-ink-faint">Children </span>
                {members.length > 0 ? (
                  members.map((student: any, i: number) => (
                    <span key={student.id}>
                      {i > 0 ? ", " : ""}
                      <Link to={`/students/${student.id}`} className="text-hec-ink underline-offset-4 hover:underline">
                        {student.full_name}
                      </Link>
                    </span>
                  ))
                ) : (
                  <span className="text-hec-ink">None yet</span>
                )}
              </span>
              {/* Round 3 (review finding 12): the e-mail and phone are said once, under "Family
                  information"; the login is shown only when it is a different address. */}
              {family.primary_user_id &&
              family.linkedUserEmail &&
              String(family.linkedUserEmail).trim().toLowerCase() !== String(family.email ?? "").trim().toLowerCase() ? (
                <span className="min-w-0 break-all">
                  <span className="text-hec-ink-faint">Login </span>
                  <span className="text-hec-ink">{family.linkedUserEmail}</span>
                </span>
              ) : null}
            </>
          }
          actions={
            <Button variant="outline" onClick={() => setShowLinkDialog(true)}>
              <LinkIcon className="h-4 w-4" aria-hidden="true" />
              {family.primary_user_id ? "Manage link" : "Connect to user"}
            </Button>
          }
        />

        <Section title="Family information" description="Contact details" size="md" divided={false}>
          <FactList>
            <Fact label="Email">{family.email}</Fact>
            {family.primary_user_id && family.linkedUserEmail &&
            String(family.linkedUserEmail).trim().toLowerCase() === String(family.email ?? "").trim().toLowerCase() ? (
              <Fact label="Login">The same address</Fact>
            ) : null}
            <Fact label="Phone" numeric>{family.phone}</Fact>
            <Fact label="Address">{family.address}</Fact>
            {family.sibling_percent_override !== null && (
              <Fact label="Sibling discount override" numeric>{family.sibling_percent_override}%</Fact>
            )}
          </FactList>
        </Section>

        <Section title={`Children (${members.length})`} description="The children in this family. Open a name for their profile." size="md">
          {members.length > 0 ? (
            <>
              <div className="hidden sm:block">
                <Table caption="Students in this family">
                  <Thead>
                    <tr>
                      <Th>Student</Th>
                      <Th>Contact</Th>
                      <Th>Status</Th>
                      <Th>
                        <span className="sr-only">Actions</span>
                      </Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {members.map((student: any) => (
                      <Tr key={student.id}>
                        <Td>
                          <Link to={`/students/${student.id}`} className={DIRECTORY_NAME_LINK}>
                            {student.full_name}
                          </Link>
                        </Td>
                        <Td>
                          {student.email ? <span className="block break-all">{student.email}</span> : null}
                          {student.phone ? <span className="block tabular-nums">{student.phone}</span> : null}
                          {!student.email && !student.phone ? <span className="text-hec-ink-faint">Not recorded</span> : null}
                        </Td>
                        <Td>
                          <div className="flex flex-wrap gap-2">
                            <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                              {student.is_active ? "Active" : "Inactive"}
                            </StatusBadge>
                            {holdWords(student.id) ? (
                              <StatusBadge tone="warn" className="tabular-nums">
                                {holdWords(student.id)}
                              </StatusBadge>
                            ) : null}
                          </div>
                        </Td>
                        <Td className={DIRECTORY_ACTIONS_CELL}>
                          <div className="flex justify-end">{rowMenu(student)}</div>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden">
                {members.map((student: any) => (
                  <RowItem
                    key={student.id}
                    to={`/students/${student.id}`}
                    title={student.full_name}
                    trailing={
                      <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                        {student.is_active ? "Active" : "Inactive"}
                      </StatusBadge>
                    }
                    fields={[
                      ...(student.email ? [{ label: "Email", value: <span className="break-all">{student.email}</span> }] : []),
                      ...(student.phone ? [{ label: "Phone", value: student.phone, numeric: true }] : []),
                      ...(holdWords(student.id) ? [{ label: "Sibling discount", value: holdWords(student.id) }] : []),
                    ]}
                    actions={rowMenu(student)}
                  />
                ))}
              </RowList>
            </>
          ) : (
            <EmptyState kind="none" compact title="No students in this family" body="Add a student below." />
          )}
        </Section>

        <FamilyMembersManager
          familyId={family.id}
          onChanged={() => queryClient.invalidateQueries({ queryKey: ["family-detail", id] })}
        />

        <ConfirmDestructiveDialog
          open={confirmRemove !== null}
          onOpenChange={(open) => { if (!open) setConfirmRemove(null); }}
          title={`Remove ${confirmRemove?.full_name ?? ""} from this family?`}
          description={
            // What the code does: family_id is cleared, nothing is recalculated now. calculate-tuition
            // then finds no family for this child; sibling-state never reassigns a month already worked out.
            // D4 step 3B: when the change reaches a month already taught or billed, the reason dialog follows.
            `${confirmRemove?.full_name ?? ""}'s bills lose the family's sibling discount from the next time their tuition is worked out (a frozen bill keeps its figures). ` +
            `For the other children, months already worked out stay as they are; later months leave ${confirmRemove?.full_name ?? "this child"} out. ` +
            `If this reaches a month already taught or billed, you are asked for a reason next.`
          }
          keepLabel="Keep them in the family"
          actionLabel="Remove from the family"
          busyLabel="Removing..."
          onConfirm={() => (confirmRemove ? removeFromFamily(confirmRemove) : undefined)}
        />

        <MoneyInputDialog
          guard={money.guard}
          names={Object.fromEntries(((family as any)?.students ?? []).map((s: any) => [s.id, s.full_name]))}
        />

        {showLinkDialog && (
          <FamilyLinkDialog
            family={family}
            onClose={() => setShowLinkDialog(false)}
            onSuccess={() => {
              setShowLinkDialog(false);
              window.location.reload();
            }}
          />
        )}
      </Page>
    </Layout>
  );
};

export default FamilyDetail;
