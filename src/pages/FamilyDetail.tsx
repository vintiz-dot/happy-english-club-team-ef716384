import { useParams, Link, useSearchParams } from "react-router-dom";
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
  type Tone,
} from "@/components/aurelia";
import {
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  isNoRow,
} from "@/components/admin/profile/profileKit";
import {
  ArrivalBeat,
  FactValue,
  ProfileArrival,
  ProfileHeader,
  SignInValue,
  type ProfileFact,
} from "@/components/admin/profile/ProfileHeader";
import { familyDecisions, type DecisionAction } from "@/components/admin/profile/profileDecisions";
import { FROM_PARAM, returnLink } from "@/components/admin/profile/returnPath";

/** The "Add a child" section, which the decision line's "Add a child" takes the admin to. */
const ADD_CHILD_ID = "family-add-child";

const FamilyDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  // The child whose "Remove" was pressed: taken out of the family only on confirm.
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; full_name: string } | null>(null);
  // The way back: the filtered family list this page was opened from, else the plain list.
  const back = returnLink("families", params.get(FROM_PARAM));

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
      // The same call as before; only whether it answered is kept (Aurelia C1).
      let linkedUserLookupFailed = false;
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
          } else {
            linkedUserLookupFailed = true;
          }
        } catch (e) {
          linkedUserLookupFailed = true;
          console.warn("Could not resolve linked user email", e);
        }
      }

      return { ...data, linkedUserEmail, linkedUserLookupFailed };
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
        <ProfileNotFound what="family" listTo={back.to} listLabel={back.label} />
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
  // Directory recipe (Aurelia ADM r3, finding 11): a word only where it is the
  // exception. The Status column shows only when a child is inactive or held.
  const showStatus = members.some((s: any) => !s.is_active || holdWords(s.id) !== null);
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

  const status: { tone: Tone; label: string } = family.is_active
    ? { tone: "success", label: "Active" }
    : { tone: "neutral", label: "Inactive" };
  const activeCount = members.filter((s: any) => s.is_active).length;
  const summary =
    members.length === 0
      ? "No children yet"
      : `${members.length} ${members.length === 1 ? "child" : "children"}${
          activeCount < members.length ? `, ${activeCount} active` : ""
        }`;
  const sameLogin =
    !!family.linkedUserEmail &&
    String(family.linkedUserEmail).trim().toLowerCase() === String(family.email ?? "").trim().toLowerCase();
  const override = family.sibling_percent_override;
  // The family's contact details and terms, said once (the page had them again under "Family information").
  const facts: ProfileFact[] = [
    {
      id: "email",
      label: "Email",
      value: family.email ? <FactValue breakAll>{family.email}</FactValue> : <FactValue quiet>Not recorded</FactValue>,
    },
    {
      id: "phone",
      label: "Phone",
      value: family.phone ? <FactValue>{family.phone}</FactValue> : <FactValue quiet>Not recorded</FactValue>,
    },
    {
      id: "address",
      label: "Address",
      value: family.address ? <FactValue>{family.address}</FactValue> : <FactValue quiet>Not recorded</FactValue>,
    },
    {
      id: "sign-in",
      label: "Family sign-in",
      value: (
        <SignInValue
          linked={!!family.primary_user_id}
          email={family.linkedUserEmail}
          lookupFailed={family.linkedUserLookupFailed}
          sameAsLabel={sameLogin ? "The family e-mail" : undefined}
        />
      ),
    },
    {
      id: "sibling",
      label: "Sibling discount",
      // 0 turns the sibling discount off for the family (AGENTS.md); no override follows the school's rule.
      value:
        override === null || override === undefined ? (
          <FactValue quiet>The school's rule</FactValue>
        ) : Number(override) === 0 ? (
          <FactValue>Off for this family</FactValue>
        ) : (
          <FactValue>{`${override}% for this family`}</FactValue>
        ),
    },
  ];

  const decisions = familyDecisions(family);
  const onDecision = (action: DecisionAction) => {
    if (action.kind === "link") setShowLinkDialog(true);
    else if (action.kind === "add-child") {
      // To the "Add a child" section's search field (focus brings it into view).
      const section = document.getElementById(ADD_CHILD_ID);
      const field = section?.querySelector<HTMLInputElement>('input[type="search"]');
      if (field) field.focus();
      else section?.scrollIntoView({ block: "start" });
    }
  };

  return (
    <Layout title={family.name}>
      {/* Room for the floating tools button on a phone. The entrance is the header's. */}
      <Page variant="workspace" enter={false} className="pb-24 sm:pb-16">
        <ProfileArrival key={family.id} id={`family:${family.id}`}>
          <ProfileHeader
            back={back}
            eyebrow="Family"
            name={family.name}
            carryName={`family-${family.id}`}
            status={status}
            summary={summary}
            facts={facts}
            actions={
              // No edit form lives on this page: the link is its one action, outline.
              <Button variant="outline" onClick={() => setShowLinkDialog(true)}>
                <LinkIcon className="h-4 w-4" aria-hidden="true" />
                {family.primary_user_id ? "Manage link" : "Connect to user"}
              </Button>
            }
            decisions={decisions}
            onDecision={onDecision}
          />

          <ArrivalBeat index={4} className="space-y-8 lg:space-y-12">
            <Section
              title={`Children (${members.length})`}
              description="The children in this family. Open a name for their profile."
            >
              {members.length > 0 ? (
                <>
                  <div className="hidden sm:block">
                    <Table caption="Children in this family">
                      <Thead>
                        <tr>
                          <Th>Child</Th>
                          <Th>Contact</Th>
                          {showStatus ? <Th>Status</Th> : null}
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
                            {showStatus ? (
                              <Td>
                                <div className="flex flex-wrap gap-2">
                                  {!student.is_active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                                  {holdWords(student.id) ? (
                                    <StatusBadge tone="warn" className="tabular-nums">
                                      {holdWords(student.id)}
                                    </StatusBadge>
                                  ) : null}
                                </div>
                              </Td>
                            ) : null}
                            <Td className={DIRECTORY_ACTIONS_CELL}>
                              <div className="flex justify-end">{rowMenu(student)}</div>
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden" aria-label="Children in this family">
                    {members.map((student: any) => (
                      <RowItem
                        key={student.id}
                        to={`/students/${student.id}`}
                        title={student.full_name}
                        trailing={
                          // The word only where it is the exception; the menu beside the name, above the row's link.
                          <span className="relative z-10 flex items-center gap-2">
                            {!student.is_active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                            {rowMenu(student)}
                          </span>
                        }
                        fields={[
                          ...(student.email ? [{ label: "Email", value: <span className="break-all">{student.email}</span> }] : []),
                          ...(student.phone ? [{ label: "Phone", value: student.phone, numeric: true }] : []),
                          ...(holdWords(student.id) ? [{ label: "Sibling discount", value: holdWords(student.id) }] : []),
                        ]}
                      />
                    ))}
                  </RowList>
                </>
              ) : (
                <EmptyState kind="none" compact title="No children in this family yet" body="Add a child below." />
              )}
            </Section>

            <FamilyMembersManager
              id={ADD_CHILD_ID}
              familyId={family.id}
              onChanged={() => queryClient.invalidateQueries({ queryKey: ["family-detail", id] })}
            />
          </ArrivalBeat>
        </ProfileArrival>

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
