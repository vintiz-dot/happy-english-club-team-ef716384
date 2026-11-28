/**
 * Small shared pieces of Admin > Voices (Aurelia VOICE, 29 Nov 2026). Presentation only: every figure comes
 * from src/lib/voiceAdmin.ts readers over lesson_monitor_voice_overview(). A rate is only ever written with its
 * sample; below the code's own minimum (VOICE_RULES.fewAnswers) it is a shortfall in words, never a percentage.
 */
import * as React from "react";
import { dayjs } from "@/lib/date";
import type { Gate } from "@/lib/voiceAdmin";

/** The figure for a Stat or a cell: "4.2%", or why there is none. */
export function gateText(g: Gate): string {
  if (g.kind === "rate") return `${g.pct.toFixed(1)}%`;
  if (g.kind === "too-few") return "Not enough answers yet";
  return "No answers yet";
}

/** The same for a Stat, whose figure never wraps: short words, the full sentence goes in gateSample. */
export function gateFigure(g: Gate): string {
  if (g.kind === "rate") return `${g.pct.toFixed(1)}%`;
  if (g.kind === "too-few") return "Not enough yet";
  return "None yet";
}

/** The sample beside a rate: "6 of 156 groups named", "12 of the 30 answers needed", "no answers". */
export function gateSample(g: Gate, noun: string): string {
  if (g.kind === "rate") return `${g.num.toLocaleString("en-US")} of ${g.n.toLocaleString("en-US")} ${noun}`;
  if (g.kind === "too-few") return `${g.n.toLocaleString("en-US")} of the ${g.need} ${noun} needed`;
  return `no ${noun}`;
}

/** "28 Nov 2026, 09:00", or null for no time. */
export function when(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = dayjs(iso);
  return d.isValid() ? d.format("D MMM YYYY, HH:mm") : null;
}

/** "28 Nov 2026", or null. */
export function day(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = dayjs(iso);
  return d.isValid() ? d.format("D MMM YYYY") : null;
}

/** Seconds as the data gives them, rounded to whole seconds: "1,234 s". */
export function secs(s: number | null | undefined): string {
  if (s === null || s === undefined || !Number.isFinite(s)) return "–";
  return `${Math.round(s).toLocaleString("en-US")} s`;
}

/** A plain count with thousands separators. */
export function count(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return n.toLocaleString("en-US");
}

/** One quiet sentence under a region: a caveat, a definition, where a figure comes from. */
export function Note({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={["max-w-prose text-hec-small text-hec-ink-soft", className].filter(Boolean).join(" ")}>{children}</p>;
}

/** A term and its one-line definition, in a list of definitions. */
export function Definition({ term, children }: { term: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-hec-small font-medium text-hec-ink">{term}</dt>
      <dd className="text-hec-small text-hec-ink-soft">{children}</dd>
    </div>
  );
}
