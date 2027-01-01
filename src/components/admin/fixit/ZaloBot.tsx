/**
 * Admin > Fix it, lesson reports to parents on Zalo by the school's free Zalo Bot (owner, 10 Dec 2026: "once the
 * teacher approves the reports the parents gets notified automatically on zalo"; the paid Zalo route below stays
 * parked). Migration 20261210180000_zalo_bot_reports.sql; edge function zalo-bot; pure parts in src/lib/zaloBot.ts.
 *
 * One section that does everything without asking Claude:
 *   - set-up in four steps, each with what to press: make the bot in Zalo, paste its token and Connect, write to the
 *     bot from your own Zalo and press "This is me", Send a test;
 *   - Off / Test (one message per lesson to your own Zalo) / On (parents see the card on the report page and get
 *     each approved report; turning On asks first);
 *   - how full each bot is (Zalo's free plan: 50 people per bot, 3,000 messages a month) and when to add the next;
 *   - who is connected and to which children, with Disconnect for a Zalo connected by mistake;
 *   - the last messages with what happened and why, and Send again for one that did not go.
 *
 * Owner, 12 Dec 2026 ("the zalo list collapsible. it's too long"): the part folds to one line (Fold.tsx, words in
 * src/lib/fixitFolds.ts botFoldWords), problems kept in sight; inside, the recent messages are behind "Show recent
 * messages" and are read only once shown.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircle } from "lucide-react";
import { Section, StatusBadge, Surface } from "@/components/aurelia";
import { FoldSection, useFold } from "@/components/admin/fixit/Fold";
import { botFoldWords } from "@/lib/fixitFolds";
import { ZaloHomeworkNotices } from "@/components/admin/fixit/ZaloHomeworkNotices";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import {
  BOT_MONTH_LIMIT, BOT_PEOPLE_LIMIT, MODE_WORDS, botSendWords, botsToShow, monthLevel, roomLevel, tokenLooksWhole,
  type BotRow, type BotStatus, type ChatRow,
} from "@/lib/zaloBot";

const db = supabase as any;
const STATUS_KEY = ["fix-it", "zalo-bot-status"] as const;
const PILOT_KEY = ["fix-it", "zalo-bot-pilot"] as const;
const SENDS_KEY = ["fix-it", "zalo-bot-sends"] as const;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));

interface SendRow {
  id: string; state: string; queued_at: string; sent_at: string | null; last_error: string | null; chats: number | null;
  students: { full_name: string } | null;
  lesson_reports: { sessions: { date: string; classes: { name: string } | null } | null } | null;
}

function when(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("zalo-bot", { body });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data?.error) throw new Error(String(data.error));
  return data as any;
}

async function readStatus(): Promise<BotStatus | "missing"> {
  const { data, error } = await db.rpc("zalo_bot_status");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return data as BotStatus;
}
async function readSends(): Promise<SendRow[]> {
  const { data, error } = await db.from("zalo_bot_sends")
    .select("id, state, queued_at, sent_at, last_error, chats, students(full_name), lesson_reports(sessions(date, classes(name)))")
    .order("queued_at", { ascending: false }).limit(30);
  if (error) throw error;
  return (data ?? []) as SendRow[];
}

interface PilotClass { id: string; name: string; children: number; connected: number }
interface Pilot { only: boolean; classes: PilotClass[]; children: number; connected: number }
/** null until the update that brings the list of classes is in (20270101020000). */
async function readPilot(): Promise<Pilot | null> {
  const { data, error } = await db.rpc("zalo_bot_pilot");
  if (error) { if (missing(error)) return null; throw error; }
  return Array.isArray(data?.classes) ? (data as Pilot) : null;
}
async function readClasses(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await db.from("classes").select("id, name").eq("is_active", true).order("name");
  if (error) throw error;
  return data ?? [];
}

const classNames = (p: Pilot) => p.classes.map((c) => c.name).join(", ");

type Act = (name: string, fn: () => Promise<string | void>) => Promise<void>;

export function ZaloBot() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: STATUS_KEY, queryFn: readStatus, staleTime: 20_000, refetchInterval: 30_000, retry: false });
  const ready = !!status.data && status.data !== "missing";
  const fold = useFold(false);
  const [showSends, setShowSends] = useState(false);
  const sends = useQuery({ queryKey: SENDS_KEY, queryFn: readSends, enabled: ready && showSends, staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [askOn, setAskOn] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const pilot = useQuery({ queryKey: PILOT_KEY, queryFn: readPilot, enabled: ready, staleTime: 30_000, retry: false });
  const classes = useQuery({ queryKey: ["fix-it", "zalo-pilot-classes"], queryFn: readClasses, enabled: ready && !!pilot.data, staleTime: 300_000, retry: false });
  const [showPeople, setShowPeople] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: STATUS_KEY });
    qc.invalidateQueries({ queryKey: SENDS_KEY });
    qc.invalidateQueries({ queryKey: PILOT_KEY });
  };
  const act: Act = async (name, fn) => {
    setBusy(name);
    setNote(null);
    try {
      const said = await fn();
      if (said) setNote({ ok: true, text: said });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      refresh();
      setBusy(null);
    }
  };

  if (status.isLoading || status.data === "missing" || (!status.data && !status.isError)) return null;
  if (status.isError) {
    return (
      <Section title="Lesson reports on Zalo (free bot)" description="Approved lesson reports sent to parents by the school's Zalo Bot." divided>
        <p className="text-sm text-hec-ink-soft">The Zalo Bot could not be checked: {errText(status.error)}. Reload the page to try again.</p>
      </Section>
    );
  }
  const s = status.data as BotStatus;
  const mode = s.mode;
  const connected = s.bots.filter((b) => b.connected);
  const anyBot = connected.length > 0;
  const people = s.chats.filter((c) => !c.blocked);
  const words = botFoldWords(s);
  const setMode = (m: BotStatus["mode"]) => act(`mode-${m}`, async () => {
    const { error } = await db.rpc("zalo_bot_set_mode", { p_mode: m });
    if (error) throw error;
    return m === "off" ? "The Zalo Bot is off." : m === "test" ? "Test: each approved lesson sends one message to your own Zalo." : "On: parents now see the Zalo card on the report page.";
  });

  const setClasses = (ids: string[] | null) => act("pilot", async () => {
    const { data, error } = await db.rpc("zalo_bot_set_classes", { p_classes: ids });
    if (error) throw error;
    return ids === null ? "Families of every class can get Zalo messages now."
      : ids.length ? `Families of ${classNames(data as Pilot)} can get Zalo messages now.` : "No class is chosen, so no family gets Zalo messages.";
  });

  return (
    <FoldSection
      fold={fold}
      title="Lesson reports on Zalo (free bot)"
      summary={words.summary}
      problems={words.problems}
      description="When a teacher approves a lesson report, each parent who connected gets a Zalo message with the link to the report. Free: it uses a Zalo Bot, not the paid Zalo plan."
    >
      <Surface padding="sm" className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge tone={mode === "on" ? "success" : mode === "test" ? "brass" : "neutral"}>
            {mode === "on" ? "Sending to parents" : mode === "test" ? "Test: your Zalo only" : "Off"}
          </StatusBadge>
          <StatusBadge tone={anyBot ? "success" : "neutral"}>{anyBot ? `${connected.length === 1 ? "Bot" : `${connected.length} bots`} connected` : "No bot connected"}</StatusBadge>
          <span className="text-hec-ink-soft">
            {s.children_connected} of {s.children} children have a parent connected. Last 7 days: {s.sent_7d} sent, {s.failed_7d} not sent{s.waiting ? `, ${s.waiting} waiting` : ""}.
          </span>
        </div>
        <p className="text-sm text-hec-ink-soft">{MODE_WORDS[mode].says}</p>
        {pilot.data ? (
          <fieldset className="space-y-1 text-sm text-hec-ink" data-zalo-pilot disabled={!!busy}>
            <legend>Who can get messages</legend>
            <div className="flex flex-wrap gap-x-4">
              <label className="flex min-h-hec-target items-center gap-2">
                <input type="checkbox" checked={!pilot.data.only}
                  onChange={() => (pilot.data!.only ? setAskAll(true) : void setClasses(pilot.data!.classes.map((c) => c.id)))} />
                Every class
              </label>
              {(classes.data ?? pilot.data.classes).map((c) => {
                const chosen = pilot.data!.classes.find((x) => x.id === c.id);
                const ids = pilot.data!.classes.map((x) => x.id);
                return (
                  <label key={c.id} className="flex min-h-hec-target items-center gap-2">
                    <input type="checkbox" disabled={!pilot.data!.only || !!busy} checked={!pilot.data!.only || !!chosen}
                      onChange={() => void setClasses(chosen ? ids.filter((x) => x !== c.id) : [...ids, c.id])} />
                    {c.name}
                    {chosen && pilot.data!.only ? <span className="text-hec-ink-soft">{chosen.connected} of {chosen.children} connected</span> : null}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {(["off", "test", "on"] as const).map((m) => (
            <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} disabled={!!busy || mode === m || (m !== "off" && !anyBot)}
              onClick={() => (m === "on" ? setAskOn(true) : setMode(m))}>
              {MODE_WORDS[m].label}
            </Button>
          ))}
          <Button size="sm" variant="outline" disabled={!!busy || !anyBot || !s.test_chat}
            onClick={() => act("test", async () => {
              const r = await invoke({ action: "test" });
              if (!r?.ok) throw new Error(r?.error ?? "The test was not sent.");
              return "Sent. Look at the bot's chat in your Zalo.";
            })}>
            {busy === "test" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <MessageCircle aria-hidden="true" className="h-4 w-4" />}
            Send a test to my Zalo
          </Button>
          {mode !== "off" && s.waiting > 0 ? (
            <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("run", async () => {
              const r = await invoke({ action: "run" });
              return `Sent ${r.sent ?? 0}${r.failed ? `, ${r.failed} could not be sent` : ""}.`;
            })}>Send waiting now</Button>
          ) : null}
        </div>
        {note ? <p role="status" className={note.ok ? "text-sm text-hec-ink" : "text-sm text-hec-danger"}>{note.text}</p> : null}
      </Surface>

      <div className="space-y-4">
        {botsToShow(s.bots).map((b) => <BotCard key={b.id} b={b} first={!anyBot} busy={busy} act={act} />)}
      </div>

      {anyBot ? <MyZalo s={s} people={people} busy={busy} act={act} /> : null}

      {anyBot ? <ZaloHomeworkNotices /> : null}

      {anyBot ? (
        <div className="mt-4">
          <Button size="sm" variant="ghost" aria-expanded={showPeople} onClick={() => setShowPeople((v) => !v)}>
            {showPeople ? "Hide" : "Show"} who is connected ({people.filter((c) => c.children.length).length})
          </Button>
          {showPeople ? (
            !people.length ? <p className="mt-2 text-sm text-hec-ink-soft">Nobody has written to the bot yet.</p> : (
              <ul className="mt-2 space-y-1">
                {s.chats.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{c.name}</span>
                    <span className="text-hec-ink-soft">
                      {c.children.length ? `gets ${c.children.join(", ")}` : "wrote to the bot, no child connected"} · last wrote {when(c.last_in_at)}
                    </span>
                    {c.blocked ? <StatusBadge tone="danger">Removed or blocked the bot</StatusBadge> : null}
                    {c.locked ? <StatusBadge tone="brass">Locked: 5 wrong codes</StatusBadge> : null}
                    {c.children.length || c.locked ? (
                      <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(`forget-${c.id}`, async () => {
                        const { error } = await db.rpc("zalo_bot_forget_chat", { p_chat: c.id });
                        if (error) throw error;
                        return c.children.length ? `${c.name} no longer gets any child's reports. They can connect again with the right code.` : `${c.name} can try a code again.`;
                      })}>{c.children.length ? "Disconnect" : "Unlock"}</Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      ) : null}

      {anyBot ? (
        <div className="mt-4 space-y-2">
          <Button size="sm" variant="ghost" aria-expanded={showSends} onClick={() => setShowSends((v) => !v)}>
            {showSends ? "Hide recent messages" : `Show recent messages${s.failed_7d ? ` (${s.failed_7d} not sent in 7 days)` : ""}`}
          </Button>
          {!showSends ? null : sends.isLoading ? <p className="text-sm text-hec-ink-soft">Loading…</p> : sends.isError ? <p className="text-sm text-hec-danger">{errText(sends.error)}</p>
            : !(sends.data ?? []).length ? <p className="text-sm text-hec-ink-soft">None yet. They appear here once a report is approved while Test or On is chosen.</p>
            : (
              <ul className="space-y-1">
                {(sends.data ?? []).map((r) => {
                  const w = botSendWords(r.state);
                  const ses = r.lesson_reports?.sessions;
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <StatusBadge tone={w.tone}>{w.label}</StatusBadge>
                      <span className="font-medium">{r.students?.full_name ?? "A child"}</span>
                      <span className="text-hec-ink-soft">
                        {ses?.classes?.name ?? ""} {ses?.date ?? ""}{r.chats && r.chats > 1 ? ` · to ${r.chats} Zalo` : ""} · {when(r.sent_at ?? r.queued_at)}
                      </span>
                      {r.last_error && r.state !== "sent" && r.state !== "test_sent" ? <span className="w-full text-hec-ink-soft">{r.last_error}</span> : null}
                      {["failed", "expired"].includes(r.state) ? (
                        <Button size="sm" variant="outline" disabled={!!busy || mode === "off"} onClick={() => act(`again-${r.id}`, async () => {
                          const { data, error } = await db.rpc("zalo_bot_send_again", { p_id: r.id });
                          if (error) throw error;
                          if (!data) return "Not sent again.";
                          const done = await invoke({ action: "run" });
                          return done?.sent ? "Sent again." : "It could not be sent again; the reason is on its line.";
                        })}>Send again</Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
        </div>
      ) : null}

      <ConfirmDestructiveDialog
        open={askOn}
        onOpenChange={setAskOn}
        title="Start sending to parents?"
        description={`${pilot.data?.only ? `Only for ${classNames(pilot.data) || "the classes you choose"}. ` : ""}Parents will see a “Get reports on Zalo” button on their child's report page. Each parent who connects then gets every approved lesson report as a Zalo message. It costs nothing. You can switch it off here at any time.`}
        keepLabel="Not yet"
        actionLabel="Send to parents"
        busyLabel="Turning on…"
        tone="confirm"
        onConfirm={async () => { await setMode("on"); setAskOn(false); }}
      />
      <ConfirmDestructiveDialog
        open={askAll}
        onOpenChange={setAskAll}
        title="Open Zalo messages to every class?"
        description="Families of every class who connect will get lesson reports, homework notices and reminders before class. A bot has room for 50 people on Zalo's free plan; add the next bot before it fills."
        keepLabel="Not yet"
        actionLabel="Open to every class"
        busyLabel="Opening…"
        tone="confirm"
        onConfirm={async () => { await setClasses(null); setAskAll(false); }}
      />
    </FoldSection>
  );
}

/** One bot: the set-up steps while it is not connected, its state once it is. */
function BotCard({ b, first, busy, act }: { b: BotRow; first: boolean; busy: string | null; act: Act }) {
  const [token, setToken] = useState("");
  const [name, setName] = useState(b.name ?? "");
  const [link, setLink] = useState(b.share_link ?? "");
  const [askOff, setAskOff] = useState(false);
  const room = roomLevel(b.people);
  const month = monthLevel(b.month_messages);

  if (!b.connected) {
    return (
      <Surface padding="sm" className="space-y-3">
        <p className="text-sm font-medium">{first ? "Set up the bot (about 5 minutes, once)" : `Add bot ${b.id} (another 50 parents)`}</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-hec-ink">
          <li>In Zalo on your phone, search for <span className="font-medium">Zalo Bot Manager</span> and open it.</li>
          <li>In its menu choose <span className="font-medium">Tạo bot</span>. The name must start with “Bot”, for example <span className="font-medium">Bot Happy English Club{first ? "" : ` ${b.id}`}</span>. Zalo does not let a bot be renamed or deleted, so check the spelling.</li>
          <li>Zalo sends you a message with the <span className="font-medium">Bot Token</span>. Copy the whole token and paste it here.</li>
        </ol>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[16rem] flex-1">
            <Label htmlFor={`zalo-bot-token-${b.id}`}>Bot Token</Label>
            <Input id={`zalo-bot-token-${b.id}`} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste the token from Zalo" />
          </div>
          <div className="min-w-[12rem] flex-1">
            <Label htmlFor={`zalo-bot-name-${b.id}`}>The bot's name, as parents will see it</Label>
            <Input id={`zalo-bot-name-${b.id}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bot Happy English Club" />
          </div>
          <Button size="sm" disabled={!!busy || !tokenLooksWhole(token)} onClick={() => act(`connect-${b.id}`, async () => {
            const r = await invoke({ action: "connect", bot: b.id, token: token.trim(), name: name.trim() || undefined });
            setToken("");
            return r?.webhook_ok
              ? "Connected. Now write “hello” to the bot from your own Zalo, then press “This is me” below."
              : `The token is saved, but Zalo could not reach the app yet${r?.hint ? ` (${r.hint})` : ""}. Press Check the connection in a minute.`;
          })}>
            {busy === `connect-${b.id}` ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            Connect
          </Button>
        </div>
        <p className="text-sm text-hec-ink-soft">The token is kept on the server and is never shown again here.</p>
      </Surface>
    );
  }

  return (
    <Surface padding="sm" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{b.name || b.account_name || `Bot ${b.id}`}</span>
        <StatusBadge tone={b.webhook_ok === false ? "danger" : b.webhook_ok ? "success" : "neutral"}>
          {b.webhook_ok === false ? "Zalo cannot reach the app" : b.webhook_ok ? "Listening" : "Not checked yet"}
        </StatusBadge>
        <StatusBadge tone={room === "full" ? "danger" : room === "near" ? "brass" : "neutral"}>{b.people} of {BOT_PEOPLE_LIMIT} people</StatusBadge>
        <StatusBadge tone={month === "full" ? "danger" : month === "near" ? "brass" : "neutral"}>{b.month_messages.toLocaleString("en-GB")} of {BOT_MONTH_LIMIT.toLocaleString("en-GB")} messages this month</StatusBadge>
      </div>
      {room !== "ok" ? (
        <p className="text-sm text-hec-ink">
          {room === "full" ? "This bot is full: Zalo's free plan allows 50 people per bot. New parents are sent to the next bot; add it below." : "This bot is nearly full (Zalo's free plan allows 50 people per bot). Add the next bot below before it fills."}
        </p>
      ) : null}
      {b.webhook_ok === false && b.webhook_hint ? <p className="text-sm text-hec-danger">Zalo said: {b.webhook_hint}</p> : null}
      {b.last_error ? <p className="text-sm text-hec-danger">{when(b.last_error_at)}: {b.last_error}</p> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1">
          <Label htmlFor={`zalo-bot-name-${b.id}`}>Name parents are told to open</Label>
          <Input id={`zalo-bot-name-${b.id}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bot Happy English Club" />
        </div>
        <div className="min-w-[16rem] flex-1">
          <Label htmlFor={`zalo-bot-link-${b.id}`}>The bot's Zalo link (optional; gives parents an “Open on Zalo” button)</Label>
          <Input id={`zalo-bot-link-${b.id}`} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://bot.zaloplatforms.com/bots/…" inputMode="url" />
        </div>
        <Button size="sm" variant="outline" disabled={!!busy || (name.trim() === (b.name ?? "") && link.trim() === (b.share_link ?? ""))}
          onClick={() => act(`save-${b.id}`, async () => {
            const { error } = await db.rpc("zalo_bot_save", { p_bot: b.id, p_name: name, p_link: link });
            if (error) throw error;
            return "Saved.";
          })}>Save</Button>
      </div>
      <p className="text-sm text-hec-ink-soft">
        In Zalo, open Zalo Bot Manager, choose this bot, and under Thông tin &gt; Chia sẻ copy the Deeplink (it starts with https://bot.zaloplatforms.com/bots/). Paste it here and press Save: the parent's page then shows an “Open on Zalo” button. Without it, parents have to find the bot by its name.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(`check-${b.id}`, async () => {
          const r = await invoke({ action: "check", bot: b.id });
          if (!r?.ok) throw new Error(`Zalo could not reach the app${r?.hint ? `: ${r.hint}` : ""}. Try again in a minute; if it stays, disconnect and connect the bot again.`);
          return "Zalo reached the app. The bot is listening.";
        })}>
          {busy === `check-${b.id}` ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
          Check the connection
        </Button>
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setAskOff(true)}>Disconnect this bot</Button>
      </div>
      <ConfirmDestructiveDialog
        open={askOff}
        onOpenChange={setAskOff}
        title="Disconnect this bot?"
        description="Parents connected through this bot stop getting reports on Zalo until you connect it again with its token. Their connections are kept."
        keepLabel="Keep it"
        actionLabel="Disconnect"
        busyLabel="Disconnecting…"
        onConfirm={async () => {
          await act(`off-${b.id}`, async () => { await invoke({ action: "disconnect", bot: b.id }); return "Disconnected."; });
          setAskOff(false);
        }}
      />
    </Surface>
  );
}

/** "This is me": the owner's own chat, for tests. Offered from the people who wrote to a bot most recently. */
function MyZalo({ s, people, busy, act }: { s: BotStatus; people: ChatRow[]; busy: string | null; act: Act }) {
  const recent = people.slice(0, 5);
  return (
    <Surface padding="sm" className="mt-4 space-y-2">
      <p className="text-sm font-medium">Your own Zalo, for tests</p>
      {s.test_chat ? (
        <p className="text-sm text-hec-ink">Test messages go to <span className="font-medium">{s.test_chat.name}</span>.</p>
      ) : (
        <p className="text-sm text-hec-ink">Open the bot in your own Zalo and send it “hello”. Your name then appears here within half a minute; press “This is me”.</p>
      )}
      {recent.length ? (
        <ul className="space-y-1">
          {recent.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{c.name}</span>
              <span className="text-hec-ink-soft">wrote {when(c.last_in_at)}</span>
              {s.test_chat?.id === c.id ? <StatusBadge tone="success">This is you</StatusBadge> : (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(`me-${c.id}`, async () => {
                  const { error } = await db.rpc("zalo_bot_set_test_chat", { p_chat: c.id });
                  if (error) throw error;
                  return `Test messages now go to ${c.name}. Press “Send a test to my Zalo”.`;
                })}>This is me</Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </Surface>
  );
}
