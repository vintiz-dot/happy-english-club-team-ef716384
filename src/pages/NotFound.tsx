import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { useAuth } from "@/hooks/useAuth";
import { SchoolName } from "@/components/auth/AuthFrame";
import { BiLine } from "@/components/auth/BiLine";
import { syncRouteMeta } from "@/lib/routeMeta";

/**
 * The page for an address the app does not have. It says so in words (English with the Vietnamese
 * beneath), shows the address that was asked for, and offers the way home: /dashboard, which sends each
 * person to their own home by role (and a signed-out visitor to sign-in, so for them the button says
 * "Go to sign in"). A link inside the app, not a full page load.
 *
 * Round 2: "Go back" only when the previous entry is a page of this app (`location.key` is "default" on the
 * first page the app loaded in this tab, where going back would leave HEC for another site).
 */
const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
    syncRouteMeta({ title: "Page not found (404)" });
  }, [location.pathname]);

  const canGoBack = location.key !== "default";
  const signedOut = !loading && !user;

  return (
    <main className="min-h-svh overflow-x-clip bg-hec-paper px-4 py-6 text-hec-ink sm:px-8 sm:py-12">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-12">
        <SchoolName size="sm" />
        <div className="space-y-6">
          <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft tabular-nums">404</p>
          <h1 className="font-display text-hec-h1 font-medium text-hec-ink [text-wrap:balance]">
            <BiLine k="notFound.title" viClassName="mt-1 font-sans text-hec-small" />
          </h1>
          <p className="text-hec-body text-hec-ink-soft">
            <BiLine k="notFound.body" viClassName="text-hec-small" />
          </p>
          <div className="border-t border-hec-line pt-4">
            <p className="text-hec-caption text-hec-ink-soft">
              <BiLine k="notFound.address" viClassName="text-hec-caption" />
            </p>
            <p data-code="" className="mt-1 break-all font-mono text-hec-small text-hec-ink">{location.pathname}</p>
          </div>
          {/* C1: what the person can do next, in words, before the buttons that do it. Said only once the session
              has been read, so it never claims "your home page" to a visitor and then changes its mind. */}
          {!loading ? (
            <p className="text-hec-body text-hec-ink-soft">
              <BiLine k={signedOut ? "notFound.nextSignedOut" : "notFound.next"} viClassName="text-hec-small" />
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              to="/dashboard"
              className={cn(
                "inline-flex min-h-hec-target items-center justify-center rounded-hec-md bg-hec-action px-6 py-2 text-center text-hec-body font-medium text-hec-on-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/90",
                FOCUS,
              )}
            >
              <BiLine
                k={signedOut ? "notFound.signIn" : "notFound.home"}
                viClassName="text-hec-caption text-current font-normal"
              />
            </Link>
            {canGoBack ? (
              <button
                type="button"
                onClick={() => navigate(-1)}
                className={cn(
                  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-6 py-2 text-center text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                )}
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
                <BiLine k="notFound.back" viClassName="text-hec-caption font-normal" />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
};

export default NotFound;
