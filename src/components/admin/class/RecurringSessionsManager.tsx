import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { EmptyState, ErrorState, RowItem, RowList, Section, SkeletonRows, Table, Tbody, Td, Th, Thead, Tr } from "@/components/aurelia";
import { useIsPhone } from "./useIsPhone";
import { toast } from "sonner";
import { dayjs } from "@/lib/date";
import { durationMinutes, formatMinutes } from "@/lib/sessionDuration";
import { fallbackLengthFromSlots, parseWeeklySlots } from "@/lib/classSchedule";
import {
  indexScheduleVersions,
  pendingVersions,
  versionEndsOn,
  type ScheduleVersion,
} from "@/lib/scheduleHistory";

interface RecurringSessionsManagerProps {
  classId: string;
}

/** The slots are raw JSON, so a half-typed time must not render as NaN. */
const slotDuration = (slot: any): number | null =>
  durationMinutes(slot?.startTime, slot?.endTime) || null;

export default function RecurringSessionsManager({ classId }: RecurringSessionsManagerProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  // Today, captured once per render rather than read at each comparison, so
  // a long-lived page does not start disagreeing with itself across midnight.
  const [today] = useState(() => dayjs().format("YYYY-MM-DD"));
  /**
   * When the edits being made should start applying.
   *
   * Defaults to today, which reproduces the old behaviour exactly: the
   * change takes effect now. Setting it forward is the feature - the class
   * keeps running its current pattern until that date, and only then moves.
   *
   * It is deliberately NOT possible to set this to a past date. Backdating
   * a timetable would re-describe lessons that have already been taught and
   * paid, which is the thing schedule history exists to prevent.
   */
  const [effectiveFrom, setEffectiveFrom] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [changeNote, setChangeNote] = useState("");
  const [newSession, setNewSession] = useState({
    dayOfWeek: "",
    startTime: "",
    endTime: "",
    teacherId: "",
  });
  const queryClient = useQueryClient();

  const { data: classData, isLoading: classLoading, isError: classError, refetch: refetchClass, isFetching: classFetching } = useQuery({
    queryKey: ["class-recurring", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*, teachers(id, full_name)")
        .eq("id", classId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: teachers } = useQuery({
    queryKey: ["active-teachers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const { data: versions, isError: versionsError } = useQuery({
    queryKey: ["class-schedule-versions", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("class_schedule_versions")
        .select("id, class_id, effective_from, weekly_slots, default_session_length_minutes, note, created_at")
        .eq("class_id", classId)
        .order("effective_from", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ScheduleVersion[];
    },
  });

  const sortedVersions = (indexScheduleVersions(versions).get(classId) ?? []);
  const upcoming = pendingVersions(sortedVersions, today);
  const past = sortedVersions.filter((v) => v.effective_from <= today);

  const scheduleTemplate = classData?.schedule_template as any;
  const weeklySlots = scheduleTemplate?.weeklySlots || [];

  const updateTemplateMutation = useMutation({
    mutationFn: async (newSlots: any[]) => {
      // These slots ARE the schedule a session's length is judged against, so
      // different days may legitimately run different lengths. The per-class
      // column is only the fallback for a one-off on a day the class does not
      // normally run — kept in step here so it is never silently stale.
      const fallbackLength = fallbackLengthFromSlots(parseWeeklySlots({ weeklySlots: newSlots }));

      // 1. Record the change as a version. Upsert on (class_id,
      //    effective_from): editing several slots for the same start date is
      //    one timetable change, not one per slot, and the unique constraint
      //    says so.
      const { error: versionError } = await supabase
        .from("class_schedule_versions")
        .upsert(
          {
            class_id: classId,
            effective_from: effectiveFrom,
            weekly_slots: newSlots,
            default_session_length_minutes: fallbackLength ?? null,
            note: changeNote.trim() || null,
          },
          { onConflict: "class_id,effective_from" },
        );
      if (versionError) throw versionError;

      // 2. classes.schedule_template mirrors the version in force NOW, and
      //    about twenty screens read it to answer "when does this class
      //    meet?". A change dated in the future must not move it yet, or
      //    the catalogue would advertise a timetable the class is not on.
      //    is_teacher_of_class reads class_slots_on rather than this column
      //    precisely so access still flips on the right date by itself.
      if (effectiveFrom <= today) {
        const { error } = await supabase
          .from("classes")
          .update({
            schedule_template: { weeklySlots: newSlots },
            ...(fallbackLength ? { default_session_length_minutes: fallbackLength } : {}),
          })
          .eq("id", classId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(
        effectiveFrom <= today
          ? "Recurring sessions updated"
          : `Saved — this takes effect on ${dayjs(effectiveFrom).format("D MMM YYYY")}`,
      );
      queryClient.invalidateQueries({ queryKey: ["class-recurring", classId] });
      queryClient.invalidateQueries({ queryKey: ["class-schedule-versions", classId] });
      setEditingIndex(null);
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to update recurring sessions");
    },
  });

  const handleAddSession = () => {
    if (!newSession.dayOfWeek || !newSession.startTime || !newSession.endTime) {
      toast.error("Please fill in all fields");
      return;
    }

    const updatedSlots = [
      ...weeklySlots,
      {
        dayOfWeek: parseInt(newSession.dayOfWeek),
        startTime: newSession.startTime,
        endTime: newSession.endTime,
        teacherId: newSession.teacherId || classData?.default_teacher_id || null,
      },
    ];

    updateTemplateMutation.mutate(updatedSlots);
    setNewSession({ dayOfWeek: "", startTime: "", endTime: "", teacherId: "" });
  };

  const handleDeleteSession = (index: number) => {
    const updatedSlots = weeklySlots.filter((_: any, i: number) => i !== index);
    updateTemplateMutation.mutate(updatedSlots);
  };

  const handleSaveEdit = (index: number, updatedSlot: any) => {
    const updatedSlots = [...weeklySlots];
    updatedSlots[index] = updatedSlot;
    updateTemplateMutation.mutate(updatedSlots);
  };

  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const phone = useIsPhone();
  /**
   * The slot waiting for the person's confirmation to be removed, captured as
   * the row showed it when Remove was pressed (R1 minor 16). Its place in the
   * list is found again at confirm time by its own day, times and teacher, so a
   * refetch in between cannot make it remove another slot. The dialog stays
   * open with "Removing..." until the save answers, and a failure is said in it.
   */
  const [removing, setRemoving] = useState<any | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const sameSlot = (a: any, b: any) =>
    !!a && !!b &&
    a.dayOfWeek === b.dayOfWeek &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    (a.teacherId ?? null) === (b.teacherId ?? null);
  const closeRemove = () => {
    setRemoving(null);
    setRemoveError(null);
  };
  const confirmRemove = () => {
    if (!removing) return;
    const index = weeklySlots.findIndex((s: any) => sameSlot(s, removing));
    if (index === -1) {
      setRemoveError("This slot is no longer in the timetable as shown (it was changed meanwhile). Nothing was removed.");
      return;
    }
    setRemoveError(null);
    const updatedSlots = weeklySlots.filter((_: any, i: number) => i !== index);
    // The same write as handleDeleteSession(index), with the dialog told how it ended.
    updateTemplateMutation.mutate(updatedSlots, {
      onSuccess: () => closeRemove(),
      onError: (error: any) => setRemoveError(error?.message || "The slot could not be removed. Nothing was changed."),
    });
  };
  const slotWords = (slot: any) => `${dayNames[slot?.dayOfWeek] ?? "Day"} ${slot?.startTime ?? ""} to ${slot?.endTime ?? ""}`;
  const teacherName = (slot: any) =>
    slot.teacherId && teachers ? teachers.find((t) => t.id === slot.teacherId)?.full_name || "Default" : "Default teacher";
  const FIELD = "min-h-hec-target";

  if (classLoading) {
    return <SkeletonRows rows={4} avatar={false} figure={false} label="Loading the weekly timetable" />;
  }

  if (classError || !classData) {
    return (
      <ErrorState
        title="The weekly timetable could not be loaded"
        body="This is not an empty timetable: the slots did not arrive, so nothing is shown to change. Nothing was changed."
        onRetry={() => { void refetchClass(); }}
        retrying={classFetching}
      />
    );
  }

  const effectSentence =
    effectiveFrom <= today ? (
      <>
        Applies straight away. Lessons already taught keep the schedule they ran on —
        nothing in the past is rewritten.
      </>
    ) : (
      <>
        The class keeps its current pattern until{" "}
        <strong className="text-hec-ink">
          {dayjs(effectiveFrom).format("D MMM YYYY")}
        </strong>
        , then moves. Sessions before that date are left alone.
      </>
    );

  /** The edit controls of one slot: each change is saved as it is made, exactly as before. */
  const editFields = (slot: any, index: number) => (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-2">
        <Label htmlFor={`slot-day-${index}`}>Day of week</Label>
        <Select
          value={slot.dayOfWeek.toString()}
          onValueChange={(v) => {
            const updated = { ...slot, dayOfWeek: parseInt(v) };
            handleSaveEdit(index, updated);
          }}
        >
          <SelectTrigger id={`slot-day-${index}`} aria-label="Day of Week" className={FIELD}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dayNames.map((day, i) => (
              <SelectItem key={i} value={i.toString()}>
                {day}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`slot-start-${index}`}>Start time</Label>
        <Input
          id={`slot-start-${index}`}
          type="time"
          aria-label="Start Time"
          className={`${FIELD} tabular-nums`}
          value={slot.startTime}
          onChange={(e) => {
            const updated = { ...slot, startTime: e.target.value };
            handleSaveEdit(index, updated);
          }}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`slot-end-${index}`}>End time</Label>
        <Input
          id={`slot-end-${index}`}
          type="time"
          aria-label="End Time"
          className={`${FIELD} tabular-nums`}
          value={slot.endTime}
          onChange={(e) => {
            const updated = { ...slot, endTime: e.target.value };
            handleSaveEdit(index, updated);
          }}
        />
      </div>
    </div>
  );

  const slotActions = (slot: any, index: number) =>
    editingIndex === index ? (
      <Button variant="outline" className={FIELD} onClick={() => setEditingIndex(null)}>
        Done editing
      </Button>
    ) : (
      <>
        <Button variant="outline" className={FIELD} onClick={() => setEditingIndex(index)} aria-label={`Edit ${slotWords(slot)}`}>
          Edit
        </Button>
        <Button
          variant="outline"
          className={`${FIELD} text-hec-danger`}
          onClick={() => {
            setRemoveError(null);
            setRemoving({ ...slot });
          }}
          aria-label={`Remove ${slotWords(slot)}`}
        >
          Remove
        </Button>
      </>
    );

  /*
   * The length this day runs. Shown because it is what a session on this day is
   * checked and paid against, and because two days of the same class differing
   * is normal and used to look like a bug.
   */
  const lengthCell = (slot: any) => (slotDuration(slot) ? formatMinutes(slotDuration(slot) as number) : "");

  return (
    <div className="space-y-8">
      {/* When the edits below start applying. Previous schedules are kept
          as history rather than overwritten, so lessons already taught
          keep being judged against the timetable they actually ran on. */}
      <Section
        title="When changes start"
        description="Every change below, adding, editing or removing a slot, applies from this date."
        size="md"
        divided={false}
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="effective-from">Changes take effect from</Label>
              <Input
                id="effective-from"
                type="date"
                value={effectiveFrom}
                min={today}
                onChange={(e) => setEffectiveFrom(e.target.value || today)}
                className={`${FIELD} tabular-nums`}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="change-note">
                Why <span className="font-normal text-hec-ink-soft">(optional)</span>
              </Label>
              <Input
                id="change-note"
                placeholder="Moves to Tuesday for the new term"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                className={FIELD}
              />
            </div>
          </div>
          <p className="text-hec-small text-hec-ink-soft">
            {effectSentence}
            {" "}You cannot set a date in the past: that would re-describe lessons that have
            already happened and been paid.
          </p>
        </div>
      </Section>

      {upcoming.length > 0 && (
        <Section title={`Scheduled change${upcoming.length === 1 ? "" : "s"}`} size="md">
          <ul className="divide-y divide-hec-line">
            {upcoming.map((v) => {
              const count = Array.isArray(v.weekly_slots) ? v.weekly_slots.length : 0;
              return (
                <li key={v.effective_from} className="py-3 text-hec-small text-hec-ink-soft first:pt-0">
                  <strong className="tabular-nums text-hec-ink">
                    {dayjs(v.effective_from).format("D MMM YYYY")}
                  </strong>
                  {" — "}
                  {count} slot{count === 1 ? "" : "s"}
                  {v.note ? ` · ${v.note}` : ""}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-hec-small text-hec-ink-soft">
            Not showing below yet — the list underneath is the timetable running today.
          </p>
        </Section>
      )}

      <Section title="Weekly slots" description="The timetable running today.">
        {weeklySlots.length === 0 ? (
          <EmptyState kind="none" title="No recurring sessions configured" body="Add a slot below to set this class's weekly timetable." />
        ) : phone ? (
          <RowList aria-label="Weekly slots">
            {weeklySlots.map((slot: any, index: number) => (
              <RowItem
                key={index}
                title={dayNames[slot.dayOfWeek]}
                selected={editingIndex === index}
                fields={
                  editingIndex === index
                    ? undefined
                    : [
                        // A time range with an en dash, as the Schedule writes it (C7, R10-ADMIN consistency).
                        { label: "Time", value: `${slot.startTime}–${slot.endTime}`, numeric: true },
                        { label: "Length", value: lengthCell(slot), numeric: true },
                        { label: "Teacher", value: teacherName(slot) },
                      ]
                }
                actions={
                  <>
                    {editingIndex === index ? <div className="w-full">{editFields(slot, index)}</div> : null}
                    {slotActions(slot, index)}
                  </>
                }
              />
            ))}
          </RowList>
        ) : (
          <Table caption="The class's weekly slots">
            <Thead>
              <tr>
                <Th>Day</Th>
                <Th>Time</Th>
                <Th>Length</Th>
                <Th>Teacher</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </tr>
            </Thead>
            <Tbody>
              {weeklySlots.map((slot: any, index: number) =>
                editingIndex === index ? (
                  <Tr key={index} selected>
                    <Td colSpan={4}>{editFields(slot, index)}</Td>
                    <Td>
                      <div className="flex justify-end gap-2">{slotActions(slot, index)}</div>
                    </Td>
                  </Tr>
                ) : (
                  <Tr key={index}>
                    <Td>
                      <span className="font-medium text-hec-ink">{dayNames[slot.dayOfWeek]}</span>
                    </Td>
                    <Td className="tabular-nums">
                      {slot.startTime}–{slot.endTime}
                    </Td>
                    <Td className="tabular-nums">{lengthCell(slot)}</Td>
                    <Td className="whitespace-normal break-words">{teacherName(slot)}</Td>
                    <Td>
                      <div className="flex justify-end gap-2">{slotActions(slot, index)}</div>
                    </Td>
                  </Tr>
                ),
              )}
            </Tbody>
          </Table>
        )}
      </Section>

      <Section title="Add a recurring session" size="md">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="new-session-day">Day of week</Label>
              <Select value={newSession.dayOfWeek} onValueChange={(v) => setNewSession({ ...newSession, dayOfWeek: v })}>
                <SelectTrigger id="new-session-day" className={FIELD}>
                  <SelectValue placeholder="Select day" />
                </SelectTrigger>
                <SelectContent>
                  {dayNames.map((day, i) => (
                    <SelectItem key={i} value={i.toString()}>
                      {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-session-start">Start time</Label>
              <Input
                id="new-session-start"
                type="time"
                value={newSession.startTime}
                onChange={(e) => setNewSession({ ...newSession, startTime: e.target.value })}
                className={`${FIELD} tabular-nums`}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-session-end">End time</Label>
              <Input
                id="new-session-end"
                type="time"
                value={newSession.endTime}
                onChange={(e) => setNewSession({ ...newSession, endTime: e.target.value })}
                className={`${FIELD} tabular-nums`}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-session-teacher">Teacher (optional)</Label>
              <Select value={newSession.teacherId || "default"} onValueChange={(v) => setNewSession({ ...newSession, teacherId: v === "default" ? "" : v })}>
                <SelectTrigger id="new-session-teacher" className={FIELD}>
                  <SelectValue placeholder="Default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Use Default Teacher</SelectItem>
                  {teachers?.map((teacher) => (
                    <SelectItem key={teacher.id} value={teacher.id}>
                      {teacher.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={handleAddSession} className="min-h-hec-target w-full sm:w-auto" disabled={updateTemplateMutation.isPending}>
            {updateTemplateMutation.isPending ? "Saving..." : "Add the slot"}
          </Button>
        </div>
      </Section>

      {/* The point of the whole change: previous schedules are kept, not
          overwritten. Showing them is also the only way an admin can tell
          that a flagged "wrong length" session was correct at the time. */}
      {past.length > 1 && (
        <Section title="Schedule history" size="md">
          <ul className="divide-y divide-hec-line">
            {past.map((v, i) => {
              const endsOn = versionEndsOn(sortedVersions, v);
              const slotCount = Array.isArray(v.weekly_slots) ? v.weekly_slots.length : 0;
              return (
                <li key={v.effective_from} className="py-3 text-hec-small first:pt-0">
                  <span className="font-medium tabular-nums text-hec-ink">
                    {v.effective_from === "1900-01-01"
                      ? "Until "
                      : dayjs(v.effective_from).format("D MMM YYYY") + " – "}
                    {endsOn ? dayjs(endsOn).format("D MMM YYYY") : "now"}
                  </span>
                  <span className="text-hec-ink-soft">
                    {" · "}
                    {slotCount} slot{slotCount === 1 ? "" : "s"}
                    {v.note ? ` · ${v.note}` : ""}
                    {i === 0 ? " · in force" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-hec-small text-hec-ink-soft">
            Payroll judges each lesson against the schedule in force on its own date, so a
            change here never makes finished months look wrong.
          </p>
        </Section>
      )}
      {versionsError && (
        <p role="alert" className="text-hec-small text-hec-danger">
          The schedule history could not be loaded, so scheduled changes and past timetables are not listed above.
        </p>
      )}

      <AlertDialog
        open={removing !== null}
        onOpenChange={(o) => {
          if (!o && !updateTemplateMutation.isPending) closeRemove();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {removing ? `Remove the ${slotWords(removing)} slot?` : "Remove this slot?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              This slot leaves the weekly timetable from{" "}
              {effectiveFrom <= today ? "today" : dayjs(effectiveFrom).format("D MMM YYYY")}. {effectSentence}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {removeError ? (
            <p role="alert" className="break-words text-hec-small text-hec-danger">
              {removeError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateTemplateMutation.isPending}>Keep the slot</AlertDialogCancel>
            <AlertDialogAction
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
              disabled={updateTemplateMutation.isPending}
              onClick={(e) => {
                // Stay open until the save answers.
                e.preventDefault();
                confirmRemove();
              }}
            >
              {updateTemplateMutation.isPending ? "Removing..." : "Remove the slot"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
