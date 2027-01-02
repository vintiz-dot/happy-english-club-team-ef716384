/**
 * The tap that signs a parent's phone in from their child's lesson report link (owner, 10 Dec 2026). The rules are
 * in src/lib/parentSignup.ts; the server is the edge function parent-link-signup.
 *
 * open({ next, pin, newPin }): asks the server with the link and this browser's id. The answer is a one-time sign-in
 * token, exchanged at once (auth.verifyOtp); the session is kept by the browser as any sign-in is, so the phone stays
 * signed in. Then the child is selected and the app opens on `next` (a page inside the app) or the child's reports.
 * Any other answer is kept in `step` for the card to say: choose a PIN, give the PIN, or why it did not open.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { deviceId, nextPath, rememberLink, signupFailure, type SignupFailure } from "@/lib/parentSignup";

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export interface OpenOptions { next?: string | null; pin?: string; newPin?: string }

export function useParentSignup(token: string) {
  const navigate = useNavigate();
  const { setStudentId } = useStudentProfile();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<SignupFailure | null>(null);
  // Where to go once signed in: kept across the PIN step.
  const wanted = useRef<string | null>(null);

  const open = useCallback(async (opts: OpenOptions = {}) => {
    if (opts.next !== undefined) wanted.current = opts.next;
    setBusy(true);
    try {
      const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
      let status: number | null = null;
      let body: unknown = null;
      try {
        const res = await fetch(`${getSupabaseBaseUrl()}/functions/v1/parent-link-signup`, {
          method: "POST",
          // The app's public key, never a session: whoever is signed in on this phone is not the one signing up.
          headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            action: "open",
            token,
            device: deviceId(storage(), (n) => crypto.getRandomValues(new Uint8Array(n))),
            ...(opts.pin ? { pin: opts.pin } : {}),
            ...(opts.newPin ? { new_pin: opts.newPin } : {}),
          }),
        });
        status = res.status;
        body = await res.json().catch(() => null);
        if (status === 429 && (!body || typeof body !== "object" || !("retryAfter" in body))) {
          const h = Number(res.headers.get("Retry-After") ?? "");
          if (Number.isFinite(h) && h > 0) {
            body = { ...(body && typeof body === "object" ? body : {}), retryAfter: h };
          }
        }
      } catch {
        setStep({ kind: "tryAgain" });
        return false;
      }
      const ok = body as { ok?: boolean; token_hash?: string; student_id?: string } | null;
      if (status !== 200 || !ok?.ok || !ok.token_hash || !ok.student_id) {
        setStep(signupFailure(status, body));
        return false;
      }
      const { error } = await supabase.auth.verifyOtp({ token_hash: ok.token_hash, type: "magiclink" });
      if (error) {
        setStep({ kind: "tryAgain" });
        return false;
      }
      rememberLink(storage(), ok.student_id, token);
      setStudentId(ok.student_id);
      setStep(null);
      navigate(nextPath(wanted.current, ok.student_id), { replace: true });
      return true;
    } finally {
      setBusy(false);
    }
  }, [token, navigate, setStudentId]);

  return { busy, step, open, clear: () => setStep(null) };
}
