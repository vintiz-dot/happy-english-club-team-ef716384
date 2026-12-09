/**
 * LiveEngagementHUD — real-time class engagement telemetry.
 *
 * Subscribes to today's point_transactions and attendance over Supabase
 * Realtime and renders a low-latency HUD: per-student engagement chips
 * colored by recency (who hasn't participated lately), today's point
 * totals, attendance state, and an engagement-balance meter. Every chip
 * opens the StudentActionPopover for zero-reload micro-actions.
 *
 * C6 (R9-TEACHER N6): only children marked Present or Late are "here" (an Excused child is not in the room, so is
 * neither counted nor listed as quiet), and between lessons (no lesson of this class on now) the panel is still:
 * "No lesson running", no live dot, no meter.
 *
 * C7 (R10 N5, N6): the chips follow the same rule (liveChip.ts): between lessons no chip judges engagement (neutral,
 * no dot, the day's points in words), and Absent and Excused wear the register's own look and word, never struck
 * through. "Today" and "now" are the school's clock (todayKey, as Next lessons on the same page), not UTC's date
 * and the device's time.
 *
 * C8 (R11 N6): recency counts only points given in the lesson running now (pointsByChild), so a class's second lesson
 * of the day is not judged by the first lesson's points. The words still say the day's points.
 *
 * C10 (R13 N1, N6): one rule for who is judged, the meter's (`isHere`, now in liveChip.ts): a child not marked Present
 * or Late is never amber. Amber is relative to the class (`quietIds`: at most a third of the children here), so it
 * singles someone out; while a lesson runs the chips are in order of need (`chipOrder`), the sentence gives the counts
 * (`engagementSentence`), a key under the chips says what dot, ring and amber mean, and the meter has its own data
 * colour (`hec-chart-1` on `hec-chart-track`), not Absent's red.
 *
 * C11 (R14 N4): one window. A chip is green for a point in the last QUIET_MINUTES, the window the sentence counts as
 * "engaged", so the green chips are the sentence's figure, and the key says what green means. A child not marked yet
 * wears the register's word "Not marked" on the chip (with the register's dashed circle), as Absent and Excused wear
 * theirs, so that group is visible and not told apart by a border's shade alone. Each " · " part of the sentence after
 * the first stays on one line. The small-class rule (one or two children here) is liveChip's `quietIds`.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StudentActionPopover } from "@/components/shared/StudentActionPopover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { ChevronDown, CircleDashed, CircleMinus, X } from "lucide-react";
import { ErrorState, FOCUS, SkeletonCard, Surface } from "@/components/aurelia";
import { dayjs, todayKey } from "@/lib/date";
import { useAuth } from "@/hooks/useAuth";
import { noteTodaySession } from "@/lib/pointsHelper";
import { gotNoAnswer, waitSignal } from "@/lib/classroomOutboxLive";
import { keepDeviceCopy, readDeviceCopy } from "@/lib/deviceCopy";
import { NOT_MARKED, QUIET_MINUTES, chipOrder, engagementParts, isHere, liveChip, pointsByChild, quietIds } from "./liveChip";

interface Props {
  classId: string;
  canManagePoints?: boolean;
  onViewHistory?: (studentId: string, studentName: string) => void;
}

interface HudStudent {
  id: string;
  name: string;
  pointsToday: number;
  lastActivityAt: string | null;
  attendance: string | null;
}

// The attendance subscription is school-wide (its payload does not say which class a
// session belongs to without another query), so its refreshes are coalesced: at most
// one per ATTENDANCE_COALESCE_MS, however many marks arrive.
const ATTENDANCE_COALESCE_MS = 2_000;

function minutesSince(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}

export function LiveEngagementHUD({ classId, canManagePoints = true, onViewHistory }: Props) {
  const queryClient = useQueryClient();
  const [, forceTick] = useState(0);
  // Phones only: the chips are folded until asked for (from sm they always show).
  const [showChips, setShowChips] = useState(false);
  const level = useMotionLevel();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Set while the strip shows this device's copy because the server did not answer (src/lib/deviceCopy.ts).
  const [fromDeviceAt, setFromDeviceAt] = useState<number | null>(null);

  // Recency colors need a clock even without new events.
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const { data: hud, isLoading, isError, refetch, isFetching } = useQuery<{ students: HudStudent[]; running: boolean; lessonStartMs: number | null }>({
    queryKey: ["live-hud", classId],
    enabled: !!classId,
    refetchInterval: 60_000, // realtime handles the fast path; this is the safety net
    queryFn: async () => {
      // The school's day (was the UTC date: a different day before 07:00 in Hanoi), as Next lessons reads it.
      const today = todayKey();
      // The last good read is kept on this device for today; with no answer at all from the server (a frozen
      // server, not a refusal) the strip shows it, with a note, and its chips still open the popover, whose
      // taps are kept on this device until the server answers (src/lib/classroomOutbox.ts).
      const copyName = `hud:${classId}`;
      try {
        const read = await readHud(today);
        keepDeviceCopy(copyName, userId, today, read);
        setFromDeviceAt(null);
        return read;
      } catch (e) {
        const copy = gotNoAnswer(e) ? readDeviceCopy<{ students: HudStudent[]; running: boolean; lessonStartMs: number | null }>(copyName, userId, today) : null;
        if (!copy) throw e;
        setFromDeviceAt(copy.at);
        return copy.data;
      }
    },
  });
  async function readHud(today: string): Promise<{ students: HudStudent[]; running: boolean; lessonStartMs: number | null }> {
      // Each read waits at most 10 s (a frozen server otherwise holds the strip on "Loading" for minutes).
      const signal = waitSignal(10_000);

      // `as any`: keeps tsc from exploding on deeply-instantiated builder
      // types inside Promise.all (same pattern as useVocabularyStore).
      // enrollments has no `status` column — "currently enrolled" means
      // end_date is null or still in the future.
      // A failed read throws (round 2, as R2 ruling M5 for the grid): the chips open the
      // points popover, so a failed attendance read must never show an Absent child as present.
      const [
        { data: enrollRows, error: enrollError },
        { data: txns, error: txnsError },
        { data: todaySessions, error: sessionError },
      ] = (await Promise.all([
        (supabase as any)
          .from("enrollments")
          .select("students(id, full_name)")
          .eq("class_id", classId)
          .or(`end_date.is.null,end_date.gte.${today}`)
          .abortSignal(signal),
        (supabase as any)
          .from("point_transactions")
          .select("student_id, points, created_at")
          .eq("class_id", classId)
          .eq("date", today)
          .abortSignal(signal),
        // Every lesson of the class today (R2 N8): with two lessons in a day the old `maybeSingle()`
        // failed (PGRST116) and no attendance was read, so an Absent child's chip opened the points
        // popover as if present. Same table and filters; the rows are listed instead of one demanded.
        (supabase as any)
          .from("sessions")
          .select("id, start_time, end_time")
          .eq("class_id", classId)
          .eq("date", today)
          .order("start_time")
          .abortSignal(signal),
      ])) as Array<{ data: any; error: any }>;
      if (enrollError) throw enrollError;
      if (txnsError) throw txnsError;
      if (sessionError) throw sessionError;

      // Today's lesson: the one running now; else the latest that has started; else the first of the day.
      // On the school's clock, as the lesson times are stored (was the device's own time zone).
      const nowTime = dayjs().tz().format("HH:mm:ss");
      const lessons = (todaySessions || []) as Array<{ id: string; start_time: string | null; end_time: string | null }>;
      const running = lessons.find((l) => !!l.start_time && !!l.end_time && l.start_time <= nowTime && nowTime <= l.end_time);
      const started = lessons.filter((l) => !!l.start_time && l.start_time <= nowTime);
      const session = running ?? started[started.length - 1] ?? lessons[0] ?? null;
      // For the popover, should it first open while the server gives no answer (pointsHelper.readTodaySession).
      noteTodaySession(classId, session?.id);

      let attendanceMap = new Map<string, string>();
      if (session?.id) {
        const { data: att, error: attError } = await supabase
          .from("attendance")
          .select("student_id, status")
          .eq("session_id", session.id)
          .abortSignal(signal);
        if (attError) throw attError;
        attendanceMap = new Map((att || []).map((a: any) => [a.student_id, a.status]));
      }

      // The day's points for the words; recency only from points given in the lesson running now (R11 N6): during a
      // class's second lesson of the day, the first lesson's points no longer make its takers "quiet" while a child
      // with no point all day looks fine. The running lesson's start is read on the school's clock, as the times are stored.
      const lessonStartMs = running?.start_time ? dayjs.tz(`${today} ${running.start_time}`).valueOf() : null;
      const byStudent = pointsByChild(txns || [], lessonStartMs);

      const students: HudStudent[] = (enrollRows || [])
        .map((r: any) => r.students)
        .filter(Boolean)
        .map((s: any) => ({
          id: s.id,
          name: s.full_name,
          pointsToday: byStudent.get(s.id)?.points ?? 0,
          lastActivityAt: byStudent.get(s.id)?.last ?? null,
          attendance: attendanceMap.get(s.id) ?? null,
        }))
        .sort((a: HudStudent, b: HudStudent) => a.name.localeCompare(b.name));
      // The running lesson's start goes with the answer (same value as above; no new read), so each chip knows how long
      // the lesson has run (R12 N1).
      return { students, running: !!running, lessonStartMs: Number.isFinite(lessonStartMs) ? lessonStartMs : null };
  }
  const students = hud?.students ?? [];
  const running = hud?.running ?? false;
  // How long the lesson running now has run (the 30 s clock above re-reads it): a child with no point yet has gone without
  // one this long (minutesWaited, R12 N1), judged against the class (quietIds, R13 N6). Null between lessons.
  const lessonStartMs = hud?.lessonStartMs ?? null;
  const minutesIntoLesson = running && lessonStartMs !== null ? Math.floor((Date.now() - lessonStartMs) / 60000) : null;

  // Realtime: any point/attendance event in this class refreshes the HUD.
  const attendanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!classId) return;
    const refresh = () => queryClient.invalidateQueries({ queryKey: ["live-hud", classId] });
    // first event starts a window; later events in it ride on the same refresh
    const refreshSoon = () => {
      if (attendanceTimer.current) return;
      attendanceTimer.current = setTimeout(() => {
        attendanceTimer.current = null;
        refresh();
      }, ATTENDANCE_COALESCE_MS);
    };
    const channel = supabase
      .channel(`hud-${classId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "point_transactions", filter: `class_id=eq.${classId}` },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance" },
        refreshSoon,
      )
      .subscribe();
    return () => {
      if (attendanceTimer.current) clearTimeout(attendanceTimer.current);
      attendanceTimer.current = null;
      supabase.removeChannel(channel);
    };
  }, [classId, queryClient]);

  // Each child as the rules read them now (the 30 s clock above re-renders, so "minutes since" stays current; a memo on
  // the rows alone kept the meter's figure from moving between reads). Present and Late only are counted and judged
  // (R13 N1: isHere, one rule for the meter and the chips): Absent and Excused are not in the room, and a child not
  // marked yet is neither counted nor ever amber.
  const children = students.map((s) => ({ ...s, minutesSinceLast: minutesSince(s.lastActivityAt) }));
  const here = children.filter((s) => isHere(s.attendance));
  const engagedCount = here.filter((s) => s.minutesSinceLast !== null && s.minutesSinceLast <= QUIET_MINUTES).length;
  const notYetCount = here.filter((s) => s.minutesSinceLast === null).length;
  const unmarkedCount = children.filter((s) => !isHere(s.attendance) && !/^(absent|excused)$/i.test(s.attendance ?? "")).length;
  const balance = here.length ? engagedCount / here.length : 0;
  // R13 N6: amber for the few the class has moved on without (at most a third of the children here), and the chips in
  // order of need while a lesson runs (name order between lessons).
  const quiet = quietIds(children, running, minutesIntoLesson);
  const ordered = chipOrder(children, running, minutesIntoLesson);

  if (isLoading) return <SkeletonCard lines={1} label="Loading live engagement" />;
  if (isError) {
    return (
      <ErrorState
        title="Live engagement could not be loaded"
        body="Nothing was changed. Points and attendance are not affected."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }
  if (!students.length) return null;

  // Round 2 (R1 m6): one sentence and one list. The badges ("N active / N quiet") and
  // the line naming every quiet child again are gone; each chip says its own state in
  // words for a screen reader, and the chips fold away behind one button (every width since
  // round 3) so the lesson's tabs are not pushed off the first screen.
  return (
    <Surface as="section" padding="sm" aria-labelledby={`hud-title-${classId}`} className="space-y-3">
      {fromDeviceAt !== null && (
        <p role="status" className="rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint px-3 py-2 text-hec-small text-hec-ink">
          The server is not answering. This is the class as this device read it at {dayjs(fromDeviceAt).format("HH:mm")}.
          What you give or mark is saved on this device and sent by itself when the server answers.
        </p>
      )}
      {/* Round 3 (R2 N9 and the class page's hierarchy): one heading row with the toggle at its end, then
          the sentence with its meter right under it. The chips fold at every width, so below the page header
          the lesson's tabs come first and the HUD is its one sentence until asked for. */}
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id={`hud-title-${classId}`} className="flex items-center gap-2 font-sans text-hec-h3 font-semibold text-hec-ink">
            <span className={cn("inline-flex h-2.5 w-2.5 shrink-0 rounded-full", running ? "bg-hec-leaf" : "bg-hec-ink-faint")} aria-hidden />
            Live engagement
          </h2>
          <button
            type="button"
            aria-expanded={showChips}
            aria-controls={`hud-chips-${classId}`}
            onClick={() => setShowChips((open) => !open)}
            className={cn(
              "inline-flex min-h-hec-target items-center gap-1 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink",
              FOCUS,
            )}
          >
            {showChips ? "Hide the children" : `Show the children (${students.length})`}
            <ChevronDown aria-hidden="true" className={cn("h-4 w-4 transition-transform duration-hec-tab ease-hec", showChips && "rotate-180")} />
          </button>
        </div>
        {running ? (
          <>
            {/* The meter in words: colour is never the only carrier of the figure. R13 N6: with the counts a teacher acts
                on (no point yet this lesson, not marked yet). R14 N4: each count after the first kept whole with its
                " · " ("· 10" / "not marked yet" broke at 390); the first may wrap, it is the long one. */}
            <p className="text-pretty text-hec-small tabular-nums text-hec-ink-soft">
              {engagementParts({ here: here.length, engaged: engagedCount, notYet: notYetCount, unmarked: unmarkedCount }).map((part, i) => (
                <span key={i}>
                  {i > 0 ? " " : null}
                  <span className={i > 0 ? "whitespace-nowrap" : undefined}>{i > 0 ? `· ${part}` : part}</span>
                </span>
              ))}
            </p>
            {/* Engagement balance meter. R13 N6: one data colour of its own (the chart tokens), not a verdict: it was
                danger red below 40 %, the red Absent wears two rows below. The figure is in the sentence above. */}
            <div className="h-2 rounded-full bg-hec-chart-track overflow-hidden" aria-hidden="true">
              {/* the meter grows with a transform, not a width (budget B4); instant at motion level "off" */}
              <motion.div
                initial={false}
                animate={{ scaleX: Math.round(balance * 100) / 100 }}
                transition={level === "off" ? { duration: 0 } : { duration: dur.page, ease }}
                className="h-full w-full origin-left rounded-full bg-hec-chart-1"
              />
            </div>
          </>
        ) : (
          // Between lessons: a still line, no meter and no live dot (a figure with no lesson behind it is not shown).
          <p className="text-hec-small text-hec-ink-soft">No lesson running. Engagement shows here while a lesson of this class is on.</p>
        )}
      </div>
      <div className={cn("space-y-3", !showChips && "hidden")}>
        {/* R13 N6: while a lesson runs, in order of need (the longest without a point first, then not marked yet, then
            Absent and Excused); between lessons, by name. */}
        <div id={`hud-chips-${classId}`} className="flex flex-wrap gap-2" data-chip-order={running ? "need" : "name"}>
          {ordered.map((s) => {
            // Its look and words (liveChip.ts): engagement only while a lesson runs, only for a child marked here, amber
            // only for the class's quiet few (quietIds); Absent and Excused as the register draws them.
            const { tone, mark, hint, dot, notYet } = liveChip({
              attendance: s.attendance,
              minutesSinceLast: s.minutesSinceLast,
              pointsToday: s.pointsToday,
              running,
              minutesIntoLesson,
              quiet: quiet.has(s.id),
            });
            const MarkIcon = mark === "Absent" ? X : mark === "Excused" ? CircleMinus : CircleDashed;
            // the hint is a tooltip (hover, keyboard focus, and a tap on touch screens),
            // not a title= that only a mouse could ever show
            const chip = (
              <button
                className={cn(
                      "flex min-h-hec-target items-center gap-2 rounded-hec-md border px-3 py-1 text-left text-hec-small font-medium transition-colors duration-hec-press ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                      tone === "hot" && "border-hec-leaf/30 bg-hec-leaf-tint text-hec-ink hover:border-hec-leaf",
                      tone === "warm" && "border-hec-line-strong bg-hec-surface text-hec-ink hover:bg-hec-sunken",
                      tone === "cold" && "border-hec-warn/30 bg-hec-warn-tint text-hec-ink hover:border-hec-warn",
                      // A solid edge: a dashed one read as an empty, disabled input (R2 craft). Between lessons every
                      // chip that is not Absent or Excused looks like this: no judgement without a lesson (R10 N5).
                      (tone === "none" || tone === "still") && "border-hec-line bg-hec-surface text-hec-ink hover:bg-hec-sunken",
                      // The register's own looks (MarkChip), never struck through (R10 N6); the name stays in ink.
                      tone === "absent" && "border-hec-danger/30 bg-hec-danger-tint text-hec-ink hover:border-hec-danger",
                      tone === "excused" && "border-hec-line bg-hec-sunken text-hec-ink hover:border-hec-line-strong",
                    )}
              >
                {/* A filled dot: took part in this lesson (leaf within QUIET_MINUTES, the sentence's window, R14 N4; amber
                    for the class's quiet few, else soft). A ring: no point yet in this lesson (R12 N1), amber only for the
                    quiet few (R13 N6), soft otherwise, and always soft for a child not marked yet (R13 N1). Shape, not
                    only shade. */}
                {dot && (
                  <span
                    aria-hidden="true"
                    data-chip-dot={notYet ? "ring" : "filled"}
                    className={cn(
                          "h-2 w-2 rounded-full shrink-0",
                          notYet
                            ? cn("border-2 bg-transparent", tone === "cold" ? "border-hec-warn" : "border-hec-ink-soft")
                            : tone === "hot" ? "bg-hec-leaf" : tone === "cold" ? "bg-hec-warn" : "bg-hec-ink-soft",
                        )}
                  />
                )}
                <span className="min-w-0 whitespace-normal break-words hyphens-none">{s.name}</span>
                {/* The chip's state in words, not colour alone: the register's word with its icon, else said to a screen reader.
                    "Not marked" (R14 N4) is seen; a screen reader hears its fuller words (hint) instead, once. */}
                {mark ? (
                  <span
                    aria-hidden={mark === NOT_MARKED ? true : undefined}
                    data-chip-mark={mark}
                    className={cn("inline-flex shrink-0 items-center gap-1 text-hec-caption font-medium", mark === "Absent" ? "text-hec-danger" : "text-hec-ink-soft")}
                  >
                    <MarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {mark}
                  </span>
                ) : null}
                {(!mark || mark === NOT_MARKED) && <span className="sr-only">{`, ${hint}`}</span>}
                {s.pointsToday !== 0 && (
                  <span className={cn("font-semibold tabular-nums", s.pointsToday > 0 ? "text-hec-leaf" : "text-hec-danger")}>
                    {s.pointsToday > 0 ? `+${s.pointsToday}` : s.pointsToday}
                  </span>
                )}
              </button>
            );
            return (
              <Tooltip key={s.id}>
                <StudentActionPopover
                  studentId={s.id}
                  studentName={s.name}
                  classId={classId}
                  canManagePoints={canManagePoints}
                  onViewHistory={() => onViewHistory?.(s.id, s.name)}
                >
                  <TooltipTrigger asChild>{chip}</TooltipTrigger>
                </StudentActionPopover>
                <TooltipContent side="top">{hint}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
        {/* R13 N6: what the marks on a chip mean, said once under them while a lesson runs (the words were in a tooltip
            and for screen readers only). Its swatches are the chips' own. */}
        {running && (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-hec-caption text-hec-ink-soft" data-hud-key="">
            {/* R14 N4: green is the sentence's "engaged", said here. Each swatch carries its chip's dot, so it reads in
                the dark theme too (the tint alone was a dark block there). */}
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-flex h-3 w-4 shrink-0 items-center justify-center rounded-hec-sm border border-hec-leaf/30 bg-hec-leaf-tint">
                <span className="h-1.5 w-1.5 rounded-full bg-hec-leaf" />
              </span>
              {`Green: took part in the last ${QUIET_MINUTES} minutes`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-hec-ink-soft" />
              Took part this lesson
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full border-2 border-hec-ink-soft" />
              No point yet
            </span>
            <span className="inline-flex items-start gap-1.5">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-3 w-4 shrink-0 items-center justify-center rounded-hec-sm border border-hec-warn/30 bg-hec-warn-tint">
                <span className="h-1.5 w-1.5 rounded-full bg-hec-warn" />
              </span>
              <span className="text-pretty">{`Amber: no point for over ${QUIET_MINUTES} minutes, while most of the class has had one more recently`}</span>
            </span>
            <span>+N: points today</span>
          </p>
        )}
      </div>
    </Surface>
  );
}
