/**
 * The front door's frame, shared by sign-in, password reset and the access-card claim.
 *
 * From `lg`: a composed two-part page. The brand side (paper sunk one step, a hairline to the right)
 * carries the school mark, the name, ONE editorial line in the display serif and what the app is for;
 * the form side carries the form. No photo, no video, no gradient, nothing that loops; the abstract
 * mark fades in once (AuthMark).
 *
 * Below `lg`: one calm column. Only a compact brand row (40 px) sits above the form, so the first field
 * is on screen without scrolling past decoration on a 375 px phone.
 *
 * Presentational only: no data, no auth.
 */
import { useLayoutEffect, type ReactNode } from "react";
import { dropFirstPaint } from "@/lib/firstPaint";
import { cn } from "@/lib/utils";
import { AuthMark } from "./AuthMark";
import { BiLine } from "./BiLine";
import { InAppBrowserNote } from "./InAppBrowserNote";
import { SchoolName } from "./SchoolMark";
import { WeatherBackdrop, WeatherCardAccent, WeatherPill } from "@/components/fx/WeatherAtmosphere";

// C1: the one school mark of the front door and the system screens lives in ./SchoolMark (the gold HEC logo, no
// white disc); re-exported here so existing imports keep working.
export { SchoolMark, SchoolName } from "./SchoolMark";

export function AuthFrame({
  children,
  width = "sm",
  className,
}: {
  children: ReactNode;
  /** the form column: "sm" (24 rem) for sign-in and reset, "md" (28 rem) for the claim's big code field */
  width?: "sm" | "md";
  className?: string;
}) {
  const year = new Date().getFullYear();
  // C12 (A41): the real page is here, so the HTML first paint goes, before the browser paints this one. C17: what was
  // typed on it, the cursor and a press of Sign in carry over (the page takes them in its own layout effect, after this).
  useLayoutEffect(() => {
    dropFirstPaint(true);
  }, []);
  return (
    <div className={cn("relative min-h-svh overflow-x-clip bg-hec-paper text-hec-ink lg:grid lg:grid-cols-12", className)}>
      {/* Mobile-only localized bottom weather band when the left brand panel is hidden */}
      <WeatherBackdrop surface="light" placement="bottom" className="z-20 lg:hidden" />
      {/* ───── brand side (desktop) ───── */}
      {/* Composed like a cover: masthead at the top, Pip and headline centered, and at the bottom
          an Antigravity-style localized weather band that slowly accumulates on top of the footer bar. */}
      <aside
        aria-label="Happy English Club"
        className="relative z-10 hidden overflow-hidden border-r border-hec-line bg-hec-sunken p-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-0 lg:col-span-5 lg:flex lg:h-svh lg:flex-col lg:self-start lg:overflow-y-auto lg:px-10 lg:py-8 xl:col-span-6 xl:p-14"
      >
        <WeatherBackdrop surface="light" placement="bottom" className="z-20" />
        <div className="relative z-30 flex items-center justify-between gap-3">
          <SchoolName />
          <WeatherPill allowOverride />
        </div>

        {/* Round 3 (R2-AUTH Minor 11): centred between the masthead and the footer (my-auto), not pushed to the foot,
            so there is no 230 px dead band under the masthead on a laptop screen. */}
        <div className="relative z-30 my-auto max-w-md pt-6 xl:pt-10">
          <AuthMark className="mb-5 xl:mb-8" />
          <p className="font-display text-hec-hero font-medium text-hec-ink [text-wrap:balance]">
            <BiLine k="brand.line" viClassName="mt-3 font-sans text-hec-body" />
          </p>
          <p className="mt-4 max-w-sm text-hec-body text-hec-ink-soft xl:mt-6">
            <BiLine k="brand.body" viClassName="mt-1 text-hec-small" />
          </p>
        </div>

        <div className="relative z-30 mt-6 rounded-2xl border border-hec-line bg-hec-raised/90 px-5 py-3 shadow-sm xl:mt-10 xl:py-3.5">
          <WeatherCardAccent variant="composer" surface="light" />
          <p className="relative z-10 text-hec-caption text-hec-ink-soft">
            © {year} Happy English Club
          </p>
        </div>
      </aside>

      {/* ───── form side ───── */}
      <main className="relative z-10 flex min-h-svh flex-col p-0 sm:p-5 lg:col-span-7 lg:p-5 xl:col-span-6 xl:p-6">
        <div className="relative flex w-full flex-1 flex-col justify-center bg-hec-paper px-5 py-6 sm:rounded-2xl sm:border sm:border-hec-line sm:bg-hec-raised sm:px-10 sm:py-7 sm:shadow-hec-1 lg:px-12 xl:px-16">
          <div className={cn("mx-auto w-full", width === "md" ? "max-w-xl" : "max-w-lg")}>
            {/* phone and tablet: the brand in one compact row */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 lg:hidden">
              <SchoolName size="sm" />
              <WeatherPill allowOverride />
            </div>
            {/* Round 3 (R2-AUTH Minor 8): the Zalo / Facebook line comes BEFORE the form, as one quiet line, so a parent
                in an in-app browser reads it before signing in, not after it has misbehaved. */}
            <InAppBrowserNote className="mb-5" />
            {children}
            <div className="relative mt-8 rounded-2xl border border-hec-line bg-hec-sunken/75 px-4 py-3 text-center lg:hidden">
              <WeatherCardAccent variant="composer" surface="light" />
              <p className="relative z-10 text-hec-caption text-hec-ink-faint">
                © {year} Happy English Club
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/**
 * The page heading inside the frame: ONE serif line at h1 size (the brand side's line is the page's only
 * display-size serif), its Vietnamese tight beneath in the small sans, and an optional sub-line only when
 * it says something the form does not.
 */
export function AuthHeading({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6 space-y-2.5">
      <h1 className="font-display text-hec-h1 font-medium text-hec-ink [text-wrap:balance]">{title}</h1>
      {sub ? <div className="text-hec-small text-hec-ink-soft">{sub}</div> : null}
    </div>
  );
}
