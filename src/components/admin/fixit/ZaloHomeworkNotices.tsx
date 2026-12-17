/**
 * Admin > Fix it > Lesson reports on Zalo (free bot) > New homework on Zalo (owner, 17 Dec 2026: "make it notify the
 * parents" when homework is set). Migration 20261217004500_zalo_homework_notices.sql; sent by the edge function
 * zalo-bot (runHomework); words in supabase/functions/_lib/zalo-bot-text.ts (homeworkMessage).
 *
 * One small panel inside the Zalo Bot section:
 *   - On / Off for homework notices (on by default; the bot's own Off / Test / On above still rules);
 *   - the wait before a homework goes (so a teacher can fix or delete it first);
 *   - the last homework messages with what happened and why, and Send again for one that did not go.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { botSendWords } from "@/lib/zaloBot";

const db = supabase as any;
const KEY = ["fix-it", "zalo-homework-status"] as const;

interface HomeworkRow {
  id: string; state: string; queued_at: string; sent_at: string | null; last_error: string | null; chats: number | null;
  student_name: string; homework_title: string; due_date: string | null; class_name: string | null;
}
interface HomeworkStatus {
  enabled: boolean; delay_minutes: number; bot_mode: "off" | "test" | "on";
  waiting: number; sent_7d: number; failed_7d: number; recent: HomeworkRow[];
}

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e));

function when(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function stateWords(state: string) {
  if (state === "skipped") return { label: "Not news: not sent", tone: "neutral" as const };
  if (state === "test_skipped") return { label: "Test: not sent (one per homework)", tone: "neutral" as const };
  return botSendWords(state);
}

async function readStatus(): Promise<HomeworkStatus | "missing"> {
  const { data, error } = await db.rpc("zalo_homework_status");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return data as HomeworkStatus;
}

export function ZaloHomeworkNotices() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: KEY, queryFn: readStatus, staleTime: 20_000, refetchInterval: 60_000, retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [showRecent, setShowRecent] = useState(false);

  const act = async (name: string, fn: () => Promise<string | void>) => {
    setBusy(name);
    setNote(null);
    try {
      const said = await fn();
      if (said) setNote({ ok: true, text: said });
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      qc.invalidateQueries({ queryKey: KEY });
      setBusy(null);
    }
  };
  const run = async () => {
    const { data, error } = await supabase.functions.invoke("zalo-bot", { body: { action: "run" } });
    if (error) throw new Error(await functionErrorMessage(error));
    if (data?.error) throw new Error(String(data.error));
    return (data as any)?.homework as { sent?: number; failed?: number } | undefined;
  };

  if (status.isLoading || status.data === "missing" || (!status.data && !status.isError)) return null;
  if (status.isError) {
    return <p className="mt-4 text-sm text-hec-ink-soft">New homework on Zalo could not be checked: {errText(status.error)}</p>;
  }
  const s = status.data as HomeworkStatus;
  const live = s.enabled && s.bot_mode !== "off";

  return (
    <Surface padding="sm" className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">New homework on Zalo</span>
        <StatusBadge tone={live ? (s.bot_mode === "on" ? "success" : "brass") : "neutral"}>
          {!s.enabled ? "Off" : s.bot_mode === "on" ? "Sending to parents" : s.bot_mode === "test" ? "Test: your Zalo only" : "Waiting for the bot to be on"}
        </StatusBadge>
        <span className="text-hec-ink-soft">
          Last 7 days: {s.sent_7d} sent, {s.failed_7d} not sent{s.waiting ? `, ${s.waiting} waiting` : ""}.
        </span>
      </div>
      <p className="text-sm text-hec-ink-soft">
        When a teacher sets homework, each connected parent of the children it is for gets one Zalo message with the title,
        the due date and the link to hand it in. It waits {s.delay_minutes} minutes first, so a homework fixed or deleted
        in that time is not sent wrong. Homework already past its due date, and a report's review quiz, are not sent.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant={s.enabled ? "outline" : "default"} disabled={!!busy}
          onClick={() => act("toggle", async () => {
            const { error } = await db.rpc("zalo_homework_set", { p_enabled: !s.enabled });
            if (error) throw error;
            return s.enabled ? "Homework notices are off. Nothing waiting will be sent." : "Homework notices are on.";
          })}>
          {s.enabled ? "Turn homework notices off" : "Turn homework notices on"}
        </Button>
        {live && s.waiting > 0 ? (
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("run", async () => {
            const r = await run();
            return `Sent ${r?.sent ?? 0}${r?.failed ? `, ${r.failed} could not be sent` : ""}. Homework still inside its ${s.delay_minutes}-minute wait goes after it.`;
          })}>Send waiting now</Button>
        ) : null}
        <Button size="sm" variant="ghost" aria-expanded={showRecent} onClick={() => setShowRecent((v) => !v)}>
          {showRecent ? "Hide homework messages" : `Show homework messages${s.failed_7d ? ` (${s.failed_7d} not sent in 7 days)` : ""}`}
        </Button>
      </div>
      {note ? <p role="status" className={note.ok ? "text-sm text-hec-ink" : "text-sm text-hec-danger"}>{note.text}</p> : null}
      {showRecent ? (
        !s.recent.length ? <p className="text-sm text-hec-ink-soft">None yet. They appear here once homework is set while Test or On is chosen.</p> : (
          <ul className="space-y-1">
            {s.recent.map((r) => {
              const w = stateWords(r.state);
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <StatusBadge tone={w.tone}>{w.label}</StatusBadge>
                  <span className="font-medium">{r.student_name}</span>
                  <span className="text-hec-ink-soft">
                    {r.homework_title}{r.class_name ? ` · ${r.class_name}` : ""}{r.due_date ? ` · due ${r.due_date}` : ""}{r.chats && r.chats > 1 ? ` · to ${r.chats} Zalo` : ""} · {when(r.sent_at ?? r.queued_at)}
                  </span>
                  {r.last_error && r.state !== "sent" && r.state !== "test_sent" ? <span className="w-full text-hec-ink-soft">{r.last_error}</span> : null}
                  {["failed", "expired"].includes(r.state) ? (
                    <Button size="sm" variant="outline" disabled={!!busy || !live} onClick={() => act(`again-${r.id}`, async () => {
                      const { data, error } = await db.rpc("zalo_homework_send_again", { p_id: r.id });
                      if (error) throw error;
                      if (!data) return "Not sent again.";
                      const done = await run();
                      return done?.sent ? "Sent again." : "It could not be sent again; the reason is on its line.";
                    })}>Send again</Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </Surface>
  );
}
