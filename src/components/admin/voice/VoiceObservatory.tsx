/**
 * Admin > Voices, "The Voice Observatory" (Aurelia VOICE, 29 Nov 2026). The page frame and its four states; the
 * six regions are their own files. Presentation only: VoicesTab owns the one read
 * (lesson_monitor_voice_overview, admin only) and hands it in. Nothing here writes, and nothing here is
 * rendered for anyone but an administrator.
 */
import { useEffect, useMemo, useRef } from "react";
import { Clock, RefreshCw } from "lucide-react";
import { ErrorState, Page, PageHeader, SkeletonCard, SkeletonRows, SkeletonText, StatusBadge } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { DetailsDisclosure } from "@/components/shared/DetailsDisclosure";
import { Button } from "@/components/ui/button";
import { VOICE_SECTIONS, ageWords, readFailureDetail, sectionDiagnostics, snapshotAge, type Overview, type VoiceSectionId } from "@/lib/voiceAdmin";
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

/**
 * The published line under the header, with its badge AND, when the figures are missing or out of date, the one
 * sentence that says what that means (C4, R7 Minor 8: it used to be a second unheaded paragraph above the tiles).
 */
function Freshness({ o }: { o: Overview }) {
  const age = snapshotAge(o, new Date());
  const why = "The lesson monitor publishes them after each run. If none arrives, tell the developer.";
  if (!o.snapshot) {
    return (
      <>
        <StatusBadge tone="warn">Lesson monitor figures not published yet</StatusBadge>
        <span className="basis-full max-w-prose">
          So the seconds of voice, the models' figures and the engine's health are not known. {why}
        </span>
      </>
    );
  }
  const published = when(o.snapshot.published_at);
  // The age in ONE unit across the page (C5, R8 Minor 7): ageWords, as the verdict and the facts lines say it; the
  // badge says it once, so the sentence does not repeat the rule's hours.
  const ago = ageWords(age.hours);
  return (
    <>
      <span>Lesson monitor figures published {published ?? "at an unknown time"}</span>
      {age.stale ? <StatusBadge tone="warn" icon={Clock}>{ago ? `Out of date: published ${ago}` : "Out of date"}</StatusBadge> : null}
      {age.stale ? (
        <span className="basis-full max-w-prose">
          The seconds of voice, the models' figures and the engine's health may be out of date. {why}
        </span>
      ) : null}
    </>
  );
}

export function VoiceObservatory({ overview, isLoading, isError, error, isFetching, onRefresh }: VoiceObservatoryProps) {
  const o = overview;
  const ready = !isLoading && !isError && !!o;
  // The failed state (the same test as the error below): one retry, the error's own.
  const failed = !isLoading && (isError || !o);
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
        // C9 lead (R12-LI-AUTH Voices craft): Refresh on the title's line, not under the description.
        actionsPlacement="title"
        actions={failed ? undefined : (
          // A compact outline button on a phone too (C5, R8 Voices raise 2): the header makes each direct child full width,
          // so it sits in a row of its own and keeps its width; the verdict comes sooner on the first screen. While the
          // read has failed the error's Try again is the one way on: Refresh re-read the same figures (C8, R11 Minor 8).
          <div className="flex">
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={isFetching || isLoading} aria-busy={(isFetching && !isLoading) || undefined}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              {isFetching && !isLoading ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
        )}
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
              {/* On the kit's disclosure (C5, R8 Voices raise 3), not a bare <details>. A request that never reached the
                  database is not blamed on it (C6, R9 Minor 10): readFailureDetail. The one shared build of the
                  disclosure (C7, R10 Minor 7). */}
              <DetailsDisclosure className="mt-2" label="Details for the developer" text={readFailureDetail(error)} />
            </>
          }
          onRetry={onRefresh}
          retrying={isFetching}
        />
      ) : null}

      {ready ? (
        <>
          {/* What the figures rest on, said once for the page (C2, R5 Minor 10), not under every region. Missing or out-of-date
              figures are said in the published line under the header (C4, R7 Minor 8): one paragraph here, not two.
              C3 (R6 Minor 7): no command line on the page; the command is in docs/project-aurelia/status/C3-LI.md. */}
          {/* C5 (R8 Minor 7): one press away, so one small paragraph is left above the tiles, not two. C6 (R9 Minor 10):
              on the kit's Disclosure (now the one shared DetailsDisclosure, C7), and kept with the region links, so it no
              longer stands alone in a band of empty paper. */}
          <div className="space-y-4">
            <DetailsDisclosure label="What these figures are" text={BASIS_NOTE} className="max-w-prose" />
            <VoiceSectionLinks diagnostics={diags} />
          </div>
          {/* Each region ends with a way back to the list of regions (C2, R5 Minor 10), each named by its region (C4). */}
          <div><ReliabilitySection o={o} diag={diag("reliability")} /><BackToRegions from="Reliability" /></div>
          <div><VerificationSection o={o} diag={diag("verification")} /><BackToRegions from="Verification" /></div>
          <div><EnrolmentSection o={o} diag={diag("enrolment")} /><BackToRegions from="Enrolment" /></div>
          <div><ModelsSection o={o} diag={diag("models")} /><BackToRegions from="Models" /></div>
          <div><HealthSection o={o} diag={diag("health")} /><BackToRegions from="Health" /></div>
          <div><PrivacySection /><BackToRegions from="Privacy" /></div>
        </>
      ) : null}
    </Page>
  );
}
