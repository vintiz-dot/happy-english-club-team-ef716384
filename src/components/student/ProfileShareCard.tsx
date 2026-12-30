/**
 * The profile card on the Achievements tab, and the image a child shares or saves from it.
 *
 * One title rule (levelTitle.ts) for what is drawn on screen AND for the image (round 4, R3 finding 3). The HEC Docs
 * `profile-card` template prints `{{ data.level | levelTitle }}`, its own port of getLevelTitle for every band and
 * every level ("Supreme Scholar" above 10), and its schema refuses any extra field, so the decided title cannot be
 * handed to it as data. So the HEC Docs image is used ONLY where its filter prints exactly what the rule decides
 * (early / young / junior up to level 10, where levelTitleFor IS getLevelTitle); for a teen, and above level 10, the
 * image is the capture of the on-screen card below, which follows the rule. hec-docs is not edited here (see the
 * STU-HOME status file, round 4: the template should print a `title` field when given one).
 *
 * The streak is the streak read's (round 4, R3 finding 2): null while it is out or after it failed; the tile then
 * shows its shape or a dash with "could not be loaded", and Share waits until the figure is known.
 *
 * The chosen badge (round 5, R4 finding 3): the Achievements tab says a tapped badge is "On your card", so the card
 * draws it: a small medallion with the badge's kind icon and its name, under the level line, on screen AND in the
 * image. The HEC Docs template has no badge field (its schema refuses extra fields), so when a badge is chosen the
 * image is the capture of the on-screen card, as for teens. Only an earned badge of this child reaches here
 * (cardBadgeFor in AchievementBadges.tsx).
 */
import { useRef, useState } from "react";
import type { CardBadge } from "@/components/student/AchievementBadges";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatars";
import { levelTitleFor } from "@/components/student/levelTitle";
import { useAgeBand } from "@/hooks/useAgeBand";
import { Bi } from "@/components/student/band/Bi";
import { useCopy } from "@/lib/copy/useCopy";
import { Share2, Star, Zap, Flame } from "lucide-react";
import { toast } from "sonner";
import { tryMakeDocument, imageAsPngDataUri } from "@/lib/hecDocs";
import { ShimmerText, TextSwap, Tilt3D } from "@/components/fx";

interface ProfileShareCardProps {
  name: string;
  avatarUrl?: string | null;
  level: number;
  totalXp: number;
  /** null while the streak read is out or after it failed: never printed as 0 */
  currentStreak: number | null;
  /** the streak read failed (the tile says so) */
  streakFailed?: boolean;
  statusMessage?: string | null;
  /** the earned badge the child chose for the card, or null (drawn small under the level line) */
  badge?: CardBadge | null;
}

export function ProfileShareCard({
  name,
  avatarUrl,
  level,
  totalXp,
  currentStreak,
  streakFailed = false,
  statusMessage,
  badge = null,
}: ProfileShareCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const { en, vi, beneath } = useCopy();
  // the one rule (levelTitle.ts): a teen's card shows "Level N" only, no child title (R2 finding 3)
  const { band } = useAgeBand();
  const title = levelTitleFor(level, band);
  // The HEC Docs template prints getLevelTitle(level) whatever it is given. It may draw the image only when that is
  // exactly the rule's title; otherwise (teen, above level 10) the image is the on-screen card (R3 finding 3).
  // ...and only when no badge is chosen: the template cannot draw one, so the capture (which does) is used instead.
  const templateTitleMatches = title !== null && badge === null;
  const streakKnown = currentStreak !== null;
  // the share answers in the child's words, Vietnamese as the toast's second line for the bands that read it (R4 13)
  const say = (k: "card.shared" | "card.saved" | "card.failed", kind: "success" | "error") => {
    const opts = beneath ? { description: vi(k) } : undefined;
    if (kind === "success") toast.success(en(k), opts);
    else toast.error(en(k), opts);
  };

  const handleShare = async () => {
    if (!cardRef.current || currentStreak === null) return;
    setSaving(true);
    try {
      // HEC Docs first (the keepsake card from the shared templates) where its title follows the rule; the
      // on-screen capture below otherwise, and as the fallback.
      const doc = templateTitleMatches
        ? await tryMakeDocument("profile-card", {
            name,
            avatarUrl: await imageAsPngDataUri(getAvatarUrl(avatarUrl ?? null) || null),
            level,
            totalXp,
            currentStreak,
            statusMessage: statusMessage ?? null,
          })
        : null;
      let dataUrl: string;
      if (doc) {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result));
          fr.onerror = () => reject(fr.error);
          fr.readAsDataURL(doc.blob);
        });
      } else {
        const { default: html2canvas } = await import("html2canvas");
        // useCORS: an uploaded photo lives on another origin (storage); without it html2canvas leaves it out of the
        // image (R4 finding 13). If storage does not allow it, the photo is still left out and the initials stay
        // under it, as before.
        const canvas = await html2canvas(cardRef.current, {
          backgroundColor: null,
          scale: 2,
          useCORS: true,
        });
        dataUrl = canvas.toDataURL("image/png");
      }

      // Try native share first, fallback to download
      if (navigator.share && navigator.canShare) {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], `${name}-profile.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `${name}'s Profile Card` });
          say("card.shared", "success");
          setSaving(false);
          return;
        }
      }

      // Fallback: download
      const link = document.createElement("a");
      link.download = `${name}-profile.png`;
      link.href = dataUrl;
      link.click();
      say("card.saved", "success");
    } catch (e) {
      say("card.failed", "error");
    }
    setSaving(false);
  };

  const initials = name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  // the card is ink: the Vietnamese beneath each label in the card's own soft ivory, not the page's soft ink
  const statLabel = (k: "card.totalXp" | "card.level" | "card.streak") => (
    <span className="block text-hec-caption text-hec-on-action/80">
      {en(k)}
      {beneath && (
        <span lang="vi" className="block text-hec-on-action/70">
          {vi(k)}
        </span>
      )}
    </span>
  );

  return (
    <div className="space-y-4">
      {/* The card that is saved as an image: ink, ivory type, one brass rule. */}
      <Tilt3D maxTilt={4} className="rounded-hec-lg">
      <div
        ref={cardRef}
        className="relative overflow-hidden rounded-hec-lg bg-hec-action p-6 text-hec-on-action shadow-hec-action"
      >
        <div className="relative flex items-start gap-4">
          {/* Avatar */}
          <Avatar className="h-20 w-20 shrink-0 border border-hec-on-action/30">
            <AvatarImage src={getAvatarUrl(avatarUrl) || undefined} alt={name} className="object-cover" />
            <AvatarFallback className="bg-hec-on-action/10 font-sans text-xl font-semibold text-hec-on-action">{initials}</AvatarFallback>
          </Avatar>

          {/* Info */}
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="whitespace-normal break-words text-balance font-display text-hec-h1 font-medium [hyphens:none]">{name}</h3>
            {statusMessage && (
              <p className="hang-quote break-words text-hec-small italic text-hec-on-action/80">"{statusMessage}"</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {title ? <span className="text-hec-small font-medium">{title}</span> : null}
              <span className="text-hec-caption tabular-nums text-hec-on-action/80">LV {level}</span>
            </div>
            {/* the chosen badge (round 5): a small struck medallion and its name, in the card's own ivory */}
            {badge ? (
              <p className="flex items-center gap-2 pt-1">
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-hec-brass text-hec-on-action"
                >
                  <badge.Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 break-words text-hec-small font-medium">
                  <span className="sr-only">{en("card.badge")}: </span>
                  {badge.name}
                  {beneath ? (
                    <span lang="vi" className="block text-hec-caption font-normal text-hec-on-action/70">
                      {badge.viName}
                    </span>
                  ) : null}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        {/* Stats row */}
        <div className="relative mt-6 grid grid-cols-3 gap-2 border-t border-hec-brass pt-4">
          <div className="text-center">
            <Zap className="mx-auto mb-1 h-5 w-5 text-hec-on-action/80" aria-hidden />
            <p className="font-sans text-hec-h2 font-semibold tabular-nums">{totalXp.toLocaleString()}</p>
            {statLabel("card.totalXp")}
          </div>
          <div className="text-center">
            <Star className="mx-auto mb-1 h-5 w-5 text-hec-on-action/80" aria-hidden />
            <p className="font-sans text-hec-h2 font-semibold tabular-nums">{level}</p>
            {statLabel("card.level")}
          </div>
          <div className="text-center">
            <Flame className="mx-auto mb-1 h-5 w-5 text-hec-on-action/80" aria-hidden />
            {streakKnown ? (
              <p className="font-sans text-hec-h2 font-semibold tabular-nums">{currentStreak}</p>
            ) : streakFailed ? (
              <p className="font-sans text-hec-h2 font-semibold" aria-label={en("card.streakUnknown")}>
                <span aria-hidden>—</span>
              </p>
            ) : (
              <p role="status" className="flex h-8 items-center justify-center">
                <span className="sr-only">{en("week.loading")}</span>
                <span aria-hidden className="hec-skeleton block h-6 w-8 rounded-hec-sm bg-hec-on-action/15" />
              </p>
            )}
            {statLabel("card.streak")}
          </div>
        </div>

        {/* Watermark */}
        <p className="relative mt-4 text-center font-display text-hec-caption tracking-wider text-hec-on-action/80">
          Happy English Club
        </p>
      </div>
      </Tilt3D>

      {streakFailed && !streakKnown && (
        <p className="text-hec-small text-hec-ink-soft">
          <Bi k="card.streakUnknown" />
        </p>
      )}

      <button
        type="button"
        onClick={handleShare}
        disabled={saving || !streakKnown}
        className="inline-flex min-h-hec-target w-full items-center justify-center gap-2 whitespace-nowrap rounded-hec-md border border-hec-line-strong bg-hec-raised px-6 text-hec-body font-medium text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
      >
        <TextSwap stateKey={saving ? "saving" : "share"}>
          {saving ? (
            <ShimmerText active>
              <Bi k="card.saving" viClassName="hidden" />
            </ShimmerText>
          ) : (
            <>
              <Share2 className="h-4 w-4 shrink-0" aria-hidden />
              <Bi k="card.share" viClassName="text-hec-caption" />
            </>
          )}
        </TextSwap>
      </button>
    </div>
  );
}
