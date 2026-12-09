/**
 * Admin > Fix it, "Parent report pages" (owner, 9 Dec 2026, card: "Free: family page + phone alerts").
 * Migration 20261209230000_parent_push_alerts.sql; edge function parent-push; the parent's side is ParentAlerts.
 *
 * Each child has one private page of their lesson reports (/r/<token>, no sign-in). The school sends it to the family
 * ONCE: "Send on Zalo" opens the phone's share sheet with a ready Vietnamese message (pick Zalo, then the parent).
 * After that every approved report pings the phones where the parent tapped "Turn on alerts". This list shows, per
 * child, whether the page was opened and how many phones get alerts, so the owner knows whom to nudge.
 *   - Copy link: the page's address alone.
 *   - Test alert: one alert to that child's phones now (to check a parent's setup, or the owner's own phone).
 *   - New link: the old one stops working and its phones stop getting alerts (a link sent to the wrong person).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Copy, Loader2, Send } from "lucide-react";
import { Section, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { familyShareText } from "@/lib/parentAlerts";

const db = supabase as any;
const KEY = ["fix-it", "parent-links"] as const;
const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));

interface Row {
  student_id: string; full_name: string; family_name: string | null; class_names: string | null; token: string | null;
  last_seen_at: string | null; phones: number; last_alert_at: string | null;
}

function when(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function readRows(): Promise<Row[] | "missing"> {
  const { data, error } = await db.rpc("parent_links_overview");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return (data ?? []) as Row[];
}

const pageUrl = (token: string) => `${window.location.origin}/r/${token}`;

export function ParentLinks() {
  const qc = useQueryClient();
  const rows = useQuery({ queryKey: KEY, queryFn: readRows, staleTime: 30_000, refetchInterval: 120_000, retry: false });
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [renew, setRenew] = useState<Row | null>(null);

  const list = useMemo(() => (rows.data && rows.data !== "missing" ? rows.data : []), [rows.data]);
  const shown = useMemo(() => {
    const f = find.trim().toLowerCase();
    if (!f) return list;
    return list.filter((r) => [r.full_name, r.family_name, r.class_names].some((x) => String(x ?? "").toLowerCase().includes(f)));
  }, [list, find]);

  if (rows.isLoading || rows.data === "missing") return null;
  if (rows.isError) {
    return (
      <Section title="Parent report pages" description="Each child's lesson reports for their parents, with phone alerts." divided>
        <p className="text-sm text-hec-ink-soft">The list could not be read: {errText(rows.error)}. Press Check again.</p>
      </Section>
    );
  }

  const opened = list.filter((r) => r.last_seen_at).length;
  const alerted = list.filter((r) => r.phones > 0).length;

  async function linkOf(r: Row): Promise<string> {
    if (r.token) return r.token;
    const { data, error } = await db.rpc("parent_link_for_student", { p_student: r.student_id });
    if (error) throw error;
    qc.invalidateQueries({ queryKey: KEY });
    return String(data);
  }

  async function send(r: Row) {
    setBusy(`send-${r.student_id}`);
    setNote(null);
    try {
      const url = pageUrl(await linkOf(r));
      const text = familyShareText(r.full_name, url);
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ text });
          return;
        } catch (e) {
          if ((e as Error)?.name === "AbortError") return;
        }
      }
      await navigator.clipboard.writeText(text);
      setNote({ ok: true, text: `The message for ${r.full_name}'s family is copied. Paste it into their Zalo chat.` });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  async function copy(r: Row) {
    try {
      await navigator.clipboard.writeText(pageUrl(await linkOf(r)));
      setCopied(r.student_id);
      window.setTimeout(() => setCopied(null), 2500);
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    }
  }

  async function test(r: Row) {
    setBusy(`test-${r.student_id}`);
    setNote(null);
    try {
      const { data, error } = await supabase.functions.invoke("parent-push", { body: { action: "test", student_id: r.student_id } });
      if (error) throw new Error(await functionErrorMessage(error));
      const d = data as { reached: number; phones: number; dropped: number; error: string | null };
      setNote(d.reached > 0
        ? { ok: true, text: `Test alert sent to ${d.reached} of ${d.phones} phone${d.phones === 1 ? "" : "s"} for ${r.full_name}.${d.dropped ? ` ${d.dropped} phone had turned alerts off and was removed.` : ""}` }
        : { ok: false, text: `No phone took the test alert${d.error ? `: ${d.error}` : ""}.` });
      qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section
      title="Parent report pages"
      description="Send each family their child's page once, on Zalo. After that, every approved lesson report pings the phones where a parent turned on alerts. Free: no Zalo plan, no phone numbers."
      divided
    >
      <Surface padding="sm" className="mb-4 space-y-1 text-sm">
        <p>
          <strong>{opened}</strong> of {list.length} children's pages opened by a parent · <strong>{alerted}</strong> with alerts on.
        </p>
        <p className="text-hec-ink-soft">
          On your phone, Send on Zalo opens the share menu with the message ready: pick Zalo, then the parent. On a computer it copies the message.
          A parent on an iPhone adds the page to the home screen first; the page shows them how.
        </p>
      </Surface>

      {note ? (
        <p role="status" className={note.ok ? "mb-3 text-sm text-hec-ink" : "mb-3 text-sm text-hec-danger"}>{note.text}</p>
      ) : null}

      <div className="mb-3 max-w-sm">
        <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a child, family or class" aria-label="Find a child, family or class" />
      </div>

      <ul className="divide-y divide-hec-line">
        {shown.map((r) => (
          <li key={r.student_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium text-hec-ink">{r.full_name}</p>
              <p className="text-xs text-hec-ink-soft">{[r.family_name, r.class_names].filter(Boolean).join(" · ") || "No class now"}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {r.phones > 0 ? (
                  <StatusBadge tone="success">{`Alerts on · ${r.phones} phone${r.phones === 1 ? "" : "s"}`}</StatusBadge>
                ) : r.last_seen_at ? (
                  <StatusBadge tone="warn">{`Opened ${when(r.last_seen_at)} · alerts off`}</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Not opened yet</StatusBadge>
                )}
                {r.last_alert_at ? <span className="text-xs text-hec-ink-soft">Last alert {when(r.last_alert_at)}</span> : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => send(r)} disabled={busy !== null}>
                {busy === `send-${r.student_id}` ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Send aria-hidden="true" className="h-4 w-4" />}
                Send on Zalo
              </Button>
              <Button size="sm" variant="outline" onClick={() => copy(r)} disabled={busy !== null}>
                {copied === r.student_id ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                {copied === r.student_id ? "Copied" : "Copy link"}
              </Button>
              {r.phones > 0 ? (
                <Button size="sm" variant="outline" onClick={() => test(r)} disabled={busy !== null}>
                  {busy === `test-${r.student_id}` ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Bell aria-hidden="true" className="h-4 w-4" />}
                  Test alert
                </Button>
              ) : null}
              {r.token ? (
                <Button size="sm" variant="ghost" onClick={() => setRenew(r)} disabled={busy !== null}>New link</Button>
              ) : null}
            </div>
          </li>
        ))}
        {!shown.length ? <li className="py-3 text-sm text-hec-ink-soft">No child matches.</li> : null}
      </ul>

      <ConfirmDestructiveDialog
        open={renew !== null}
        onOpenChange={(o) => { if (!o) setRenew(null); }}
        title={renew ? `New link for ${renew.full_name}?` : "New link?"}
        description="The old link stops working and the phones that turned on alerts with it stop getting them. Send the new link to the family afterwards."
        keepLabel="Keep the link"
        actionLabel="Make a new link"
        busyLabel="Making…"
        onConfirm={async () => {
          if (!renew) return;
          const { error } = await db.rpc("report_parent_link_renew", { p_student: renew.student_id });
          if (error) { setNote({ ok: false, text: errText(error) }); return; }
          setNote({ ok: true, text: `${renew.full_name} has a new link. Press Send on Zalo to send it.` });
          setRenew(null);
          qc.invalidateQueries({ queryKey: KEY });
        }}
      />
    </Section>
  );
}
