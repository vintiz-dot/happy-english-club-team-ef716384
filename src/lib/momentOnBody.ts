/**
 * "A moment is open" on <body> (C7 STU, R10-STUDENT X1, 2 Dec 2026).
 *
 * A student moment (the grade, a level reached, the hand-in card) is drawn over the whole page. The shell's floating
 * controls must not sit on top of it: the assistant's bubble was drawn bright and tappable on the young grade moment's
 * only button, "Close / Đóng". While a moment is up it sets `data-hec-moment="open"` on <body>, and removes it when it
 * closes or unmounts; the assistant (components/chat/AssistantLauncher.tsx) reads that attribute and steps out.
 *
 * One entry per open moment, so two at once (a remount, React's double effects in development) never clear each
 * other's mark: the attribute goes only when the last one has gone. The value is always "open" (never "hand-in": the
 * hand-in card carries `data-hec-moment="hand-in"` itself, and its selectors must keep finding the card, not <body>).
 * Presentation only: nothing here is awarded, written or read from the server.
 */
import { useSyncExternalStore } from "react";

export const MOMENT_ATTR = "data-hec-moment";
const OPEN = "open";

let marks = 0;
const listeners = new Set<() => void>();

function paint() {
  if (typeof document === "undefined" || !document.body) return;
  if (marks > 0) document.body.setAttribute(MOMENT_ATTR, OPEN);
  else document.body.removeAttribute(MOMENT_ATTR);
  listeners.forEach((l) => l());
}

/** Marks <body> while a moment is open. Returns the function that takes this moment's mark away (safe to call twice). */
export function markMomentOnBody(): () => void {
  marks += 1;
  paint();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    marks = Math.max(0, marks - 1);
    paint();
  };
}

/** True while any moment has <body> marked (or anything else set the attribute). */
export function momentOnBody(): boolean {
  return typeof document !== "undefined" && !!document.body && document.body.hasAttribute(MOMENT_ATTR);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // anything else that sets or removes the attribute is heard too
  let observer: MutationObserver | null = null;
  if (typeof document !== "undefined" && document.body && typeof MutationObserver !== "undefined") {
    observer = new MutationObserver(listener);
    observer.observe(document.body, { attributes: true, attributeFilter: [MOMENT_ATTR] });
  }
  return () => {
    listeners.delete(listener);
    observer?.disconnect();
  };
}

/** For the shell's floating controls: is a moment up over the page now? */
export function useMomentOnBody(): boolean {
  return useSyncExternalStore(subscribe, momentOnBody, () => false);
}
