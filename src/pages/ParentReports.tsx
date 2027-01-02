/**
 * Public: a parent opens the button of a Zalo message (/r/<token>) and reads their child's lesson reports
 * (rebuilt 21 Dec 2026 for a minimalistic, loyalty-first flow shared with /student/lesson-reports):
 *
 *   1. Compact ParentWelcome header (child name, class, quiet monthly numbers, status pill when ready);
 *   2. Single dynamic ParentGuideCard right at the top:
 *        - inside Zalo -> open in Safari / Chrome first;
 *        - iPhone/iPad Safari -> translated Add to Home Screen animation FIRST (prevents double PIN setup
 *          and puts the HEC icon on the Home Screen, with a quiet skip-to-app option);
 *        - not logged in before -> Step 1: Open the HEC app (1 tap + 4-digit PIN);
 *        - logged in, alerts off -> Step 2: Turn on alerts (Web Push / Zalo Bot);
 *        - both done -> disappears completely;
 *   3. Shared LessonReports viewer: active lesson header + 1-click Previous lessons drawer, #1 priority
 *      Homework card (live status + last homework score + open-in-app CTA), and UnderlineTabs section chooser;
 *   4. Quiet ParentFooter + one-tap "Cài đặt thông báo" sheet when setup is already done.
 *
 * Gracefully handles databases before 20261210170000 or 20261221050000 are applied.
 */
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell, Check, Link2Off } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ErrorState, Page, SkeletonCard, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LessonReports } from "@/components/student/LessonReports";
import { ParentCalendar } from "@/components/parent/ParentCalendar";
import { ParentAlerts } from "@/components/parent/ParentAlerts";
import { ParentZalo } from "@/components/parent/ParentZalo";
import { ParentBi } from "@/components/parent/ParentBi";
import { ParentFooter } from "@/components/parent/ParentFooter";
import { ParentGuideCard } from "@/components/parent/ParentGuideCard";
import { type SignupRequest } from "@/components/parent/ParentSignup";
import { ParentWelcome } from "@/components/parent/ParentWelcome";
import { ParentLinkLeaderboards } from "@/components/parent/ReportLeaderboards";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { alertsSetup, type AlertsSetup } from "@/lib/parentAlerts";
import { deviceId, rememberLink, reportsPath, toParentSummary, type ParentSummary } from "@/lib/parentSignup";
import { EMPTY_FLOW_STATE, parseReportFlowState, resolveGuideStep, sha256Hex } from "@/lib/parentReportFlow";
import { toZaloCard } from "@/lib/zaloBot";
import { syncRouteMeta } from "@/lib/routeMeta";

const TOKEN = /^[0-9a-f]{32}$/;

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc.call(supabase, fn, args);

interface LinkChild { name: string; summary: ParentSummary | null; signup: "off" | "link" | "pin" }

async function readChild(token: string): Promise<LinkChild | null> {
  const s = await rpc("parent_link_summary", { p_token: token });
  if (!s.error) {
    const summary = toParentSummary(s.data);
    if (!summary) return null;
    const mode = (s.data as { signup?: unknown } | null)?.signup;
    return { name: summary.name, summary, signup: mode === "pin" || mode === "link" ? mode : "off" };
  }
  const { data, error } = await rpc("parent_link_child", { p_token: token });
  if (error) throw error;
  const name = String((data as { name?: unknown } | null)?.name ?? "").trim();
  return name ? { name, summary: null, signup: "off" } : null;
}

function readBrowserAlerts(): AlertsSetup | null {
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

export default function ParentReports() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { user, role, loading: authLoading } = useAuth();
  const { setStudentId } = useStudentProfile();
  const [request, setRequest] = useState<SignupRequest | null>(null);
  const [signingUp, setSigningUp] = useState(false);
  const [skippedInstall, setSkippedInstall] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alertsStatus, setAlertsStatus] = useState<{ setup: AlertsSetup; on: boolean } | null>(() => {
    const s = readBrowserAlerts();
    return s ? { setup: s, on: false } : null;
  });

  const wellFormed = TOKEN.test(token);
  const staff = role === "teacher" || role === "admin";

  const child = useQuery({
    queryKey: ["parent-link-child", token],
    enabled: wellFormed,
    retry: false,
    staleTime: 60 * 60 * 1000,
    queryFn: () => readChild(token),
  });

  const flow = useQuery({
    queryKey: ["parent-link-report-state", token],
    enabled: wellFormed,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      let devHash: string | null = null;
      try {
        const rawDev = deviceId(window.localStorage, (n) => crypto.getRandomValues(new Uint8Array(n)));
        devHash = await sha256Hex(rawDev);
      } catch {
        devHash = null;
      }
      const { data, error } = await rpc("parent_link_report_state", { p_token: token, p_device_hash: devHash });
      if (error) return EMPTY_FLOW_STATE;
      return parseReportFlowState(data);
    },
  });

  const zalo = useQuery({
    queryKey: ["parent-link-zalo", token],
    enabled: wellFormed,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parent_link_zalo", { p_token: token });
      return error ? null : toZaloCard(data);
    },
  });

  // Also check push subscription status on first load even if the alerts card isn't mounted yet.
  useEffect(() => {
    if (!wellFormed || typeof window === "undefined") return;
    let active = true;
    (async () => {
      let endpoint: string | null = null;
      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration("/");
          endpoint = (await reg?.pushManager.getSubscription())?.endpoint ?? null;
        }
      } catch {
        endpoint = null;
      }
      const { data } = await rpc("parent_link_seen", { p_token: token, p_endpoint: endpoint });
      if (!active) return;
      const on = Boolean((data as { alerts_on?: boolean } | null)?.alerts_on);
      const s = readBrowserAlerts();
      if (s) setAlertsStatus({ setup: s, on });
    })().catch(() => {});
    return () => { active = false; };
  }, [wellFormed, token]);

  const onAlertsStatus = useCallback((status: { setup: AlertsSetup; on: boolean }) => {
    setAlertsStatus(status);
  }, []);

  // Signed in on this phone as this child's family: the app, not this page.
  // Suppressed while a one-tap sign-up (e.g. from the Homework CTA) is in progress so
  // useParentSignup owns the exact destination (/student/assignments?homework=...) without racing.
  const mayBeMine = wellFormed && !authLoading && !!user && !staff && !signingUp && !request;
  const mine = useQuery({
    queryKey: ["parent-link-me", token, user?.id ?? null],
    enabled: mayBeMine,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parent_link_me", { p_token: token });
      if (error) return null;
      const id = (data as { student_id?: unknown } | null)?.student_id;
      return typeof id === "string" ? id : null;
    },
  });
  const myChild = mayBeMine ? mine.data ?? null : null;
  useEffect(() => {
    if (!myChild) return;
    try { rememberLink(window.localStorage, myChild, token); } catch { /* not kept */ }
    setStudentId(myChild);
    navigate(reportsPath(myChild), { replace: true });
  }, [myChild, token, setStudentId, navigate]);

  const badLink = !wellFormed || (child.isSuccess && !child.data);
  const name = child.data?.name ?? null;
  const deciding = wellFormed && !badLink && (authLoading || (mayBeMine && mine.isLoading) || !!myChild);

  useEffect(() => {
    syncRouteMeta({
      title: name ? `Báo cáo buổi học · ${name}` : "Báo cáo buổi học",
      description: "Xem nhận xét buổi học, bài tập và tiến bộ của con tại Happy English Club.",
    });
  }, [name]);

  const flowState = flow.data ?? EMPTY_FLOW_STATE;
  const zaloBotOn = Boolean(zalo.data?.on);
  const zaloConnected = Math.max(flowState.zaloConnected, zalo.data?.connected ?? 0);
  const thisPhoneAlertsOn = alertsStatus?.on ?? false;

  const guideStep = name && !deciding
    ? resolveGuideStep({
        alertsStep: alertsStatus?.setup.step ?? null,
        inApp: alertsStatus?.setup.inApp ?? false,
        signedIn: !!myChild,
        hasAppLogin: flowState.hasAppLogin || flowState.thisDeviceKnown,
        signupMode: child.data?.signup ?? "off",
        thisPhoneAlertsOn,
        pushPhones: flowState.pushPhones,
        zaloConnected,
        zaloBotOn,
        skippedInstall,
        isStaff: staff,
      })
    : "none";

  const statusPill =
    !staff && (flowState.hasAppLogin || flowState.thisDeviceKnown) && (thisPhoneAlertsOn || zaloConnected > 0)
      ? "all"
      : !staff && (flowState.hasAppLogin || flowState.thisDeviceKnown)
        ? "app"
        : null;

  return (
    <div className="min-h-svh overflow-x-clip bg-hec-paper text-hec-ink">
      <a
        href="#parent-report-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-hec-md focus:bg-hec-raised focus:px-4 focus:py-3 focus:text-hec-small focus:font-medium focus:text-hec-ink focus:shadow-lg focus:outline focus:outline-2 focus:outline-hec-ring"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("parent-report-main")?.focus();
        }}
      >
        <span lang="vi">Bỏ qua tới nội dung chính</span> · Skip to main content
      </a>

      <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <ParentWelcome
          summary={child.data?.summary ?? null}
          name={name}
          compact
          statusPill={statusPill}
        />
      </div>

      <Page as="main" id="parent-report-main" tabIndex={-1} variant="reading" className="space-y-5 pb-8 pt-4 lg:pt-6">
        {((child.isLoading && wellFormed) || (deciding && !child.isError)) && <SkeletonCard lines={3} label="Loading" />}

        {badLink && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                <ParentBi vi="Đường dẫn này không còn dùng được" en="This link does not work" />
              </h2>
              <ParentBi
                className="text-hec-body text-hec-ink"
                vi="Phụ huynh vui lòng xin trường đường dẫn mới, hoặc mở tin Zalo mới nhất của trường."
                en="Please ask the school for a new one, or open the newest Zalo message from the school."
              />
            </div>
          </Surface>
        )}

        {child.isError && (
          <ErrorState
            as="h2"
            title={<ParentBi vi="Chưa mở được báo cáo" en="The reports could not be opened" />}
            body={<ParentBi vi="Vui lòng kiểm tra mạng và thử lại." en="Check the internet connection and try again." enClassName="text-hec-caption" />}
            onRetry={() => child.refetch()}
            retrying={child.isFetching}
            retryLabel="Thử lại · Try again"
            retryingLabel="Đang thử… · Trying…"
          />
        )}

        {name && !deciding ? (
          <>
            {staff ? (
              <Surface as="section" tone="sunken" padding="sm" aria-label="Staff preview note">
                <ParentBi
                  className="text-hec-small text-hec-ink-soft"
                  vi="Đang xem bằng tài khoản giáo viên. Phụ huynh chưa đăng nhập sẽ thấy hướng dẫn mở app (hoặc thêm vào màn hình chính trên iPhone) ở ngay vị trí này."
                  en="Viewing as staff. Parents see the app login (or translated iPhone Home Screen animation) right here."
                />
              </Surface>
            ) : (
              <ParentGuideCard
                step={guideStep}
                token={token}
                name={name}
                signupRequest={request}
                signedIn={!!myChild}
                hasAppLogin={flowState.hasAppLogin || flowState.thisDeviceKnown}
                thisPhoneAlertsOn={thisPhoneAlertsOn}
                zaloConnected={zaloConnected}
                zaloBotOn={zaloBotOn}
                onSkipInstall={() => setSkippedInstall(true)}
                onSignupStart={() => setSigningUp(true)}
                onAlertsStatus={onAlertsStatus}
              />
            )}

            <LessonReports
              studentId={`link-${token}`}
              parentLinkToken={token}
              audience="family"
              homeworkStatuses={flowState.homeworkStatuses}
              lastHomeworkScore={flowState.lastHomeworkScore}
              hasPendingGuide={guideStep !== "none"}
              onLinkSignIn={
                child.data?.signup !== "off"
                  ? (next) => {
                      setSigningUp(true);
                      setSkippedInstall(true);
                      setRequest((r) => ({ next, n: (r?.n ?? 0) + 1 }));
                    }
                  : undefined
              }
            />
            <ParentLinkLeaderboards token={token} />
            {staff ? null : <ParentCalendar token={token} />}

            {!staff && guideStep === "none" ? (
              <>
                <div className="flex justify-center pt-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSettingsOpen(true)}
                    className="min-h-11 gap-2 text-hec-small text-hec-ink-soft"
                  >
                    {thisPhoneAlertsOn || zaloConnected > 0 ? (
                      <Check className="h-4 w-4 text-hec-leaf" aria-hidden="true" />
                    ) : (
                      <Bell className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span lang="vi">Cài đặt thông báo · Alerts</span>
                  </Button>
                </div>
                <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
                  <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-hec-raised text-hec-ink">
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
            ) : null}
          </>
        ) : null}
      </Page>

      {name && !deciding ? (
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6 lg:px-8">
          <ParentFooter name={name} />
        </div>
      ) : null}
    </div>
  );
}
