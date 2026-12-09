/**
 * _lib/zalo-zns.ts - the pure parts of sending lesson reports by Zalo (owner, 9 Dec 2026; zalo-reports).
 *
 * Zalo's addresses and rules as of December 2026:
 *   - The OA is connected once with OAuth v4 and PKCE: the admin opens PERMISSION_URL, Zalo sends them back to the
 *     app with ?code=..&oa_id=..&state=.., and the code plus the verifier buys an access token (about 25 hours) and a
 *     refresh token (about 3 months, works ONCE: each refresh returns a new one).
 *   - A ZNS / ZBS Template Message goes to a phone number (84xxxxxxxxx) with an approved template's id and its
 *     parameters, every value a string.
 * No network and no database here, so the unit test can hold every rule.
 */

export const PERMISSION_URL = "https://oauth.zaloapp.com/v4/oa/permission";
export const TOKEN_URL = "https://oauth.zaloapp.com/v4/oa/access_token";
export const SEND_URL = "https://business.openapi.zalo.me/message/template";

/** The template's parameter names. The template registered with Zalo must use exactly these. */
export const PARAMS = ["student_name", "parent_phone", "class_name", "lesson_date", "lesson_title", "report_link"] as const;
/** Zalo refuses a text parameter over its length; a cut value keeps the message going. */
export const PARAM_MAX: Record<(typeof PARAMS)[number], number> = {
  student_name: 30, parent_phone: 15, class_name: 30, lesson_date: 10, lesson_title: 30, report_link: 64,
};

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A PKCE verifier (43 characters) and its S256 challenge. */
export async function makePkce(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const verifier = b64url(random(32));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return { verifier, challenge: b64url(digest) };
}

export function permissionUrl(appId: string, redirect: string, challenge: string, state: string): string {
  const u = new URL(PERMISSION_URL);
  u.searchParams.set("app_id", appId);
  u.searchParams.set("redirect_uri", redirect);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("state", state);
  return u.toString();
}

/** Where the admin may be sent back to: this app's own /admin, https only (the Admin page opens Fix it for Zalo's answer). */
export function safeRedirect(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    if (u.pathname !== "/admin") return null;
    return `${u.origin}/admin`;
  } catch {
    return null;
  }
}

export interface TokenAnswer { access_token: string; refresh_token: string; access_expires_at: string; refresh_expires_at: string }

/** Zalo's token answer, or why it is not one. expires_in values arrive as strings. */
export function readTokenAnswer(body: unknown, now = Date.now()): TokenAnswer | { error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const at = typeof b.access_token === "string" ? b.access_token : "";
  const rt = typeof b.refresh_token === "string" ? b.refresh_token : "";
  if (!at || !rt) {
    const why = [b.error_name, b.error_description, b.message, b.error].find((x) => typeof x === "string" && x) as string | undefined;
    return { error: why ? `Zalo said: ${why}` : "Zalo did not give a token" };
  }
  const secs = (v: unknown, dflt: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : dflt;
  };
  return {
    access_token: at,
    refresh_token: rt,
    access_expires_at: new Date(now + secs(b.expires_in, 90000) * 1000).toISOString(),
    refresh_expires_at: new Date(now + secs(b.refresh_token_expires_in, 7776000) * 1000).toISOString(),
  };
}

/** Cut to n characters, with an ellipsis when cut. */
export function cut(s: string, n: number): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return [...t].length <= n ? t : [...t].slice(0, n - 1).join("") + "…";
}

export interface SendJob {
  id: string; student_name: string; class_name: string; lesson_date: string; lesson_title: string; phone: string; token: string;
}

/** 84912345678 -> 0912345678, as parents write their own number. */
export function phoneLocal(p: string): string {
  const d = String(p ?? "").replace(/\D/g, "");
  return d.startsWith("84") ? `0${d.slice(2)}` : d;
}

/** The body for SEND_URL. */
export function sendBody(job: SendJob, templateId: string) {
  return {
    phone: job.phone,
    template_id: templateId,
    template_data: {
      student_name: cut(job.student_name, PARAM_MAX.student_name),
      // Zalo rejects templates without a second customer identifier next to the name (rejection of template 576259).
      parent_phone: phoneLocal(job.phone),
      class_name: cut(job.class_name || "HEC", PARAM_MAX.class_name),
      lesson_date: cut(job.lesson_date, PARAM_MAX.lesson_date),
      lesson_title: cut(job.lesson_title || "Bài học hôm nay", PARAM_MAX.lesson_title),
      report_link: job.token,
    },
    tracking_id: job.id,
  };
}

/** The link the button opens (for the test message's preview and the page). */
export function reportLink(base: string, token: string): string {
  return `${base.replace(/\/+$/, "")}/r/${token}`;
}

/** One shape (not a union) so it reads the same under the repo's non-strict function check. */
export interface SendResult { ok: boolean; msgId: string; retry: boolean; tokenProblem: boolean; why: string }

/**
 * What Zalo's answer means. error 0 is sent. A bad or expired token, Zalo being busy, a quota for the moment and a
 * network fault are tried again; anything about the number, the template or its data fails with Zalo's words and a
 * plain line, because trying again cannot help.
 */
export function readSendAnswer(status: number, body: unknown): SendResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const code = Number(b.error);
  const zaloSays = typeof b.message === "string" ? b.message : "";
  if (status >= 200 && status < 300 && code === 0) {
    const data = (b.data && typeof b.data === "object" ? b.data : {}) as Record<string, unknown>;
    return { ok: true, msgId: String(data.msg_id ?? ""), retry: false, tokenProblem: false, why: "" };
  }
  if (status >= 500 || status === 429 || !Number.isFinite(code)) {
    return { ok: false, msgId: "", retry: true, tokenProblem: false, why: `Zalo did not answer properly (HTTP ${status}). It will try again.` };
  }
  const plain = PLAIN[code];
  const tokenProblem = code === -124 || code === -216 || code === -14014;
  const retry = tokenProblem || code === -32 || code === -223 || code === -1;
  const head = plain ?? "Zalo refused this message";
  return { ok: false, msgId: "", retry, tokenProblem, why: `${head}${zaloSays ? ` (Zalo: ${zaloSays}, code ${code})` : ` (code ${code})`}` };
}

const PLAIN: Record<number, string> = {
  [-108]: "The phone number is not valid",
  [-118]: "This number has no Zalo account, or it is closed",
  [-124]: "The Zalo connection needs renewing",
  [-216]: "The Zalo connection needs renewing",
  [-14014]: "The Zalo connection needs renewing",
  [-131]: "The message template is not approved or was turned off",
  [-224]: "The message template is not approved or was turned off",
  [-1124]: "The message template is not approved or was turned off",
  [-226]: "A value in the message does not fit the template",
  [-1123]: "A value in the message does not fit the template",
  [-223]: "Zalo's daily limit was reached; it will try again",
  [-32]: "Zalo is busy; it will try again",
  [-144]: "The Zalo prepaid balance is empty. Top it up in Zalo Cloud Account (ZCA)",
  [-1145]: "The Zalo prepaid balance is empty. Top it up in Zalo Cloud Account (ZCA)",
  [-115]: "The Zalo prepaid balance is empty. Top it up in Zalo Cloud Account (ZCA)",
};
