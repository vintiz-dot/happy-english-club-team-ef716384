/**
 * Who else is using the microphone in this page (owner, 1 Dec 2026).
 *
 * Voice points listens all the time while the app is open. Anything else that
 * needs the microphone for itself (the voice set-up dialog, the phone
 * microphone page, the Highlights video recorder) takes a claim; while an
 * exclusive claim is held, voice points stands aside: on a laptop it pauses
 * the engine, on an iPhone it stops its track so the microphone is free.
 *
 *   const release = claimMic("voice-setup", { exclusive: true });
 *   ...
 *   release();
 *
 * Pure store: imports nothing, so the always-on suite can test it in node.
 */

export interface MicClaim {
  id: number;
  /** A short code for who holds it ("voice-setup", "phone-mic", "highlights"). */
  owner: string;
  /** Voice points must stand aside while it is held. */
  exclusive: boolean;
}

let claims: MicClaim[] = [];
let nextId = 1;
const subs = new Set<() => void>();

function notify(): void {
  subs.forEach((f) => {
    try {
      f();
    } catch {
      /* a listener's own problem */
    }
  });
}

/** Takes a claim on the microphone. Returns the function that lets it go (safe to call twice). */
export function claimMic(owner: string, opts: { exclusive: boolean } = { exclusive: true }): () => void {
  const claim: MicClaim = { id: nextId++, owner: String(owner || "other"), exclusive: opts?.exclusive !== false };
  claims = [...claims, claim];
  notify();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claims = claims.filter((c) => c.id !== claim.id);
    notify();
  };
}

/** Every claim held now, oldest first. */
export function micClaims(): readonly MicClaim[] {
  return claims;
}

/** The owner of the newest exclusive claim, or null when voice points may listen. */
export function exclusiveClaimOwner(): string | null {
  for (let i = claims.length - 1; i >= 0; i--) if (claims[i].exclusive) return claims[i].owner;
  return null;
}

/** Called after every change. Returns the unsubscribe. */
export function subscribeMicClaims(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

/** Tests only: forget every claim. */
export function resetMicClaimsForTests(): void {
  claims = [];
  notify();
}
