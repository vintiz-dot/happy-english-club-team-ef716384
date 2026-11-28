import { Component, type ErrorInfo, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { isChunkLoadError, recorderBusy, reloadForNewVersion } from "@/lib/chunkReload";
import { authCopy } from "@/lib/copy/auth";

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
      const words = authCopy["error.reloading"];
      return (
        <div data-hec-theme="ivory" className="flex min-h-[50vh] items-center justify-center bg-hec-paper p-4 text-hec-ink" role="status">
          <div className="flex flex-col items-center space-y-4 text-center">
            <p className="text-hec-body font-medium text-hec-ink">
              <span className="block">{words.en}</span>
              <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">{words.vi}</span>
            </p>
            <span aria-hidden="true" className="flex h-0.5 w-40 overflow-hidden rounded-full bg-hec-line">
              <span className="block h-full w-10 rounded-full bg-hec-brass" />
            </span>
          </div>
        </div>
      );
    }
    const chunk = isChunkLoadError(error);
    const busy = recorderBusy();
    const title = chunk ? authCopy["error.chunkTitle"] : authCopy["error.title"];
    const body = chunk ? authCopy["error.chunkBody"] : authCopy["error.body"];
    return (
      <div data-hec-theme="ivory" className="flex min-h-[50vh] items-center justify-center bg-hec-paper px-4 py-8 text-hec-ink" role="alert">
        <div className="w-full max-w-md space-y-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-danger/30 bg-hec-danger-tint">
            <CircleAlert aria-hidden="true" className="h-6 w-6 text-hec-danger" />
          </span>
          <div className="space-y-3">
            {/* The page that failed rendered nothing, so this is the page's one heading (h1). */}
            <h1 className="font-display text-hec-h1 font-medium text-hec-ink [text-wrap:balance]">
              <span className="block">{title.en}</span>
              <span lang="vi" className="mt-1 block font-sans text-hec-small font-normal text-hec-ink-soft">{title.vi}</span>
            </h1>
            {busy ? (
              <p className="text-hec-body text-hec-ink-soft">
                <span className="block">{authCopy["error.recording"].en}</span>
                <span lang="vi" className="mt-1 block text-hec-small">{authCopy["error.recording"].vi}</span>
              </p>
            ) : (
              <p className="text-hec-body text-hec-ink-soft">
                <span className="block">{body.en}</span>
                <span lang="vi" className="mt-1 block text-hec-small">{body.vi}</span>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button type="button" className={PRIMARY} onClick={() => window.location.reload()}>
              <span>
                <span className="block">{authCopy[busy ? "error.reloadRecording" : "error.reload"].en}</span>
                <span lang="vi" className="block text-hec-caption font-normal">
                  {authCopy[busy ? "error.reloadRecording" : "error.reload"].vi}
                </span>
              </span>
            </button>
            {!chunk ? (
              <button type="button" className={SECONDARY} onClick={this.retry}>
                <span>
                  <span className="block">{authCopy["error.tryAgain"].en}</span>
                  <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{authCopy["error.tryAgain"].vi}</span>
                </span>
              </button>
            ) : null}
            {this.props.resetKey !== undefined ? (
              <button type="button" className={SECONDARY} onClick={() => window.history.back()}>
                <span>
                  <span className="block">{authCopy["error.back"].en}</span>
                  <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{authCopy["error.back"].vi}</span>
                </span>
              </button>
            ) : null}
            {!busy ? (
              <a href="/dashboard" className={SECONDARY}>
                <span>
                  <span className="block">{authCopy["error.home"].en}</span>
                  <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{authCopy["error.home"].vi}</span>
                </span>
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
}

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";
const PRIMARY = `inline-flex min-h-hec-target items-center justify-center rounded-hec-md bg-hec-action px-5 py-2 text-center text-hec-body font-medium text-hec-on-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/90 ${FOCUS_RING}`;
const SECONDARY = `inline-flex min-h-hec-target items-center justify-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-5 py-2 text-center text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken ${FOCUS_RING}`;
