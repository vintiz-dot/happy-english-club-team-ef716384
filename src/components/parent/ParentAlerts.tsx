/**
 * "Get an alert for each new report", on a child's parent page /r/<token> (owner, 9 Dec 2026, card: "Free: family
 * page + phone alerts"). Migration 20261209230000_parent_push_alerts.sql; edge function parent-push; the rules of
 * which step a phone is on are in src/lib/parentAlerts.ts.
 *
 * What a parent sees depends on where the link was opened:
 *   - inside Zalo: open it in Safari / Chrome first (Zalo's own browser cannot show alerts), with Copy link;
 *   - iPhone Safari: add the page to the home screen, open the icon, then Turn on alerts (Apple's rule);
 *   - Android Chrome or the home-screen icon: one button;
 *   - alerts refused before: where to allow them again.
 * Turning off here stops this child's alerts on this phone only (a sibling's page on the same phone keeps its own).
 */
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Check, Copy, Loader2, Share } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { alertsSetup, keyBytes, type AlertsStep } from "@/lib/parentAlerts";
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
  return { push, standalone, permission };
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

export function ParentAlerts({ token }: { token: string }) {
  const [step, setStep] = useState<AlertsStep | null>(null);
  const [ios, setIos] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const look = useCallback(async () => {
    const s = alertsSetup(navigator.userAgent, ability());
    setStep(s.step);
    setIos(s.ios);
    let endpoint: string | null = null;
    try { endpoint = (await currentSubscription())?.endpoint ?? null; } catch { endpoint = null; }
    const { data } = await db.rpc("parent_link_seen", { p_token: token, p_endpoint: endpoint });
    setOn(Boolean((data as { alerts_on?: boolean } | null)?.alerts_on));
  }, [token]);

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
      if (permission !== "granted") { setStep(permission === "denied" ? "blocked" : "turn-on"); return; }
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
    } catch (e) {
      setProblem(String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (!step) return null;

  return (
    <Surface as="section" tone="plain" padding="lg" aria-labelledby="parent-alerts-title">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-ink">
            {on ? <Check className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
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
            <Button variant="outline" size="sm" onClick={turnOff} disabled={busy}>
              {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <BellOff aria-hidden="true" className="h-4 w-4" />}
              Tắt thông báo · Turn off
            </Button>
          </div>
        ) : step === "open-in-browser" ? (
          <div className="space-y-3 text-hec-body text-hec-ink">
            <Bi vi="Trình duyệt trong Zalo không hiện được thông báo. Phụ huynh mở trang này bằng Safari (iPhone) hoặc Chrome (Android):"
              en="Zalo's own browser cannot show alerts. Open this page in Safari (iPhone) or Chrome (Android):" />
            <ol className="list-decimal space-y-1 pl-5">
              <li><Bi vi="Bấm dấu ⋯ ở góc trên bên phải." en="Tap ⋯ at the top right." /></li>
              <li><Bi vi={ios ? "Chọn “Mở bằng trình duyệt” (Safari)." : "Chọn “Mở bằng trình duyệt” (Chrome)."} en="Choose “Open in browser”." /></li>
              <li><Bi vi="Ở trang mới, làm theo hướng dẫn bật thông báo." en="On the new page, follow the steps to turn alerts on." /></li>
            </ol>
            <Button variant="outline" size="sm" onClick={copyLink}>
              {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              {copied ? "Đã chép · Copied" : "Chép link · Copy link"}
            </Button>
          </div>
        ) : step === "add-to-home-screen" ? (
          <div className="space-y-3 text-hec-body text-hec-ink">
            <Bi vi="Trên iPhone, thông báo chỉ hoạt động khi trang được thêm vào màn hình chính (làm một lần):"
              en="On an iPhone, alerts work only once this page is on the home screen (one time):" />
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                <Bi vi="Bấm nút Chia sẻ ở thanh dưới của Safari (ô vuông có mũi tên lên)." en="Tap Safari's Share button at the bottom (the square with an arrow)." />
                <Share aria-hidden="true" className="mt-1 h-4 w-4 text-hec-ink-soft" />
              </li>
              <li><Bi vi="Kéo xuống, chọn “Thêm vào MH chính”, rồi bấm “Thêm”." en="Scroll down, choose “Add to Home Screen”, then “Add”." /></li>
              <li><Bi vi="Mở biểu tượng “HEC báo cáo” mới trên màn hình chính và bấm “Bật thông báo”." en="Open the new “HEC báo cáo” icon on the home screen and tap “Turn on alerts”." /></li>
            </ol>
          </div>
        ) : step === "blocked" ? (
          <div className="space-y-2 text-hec-body text-hec-ink">
            <Bi vi="Điện thoại đang chặn thông báo của trang này. Vào Cài đặt của trình duyệt, mục Thông báo, cho phép trang này, rồi mở lại trang."
              en="This phone is blocking alerts from this page. In the browser's settings, under Notifications, allow this site, then open the page again." />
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
            <Button onClick={turnOn} disabled={busy}>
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
    </Surface>
  );
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
