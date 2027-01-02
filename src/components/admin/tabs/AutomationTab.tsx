import { Page, PageHeader, TextLink, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { ScheduleStatusCard } from "@/components/admin/ScheduleStatusCard";
import { BulkSessionDelete } from "@/components/admin/BulkSessionDelete";
import { ClosedDaysCard } from "@/components/admin/ClosedDaysCard";
import CancelOverridesReview from "@/components/admin/session-guard/CancelOverridesReview";
import { MoneyChangesReview } from "@/components/admin/money-guard/MoneyChangesReview";
import { ApprovalInbox } from "@/components/admin/approvals/ApprovalInbox";
import { ApprovalSettingsCard } from "@/components/admin/approvals/ApprovalSettingsCard";
import { PendingApprovalBadge } from "@/components/admin/approvals/PendingApprovalBadge";
import { BulkEnrollmentDateSetter } from "@/components/admin/BulkEnrollmentDateSetter";
import { BulkRebuildSessions } from "@/components/admin/BulkRebuildSessions";
import { TuitionBulkDownload } from "@/components/admin/TuitionBulkDownload";
import { AttendanceRepairTool } from "@/components/admin/AttendanceRepairTool";
import { ManualTuitionRecalc } from "@/components/admin/ManualTuitionRecalc";
import { LedgerBalanceInspector } from "@/components/admin/LedgerBalanceInspector";
import { InvoiceStatusManager } from "@/components/admin/InvoiceStatusManager";
import { PaymentIntegrityRepair } from "@/components/admin/PaymentIntegrityRepair";
import { GenerateTuition } from "@/components/admin/GenerateTuition";
import { XPSettingsManager } from "@/components/admin/XPSettingsManager";
import { dayjs } from "@/lib/date";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

function AdvancedSection({
  title,
  description,
  defaultOpen = false,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex min-h-hec-target w-full items-center justify-between gap-3 rounded-hec-lg p-4 text-left transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring"
          >
            <div className="min-w-0">
              <p className="text-hec-h3 font-semibold text-hec-ink">{title}</p>
              {description && (
                <p className="mt-1 text-hec-small text-hec-ink-soft">{description}</p>
              )}
            </div>
            <ChevronRight
              aria-hidden
              className={`h-5 w-5 shrink-0 text-hec-ink-soft transition-transform duration-hec-2 ease-hec ${
                open ? "rotate-90" : ""
              }`}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-hec-line p-4">{children}</div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

/** One group of tools: a plain sentence on what the group changes, then its tools. */
function Group({ intro, children }: { intro: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {/* C4 (R7-ADMIN Minor, carried): 24 px under the intro, so it reads as the tab's introduction and not as part of
          the first section under it (Approvals' intro sat 12 px over its first heading). */}
      <p className="pb-3 text-hec-small text-hec-ink-soft">{intro}</p>
      {children}
    </div>
  );
}

const AutomationTab = () => {
  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="System"
        title="Automation"
        description="Tools that change many records at once, grouped by what they do. Each tool runs only when you press its button, and shows its own result. This page keeps no run history."
      />

      <UnderlineTabs
        label="Automation tools"
        defaultValue="schedule"
        items={[
          { value: "schedule", label: "Schedule" },
          { value: "tuition", label: "Tuition" },
          { value: "attendance", label: "Attendance" },
          { value: "approvals", label: "Approvals" },
          { value: "points", label: "Points" },
        ]}
      >
        <UnderlineTabsContent value="schedule">
          <Group intro="Creates, rebuilds and cancels lessons. Lessons decide attendance, billing and pay, so check the range before you run one.">
            {/* Review R2 M3: `schedule-sessions` is offered ONCE on this tab. The older
                "Schedule generation" tool ran the same writing function and was described as
                "safe to run again"; it lives on the Schedule page now (for a month you choose),
                with the same words and the same confirmation as this card.
                R1 Minor 18: the card carries its own section heading, so it is not inside a collapsible. */}
            <div className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1">
              <ScheduleStatusCard />
              <p className="border-t border-hec-line pt-3 text-hec-small text-hec-ink-soft">
                This runs for the current month. To sync another month, use “Sync lessons for a month” on the{" "}
                <TextLink to="/schedule">Schedule page</TextLink>.
              </p>
            </div>

            <AdvancedSection
              title="Rebuild sessions"
              description="Rebuilds the future lessons of one class for the month you choose, when you press its button. Past lessons are not touched."
            >
              <BulkRebuildSessions />
            </AdvancedSection>

            <AdvancedSection
              title="Cancel sessions in bulk"
              description="Checks a date range first, then cancels. Lessons with evidence that they were held need your attention one by one."
            >
              <BulkSessionDelete />
            </AdvancedSection>

            <AdvancedSection
              title="Closed days"
              description="The days the school is shut, shown on every calendar. Shows the lessons on those days and asks before it cancels them."
            >
              <ClosedDaysCard />
            </AdvancedSection>

            <AdvancedSection
              title="Cancellation overrides"
              description="Lists who cancelled, deleted or moved a lesson that had evidence, why, and what still needs review."
            >
              <CancelOverridesReview />
            </AdvancedSection>
          </Group>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="tuition">
          <Group intro="Saves, recomputes and repairs bills and payment records. Billed months are held to the figures already charged: changes to them ask for a reason.">
            <AdvancedSection
              title="Generate tuition"
              description="Saves each child's bill for the month you choose, priced by the tuition function, when you press its button."
            >
              <GenerateTuition />
            </AdvancedSection>

            {/* Carries its own heading (Aurelia Section), so it is not wrapped in a second one. */}
            <BulkEnrollmentDateSetter />

            <AdvancedSection
              title="Recalculate one child's tuition"
              description="Recomputes and saves one child's bill for one month, when you press its button. A closed month is held to what was charged."
            >
              <ManualTuitionRecalc />
            </AdvancedSection>

            <AdvancedSection
              title="Ledger balance inspector"
              description="Shows a child's carry-in and carry-out by month. Reading changes nothing; it can also reverse a payment, which asks for a reason and confirmation first."
            >
              <LedgerBalanceInspector />
            </AdvancedSection>

            <AdvancedSection
              title="Invoice status manager"
              description="Changes the status label (paid, partly paid, issued) of one child's bill for one month, when you press its button. The amounts on the bill do not change."
            >
              <InvoiceStatusManager />
            </AdvancedSection>

            <AdvancedSection
              title="Payment integrity repair"
              description="Scans payment records for problems, then, when you press its fix button, corrects the bill status labels it found wrong and logs each fix."
            >
              <PaymentIntegrityRepair />
            </AdvancedSection>

            <AdvancedSection
              title="Download all tuition PDFs"
              description="Downloads every tuition PDF for the current month. Changes nothing."
            >
              <TuitionBulkDownload month={dayjs().format("YYYY-MM")} />
            </AdvancedSection>
          </Group>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="attendance">
          <Group intro="Fixes the register. It adds missing marks only, and a child with proof of being in the room is never marked absent.">
            <AdvancedSection
              title="Attendance repair"
              description="Adds the missing attendance marks for one child in one class and date range, only after a dry run and your confirmation."
              defaultOpen
            >
              <AttendanceRepairTool />
            </AdvancedSection>
          </Group>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="approvals">
          <Group intro="Big money changes that wait for a second administrator (switched off unless turned on here), and a record of billed-month changes.">
            {/* These three carry their own headings; they are mounted as they are. */}
            <PendingApprovalBadge />
            <ApprovalSettingsCard />
            <ApprovalInbox />

            <AdvancedSection
              title="Money changes"
              description="Changes to billed months made with a reason, and changes the database recorded instead of refusing."
            >
              <MoneyChangesReview />
            </AdvancedSection>
          </Group>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="points">
          <Group intro="What each kind of activity earns, and the custom quests children can complete.">
            {/* Carries its own heading (Aurelia Section). */}
            <XPSettingsManager />
          </Group>
        </UnderlineTabsContent>
      </UnderlineTabs>
    </Page>
  );
};

export default AutomationTab;
