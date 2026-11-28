import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { SchoolName } from "@/components/auth/AuthFrame";

type OAuthResult = { data: any; error: { message: string } | null };
type OAuthApi = {
  getAuthorizationDetails: (id: string) => Promise<OAuthResult>;
  approveAuthorization: (id: string) => Promise<OAuthResult>;
  denyAuthorization: (id: string) => Promise<OAuthResult>;
};
const oauth = () => (supabase.auth as unknown as { oauth: OAuthApi }).oauth;

export default function OAuthConsent() {
  const [params] = useSearchParams();
  const authorizationId = params.get("authorization_id") ?? "";
  const [details, setDetails] = useState<any>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!authorizationId) return setError("This connection link is missing its request ID.");
        const { data: sess } = await supabase.auth.getSession();
        if (!sess.session) {
          const next = window.location.pathname + window.location.search;
          window.location.href = "/auth?next=" + encodeURIComponent(next);
          return;
        }
        setEmail(sess.session.user.email ?? null);
        const { data, error } = await oauth().getAuthorizationDetails(authorizationId);
        if (!active) return;
        if (error) return setError(error.message);
        const immediate = data?.redirect_url ?? data?.redirect_to;
        if (immediate && !data?.client) { window.location.href = immediate; return; }
        setDetails(data);
      } catch (e: any) {
        if (active) setError(e?.message ?? "Something went wrong.");
      }
    })();
    return () => { active = false; };
  }, [authorizationId]);

  async function decide(approve: boolean) {
    setBusy(true);
    try {
      const { data, error } = approve
        ? await oauth().approveAuthorization(authorizationId)
        : await oauth().denyAuthorization(authorizationId);
      if (error) throw new Error(error.message);
      const target = data?.redirect_url ?? data?.redirect_to;
      if (!target) throw new Error("No redirect was returned.");
      window.location.href = target;
    } catch (e: any) {
      setBusy(false);
      setError(`${approve ? "Approving" : "Cancelling"} failed: ${e?.message ?? "unknown error"}`);
    }
  }

  const clientName = details?.client?.name ?? details?.client?.client_name ?? "An app";
  const redirect = details?.redirect_uri ?? details?.client?.redirect_uri;
  const scopes: string[] = String(details?.scope ?? "").split(" ").filter(Boolean);
  const scopeLabel = (s: string) =>
    s === "openid" ? "Confirm who you are" : s === "email" ? "Share your email address" : s === "profile" ? "Share your basic profile" : `Additional permission requested: ${s}`;

  // Presentation (Aurelia AUTH): the front door's paper, the school mark, a serif heading and the request
  // in one quiet panel. The request, its scopes text and the two decisions are exactly as before.
  return (
    <main className="min-h-screen bg-hec-paper px-4 py-6 text-hec-ink sm:px-8 sm:py-12">
      <div className="mx-auto w-full max-w-md space-y-8">
        <SchoolName size="sm" />
        <h1 className="break-words font-display text-hec-h1 font-medium text-hec-ink sm:text-hec-display">
          {details ? `Connect ${clientName} to Happy English Club` : "Connection request"}
        </h1>
        <div className="space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-hec-small text-hec-ink shadow-hec-1 sm:p-6">
          {error ? (
              <p role="alert" className="flex items-start gap-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-danger">
                <AlertCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">Could not complete this request: {error}</span>
              </p>
            ) : !details ? (
            <div role="status" aria-live="polite" className="space-y-3">
              <span className="sr-only">Loading…</span>
              <span aria-hidden="true" className="hec-skeleton block h-4 w-2/3 rounded-hec-sm bg-hec-sunken" />
              <span aria-hidden="true" className="hec-skeleton block h-4 w-full rounded-hec-sm bg-hec-sunken" />
              <span aria-hidden="true" className="hec-skeleton block h-4 w-4/5 rounded-hec-sm bg-hec-sunken" />
            </div>
          ) : (
            <>
              {email && <p>Signed in as <strong className="break-all font-semibold">{email}</strong></p>}
              <p>{clientName} will be able to use this app's read-only tools as you, while you stay signed in.</p>
              {redirect && <p className="text-hec-ink-soft break-all">Returns to: {redirect}</p>}
              {scopes.length > 0 && (
                <ul className="list-disc space-y-1 border-t border-hec-line pl-6 pt-4">{scopes.map((s) => <li key={s}>{scopeLabel(s)}</li>)}</ul>
              )}
              <p className="text-hec-ink-soft">This does not bypass this app's permissions — it only sees what your account can already see.</p>
              <div className={"flex flex-col gap-3 pt-2 sm:flex-row [&>button]:w-full sm:[&>button]:w-auto"}>
                <Button disabled={busy} onClick={() => decide(true)}>Approve</Button>
                <Button variant="outline" disabled={busy} onClick={() => decide(false)}>Cancel connection</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
