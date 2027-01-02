/**
 * Admin > Control center: Firebase Realtime Database live-updates card.
 * Shows live connection status, privacy rule verification, each offloaded classroom channel
 * (Defend My Level Live Monitor, Reception TV, Class Boards), and lets the admin send a
 * live end-to-end test pulse through Cloud Run -> Firebase -> this browser.
 */
import { useEffect, useState } from "react";
import { ExternalLink, Radio, Send } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isFirebaseLiveEnabled, subscribeFirebaseLive } from "@/lib/firebaseLive";
import { agoWords, levelTone, type Level } from "@/lib/ops/controlCenter";
import {
  CONSOLE_URLS,
  firebaseLiveGauges,
  firebaseLiveState,
  type FirebaseLiveHealth,
} from "@/lib/ops/googleRelief";
import { sendFirebaseTestPulse } from "./googleData";
import { CardIcon, ControlRow, Facts, Group, NoteLine, Rings, Spark } from "./parts";

export function FirebaseLivePanel({
  health,
  cloudRunReady,
  pings,
  now,
  onRecheck,
}: {
  health: FirebaseLiveHealth | null | undefined;
  cloudRunReady: boolean;
  pings: number[];
  now: number;
  onRecheck: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ level: Level | "error"; text: string } | null>(null);
  const [livePing, setLivePing] = useState<{ pingId?: string; updated_at?: string } | null>(null);

  const enabled = isFirebaseLiveEnabled();

  // Live SSE listener on the harmless control_center_ping node to verify real-time push reception
  useEffect(() => {
    if (!enabled) return;
    return subscribeFirebaseLive<{ ping_id?: string; updated_at?: string }>(
      "hec_live/arcade/control_center_ping",
      (val) => {
        if (val && typeof val === "object") {
          setLivePing({ pingId: val.ping_id, updated_at: val.updated_at });
        }
      },
    );
  }, [enabled]);

  const state = firebaseLiveState(health);
  const gauges = firebaseLiveGauges(health);

  const onTestPulse = async () => {
    setSending(true);
    setNote(null);
    try {
      const res = await sendFirebaseTestPulse();
      if (!res.ok) {
        setNote({ level: "error", text: res.error || "Could not send test pulse." });
      } else {
        setNote({ level: "ok", text: `Live pulse sent and streamed in ${res.ms} ms.` });
        onRecheck();
      }
    } catch (e) {
      setNote({ level: "error", text: String((e as Error)?.message ?? e) });
    } finally {
      setSending(false);
    }
  };

  const channels = [
    {
      name: "Defend My Level Live Monitor",
      active: !!health?.configured && !!health?.reachable,
      detail: health?.defensePulse?.updatedAt
        ? `Last update ${agoWords(health.defensePulse.updatedAt, now) || "just now"}`
        : "Waiting for next student test",
    },
    {
      name: "Reception TV Now Playing",
      active: !!health?.configured && !!health?.reachable,
      detail: health?.tvNow?.updatedAt
        ? `${health.tvNow.title ? `${health.tvNow.title} · ` : ""}${agoWords(health.tvNow.updatedAt, now) || "just now"}`
        : "Waiting for next TV scene",
    },
    {
      name: "Class Boards (points)",
      active: !!health?.configured && !!health?.reachable,
      detail: "Streams live point refreshes without asking the main database",
    },
  ];

  const lastPingIso = livePing?.updated_at || health?.lastTestPing?.updatedAt || null;

  return (
    <Surface as="section" aria-label="Firebase live layer" className="flex flex-col gap-6">
      <header className="flex items-start gap-3">
        <CardIcon><Radio className="h-5 w-5" /></CardIcon>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-hec-h2 font-medium leading-tight">Firebase live updates</h2>
            <StatusBadge tone={levelTone(state.level)}>{state.badge}</StatusBadge>
          </div>
          <p className="text-hec-caption text-hec-ink-soft">Firebase Realtime Database · Singapore (free up to 100 live screens)</p>
        </div>
      </header>

      <div role={state.level === "act" ? "alert" : "status"} className="space-y-1">
        <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
        {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
      </div>

      <Rings gauges={gauges} />

      <Spark pings={pings} label="Live stream response time" slowMs={1200} silent={!!health?.configured && !health?.reachable} />

      <div className="space-y-2">
        <p className="text-hec-caption text-hec-ink-soft">Screens that no longer ask the main database</p>
        <ul aria-label="Firebase live channels" className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
          {channels.map((ch) => (
            <li key={ch.name} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-hec-small">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn("h-2 w-2 shrink-0 rounded-full", ch.active ? "bg-hec-leaf" : "bg-hec-line-strong")}
                />
                <span className="truncate font-medium">{ch.name}</span>
              </div>
              <span className="shrink-0 text-right text-hec-caption text-hec-ink-soft">{ch.detail}</span>
            </li>
          ))}
        </ul>
      </div>

      <Facts
        label="About Firebase live updates"
        rows={[
          {
            label: "Student data privacy",
            value: health?.rootLocked === true
              ? "Verified read-only (no names or answers stored)"
              : health?.rootLocked === false
                ? "Check rules in Firebase Console"
                : "Not checked yet",
          },
          {
            label: "Last live test pulse",
            value: lastPingIso ? agoWords(lastPingIso, now) || "just now" : "None sent yet",
          },
        ]}
      />

      <Group title="Live checks & consoles" footer={note ? <NoteLine level={note.level} text={note.text} /> : null}>
        <ControlRow
          label="Send live test pulse"
          description="Sends a tiny test ping through Cloud Run to Firebase and listens for it right here."
        >
          <Button
            size="sm"
            variant="outline"
            disabled={!enabled || !cloudRunReady || sending}
            aria-busy={sending || undefined}
            onClick={() => void onTestPulse()}
          >
            <Send aria-hidden="true" className="h-4 w-4" />
            {sending ? "Sending…" : "Send test pulse"}
          </Button>
        </ControlRow>

        <ControlRow
          label="Firebase & Cloudflare pages"
          description="Inspect live nodes, security rules, or website environment variables."
        >
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.firebaseData} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Firebase Data
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.firebaseRules} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Rules
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={CONSOLE_URLS.cloudflarePages} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Pages
            </a>
          </Button>
        </ControlRow>
      </Group>
    </Surface>
  );
}
