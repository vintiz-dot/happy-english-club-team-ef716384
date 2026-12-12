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
 *   - New link: the old one stops working, its phones stop getting alerts, and the phones that signed in with it are
 *     signed out (a link sent to the wrong person). Through the edge function parent-link-signup.
 *
 * Owner, 10 Dec 2026 (migration 20261210170000_parent_link_signup.sql; src/lib/parentLinkGroups.ts):
 *   - "group the parent report page by family and class, and add a bulk send for family and class". The list is shown
 *     by family (the default), by class, or flat. A family's button sends ONE message with every child's page. A
 *     class's button walks through its families one message at a time (a share sheet reaches one chat at a time; the
 *     owner picks the parent each time): brothers and sisters together, families who have not opened the page first.
 *   - parents sign up from the page with one tap and a family PIN. Each child's row says whether the family has an
 *     account, on how many phones they signed in from the link, and whether a PIN is set or locked; "Reset PIN" lets a
 *     family that forgot it (or locked it with five wrong tries) choose a new one. The setting itself (PIN, link only,
 *     off) is the line above the list.
 *
 * UX audit, 12 Dec 2026: a lesson report's Approve and share says how many of the class's families have opened their page
 * and links here with `?links=<class id>` (src/components/lessonReports/FamilyReach.tsx). The list then opens by class, on
 * that class alone, with its "Send to ..." button; "Show every class" goes back to the whole list.
 * A database that has not had that migration yet answers with the older columns: the list still groups (by the names
 * it carries) and the sign-up parts stay out.
 *
 * Owner, 12 Dec 2026: "in admin>fix it i need the zalo list collapsible. it's too long". The part folds to one line
 * (src/components/admin/fixit/Fold.tsx; words in src/lib/fixitFolds.ts): pages opened, phones with alerts, and a locked
 * PIN or a full link stay in sight while it is closed. It opens by itself when the address names a class (above).
 * Inside, each family and each class folds too, to its own line: the family's children by name (or the class's size),
 * how many pages were opened, a locked PIN or a full link, and its send button, so sending needs no unfolding. A family
 * or class opens to its children's rows (Copy link, Test alert, Reset PIN, New link); a search opens every group it
 * finds, and so does a list of one group.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, ChevronRight, Copy, Download, KeyRound, Loader2, Send, Users } from "lucide-react";
import { FOCUS, Section, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Disclosure, useMotionLevel } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { familyShareText } from "@/lib/parentAlerts";
import { batchOpened, byClass, byFamily, namesList, sendBatches, type LinkGroup, type LinkRow } from "@/lib/parentLinkGroups";
import { buildParentLinksXlsx } from "@/lib/parentLinksExport";
import { groupWords, linksFoldWords } from "@/lib/fixitFolds";
import { cn } from "@/lib/utils";
import { FoldSection, useFold } from "@/components/admin/fixit/Fold";

const db = supabase as any;
const KEY = ["fix-it", "parent-links"] as const;
const SETTING = ["fix-it", "parent-signup"] as const;
const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));

type Row = LinkRow;
type View = "family" | "class" | "all";
type Mode = "pin" | "link" | "off";
interface Setting { mode: Mode; max_phones: number }
/** A class's bulk send in progress: one family's message at a time. */
interface Run { title: string; batches: Row[][]; at: number; copied: boolean }

function when(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function readRows(): Promise<Row[] | "missing"> {
  const { data, error } = await db.rpc("parent_links_overview");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return (data ?? []) as Row[];
}

async function readSetting(): Promise<Setting | null> {
  const { data, error } = await db.rpc("parent_signup_status");
  if (error || !data) return null;
  const mode = (data as { mode?: string }).mode;
  return { mode: mode === "pin" || mode === "link" ? mode : "off", max_phones: Number((data as { max_phones?: number }).max_phones ?? 4) };
}

const pageUrl = (token: string) => `${window.location.origin}/r/${token}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const MODE_WORDS: Record<Mode, string> = {
  pin: "On, with a family PIN (recommended)",
  link: "On, the link alone (a few phones per child)",
  off: "Off",
};

export function ParentLinks() {
  const qc = useQueryClient();
  const rows = useQuery({ queryKey: KEY, queryFn: readRows, staleTime: 30_000, refetchInterval: 120_000, retry: false });
  const setting = useQuery({ queryKey: SETTING, queryFn: readSetting, staleTime: 60_000, retry: false });
  const [find, setFind] = useState("");
  // ?links=<class id>: opened from a lesson report on that class (see the note at the top)
  const [params] = useSearchParams();
  const [only, setOnly] = useState<string | null>(() => params.get("links"));
  const [view, setView] = useState<View>(() => (params.get("links") ? "class" : "family"));
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [renew, setRenew] = useState<Row | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  // Children whose last New link could not sign the old link's phones out: the next press asks for it outright.
  const [owedSignOut, setOwedSignOut] = useState<string[]>([]);
  // The whole part folds (closed unless the address names a class); so does each family or class inside it.
  const fold = useFold(!!params.get("links"));
  const ids = useId();
  const motion = useMotionLevel();
  // The groups whose fold was pressed away from how they start (see groupOpen below).
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set());

  const list = useMemo(() => (rows.data && rows.data !== "missing" ? rows.data : []), [rows.data]);
  const shown = useMemo(() => {
    const f = find.trim().toLowerCase();
    if (!f) return list;
    return list.filter((r) => [r.full_name, r.family_name, r.class_names].some((x) => String(x ?? "").toLowerCase().includes(f)));
  }, [list, find]);
  const groups = useMemo<LinkGroup[]>(() => {
    if (view === "family") return byFamily(shown);
    if (view === "class") return byClass(shown);
    return [{ key: "all", title: "", rows: shown, named: false }];
  }, [shown, view]);
  // the class the address names, when the list is by class and has it (a class it does not have shows every class)
  const focus = view === "class" && only ? groups.find((g) => g.key === `c:${only}`) ?? null : null;
  const searching = find.trim() !== "";
  // A new search, or another grouping, starts every group from how it starts.
  useEffect(() => { setFlipped(new Set()); }, [searching, view]);
  const words = useMemo(() => linksFoldWords(list), [list]);

  if (rows.isLoading || rows.data === "missing") return null;
  if (rows.isError) {
    return (
      <Section title="Parent report pages" description="Each child's lesson reports for their parents, with phone alerts." divided>
        <p className="text-sm text-hec-ink-soft">The list could not be read: {errText(rows.error)}. Press Check again.</p>
      </Section>
    );
  }

  const mode = setting.data?.mode ?? null;
  const signupKnown = list.some((r) => r.has_account !== undefined && r.has_account !== null);
  const signedUp = list.filter((r) => (r.signed_phones ?? 0) > 0).length;

  /** Every row's link, made where missing: one request for the lot when the database has it. */
  async function linksOf(batch: Row[]): Promise<Map<string, string>> {
    const have = new Map<string, string>();
    for (const r of batch) if (r.token) have.set(r.student_id, r.token);
    const need = batch.filter((r) => !r.token);
    if (!need.length) return have;
    const many = await db.rpc("parent_links_for_students", { p_students: need.map((r) => r.student_id) });
    if (!many.error) {
      for (const x of (many.data ?? []) as { student_id: string; token: string }[]) have.set(x.student_id, x.token);
    } else {
      for (const r of need) {
        const { data, error } = await db.rpc("parent_link_for_student", { p_student: r.student_id });
        if (error) throw error;
        have.set(r.student_id, String(data));
      }
    }
    qc.invalidateQueries({ queryKey: KEY });
    return have;
  }

  /** One family's message. true: handed to the share sheet; "copied": on the clipboard; false: the owner backed out. */
  async function share(batch: Row[]): Promise<boolean | "copied"> {
    const links = await linksOf(batch);
    const kids = batch.filter((r) => links.has(r.student_id)).map((r) => ({ name: r.full_name, url: pageUrl(links.get(r.student_id)!) }));
    if (!kids.length) throw new Error("No page could be made for this family");
    const text = familyShareText(kids, undefined, { signup: mode });
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return true;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return false;
      }
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  }

  async function send(batch: Row[], key: string) {
    setBusy(key);
    setNote(null);
    try {
      const how = await share(batch);
      if (how === "copied") {
        const who = batch.length > 1 ? `${namesList(batch.map((r) => r.full_name))}'s family` : `${batch[0].full_name}'s family`;
        setNote({ ok: true, text: `The message for ${who} is copied. Paste it into their Zalo chat.` });
      }
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  function startRun(g: LinkGroup) {
    const batches = sendBatches(g.rows);
    const waiting = batches.filter((b) => !batchOpened(b));
    // Families who have not opened the page yet; once all have, the button sends to everyone again.
    setRun({ title: g.title, batches: waiting.length ? waiting : batches, at: 0, copied: false });
    setNote(null);
  }

  async function runSend() {
    if (!run) return;
    setBusy("run");
    setNote(null);
    try {
      const how = await share(run.batches[run.at]);
      if (how === true) runNext();
      else if (how === "copied") setRun({ ...run, copied: true });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  function runNext() {
    setRun((r) => {
      if (!r) return r;
      if (r.at + 1 >= r.batches.length) {
        setNote({ ok: true, text: `That was the last family of ${r.title}.` });
        return null;
      }
      return { ...r, at: r.at + 1, copied: false };
    });
  }

  async function copy(r: Row) {
    try {
      const links = await linksOf([r]);
      await navigator.clipboard.writeText(pageUrl(links.get(r.student_id)!));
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

  async function exportSpreadsheet() {
    const target = focus ? focus.rows : shown;
    if (!target.length) return;
    setBusy("export");
    setNote(null);
    try {
      const links = await linksOf(target);
      const bytes = await buildParentLinksXlsx(target, links, window.location.origin, mode);
      const blob = new Blob([new Uint8Array(bytes)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hec-parent-links-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const families = sendBatches(target).length;
      setNote({
        ok: true,
        text: `Downloaded spreadsheet (${plural(families, "family", "families")}, ${plural(target.length, "child", "children")}). Keep it private — each link opens a child's report page.`,
      });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  async function resetPin(r: Row) {
    setBusy(`pin-${r.student_id}`);
    setNote(null);
    try {
      const { error } = await db.rpc("parent_pin_reset", { p_student: r.student_id });
      if (error) throw error;
      setNote({ ok: true, text: `${r.full_name}'s family PIN is removed. The next time they sign in on a new phone from the link, they choose a new one. Phones already signed in stay signed in.` });
      qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  async function allowMore(r: Row) {
    setBusy(`more-${r.student_id}`);
    setNote(null);
    try {
      const { error } = await db.rpc("parent_link_allow_more", { p_student: r.student_id, p_more: 2 });
      if (error) throw error;
      setNote({ ok: true, text: `${r.full_name}'s link can sign in 2 more phones.` });
      qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  async function changeMode(next: Mode) {
    setBusy("mode");
    setNote(null);
    try {
      const { error } = await db.rpc("parent_signup_set", { p_mode: next });
      if (error) throw error;
      setNote({ ok: true, text: `Sign-up from the report page: ${MODE_WORDS[next]}.` });
      qc.invalidateQueries({ queryKey: SETTING });
      qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  function childRow(r: Row, groupKey: string) {
    const phonesIn = r.signed_phones ?? 0;
    return (
      <li key={`${groupKey}-${r.student_id}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium text-hec-ink">{r.full_name}</p>
          <p className="text-xs text-hec-ink-soft">
            {(view === "family" ? [r.class_names] : view === "class" ? [r.family_name] : [r.family_name, r.class_names]).filter(Boolean).join(" · ")
              || (view === "family" ? "No class now" : view === "class" ? "No family on record" : "No class now")}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {r.phones > 0 ? (
              <StatusBadge tone="success">{`Alerts on · ${plural(r.phones, "phone", "phones")}`}</StatusBadge>
            ) : r.last_seen_at ? (
              <StatusBadge tone="warn">{`Opened ${when(r.last_seen_at)} · alerts off`}</StatusBadge>
            ) : (
              <StatusBadge tone="neutral">Not opened yet</StatusBadge>
            )}
            {signupKnown ? (
              phonesIn > 0 ? (
                <StatusBadge tone="success">{`Signed in on ${plural(phonesIn, "phone", "phones")}`}</StatusBadge>
              ) : r.has_account ? (
                <StatusBadge tone="neutral">Has an account</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">No account yet</StatusBadge>
              )
            ) : null}
            {r.pin_locked ? <StatusBadge tone="danger">PIN locked</StatusBadge> : null}
            {r.link_full ? <StatusBadge tone="warn">Link is full</StatusBadge> : null}
            {r.last_alert_at ? <span className="text-xs text-hec-ink-soft">Last alert {when(r.last_alert_at)}</span> : null}
            {r.last_signup_at ? <span className="text-xs text-hec-ink-soft">Last sign-in from the link {when(r.last_signup_at)}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => send([r], `send-${r.student_id}`)} disabled={busy !== null}>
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
          {r.pin_set ? (
            <Button size="sm" variant={r.pin_locked ? "default" : "outline"} onClick={() => resetPin(r)} disabled={busy !== null}>
              {busy === `pin-${r.student_id}` ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <KeyRound aria-hidden="true" className="h-4 w-4" />}
              Reset PIN
            </Button>
          ) : null}
          {r.link_full ? (
            <Button size="sm" variant="outline" onClick={() => allowMore(r)} disabled={busy !== null}>Allow 2 more phones</Button>
          ) : null}
          {r.token ? (
            <Button size="sm" variant="ghost" onClick={() => setRenew(r)} disabled={busy !== null}>New link</Button>
          ) : null}
        </div>
      </li>
    );
  }

  /** A family or class starts open while searching, on the class the address named, or when it is the only one. */
  const startsOpen = searching || !!focus || groups.length === 1;
  const groupOpen = (g: LinkGroup) => startsOpen !== flipped.has(g.key);
  const flip = (key: string) => setFlipped((s) => {
    const n = new Set(s);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });

  function groupHeader(g: LinkGroup, open: boolean, panel: string) {
    const batches = sendBatches(g.rows);
    const waiting = batches.filter((b) => !batchOpened(b)).length;
    const key = `group-${g.key}`;
    const w = groupWords(g, view === "class" ? "class" : "family");
    return (
      <div className="flex flex-col gap-1 border-b border-hec-line py-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            onClick={() => flip(g.key)}
            className={cn(
              "-mx-2 flex min-h-hec-target w-[calc(100%+1rem)] items-center gap-2 rounded-hec-md px-2 py-1 text-left",
              "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 active:bg-hec-sunken motion-reduce:transition-none",
              FOCUS,
            )}
          >
            <ChevronRight
              aria-hidden="true"
              className={cn(
                "h-4 w-4 shrink-0 text-hec-ink-soft",
                motion !== "off" && "transition-transform duration-hec-tab ease-hec motion-reduce:transition-none",
                open && "rotate-90",
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-hec-h3 font-medium text-hec-ink">{g.title}</span>
              <span className="block text-xs text-hec-ink-soft">{w.line}</span>
            </span>
            {w.locked || w.full ? (
              <span className="flex shrink-0 flex-wrap justify-end gap-1">
                {w.locked ? <StatusBadge tone="danger">PIN locked</StatusBadge> : null}
                {w.full ? <StatusBadge tone="warn">Link is full</StatusBadge> : null}
              </span>
            ) : null}
          </button>
        </h3>
        {view === "family" && g.named ? (
          <Button size="sm" variant="outline" className="ml-6 self-start sm:ml-0 sm:self-auto" onClick={() => send(g.rows, key)} disabled={busy !== null}>
            {busy === key
              ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              : g.rows.length > 1 ? <Users aria-hidden="true" className="h-4 w-4" /> : <Send aria-hidden="true" className="h-4 w-4" />}
            {g.rows.length > 1 ? `Send all ${g.rows.length} in one message` : "Send on Zalo"}
          </Button>
        ) : null}
        {view === "class" && g.named ? (
          <Button size="sm" variant="outline" className="ml-6 self-start sm:ml-0 sm:self-auto" onClick={() => startRun(g)} disabled={busy !== null || run !== null}>
            <Users aria-hidden="true" className="h-4 w-4" />
            {waiting === 0
              ? `Send again to all ${plural(batches.length, "family", "families")}`
              : waiting === batches.length
                ? `Send to all ${plural(batches.length, "family", "families")}`
                : `Send to the ${plural(waiting, "family", "families")} who have not opened`}
          </Button>
        ) : null}
      </div>
    );
  }

  const now = run ? run.batches[run.at] : null;

  return (
    <FoldSection
      fold={fold}
      title="Parent report pages"
      summary={words.summary}
      problems={words.problems}
      description="Send each family their child's page once, on Zalo. After that, every approved lesson report pings the phones where a parent turned on alerts. Free: no Zalo plan, no phone numbers."
    >
      <Surface padding="sm" className="mb-4 space-y-1 text-sm">
        {/* Pages opened and phones with alerts are on the part's own line above; a locked PIN is under it. */}
        {signupKnown ? (
          <p><strong>{signedUp}</strong> of {plural(list.length, "child", "children")} signed in to the app from the page.</p>
        ) : null}
        <p className="text-hec-ink-soft">
          On your phone, Send on Zalo opens the share menu with the message ready: pick Zalo, then the parent. On a computer it copies the message.
          A parent on an iPhone adds the page to the home screen first; the page shows them how.
        </p>
        {setting.data ? (
          <p className="flex flex-wrap items-center gap-2 pt-1">
            <label htmlFor="parent-signup-mode" className="text-hec-ink">Sign-up from the page (one tap, no password):</label>
            <select
              id="parent-signup-mode"
              value={setting.data.mode}
              disabled={busy !== null}
              onChange={(e) => changeMode(e.target.value as Mode)}
              className="min-h-9 rounded-hec-md border border-hec-line bg-hec-raised px-2 text-sm text-hec-ink"
            >
              {(Object.keys(MODE_WORDS) as Mode[]).map((m) => <option key={m} value={m}>{MODE_WORDS[m]}</option>)}
            </select>
            <span className="basis-full text-hec-ink-soft">
              {setting.data.mode === "pin"
                ? "A family chooses 4 digits the first time. A new phone must give them; 5 wrong tries lock the PIN until you press Reset PIN here."
                : setting.data.mode === "link"
                  ? `Anyone holding the link is signed in, on up to ${setting.data.max_phones} phones per child. Use New link if a link reached the wrong person.`
                  : "Parents read the reports on the page and sign in to the app the usual way."}
            </span>
          </p>
        ) : null}
      </Surface>

      {run && now ? (
        <Surface padding="sm" className="mb-4 space-y-2 text-sm" role="group" aria-label={`Sending to ${run.title}`}>
          <p className="font-medium text-hec-ink">
            Sending to {run.title}: family {run.at + 1} of {run.batches.length}
          </p>
          <p className="text-hec-ink">
            {namesList(now.map((r) => r.full_name))}
            {now[0].family_name ? <span className="text-hec-ink-soft"> · {now[0].family_name}</span> : null}
            {batchOpened(now) ? <span className="text-hec-ink-soft"> · already opened</span> : null}
          </p>
          {run.copied ? <p className="text-hec-ink-soft">The message is copied. Paste it into this family's Zalo chat, then press Next family.</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={runSend} disabled={busy !== null}>
              {busy === "run" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Send aria-hidden="true" className="h-4 w-4" />}
              Send on Zalo
            </Button>
            <Button size="sm" variant="outline" onClick={runNext} disabled={busy !== null}>
              {run.at + 1 >= run.batches.length ? "Finish" : run.copied ? "Next family" : "Skip this family"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRun(null)} disabled={busy !== null}>Stop</Button>
          </div>
        </Surface>
      ) : null}

      {note ? (
        <p role="status" className={note.ok ? "mb-3 text-sm text-hec-ink" : "mb-3 text-sm text-hec-danger"}>{note.text}</p>
      ) : null}

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-sm flex-1">
          <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a child, family or class" aria-label="Find a child, family or class" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Group the list" className="flex gap-1">
            {([["family", "By family"], ["class", "By class"], ["all", "All children"]] as const).map(([v, label]) => (
              <Button key={v} size="sm" variant={view === v ? "default" : "outline"} aria-pressed={view === v} onClick={() => setView(v)}>
                {label}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={exportSpreadsheet}
            disabled={busy !== null || !(focus ? focus.rows.length : shown.length)}
          >
            {busy === "export" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Download aria-hidden="true" className="h-4 w-4" />}
            Download Excel
          </Button>
        </div>
      </div>

      {view === "all" ? (
        <ul className="divide-y divide-hec-line">
          {shown.map((r) => childRow(r, "all"))}
        </ul>
      ) : (
        <div>
          {focus ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-hec-ink-soft">
              <span>Showing {focus.title} only.</span>
              <Button size="sm" variant="ghost" onClick={() => {
                // the class stays open in the whole list if it was open here
                setFlipped(groupOpen(focus) ? new Set([focus.key]) : new Set());
                setOnly(null);
              }}>Show every class</Button>
            </p>
          ) : null}
          {(focus ? [focus] : groups).map((g) => {
            const open = groupOpen(g);
            const panel = `${ids}-${g.key}`;
            return (
              <section key={g.key} aria-label={g.title}>
                {groupHeader(g, open, panel)}
                <Disclosure id={panel} open={open}>
                  <ul className="divide-y divide-hec-line pb-3">{g.rows.map((r) => childRow(r, g.key))}</ul>
                </Disclosure>
              </section>
            );
          })}
        </div>
      )}
      {!shown.length ? <p className="py-3 text-sm text-hec-ink-soft">No child matches.</p> : null}

      <ConfirmDestructiveDialog
        open={renew !== null}
        onOpenChange={(o) => { if (!o) setRenew(null); }}
        title={renew ? `New link for ${renew.full_name}?` : "New link?"}
        description="The old link stops working and the phones that turned on alerts with it stop getting them. If a phone had signed in to the app with it, the family's account is signed out on every phone; they sign in again from the new link. Send the new link to the family afterwards."
        keepLabel="Keep the link"
        actionLabel="Make a new link"
        busyLabel="Making…"
        onConfirm={async () => {
          if (!renew) return;
          // Through the function, which also signs the family's account out where the old link had signed it in. A
          // site whose function is not there yet (the deploy still running) falls back to the database's own renewal.
          const ask = (signOut: boolean) => supabase.functions.invoke("parent-link-signup", {
            body: { action: "renew", student_id: renew.student_id, ...(signOut ? { sign_out: true } : {}) },
          });
          const owed = owedSignOut.includes(renew.student_id);
          let { data, error } = await ask(owed);
          let signedOut: boolean | null = null;
          let browsers = 0;
          if (error || !(data as { renewed?: boolean } | null)?.renewed) {
            const direct = await db.rpc("report_parent_link_renew", { p_student: renew.student_id });
            if (direct.error) { setNote({ ok: false, text: errText(direct.error) }); return; }
          } else {
            browsers = Number((data as { browsers?: number }).browsers ?? 0);
            signedOut = Boolean((data as { signed_out?: boolean }).signed_out);
            if ((browsers > 0 || owed) && !signedOut) {
              // Once more, at once: the old link's phones are off the record now, so the function is told to sign out.
              ({ data, error } = await ask(true));
              signedOut = !error && Boolean((data as { signed_out?: boolean } | null)?.signed_out);
            }
          }
          const failed = (browsers > 0 || owed) && signedOut === false;
          setOwedSignOut((ids) => (failed ? [...new Set([...ids, renew.student_id])] : ids.filter((id) => id !== renew.student_id)));
          setNote(failed
            ? { ok: false, text: `${renew.full_name} has a new link, but the phones signed in with the old one could not be signed out. Press New link once more in a minute.` }
            : { ok: true, text: `${renew.full_name} has a new link${browsers > 0 || owed ? " and the family's account is signed out on every phone" : ""}. Press Send on Zalo to send it.` });
          setRenew(null);
          qc.invalidateQueries({ queryKey: KEY });
        }}
      />
    </FoldSection>
  );
}
