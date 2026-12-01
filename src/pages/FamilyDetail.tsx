import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { linkedAccountEmail } from "@/components/admin/profile/linkedAccountEmail";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Link as LinkIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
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
  ErrorState,
  FOCUS,
  Money,
  NAME,
  Page,
  RowItem,
  RowList,
  Section,
  SkeletonText,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  type Tone,
} from "@/components/aurelia";
import { BalancesDefinition, ReadAt, useBalancesToCheck } from "@/components/admin/AdminAlerts";
import { useHanoiDayKey } from "@/components/admin/home/useHanoiDay";
import { OWED_BEFORE, familyBalanceOf, monthName, owedPeriod, owingMembers } from "@/lib/adminBalances";
import { formatVND } from "@/lib/money";
import { useMotionLevel } from "@/components/fx/motion";
import { returnState, type ReturnTo } from "@/components/admin/class/returnPath";
import { hanoiToday } from "@/components/admin/profile/profileDecisions";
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
import {
  familyBalanceDecision,
  familyBalanceOwingShown,
  familyDecisions,
  type DecisionAction,
} from "@/components/admin/profile/profileDecisions";
import { OwingNames } from "@/components/admin/OwingNames";
import { useProfileReturn } from "@/components/admin/profile/useProfileReturn";

/** The "Add a child" section, which the decision line's "Add a child" takes the admin to. */
const ADD_CHILD_ID = "family-add-child";
/** The Balance section, which the decision line's "See each child's bills" takes the admin to. */
const BALANCE_ID = "family-balance";

/** TextLink's look for a link that carries history state (TextLink takes none): brass, 44 px, the focus ring. */
const STATE_LINK = cn(
  "inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm text-hec-small font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline",
  FOCUS,
);

/**
 * A phone row's own title link, stretched over the row as RowItem stretches its `to` link (the row is one target, its
 * focus ring drawn round the row), for a link that carries history state (C6). With ROW_HOVER on the row.
 */
const ROW_LINK_STRETCH =
  "rounded-hec-sm after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-hec-ring";
const ROW_HOVER = "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60";

/** The one child of the family a link names (the balance's bill links, the children rows). */
interface Member {
  id: string;
  full_name: string;
  is_active?: boolean;
}

/**
 * The family's balance (C2, R5 Major H2): the home's "Open the family" lands here, so the figure the home showed is
 * on this page, read from the SAME server answer (`admin_balances_to_check()`, the home's query key, read again on
 * arrival), with its month, who owes it, a link to each owing child's bills, and when it was read. Nothing is priced
 * or added here; a failed read says so and is never "nothing owed". The page reads the answer once and hands it
 * here and to its "Needs a decision" (C3, R6 Major F1), so both say the same figure.
 */
function FamilyBalance({
  q,
  day,
  members,
  billsState,
  familyId,
}: {
  q: ReturnType<typeof useBalancesToCheck>;
  day: string;
  familyId: string;
  members: Member[];
  /** History state for a child's bills: the way back to this family (and the family's own way back). */
  billsState: { returnTo: ReturnTo };
}) {
  const thisMonth = day.slice(0, 7);
  const month = monthName(thisMonth);

  let body: ReactNode;
  if (q.isLoading) {
    body = <SkeletonText lines={2} label="Reading the family's balance" />;
  } else if (q.isError || !q.data) {
    body = (
      <ErrorState
        title="The family's balance could not be read"
        body="This is not 'nothing owed': the balance was not read. Each child's Tuition tab shows their bills. Nothing was changed."
        onRetry={() => void q.refetch()}
        retrying={q.isFetching}
      />
    );
  } else {
    const found = familyBalanceOf(q.data, familyId);
    if (found.state === "found") {
      const b = found.balance;
      // The children the answer names, by exact full name; when none can be matched (a name changed since), each
      // active child's bills, said as such ("Each child's bills", not "owing"), so the way to the figure is never
      // missing and no child is called owing who was not named.
      const named = owingMembers(b.owingChildren, members);
      const matched = named.length > 0;
      const owing = matched ? named : members.filter((m) => m.is_active !== false);
      // C4 (R7-ADMIN Minor): the figure, its month and who owes it are the page's first "Needs a decision", built
      // from this same answer and always just above this section (on a desktop the same sentence stood twice, 215 px
      // apart). The section keeps what the decision does not: a way to each child's bills, what the figure means,
      // and when it was read.
      body = (
        <div className="space-y-3">
          {owing.length > 0 ? (
            <ul className="flex flex-col gap-x-6 sm:flex-row sm:flex-wrap" aria-label={matched ? "Each owing child's bills" : "Each child's bills"}>
              {owing.map((m) => (
                <li key={m.id}>
                  {/* the child's bills (the Tuition tab), with the way back to this family in the history state; the
                      arrow is in the words' own run, so a wrapped label keeps it after its last word */}
                  <Link to={`/students/${m.id}?tab=tuition`} state={billsState} className={STATE_LINK}>
                    <span className={NAME}>
                      Open {m.full_name}'s bills<span aria-hidden="true">{" →"}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <BalancesDefinition thisMonth={thisMonth} />
          <ReadAt at={q.dataUpdatedAt} refreshing={q.isFetching} />
        </div>
      );
    } else {
      body = (
        <div className="space-y-2">
          <p className="text-pretty text-hec-body text-hec-ink">
            {found.mayBeCut
              ? "This family is not in the list of balances to check, but that list may be incomplete (it reached the most rows the server sends at once). Each child's Tuition tab shows their bills."
              : found.unreadable > 0
                ? `This family is not in the list of balances to check, but ${found.unreadable === 1 ? "one row" : `${found.unreadable} rows`} of the answer could not be read, so it may be one of them. Each child's Tuition tab shows their bills.`
                : `No balance to check: after every payment recorded on bills before ${month ?? "this month"}, this family owes nothing from them.`}
          </p>
          <BalancesDefinition thisMonth={thisMonth} />
          <ReadAt at={q.dataUpdatedAt} refreshing={q.isFetching} />
        </div>
      );
    }
  }

  // No description: the body already says "bills before <month>" (it said it three times, R6 F1). The section takes
  // focus (not the tab order) when the page's decision "See each child's bills" brings it into view.
  return (
    <Section id={BALANCE_ID} tabIndex={-1} title="Balance" className={cn("scroll-mt-20 rounded-hec-sm", FOCUS)}>
      {body}
    </Section>
  );
}

const FamilyDetail = () => {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  // The child whose "Remove" was pressed: taken out of the family only on confirm.
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; full_name: string } | null>(null);
  // The way back (C2, one rule): the page that opened this one (Home's Start here), else the family list as it was
  // last left in this tab (its search kept out of the address), else the plain list.
  const back = useProfileReturn("families");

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
  // whole page down. C2 (R5 Minor): "this month" is the Hanoi month (the UTC
  // one is the previous month until 07:00 on the 1st), and any OTHER failure is
  // said under the children ("could not be loaded"), never read as "no hold".
  const { data: holdsRead } = useQuery({
    queryKey: ["family-sibling-holds", id],
    enabled: !!id,
    retry: false,
    queryFn: async (): Promise<{ holds: Record<string, string>; failed: boolean }> => {
      const { data, error } = await (supabase as any)
        .from("students")
        .select("id, sibling_discount_from")
        .eq("family_id", id)
        .not("sibling_discount_from", "is", null);
      if (error) {
        const code = String((error as { code?: unknown })?.code ?? "");
        const message = String((error as { message?: unknown })?.message ?? "");
        // the column not installed yet: no holds exist, nothing failed
        const missingColumn = code === "42703" || (/sibling_discount_from/.test(message) && /does not exist|schema cache/i.test(message));
        return { holds: {}, failed: !missingColumn };
      }
      const thisMonth = hanoiToday().slice(0, 7);
      return {
        holds: Object.fromEntries(
          (data ?? [])
            .filter((s: any) => String(s.sibling_discount_from).slice(0, 7) > thisMonth)
            .map((s: any) => [s.id, s.sibling_discount_from]),
        ),
        failed: false,
      };
    },
  });
  const siblingHolds = holdsRead?.holds;
  const holdsFailed = holdsRead?.failed === true;

  // The family's balance: the home's answer (same key), read again here once it is half a minute old, and on focus.
  // Read once for the page: the Balance section and the first "Needs a decision" both show it (C3, R6 F1).
  const balanceDay = useHanoiDayKey();
  const balancesQ = useBalancesToCheck(balanceDay, { everyMount: false });
  const motionLevel = useMotionLevel();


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
        // C6 (R9-ADMIN carried): the same listUsers call, held for a minute across the profiles (linkedAccountEmail,
        // which catches and reports a failed call as before).
        const linked = await linkedAccountEmail(queryClient, data.primary_user_id);
        linkedUserEmail = linked.email;
        linkedUserLookupFailed = linked.failed;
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
        <ProfileNotFound what="family" listTo={back.to} listLabel={back.label} listState={back.state} />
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

  // The balance comes FIRST among the decisions when the server's answer lists this family (C3, R6 Major F1): the
  // home's Start here sends the admin here for it, and on a phone the decision line sits before the contact facts.
  // Nothing while the answer is loading or failed: the Balance section says those states.
  // Every link that leaves for a child carries the way back to this family, and this family's own way back with it
  // (C3, R6 Minor: back from the child, the family still says "Back to Home" when Home opened it).
  const familyReturn = returnState(`/families/${family.id}`, family.name, back.origin);
  const found = balancesQ.data && !balancesQ.isError ? familyBalanceOf(balancesQ.data, family.id) : null;
  const balanceDecision =
    found && found.state === "found"
      ? familyBalanceDecision({
          amountText: formatVND(found.balance.amount),
          period: owedPeriod(balanceDay.slice(0, 7)),
          owingNames: found.balance.owingChildren,
          owing: owingMembers(found.balance.owingChildren, members),
          backTo: familyReturn.returnTo,
        })
      : null;
  const decisions = [...(balanceDecision ? [balanceDecision] : []), ...familyDecisions(family)];
  // The balance decision's sentence as the page draws it (C4): the same words as its text, with the figure through
  // Money (never wrapped, never animated), the month kept whole, and each owing child's name kept together.
  const balanceWords = (() => {
    if (!found || found.state !== "found") return null;
    const b = found.balance;
    const month = monthName(balanceDay.slice(0, 7));
    const owingShown = familyBalanceOwingShown(b.owingChildren, owingMembers(b.owingChildren, members));
    return (
      <span className="text-pretty">
        <Money amount={b.amount} />{" "}
        {month ? (
          <>
            {OWED_BEFORE} <span className="whitespace-nowrap">{month}</span>
          </>
        ) : (
          "owed from past months' bills"
        )}
        <span className="whitespace-nowrap">, for the family.</span>
        {owingShown ? (
          <>
            {" "}
            <OwingNames names={owingShown} end="." />
          </>
        ) : null}
      </span>
    );
  })();
  const onDecision = (action: DecisionAction) => {
    if (action.kind === "link") setShowLinkDialog(true);
    else if (action.kind === "balance") {
      // The Balance section into view, and focus on it, so a screen reader hears "Balance" and the links follow.
      const section = document.getElementById(BALANCE_ID);
      const reduce =
        motionLevel !== "full" ||
        (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      section?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      section?.focus({ preventScroll: true });
    } else if (action.kind === "add-child") {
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
            decisionWords={balanceWords ? { balance: balanceWords } : undefined}
          />

          <ArrivalBeat index={4} className="space-y-8 lg:space-y-12">
            {/* First under the header: the balance the home's "Open the family" was about (C2 H2). */}
            <FamilyBalance
              q={balancesQ}
              day={balanceDay}
              familyId={family.id}
              members={members}
              billsState={familyReturn}
            />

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
                              {/* With the way back to this family (the profile then says "Back to <family>"); the
                                  phone rows below carry it too (C6). */}
                              <Link
                                to={`/students/${student.id}`}
                                state={familyReturn}
                                className={DIRECTORY_NAME_LINK}
                              >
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
                        // C6 (R9-ADMIN carried): the phone row carries the way back to this family, as the table's
                        // link does (RowItem's `to` takes no history state, so the title is the row's own link,
                        // stretched over the row exactly as RowItem stretches it, with its hover).
                        className={ROW_HOVER}
                        title={
                          <Link to={`/students/${student.id}`} state={familyReturn} className={ROW_LINK_STRETCH}>
                            {student.full_name}
                          </Link>
                        }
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
              {holdsFailed && members.length > 0 ? (
                <p role="status" className="mt-3 text-hec-small text-hec-ink-soft">
                  Sibling-discount holds could not be loaded, so a child's hold may not be shown here.
                </p>
              ) : null}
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
