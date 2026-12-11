import { useEffect, useLayoutEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ArrowDown } from "lucide-react";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { Page, PageHeader } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { SessionGenerator } from "@/components/admin/SessionGenerator";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import { CalendarSync } from "@/components/schedule/CalendarSync";
import AddSessionModal from "@/components/admin/AddSessionModal";
import { useMotionLevel } from "@/components/fx/motion";
import { cn } from "@/lib/utils";

/** The monthly sync tool under the calendar, which the header's "Sync lessons for a month" brings into view. */
const SYNC_ID = "schedule-sync";

/** True from 1024 px, where the page header's actions sit beside the title (no row of their own). */
function useBesideTitle(): boolean {
  const query = "(min-width: 1024px)";
  const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [wide, setWide] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const onChange = () => setWide(list.matches);
    onChange();
    list.addEventListener?.("change", onChange);
    return () => list.removeEventListener?.("change", onChange);
  }, []);
  return wide;
}

/**
 * True while the element `id` is on the screen (C4, R7-ADMIN Minor: on an empty or filtered week the header's
 * shortcut and the tool's own button were both in view). Checked once before the first paint, then followed.
 */
function useOnScreen(id: string, enabled: boolean): boolean {
  const [onScreen, setOnScreen] = useState(false);
  useLayoutEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const el = document.getElementById(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setOnScreen(rect.top < window.innerHeight && rect.bottom > 0);
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [id, enabled]);
  return onScreen;
}

const Schedule = () => {
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [addSessionDate, setAddSessionDate] = useState<Date | null>(null);
  const [editSession, setEditSession] = useState<any>(null);
  const besideTitle = useBesideTitle();
  const motionLevel = useMotionLevel();
  const syncOnScreen = useOnScreen(SYNC_ID, role === "admin" && besideTitle);
  // ?session=<id> opens that lesson's register once (the admin home's "register not taken" rows);
  // the calendar reads it as the signed-in person and removes the parameter when the sheet closes.
  // Aurelia C1: the calendar here also keeps its view and date in the address (?view=, ?date=) and
  // opens a clicked lesson as its own history entry (?session=, pushed), so Back from a lesson, from
  // the lesson report or from a class keeps the period, and a reload shows the same week.
  const [searchParams] = useSearchParams();
  const sessionParam = searchParams.get("session") || undefined;

  const handleAddSession = (date: Date) => {
    setAddSessionDate(date);
  };

  const handleEditSession = (session: any) => {
    setEditSession(session);
  };

  // C3 (R6 Minor): the page's one admin tool is named in its header again, beside the title (from 1024 px, where it
  // takes no row of its own), and takes the admin to the tool under the calendar, opened, with focus on it. On a
  // narrower screen the header stays as it was, so the lessons keep the first screen.
  const goToSync = () => {
    const section = document.getElementById(SYNC_ID);
    if (!section) return;
    const reduce =
      motionLevel !== "full" ||
      (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    section.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    const toggle = section.querySelector<HTMLButtonElement>("button[aria-expanded]");
    if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
    toggle?.focus({ preventScroll: true });
  };

  return (
    <Layout>
      <Page variant="wide" className="space-y-6 lg:space-y-6">
        <PageHeader
          title={role === "student" ? "My classes" : role === "teacher" ? "My schedule" : "Schedule"}
          description={
            role === "student"
              ? "View your class schedule and attendance"
              : role === "teacher"
              ? "View your teaching schedule and mark attendance"
              : "Every class's lessons, week by week. Open a lesson to see who came, change its status, edit it or cancel it."
          }
          actions={
            role === "admin" && besideTitle ? (
              // C4 (R7-ADMIN Minor): its own name, "Go to Sync lessons", so it is never a second control called
              // "Sync lessons for a month" (the tool's own button), and hidden (its room kept, so nothing moves)
              // while the tool itself is on the screen, as it is on an empty or filtered week.
              <Button
                variant="outline"
                className={cn("min-h-hec-target", syncOnScreen && "invisible")}
                onClick={goToSync}
                tabIndex={syncOnScreen ? -1 : undefined}
              >
                Go to Sync lessons
                <ArrowDown aria-hidden="true" className="h-4 w-4" />
              </Button>
            ) : undefined
          }
        />

        <GlobalCalendar
          role={role as "admin" | "teacher" | "student"}
          onAddSession={role === "admin" ? handleAddSession : undefined}
          onEditSession={role === "admin" ? handleEditSession : undefined}
          initialSessionId={role === "student" ? undefined : sessionParam}
          keepInAddress
        />

        {/* Calendar sync (owner, 11 Dec 2026): set up once, so it sits under the calendar, like the monthly tool. */}
        <CalendarSync family={role === "student"} />

        {/* C2 (R5 Major S1): the monthly sync is a tool used once a month, so it sits under the calendar; above it,
            it pushed today's lessons below the first screen on a phone and at 1280 x 900. */}
        {role === "admin" && (
          <div id={SYNC_ID} className="scroll-mt-20">
            <SessionGenerator
              onSuccess={() => {
                queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
                // C6 (R9-ADMIN Minor H8): lessons made for today show on the admin home's Today at once.
                queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
              }}
            />
          </div>
        )}
      </Page>

      {addSessionDate && role === "admin" && (
        <AddSessionModal
          classId=""
          date={addSessionDate}
          open={!!addSessionDate}
          onClose={() => setAddSessionDate(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
            // C6 (R9-ADMIN Minor H8): a lesson added for today is on the admin home's Today when the admin goes back.
            queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
            setAddSessionDate(null);
          }}
        />
      )}
    </Layout>
  );
};

export default Schedule;
