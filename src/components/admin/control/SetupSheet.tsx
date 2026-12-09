/**
 * Admin > Control center, "Set up the restart button": the two settings the owner adds once in Supabase so the page
 * can restart the database, even while it is frozen (supabase/functions/ops-control/index.ts, docs/CONTROL_CENTER.md).
 *
 * The page never sees the key: the owner makes it in Supabase and pastes it into Supabase. The page only shows the
 * setting names to copy, the admins' ids (not secret: an id lets no one in) and, after Check again, whether each
 * setting is there. A key made only for this page can be taken back on its own without touching anything else.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { readAdminIds } from "./data";

export const TOKENS_URL = "https://supabase.com/dashboard/account/tokens";
export const SECRETS_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv/functions/secrets";
const KEY_NAME = "HEC_SUPABASE_MGMT_TOKEN";
const ADMINS_NAME = "HEC_CONTROL_ADMINS";

function CopyButton({ text, label, what }: { text: string; label: string; what: string }) {
  const [done, setDone] = useState<"ok" | "no" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone("ok");
    } catch {
      setDone("no");
    }
    window.setTimeout(() => setDone(null), 2_000);
  };
  return (
    <Button type="button" size="sm" variant="outline" onClick={copy} aria-label={`Copy ${what}`}>
      {done === "ok" ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
      {done === "ok" ? "Copied" : done === "no" ? "Select and copy" : label}
    </Button>
  );
}

function Done({ yes, text }: { yes: boolean; text: string }) {
  return (
    <li className="flex items-center gap-2 text-hec-small">
      <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", yes ? "bg-hec-leaf" : "bg-hec-line-strong")} />
      <span>{text}: <span className="font-medium">{yes ? "added" : "not yet"}</span></span>
    </li>
  );
}

export function SetupSheet({ open, onOpenChange, keyThere, adminsThere, myId, onCheck, checking }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null: not known (the check did not answer). */
  keyThere: boolean | null;
  adminsThere: boolean | null;
  myId: string | null;
  onCheck: () => void;
  checking: boolean;
}) {
  const admins = useQuery({ queryKey: ["control", "admins"], queryFn: readAdminIds, enabled: open, staleTime: 10 * 60_000, retry: false });
  const ids = admins.data ?? [];
  const value = ids.join(",");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Set up the restart button</DialogTitle>
          <DialogDescription>
            Two settings in Supabase let this page restart the database, even while it is frozen. You add them once; it takes about 3 minutes.
          </DialogDescription>
        </DialogHeader>

        <ol className="space-y-5 text-hec-small">
          <li className="space-y-2">
            <p className="font-medium">1. Make a key for this page</p>
            <p className="text-hec-ink-soft">
              Press Generate new token and name it <span className="font-medium text-hec-ink">HEC control center</span>. Give it only the app's project
              (aswgmbefikhsnhogtryv) and only <span className="font-medium text-hec-ink">Project settings: Read and write</span>. Copy the key it shows; Supabase shows it once.
            </p>
            <Button asChild size="sm" variant="outline">
              <a href={TOKENS_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open Access tokens</a>
            </Button>
          </li>
          <li className="space-y-2">
            <p className="font-medium">2. Add the two settings</p>
            <p className="text-hec-ink-soft">On the Edge Function Secrets page, add both, then press Save.</p>
            <Button asChild size="sm" variant="outline">
              <a href={SECRETS_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open Edge Function Secrets</a>
            </Button>
            <div className="space-y-3 rounded-hec-md border border-hec-line p-3">
              <div className="space-y-1.5">
                <p className="text-hec-caption text-hec-ink-soft">First name</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-hec-sunken px-2 py-1 font-mono text-hec-caption">{KEY_NAME}</code>
                  <CopyButton text={KEY_NAME} label="Copy name" what="the first name" />
                </div>
                <p className="text-hec-caption text-hec-ink-soft">Its value: the key from step 1.</p>
              </div>
              <div className="space-y-1.5 border-t border-hec-line pt-3">
                <p className="text-hec-caption text-hec-ink-soft">Second name</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-hec-sunken px-2 py-1 font-mono text-hec-caption">{ADMINS_NAME}</code>
                  <CopyButton text={ADMINS_NAME} label="Copy name" what="the second name" />
                </div>
                <p className="text-hec-caption text-hec-ink-soft">
                  Its value: the admins of the app{ids.length ? ` (${ids.length})` : ""}. They are the only people who can restart while the database is frozen.
                </p>
                {admins.isLoading ? (
                  <p className="flex items-center gap-2 text-hec-caption text-hec-ink-soft"><Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />Finding the admins…</p>
                ) : admins.isError ? (
                  <p className="text-hec-caption text-hec-danger">The admins could not be read: the database may not be answering. Try again once it is back.</p>
                ) : (
                  <div className="flex flex-wrap items-start gap-2">
                    <code className="min-w-0 max-w-full break-all rounded bg-hec-sunken px-2 py-1 font-mono text-hec-caption">{value || "–"}</code>
                    {value ? <CopyButton text={value} label="Copy value" what="the admins' ids" /> : null}
                  </div>
                )}
                {myId && ids.length && !ids.includes(myId) ? (
                  <p className="text-hec-caption text-hec-warn">You are not in this list.</p>
                ) : null}
              </div>
            </div>
          </li>
          <li className="space-y-2">
            <p className="font-medium">3. Check</p>
            <p className="text-hec-ink-soft">Press Check again. Both lines turn green; the restart button then works from this page.</p>
            <ul className="space-y-1">
              <Done yes={!!keyThere} text="The key" />
              <Done yes={!!adminsThere} text="The admins" />
            </ul>
          </li>
        </ol>

        <p className="text-hec-caption text-hec-ink-soft">
          The key stays in Supabase: this page never sees it. To take it back, delete HEC control center on the Access tokens page; nothing else stops working.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={onCheck} disabled={checking} aria-busy={checking || undefined}>
            {checking ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {checking ? "Checking…" : "Check again"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
