/**
 * /lesson-packs - the lessons with each one's pack (owner, 10 Dec 2026; TA 48h expiry, 26 Dec 2026): run sheet,
 * teacher's copy and the paper for the start of class.
 *   - A teacher sees their own lessons for the coming week; an admin, and the school laptop's account on the day, see
 *     every class's.
 *   - A teaching assistant sees ONLY today's lessons (from 00:00 on lesson day) and recent lessons still within 48
 *     hours after they ended — never future days ahead and wiped automatically after 48 hours.
 */
import { useMemo, useState } from "react";
import { Clock, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, FOCUS, Page, PageHeader, Section, SkeletonRows, StatusBadge, Surface } from "@/components/aurelia";
import { PackSettings } from "@/components/lessonPack/PackSettings";
import { PrinterPanel } from "@/components/lessonPack/PrinterPanel";
import { TeacherZaloCard } from "@/components/lessonPack/TeacherZaloCard";
import { useAuth } from "@/hooks/useAuth";
import { useTaMaterialAccess } from "@/hooks/useTaMaterialAccess";
import { desktopPrint } from "@/lib/desktop";
import { loadPack, packError, packMissing, readDays } from "@/lib/lessonPack/api";
import { printFullClassPackInBrowser } from "@/lib/lessonPack/printJob";
import type { DayLesson, PackDays } from "@/lib/lessonPack/autopilot";
import { dayLabel, printStateWords, timeRange, type PrintState } from "@/lib/lessonPack/runSheet";
import { taExpiryLabel, taLessonWindow } from "@/lib/taLessonWindow";

export const DAYS_KEY = ["lesson-pack", "days"] as const;
const TONE: Record<PrintState, "neutral" | "success" | "warn" | "danger" | "brass"> = {
  none: "neutral", claimed: "brass", printed: "success", nothing: "neutral", skipped: "neutral", failed: "danger", missed: "danger",
};
const MODE_SAYS: Record<PackDays["settings"]["print_mode"], string> = {
  off: "Printing before lessons is switched off. A lesson's papers can still be printed from its page.",
  ask: "Before each lesson the school laptop asks: Print or Skip. Nothing prints until someone presses Print.",
  auto: "The school laptop prints each lesson's papers by itself.",
};
const plusDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function LessonPacks() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const taAccess = useTaMaterialAccess();
  const isTaOnly = taAccess.isTaOnly;

  const staffDays = useQuery({
    queryKey: DAYS_KEY,
    enabled: !taAccess.checkingStaff && !isTaOnly,
    retry: false,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<PackDays> => {
      const first = await readDays();
      return { ...first, lessons: (await readDays(first.today, plusDays(first.today, 6))).lessons };
    },
  });

  const d = isTaOnly ? taAccess.packDays : staffDays.data;
  const shownLessons: DayLesson[] = useMemo(() => {
    if (isTaOnly) return taAccess.activeLessons;
    return staffDays.data?.lessons ?? [];
  }, [isTaOnly, taAccess.activeLessons, staffDays.data]);

  const byDay = useMemo(() => {
    const m = new Map<string, DayLesson[]>();
    for (const l of shownLessons) m.set(l.date, [...(m.get(l.date) ?? []), l]);
    return [...m.entries()];
  }, [shownLessons]);

  const inApp = !!desktopPrint();
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [printNote, setPrintNote] = useState<{ ok: boolean; text: string } | null>(null);
  const quickPrintAll = async (sessionId: string) => {
    setPrintingId(sessionId); setPrintNote(null);
    try {
      const loaded = await loadPack(sessionId);
      if (!loaded) throw new Error("This lesson pack could not be loaded.");
      const msg = await printFullClassPackInBrowser(loaded);
      setPrintNote({ ok: true, text: msg });
    } catch (e) {
      setPrintNote({ ok: false, text: packError(e) });
    } finally {
      setPrintingId(null);
    }
  };

  const isLoading = taAccess.checkingStaff || (isTaOnly ? taAccess.isLoading : staffDays.isLoading);
  const isError = isTaOnly ? taAccess.isError : staffDays.isError;
  const error = isTaOnly ? taAccess.error : staffDays.error;
  const isFetching = isTaOnly ? taAccess.isFetching : staffDays.isFetching;
  const refetch = isTaOnly ? taAccess.refetch : staffDays.refetch;
  const todayStr = isTaOnly ? taAccess.today : d?.today;

  let list: React.ReactNode;
  if (isLoading) list = <SkeletonRows rows={4} avatar={false} figure={false} label="Loading the lessons" />;
  else if (isError) {
    list = packMissing(error)
      ? <EmptyState kind="processing" title="Lesson packs are not switched on yet" body="This part of the app arrives with the next update. Open the page again in a few minutes." />
      : <ErrorState title="The lessons could not be loaded" body={packError(error)} onRetry={() => void refetch()} retrying={isFetching} />;
  } else if (!byDay.length) {
    list = isTaOnly
      ? (
        <EmptyState
          kind="none"
          title="No active lesson pack right now"
          body="Your lesson pack opens on the morning of your lesson today and stays available for 48 hours after class ends, then is wiped automatically."
        />
      )
      : <EmptyState kind="none" title="No lessons in the next seven days" body="When a lesson is on the timetable, its pack appears here." />;
  } else {
    list = (
      <div className="space-y-8">
        {byDay.map(([date, lessons]) => (
          <Section
            key={date}
            title={`${dayLabel(date)}${date === todayStr ? " · today" : !isTaOnly && date === plusDays(todayStr ?? date, 1) ? " · tomorrow" : ""}`}
            size="md"
          >
            <ul className="divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface">
              {lessons.map((l) => {
                const taWin = isTaOnly || l.ta_window ? taLessonWindow(l, taAccess.nowUtcMs) : null;
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 pr-3">
                    <Link to={`/lesson-pack/${l.id}`} className={`flex min-h-hec-target min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-hec-sunken ${FOCUS}`}>
                      <span className="w-28 shrink-0 text-hec-body tabular-nums text-hec-ink">{timeRange(l.start_time, l.end_time)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-hec-body font-medium text-hec-ink">{l.class_name}</span>
                        {l.teacher_name ? <span className="block text-hec-small text-hec-ink-soft">{l.teacher_name}</span> : null}
                      </span>
                      {isTaOnly && taWin ? (
                        <StatusBadge tone="neutral" icon={Clock} nowrap={false}>
                          {taExpiryLabel(taWin.expiresAtUtcMs, taAccess.nowUtcMs)}
                        </StatusBadge>
                      ) : null}
                      {l.print_state !== "none" || date === todayStr ? (
                        <StatusBadge tone={TONE[l.print_state] ?? "neutral"} nowrap={false}>{printStateWords(l.print_state, l.print_detail)}</StatusBadge>
                      ) : null}
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-hec-target shrink-0"
                      disabled={printingId !== null}
                      onClick={() => void quickPrintAll(l.id)}
                    >
                      {printingId === l.id ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Printer aria-hidden="true" className="h-4 w-4" />}
                      Print all
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Section>
        ))}
      </div>
    );
  }

  return (
    <Layout>
      <Page variant="workspace">
        <PageHeader
          title="Lesson packs"
          description={
            isTaOnly
              ? "Today's lesson pack and materials — available on the day of class and wiped automatically 48 hours after the lesson ends."
              : "For each lesson: its run sheet, the teacher's copy, and last lesson's quiz on paper for the start of class."
          }
        />
        <div className="space-y-10">
          {d ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Surface padding="sm" className="space-y-2">
                <p className="text-hec-body font-medium text-hec-ink">Paper before each lesson</p>
                <p className="text-hec-small text-hec-ink-soft">
                  {MODE_SAYS[d.settings.print_mode]}{d.settings.print_mode !== "off" ? ` The papers come out ${d.settings.print_minutes_before} minutes before the lesson.` : ""}
                </p>
                {inApp ? (
                  <p className="text-hec-small text-hec-ink-soft">
                    {d.admin || d.prints_for_all
                      ? "This laptop prints for every class while this account stays signed in here."
                      : "This account prints for its own classes only. For one laptop to print every class's papers, an admin switches on \"Prints for every class\" for the account that stays signed in on it."}
                  </p>
                ) : (
                  <p className="text-hec-small text-hec-ink-soft">Printing happens on the school laptop, in the HEC Classroom app. This browser cannot print by itself.</p>
                )}
              </Surface>
              {inApp ? <PrinterPanel twoSided={d.settings.two_sided} /> : null}
              {role === "teacher" || role === "admin" ? <TeacherZaloCard eveningTime={d.settings.evening_time} isTaOnly={isTaOnly} /> : null}
            </div>
          ) : null}
          {printNote ? <p role="status" className={printNote.ok ? "text-hec-small text-hec-ink" : "text-hec-small text-hec-danger"}>{printNote.text}</p> : null}
          {list}
          {role === "admin" ? <PackSettings onChanged={() => void qc.invalidateQueries({ queryKey: DAYS_KEY })} /> : null}
        </div>
      </Page>
    </Layout>
  );
}
