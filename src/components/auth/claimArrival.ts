/**
 * The message the access-card page leaves for the sign-in page when the password was set but the automatic
 * sign-in did not happen (ClaimAccess -> navigate("/auth", { state })). Router state only, never the URL:
 * it carries the login address the redemption answer returned.
 */
export interface ClaimArrival {
  /** the function answered that the password is set */
  saved: boolean;
  /** the login address from that answer, when it gave one */
  email: string | null;
}

export interface ClaimArrivalState {
  claimArrival: ClaimArrival;
}

/** Reads `location.state` defensively: anything that is not this shape is no arrival. */
export function readClaimArrival(state: unknown): ClaimArrival | null {
  if (!state || typeof state !== "object") return null;
  const raw = (state as { claimArrival?: unknown }).claimArrival;
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { saved?: unknown; email?: unknown };
  return {
    saved: r.saved === true,
    email: typeof r.email === "string" && r.email.trim() ? r.email.trim() : null,
  };
}
