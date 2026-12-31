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
import { hanoiDate, unrecordedLessonNow } from "@/lib/recorderUi";
import { lazyRetry } from "@/lib/lazyRetry";
import { boot, followUser, pressReady, readCachedLessons, readyFor, sessionState, setUnrecordedWatch, startRecordingNow, stripSnapshot, subscribeStrip, unsentHint, writeCachedLessons } from "./session";
import { dayDeps, fetchClassSwitch, fetchTodayLessons } from "./data";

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

function bootEngine(uid: string): Promise<void> {
  return import("./engine").then(({ browserEngine }) => boot({
    userId: uid,
    createRecorder: async () => browserEngine.createRecorder({ client: supabase as any, userId: uid,
      profile: (await browserEngine.profileWithKit?.(supabase as any, uid)) ?? browserEngine.loadProfile(uid) }),
    day: dayDeps(supabase, uid, () => Date.now()),
  })).catch(() => {});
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
  useEffect(() => {
    if (!uid || (role !== "teacher" && role !== "admin")) { setUnrecordedWatch(null); return; }
    let cancelled = false;
    const checkUnrecorded = async () => {
      if (cancelled) return;
      if (sessionState()) { setUnrecordedWatch(null); return; }
      const now = Date.now();
      const today = hanoiDate(now);
      let lessons = readCachedLessons(uid, today)?.lessons ?? null;
      try {
        lessons = await fetchTodayLessons(supabase, uid, today);
        writeCachedLessons(uid, today, { lessons });
      } catch { /* offline: use cached lessons if present */ }
      if (cancelled || !lessons?.length) { if (!cancelled) setUnrecordedWatch(null); return; }
      const r = readyFor(uid, today);
      const candidates = lessons.filter((l) => !r?.finished?.includes(l.sessionId) && !r?.refused?.[l.sessionId]);
      const hit = unrecordedLessonNow(candidates, now, readCachedLessons(uid, today)?.w);
      if (!hit) { if (!cancelled) setUnrecordedWatch(null); return; }
      let switchOn = readCachedLessons(uid, today)?.switches?.[hit.lesson.classId];
      try {
        switchOn = await fetchClassSwitch(supabase, hit.lesson.classId);
        writeCachedLessons(uid, today, { switches: { [hit.lesson.classId]: switchOn } });
      } catch { /* offline: use cached switch if known */ }
      if (cancelled || switchOn === false) { if (!cancelled) setUnrecordedWatch(null); return; }
      try {
        const { data: live } = await (supabase as any)
          .from("class_recordings")
          .select("id")
          .eq("session_id", hit.lesson.sessionId)
          .in("status", ["recording", "uploading", "complete"])
          .limit(1);
        if (Array.isArray(live) && live.length > 0) { if (!cancelled) setUnrecordedWatch(null); return; }
      } catch { /* offline: assume not recorded on another device */ }
      if (cancelled) return;
      setUnrecordedWatch({
        sessionId: hit.lesson.sessionId,
        className: hit.lesson.className,
        minutesIn: hit.minutesIn,
        onStart: async () => {
          const { browserEngine } = await import("./engine");
          if (!browserEngine.loadProfile(uid)) {
            window.history.pushState({}, "", "/teacher/recorder");
            window.dispatchEvent(new PopStateEvent("popstate"));
            return "Set up the microphones on the recorder screen first.";
          }
          pressReady(uid, hanoiDate(Date.now()));
          await bootEngine(uid);
          setUnrecordedWatch(null);
          return startRecordingNow();
        },
      });
    };
    void checkUnrecorded();
    const iv = setInterval(() => void checkUnrecorded(), 30_000);
    return () => { cancelled = true; clearInterval(iv); setUnrecordedWatch(null); };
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
