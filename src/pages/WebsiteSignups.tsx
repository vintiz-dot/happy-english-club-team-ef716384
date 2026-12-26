/**
 * /admin/website-signups: what families sent from hanoienglish.com, the Summer Camp pre-registration and the
 * homepage's "Get in touch" form (owner, 7 Dec 2026: sign-ups go to the app's admin list). Newest first; each one
 * has its call, Zalo, WhatsApp and email buttons, a status and a staff note. The table and who may do what are
 * `20261207180000_website_signups.sql`; words and links are `src/lib/websiteSignups.ts`.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, Download, Mail, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dateTimeText } from "@/lib/schoolDateTime";
import {
  CONTACT_LABEL,
  STATUSES,
  childLine,
  childrenOf,
  sourceLabel,
  statusOf,
  telLink,
  toCsv,
  whatLine,
  whatsappLink,
  zaloLink,
  type SignupStatus,
  type WebsiteSignup,
} from "@/lib/websiteSignups";

// The table is newer than the generated types (20261207180000).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Filter = "open" | "camp" | "enquiry" | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "To follow up" },
  { value: "camp", label: "Summer camp" },
  { value: "enquiry", label: "Enquiries" },
  { value: "all", label: "Everything" },
];

function SignupCard({ s, onSaved }: { s: WebsiteSignup; onSaved: () => void }) {
  const { user } = useAuth();
  const [note, setNote] = useState(s.admin_note ?? "");
  const [busy, setBusy] = useState(false);
  const zalo = zaloLink(s.zalo || s.phone);
  const wa = s.contact_by === "whatsapp" ? whatsappLink(s.phone) : null;
  const st = statusOf(s.status);
  const kids = childrenOf(s);

  const save = async (patch: Partial<Pick<WebsiteSignup, "status" | "admin_note">>) => {
    setBusy(true);
    const { error } = await db.from("website_signups")
      .update({ ...patch, handled_by: user?.id ?? null, handled_at: new Date().toISOString() })
      .eq("id", s.id);
    setBusy(false);
    if (error) { toast.error("Not saved", { description: error.message }); return; }
    toast.success("Saved");
    onSaved();
  };

  return (
    <li className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-hec-body font-medium text-hec-ink">{s.parent_name || "A parent (no name given)"}</p>
          <p className="text-hec-small text-hec-ink-soft">
            {whatLine(s)} · {dateTimeText(s.created_at)} · wrote in {s.lang === "vi" ? "Vietnamese" : "English"}
            {s.returning_family ? " · came to camp in 2026" : ""}
            {sourceLabel(s.source) ? ` · came from: ${sourceLabel(s.source)}` : ""}
          </p>
        </div>
        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
      </div>

      {kids.length > 0 ? (
        <ul className="space-y-0.5 text-hec-small text-hec-ink">
          {kids.map((c, i) => <li key={i}>{childLine(c)}</li>)}
        </ul>
      ) : null}
      {s.message ? <p className="whitespace-pre-wrap rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink">{s.message}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm" className="min-h-hec-target"><a href={telLink(s.phone)}><Phone className="mr-1 h-4 w-4" aria-hidden />Call {s.phone}</a></Button>
        {zalo ? <Button asChild variant="outline" size="sm" className="min-h-hec-target"><a href={zalo} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-1 h-4 w-4" aria-hidden />Zalo</a></Button> : null}
        {wa ? <Button asChild variant="outline" size="sm" className="min-h-hec-target"><a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-1 h-4 w-4" aria-hidden />WhatsApp</a></Button> : null}
        {s.email ? <Button asChild variant="outline" size="sm" className="min-h-hec-target"><a href={`mailto:${s.email}`}><Mail className="mr-1 h-4 w-4" aria-hidden />{s.email}</a></Button> : null}
        {(() => {
          const firstKid = kids[0];
          const cand = firstKid?.name?.trim() || (s.parent_name ? `${s.parent_name}'s child` : "");
          if (!cand) return null;
          const gradeNum = firstKid?.grade ? /(\d{1,2})/.exec(firstKid.grade)?.[1] : undefined;
          const qs = new URLSearchParams({
            tab: "level-defense",
            sub: "diagnostics",
            candidate: cand,
            ...(gradeNum ? { grade: gradeNum } : {}),
            ...(s.phone ? { contact: `${s.parent_name ? `${s.parent_name} · ` : ""}${s.phone}` } : {}),
            signup: s.id,
          });
          return (
            <Button asChild variant="outline" size="sm" className="min-h-hec-target">
              <Link to={`/admin?${qs.toString()}`}>
                <Compass className="mr-1 h-4 w-4" aria-hidden />
                Diagnostic link
              </Link>
            </Button>
          );
        })()}
      </div>
      {s.contact_by ? <p className="text-hec-small text-hec-ink-soft">Prefers {CONTACT_LABEL[s.contact_by]}.</p> : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-hec-line pt-3">
        <label htmlFor={`st-${s.id}`} className="text-hec-small text-hec-ink-soft">Status</label>
        <select
          id={`st-${s.id}`}
          className="min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-2 text-hec-small text-hec-ink"
          value={s.status}
          disabled={busy}
          onChange={(e) => { void save({ status: e.target.value as SignupStatus }); }}
        >
          {STATUSES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`note-${s.id}`} className="text-hec-small text-hec-ink-soft">Staff note (families never see it)</label>
        <Textarea id={`note-${s.id}`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        {note !== (s.admin_note ?? "") ? (
          <Button size="sm" className="min-h-hec-target" disabled={busy} onClick={() => { void save({ admin_note: note.trim() || null }); }}>Save note</Button>
        ) : null}
      </div>
    </li>
  );
}

export default function WebsiteSignups() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("open");
  const q = useQuery({
    queryKey: ["admin-website-signups"],
    queryFn: async () => {
      const { data, error } = await db.from("website_signups").select("*").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as WebsiteSignup[];
    },
  });
  const shown = useMemo(() => (q.data ?? []).filter((s) =>
    filter === "all" ? true
      : filter === "open" ? s.status === "new" || s.status === "waitlist"
        : s.kind === filter), [q.data, filter]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-website-signups"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-alerts-queues"] });
  };
  const download = () => {
    const blob = new Blob(["﻿" + toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `website-signups-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Layout title="Website sign-ups">
      <Page variant="workspace">
        <PageHeader
          eyebrow="People"
          title="Website sign-ups"
          description="Families who pre-registered for summer camp or sent the enquiry form on hanoienglish.com. Contact each one, then set the status so the next person knows."
        />
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <Button key={f.value} size="sm" variant={filter === f.value ? "default" : "outline"} className="min-h-hec-target"
              aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </Button>
          ))}
          <Button size="sm" variant="outline" className="ml-auto min-h-hec-target" onClick={download} disabled={shown.length === 0}>
            <Download className="mr-1 h-4 w-4" aria-hidden />Download these ({shown.length})
          </Button>
        </div>
        {q.isLoading ? <SkeletonRows rows={4} label="Loading website sign-ups" />
          : q.isError ? (
            <ErrorState
              title="Website sign-ups could not be loaded"
              body="This is a failed read, not an empty list. If the table is new, the migration 20261207180000_website_signups.sql may not be pasted yet."
              onRetry={() => { void q.refetch(); }}
              retrying={q.isFetching}
            />
          ) : shown.length === 0 ? (
            <EmptyState title={filter === "open" ? "Nobody is waiting for a call" : "No sign-ups here yet"} body="New ones from the website appear here." />
          ) : (
            <ul className="space-y-3">{shown.map((s) => <SignupCard key={s.id + s.status + (s.admin_note ?? "")} s={s} onSaved={refresh} />)}</ul>
          )}
      </Page>
    </Layout>
  );
}
