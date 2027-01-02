/**
 * Admin > Control center: Google Cloud Run Worker & Cloudflare R2 card.
 * Monitors all 7 offloaded worker modules in real time and lets the admin run safe live tests
 * (external DB watchdog check, neural TTS + R2 cache check, and A4 PDF generation check).
 */
import { useState } from "react";
import { Cloud, ExternalLink, FileText, ShieldCheck, Volume2 } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { agoWords, levelTone, type Level } from "@/lib/ops/controlCenter";
import {
  CONSOLE_URLS,
  WORKER_CAPABILITY_LABELS,
  WORKER_CAPABILITY_ORDER,
  cloudRunGauges,
  cloudRunState,
  watchdogAnswerWords,
  type CloudRunHealth,
  type FilesWorkerHealth,
} from "@/lib/ops/googleRelief";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { runCloudRunWatchdog, testCloudRunPdf, testCloudRunVoice } from "./googleData";
import { CardIcon, ControlRow, Facts, Group, NoteLine, Rings, Spark } from "./parts";

type ActionNote = { level: Level | "error"; text: string };

export function GoogleCloudPanel({
  health,
  files,
  pings,
  now,
  onRecheck,
}: {
  health: CloudRunHealth | null | undefined;
  files: FilesWorkerHealth | null | undefined;
  pings: number[];
  now: number;
  onRecheck: () => void;
}) {
  const [busy, setBusy] = useState<"watchdog" | "tts" | "pdf" | null>(null);
  const [notes, setNotes] = useState<Partial<Record<"watchdog" | "tts" | "pdf", ActionNote>>>({});

  const state = cloudRunState(health);
  const gauges = cloudRunGauges(health, files);
  const canRun = !!health?.configured && !!health?.reachable;

  const onWatchdog = async () => {
    setBusy("watchdog");
    setNotes((n) => ({ ...n, watchdog: undefined }));
    try {
      const res = await runCloudRunWatchdog();
      const w = watchdogAnswerWords(res);
      setNotes((n) => ({ ...n, watchdog: { level: w.level, text: w.text } }));
      onRecheck();
    } catch (e) {
      setNotes((n) => ({ ...n, watchdog: { level: "error", text: String((e as Error)?.message ?? e) } }));
    } finally {
      setBusy(null);
    }
  };

  const onTestVoice = async () => {
    setBusy("tts");
    setNotes((n) => ({ ...n, tts: undefined }));
    try {
      const res = await testCloudRunVoice();
      if (!res.ok) {
        setNotes((n) => ({ ...n, tts: { level: "error", text: res.error || "Voice test failed." } }));
      } else {
        const where = res.cached
          ? "served from R2 cache"
          : `generated fresh (${res.provider || "Google Cloud TTS"})`;
        setNotes((n) => ({ ...n, tts: { level: "ok", text: `Voice ready in ${res.ms} ms — ${where}.` } }));
        if (res.url && typeof Audio !== "undefined") {
          try {
            const audio = new Audio(res.url);
            void audio.play().catch(() => {});
          } catch { /* autoplay blocked */ }
        }
      }
    } catch (e) {
      setNotes((n) => ({ ...n, tts: { level: "error", text: String((e as Error)?.message ?? e) } }));
    } finally {
      setBusy(null);
    }
  };

  const onTestPdf = async () => {
    setBusy("pdf");
    setNotes((n) => ({ ...n, pdf: undefined }));
    try {
      const lines = [
        `Google Cloud Run worker: ${state.title}`,
        `Cloudflare R2 file store: ${files?.reachable ? "Live" : "Unavailable"}`,
        ...WORKER_CAPABILITY_ORDER.map(
          (k) => `${WORKER_CAPABILITY_LABELS[k]}: ${health?.capabilities?.[k] ? "Active" : "Off"}`,
        ),
      ];
      const res = await testCloudRunPdf(lines);
      setNotes((n) => ({
        ...n,
        pdf: res.ok
          ? { level: "ok", text: `Sample A4 PDF opened in ${res.ms} ms.` }
          : { level: "error", text: res.error || "Could not create PDF." },
      }));
    } catch (e) {
      setNotes((n) => ({ ...n, pdf: { level: "error", text: String((e as Error)?.message ?? e) } }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Surface as="section" aria-label="Google Cloud worker" className="flex flex-col gap-6">
      <header className="flex items-start gap-3">
        <CardIcon><Cloud className="h-5 w-5" /></CardIcon>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-hec-h2 font-medium leading-tight">Google Cloud worker</h2>
            <StatusBadge tone={levelTone(state.level)}>{state.badge}</StatusBadge>
          </div>
          <p className="text-hec-caption text-hec-ink-soft">Google Cloud Run · Singapore (free tier, 2M requests/mo)</p>
        </div>
      </header>

      <div role={state.level === "act" ? "alert" : "status"} className="space-y-1">
        <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
        {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
      </div>

      <Rings gauges={gauges} />

      <Spark pings={pings} label="Worker response time" slowMs={2000} silent={!!health?.configured && !health?.reachable} />

      <div className="space-y-2">
        <p className="text-hec-caption text-hec-ink-soft">Offloaded tools on this worker</p>
        <ul aria-label="Google worker modules" className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {WORKER_CAPABILITY_ORDER.map((k) => {
            const active = health?.reachable && health.capabilities[k] === true;
            const dot = !health?.configured
              ? "bg-hec-line-strong"
              : !health.reachable
                ? "bg-hec-danger"
                : active
                  ? "bg-hec-leaf"
                  : "bg-hec-warn";
            return (
              <li key={k} className="flex min-w-0 items-center gap-2 text-hec-small">
                <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", dot)} />
                <span className="truncate">{WORKER_CAPABILITY_LABELS[k]}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <Facts
        label="About the Google Cloud worker"
        rows={[
          {
            label: "Voice engine",
            value: health?.ttsProviders?.fallback
              ? "Google Cloud Neural2 (OpenAI fallback)"
              : "Google Cloud Neural2 (1M free chars/mo)",
          },
          ...(onOwnServer() ? [] : [{ label: "Nightly database guard", value: "Every day at 4:17 AM Hanoi (Cloud Scheduler)" }]),
          { label: "Last checked", value: health?.checkedAt ? agoWords(health.checkedAt, now) || "just now" : "Not yet" },
          {
            label: "File service (Cloudflare R2)",
            value: files == null ? "Checking…" : files.reachable ? `Online (${files.ms ?? 0} ms)` : "Not answering",
          },
        ]}
      />

      <Group
        title="Live checks & controls"
        footer={
          notes.watchdog || notes.tts || notes.pdf ? (
            <div className="space-y-1">
              {notes.watchdog ? <NoteLine level={notes.watchdog.level} text={notes.watchdog.text} /> : null}
              {notes.tts ? <NoteLine level={notes.tts.level} text={notes.tts.text} /> : null}
              {notes.pdf ? <NoteLine level={notes.pdf.level} text={notes.pdf.text} /> : null}
            </div>
          ) : null
        }
      >
        {/* Not on our own server: the Google guard looks at, and would restart, the hosted project we left. */}
        {onOwnServer() ? null : <ControlRow
          label="Check database from outside"
          description="Runs the Google watchdog now. Safe during the day: only restarts if Supabase is frozen."
        >
          <Button
            size="sm"
            variant="outline"
            disabled={!canRun || busy !== null}
            aria-busy={busy === "watchdog" || undefined}
            onClick={() => void onWatchdog()}
          >
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            {busy === "watchdog" ? "Checking…" : "Run guard"}
          </Button>
        </ControlRow>}

        <ControlRow
          label="Test game voice & audio cache"
          description="Generates or fetches a short sample voice clip through Cloud Run and Cloudflare R2."
        >
          <Button
            size="sm"
            variant="outline"
            disabled={!canRun || !health?.capabilities.tts || busy !== null}
            aria-busy={busy === "tts" || undefined}
            onClick={() => void onTestVoice()}
          >
            <Volume2 aria-hidden="true" className="h-4 w-4" />
            {busy === "tts" ? "Testing…" : "Test voice"}
          </Button>
        </ControlRow>

        <ControlRow
          label="Test PDF document maker"
          description="Creates a 1-page status PDF on Google Cloud Run and opens it in a new tab."
        >
          <Button
            size="sm"
            variant="outline"
            disabled={!canRun || busy !== null}
            aria-busy={busy === "pdf" || undefined}
            onClick={() => void onTestPdf()}
          >
            <FileText aria-hidden="true" className="h-4 w-4" />
            {busy === "pdf" ? "Building…" : "Test PDF"}
          </Button>
        </ControlRow>

        <ControlRow
          label="Google Cloud dashboards"
          description="Open Cloud Run revisions, the scheduler, or live worker logs."
        >
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.cloudRun} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Cloud Run
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.scheduler} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Scheduler
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.cloudLogs} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Logs
            </a>
          </Button>
        </ControlRow>
      </Group>
    </Surface>
  );
}
