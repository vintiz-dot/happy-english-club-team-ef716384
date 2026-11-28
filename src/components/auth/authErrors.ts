/**
 * Turns the message an authentication call failed with into words for the person, English and Vietnamese.
 * Presentation only: it reads the message the call already returned and changes nothing about the call.
 *
 * A message it recognises becomes one sentence in both languages. A message it does not recognise is never
 * shown in English alone: the person reads a bilingual "this page does not recognise the answer" line and
 * the plain next step (both languages), and the service's own sentence sits beneath in a quieter style
 * (`detail`), so no information is lost.
 */
import { authText, type BiText } from "./BiLine";
import type { AuthCopyKey } from "@/lib/copy/auth";

export interface AuthErrorWords {
  text: BiText;
  next: BiText | null;
  /** the service's own sentence, only for an answer that was not recognised */
  detail: string | null;
}

export function describeAuthError(message: string | null | undefined): AuthErrorWords {
  const m = String(message ?? "").trim();
  const low = m.toLowerCase();
  const said = (k: AuthCopyKey): AuthErrorWords => ({ text: authText(k), next: null, detail: null });
  if (low.includes("invalid login credentials")) return said("error.invalidCredentials");
  if (low.includes("email not confirmed")) return said("error.notConfirmed");
  if (low.includes("already registered") || low.includes("already been registered")) return said("error.alreadyRegistered");
  if (low.includes("rate limit") || low.includes("too many")) return said("error.rateLimited");
  if (low.includes("failed to fetch") || low.includes("networkerror") || low.includes("network request failed")) {
    return said("error.network");
  }
  // Supabase Auth's own sentences for a password it will not take.
  if (low.includes("should be different from the old password")) return said("error.samePassword");
  if (low.includes("password should be at least")) return said("error.passwordShort");
  if (low.includes("weak") && low.includes("password")) return said("error.weakPassword");
  // updateUser on a page whose recovery session is gone (an expired or used link, or a reload after it ran out).
  if (low.includes("auth session missing")) return said("error.sessionMissing");
  return { text: authText("error.unknown"), next: authText("error.genericNext"), detail: m || null };
}
