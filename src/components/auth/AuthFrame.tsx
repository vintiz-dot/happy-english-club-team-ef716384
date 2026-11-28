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
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { AuthMark } from "./AuthMark";
import { BiLine } from "./BiLine";
import { InAppBrowserNote } from "./InAppBrowserNote";

/** The school mark exactly as the shell shows it (Layout.tsx header): the round logo with a hairline. */
export function SchoolMark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <img
      src="/favicon.jpg"
      alt=""
      width={size === "sm" ? 40 : 48}
      height={size === "sm" ? 40 : 48}
      className={cn(
        "shrink-0 rounded-full border border-hec-line bg-hec-raised object-cover",
        size === "sm" ? "h-10 w-10" : "h-12 w-12",
      )}
    />
  );
}

export function SchoolName({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <SchoolMark size={size} />
      <span
        className={cn(
          "min-w-0 font-display font-medium text-hec-ink",
          size === "sm" ? "text-hec-h3" : "text-hec-h2",
        )}
      >
        Happy English Club
      </span>
    </span>
  );
}

const OFFERS = ["brand.offer.lessons", "brand.offer.progress", "brand.offer.schedule"] as const;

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
  return (
    <div className={cn("min-h-screen overflow-x-clip bg-hec-paper text-hec-ink lg:grid lg:grid-cols-12", className)}>
      {/* ───── brand side (desktop) ───── */}
      <aside
        aria-label="Happy English Club"
        className="relative hidden min-h-screen flex-col justify-between gap-12 border-r border-hec-line bg-hec-sunken p-12 lg:col-span-5 lg:flex xl:col-span-6 xl:p-16"
      >
        <SchoolName />

        <div className="max-w-md space-y-8">
          <AuthMark />
          <div className="space-y-4">
            <p className="font-display text-hec-hero font-medium text-hec-ink [text-wrap:balance]">
              <BiLine k="brand.line" viClassName="mt-3 font-sans text-hec-body" />
            </p>
            <p className="text-hec-body text-hec-ink-soft">
              <BiLine k="brand.body" />
            </p>
          </div>
          <ul className="divide-y divide-hec-line border-y border-hec-line">
            {OFFERS.map((k) => (
              <li key={k} className="flex items-start gap-3 py-3 text-hec-small text-hec-ink">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-hec-brass" />
                <BiLine k={k} viClassName="text-hec-caption" />
              </li>
            ))}
          </ul>
        </div>

        <p className="text-hec-caption text-hec-ink-faint">
          © {year} Happy English Club
        </p>
      </aside>

      {/* ───── form side ───── */}
      <main className="flex min-h-screen flex-col px-4 py-6 sm:px-8 sm:py-10 lg:col-span-7 lg:justify-center lg:px-16 lg:py-12 xl:col-span-6">
        <div className={cn("mx-auto w-full", width === "md" ? "max-w-md" : "max-w-sm")}>
          {/* phone and tablet: the brand in one compact row */}
          <div className="mb-8 lg:hidden">
            <SchoolName size="sm" />
          </div>
          {children}
          <InAppBrowserNote className="mt-8" />
          <p className="mt-8 text-center text-hec-caption text-hec-ink-faint lg:hidden">
            © {year} Happy English Club
          </p>
        </div>
      </main>
    </div>
  );
}

/** The page heading inside the frame: serif, with the Vietnamese beneath in the sans. */
export function AuthHeading({
  title,
  sub,
  headingRef,
}: {
  title: ReactNode;
  sub?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="mb-6 space-y-2">
      <h1
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="font-display text-hec-h1 font-medium text-hec-ink outline-none sm:text-hec-display"
      >
        {title}
      </h1>
      {sub ? <div className="text-hec-body text-hec-ink-soft">{sub}</div> : null}
    </div>
  );
}
