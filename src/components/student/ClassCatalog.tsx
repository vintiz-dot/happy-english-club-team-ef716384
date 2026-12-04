/**
 * The classes a child can ask to join: the one task of a child whose classes have ended (InactiveStudentLanding) or
 * who has none yet (DemoDashboard). Each open class with its teacher, ages, days and time, and a request to join.
 *
 * C3 STU (30 Nov 2026, R6 N2), presentation only. The reads (classes, the catalogue's teacher function with its table
 * fallback, the child's pending requests) and the one write (the enrollment_requests insert) are unchanged, except
 * that a failed classes read now fails instead of reading as "no classes":
 *   loading  two cards' shapes (no spinner)
 *   failed   an ErrorState with Retry, in the school's words (never the server's)
 *   empty    "No classes are open for joining right now", and who to ask
 *   ready    the cards, as before, on the Aurelia surface, in sentence case, English with the Vietnamese beneath for
 *            the bands that read it. No card entrance of its own: the page's entrance follows the motion level.
 * The request's toasts go through sonner with the student copy; the server's message goes to the console only.
 *
 * C4 STU (R7 S6, 1 Dec 2026): the child's own pending requests are read as before, but a failed read is no longer taken
 * for "none pending" (that offered "Request to join" again for a class already asked for). While it is being read or
 * has failed, the cards' request buttons wait (disabled), and a failed read says so above the cards with Retry. The
 * insert is unchanged. "Sending…" carries its Vietnamese.
 *
 * C5 STU (R8-STUDENT V10): that note is one quiet sentence (warn tone, the icon beside it, Try again as a text button;
 * the student hand-in's own failure look, FailPanel), not a full danger panel louder than the classes. Still an alert.
 *
 * C7 STU (R10-STUDENT X6): the request dialog opens with focus on Cancel, the safe action, not on the OPTIONAL message
 * box (Radix focuses the first tabbable element; on a phone that raised the keyboard over "Send request" for a message
 * that may stay empty). Its description puts the Vietnamese beneath in the small caption, like the label and the
 * buttons, instead of one undivided block of English and Vietnamese. The insert is unchanged.
 *
 * C8 STU (R11-STUDENT Y5): no single word alone on a last line in the request dialog ("con." ending the description,
 * "empty)" ending the label): the description wraps `pretty`, the label `balance`. The description's English is in
 * ink and its Vietnamese in the soft caption beneath, so the two no longer read as one block (R11 2.5).
 */
import { useId, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { EmptyState, SkeletonCard, Surface } from "@/components/aurelia";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { FailPanel } from "@/components/student/homework/FailPanel";
import { BADGE_NEUTRAL, BUTTON, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { CalendarDays, CheckCircle2, Clock, Send, User } from "lucide-react";
import { PageError } from "@/components/student/looking/PageError";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The Vietnamese short day names, as the rest of the student pages write them (dueWords.ts). */
const DAY_NAMES_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** The dialog's one filled button (the cards' buttons are outline: one primary per screen). */
const PRIMARY = cn(BUTTON, pressClass, "bg-hec-action text-hec-on-action hover:bg-hec-action/90");
const SECONDARY = cn(BUTTON_SECONDARY, pressClass);

interface ClassCatalogProps {
  studentId: string;
}

export function ClassCatalog({ studentId }: ClassCatalogProps) {
  const queryClient = useQueryClient();
  const { en, vi, beneath } = useCopy();
  const messageId = useId();
  /** the dialog's Cancel, which takes the focus as it opens (R10 X6) */
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [selectedClass, setSelectedClass] = useState<any>(null);
  const [message, setMessage] = useState("");

  // A toast in the student copy: the Vietnamese beneath only for the bands that read it.
  const sayLine = (k: StudentCopyKey) => (beneath ? { description: vi(k) } : undefined);

  // Fetch active classes with teacher info
  const { data: classes, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["class-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name, schedule_template, default_teacher_id, default_session_length_minutes, curriculum, age_range, description, visibility_settings")
        .eq("is_active", true)
        .order("name");

      // C3 STU (R6 N2): a failed read is said as one (with Retry), never drawn as an empty catalogue.
      if (error) throw error;
      if (!data) return [];

      // Fetch teacher names + bios for classes that have default teachers
      const teacherIds = [...new Set(data.filter(c => c.default_teacher_id).map(c => c.default_teacher_id!))];
      let teacherMap: Record<string, { name: string; bio: string | null }> = {};
      if (teacherIds.length > 0) {
        // Name and bio only, through the catalogue function (audit F-17: the
        // teachers row also carries pay). Falls back to the table while the
        // database does not have the function yet.
        const { data: viaFn, error: fnErr } = await (supabase.rpc as any)("get_class_catalog_teachers", {
          p_teacher_ids: teacherIds,
        });
        let teachers: Array<{ id: string; full_name: string; bio: string | null }> | null = fnErr ? null : (viaFn as any[]);
        if (!teachers) {
          const { data } = await supabase
            .from("teachers")
            .select("id, full_name, bio")
            .in("id", teacherIds);
          teachers = data;
        }
        teacherMap = Object.fromEntries((teachers || []).map(t => [t.id, { name: t.full_name, bio: t.bio }]));
      }

      return data.map(c => {
        const vis = (c as any).visibility_settings || { curriculum: true, age_range: true, description: true, teacher_info: true };
        const teacher = c.default_teacher_id ? teacherMap[c.default_teacher_id] : null;
        return {
          ...c,
          teacherName: teacher?.name || null,
          teacherBio: vis.teacher_info ? (teacher?.bio || null) : null,
          showCurriculum: vis.curriculum,
          showAgeRange: vis.age_range,
          showDescription: vis.description,
          slots: (c.schedule_template as any)?.weeklySlots || [],
        };
      });
    },
  });

  // Fetch existing requests to disable already-requested classes. C4 STU (R7 S6): a failed read throws, so it is never
  // taken for "nothing asked for yet"; the request buttons wait until it has answered.
  const {
    data: existingRequests,
    isError: requestsFailed,
    isFetching: requestsFetching,
    refetch: refetchRequests,
  } = useQuery({
    queryKey: ["enrollment-requests", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollment_requests" as any)
        .select("class_id, status")
        .eq("student_id", studentId)
        .in("status", ["pending"]);
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!studentId,
  });

  const pendingClassIds = new Set((existingRequests || []).map((r: any) => r.class_id));
  /**
   * A request may be offered only once the child's own requests are known (a class already asked for says so). Known =
   * answered at least once: a later background refetch that fails keeps the answer it had (code review).
   */
  const canAsk = existingRequests !== undefined;
  /** the requests were never read: said above the cards, with Retry */
  const requestsUnknown = requestsFailed && existingRequests === undefined;

  const closeDialog = () => {
    setSelectedClass(null);
    setMessage("");
  };

  const requestMutation = useMutation({
    mutationFn: async ({ classId, msg }: { classId: string; msg: string }) => {
      const { error } = await supabase
        .from("enrollment_requests" as any)
        .insert({
          student_id: studentId,
          class_id: classId,
          message: msg || null,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(en("cat.sent"), sayLine("cat.sent"));
      queryClient.invalidateQueries({ queryKey: ["enrollment-requests", studentId] });
      closeDialog();
    },
    onError: (err: unknown) => {
      // the server's own words stay in the console; the child is told what to do (R6 N4)
      console.error("Class request not sent:", err);
      toast.error(en("cat.sendFailed"), sayLine("cat.sendFailed"));
    },
  });

  if (isLoading) {
    return (
      <div role="status" aria-live="polite">
        <span className="sr-only">{en("cat.loading")}</span>
        <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <PageError
        title={<Bi k="cat.errorTitle" />}
        body={<Bi k="cat.errorBody" />}
        onRetry={() => {
          void refetch();
        }}
        retrying={isFetching}
        retryLabel={en("next.retry")}
        retryingLabel={en("next.retrying")}
      />
    );
  }

  if (!classes || classes.length === 0) {
    return <EmptyState kind="none" title={<Bi k="cat.emptyTitle" />} body={<Bi k="cat.emptyBody" />} />;
  }

  return (
    <>
      {/* C4 STU (R7 S6): the child's requests could not be read: said once above the cards, with Retry; the cards stay
          readable and their request buttons wait, so a class already asked for is never offered again */}
      {/* C5 STU (R8 V10): one quiet sentence with a text-button Try again, not a full danger panel over the classes
          the child came to choose (they loaded fine); still an alert, so it is announced */}
      {requestsUnknown && (
        <FailPanel
          tone="warn"
          className="mb-4"
          title="cat.requestsNote"
          onRetry={() => {
            void refetchRequests();
          }}
          retrying={requestsFetching}
        />
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {classes.map((cls) => {
          const isPending = pendingClassIds.has(cls.id);
          const uniqueDays = [...new Set(cls.slots.map((s: any) => s.dayOfWeek))].sort() as number[];

          return (
            <Surface key={cls.id} as="li" tone="plain" padding="md" className="flex h-full flex-col gap-4">
              <div className="min-w-0">
                <h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">{cls.name}</h3>
                {cls.teacherName && (
                  <p className="mt-1 flex items-start gap-1.5 text-hec-small text-hec-ink-soft">
                    <User className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 whitespace-normal break-words">{cls.teacherName}</span>
                  </p>
                )}
                {cls.teacherBio && (
                  <p className="mt-1 line-clamp-2 text-hec-caption text-hec-ink-soft">{cls.teacherBio}</p>
                )}
              </div>

              {/* Class metadata */}
              {(cls.showDescription && (cls as any).description) && (
                <p className="text-hec-small text-hec-ink-soft">{(cls as any).description}</p>
              )}
              {((cls.showCurriculum && (cls as any).curriculum) || (cls.showAgeRange && (cls as any).age_range)) && (
                <div className="flex flex-wrap gap-2">
                  {cls.showCurriculum && (cls as any).curriculum && (
                    <span className={cn(BADGE_NEUTRAL, "whitespace-normal break-words")}>{(cls as any).curriculum}</span>
                  )}
                  {cls.showAgeRange && (cls as any).age_range && (
                    <span className={BADGE_NEUTRAL}>
                      <Bi k="cat.ages" vars={{ range: (cls as any).age_range }} viClassName="text-hec-caption" />
                    </span>
                  )}
                </div>
              )}

              {/* When the class meets */}
              {(uniqueDays.length > 0 || cls.slots.length > 0) && (
                <div className="space-y-2">
                  <p className="flex items-start gap-1.5 text-hec-small font-medium text-hec-ink">
                    <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                    <Bi k="cat.when" viClassName="text-hec-caption" />
                  </p>
                  {uniqueDays.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {uniqueDays.map((day) => (
                        <li key={day} className={cn(BADGE_NEUTRAL, "flex-col items-center gap-0 tabular-nums")}>
                          <span>{DAY_NAMES[day] ?? ""}</span>
                          {beneath && <span lang="vi" className="text-hec-caption font-normal">{DAY_NAMES_VI[day] ?? ""}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {cls.slots.length > 0 && (
                    <p className="flex items-center gap-1.5 text-hec-caption tabular-nums text-hec-ink-soft">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {cls.slots[0].startTime?.slice(0, 5)} – {cls.slots[0].endTime?.slice(0, 5)}
                    </p>
                  )}
                </div>
              )}

              {/* The one action of a card */}
              <div className="mt-auto">
                {isPending ? (
                  <p className="flex min-h-hec-target items-center gap-2 text-hec-small font-medium text-hec-ink">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" />
                    <Bi k="cat.pending" viClassName="text-hec-caption" />
                  </p>
                ) : (
                  // C2 STU (R5 m18): an outline button on every card, so a catalogue of four is not four primaries;
                  // the one filled button is the request dialog's Send
                  <button
                    type="button"
                    className={cn(SECONDARY, "w-full")}
                    onClick={() => setSelectedClass(cls)}
                    disabled={!canAsk}
                  >
                    <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <Bi k="cat.request" viClassName="text-hec-caption" />
                  </button>
                )}
              </div>
            </Surface>
          );
        })}
      </ul>

      {/* The request: the class named in full, an optional message, Cancel and Send */}
      <Dialog open={!!selectedClass} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        {/* R10 X6: focus on Cancel, so no keyboard rises over Send for a message that may stay empty */}
        <DialogContent
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            cancelRef.current?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <DialogTitle className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">
              <Bi k="cat.dialogTitle" vars={{ name: selectedClass?.name ?? "" }} />
            </DialogTitle>
            <DialogDescription className="text-pretty text-hec-small text-hec-ink">
              <Bi k="cat.dialogBody" viClassName="mt-1.5 text-hec-caption text-hec-ink-soft" />
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor={messageId} className="block text-balance text-hec-small font-medium text-hec-ink">
              <Bi k="cat.message" viClassName="text-hec-caption" />
            </label>
            <Textarea
              id={messageId}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={200}
              className="resize-none"
            />
          </div>
          <DialogFooter className="gap-2">
            <button ref={cancelRef} type="button" className={SECONDARY} onClick={closeDialog}>
              <Bi k="cat.cancel" viClassName="text-hec-caption" />
            </button>
            <button
              type="button"
              className={PRIMARY}
              onClick={() => requestMutation.mutate({ classId: selectedClass.id, msg: message })}
              disabled={requestMutation.isPending}
            >
              <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
              <Bi k={requestMutation.isPending ? "cat.sending" : "cat.send"} viClassName="text-hec-on-action/80 text-hec-caption" />
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
