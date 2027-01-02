/**
 * Mounted once in App, inside the auth provider, beside HighlightUploadsBoot (2 Dec 2026). Draws nothing but a toast.
 *
 * It keeps the Lark mic imports (src/lib/larkImports) running on EVERY page for a teacher or admin: it starts the
 * queue at sign-in (picking up an import saved on this device by an earlier visit, so a reload carries on), ends it
 * only when the person is gone, tries again when the connection or the app comes back, and asks before the tab is
 * closed while one runs.
 *
 * The toast, for CHANGES only, one per import, updated in place: started (on another page), done, stopped, and
 * "Allow" when a reload needs the teacher's tap to read the files again. A stopped import's toast stays until it is
 * opened. Words in src/lib/larkImports/words.ts; they never say "in the background" alone, because a sleeping
 * laptop, a closed browser or an iPhone app in the background pauses JavaScript and the upload with it.
 */
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { freeOldLarkCopies, larkImports, useLarkImports } from "@/lib/larkImports";
import { MAX_AUTO_TRIES } from "@/lib/larkImports/queue";
import { LARK_PAGE, toastFor, toastKey } from "@/lib/larkImports/words";
import { keepAwake } from "@/lib/keepAwake";
import { runStudentChannel } from "@/lib/studentChannel";

/** Shown on first sight (after a load): only what needs the teacher. A finished import is not news after a reload. */
const NEWS_ON_LOAD = new Set(["needs_permission", "needs_files"]);

export function LarkImportsBoot() {
  const { user, role, loading } = useAuth();
  const jobs = useLarkImports();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const uid = user?.id ?? null;
  const staff = role === "teacher" || role === "admin";
  const onPage = pathname === LARK_PAGE;

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    if (!uid) {
      larkImports.stop();
      runStudentChannel(null);
    } else if (staff) {
      // 10 Dec 2026: uploads before that day left copies of the recordings in this browser's storage; freed once
      // the saved imports are read, BEFORE studentChannel adds a new job to the same IndexedDB store.
      void larkImports.start(uid).then(() => freeOldLarkCopies()).finally(() => {
        if (!cancelled) runStudentChannel(uid);
      });
    } else {
      runStudentChannel(null);
    }
    return () => { cancelled = true; };
  }, [uid, staff, loading]);

  useEffect(() => {
    const again = () => larkImports.retryAll();
    const visible = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", visible);
    // 8 Dec 2026, Jupiter: an upload that finished but never let go of the line kept the next one waiting until a reload.
    const watch = window.setInterval(() => larkImports.tick(), 60_000);
    return () => {
      window.clearInterval(watch);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  // 5 Dec 2026: the teacher may leave while it uploads; the laptop must not fall asleep on its own meanwhile.
  // 8 Dec 2026: also while an upload WAITS for the teacher (a tap to read the files again, files to choose, or a stop
  // after its tries): on the classroom laptop "busy" also means the app neither installs an update nor quits without
  // asking, so an unfinished upload can never be dropped quietly (Venus, 7 Dec: it sat for hours unnoticed).
  const going = jobs.some((j) => j.phase === "running" || j.phase === "checking_files" || j.phase === "queued"
    || j.phase === "needs_permission" || j.phase === "needs_files" || (j.phase === "paused" && j.wanted === "run" && (j.tries ?? 0) < MAX_AUTO_TRIES));
  useEffect(() => { keepAwake("lark-import", going); }, [going]);
  useEffect(() => () => keepAwake("lark-import", false), []);

  // Closing the tab while parts are on their way: the browser asks first (a reload carries on, but costs the parts in flight).
  const running = jobs.some((j) => j.phase === "running");
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    for (const j of jobs) {
      // Leaving the page while it runs is the "started" news for the other pages; coming back takes the toast away.
      const key = toastKey(j) + (j.phase === "running" ? `:${onPage}` : "");
      const before = seen.current.get(j.id);
      if (before === key) continue;
      seen.current.set(j.id, key);
      if (before === undefined && !NEWS_ON_LOAD.has(j.phase)) continue;
      const plan = toastFor(j, onPage);
      if (!plan) { if (j.phase === "running") toast.dismiss(`lark-import-${j.id}`); continue; }
      const opts = {
        id: plan.id,
        duration: plan.sticky ? Infinity : 8000,
        action: plan.action === "allow"
          ? { label: "Allow", onClick: () => { void larkImports.allow(j.id); } }
          : plan.action === "open" ? { label: "Open", onClick: () => navigate(LARK_PAGE) } : undefined,
      };
      if (plan.tone === "problem") toast.error(plan.text, opts);
      else if (plan.tone === "success") toast.success(plan.text, opts);
      else toast(plan.text, opts);
    }
    for (const id of [...seen.current.keys()]) if (!jobs.some((j) => j.id === id)) { seen.current.delete(id); toast.dismiss(`lark-import-${id}`); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate is stable; the key above decides what is news
  }, [jobs, onPage]);

  return null;
}
