import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import OverviewTab from "@/components/admin/tabs/OverviewTab";
import FinanceTab from "@/components/admin/tabs/FinanceTab";
import ReportsTab from "@/components/admin/tabs/ReportsTab";
import AccountInfoTab from "@/components/admin/tabs/AccountInfoTab";
import AutomationTab from "@/components/admin/tabs/AutomationTab";
import DataTab from "@/components/admin/tabs/DataTab";
import ActivityTab from "@/components/admin/tabs/ActivityTab";
import ClassesTab from "@/components/admin/tabs/ClassesTab";
import { PayrollTab } from "@/components/admin/tabs/PayrollTab";
import { AdminJournalViewEnhanced } from "@/components/admin/AdminJournalViewEnhanced";
import { AssignmentsOverview } from "@/components/admin/AssignmentsOverview";
import { AnnouncementManager } from "@/components/admin/AnnouncementManager";
import ExamReportsTab from "@/components/admin/tabs/ExamReportsTab";
import StarsSyncTab from "@/components/admin/tabs/StarsSyncTab";
import AiActionsTab from "@/components/admin/tabs/AiActionsTab";
import AuditClipsTab from "@/components/admin/tabs/AuditClipsTab";
import ReceptionTab from "@/components/admin/tabs/ReceptionTab";
import LevelDefenseTab from "@/components/admin/tabs/LevelDefenseTab";
import VoicesTab from "@/components/admin/tabs/VoicesTab";
import FixItTab from "@/components/admin/tabs/FixItTab";
import ControlCenterTab from "@/components/admin/tabs/ControlCenterTab";
import LlmControlTab from "@/components/admin/tabs/LlmControlTab";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useIvory } from "@/hooks/useIvory";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";

const Admin = ({ defaultTab }: { defaultTab?: string } = {}) => {
  const [searchParams] = useSearchParams();
  // Zalo sends the admin back to /admin?code=..&state=.. after Connect Zalo (Fix it finishes it, 9 Dec 2026).
  const zaloBack = !!searchParams.get("code") && !!searchParams.get("state");
  const tab = defaultTab || searchParams.get("tab") || (zaloBack ? "fix-it" : "overview");
  // Every tab but audit clips is in the system (R21); audit clips keeps today's.
  const ivory = useIvory();
  const level = useMotionLevel();
  // The tab last shown (set after each commit), to tell a tab change from the first load.
  const shownTab = useRef<string | null>(null);

  const renderContent = () => {
    switch (tab) {
      case "classes":
        return <ClassesTab />;
      case "assignments":
        return <AssignmentsOverview />;
      case "journal":
        return <AdminJournalViewEnhanced />;
      case "exam-reports":
        return <ExamReportsTab />;
      case "finance":
        return <FinanceTab />;
      case "payroll":
        return <PayrollTab />;
      case "reports":
        return <ReportsTab />;
      case "account":
        return <AccountInfoTab />;
      case "automation":
        return <AutomationTab />;
      case "data":
        return <DataTab />;
      case "activity":
        return <ActivityTab />;
      case "announcements":
        return <AnnouncementManager />;
      case "stars-sync":
        return <StarsSyncTab />;
      case "ai-actions":
        return <AiActionsTab />;
      case "audit-clips":
        return <AuditClipsTab />;
      case "level-defense":
        return <LevelDefenseTab />;
      case "reception":
        return <ReceptionTab />;
      case "voices":
        return <VoicesTab />;
      case "fix-it":
        return <FixItTab />;
      case "control-center":
        return <ControlCenterTab />;
      case "llm-models":
        return <LlmControlTab />;
      default:
        return <OverviewTab />;
    }
  };

  // C1 (R4-ADMIN-HOME minor): the new tab no longer waits for the old one to fade out (`mode="wait"` mounted it only
  // after a 140 ms exit). The old tab is replaced at once and the new one fades in over the contract's `page` token
  // (320 ms; opacity only in the system, nothing moves), so its content and controls are there from the first frame.
  // It fades only when the tab CHANGES: the first load of the page shows at once (the home's own HEC Welcome is its
  // one entrance), and a re-render never replays it (`initial` applies on mount only). Motion level off: at once.
  // Audit clips keeps today's rise.
  const changed = shownTab.current !== null && shownTab.current !== tab;
  useEffect(() => {
    shownTab.current = tab;
  }, [tab]);
  // audit clips (outside the system) keeps exactly today's rise on every mount
  const enter = ivory ? changed && level !== "off" : true;

  return (
    <Layout>
      <motion.div
        key={tab}
        initial={enter ? { opacity: 0, y: ivory ? 0 : 20 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: ivory ? motionDur.page : 0.3, ease }}
      >
        {renderContent()}
      </motion.div>
    </Layout>
  );
};

export default Admin;
