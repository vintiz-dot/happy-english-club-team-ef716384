/**
 * Small shared pieces of Admin > Voices (Aurelia VOICE, 29 Nov 2026). Presentation only: every figure comes
 * from src/lib/voiceAdmin.ts readers over lesson_monitor_voice_overview(). A rate is only ever written with its
 * sample; below the code's own minimum (VOICE_RULES.fewAnswers) it is a shortfall in words, never a percentage.
 */
import * as React from "react";
import { CircleCheck, CircleDashed, Clock, Database, FileCode, type LucideIcon } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { VOICE_SECTIONS, type Gate, type SectionDiagnostic, type VoiceSectionId } from "@/lib/voiceAdmin";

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

// ------------------------------------------------------------------ Aurelia C1 LI: anchors and what a region rests on

/** The anchor a region carries (VOICE_SECTIONS), for the section links and a shared `#voice-models` link. */
export function anchorOf(id: VoiceSectionId): string {
  return VOICE_SECTIONS.find((s) => s.id === id)?.anchor ?? `voice-${id}`;
}

/** A region that the links jump to: focusable (so focus can follow the jump), clear of the sticky header. */
export const ANCHOR_CLASS = "scroll-mt-24 focus:outline-none";

/** Each state with its own icon AND word (never colour alone). */
export const DIAGNOSTIC_STATE: Record<SectionDiagnostic["state"], { word: string; tone: Tone; icon: LucideIcon }> = {
  missing: { word: "Not reported", tone: "neutral", icon: CircleDashed },
  stale: { word: "Out of date", tone: "warn", icon: Clock },
  populated: { word: "Up to date", tone: "neutral", icon: CircleCheck },
  live: { word: "Counted live", tone: "neutral", icon: Database },
  static: { word: "From the code", tone: "neutral", icon: FileCode },
};

const BASIS_WORDS: Record<SectionDiagnostic["basis"], string> = {
  classroom: "Classroom validation: teachers' answers to voice groups in recorded lessons. No synthetic benchmark is published to this page.",
  counts: "Counts the lesson monitor and the database keep. Not a benchmark of any kind.",
  code: "Written from the page's code and the database's rules; no figures.",
};

const SOURCE_WORDS: Record<SectionDiagnostic["source"], string> = {
  published: "The lesson monitor's published figures",
  database: "The school's database",
  code: "This page's code",
};

function updatedWords(d: SectionDiagnostic): string {
  if (d.state === "live") return "Counted by the database each time this page is read.";
  if (d.state === "static") return "Changes only when the page's code does.";
  const at = when(d.updatedAt);
  if (!at) return "Never: nothing has been published yet.";
  // A snapshot exists but this part is not in it: say that, never as if the part were updated then.
  if (d.state === "missing") return `Not in the figures published ${at}.`;
  const age = d.ageHours !== null ? (d.ageHours < 1 ? "less than an hour ago" : d.ageHours < 48 ? `${Math.round(d.ageHours)} hours ago` : `${Math.round(d.ageHours / 24)} days ago`) : null;
  const rule = d.staleAfterHours !== null
    ? (d.staleAfterHours % 24 === 0 && d.staleAfterHours >= 48 ? `${d.staleAfterHours / 24} days` : `${d.staleAfterHours} hours`)
    : null;
  return `${at}${age ? `, ${age}` : ""}${rule ? `. Out of date after ${rule}.` : "."}`;
}

/**
 * Under a region's heading: its state (missing / out of date / up to date / live / from the code), where its
 * figures come from and whether they are classroom validation, the sample they rest on, and when they were made.
 */
export function SectionFacts({ d, showState = true }: {
  d: SectionDiagnostic | undefined;
  /** Off where the region's own verdict already says the state (Region 1's badge): said once, not twice. */
  showState?: boolean;
}) {
  if (!d) return null;
  const s = DIAGNOSTIC_STATE[d.state];
  return (
    <dl className={cn("mb-6 grid min-w-0 gap-x-8 gap-y-3 border-y border-hec-line py-3 sm:grid-cols-2", showState ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
      {showState ? (
        <div className="min-w-0">
          <dt className="text-hec-caption text-hec-ink-soft">State of these figures</dt>
          <dd className="mt-1"><StatusBadge tone={s.tone} icon={s.icon}>{s.word}</StatusBadge></dd>
        </div>
      ) : null}
      <div className="min-w-0">
        <dt className="text-hec-caption text-hec-ink-soft">What they rest on</dt>
        <dd className="text-hec-small text-hec-ink">{SOURCE_WORDS[d.source]}. {BASIS_WORDS[d.basis]}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-hec-caption text-hec-ink-soft">Sample</dt>
        <dd className="text-hec-small text-hec-ink">{d.sample ?? (d.state === "static" ? "None: this region holds no figures." : "None published")}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-hec-caption text-hec-ink-soft">Last update</dt>
        <dd className="text-hec-small text-hec-ink">{updatedWords(d)}</dd>
      </div>
    </dl>
  );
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
