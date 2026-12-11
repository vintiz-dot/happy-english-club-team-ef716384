/**
 * _lib/tv-permission.ts - the reception TV's permission to run our display (LG "Developer Mode").
 *
 * The display is installed on the TV in LG's Developer Mode. That mode lasts 50 hours and must be renewed, or the
 * TV removes the display at its next restart and Developer Mode has to be set up again at the TV. Renewing is one
 * web request to LG that carries the TV's session code. Until 11 Dec 2026 only the laptop's helper renewed it, and
 * only while it was on the TV's own Wi-Fi; the laptop goes home with the owner, so on 11 Dec the permission was a
 * day from running out (owner: "if that option was available why didn't you do it from the first time you built
 * the app?"). Now the helper hands the code to the server once (reception-feed, op "permission") and the server
 * renews it twice a day (reception-tv-permission), wherever the laptop is.
 *
 * Pure: no network, no database. The code is a secret of the same weight as the display token: it is never logged
 * and never sent to a browser.
 */

/** LG's session lasts this long after each renewal. */
export const SESSION_HOURS = 50;

/** What the TV keeps in /var/luna/preferences/devmode_enabled. */
const CODE_RE = /^[A-Za-z0-9]{16,128}$/;

/** The code as the helper sent it, or null when it is not one. */
export function cleanCode(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return CODE_RE.test(s) ? s : null;
}

/** LG's address that sets the session's clock back to 50 hours. */
export function renewUrl(code: string): string {
  return `https://developer.lge.com/secure/ResetDevModeSession.dev?sessionToken=${encodeURIComponent(code)}`;
}

/**
 * One try. ok: LG set the clock back. Otherwise `why` says what happened, and `refused` is true when LG answered
 * and said no to the code (it is no longer the TV's: Developer Mode ended or was started afresh).
 * One shape, not a union: the functions are checked without strict null checks, which do not tell the two apart.
 */
export interface RenewAnswer { ok: boolean; refused?: boolean; why?: string }

/** Reads LG's answer. A good one is {"result":"success",...}; the code never appears in `why`. */
export function readAnswer(status: number, text: string): RenewAnswer {
  const body = String(text ?? "");
  if (status >= 200 && status < 300 && /"result"\s*:\s*"success"/.test(body)) return { ok: true };
  if (status < 200 || status >= 300) return { ok: false, refused: false, why: `LG's server answered ${status}` };
  // LG's own answer with another result is a no to this code. Any other page (a sign-in or "busy" page, a check
  // that the caller is a person) says nothing about the code: Fix it must not send the owner to the TV for that.
  if (/"result"\s*:\s*"/.test(body)) {
    const said = /"errorMsg"\s*:\s*"([^"]{0,120})"/.exec(body)?.[1] ?? "";
    return { ok: false, refused: true, why: said ? `LG said no: ${said}` : "LG said no to the TV's code" };
  }
  return { ok: false, refused: false, why: "LG's server answered with a page that is not a renewal" };
}

export interface PermissionRow {
  code_at: string | null; renewed_at: string | null; renewed_by: string | null;
  tried_at: string | null; error: string | null; refused: boolean | null;
}

/** What one try writes to public.reception_tv_permission. A failed try never wipes the last good renewal. */
export function rowAfter(answer: RenewAnswer, nowIso: string): Record<string, unknown> {
  if (answer.ok) return { renewed_at: nowIso, renewed_by: "server", tried_at: nowIso, error: null, refused: false };
  return { tried_at: nowIso, error: String(answer.why ?? "The renewal did not go through").slice(0, 300), refused: answer.refused === true };
}
