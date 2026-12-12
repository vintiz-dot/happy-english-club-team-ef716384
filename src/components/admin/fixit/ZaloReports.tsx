/**
 * Admin > Fix it, lesson reports to parents by Zalo (owner, 9 Dec 2026: "build my zalo oa account to automatically
 * send reports to parents when lesson reports are ready"; card: phone-number messages, ZNS).
 * Migration 20261209200000_zalo_lesson_reports.sql; edge function zalo-reports.
 *
 * One section that does everything without asking Claude:
 *   - connect: the Zalo app's ID and secret key, the return address to paste into the Zalo app, Connect Zalo (Zalo's
 *     own permission page, then back here, where the answer is finished on the server);
 *   - the approved message (template) ID, the owner's own number for tests, Send a test to my phone;
 *   - Off / Test / Live. Test sends one message per lesson to the owner's number only; Live sends to parents and asks
 *     first;
 *   - each family's Zalo number (typed here; 0912..., +84..., spaces all fine) and "No Zalo reports";
 *   - the last messages with what happened and why, and Send again for one that failed.
 *
 * Owner, 12 Dec 2026 ("the zalo list collapsible. it's too long"): the part folds to one line (Fold.tsx, words in
 * src/lib/fixitFolds.ts reportsFoldWords), problems kept in sight; it opens by itself on the way back from Zalo's
 * permission page. Inside, the recent messages are behind "Show recent messages" and are read only once shown.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircle } from "lucide-react";
import { Section, StatusBadge, Surface } from "@/components/aurelia";
import { FoldSection, useFold } from "@/components/admin/fixit/Fold";
import { reportsFoldWords } from "@/lib/fixitFolds";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { ZALO_TEMPLATE_PARAMS, phoneShown, sendStateWords, zaloCallbackFromUrl } from "@/lib/zaloReports";

const db = supabase as any;
const STATUS_KEY = ["fix-it", "zalo-status"] as const;
const SENDS_KEY = ["fix-it", "zalo-sends"] as const;
const FAMILIES_KEY = ["fix-it", "zalo-families"] as const;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));

interface Status {
  app_id: string | null; has_secret: boolean; connected: boolean; oa_id: string | null; connected_at: string | null;
  refresh_expires_at: string | null; template_id: string | null; mode: "off" | "test" | "live"; test_phone: string | null;
  link_base: string; last_error: string | null; last_error_at: string | null; last_run_at: string | null;
  waiting: number; sent_7d: number; failed_7d: number; families: number; families_with_number: number;
}
interface SendRow {
  id: string; state: string; mode: string | null; queued_at: string; sent_at: string | null; last_error: string | null;
  sent_to_tail: string | null; students: { full_name: string } | null;
  lesson_reports: { sessions: { date: string; classes: { name: string } | null } | null } | null;
}
interface FamilyRow { id: string; name: string; zalo_phone: string | null; zalo_reports_off: boolean; kids: string[] }

function when(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("zalo-reports", { body });
  if (error) throw new Error(await functionErrorMessage(error));
  return data as any;
}

async function readStatus(): Promise<Status | "missing"> {
  const { data, error } = await db.rpc("zalo_reports_status");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return data as Status;
}
async function readSends(): Promise<SendRow[]> {
  const { data, error } = await db.from("zalo_report_sends")
    .select("id, state, mode, queued_at, sent_at, last_error, sent_to_tail, students(full_name), lesson_reports(sessions(date, classes(name)))")
    .order("queued_at", { ascending: false }).limit(40);
  if (error) throw error;
  return (data ?? []) as SendRow[];
}
async function readFamilies(): Promise<FamilyRow[]> {
  const [fams, kids] = await Promise.all([
    db.from("families").select("id, name, zalo_phone, zalo_reports_off").eq("is_active", true),
    db.from("students").select("full_name, family_id").eq("is_active", true).not("family_id", "is", null),
  ]);
  if (fams.error) throw fams.error;
  if (kids.error) throw kids.error;
  const of = new Map<string, string[]>();
  for (const k of kids.data ?? []) of.set(k.family_id, [...(of.get(k.family_id) ?? []), String(k.full_name ?? "").trim()]);
  return (fams.data ?? [])
    .filter((f: any) => of.has(f.id))
    .map((f: any) => ({ id: f.id, name: String(f.name ?? "").trim(), zalo_phone: f.zalo_phone, zalo_reports_off: !!f.zalo_reports_off, kids: of.get(f.id)! }))
    .sort((a: FamilyRow, b: FamilyRow) => Number(!!a.zalo_phone) - Number(!!b.zalo_phone) || a.name.localeCompare(b.name));
}

export function ZaloReports() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: STATUS_KEY, queryFn: readStatus, staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const ready = !!status.data && status.data !== "missing";
  const [backFromZalo] = useState(() => !!zaloCallbackFromUrl(window.location.href));
  const fold = useFold(backFromZalo);
  const [showSends, setShowSends] = useState(false);
  const sends = useQuery({ queryKey: SENDS_KEY, queryFn: readSends, enabled: ready && showSends, staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const [showFamilies, setShowFamilies] = useState(false);
  const families = useQuery({ queryKey: FAMILIES_KEY, queryFn: readFamilies, enabled: ready && showFamilies, staleTime: 60_000, retry: false });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [askLive, setAskLive] = useState(false);
  const finishing = useRef(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: STATUS_KEY });
    qc.invalidateQueries({ queryKey: SENDS_KEY });
    qc.invalidateQueries({ queryKey: FAMILIES_KEY });
  };
  const act = async (name: string, fn: () => Promise<string | void>) => {
    setBusy(name);
    setNote(null);
    try {
      const said = await fn();
      if (said) setNote({ ok: true, text: said });
      refresh();
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  // Back from Zalo's permission page: finish the connection on the server, then tidy the address.
  useEffect(() => {
    const back = zaloCallbackFromUrl(window.location.href);
    if (!back || finishing.current) return;
    finishing.current = true;
    void act("finish", async () => {
      try {
        await invoke({ action: "finish", ...back });
        return "Zalo is connected.";
      } finally {
        const u = new URL(window.location.href);
        for (const k of ["code", "state", "oa_id", "code_challenge"]) u.searchParams.delete(k);
        window.history.replaceState(null, "", u.toString());
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status.isLoading || status.data === "missing" || (!status.data && !status.isError)) return null;
  if (status.isError) {
    return (
      <Section title="Lesson reports on Zalo" description="Approved lesson reports sent to parents by Zalo." divided>
        <p className="text-sm text-hec-ink-soft">The Zalo connection could not be checked: {errText(status.error)}. Press Check again.</p>
      </Section>
    );
  }
  const s = status.data as Status;
  const returnAddress = `${window.location.origin}/admin`;
  const mode = s.mode;
  const words = reportsFoldWords(s, when);

  return (
    <FoldSection
      fold={fold}
      title="Lesson reports on Zalo"
      summary={words.summary}
      problems={words.problems}
      description="When a teacher approves a lesson report, each child's parents get a Zalo message with a button to the report. No sign-in needed."
    >
      <Surface padding="sm" className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge tone={mode === "live" ? "success" : mode === "test" ? "brass" : "neutral"}>
            {mode === "live" ? "Sending to parents" : mode === "test" ? "Test: your phone only" : "Off"}
          </StatusBadge>
          <StatusBadge tone={s.connected ? "success" : "neutral"}>{s.connected ? "Zalo connected" : "Zalo not connected"}</StatusBadge>
          <span className="text-hec-ink-soft">
            {s.families_with_number} of {s.families} families have a Zalo number. Last 7 days: {s.sent_7d} sent, {s.failed_7d} not sent{s.waiting ? `, ${s.waiting} waiting` : ""}.
          </span>
        </div>
        {s.last_error ? (
          <p className="text-sm text-hec-danger">{when(s.last_error_at)}: {s.last_error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {(["off", "test", "live"] as const).map((m) => (
            <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} disabled={!!busy || mode === m}
              onClick={() => (m === "live" ? setAskLive(true) : act(`mode-${m}`, async () => {
                const { error } = await db.rpc("zalo_reports_set_mode", { p_mode: m });
                if (error) throw error;
                return m === "off" ? "Zalo reports are off." : "Test mode: one message per lesson goes to your own number.";
              }))}>
              {m === "off" ? "Off" : m === "test" ? "Test" : "Live"}
            </Button>
          ))}
          <Button size="sm" variant="outline" disabled={!!busy || !s.connected || !s.template_id || !s.test_phone}
            onClick={() => act("test", async () => {
              const r = await invoke({ action: "test" });
              return `Sent to your phone, using ${r.student}'s latest report. The button opens ${r.link}`;
            })}>
            {busy === "test" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <MessageCircle aria-hidden="true" className="h-4 w-4" />}
            Send a test to my phone
          </Button>
          {mode !== "off" ? (
            <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("run", async () => {
              const r = await invoke({ action: "run" });
              return `Sent ${r.sent ?? 0}${r.failed ? `, ${r.failed} could not be sent` : ""}.`;
            })}>Send waiting now</Button>
          ) : null}
        </div>
        {note ? <p role="status" className={note.ok ? "text-sm text-hec-ink" : "text-sm text-hec-danger"}>{note.text}</p> : null}
      </Surface>

      <Settings s={s} returnAddress={returnAddress} busy={busy} act={act} />

      <div className="mt-4">
        <Button size="sm" variant="ghost" aria-expanded={showFamilies} onClick={() => setShowFamilies((v) => !v)}>
          {showFamilies ? "Hide" : "Show"} parents' Zalo numbers ({s.families - s.families_with_number} missing)
        </Button>
        {showFamilies ? (
          families.isLoading ? <p className="text-sm text-hec-ink-soft">Loading…</p>
            : families.isError ? <p className="text-sm text-hec-danger">The families could not be read: {errText(families.error)}</p>
            : <ul className="mt-2 space-y-2">{(families.data ?? []).map((f) => <FamilyLine key={f.id} f={f} onDone={refresh} />)}</ul>
        ) : null}
      </div>

      <div className="mt-4 space-y-2">
        <Button size="sm" variant="ghost" aria-expanded={showSends} onClick={() => setShowSends((v) => !v)}>
          {showSends ? "Hide recent messages" : `Show recent messages${s.failed_7d ? ` (${s.failed_7d} not sent in 7 days)` : ""}`}
        </Button>
        {!showSends ? null : sends.isLoading ? <p className="text-sm text-hec-ink-soft">Loading…</p> : sends.isError ? <p className="text-sm text-hec-danger">{errText(sends.error)}</p>
          : !(sends.data ?? []).length ? <p className="text-sm text-hec-ink-soft">None yet. They appear here once a report is approved while Test or Live is on.</p>
          : (
            <ul className="space-y-1">
              {(sends.data ?? []).map((r) => {
                const w = sendStateWords(r.state, r.mode);
                const ses = r.lesson_reports?.sessions;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge tone={w.tone}>{w.text}</StatusBadge>
                    <span className="font-medium">{r.students?.full_name ?? "A child"}</span>
                    <span className="text-hec-ink-soft">
                      {ses?.classes?.name ?? ""} {ses?.date ?? ""}{r.sent_to_tail ? ` · to …${r.sent_to_tail}` : ""} · {when(r.sent_at ?? r.queued_at)}
                    </span>
                    {r.last_error && r.state !== "sent" && r.state !== "test_sent" ? <span className="w-full text-hec-ink-soft">{r.last_error}</span> : null}
                    {["failed", "expired", "turned_off"].includes(r.state) ? (
                      <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(`again-${r.id}`, async () => {
                        const { data, error } = await db.rpc("zalo_report_send_again", { p_id: r.id });
                        if (error) throw error;
                        if (!data?.ok) return data?.why ?? "Not sent again.";
                        if (mode !== "off") await invoke({ action: "run" });
                        return mode === "off" ? "It waits until Test or Live is on." : "Sent again.";
                      })}>Send again</Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
      </div>

      <ConfirmDestructiveDialog
        open={askLive}
        onOpenChange={setAskLive}
        title="Start sending to parents?"
        description="From now on, every approved lesson report sends one Zalo message to each child's family that has a number. Each message costs about 200-300 VND from your Zalo prepaid balance."
        keepLabel="Not yet"
        actionLabel="Send to parents"
        busyLabel="Turning on…"
        tone="confirm"
        onConfirm={async () => {
          await act("mode-live", async () => {
            const { error } = await db.rpc("zalo_reports_set_mode", { p_mode: "live" });
            if (error) throw error;
            return "Live: parents get each approved report.";
          });
          setAskLive(false);
        }}
      />
    </FoldSection>
  );
}

function Settings({ s, returnAddress, busy, act }: {
  s: Status; returnAddress: string; busy: string | null; act: (name: string, fn: () => Promise<string | void>) => Promise<void>;
}) {
  const [appId, setAppId] = useState(s.app_id ?? "");
  const [secret, setSecret] = useState("");
  const [template, setTemplate] = useState(s.template_id ?? "");
  const [testPhone, setTestPhone] = useState(s.test_phone ? phoneShown(s.test_phone) : "");
  const [linkBase, setLinkBase] = useState(s.link_base);
  const [open, setOpen] = useState(!s.connected || !s.template_id);
  const params = useMemo(() => ZALO_TEMPLATE_PARAMS.join(", "), []);

  const save = () => act("save", async () => {
    const { error } = await db.rpc("zalo_reports_save", {
      p_app_id: appId.trim(), p_app_secret: secret.trim() ? secret.trim() : null, p_template_id: template.trim(),
      p_test_phone: testPhone.trim(), p_link_base: linkBase.trim(),
    });
    if (error) throw error;
    setSecret("");
    return "Saved.";
  });

  return (
    <div>
      <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>{open ? "Hide" : "Show"} Zalo settings</Button>
      {open ? (
        <Surface padding="sm" className="mt-2 space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Your OA must be verified as a business on <a className="underline" href="https://oa.zalo.me" target="_blank" rel="noreferrer">oa.zalo.me</a>.</li>
            <li>On <a className="underline" href="https://developers.zalo.me" target="_blank" rel="noreferrer">developers.zalo.me</a>, make an app, link it to your OA, and add this return address under Official Account, callback URL: <code className="break-all">{returnAddress}</code>. Copy the app's ID and secret key below.</li>
            <li>On <a className="underline" href="https://account.zalo.cloud" target="_blank" rel="noreferrer">Zalo Cloud Account</a> (ZCA), top up the prepaid balance and register the message template (wording in the instructions sent to you). Its parameters must be named exactly: {params}. The button opens {s.link_base}/r/&lt;report_link&gt;.</li>
            <li>When Zalo approves it, type its template ID below, press Save, then Connect Zalo.</li>
          </ol>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="zalo-app">Zalo app ID</Label><Input id="zalo-app" inputMode="numeric" value={appId} onChange={(e) => setAppId(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="zalo-secret">App secret key {s.has_secret ? "(saved; type only to change it)" : ""}</Label><Input id="zalo-secret" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="zalo-template">Approved template ID</Label><Input id="zalo-template" inputMode="numeric" value={template} onChange={(e) => setTemplate(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="zalo-test">Your own number, for tests</Label><Input id="zalo-test" inputMode="tel" placeholder="0912 345 678" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} /></div>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="zalo-link">Address the button opens (the domain registered with Zalo)</Label><Input id="zalo-link" value={linkBase} onChange={(e) => setLinkBase(e.target.value)} /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={!!busy}>{busy === "save" ? "Saving…" : "Save"}</Button>
            <Button size="sm" variant="outline" disabled={!!busy || !s.app_id || !s.has_secret}
              onClick={() => act("connect", async () => {
                const r = await invoke({ action: "connect", redirect: returnAddress });
                window.location.assign(String(r.url));
              })}>
              {s.connected ? "Connect Zalo again" : "Connect Zalo"}
            </Button>
          </div>
          {s.connected ? <p className="text-sm text-hec-ink-soft">Connected {when(s.connected_at)}{s.oa_id ? ` (OA ${s.oa_id})` : ""}. The connection renews itself every day.</p> : null}
        </Surface>
      ) : null}
    </div>
  );
}

function FamilyLine({ f, onDone }: { f: FamilyRow; onDone: () => void }) {
  const [phone, setPhone] = useState(f.zalo_phone ? phoneShown(f.zalo_phone) : "");
  const [off, setOff] = useState(f.zalo_reports_off);
  const [state, setState] = useState<{ busy?: boolean; err?: string; ok?: boolean }>({});
  const changed = phone.trim() !== (f.zalo_phone ? phoneShown(f.zalo_phone) : "") || off !== f.zalo_reports_off;
  const save = async () => {
    setState({ busy: true });
    const { error } = await db.rpc("zalo_family_set", { p_family: f.id, p_phone: phone.trim(), p_off: off });
    if (error) { setState({ err: errText(error) }); return; }
    setState({ ok: true });
    onDone();
  };
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span className="min-w-[12rem] flex-1"><span className="font-medium">{f.kids.join(", ")}</span> <span className="text-hec-ink-soft">({f.name})</span></span>
      <Input aria-label={`Zalo number for ${f.name}`} className="h-8 w-40" inputMode="tel" placeholder="0912 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <label className="flex items-center gap-1 text-hec-ink-soft">
        <Checkbox checked={off} onCheckedChange={(v) => setOff(v === true)} /> No Zalo reports
      </label>
      <Button size="sm" variant="outline" disabled={!changed || state.busy} onClick={save}>{state.busy ? "Saving…" : state.ok && !changed ? "Saved" : "Save"}</Button>
      {state.err ? <span className="w-full text-hec-danger">{state.err}</span> : null}
    </li>
  );
}
