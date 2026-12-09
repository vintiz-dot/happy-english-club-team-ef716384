/**
 * Admin > Control center (owner, 9 Dec 2026: "build an intuitive interface that shows me and lets me control superbase
 * and oracle vm from the admin page. use apple design skills for this. i want a real control center").
 *
 * One calm page for the two machines the app runs on: the main database (Supabase) and the lesson server (Oracle
 * Cloud). The line at the top says whether anything needs the owner; each card says how its machine is, in rings and
 * plain words, with its buttons grouped under what they act on. Fix it stays the place for single lessons' problems.
 *
 * Built to keep working while the database is frozen (8 Dec 2026), because that is when it is needed: the database's
 * figures are read with a time limit, a read that does not answer turns the card to "Not answering" instead of
 * hanging the page, and the restart goes through the edge function ops-control, which can let an admin in without the
 * database. Every press asks the server, which checks everything again; the dangerous ones ask the owner first.
 * Words and gauges: src/lib/ops/controlCenter.ts. Reads and calls: src/components/admin/control/data.ts.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw, RotateCcw } from "lucide-react";
import { Page, PageHeader, Section, Surface, TextLink } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { readServer, readServerUpdate, requestServerUpdate } from "@/components/admin/fixit/data";
import { readStandby } from "@/components/admin/fixit/standbyData";
import { readBackups } from "@/components/admin/fixit/backupData";
import { backupWords } from "@/lib/ops/backupCheck";
import { standbyWords } from "@/lib/ops/standbyCheck";
import { hanoiWhen } from "@/lib/ops/lessonHealth";
import { RESTART_URL } from "@/lib/ops/dbMemoryCheck";
import {
  DB_RESTART_TEXT, controlLogWords, databaseGauges, databaseState, overallWords, pushPing, restartAnswerWords, serverGauges, serverState,
  serverVitals, type Level, type ServerCommand,
} from "@/lib/ops/controlCenter";
import { isNoAnswer, readCommand, readControlLog, readView, readVitals, requestCommand, restartDatabase, VITALS_TIMEOUT_MS } from "@/components/admin/control/data";
import { DatabasePanel, type RestartNote } from "@/components/admin/control/DatabasePanel";
import { ServerPanel } from "@/components/admin/control/ServerPanel";
import { SetupSheet } from "@/components/admin/control/SetupSheet";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const PULSE_KEY = ["control", "pulse"] as const;
const VIEW_KEY = ["control", "view"] as const;
const COMMAND_KEY = ["control", "command"] as const;
const LOG_KEY = ["control", "log"] as const;
// Shared with Fix it, so both pages show the same reading.
const SERVER_KEY = ["fix-it", "server"] as const;
const UPDATE_KEY = ["fix-it", "server-update"] as const;
const STANDBY_KEY = ["fix-it", "standby"] as const;
const BACKUPS_KEY = ["fix-it", "backups"] as const;

/** The page's own restart press, kept for this browser tab so a reload still says "Restarting". */
const RESTARTED_KEY = "hec-control:restarted-at";
const readRestarted = (): number | null => {
  try {
    const n = Number(sessionStorage.getItem(RESTARTED_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};

const DOT: Record<Level, string> = {
  ok: "bg-hec-leaf",
  watch: "bg-hec-warn",
  act: "bg-hec-danger",
  wait: "bg-hec-chart-1",
  unknown: "bg-hec-line-strong",
};

export default function ControlCenterTab() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 15_000);
    return () => window.clearInterval(t);
  }, []);
  const now = useMemo(() => Date.now(), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const [restartedAt, setRestartedAt] = useState<number | null>(readRestarted);
  const [setupOpen, setSetupOpen] = useState(false);

  // The database's own figures: every 20 s, every 10 s while it does not answer (each read gives up after 8 s).
  const pulse = useQuery({
    queryKey: PULSE_KEY, queryFn: readVitals, retry: false, staleTime: 5_000,
    refetchInterval: (q) => (q.state.status === "error" ? 10_000 : 20_000),
  });
  const [pings, setPings] = useState<number[]>([]);
  useEffect(() => {
    const ms = pulse.data?.ms;
    if (ms != null && pulse.dataUpdatedAt) setPings((p) => pushPing(p, ms));
  }, [pulse.dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const [silentSince, setSilentSince] = useState<number | null>(null);
  useEffect(() => {
    const silentNow = pulse.isError && isNoAnswer(pulse.error) && pulse.errorUpdatedAt >= pulse.dataUpdatedAt;
    setSilentSince((s) => (silentNow ? s ?? pulse.errorUpdatedAt - VITALS_TIMEOUT_MS : null));
  }, [pulse.isError, pulse.error, pulse.errorUpdatedAt, pulse.dataUpdatedAt]);
  const silent = silentSince != null;

  // Supabase's own view: every minute, every 15 s while the database is silent or restarting.
  const fast = silent || (restartedAt != null && now - restartedAt < 10 * 60_000);
  const view = useQuery({ queryKey: VIEW_KEY, queryFn: readView, retry: false, staleTime: 10_000, refetchInterval: fast ? 15_000 : 60_000 });

  const server = useQuery({ queryKey: SERVER_KEY, queryFn: () => readServer(db), retry: false, staleTime: 15_000, refetchInterval: 30_000 });
  const command = useQuery({
    queryKey: COMMAND_KEY, queryFn: readCommand, retry: false, staleTime: 3_000,
    refetchInterval: (q) => (["waiting", "taken"].includes(String(q.state.data?.state)) ? 5_000 : 60_000),
  });
  const update = useQuery({
    queryKey: UPDATE_KEY, queryFn: () => readServerUpdate(db), retry: false, staleTime: 15_000,
    refetchInterval: (q) => (["waiting", "taken"].includes(String(q.state.data?.state)) ? 20_000 : 120_000),
  });
  const standby = useQuery({ queryKey: STANDBY_KEY, queryFn: readStandby, retry: false, staleTime: 60_000, refetchInterval: 60_000 });
  const backups = useQuery({ queryKey: BACKUPS_KEY, queryFn: readBackups, retry: false, staleTime: 10 * 60_000 });
  const log = useQuery({ queryKey: LOG_KEY, queryFn: readControlLog, retry: false, staleTime: 30_000, refetchInterval: 60_000 });

  const checkAll = () => {
    for (const q of [pulse, view, server, command, update, standby, backups, log]) void q.refetch();
  };

  // ---------------------------------------------------------------------------------------------- the database
  const vitals = pulse.data?.vitals ?? null;
  const v = view.data?.kind === "view" ? view.data.view : null;
  const dbState = databaseState({ vitals, silent, silentSince, view: v, pingMs: pings.length ? pings[pings.length - 1] : null, restartedAt, now });
  const dbGauges = databaseGauges(vitals, v?.machine ?? null);
  const vitalsNote = pulse.data === null
    ? "Its own figures start a few minutes after this page's update goes in."
    : pulse.isError && !isNoAnswer(pulse.error) ? `Its figures could not be read: ${String((pulse.error as Error)?.message ?? pulse.error)}` : null;

  // The restart asks first (the whole app is offline for about 4 minutes), and a second time while a lesson is on.
  // The sheets are the page's: the card's button and the line at the top open the same ones.
  const [askFirst, setAskFirst] = useState(false);
  const [askLesson, setAskLesson] = useState<string | null>(null);
  const [restartNote, setRestartNote] = useState<RestartNote | null>(null);
  const askRestart = () => { setRestartNote(null); setAskFirst(true); };
  const restart = async (during: boolean) => {
    const a = await restartDatabase(during); // a failed request throws: the sheet stays open and says so
    void qc.invalidateQueries({ queryKey: LOG_KEY });
    const w = restartAnswerWords(a);
    if (w.needsYes && !during) {
      // One sheet at a time: the first closes, then the second opens.
      window.setTimeout(() => setAskLesson(w.text), 120);
      return;
    }
    if (a.ok) {
      const at = Date.now();
      setRestartedAt(at);
      try { sessionStorage.setItem(RESTARTED_KEY, String(at)); } catch { /* private mode */ }
      window.setTimeout(() => { void view.refetch(); }, 5_000);
    }
    setRestartNote({ level: w.ok ? "ok" : "watch", text: w.text });
  };
  const restartHere = !!v?.mgmt;
  const offerRestart = dbState.level === "act" && (dbState.badge === "Not answering" || dbState.badge === "Out of memory");

  // ---------------------------------------------------------------------------------------------- the lesson server
  // A read that fails keeps the last one (react-query keeps its data): during a freeze nothing new can be read.
  const row = server.data ? server.data.row : undefined;
  const srvState = serverState(row, now, { dbSilent: silent });
  const srvVitals = serverVitals(row);
  const srvGauges = serverGauges(srvVitals);

  const onCommand = async (c: ServerCommand) => {
    const a = await requestCommand(c);
    await Promise.all([qc.invalidateQueries({ queryKey: COMMAND_KEY }), qc.invalidateQueries({ queryKey: LOG_KEY })]);
    return a;
  };
  const onUpdate = async () => {
    const a = await requestServerUpdate(db);
    await Promise.all([qc.invalidateQueries({ queryKey: UPDATE_KEY }), qc.invalidateQueries({ queryKey: SERVER_KEY }), qc.invalidateQueries({ queryKey: LOG_KEY })]);
    return a;
  };

  // ---------------------------------------------------------------------------------------------- the line at the top
  const sb = standby.data ? standbyWords(standby.data.row, now) : null;
  const bk = backups.data ? backupWords(backups.data, now) : null;
  const parts: { level: Level; title: string }[] = [
    { level: dbState.level, title: dbState.title },
    { level: srvState.level, title: srvState.title },
    ...(sb ? [{ level: sb.level as Level, title: sb.title }] : []),
    ...(bk ? [{ level: bk.level as Level, title: bk.title }] : []),
  ];
  const overall = overallWords(parts.map((p) => p.level));
  const needs = parts.filter((p) => p.level === "act" || p.level === "watch").map((p) => p.title);
  const checkedAt = Math.max(pulse.dataUpdatedAt || 0, pulse.errorUpdatedAt || 0);
  const checking = pulse.isFetching || view.isFetching || server.isFetching;

  const logRows = log.data ?? [];

  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow="Admin"
        title="Control center"
        description="The two machines the app runs on: the main database at Supabase and the lesson server at Oracle Cloud. How they are, and the buttons that fix them."
        actionsPlacement="title"
        actions={(
          <div className="flex">
            <Button variant="outline" size="sm" onClick={checkAll} disabled={checking} aria-busy={checking || undefined}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              {checking ? "Checking…" : "Check now"}
            </Button>
          </div>
        )}
      />

      <Surface tone="raised" className="mb-6" role={overall.level === "act" ? "alert" : "status"} aria-label="How everything is">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span aria-hidden="true" className={cn("mt-3 h-3 w-3 shrink-0 rounded-full", DOT[overall.level])} />
            <div className="min-w-0 space-y-1">
              <p className="font-display text-hec-h1 font-medium leading-tight">{overall.title}</p>
              <p className="text-hec-small text-hec-ink-soft">
                {needs.length ? `${needs.join(". ")}.` : "The main database, the lesson server and both backups."}
                {checkedAt ? ` Checked at ${hanoiWhen(new Date(checkedAt).toISOString(), now)}; this page checks again by itself.` : ""}
              </p>
            </div>
          </div>
          {/* When the database needs a restart, the button is right here, not only in its card. */}
          {offerRestart ? (
            restartHere ? (
              <Button variant="destructive" className="shrink-0" onClick={askRestart}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />Restart the database…
              </Button>
            ) : (
              <Button asChild variant="destructive" className="shrink-0">
                <a href={RESTART_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Restart in Supabase</a>
              </Button>
            )
          ) : null}
        </div>
      </Surface>

      <div className="mb-10 grid items-start gap-6 lg:grid-cols-2">
        <DatabasePanel
          state={dbState} gauges={dbGauges} pings={pings} silent={silent} vitals={vitals} vitalsNote={vitalsNote}
          view={view.data} backup={bk} backupRows={backups.data ?? null} now={now}
          restartNote={restartNote} onAskRestart={askRestart} onSetup={() => setSetupOpen(true)}
        />
        <ServerPanel
          row={row} state={srvState} gauges={srvGauges} vitals={srvVitals}
          command={command.data} update={update.data} standby={standby.data} dbSilent={silent} now={now}
          onCommand={onCommand} onUpdate={onUpdate}
        />
      </div>

      {logRows.length ? (
        <Section title="Recent presses" description="Every press on this page, newest first, with what the machine answered.">
          <ul className="divide-y divide-hec-line text-hec-small">
            {logRows.map((r, i) => {
              const w = controlLogWords(r, now);
              return (
                <li key={`${r.at}-${i}`} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="shrink-0 tabular-nums text-hec-ink-soft sm:w-28">{w.when}</span>
                  <span className="font-medium sm:w-72">{w.what}</span>
                  <span className={w.ok ? "text-hec-leaf" : "text-hec-ink-soft"}>{w.result}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      <p className="mt-8 text-hec-small text-hec-ink-soft">
        A single lesson's problem (an upload, a report)? <TextLink to="/admin?tab=fix-it">Open Fix it</TextLink>.
      </p>

      <ConfirmDestructiveDialog
        open={askFirst}
        onOpenChange={setAskFirst}
        title={DB_RESTART_TEXT.confirmTitle}
        description={DB_RESTART_TEXT.confirmBody}
        keepLabel={DB_RESTART_TEXT.keep}
        actionLabel={DB_RESTART_TEXT.confirmAction}
        busyLabel={DB_RESTART_TEXT.busy}
        tone="danger"
        onConfirm={() => restart(false)}
      />
      <ConfirmDestructiveDialog
        open={askLesson !== null}
        onOpenChange={(o) => { if (!o) setAskLesson(null); }}
        title={DB_RESTART_TEXT.lessonTitle}
        description={`${askLesson ?? ""} Restart now only if the app is frozen anyway.`}
        keepLabel={DB_RESTART_TEXT.keep}
        actionLabel={DB_RESTART_TEXT.lessonAction}
        busyLabel={DB_RESTART_TEXT.busy}
        tone="danger"
        onConfirm={() => restart(true)}
      />
      <SetupSheet
        open={setupOpen} onOpenChange={setSetupOpen}
        keyThere={v ? v.mgmt : null} adminsThere={v ? v.fallback : null} myId={user?.id ?? null}
        onCheck={() => { void view.refetch(); }} checking={view.isFetching}
      />
    </Page>
  );
}
