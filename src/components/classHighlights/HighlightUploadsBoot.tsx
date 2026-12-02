/**
 * Mounted once in App, inside the auth provider (1 Dec 2026, Class highlights). Draws nothing but a toast.
 *
 * It keeps the background clip queue (src/lib/highlightUploads) running on EVERY page for a teacher or admin: it
 * starts it at sign-in (picking up clips saved on this device by an earlier visit, so a reload never loses a clip),
 * ends it at sign-out, and tells the teacher on any OTHER page how the clips are getting on.
 *
 * The toast (as Project Aurelia asked): one, updated in place, for CHANGES and never as a spinner that stays:
 *   - when the teacher leaves the page with clips on their way: "Uploading 3 clips ..." (a plain toast that goes away);
 *   - when they are all up: "3 clips uploaded. Send them for approval";
 *   - when one did not upload or send: it STAYS until the teacher opens it.
 * Each has "Open". On the Class highlights page itself there is no toast: the cards say it all.
 * The words are the true ones: on an iPhone, Safari stops JavaScript when the app goes to the background or the phone
 * locks, so uploads carry on while the app is open, pause when it is left, and resume when the teacher is back
 * (visibilitychange below, and the saved clips on the next load).
 */
import { useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { highlightQueue, useHighlightUploads } from "@/lib/highlightUploads";
import { HIGHLIGHTS_PATH, sentToast, summarize, summaryKey, summaryLine, summaryToast } from "@/lib/highlightUploads/words";
import { hlEn, hlVi } from "@/lib/copy/classHighlights";

const PAGE = HIGHLIGHTS_PATH;
const SUMMARY_ID = "class-highlight-uploads";
const SENT_ID = "class-highlight-sent";

export function HighlightUploadsBoot() {
  const { user, role, loading } = useAuth();
  const items = useHighlightUploads();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const uid = user?.id ?? null;
  const staff = role === "teacher" || role === "admin";
  const onPage = pathname === PAGE;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  // Ended only when the person is GONE, never because their role was briefly unread (a role lookup that fails on a
  // weak connection must not wipe clips that are mid-upload); a different person starts a queue of their own.
  useEffect(() => {
    if (loading) return;
    if (!uid) highlightQueue.stop();
    else if (staff) void highlightQueue.start(uid);
  }, [uid, staff, loading]);

  // The connection is back, or the phone is picked up again: whatever was waiting to try again goes now. (The clips
  // themselves are still in memory when the app comes back to the front; a reload finds them saved on the device.)
  useEffect(() => {
    const again = () => highlightQueue.retryAll();
    const visible = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  // A clip was recorded for approval: refresh "My clips", and (off the page) say so once for a run of them.
  const sent = useRef(0);
  const sentTimer = useRef<number | null>(null);
  useEffect(() => highlightQueue.onSent(() => {
    void qc.invalidateQueries({ queryKey: ["my-highlights"] });
    sent.current += 1;
    if (sentTimer.current != null) window.clearTimeout(sentTimer.current);
    sentTimer.current = window.setTimeout(() => {
      const n = sent.current;
      sent.current = 0;
      sentTimer.current = null;
      const s = sentToast(n, onPageRef.current); // none on the page: the clip simply moves to "My clips"
      if (!s) return;
      toast.success(hlEn(s.key, s.vars), { id: SENT_ID, description: hlVi(s.key, s.vars) });
    }, 1500);
  }), [qc]);

  const line = useMemo(() => summaryLine(summarize(items)), [items]);
  const key = summaryKey(line);
  useEffect(() => {
    const plan = summaryToast(line, onPage);
    if (!plan.show) { toast.dismiss(SUMMARY_ID); return; }
    const opts = {
      id: SUMMARY_ID,
      description: hlVi(plan.key, plan.vars),
      action: { label: hlEn("toast.open"), onClick: () => navigate(PAGE) },
      duration: plan.duration, // a stopped clip stays until it is opened
    };
    if (plan.tone === "problem") toast.error(hlEn(plan.key, plan.vars), opts);
    else toast(hlEn(plan.key, plan.vars), opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `line` is what `key` stands for; a new object with the same words must not show again a toast the teacher dismissed
  }, [key, onPage]);

  return null;
}
