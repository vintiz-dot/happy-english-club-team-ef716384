/**
 * "Get an alert for each new report", on a child's parent page /r/<token> (owner, 9 Dec 2026, card: "Free: family
 * page + phone alerts"). Migration 20261209230000_parent_push_alerts.sql; edge function parent-push; the rules of
 * which step a phone is on are in src/lib/parentAlerts.ts.
 *
 * What a parent sees depends on where the link was opened:
 *   - inside Zalo: open it in Safari / Chrome first (Zalo's own browser cannot show alerts): one button hands the
 *     page to the phone's browser (parentAlerts.browserHandover; owner, 10 Dec 2026), with the written steps and Copy
 *     link beneath for a phone where Zalo does not let the button through;
 *   - iPhone Safari: add the page to the home screen, open the icon, then Turn on alerts (Apple's rule). The steps
 *     are short animated clips for that phone's own iOS version, with its own button words (HomeScreenSteps; owner,
 *     10 Dec 2026). An iPhone that says it is a Mac is still an iPhone here (parentAlerts.alertsSetup);
 *   - another browser on an iPhone (Chrome, Cốc Cốc): open the page in Safari, where those steps are;
 *   - Android Chrome or the home-screen icon: one button;
 *   - alerts refused before: where to allow them again.
 * Turning off here stops this child's alerts on this phone only (a sibling's page on the same phone keeps its own).
 *
 * The card is also shown inside the app, on the child's reports, on a phone that signed up from the link
 * (RememberedAlerts): the link it hands over or copies is always the child's page /r/<token>, which needs no sign-in
 * in the other browser.
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { alertsSetup, browserHandover, keyBytes, type AlertsSetup } from "@/lib/parentAlerts";
import { homeScreenVariant, phoneLang } from "@/lib/iosHomeScreen";
import { HomeScreenSteps } from "./HomeScreenSteps";
import { cn } from "@/lib/utils";

// Not in the generated types yet (20261209230000).
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
const db = supabase as unknown as { rpc: Rpc };

function Bi({ en, vi, className }: { en: string; vi: string; className?: string }) {
  return (
    <span className={cn("block", className)}>
      <span lang="vi" className="block">{vi}</span>
      <span className="block text-hec-small text-hec-ink-soft">{en}</span>
    </span>
  );
}

function ability() {
  const push = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const standalone = typeof window !== "undefined" &&
    ((window.matchMedia?.("(display-mode: standalone)").matches ?? false) || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const permission: NotificationPermission = push ? Notification.permission : "default";
  const touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0;
  const screenShort = typeof window !== "undefined" && window.screen ? Math.min(window.screen.width, window.screen.height) : null;
  return { push, standalone, permission, touchPoints, screenShort };
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function device(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iPhone";
  if (/Android/i.test(ua)) return "Android";
  return "Computer";
}

export function ParentAlerts({
  token,
  embedded = false,
  compactSteps = false,
  onStatusChange,
}: {
  token: string;
  /** Omit outer card border when rendered inside ParentGuideCard or a sheet. */
  embedded?: boolean;
  /** Use compact side-by-side translated Home Screen steps at the top of the report page. */
  compactSteps?: boolean;
  /** Reports live setup + push status upward for the dynamic guide flow. */
  onStatusChange?: (status: { setup: AlertsSetup; on: boolean }) => void;
}) {
  const [setup, setSetup] = useState<AlertsSetup | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // The child's page itself, wherever this card is drawn: it opens with no sign-in in another browser.
  const pageUrl = `${window.location.origin}/r/${token}`;

  const look = useCallback(async () => {
    const s = alertsSetup(navigator.userAgent, ability());
    setSetup(s);
    let endpoint: string | null = null;
    try { endpoint = (await currentSubscription())?.endpoint ?? null; } catch { endpoint = null; }
    const { data } = await db.rpc("parent_link_seen", { p_token: token, p_endpoint: endpoint });
    const alertsOn = Boolean((data as { alerts_on?: boolean } | null)?.alerts_on);
    setOn(alertsOn);
    onStatusChange?.({ setup: s, on: alertsOn });
  }, [token, onStatusChange]);

  useEffect(() => { look().catch(() => {}); }, [look]);

  async function turnOn() {
    setBusy(true);
    setProblem(null);
    try {
      const { data: k, error: ke } = await supabase.functions.invoke("parent-push", { body: { action: "key" } });
      const key = (k as { key?: string } | null)?.key;
      if (ke || !key) throw new Error("The school's alert service did not answer. Please try again in a minute.");
      const reg = await navigator.serviceWorker.register("/service-worker.js");
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setSetup((s) => (s ? { ...s, step: permission === "denied" ? "blocked" : "turn-on" } : s)); return; }
      const want = keyBytes(key);
      let sub = await reg.pushManager.getSubscription();
      const have = sub?.options?.applicationServerKey;
      if (sub && have && !sameBytes(new Uint8Array(have), want)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
      const j = sub.toJSON();
      const { error } = await db.rpc("parent_push_subscribe", {
        p_token: token, p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_device: device(navigator.userAgent),
      });
      if (error) throw new Error(error.message || "Could not save");
      setOn(true);
      if (setup) onStatusChange?.({ setup, on: true });
    } catch (e) {
      setProblem(String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setProblem(null);
    try {
      const endpoint = (await currentSubscription())?.endpoint;
      if (endpoint) await db.rpc("parent_push_unsubscribe", { p_token: token, p_endpoint: endpoint });
      setOn(false);
      if (setup) onStatusChange?.({ setup, on: false });
    } catch (e) {
      setProblem(String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (!setup) return null;
  const { step, ios } = setup;
  const handover = step === "open-in-browser" ? browserHandover(navigator.userAgent, pageUrl) : null;

  const content = (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-ink">
            {on ? <Check className="h-5 w-5 text-hec-leaf" /> : <Bell className="h-5 w-5" />}
          </span>
          <h2 id="parent-alerts-title" className="font-display text-hec-h3 font-medium text-hec-ink">
            {on ? (
              <Bi vi="Đã bật thông báo trên điện thoại này" en="Alerts are on for this phone" />
            ) : (
              <Bi vi="Nhận thông báo khi có báo cáo mới" en="Get an alert for each new report" />
            )}
          </h2>
        </div>

        {on ? (
          <div className="space-y-3 text-hec-body text-hec-ink">
            <Bi vi="Sau mỗi buổi học, khi giáo viên duyệt báo cáo, điện thoại sẽ báo. Bấm vào thông báo để mở trang này."
              en="After each lesson, when the teacher approves the report, this phone will ping. Tap the alert to open this page." />
            <Button variant="outline" size="sm" onClick={turnOff} disabled={busy} className="min-h-11">
              {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <BellOff aria-hidden="true" className="h-4 w-4" />}
              Tắt thông báo · Turn off
            </Button>
          </div>
        ) : step === "open-in-browser" ? (
          <div className="space-y-3 text-hec-body text-hec-ink">
            {setup.inApp ? (
              <Bi vi={`Trình duyệt trong Zalo không hiện được thông báo. Phụ huynh mở trang này bằng ${ios ? "Safari" : "Chrome"}:`}
                en={`Zalo's own browser cannot show alerts. Open this page in ${ios ? "Safari" : "Chrome"}:`} />
            ) : (
              <Bi vi="Trên iPhone, thông báo được bật từ Safari. Phụ huynh mở trang này bằng Safari:"
                en="On an iPhone, alerts are turned on from Safari. Open this page in Safari:" />
            )}
            {handover ? (
              <>
                <Button asChild className="h-auto min-h-12 w-full whitespace-normal bg-hec-brass-fill py-3 text-hec-on-brass hover:bg-hec-brass-fill/90 sm:w-auto">
                  <a href={handover}>
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                    {ios ? "Mở bằng Safari · Open in Safari" : "Mở bằng Chrome · Open in Chrome"}
                  </a>
                </Button>
                <Bi className="text-hec-small" vi="Nếu bấm nút mà không có gì mở ra, phụ huynh làm theo các bước sau:" en="If nothing opens when you tap the button, follow these steps:" />
              </>
            ) : null}
            {setup.inApp ? (
            <ol className="list-decimal space-y-1 pl-5">
              <li><Bi vi="Bấm dấu ⋯ ở góc trên bên phải." en="Tap ⋯ at the top right." /></li>
              <li><Bi vi={ios ? "Chọn “Mở bằng trình duyệt” (Safari)." : "Chọn “Mở bằng trình duyệt” (Chrome)."} en="Choose “Open in browser”." /></li>
              <li><Bi vi="Ở trang mới, làm theo hướng dẫn bật thông báo." en="On the new page, follow the steps to turn alerts on." /></li>
            </ol>
            ) : (
              <Bi className="text-hec-small" vi="Hoặc bấm “Chép link” rồi dán vào Safari." en="Or tap “Copy link” and paste it into Safari." />
            )}
            <Button variant="outline" size="sm" onClick={copyLink} className="min-h-11">
              {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              {copied ? "Đã chép · Copied" : "Chép link · Copy link"}
            </Button>
          </div>
        ) : step === "add-to-home-screen" && setup.apple ? (
          <div className="space-y-3 text-hec-body text-hec-ink">
            <Bi vi="Thêm HEC vào màn hình chính để mở nhanh như ứng dụng và nhận thông báo ngay sau mỗi buổi học (chỉ làm một lần):"
              en="Add HEC to your Home Screen for one-tap access and instant lesson alerts (once only):" />
            <HomeScreenSteps variant={homeScreenVariant(setup.apple)} lang={phoneLang(navigator.language)} compact={compactSteps} />
          </div>
        ) : step === "blocked" ? (
          <div className="space-y-2 text-hec-body text-hec-ink">
            <Bi vi="Điện thoại đang chặn thông báo của trang này. Vào Cài đặt của trình duyệt, mục Thông báo, cho phép trang này, rồi mở lại trang."
              en="This phone is blocking alerts from this page. In the browser's settings, under Notifications, allow this site, then open the page again." />
          </div>
        ) : step === "unsupported" && setup.tooOld ? (
          <div className="space-y-2 text-hec-body text-hec-ink">
            <Bi vi="Phần mềm của iPhone này cũ hơn iOS 16.4 nên chưa nhận được thông báo từ trang web. Phụ huynh cập nhật iPhone (Cài đặt, Cài đặt chung, Cập nhật phần mềm), hoặc lưu trang này để xem sau mỗi buổi học."
              en="This iPhone's software is older than iOS 16.4, which cannot get alerts from a web page. Update the iPhone (Settings, General, Software Update), or bookmark this page and check after each lesson." />
          </div>
        ) : step === "unsupported" ? (
          <div className="space-y-2 text-hec-body text-hec-ink">
            <Bi vi="Trình duyệt này không hiện được thông báo. Phụ huynh mở trang bằng Chrome hoặc Safari, hoặc lưu trang này để xem sau mỗi buổi học."
              en="This browser cannot show alerts. Open the page in Chrome or Safari, or bookmark it and check after each lesson." />
          </div>
        ) : (
          <div className="space-y-3 text-hec-body text-hec-ink">
            <Bi vi="Bấm nút dưới đây, rồi chọn “Cho phép” khi điện thoại hỏi."
              en="Tap the button, then choose “Allow” when the phone asks." />
            <Button onClick={turnOn} disabled={busy} className="h-auto min-h-12 w-full bg-hec-brass-fill py-3 text-hec-on-brass hover:bg-hec-brass-fill/90 sm:w-auto">
              {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Bell aria-hidden="true" className="h-4 w-4" />}
              Bật thông báo · Turn on alerts
            </Button>
          </div>
        )}

        {problem ? (
          <p role="alert" className="text-hec-small text-hec-danger">
            <span lang="vi" className="block">Chưa bật được thông báo. Phụ huynh thử lại sau ít phút.</span>
            <span className="block">{problem}</span>
          </p>
        ) : null}
      </div>
  );

  if (embedded) return content;

  return (
    <Surface as="section" tone="plain" padding="lg" aria-labelledby="parent-alerts-title">
      {content}
    </Surface>
  );
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
