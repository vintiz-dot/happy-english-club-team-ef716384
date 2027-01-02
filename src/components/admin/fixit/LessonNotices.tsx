/**
 * Admin > Fix it > "Lesson changes and reminders" (the class calendar, 2 Jan 2027). Migrations
 * 20270102061000_lesson_change_alerts.sql and 20270102062000_lesson_reminder.sql; sent by the edge functions
 * parent-push (phones) and zalo-bot (Zalo); words in supabase/functions/_lib/lesson-notice-text.ts.
 *
 * Two kinds of message, each with its own Off / Test / On, both Off until an admin turns them on:
 *   - a lesson is cancelled, put back or moved (phone alerts and Zalo);
 *   - the evening before, tomorrow's lessons (phone alerts only).
 * Test writes only to the phone chosen here and to the admin's own Zalo (the one the Zalo Bot section tests with).
 * On asks once more, because from then on families are written to.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StatusBadge, Surface } from "@/components/aurelia";
import { FoldSection, useFold } from "@/components/admin/fixit/Fold";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { botSendWords } from "@/lib/zaloBot";
import { lessonNoticeLine, type LessonNoticeItem } from "../../../../supabase/functions/_lib/lesson-notice-text";

const db = supabase as any;
const KEY = ["fix-it", "lesson-notices"] as const;
type Mode = "off" | "test" | "on";
type Kind = "change" | "reminder";

interface Status {
  change_mode: Mode; reminder_mode: Mode; test_phone: string | null; timers_ready: boolean;
  zalo_mode: Mode | null; zalo_test_ready: boolean | null; changes_waiting: number;
  phones: { id: string; device: string | null; since: string; child: string }[];
  recent: { id: string; kind: Kind; channel: "phone" | "zalo"; mode: Mode; state: string; queued_at: string; sent_at: string | null;
    last_error: string | null; items: LessonNoticeItem[]; child: string }[];
}

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const KINDS: { kind: Kind; title: string; says: string; on: string }[] = [
  {
    kind: "change", title: "A lesson is cancelled, put back or moved",
    says: "Each child of that lesson gets one message on their parents' phones and Zalo, about 3 minutes after the last change. From 08:00 to 22:00; a lesson less than 12 hours away goes at once, but never between 23:00 and 06:00.",
    on: "From now on, families get a message when a lesson still to come is cancelled, put back or moved.",
  },
  {
    kind: "reminder", title: "The evening before",
    says: "At 19:30 each child with a lesson tomorrow gets one phone alert with the class and time. Phones only, never Zalo.",
    on: "From now on, at 19:30 each evening, families with phone alerts get tomorrow's lessons.",
  },
];
const MODES: { mode: Mode; label: string }[] = [{ mode: "off", label: "Off" }, { mode: "test", label: "Test: only to me" }, { mode: "on", label: "On: to families" }];

const WORD: Record<Mode, string> = { off: "off", test: "testing, only to you", on: "on" };

async function readStatus(): Promise<Status | "missing"> {
  const { data, error } = await db.rpc("lesson_notice_status");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return data as Status;
}

export function LessonNotices() {
  const qc = useQueryClient();
  const phoneId = useId();
  const fold = useFold();
  const status = useQuery({ queryKey: KEY, queryFn: readStatus, staleTime: 20_000, refetchInterval: 60_000, retry: false });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState<Kind | null>(null);
  const [showRecent, setShowRecent] = useState(false);

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try { setNote({ ok: true, text: await fn() }); } catch (e) { setNote({ ok: false, text: errText(e) }); } finally {
      await qc.invalidateQueries({ queryKey: KEY });
      setBusy(false);
    }
  };
  const setMode = (kind: Kind, mode: Mode) => act(async () => {
    const { error } = await db.rpc("lesson_notice_set", { p_kind: kind, p_mode: mode });
    if (error) throw error;
    return mode === "off" ? "Off. Nothing waiting will be sent." : mode === "test" ? "Test: only your own phone and Zalo are written to." : "On: families are written to from now on.";
  });
  const setPhone = (id: string) => act(async () => {
    const { error } = await db.rpc("lesson_notice_test_phone", { p_phone: id || null });
    if (error) throw error;
    return id ? "Tests go to that phone." : "No phone for tests.";
  });
  const sendNow = () => act(async () => {
    for (const fn of ["parent-push", "zalo-bot"]) {
      const { data, error } = await supabase.functions.invoke(fn, { body: { action: "run" } });
      if (error) throw new Error(await functionErrorMessage(error));
      if (data?.error) throw new Error(String(data.error));
    }
    return "Done. What could go now has gone; the list below says what happened.";
  });

  if (status.isLoading || status.data === "missing" || (!status.data && !status.isError)) return null;
  if (status.isError) return <p className="text-sm text-hec-ink-soft">Lesson messages could not be checked: {errText(status.error)}</p>;
  const s = status.data as Status;
  const modeOf = (k: Kind) => (k === "change" ? s.change_mode : s.reminder_mode);
  const any = s.change_mode !== "off" || s.reminder_mode !== "off";
  const testing = s.change_mode === "test" || s.reminder_mode === "test";
  const waiting = s.recent.some((r) => r.state === "waiting");

  return (
    <FoldSection
      fold={fold}
      title="Lesson changes and reminders"
      summary={`Lesson changes: ${WORD[s.change_mode]}. Evening reminder: ${WORD[s.reminder_mode]}.`}
      problems={any && !s.timers_ready ? [{ key: "timers", tone: "danger", text: "The timer that sends lesson messages is missing. Tell Claude." }] : []}
      description="Messages to families about their lessons. Both are off until you turn them on."
    >
      <Surface padding="md" className="space-y-5">
        {KINDS.map(({ kind, title, says }) => (
          <div key={kind} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{title}</h3>
              <StatusBadge tone={modeOf(kind) === "on" ? "success" : modeOf(kind) === "test" ? "brass" : "neutral"}>
                {modeOf(kind) === "on" ? "Sending to families" : modeOf(kind) === "test" ? "Test: only you" : "Off"}
              </StatusBadge>
            </div>
            <p className="text-sm text-hec-ink-soft">{says}</p>
            <div role="group" aria-label={title} className="flex flex-wrap gap-2">
              {MODES.map(({ mode, label }) => (
                <Button key={mode} size="sm" variant={modeOf(kind) === mode ? "default" : "outline"} aria-pressed={modeOf(kind) === mode}
                  disabled={busy} onClick={() => { if (modeOf(kind) === mode) return; if (mode === "on") setAsking(kind); else setMode(kind, mode); }}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ))}

        <div className="space-y-1">
          <label htmlFor={phoneId} className="text-sm font-medium">Phone for tests</label>
          <select id={phoneId} value={s.test_phone ?? ""} disabled={busy} onChange={(e) => setPhone(e.target.value)}
            className="block h-11 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm">
            <option value="">None chosen</option>
            {s.phones.map((p) => <option key={p.id} value={p.id}>{`${p.child}'s page · ${p.device || "phone"} · since ${when(p.since)}`}</option>)}
          </select>
          <p className="text-sm text-hec-ink-soft">
            Choose your own phone only: open any child's page on it and turn on alerts, and it appears here.
            {testing && s.change_mode === "test" ? (s.zalo_test_ready && s.zalo_mode !== "off" ? " Zalo tests go to your own Zalo." : " For a Zalo test, set the Zalo Bot below to Test first.") : ""}
          </p>
        </div>

        {any && s.zalo_mode !== "on" && s.change_mode === "on" ? <p className="text-sm text-hec-ink-soft">The Zalo Bot is not on for parents, so only phone alerts go out.</p> : null}

        <div className="flex flex-wrap gap-2">
          {any && waiting ? <Button size="sm" variant="ghost" disabled={busy} onClick={sendNow}>Send waiting now</Button> : null}
          <Button size="sm" variant="ghost" aria-expanded={showRecent} onClick={() => setShowRecent((v) => !v)}>{showRecent ? "Hide messages" : "Show messages"}</Button>
        </div>
        {note ? <p role="status" className={note.ok ? "text-sm text-hec-ink" : "text-sm text-hec-danger"}>{note.text}</p> : null}
        {showRecent ? (
          !s.recent.length ? <p className="text-sm text-hec-ink-soft">None yet.</p> : (
            <ul className="space-y-2">
              {s.recent.map((r) => {
                const w = r.state === "sent" && r.mode === "test" ? botSendWords("test_sent") : botSendWords(r.state);
                return (
                  <li key={r.id} className="text-sm">
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={w.tone}>{w.label}</StatusBadge>
                      <span className="font-medium">{r.child}</span>
                      <span className="text-hec-ink-soft">{r.channel === "zalo" ? "Zalo" : "phone"} · {when(r.sent_at ?? r.queued_at)}</span>
                    </span>
                    <span className="block text-hec-ink-soft">{r.kind === "reminder" ? "Tomorrow: " : ""}{r.items.map((i) => lessonNoticeLine(i, false)).join("; ")}</span>
                    {r.last_error && r.state !== "sent" ? <span className="block text-hec-ink-soft">{r.last_error}</span> : null}
                  </li>
                );
              })}
            </ul>
          )
        ) : null}
      </Surface>

      <AlertDialog open={asking !== null} onOpenChange={(o) => { if (!o) setAsking(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Write to families?</AlertDialogTitle>
            <AlertDialogDescription>{KINDS.find((k) => k.kind === asking)?.on} You can turn it off here at any time.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const k = asking; setAsking(null); if (k) setMode(k, "on"); }}>Turn on</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FoldSection>
  );
}
