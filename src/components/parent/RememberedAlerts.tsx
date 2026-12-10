/**
 * "Get an alert for each new report", inside the app, for a phone that signed up from the child's report link (owner,
 * 10 Dec 2026). The sign-up keeps the child's link on the phone (parentSignup.rememberLink), so the same card as on the
 * link page (ParentAlerts) can be offered on the child's reports once the family is signed in. A phone that never
 * opened the child's link has nothing remembered: nothing is drawn. The Zalo card (ParentZalo) comes with it.
 */
import { useMemo } from "react";
import { rememberedLink } from "@/lib/parentSignup";
import { ParentAlerts } from "./ParentAlerts";
import { ParentZalo } from "./ParentZalo";

export function RememberedAlerts({ studentId }: { studentId: string | null | undefined }) {
  const token = useMemo(() => {
    try { return rememberedLink(window.localStorage, studentId); } catch { return null; }
  }, [studentId]);
  return token ? (
    <>
      <ParentZalo token={token} />
      <ParentAlerts token={token} />
    </>
  ) : null;
}
