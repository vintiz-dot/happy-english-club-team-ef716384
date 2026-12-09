/**
 * Phone alerts for parents (owner, 9 Dec 2026: "Free: family page + phone alerts"). The pure rules of the parent page
 * (/r/<token>) and of the school's "Send on Zalo" button; scripts/webPush.test.ts holds them.
 *
 * Where a parent can turn alerts on:
 *   - inside Zalo's (or Facebook's) own browser: never (no notifications there) -> open the link in Safari / Chrome;
 *   - iPhone Safari: only from the home-screen icon (Apple's rule since iOS 16.4) -> Add to Home Screen first;
 *   - Android Chrome, desktop browsers, the iPhone home-screen icon: the Turn on alerts button;
 *   - alerts refused before: the phone's settings, not a button, can allow them again.
 */

export type AlertsStep = "open-in-browser" | "add-to-home-screen" | "turn-on" | "blocked" | "unsupported";

export interface AlertsAbility {
  /** serviceWorker, PushManager and Notification all exist. */
  push: boolean;
  /** Opened from the home-screen icon. */
  standalone: boolean;
  permission: NotificationPermission;
}

const IN_APP = /\bZalo\b|FBAN|FBAV|FB_IAB|Instagram|Line\//i;
const IOS = /iPhone|iPad|iPod/i;

export function alertsSetup(userAgent: string, can: AlertsAbility): { step: AlertsStep; ios: boolean } {
  const ios = IOS.test(userAgent);
  if (IN_APP.test(userAgent)) return { step: "open-in-browser", ios };
  if (ios && !can.standalone) return { step: "add-to-home-screen", ios };
  if (!can.push) return { step: "unsupported", ios };
  if (can.permission === "denied") return { step: "blocked", ios };
  return { step: "turn-on", ios };
}

/** The server's public key (base64url) as the bytes pushManager.subscribe wants. */
export function keyBytes(b64: string): Uint8Array {
  const t = b64.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The message the school sends a family once, by Zalo, with the child's page. */
export function familyShareText(childName: string, url: string): string {
  const name = childName.trim();
  return [
    `Happy English Club gửi phụ huynh trang báo cáo buổi học của bé ${name}:`,
    url,
    "",
    "Sau mỗi buổi học, giáo viên cập nhật báo cáo ở trang này.",
    "Để nhận thông báo khi có báo cáo mới: phụ huynh mở link bằng Safari (iPhone) hoặc Chrome (Android), rồi bấm \"Bật thông báo\" và làm theo hướng dẫn.",
  ].join("\n");
}
