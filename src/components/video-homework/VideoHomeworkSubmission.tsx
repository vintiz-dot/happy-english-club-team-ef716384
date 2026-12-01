/**
 * A child's video homework: record, send, wait for the teacher, read the
 * report. The child never sees an AI draft or a "processing" state that
 * sounds like a machine is judging them - after sending it is simply
 * "with your teacher".
 *
 * C4 STU (R7-STUDENT S1, 1 Dec 2026): the video hand-in follows the same journey as a written or photo hand-in, in the
 * homework sheet and on "Record my video". Presentation and flow only: the uploads, the homework_submissions and
 * video_submissions writes, the analysis call and the clean-up of the earlier take are exactly as they were.
 *   form     what the teacher is looking for, their note when it came back, and the recorder. The easy recorder
 *            (Grade 1-3: steps, big buttons, Vietnamese under the English) only for the young and early bands, or a
 *            caller that asks for it; a teenager gets the plain one.
 *   sending  the recorder's own button says "Sending…"; under it the progress and one line in words.
 *   failed   a calm line in the school's words (never the storage server's), with Try again, which sends the SAME
 *            recording again: nothing has to be recorded twice. The server's message goes to the console only.
 *   moment   the hand-in moment (HandInMoment, inside the sheet, every band), only after the server answered. No toast
 *            and no Seal of its own outside the sheet.
 *   waiting  the server confirmed; the new video is being read back.
 *   result   "Handed in Mon 30 Nov, 17:42" (Hanoi), the video as the school holds it, and Record again. A sheet puts
 *            "Next homework" at its foot (`onPhaseChange`). A reload shows the same.
 *   graded   the teacher's approved report, the video and the family share button, as before.
 * Every word is the student copy (src/lib/copy/student.ts, `vhw.*`), the Vietnamese beneath for the bands that read it.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { AlertCircle, CheckCircle2, RefreshCw, RotateCw, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { soundManager } from "@/lib/soundManager";
import { VideoRecorder } from "./VideoRecorder";
import { VideoReport, type ApprovedReport } from "./VideoReport";
import { SignedVideo } from "./SignedVideo";
import { ShareVideoButton } from "./ShareVideoButton";
import { VIDEO_BUCKET, extFor, videoDb, type RecordedTake } from "@/lib/video/recorder";
import { withRetry } from "@/lib/video/kidVideo";
import { useAgeBand } from "@/hooks/useAgeBand";
import { ErrorState, SkeletonText } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HandInMoment } from "@/components/student/HandInMoment";
import { handedWhen } from "@/components/student/homework/handedWhen";
import { BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import { useMotionLevel } from "@/components/fx/motion";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";

interface VideoHomeworkState {
  submission_type: string;
  max_seconds: number;
  title: string;
  prompt: string | null;
  looking_for: { summary: string | null; criteria: string[]; vocabulary: string[] } | null;
  submission: {
    id: string;
    status: "uploaded" | "with_teacher" | "approved" | "returned";
    video_path: string;
    frame_paths: string[];
    attempt: number;
    share_with_class: boolean;
    teacher_note: string | null;
    submitted_at: string;
  } | null;
  report: ApprovedReport | null;
}

/**
 * Which state the video hand-in is in, so a homework sheet can put the right action at its foot: "result" and
 * "waiting" get "Next homework", "form" has its buttons in the recorder.
 */
export type VideoHandInPhase = "loading" | "form" | "waiting" | "result" | "graded";

export function useVideoHomework(homeworkId: string, studentId: string) {
  return useQuery({
    queryKey: ["video-homework", homeworkId, studentId],
    queryFn: async () => {
      const { data, error } = await videoDb.rpc("get_video_homework_for_student", {
        p_homework: homeworkId,
        p_student: studentId,
      });
      if (error) throw error;
      return data as VideoHomeworkState | null;
    },
    enabled: !!homeworkId && !!studentId,
    // Before the migration is applied the RPC does not exist: treat as "not video".
    retry: false,
  });
}

const strip = (html: string | null) =>
  String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** The secondary button of the system, small, for the small actions here (as the written answer box's). */
const SECONDARY = cn(BUTTON_SECONDARY, "max-w-full px-4 text-hec-small");

export default function VideoHomeworkSubmission({
  homeworkId,
  studentId,
  onSuccess,
  kid: kidProp = false,
  onPhaseChange,
}: {
  homeworkId: string;
  studentId: string;
  /** after a hand-in, once the hand-in moment has played (not given: the saved result stays on screen) */
  onSuccess?: () => void;
  /** the easy recorder whatever the band; the two youngest bands get it anyway */
  kid?: boolean;
  /** told whenever the state changes, so a sheet can put the right action at its foot */
  onPhaseChange?: (phase: VideoHandInPhase) => void;
}) {
  const qc = useQueryClient();
  // The two youngest bands always get the easy recorder, whatever the caller passed (brief G6). Never a teenager's,
  // unless a caller asks for it (C4 STU, R7 S1: the homework sheet and the Record page no longer do).
  const { band } = useAgeBand();
  const kid = kidProp || band === "early" || band === "young";
  const { en, vi, beneath } = useCopy();
  const motion = useMotionLevel();
  const { data: state, isLoading, isError: readFailed, isFetching, refetch } = useVideoHomework(homeworkId, studentId);
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [share, setShare] = useState(true);
  const [showMoment, setShowMoment] = useState(false);
  /** set by a hand-in this visit: the video the school held BEFORE it ("none" when there was none) */
  const [sentFrom, setSentFrom] = useState<string | null>(null);
  /** the recording being sent: Try again sends this same take, so nothing has to be recorded again */
  const lastTake = useRef<RecordedTake | null>(null);
  /** the video the school held when this send started */
  const heldBefore = useRef<string>("none");
  const alertRef = useRef<HTMLDivElement>(null);
  const focusTarget = useRef<HTMLParagraphElement>(null);

  /** A toast in the student copy: the Vietnamese beneath only for the bands that read it. */
  const sayLine = (k: StudentCopyKey) => (beneath ? { description: vi(k) } : undefined);

  useEffect(() => {
    if (state?.submission) setShare(state.submission.share_with_class);
  }, [state?.submission?.id, state?.submission?.share_with_class]);

  const send = useMutation({
    mutationFn: async (take: RecordedTake) => {
      setProgress(5);
      const stamp = Date.now();
      const folder = `${studentId}/${homeworkId}/${stamp}`;
      const up = async (name: string, blob: Blob, type: string) => {
        const path = `${folder}/${name}`;
        // A dropped connection repeats this one file, not the whole recording.
        // If an attempt reached the server but its answer was lost, the retry finds the
        // file already there (the folder is unique to this take): that is success.
        await withRetry(async () => {
          const { error } = await supabase.storage.from(VIDEO_BUCKET).upload(path, blob, { contentType: type, upsert: false });
          if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(`Upload failed: ${error.message}`);
        });
        return path;
      };

      const videoPath = await up(`video.${extFor(take.videoMime)}`, take.video, take.videoMime);
      setProgress(70);
      const audioPath = take.audio && take.audioMime ? await up(`audio.${extFor(take.audioMime)}`, take.audio, take.audioMime) : null;
      setProgress(80);
      const framePaths: string[] = [];
      for (let i = 0; i < take.frames.length; i++) {
        framePaths.push(await up(`frame-${i + 1}.jpg`, take.frames[i], "image/jpeg"));
      }
      setProgress(88);

      // The row the rest of the app (homework lists, the teacher's grading
      // list) reads. Best-effort: approval creates it if this is refused.
      let homeworkSubmissionId: string | null = null;
      const { data: existing } = await supabase
        .from("homework_submissions")
        .select("id, status")
        .eq("homework_id", homeworkId)
        .eq("student_id", studentId)
        .maybeSingle();
      if (existing?.status !== "graded") {
        const { data: hs } = await supabase
          .from("homework_submissions")
          .upsert({
            id: existing?.id,
            homework_id: homeworkId,
            student_id: studentId,
            status: "submitted",
            submitted_at: new Date().toISOString(),
            assignment_instructions: state?.prompt ?? null,
            submission_text: null,
          })
          .select("id")
          .maybeSingle();
        homeworkSubmissionId = hs?.id ?? existing?.id ?? null;
      }

      const old = state?.submission;
      const { data: vs, error } = await videoDb
        .from("video_submissions")
        .upsert(
          {
            homework_id: homeworkId,
            student_id: studentId,
            // class_id is filled from the homework by the database trigger.
            homework_submission_id: homeworkSubmissionId,
            video_path: videoPath,
            audio_path: audioPath,
            frame_paths: framePaths,
            video_mime: take.videoMime,
            audio_mime: take.audioMime,
            duration_seconds: take.durationSeconds,
            size_bytes: take.video.size,
            pronunciation: take.pronunciation,
            share_with_class: share,
          },
          { onConflict: "homework_id,student_id" },
        )
        .select("id")
        .single();
      if (error) throw error;
      setProgress(95);

      // Start the teacher's draft. If this fails the teacher can start it.
      const { error: fnError } = await supabase.functions.invoke("analyze-video-submission", {
        body: { video_submission_id: vs.id },
      });
      if (fnError) console.warn("analysis did not start:", fnError.message);

      // Tidy away the earlier take's files.
      // C4 STU (code review): the video is saved by now, so a hiccup in this tidy-up is logged, never reported as "not
      // sent" (that offered Try again, which uploaded and analysed the same video a second time). Same calls as before.
      try {
        if (old?.video_path) {
          const prefix = old.video_path.split("/").slice(0, 3).join("/");
          const { data: files } = await supabase.storage.from(VIDEO_BUCKET).list(prefix);
          if (files?.length) {
            await supabase.storage.from(VIDEO_BUCKET).remove(files.map((f) => `${prefix}/${f.name}`));
          }
        }
      } catch (cleanUpError: unknown) {
        console.warn("the earlier take was not tidied away:", cleanUpError);
      }
      setProgress(100);
    },
    onSuccess: () => {
      soundManager.play("questComplete");
      // the recording is with the school now: nothing to send again, so its memory is let go
      lastTake.current = null;
      setRecording(false);
      // the saved result shows once the read-back holds a video other than the one the school had before this send
      setSentFrom(heldBefore.current);
      // the hand-in moment: shown only because the server answered (it replaces the old toast and the Seal)
      setShowMoment(true);
      qc.invalidateQueries({ queryKey: ["video-homework", homeworkId, studentId] });
      qc.invalidateQueries({ queryKey: ["student-assignments"] });
      qc.invalidateQueries({ queryKey: ["homework-submission", homeworkId, studentId] });
    },
    onError: (e: unknown) => {
      // C4 STU (R7 S1, R6 N4): the child is never shown the storage server's own words ("Upload failed: ..."). The
      // panel under the recorder says what happened and offers Try again with the same recording; the toast says the
      // same short line. The server's text stays in the console for whoever looks into it.
      console.error("Video hand-in failed:", e);
      toast.error(en("vhw.failTitle"), sayLine("vhw.failTitle"));
    },
    onSettled: () => setProgress(0),
  });

  const toggleShare = useMutation({
    mutationFn: async (value: boolean) => {
      if (!state?.submission) return;
      const { error } = await videoDb.from("video_submissions").update({ share_with_class: value }).eq("id", state.submission.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["video-homework", homeworkId, studentId] }),
    onError: (e: unknown) => {
      console.error("Video share setting not changed:", e);
      toast.error(en("vhw.shareFailed"), sayLine("vhw.shareFailed"));
    },
  });

  /** Sends a take, remembering it (for Try again) and the video the school held before it (for the read-back). */
  const startSend = (take: RecordedTake) => {
    lastTake.current = take;
    heldBefore.current = state?.submission?.video_path ?? "none";
    send.mutate(take);
  };
  const retry = () => {
    if (lastTake.current && !send.isPending) startSend(lastTake.current);
  };
  /**
   * The recorder's take changed (a retake, a new recording, a video chosen from the phone): Try again would send the
   * OLD take, so the failed send's panel goes and the recorder's own "Send this one" sends the new one (code review).
   */
  const onTakeChange = (take: RecordedTake | null) => {
    if (take === lastTake.current) return;
    lastTake.current = null;
    if (send.isError) send.reset();
  };

  const sub = state?.submission ?? null;
  const showRecorder = !sub || sub.status === "returned" || recording;
  const landed = sentFrom !== null && (sub?.video_path ?? "none") !== sentFrom;
  const phase: VideoHandInPhase = !state
    ? "loading"
    : sub?.status === "approved"
      ? "graded"
      : sentFrom !== null && !landed
        ? "waiting"
        : showRecorder
          ? "form"
          : "result";
  const failed = send.isError && !send.isPending;

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  // a failure is said where the child's eyes are: the panel scrolls into view (it is also announced)
  useEffect(() => {
    if (!failed) return;
    alertRef.current?.scrollIntoView({ block: "nearest", behavior: motion === "full" ? "smooth" : "auto" });
  }, [failed, motion]);

  // after a hand-in, focus goes to the "Handed in" line that replaced the recorder (its Send button is gone)
  useEffect(() => {
    if (sentFrom === null || showMoment) return;
    if (phase !== "waiting" && phase !== "result") return;
    focusTarget.current?.focus({ preventScroll: false });
  }, [phase, sentFrom, showMoment]);

  const momentLayer = (
    <HandInMoment
      show={showMoment}
      onComplete={() => {
        setShowMoment(false);
        // The moment never blocks taps: a child who already pressed "Record again" while it was up is recording, so
        // nothing is closed under them (HandInMoment keeps the newest onComplete, so this is the latest `recording`).
        if (!recording) onSuccess?.();
      }}
    />
  );

  if (!state) {
    // a skeleton the size of the answer (not nothing) while the video homework is read; a failed read says so with
    // Try again (never an empty space); nothing for a homework the read says is not a video one (the callers only
    // draw this for a video homework)
    if (isLoading) return <SkeletonText lines={4} label={en("vhw.loading")} />;
    if (readFailed) {
      return (
        <ErrorState
          title={<Bi k="next.error" />}
          body={<Bi k="hwd.readbackFailBody" />}
          onRetry={() => void refetch()}
          retrying={isFetching}
          retryLabel={en("next.retry")}
          retryingLabel={en("next.retrying")}
        />
      );
    }
    return null;
  }

  // The cue card holds the homework itself; the "looking for" list sits above it.
  const cue = strip(state.prompt).slice(0, 300) || state.looking_for?.summary || state.title;
  const when = handedWhen(sub?.submitted_at);

  /** The "Handed in" line, focused after a hand-in so a screen reader hears it; with its time on the saved result. */
  const handedLine = (withTime: boolean) => (
    <p
      ref={focusTarget}
      tabIndex={-1}
      className="flex items-start gap-2 rounded-hec-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
    >
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-hec-leaf" aria-hidden />
      <span className="min-w-0 text-hec-body font-medium tabular-nums text-hec-ink">
        <span>{withTime && when ? en("hwl.handedOn", { date: when.en }) : en("hwl.badge.handed")}</span>
        {beneath && (
          <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">
            {withTime && when ? vi("hwl.handedOn", { date: when.vi }) : vi("hwl.badge.handed")}
          </span>
        )}
      </span>
    </p>
  );

  const shareRow = (
    <div className="flex items-center justify-between gap-3 border-t border-hec-line pt-3">
      <Label htmlFor={`share-${homeworkId}`} className="min-w-0 text-hec-body font-normal leading-snug text-hec-ink">
        <Bi k="vhw.share" viClassName="text-hec-caption" />
        <span className="block text-hec-small text-hec-ink-soft">
          <Bi k="vhw.shareHelp" viClassName="text-hec-caption" />
        </span>
      </Label>
      <Switch
        id={`share-${homeworkId}`}
        checked={share}
        onCheckedChange={(v) => {
          setShare(v);
          if (sub) toggleShare.mutate(v);
        }}
      />
    </div>
  );

  if (phase === "graded") {
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-4">
          {state.report && <VideoReport report={state.report} />}
          {sub && (
            <div className="space-y-2">
              <SignedVideo path={sub.video_path} className="aspect-video w-full rounded-hec-md bg-hec-sunken" />
              <ShareVideoButton path={sub.video_path} title={state.title} className="h-11 w-full" />
            </div>
          )}
          {shareRow}
        </div>
      </>
    );
  }

  if (phase === "waiting") {
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-3 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
            {handedLine(false)}
            {readFailed && !isFetching ? (
              <div role="alert" className="space-y-3">
                <div className="space-y-1">
                  <p className="text-hec-body font-semibold text-hec-ink">
                    <Bi k="hwd.readbackFailTitle" />
                  </p>
                  <p className="text-hec-small text-hec-ink-soft">
                    <Bi k="hwd.readbackFailBody" />
                  </p>
                </div>
                <button type="button" onClick={() => void refetch()} disabled={isFetching} className={cn(SECONDARY, pressClass, FOCUS)}>
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden />
                  {isFetching ? en("next.retrying") : en("hwd.retry")}
                </button>
              </div>
            ) : (
              <SkeletonText lines={2} label={en("vhw.waiting")} />
            )}
          </div>
        </div>
      </>
    );
  }

  if (phase === "result" && sub) {
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-4">
          <div className="space-y-1 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
            {handedLine(true)}
            <p className="text-hec-body text-hec-ink">
              <Bi k="vhw.handedLine" />
            </p>
          </div>
          <div className="min-w-0 space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4">
            <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{en("hwd.youSent")}</p>
            <SignedVideo path={sub.video_path} className="aspect-video w-full rounded-hec-md bg-hec-sunken" />
          </div>
          <button type="button" onClick={() => setRecording(true)} className={cn(SECONDARY, pressClass, FOCUS)}>
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
            <Bi k="vhw.recordAgain" />
          </button>
          {shareRow}
        </div>
      </>
    );
  }

  // phase === "form": what the teacher is looking for, their note, the recorder; sending and a failed send under it
  return (
    <>
      {momentLayer}
      <div className="min-w-0 space-y-4">
        {state.looking_for?.criteria?.length ? (
          <div className="rounded-hec-md bg-hec-sunken p-3">
            <p className="mb-1 flex items-start gap-1.5 text-hec-small font-medium text-hec-ink-soft">
              <Star className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <Bi k="vhw.lookingFor" viClassName="text-hec-caption" />
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-hec-body text-hec-ink">
              {state.looking_for.criteria.map((c) => (
                <li key={c} className="break-words">{c}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {sub?.status === "returned" && sub.teacher_note && (
          <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-3">
            <p className="mb-1 text-hec-small font-medium text-hec-ink-soft">
              <Bi k="vhw.teacherNote" viClassName="text-hec-caption" />
            </p>
            <p className="whitespace-pre-wrap break-words text-hec-body text-hec-ink">{sub.teacher_note}</p>
          </div>
        )}

        <VideoRecorder
          maxSeconds={state.max_seconds || 300}
          cueCard={cue}
          vocabulary={state.looking_for?.vocabulary ?? []}
          onUse={startSend}
          onTakeChange={onTakeChange}
          busy={send.isPending}
          kid={kid}
        />

        {send.isPending && (
          <div role="status" aria-live="polite" className="space-y-2">
            <Progress value={progress} className="h-2" aria-label={en("vhw.sending")} />
            <p className="text-hec-small text-hec-ink-soft">
              <Bi k="vhw.sending" viClassName="text-hec-caption" />
            </p>
          </div>
        )}

        {/* A send that failed says so in the school's words and sends the SAME recording again. */}
        {failed && (
          <div
            ref={alertRef}
            role="alert"
            className="flex scroll-mb-24 flex-col gap-3 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-hec-danger" aria-hidden />
              <div className="min-w-0 space-y-1">
                <p className="text-hec-body font-semibold text-hec-ink">
                  <Bi k="vhw.failTitle" />
                </p>
                <p className="text-hec-small text-hec-ink-soft">
                  <Bi k="vhw.failBody" />
                </p>
              </div>
            </div>
            {lastTake.current && (
              <button type="button" onClick={retry} className={cn(SECONDARY, pressClass, FOCUS, "shrink-0 justify-center")}>
                <RotateCw className="h-4 w-4 shrink-0" aria-hidden />
                {en("hwd.retry")}
              </button>
            )}
          </div>
        )}

        {shareRow}
      </div>
    </>
  );
}
