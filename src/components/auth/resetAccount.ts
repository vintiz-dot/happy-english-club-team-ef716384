/**
 * Whose password the reset page changes, kept in step with the session (Project Aurelia C3, QA-ENGINEERING-3 Minor 4).
 * Pure: imports nothing, so scripts/pgtest/signup-form.test.mjs runs it as it is.
 *
 * The page names the account the session holds. Another tab can sign in as someone else while the form is open; the
 * client then sends an auth event with the new session, and `updateUser` would change THAT account's password while
 * the page still named the first. So every event (SIGNED_IN, SIGNED_OUT, USER_UPDATED, TOKEN_REFRESHED,
 * INITIAL_SESSION, PASSWORD_RECOVERY) passes its session through `accountChangeOf`, and a different person while the
 * form is open is said, with the typed passwords cleared. Nothing here calls the auth client.
 */

/** The session's person: user id and e-mail. null = no session on this device. */
export type ResetIdentity = { id: string | null; email: string | null } | null;

/** What changed while the form was open: another account, or none at all. */
export type ResetAccountChange = { kind: "changed"; email: string | null } | { kind: "signedOut" };

/** The person a session holds, as the session already carries it (no call). */
export function identityOf(session: { user?: { id?: string | null; email?: string | null } | null } | null | undefined): ResetIdentity {
  const user = session?.user;
  return user ? { id: user.id ?? null, email: user.email ?? null } : null;
}

const key = (i: ResetIdentity): string | null => (i ? i.id ?? i.email ?? "" : null);

/**
 * The change to say, or null. `prev` undefined = the page has not heard who it is yet (the first answer only sets
 * it). Before the form is open nothing is said: the account shown then is simply the latest one. The same person
 * again (a refreshed token, the user updated by this page's own save) is no change.
 */
export function accountChangeOf(prev: ResetIdentity | undefined, next: ResetIdentity, formOpen: boolean): ResetAccountChange | null {
  if (prev === undefined || !formOpen) return null;
  if (key(prev) === key(next)) return null;
  if (next === null) return { kind: "signedOut" };
  return { kind: "changed", email: next.email };
}

/**
 * What the page says now, against the person the form OPENED for: another person, or no session; null once the
 * session is that person again (signed out and back in as them in another tab), so the warning does not outlive the
 * change. `openedAs` undefined = the form has not opened for anyone yet.
 */
export function accountNoticeOf(openedAs: ResetIdentity | undefined, next: ResetIdentity): ResetAccountChange | null {
  if (openedAs === undefined || key(openedAs) === key(next)) return null;
  if (next === null) return { kind: "signedOut" };
  return { kind: "changed", email: next.email };
}

/**
 * True when the landing URL carries a Supabase recovery signal (implicit `#...type=recovery`,
 * PKCE `?code=...`, or OTP `?token_hash=...`) and no provider error (KNOWN_ISSUES A31).
 */
export function hasRecoveryParams(hash: string, search: string): boolean {
  const sources = [hash, search];
  for (const raw of sources) {
    if (!raw) continue;
    const p = new URLSearchParams(raw.replace(/^[#?]/, ""));
    if (p.get("error") || p.get("error_code") || p.get("error_description")) return false;
  }
  for (const raw of sources) {
    if (!raw) continue;
    const p = new URLSearchParams(raw.replace(/^[#?]/, ""));
    const type = p.get("type");
    if (type === "recovery") return true;
    if ((p.get("code") || p.get("token_hash")) && (!type || type === "recovery")) return true;
  }
  return false;
}

/**
 * Pure gate for whether `getSession()` on mount may open the reset form:
 * requires a real session AND an active recovery flow (`PASSWORD_RECOVERY` event or recovery URL params).
 */
export function shouldReadyFromSession(hasSession: boolean, hasRecoveryFlow: boolean): boolean {
  return hasSession && hasRecoveryFlow;
}
