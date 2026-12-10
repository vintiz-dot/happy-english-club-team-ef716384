/**
 * Mounted once in App, inside the auth provider (C2 round 5, R4-2). Renders
 * nothing. It tells the recorder session who is signed in (a change of user,
 * or a sign-out that bypassed the guard, ends the previous teacher's session
 * and clears their "Ready for today"), and after a reload on ANY page it
 * brings the engine back when this teacher pressed Ready today, so the
 * day's lessons still arm and start by themselves.
 *
 * Only a teacher or an admin, and only with Ready set today (or audio of
 * theirs still to send from this laptop, 20 Nov 2026): the capture
 * engine is loaded on demand (a dynamic import), never into every page.
 *
 * 1 Dec 2026 (lesson highlights): it also renders the who's-speaking strip into the host node that the
 * recording bar keeps (a portal), while a lesson is recording, and the "Highlights ready" line after Stop.
 * Both are loaded on demand, sit in their own error boundary and are hidden on any error: they never call a
 * recorder API, and the bar, Stop and "Start recording now" do not wait for them.
 */
import { Component, Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { hanoiDate } from "@/lib/recorderUi";
import { lazyRetry } from "@/lib/lazyRetry";
import { boot, followUser, readyFor, stripSnapshot, subscribeStrip, unsentHint } from "./session";
import { dayDeps } from "./data";

// lazyRetry: a plain React lazy keeps a rejected import for the life of the tab, so one failed fetch would hide the strip for every later lesson.
const SpeakerBarStrip = lazyRetry(() => import("@/components/speakers/SpeakerBarStrip").then((m) => ({ default: m.SpeakerBarStrip })));
const HighlightsReadyLine = lazyRetry(() => import("@/components/speakers/SpeakerBarStrip").then((m) => ({ default: m.HighlightsReadyLine })));

/** Hides what it holds on any error (a failed load included): the strip is never worth breaking the page for. */
export class HideOnError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* hidden; nothing to report from a bar */ }
  render() { return this.state.failed ? null : this.props.children; }
}

function bootEngine(uid: string) {
  void import("./engine").then(({ browserEngine }) => boot({
    userId: uid,
    createRecorder: async () => browserEngine.createRecorder({ client: supabase as any, userId: uid,
      profile: (await browserEngine.profileWithKit?.(supabase as any, uid)) ?? browserEngine.loadProfile(uid) }),
    day: dayDeps(supabase, uid, () => Date.now()),
  })).catch(() => null);
}

export function RecorderBoot() {
  const { user, role, loading } = useAuth();
  const uid = user?.id ?? null;
  const strip = useSyncExternalStore(subscribeStrip, stripSnapshot, stripSnapshot);
  const staff = role === "teacher" || role === "admin";
  useEffect(() => { if (!loading) followUser(uid); }, [uid, loading]);
  useEffect(() => {
    if (!uid || (role !== "teacher" && role !== "admin")) return;
    // 20 Nov 2026: also when this teacher's audio waits on this laptop - it is sent from any page after sign-in.
    if (!readyFor(uid, hanoiDate(Date.now())) && !unsentHint(uid)) return;
    bootEngine(uid);
  }, [uid, role]);
  // 23 Nov 2026: the phone link (phoneLinkLaptop.ts) - Record / Stop on the teacher's phone reach this laptop's
  // recorder on any page. It joins its channel only while this device is in "My microphone is my phone" mode.
  useEffect(() => {
    if (!uid || (role !== "teacher" && role !== "admin")) return;
    let end: (() => void) | null = null, gone = false;
    void import("./phoneLinkLaptop").then((m) => { if (!gone) end = m.startLaptopLink(supabase, uid, () => bootEngine(uid)); }).catch(() => null);
    return () => { gone = true; end?.(); };
  }, [uid, role]);
  const stopped = strip.stopped && strip.stopped.userId === uid ? strip.stopped : null;
  return (
    <>
      {staff && uid && strip.host && strip.sessionId
        ? createPortal(
          <HideOnError key={strip.sessionId}>
            <Suspense fallback={null}><SpeakerBarStrip sessionId={strip.sessionId} userId={uid} fullscreen={strip.fullscreen} /></Suspense>
          </HideOnError>, strip.host)
        : null}
      {staff && stopped
        ? <HideOnError key={stopped.sessionId + stopped.at}><Suspense fallback={null}><HighlightsReadyLine sessionId={stopped.sessionId} stoppedAt={stopped.at} /></Suspense></HideOnError>
        : null}
    </>
  );
}
