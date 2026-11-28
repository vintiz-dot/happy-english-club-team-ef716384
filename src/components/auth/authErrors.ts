/**
 * Turns the message an authentication call failed with into words for the person, English and Vietnamese.
 * Presentation only: it reads the message the call already returned and changes nothing about the call.
 * A message it does not recognise is shown as it came, with a plain "what to do next" in Vietnamese, so no
 * information is lost.
 */
import { authText, type BiText } from "./BiLine";
import { authCopy } from "@/lib/copy/auth";

export function describeAuthError(message: string | null | undefined): BiText {
  const m = String(message ?? "").trim();
  const low = m.toLowerCase();
  if (low.includes("invalid login credentials")) return authText("error.invalidCredentials");
  if (low.includes("email not confirmed")) return authText("error.notConfirmed");
  if (low.includes("already registered") || low.includes("already been registered")) return authText("error.alreadyRegistered");
  if (low.includes("rate limit") || low.includes("too many")) return authText("error.rateLimited");
  if (low.includes("failed to fetch") || low.includes("networkerror") || low.includes("network request failed")) {
    return authText("error.network");
  }
  return { en: m || authCopy["error.genericNext"].en, vi: authCopy["error.genericNext"].vi };
}
