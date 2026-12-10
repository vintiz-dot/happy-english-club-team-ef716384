/**
 * Phone alerts for parents (owner, 9 Dec 2026: "Free: family page + phone alerts"). The pure rules of the parent page
 * (/r/<token>) and of the school's "Send on Zalo" button; scripts/webPush.test.ts holds them.
 *
 * Where a parent can turn alerts on:
 *   - inside Zalo's (or Facebook's) own browser: never (no notifications there) -> open the link in Safari / Chrome;
 *   - iPhone Safari: only from the home-screen icon (Apple's rule since iOS 16.4) -> Add to Home Screen first;
 *   - another browser on an iPhone (Chrome, Cốc Cốc): its menus differ -> open the link in Safari;
 *   - Android Chrome, desktop browsers, the iPhone home-screen icon: the Turn on alerts button;
 *   - alerts refused before: the phone's settings, not a button, can allow them again.
 *
 * 10 Dec 2026: the owner's iPhone (Safari 27.2) said it was a Mac, was taken for a computer with no alerts, and was
 * told "This browser cannot show alerts". An iPhone is now known by its touch screen as well as its name
 * (iosHomeScreen.appleDevice), and "unsupported" on an iPhone means only one thing: software older than iOS 16.4.
 */
import { appleDevice, tooOldForAlerts, type AppleDevice } from "./iosHomeScreen";

export type AlertsStep = "open-in-browser" | "add-to-home-screen" | "turn-on" | "blocked" | "unsupported";

export interface AlertsAbility {
  /** serviceWorker, PushManager and Notification all exist. */
  push: boolean;
  /** Opened from the home-screen icon. */
  standalone: boolean;
  permission: NotificationPermission;
  /** navigator.maxTouchPoints: tells an iPhone that says it is a Mac from a Mac. */
  touchPoints?: number;
  /** The short side of the screen in CSS pixels: tells an iPad from an iPhone. */
  screenShort?: number | null;
}

export interface AlertsSetup {
  step: AlertsStep;
  ios: boolean;
  /** Inside an app's own browser (Zalo, Facebook). */
  inApp: boolean;
  /** The iPhone or iPad, when it is one: which Add to Home Screen steps it needs. */
  apple: AppleDevice | null;
  /** An iPhone whose software is older than iOS 16.4 (no web alerts at all). */
  tooOld: boolean;
}

const IN_APP = /\bZalo\b|FBAN|FBAV|FB_IAB|Instagram|Line\//i;
const IOS = /iPhone|iPad|iPod/i;

export function alertsSetup(userAgent: string, can: AlertsAbility): AlertsSetup {
  const apple = appleDevice(userAgent, can.touchPoints ?? 0, can.screenShort ?? null);
  const ios = apple !== null;
  const base = { ios, apple, tooOld: false };
  if (IN_APP.test(userAgent)) return { ...base, step: "open-in-browser", inApp: true };
  if (apple && !can.standalone) {
    // Only Safari's own steps are known and drawn; another browser on the phone hands the page to Safari.
    if (!apple.safari) return { ...base, step: "open-in-browser", inApp: false };
    if (tooOldForAlerts(apple)) return { ...base, step: "unsupported", inApp: false, tooOld: true };
    return { ...base, step: "add-to-home-screen", inApp: false };
  }
  if (!can.push) return { ...base, step: "unsupported", inApp: false, tooOld: ios };
  if (can.permission === "denied") return { ...base, step: "blocked", inApp: false };
  return { ...base, step: "turn-on", inApp: false };
}

/**
 * From inside Zalo's own browser: the address that asks the phone to open `url` in its real browser (owner, 10 Dec
 * 2026: "can't you make it so that zalo asks them to open in browser automatically?"). A page cannot leave an in-app
 * browser by itself; it can only follow an address the phone hands to another app, and only on a tap:
 *   - Android: an intent address for Chrome, with the page itself as the fallback when Chrome is not there;
 *   - iPhone (iOS 17 and later): Safari's own scheme, x-safari-https.
 * Null for anything that is not an https page or a phone. Whether the in-app browser lets the address through is its
 * own decision, so the written steps stay on the page beneath the button.
 */
export function browserHandover(userAgent: string, url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const rest = `${u.host}${u.pathname}${u.search}`;
  if (/Android/i.test(userAgent)) {
    return `intent://${rest}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.toString())};end`;
  }
  if (IOS.test(userAgent)) return `x-safari-https://${rest}`;
  return null;
}

/** The server's public key (base64url) as the bytes pushManager.subscribe wants. */
export function keyBytes(b64: string): Uint8Array {
  const t = b64.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * The message the school sends a family once, by Zalo, with the child's page: or with each child's page, for brothers
 * and sisters (owner, 10 Dec 2026: bulk send for a family). `signup`: the page also opens the child's app in one tap
 * (20261210170000), said only while that is switched on (and the PIN only in PIN mode).
 */
export function familyShareText(children: string | { name: string; url: string }[], url?: string, opts: { signup?: "pin" | "link" | "off" | null } = {}): string {
  const kids = (typeof children === "string" ? [{ name: children, url: url ?? "" }] : children)
    .map((k) => ({ name: k.name.trim(), url: k.url.trim() }))
    .filter((k) => k.name && k.url);
  const many = kids.length > 1;
  return [
    many
      ? "Happy English Club gửi phụ huynh trang báo cáo buổi học của các con:"
      : `Happy English Club gửi phụ huynh trang báo cáo buổi học của bé ${kids[0]?.name ?? ""}:`,
    ...(many ? kids.map((k) => `Bé ${k.name}: ${k.url}`) : [kids[0]?.url ?? ""]),
    "",
    many ? "Sau mỗi buổi học, giáo viên cập nhật báo cáo ở trang của từng bé." : "Sau mỗi buổi học, giáo viên cập nhật báo cáo ở trang này.",
    ...(opts.signup === "pin" || opts.signup === "link"
      ? [`Ở trang này, phụ huynh bấm "Mở ứng dụng" để vào ứng dụng HEC của con: xem bài tập, điểm thưởng và video (${opts.signup === "pin" ? "lần đầu chọn mã PIN 4 số, " : ""}không cần mật khẩu).`]
      : []),
    "Để nhận thông báo khi có báo cáo mới: phụ huynh mở link bằng Safari (iPhone) hoặc Chrome (Android), rồi bấm \"Bật thông báo\" và làm theo hướng dẫn.",
  ].join("\n");
}
