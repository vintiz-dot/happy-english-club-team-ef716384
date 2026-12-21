/**
 * Notification setup inside the app (/student/lesson-reports) for a phone that signed up from the
 * child's report link (owner, 10 Dec 2026; streamlined 21 Dec 2026): shows the single active next
 * step above the reports when alerts aren't on yet, or a quiet toggle button below when already set
 * up so parents can always manage alerts or connect a second Zalo without clutter.
 */
import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { rememberedLink } from "@/lib/parentSignup";
import { alertsSetup, type AlertsSetup } from "@/lib/parentAlerts";
import { EMPTY_FLOW_STATE, parseReportFlowState, resolveGuideStep } from "@/lib/parentReportFlow";
import { toZaloCard } from "@/lib/zaloBot";
import { ParentAlerts } from "./ParentAlerts";
import { ParentGuideCard } from "./ParentGuideCard";
import { ParentZalo } from "./ParentZalo";

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc.call(supabase, fn, args);

function readInitialAlerts(): AlertsSetup | null {
  if (typeof window === "undefined") return null;
  const push = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const standalone =
    (window.matchMedia?.("(display-mode: standalone)").matches ?? false) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return alertsSetup(navigator.userAgent, {
    push,
    standalone,
    permission: push ? Notification.permission : "default",
    touchPoints: navigator.maxTouchPoints ?? 0,
    screenShort: window.screen ? Math.min(window.screen.width, window.screen.height) : null,
  });
}

export function RememberedAlerts({
  studentId,
  name = "",
  slot = "top",
}: {
  studentId: string | null | undefined;
  name?: string;
  /** "top" shows ONLY when a setup step is still pending; "settings" shows a quiet button when complete. */
  slot?: "top" | "settings";
}) {
  const token = useMemo(() => {
    try { return rememberedLink(window.localStorage, studentId); } catch { return null; }
  }, [studentId]);

  const [alertsStatus, setAlertsStatus] = useState<{ setup: AlertsSetup; on: boolean } | null>(() => {
    const s = readInitialAlerts();
    return s ? { setup: s, on: false } : null;
  });
  const [skippedInstall, setSkippedInstall] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const flow = useQuery({
    queryKey: ["parent-link-flow-state-app", token],
    enabled: !!token,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parent_link_report_state", { p_token: token, p_device_hash: null });
      return error ? EMPTY_FLOW_STATE : parseReportFlowState(data);
    },
  });

  const zalo = useQuery({
    queryKey: ["parent-link-zalo-app", token],
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parent_link_zalo", { p_token: token });
      return error ? null : toZaloCard(data);
    },
  });

  const onAlertsStatus = useCallback((status: { setup: AlertsSetup; on: boolean }) => {
    setAlertsStatus(status);
  }, []);

  if (!token) return null;

  const state = flow.data ?? EMPTY_FLOW_STATE;
  const zaloBotOn = Boolean(zalo.data?.on);
  const zaloConnected = Math.max(state.zaloConnected, zalo.data?.connected ?? 0);
  const step = resolveGuideStep({
    alertsStep: alertsStatus?.setup.step ?? null,
    inApp: alertsStatus?.setup.inApp ?? false,
    signedIn: true,
    hasAppLogin: true,
    signupMode: "off",
    thisPhoneAlertsOn: alertsStatus?.on ?? false,
    pushPhones: state.pushPhones,
    zaloConnected,
    zaloBotOn,
    skippedInstall,
    isStaff: false,
  });

  if (slot === "top") {
    if (step === "none") return null;
    return (
      <ParentGuideCard
        step={step}
        token={token}
        name={name}
        signedIn
        hasAppLogin
        thisPhoneAlertsOn={alertsStatus?.on ?? false}
        zaloConnected={zaloConnected}
        zaloBotOn={zaloBotOn}
        onSkipInstall={() => setSkippedInstall(true)}
        onAlertsStatus={onAlertsStatus}
      />
    );
  }

  // Quiet footer settings button (always available to toggle alerts or connect another parent's Zalo)
  return (
    <>
      <div className="flex justify-center pt-2">
        <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} className="min-h-11 gap-2 text-hec-small text-hec-ink-soft">
          {alertsStatus?.on || zaloConnected > 0 ? (
            <Check className="h-4 w-4 text-hec-leaf" aria-hidden="true" />
          ) : (
            <Bell className="h-4 w-4" aria-hidden="true" />
          )}
          <span lang="vi">Cài đặt thông báo · Alerts</span>
        </Button>
      </div>
      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl bg-hec-raised text-hec-ink">
          <SheetHeader className="pb-4 text-left">
            <SheetTitle className="font-display text-hec-h2 font-medium text-hec-ink">
              <span lang="vi">Cài đặt thông báo</span> · Alerts
            </SheetTitle>
            <SheetDescription className="sr-only">
              Manage lesson report push alerts and Zalo Bot notifications for this phone.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-6 pb-4">
            <ParentAlerts token={token} embedded onStatusChange={onAlertsStatus} />
            {zaloBotOn ? (
              <div className="border-t border-hec-line pt-5">
                <ParentZalo token={token} embedded />
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
