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
import { DEFAULT_MINUTES, hanoiDate, lessonTimes, UNRECORDED_WARN_MS, unrecordedLessonNow, type LessonLike, type WindowMinutes } from "@/lib/recorderUi";
import { lazyRetry } from "@/lib/lazyRetry";
import { boot, followUser, pressReady, readCachedLessons, readyFor, sessionState, setUnrecordedWatch, startRecordingNow, stripSnapshot, subscribeStrip, unsentHint, writeCachedLessons } from "./session";
import { dayDeps, fetchClassSwitch } from "./data";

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

const LESSON_REFRESH_MS = 10 * 60_000;
const ACTIVE_RECHECK_MS = 60_000;

function isPageHidden(): boolean {
  return typeof document !== "undefined" && (document.visibilityState === "hidden" || document.hidden === true);
}

async function readTodayLessons(uid: string, today: string): Promise<LessonLike[]> {
  const { data, error } = await supabase
    .from("sessions")
    .select("id, date, start_time, end_time, status, class_id, classes!inner(name, id), teachers!inner(user_id)")
    .eq("teachers.user_id", uid)
    .eq("date", today)
    .order("start_time", { ascending: true });
  if (error) throw new Error(String(error.message ?? error));
  return (data ?? []).map((s: any) => {
    const cls = Array.isArray(s.classes) ? s.classes[0] : s.classes;
    return {
      sessionId: s.id,
      classId: s.class_id ?? cls?.id,
      className: cls?.name ?? "Class",
      date: s.date,
      startTime: s.start_time,
      endTime: s.end_time,
      status: s.status,
    };
  });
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
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let pendingForce = false;
    let wasHidden = isPageHidden();
    let lessonsDate = "";
    let lessons: LessonLike[] | null = null;
    let lessonsFetchedAt: number | null = null;
    const switchFetchedAt = new Map<string, number>();
    const completedSessions = new Set<string>();

    const clearTimer = () => {
      if (timer !== null) { clearTimeout(timer); timer = null; }
    };

    const scheduleNext = (nowMs: number, candidates: LessonLike[], w: WindowMinutes, activeHit: boolean) => {
      clearTimer();
      if (cancelled || isPageHidden()) return;
      let nextAt = lessonsFetchedAt !== null ? lessonsFetchedAt + LESSON_REFRESH_MS : nowMs + LESSON_REFRESH_MS;
      if (nextAt <= nowMs) nextAt = nowMs + LESSON_REFRESH_MS;
      const switches = readCachedLessons(uid, hanoiDate(nowMs))?.switches;
      for (const l of candidates) {
        if (/cancel/i.test(l.status || "")) continue;
        if (switches?.[l.classId] === false) continue;
        const t = lessonTimes(l, w);
        const warnAt = t.start + UNRECORDED_WARN_MS;
        if (warnAt > nowMs) {
          nextAt = Math.min(nextAt, warnAt);
        } else if (nowMs < t.end) {
          nextAt = Math.min(nextAt, t.end);
          if (activeHit) nextAt = Math.min(nextAt, nowMs + ACTIVE_RECHECK_MS);
        }
      }
      const delay = Math.max(250, nextAt - nowMs);
      timer = setTimeout(() => { timer = null; void checkUnrecorded(false); }, delay);
    };

    const checkUnrecorded = async (forceLessons: boolean) => {
      if (cancelled || isPageHidden()) return;
      if (inFlight) {
        if (forceLessons) pendingForce = true;
        return;
      }
      inFlight = true;
      try {
        const now = Date.now();
        const today = hanoiDate(now);
        const w = readCachedLessons(uid, today)?.w ?? DEFAULT_MINUTES;
        if (sessionState()) {
          setUnrecordedWatch(null);
          scheduleNext(now, lessons ?? [], w, false);
          return;
        }
        if (today !== lessonsDate) {
          lessonsDate = today;
          lessons = readCachedLessons(uid, today)?.lessons ?? null;
          lessonsFetchedAt = null;
          switchFetchedAt.clear();
          completedSessions.clear();
        }
        if (forceLessons || lessonsFetchedAt === null || now - lessonsFetchedAt >= LESSON_REFRESH_MS) {
          lessonsFetchedAt = now;
          try {
            lessons = await readTodayLessons(uid, today);
            writeCachedLessons(uid, today, { lessons });
          } catch {
            lessons = lessons ?? readCachedLessons(uid, today)?.lessons ?? null;
          }
        }
        if (cancelled || isPageHidden()) return;
        if (!lessons?.length) {
          setUnrecordedWatch(null);
          scheduleNext(Date.now(), [], w, false);
          return;
        }
        const r = readyFor(uid, today);
        const candidates = lessons.filter(
          (l) => !r?.finished?.includes(l.sessionId) && !r?.refused?.[l.sessionId] && !completedSessions.has(l.sessionId),
        );
        const checkAt = Date.now();
        const hit = unrecordedLessonNow(candidates, checkAt, w);
        if (!hit) {
          setUnrecordedWatch(null);
          scheduleNext(checkAt, candidates, w, false);
          return;
        }
        const cid = hit.lesson.classId;
        let switchOn = readCachedLessons(uid, today)?.switches?.[cid];
        const swAt = switchFetchedAt.get(cid);
        if (switchOn === undefined || swAt === undefined || checkAt - swAt >= LESSON_REFRESH_MS) {
          switchFetchedAt.set(cid, checkAt);
          try {
            switchOn = await fetchClassSwitch(supabase, cid);
            writeCachedLessons(uid, today, { switches: { [cid]: switchOn } });
          } catch { /* offline: use cached switch if known */ }
        }
        if (cancelled || isPageHidden()) return;
        if (switchOn === false) {
          setUnrecordedWatch(null);
          scheduleNext(Date.now(), candidates, w, false);
          return;
        }
        try {
          const { data: live } = await (supabase as any)
            .from("class_recordings")
            .select("id, status")
            .eq("session_id", hit.lesson.sessionId)
            .in("status", ["recording", "uploading", "complete"])
            .limit(1);
          if (Array.isArray(live) && live.length > 0) {
            if (live.some((row: any) => row?.status === "complete")) completedSessions.add(hit.lesson.sessionId);
            if (!cancelled && !isPageHidden()) {
              setUnrecordedWatch(null);
              const nextCandidates = candidates.filter((l) => !completedSessions.has(l.sessionId));
              scheduleNext(Date.now(), nextCandidates, w, !completedSessions.has(hit.lesson.sessionId));
            }
            return;
          }
        } catch { /* offline: assume not recorded on another device */ }
        if (cancelled || isPageHidden()) return;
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
        scheduleNext(Date.now(), candidates, w, true);
      } finally {
        inFlight = false;
        if (!cancelled && !isPageHidden() && pendingForce) {
          pendingForce = false;
          void checkUnrecorded(true);
        }
      }
    };

    const onVisibilityChange = () => {
      if (cancelled) return;
      if (isPageHidden()) {
        wasHidden = true;
        pendingForce = false;
        clearTimer();
        return;
      }
      if (!wasHidden) return;
      wasHidden = false;
      clearTimer();
      void checkUnrecorded(true);
    };

    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibilityChange);
    if (!wasHidden) void checkUnrecorded(true);
    return () => {
      cancelled = true;
      clearTimer();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibilityChange);
      setUnrecordedWatch(null);
    };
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
