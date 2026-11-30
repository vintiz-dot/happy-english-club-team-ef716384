/**
 * Admin > Voices, "The Voice Observatory" (Aurelia VOICE, 29 Nov 2026). The page frame and its four states; the
 * six regions are their own files. Presentation only: VoicesTab owns the one read
 * (lesson_monitor_voice_overview, admin only) and hands it in. Nothing here writes, and nothing here is
 * rendered for anyone but an administrator.
 */
import { useEffect, useMemo, useRef } from "react";
import { ErrorState, FOCUS, Page, PageHeader, SkeletonCard, SkeletonRows, SkeletonText, StatusBadge } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { VOICE_RULES, VOICE_SECTIONS, sectionDiagnostics, snapshotAge, type Overview, type VoiceSectionId } from "@/lib/voiceAdmin";
import { EnrolmentSection } from "./EnrolmentSection";
import { HealthSection } from "./HealthSection";
import { ModelsSection } from "./ModelsSection";
import { PrivacySection } from "./PrivacySection";
import { ReliabilitySection } from "./ReliabilitySection";
import { VerificationSection } from "./VerificationSection";
import { BackToRegions, VoiceSectionLinks, goToSection } from "./VoiceSectionLinks";
import { BASIS_NOTE, when } from "./voiceKit";

export interface VoiceObservatoryProps {
  overview: Overview | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onRefresh: () => void;
}

function errorMessage(e: unknown): string | null {
  if (e && typeof e === "object" && "message" in e) {
    const m = (e as { message?: unknown }).message;
    return typeof m === "string" && m.trim() ? m : null;
  }
  return null;
}

function Freshness({ o }: { o: Overview }) {
  const age = snapshotAge(o, new Date());
  if (!o.snapshot) return <StatusBadge tone="warn">Lesson monitor figures not published yet</StatusBadge>;
  const published = when(o.snapshot.published_at);
  return (
    <>
      <span>Lesson monitor figures published {published ?? "at an unknown time"}</span>
      {age.stale ? <StatusBadge tone="warn">Out of date: {Math.round(age.hours ?? 0)} hours old</StatusBadge> : null}
    </>
  );
}

export function VoiceObservatory({ overview, isLoading, isError, error, isFetching, onRefresh }: VoiceObservatoryProps) {
  const o = overview;
  const ready = !isLoading && !isError && !!o;
  const stale = ready ? snapshotAge(o, new Date()).stale : false;
  // What each region rests on, once per read (Aurelia C1 LI): the links and every region's facts line.
  const diags = useMemo(() => (o ? sectionDiagnostics(o, new Date()) : []), [o]);
  const diag = (id: VoiceSectionId) => diags.find((x) => x.id === id);

  // A shared link to a region (#voice-models): go there once the regions are on the page.
  const level = useMotionLevel();
  const jumped = useRef(false);
  useEffect(() => {
    if (!ready || jumped.current || typeof window === "undefined") return;
    const anchor = window.location.hash.slice(1);
    if (!VOICE_SECTIONS.some((s) => s.anchor === anchor)) { jumped.current = true; return; }
    // Marked done only once the jump happened: a cancelled frame (a re-run of this effect) tries again.
    const id = requestAnimationFrame(() => { if (goToSection(anchor, level === "full")) jumped.current = true; });
    return () => cancelAnimationFrame(id);
  }, [ready, level]);

  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow="Voice recognition"
        title="Voices"
        description="How reliably the lesson monitor tells children apart by voice, what teachers have confirmed, who has consented, and whether lessons are being processed. Only administrators can open this page."
        meta={ready ? <Freshness o={o} /> : undefined}
        actions={
          <Button variant="outline" onClick={onRefresh} disabled={isFetching || isLoading}>
            {isFetching && !isLoading ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-10">
          <SkeletonCard figure lines={2} label="Loading the voice figures" />
          <SkeletonText heading lines={3} label="Loading what teachers have confirmed" />
          <SkeletonRows rows={5} label="Loading the consent list" />
        </div>
      ) : null}

      {!isLoading && (isError || !o) ? (
        // C2 (R5 Minor 12): what to do in words; the database's own message behind "Details" for the developer; the
        // set-up instruction lives in the docs (docs/project-aurelia/status/C2-LI-AUTH.md), not on the page.
        <ErrorState
          title="The voice figures could not be read"
          body={
            <>
              <span className="block">Nothing was changed. Try again; if it keeps failing, tell the developer.</span>
              {errorMessage(error) ? (
                <details className="mt-2">
                  <summary className={cn("inline-flex min-h-hec-target cursor-pointer items-center rounded-hec-sm text-hec-small font-medium text-hec-ink", FOCUS)}>
                    Details for the developer
                  </summary>
                  <span className="mt-1 block break-words">The database said: {errorMessage(error)}</span>
                </details>
              ) : null}
            </>
          }
          onRetry={onRefresh}
          retrying={isFetching}
        />
      ) : null}

      {ready ? (
        <>
          {!o.snapshot || stale ? (
            <p className="max-w-prose text-hec-small text-hec-ink-soft">
              {o.snapshot
                ? `The lesson monitor's figures are older than ${VOICE_RULES.staleHours} hours, so the seconds of voice, the models' figures and the engine's health may be out of date.`
                : "The lesson monitor has not published its figures yet, so the seconds of voice, the models' figures and the engine's health are not known."}{" "}
              {/* C3 (R6 Minor 7): no command line on the page; the command is in docs/project-aurelia/status/C3-LI.md. */}
              The lesson monitor publishes them after each run. If none arrives, tell the developer.
            </p>
          ) : null}
          {/* What the figures rest on, said once for the page (C2, R5 Minor 10), not under every region. */}
          <p className="max-w-prose text-hec-small text-hec-ink-soft">{BASIS_NOTE}</p>
          <VoiceSectionLinks diagnostics={diags} />
          {/* Each region ends with a way back to the list of regions (C2, R5 Minor 10). */}
          <div><ReliabilitySection o={o} diag={diag("reliability")} /><BackToRegions /></div>
          <div><VerificationSection o={o} diag={diag("verification")} /><BackToRegions /></div>
          <div><EnrolmentSection o={o} diag={diag("enrolment")} /><BackToRegions /></div>
          <div><ModelsSection o={o} diag={diag("models")} /><BackToRegions /></div>
          <div><HealthSection o={o} diag={diag("health")} /><BackToRegions /></div>
          <div><PrivacySection /><BackToRegions /></div>
        </>
      ) : null}
    </Page>
  );
}
