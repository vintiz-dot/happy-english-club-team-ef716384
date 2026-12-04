/**
 * Reports, at three depths.
 *
 *   Executive  the month on one screen: red flags from the discrepancy
 *              checks, cash in against billed, profit and margin, the trend.
 *   Top level  the school-wide operational reports: classes, cancellations,
 *              excused absences, family payment activity, payment details.
 *   Forensic   one child's account in full (the student audit and printable
 *              statement), and every payment of a month traced to its bills
 *              and its ledger legs.
 *   Checks     the money checks (bills against the register, changes waiting to be
 *              repriced, attendance, closed months, sibling swaps). Its tab, and the
 *              Reports entry in the menu, carry a red count when one needs a person.
 *
 * Only the open tab is mounted, so no tab pays for another's queries.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { StudentAuditRoster } from "@/components/admin/reports/StudentAuditRoster";
import { StudentStatementPrint } from "@/components/admin/reports/StudentStatementPrint";
import OperationalReports from "@/components/admin/reports/OperationalReports";
import ExecutiveReport from "@/components/admin/reports/ExecutiveReport";
import { ForensicPaymentTrail } from "@/components/admin/reports/ForensicPaymentTrail";
import { ChecksPanel } from "@/components/admin/reports/ChecksPanel";
import { CheckBadge } from "@/components/admin/CheckBadge";
import { ReportFrame } from "@/components/admin/reports/ReportFrame";
import { REPORT_VIEW } from "@/lib/copy/payrollReports";
import { useCheckProblems } from "@/hooks/useCheckProblems";
import { problemLines } from "@/lib/checkProblems";
import { tryMakeDocument, downloadBlob } from "@/lib/hecDocs";
import type { StudentAudit } from "@/hooks/useStudentAudit";

type Depth = "executive" | "top" | "forensic" | "checks";
type ForensicView = "trail" | "students";

const ReportsTab = () => {
  // The red count in the menu links here with view=checks, straight to the problems.
  const [searchParams, setSearchParams] = useSearchParams();
  const [depth, setDepth] = useState<Depth>(searchParams.get("view") === "checks" ? "checks" : "executive");
  // The two forensic views are mirrored in `?sub=` (this page used no `sub` before), so a link or a reload
  // lands on the same one. The other parameters are kept as they are.
  const forensicView: ForensicView = searchParams.get("sub") === "students" ? "students" : "trail";
  const setForensicView = (next: ForensicView) => {
    const params = new URLSearchParams(searchParams);
    params.set("sub", next);
    setSearchParams(params, { replace: true });
  };
  const checks = useCheckProblems(true);
  // The statement that is currently staged for printing. Held here, at
  // the top, because the print portal hides every sibling under <body>
  // and there must only ever be one of it on the page.
  const [statement, setStatement] = useState<StudentAudit | null>(null);

  const print = async (audit: StudentAudit) => {
    // The premium statement PDF from HEC Docs; the print view below stays as
    // the fallback.
    const doc = await tryMakeDocument("statement", { audit: audit as unknown as Record<string, unknown> });
    if (doc) {
      downloadBlob(doc.blob, doc.filename);
      return;
    }
    setStatement(audit);
    // Let React commit the portal before the browser snapshots the page;
    // printing in the same tick prints the previous student, or nothing.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  };

  return (
    <>
      <PageHeader
        // C11 (R14-FINANCE Minor 8): one eyebrow for the Money pages, as the menu files them.
        eyebrow="Money"
        title="Reports"
        description="Executive summary, school-wide detail, a forensic trace of every payment and account, and the checks that say what is wrong."
        className="mb-6"
      />

      <UnderlineTabs
        label="Report views"
        value={depth}
        onValueChange={(v) => setDepth(v as Depth)}
        items={[
          { value: "executive", label: "Executive" },
          { value: "top", label: "Top level" },
          { value: "forensic", label: "Forensic" },
          {
            value: "checks",
            label: (
              <>
                Checks
                <CheckBadge total={checks.total} lines={problemLines(checks.problems)} className="ml-1.5" />
              </>
            ),
          },
        ]}
      >
        <UnderlineTabsContent value="executive">
          <ExecutiveReport onOpenForensic={() => { setForensicView("trail"); setDepth("forensic"); }} />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="top">
          <OperationalReports />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="forensic" className="space-y-8">
          <ReportFrame
            answers={REPORT_VIEW.forensic}
            period="The payment trail covers the month chosen in its filter; a student's account covers every month it has a bill."
          />
          <UnderlineTabs
            label="Forensic views"
            value={forensicView}
            onValueChange={(v) => setForensicView(v as ForensicView)}
            items={[
              { value: "trail", label: "Payment trail" },
              { value: "students", label: "Student accounts" },
            ]}
          >
            <UnderlineTabsContent value="trail">
              <ForensicPaymentTrail />
            </UnderlineTabsContent>
            <UnderlineTabsContent value="students">
              <StudentAuditRoster onPrint={print} />
            </UnderlineTabsContent>
          </UnderlineTabs>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="checks" className="space-y-8">
          <ReportFrame answers={REPORT_VIEW.checks} period={`Checked: ${checks.scope}.`} />
          <ChecksPanel checks={checks} />
        </UnderlineTabsContent>
      </UnderlineTabs>

      {statement && <StudentStatementPrint audit={statement} />}
    </>
  );
};

export default ReportsTab;
