import { dropFirstPaint } from "@/lib/firstPaint";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";
import { clearAppCaches, isChunkLoadError, larkImportBusy, recorderBusy, reloadForNewVersion } from "@/lib/chunkReload";
import { shellCopy } from "@/lib/copy/shell";
import type { CopyEntry } from "@/lib/copy/student";
import { FOCUS } from "@/components/student/nova/ivory";
// router-free (React and `cn` only): the boundary can render outside the router
import { SchoolName } from "@/components/auth/SchoolMark";

/**
 * Round 3 (R2-AUTH Minor 7): Back only when there is an in-app page to go back to, as on the 404. React Router keeps
 * the entry's index in `history.state.idx`; the boundary may sit outside the router, so it is read from there. A
 * fresh tab (idx 0, or no state) has no Back, so it never leaves the app.
 */
function canGoBack(): boolean {
  if (typeof window === "undefined") return false;
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" && idx > 0;
}

interface Props {
  children: ReactNode;
  /** A new value (the route) clears the error, so the side bar still works after one page failed. */
  resetKey?: string;
}

interface State {
  error: Error | null;
  /** A stale chunk: the same URL is being reloaded once. */
  reloading: boolean;
}

/**
 * 23 Nov 2026: this boundary used to send the browser to /dashboard (a full
 * page load that lands on Schedule) for ANY error - "Recovering... Redirecting
 * you to safety". The usual error was a lazy page chunk gone after a deploy,
 * and the full page load ended a lesson being recorded. Now it never leaves
 * the page by itself: a stale chunk reloads the same URL once (not while a
 * lesson is being recorded - then the teacher decides), anything else is
 * shown with Try again / Reload, and a change of route clears it.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // C12 (A41): a failure is shown, never hidden under sign-in's HTML first paint.
    dropFirstPaint();
    console.error("ErrorBoundary caught:", {
      error: error?.message,
      stack: error?.stack,
      componentStack: errorInfo.componentStack,
      buildHash: import.meta.env.VITE_BUILD_HASH || "unknown",
      chunk: isChunkLoadError(error),
      timestamp: new Date().toISOString(),
    });
    if (isChunkLoadError(error) && reloadForNewVersion()) this.setState({ reloading: true });
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null, reloading: false });
  }

  private retry = () => this.setState({ error: null, reloading: false });

  // Aurelia (AUTH): human words in English with the Vietnamese beneath, 44 px actions, the way home, no
  // stack trace on screen (the console log above keeps it). This boundary can render outside the router
  // and the theme scope (App.tsx wraps everything in one), so it uses plain elements and carries the theme
  // attribute itself. "Go to my home page" is a link the person chooses, never an automatic redirect, and
  // it is not offered while a lesson is being recorded.
  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading) {
      // Round 2: no spinner (it ignored the motion levels). The words and the loader's still brass hairline.
      const words = shellCopy["error.reloading"];
      return (
        // C11 (R14-LI-AUTH Minor 3): placed as the loader and the offline screen are, in the middle of the screen. A failed
        // route takes its own Layout with it, so this fills the screen anyway; half a screen put it at the top.
        <div data-hec-theme="ivory" className="grid min-h-screen supports-[min-height:100svh]:min-h-svh place-items-center bg-hec-paper p-4 text-hec-ink" role="status">
          <div className="flex flex-col items-center space-y-4 text-center">
            <p className="text-hec-body font-medium text-hec-ink">
              <span className="block">{words.en}</span>
              <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">{words.vi}</span>
            </p>
            {/* round 3 (Minor 5): one short brass rule, no track, so it cannot read as a bar stuck at a quarter */}
            <span aria-hidden="true" className="block h-0.5 w-10 rounded-full bg-hec-brass" />
          </div>
        </div>
      );
    }
    const chunk = isChunkLoadError(error);
    const busy = recorderBusy();
    // A Lark mic import running in this tab (src/lib/larkImports): no automatic reload and no home link (a full page
    // load), and the words say what a reload would do to it.
    const lark = !busy && larkImportBusy();
    const title = chunk ? shellCopy["error.chunkTitle"] : shellCopy["error.title"];
    // Aurelia C10 (R13 Minor 8): ONE instruction, under the ONE filled button that carries it.
    // - What happened first: after an update, its own sentence ("Reload to open it.") stays first, then what a reload does
    //   to a lesson being recorded or to a Lark upload.
    // - The filled button: Try again while a Lark import runs and Try again can help (a reload costs the upload its parts
    //   in flight and may ask for the files again); otherwise Reload, named for what it does to a recording or an upload.
    // - Back only when there is an in-app page to go back to, and no sentence tells anyone to press a Back that is not
    //   drawn (it said "Press Back and reload once it has finished" under a filled Reload, sometimes with no Back).
    const lines: CopyEntry[] = [];
    if (chunk) lines.push(shellCopy["error.chunkBody"]);
    if (busy) lines.push(shellCopy["error.recording"]);
    else if (lark) lines.push(shellCopy[chunk ? "error.larkImportChunk" : "error.larkImport"]);
    else if (!chunk) lines.push(shellCopy["error.body"]);
    const reloadWords = shellCopy[busy ? "error.reloadRecording" : lark ? "error.reloadLark" : "error.reload"];
    const retryFirst = lark && !chunk;
    const back = this.props.resetKey !== undefined && canGoBack();
    const reload = (
      <button
        key="reload"
        type="button"
        className={retryFirst ? SECONDARY : PRIMARY}
        onClick={() => {
          void clearAppCaches(error).finally(() => window.location.reload());
        }}
      >
        <span>
          <span className="block">{reloadWords.en}</span>
          <span lang="vi" className={retryFirst ? "block text-hec-caption font-normal text-hec-ink-soft" : "block text-hec-caption font-normal"}>
            {reloadWords.vi}
          </span>
        </span>
      </button>
    );
    // A stale chunk fails again on Try again (the old file is gone): not offered then.
    const retry = chunk ? null : (
      <button key="retry" type="button" className={retryFirst ? PRIMARY : SECONDARY} onClick={this.retry}>
        <span>
          <span className="block">{shellCopy["error.tryAgain"].en}</span>
          <span lang="vi" className={retryFirst ? "block text-hec-caption font-normal" : "block text-hec-caption font-normal text-hec-ink-soft"}>
            {shellCopy["error.tryAgain"].vi}
          </span>
        </span>
      </button>
    );
    // C11 (R14-LI-AUTH Minor 3): the actions in two rows by role, so no button sits alone on a row by accident: the filled
    // button with its partner (Reload and Try again, either way round), then the ways out (Back, the home page).
    const waysOut = [
      back ? (
        <button key="back" type="button" className={SECONDARY} onClick={() => window.history.back()}>
          <span>
            <span className="block">{shellCopy["error.back"].en}</span>
            <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{shellCopy["error.back"].vi}</span>
          </span>
        </button>
      ) : null,
      !busy && !lark ? (
        <a key="home" href="/dashboard" className={SECONDARY}>
          <span>
            <span className="block">{shellCopy["error.home"].en}</span>
            <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{shellCopy["error.home"].vi}</span>
          </span>
        </a>
      ) : null,
    ].filter(Boolean);
    return (
      // C11 (R14-LI-AUTH Minor 3): in the middle of the screen, as the loader and the offline screen (the same parts, placed
      // one way); it sat at the top of a 1280 screen while they were centred.
      <div data-hec-theme="ivory" className="grid min-h-screen supports-[min-height:100svh]:min-h-svh place-items-center bg-hec-paper px-4 py-8 text-hec-ink" role="alert">
        <div className="w-full max-w-md space-y-6">
          {/* C1: the school's mark and name. A failed page took its own shell with it (pages render their Layout), so
              this is the only sign of whose app this is. */}
          <div className="border-b border-hec-line pb-6">
            <SchoolName size="sm" />
          </div>
          {chunk ? (
            // C11 (R14-LI-AUTH Minor 3): an update is routine and one Reload fixes it: the offline screen's neutral disc,
            // never the red of a crash.
            <span data-error-icon="update" className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-sunken">
              <RefreshCw aria-hidden="true" className="h-6 w-6 text-hec-ink-soft" />
            </span>
          ) : (
            <span data-error-icon="failure" className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-danger/30 bg-hec-danger-tint">
              <CircleAlert aria-hidden="true" className="h-6 w-6 text-hec-danger" />
            </span>
          )}
          <div className="space-y-3">
            {/* The page that failed rendered nothing, so this is the page's one heading (h1). */}
            <h1 className="font-display text-hec-h1 font-medium text-hec-ink [text-wrap:balance]">
              <span className="block">{title.en}</span>
              <span lang="vi" className="mt-1 block font-sans text-hec-small font-normal text-hec-ink-soft">{title.vi}</span>
            </h1>
            {lines.map((line) => (
              <p key={line.en} className="text-hec-body text-hec-ink-soft">
                <span className="block">{line.en}</span>
                <span lang="vi" className="mt-1 block text-hec-small">{line.vi}</span>
              </p>
            ))}
          </div>
          <div className="space-y-3">
            {/* The filled button first, then its partner (one filled primary per page). */}
            <div data-error-actions="first" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {retryFirst ? [retry, reload] : [reload, retry]}
            </div>
            {waysOut.length ? (
              <div data-error-actions="ways-out" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {waysOut}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
}

// the one focus-ring recipe (round 3, R2-AUTH Minor 12); ivory.ts imports nothing
const FOCUS_RING = FOCUS;
const PRIMARY = `inline-flex min-h-hec-target items-center justify-center rounded-hec-md bg-hec-action px-5 py-2 text-center text-hec-body font-medium text-hec-on-action shadow-hec-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/90 ${FOCUS_RING}`;
const SECONDARY = `inline-flex min-h-hec-target items-center justify-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-5 py-2 text-center text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken ${FOCUS_RING}`;
