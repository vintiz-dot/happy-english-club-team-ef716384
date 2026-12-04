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
 *
 * C5 STU (R8-STUDENT V1, V2, V4, V5), presentation and flow only; the uploads, the writes, the analysis call and the
 * tidy-up are unchanged:
 *   V1  In a homework sheet the form's ONE primary is at the sheet's foot (`sendSlot`, the recorder's "Record my
 *       video" ... "Send this one"), with "Choose a video" beside it (`asideSlot`). The task (the recorder's cue card)
 *       comes first; "What your teacher looks for" is folded under the recorder. A teacher's note on a video sent back
 *       sits above the recorder: it is why the child is recording again.
 *   V2  A failed send has ONE way to send again: the primary reads "Try again"; the panel only says what happened.
 *   V4  The panel is the only thing that says it: no toast lands on the sheet's foot beside it.
 *   V5  Every line, Try again included, follows the band's rule (Bi / `beneath`), and the recorder is told it.
 *
 * C6 STU (R9-STUDENT), presentation only; the uploads, the writes, the analysis call and the tidy-up are unchanged:
 *   W2  The rpc's `prompt` IS the homework's body (`'prompt', h.body`), which the homework sheet already prints as
 *       "1 What to do". In a sheet (`taskShown` given) the recorder's cue card shows the prompt only when it differs
 *       from what the sheet printed; it keeps the words to use and Listen, which still reads the task. Outside a sheet
 *       (the Record page prints no task) the cue card is as before.
 *   W5  "What you handed in" carries its Vietnamese for the bands that read it.
 *   W10 A saved hand-in that cannot be read back yet says so in the one failure look (FailPanel, the quiet note).
 *
 * C7 STU (R10-STUDENT), presentation only; the uploads, writes and the analysis call are unchanged:
 *   X4  `taskListen`: the sheet's "What to do" reads the task aloud itself, so when the cue card does not print the
 *       task either, the recorder has no Listen for it (it sat two steps below the task for the young bands).
 *   X5  that read-back note is bare inside the leaf "Handed in" box (no warn box nested in it).
 *
 * C9 STU (R12-STUDENT Z7), presentation only; the share write is unchanged: a share setting that was not saved is said
 * in a line under its switch (a toast now sits on the sheet's close button), and the switch goes back to the saved
 * value. This file raises no toast any more.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { AlertCircle, CheckCircle2, ChevronDown, RefreshCw, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { soundManager } from "@/lib/soundManager";
import { VideoRecorder } from "./VideoRecorder";
import { VideoReport, type ApprovedReport } from "./VideoReport";
import { SignedVideo } from "./SignedVideo";
import { ShareVideoButton } from "./ShareVideoButton";
import { VIDEO_BUCKET, extFor, videoDb, type RecordedTake } from "@/lib/video/recorder";
import { withRetry } from "@/lib/video/kidVideo";
import { useAgeBand } from "@/hooks/useAgeBand";
import { SkeletonText } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HandInMoment } from "@/components/student/HandInMoment";
import { handedWhen } from "@/components/student/homework/handedWhen";
import { BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import { Disclosure } from "@/components/fx/Disclosure";
import { FailPanel } from "@/components/student/homework/FailPanel";
import { CAPTION_VI } from "@/components/student/homework/homeworkLook";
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
  sendSlot,
  asideSlot,
  taskShown,
  taskListen = false,
}: {
  homeworkId: string;
  studentId: string;
  /** after a hand-in, once the hand-in moment has played (not given: the saved result stays on screen) */
  onSuccess?: () => void;
  /** the easy recorder whatever the band; the two youngest bands get it anyway */
  kid?: boolean;
  /** told whenever the state changes, so a sheet can put the right action at its foot */
  onPhaseChange?: (phase: VideoHandInPhase) => void;
  /** where the form's one primary goes (a homework sheet's pinned foot); not given = under the camera, as before */
  sendSlot?: HTMLElement | null;
  /** where the form's secondary ("Choose a video") goes, beside that primary; not given = under the camera */
  asideSlot?: HTMLElement | null;
  /**
   * The task the sheet around this has already printed (the homework's body; null: it printed none). Not given (the
   * Record page): the cue card is the only place the task is shown (R9 W2).
   */
  taskShown?: string | null;
  /**
   * The sheet that printed the task reads it aloud itself (its "Listen to the task", R10 X4): when the cue card does
   * not print the task either, the recorder offers no Listen for it. Not given: the recorder's Listen, as before.
   */
  taskListen?: boolean;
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
  /** "What your teacher looks for": folded under the task until the child opens it (C5 STU, R8 V1) */
  const [showCriteria, setShowCriteria] = useState(false);
  const criteriaId = useId();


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
      // panel under the recorder says what happened, and the recorder's send reads "Try again" with the same
      // recording. C5 STU (R8 V4): no toast beside the panel (it landed on the sheet's foot and was heard twice).
      // The server's text stays in the console for whoever looks into it.
      console.error("Video hand-in failed:", e);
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
      // C9 STU (R12 Z7): said in a line under the switch, not a toast over the sheet's close button; and the switch
      // goes back to what the school holds, so it never shows a setting that was not saved
      if (state?.submission) setShare(state.submission.share_with_class);
    },
  });

  /**
   * Sends a take, remembering it and the video the school held before it (for the read-back). After a failure the
   * recorder's send reads "Try again" and sends the SAME take through here: nothing has to be recorded twice.
   */
  const startSend = (take: RecordedTake) => {
    if (send.isPending) return;
    lastTake.current = take;
    heldBefore.current = state?.submission?.video_path ?? "none";
    send.mutate(take);
  };
  /**
   * The recorder's take changed (a retake, a new recording, a video chosen from the phone): the failed send's panel
   * goes, and the recorder's send says "Send this one" again, for the new take (code review).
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
      // the sheet's one failure look, its Try again on the band's rule (C5 STU, R8 V5)
      return <FailPanel title="next.error" body="hwd.readbackFailBody" onRetry={() => void refetch()} retrying={isFetching} />;
    }
    return null;
  }

  // The cue card holds the homework itself: it comes first; the "looking for" list is folded under the recorder.
  // R9 W2: in production the prompt is the homework's body, which a sheet has already printed above; there the card
  // keeps only its words to use and Listen (which reads the task), and the sheet's own title is not repeated either.
  const prompt = strip(state.prompt);
  const inSheet = taskShown !== undefined;
  const promptShown = inSheet && prompt !== "" && prompt === strip(taskShown ?? null);
  const listenText = prompt.slice(0, 300) || state.looking_for?.summary || state.title;
  const cue = promptShown ? null : prompt.slice(0, 300) || state.looking_for?.summary || (inSheet ? null : state.title);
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
    <div className="space-y-2 border-t border-hec-line pt-3">
      <div className="flex items-center justify-between gap-3">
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
      {/* C9 STU (R12 Z7): the setting that was not saved is said here, under its switch (no toast over the sheet) */}
      {toggleShare.isError && (
        <p role="alert" className="flex items-start gap-2 text-hec-small text-hec-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden />
          <Bi k="vhw.shareFailed" className="min-w-0" viClassName="text-hec-caption" />
        </p>
      )}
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
              // R9 W10: the one failure look; the quiet note, because the video IS handed in (the line above says so).
              // R10 X5: bare, inside the leaf box (not a warn box nested in it)
              <FailPanel tone="warn" bare title="hwd.readbackFailTitle" onRetry={() => void refetch()} retrying={isFetching} />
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
            <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
              <Bi k="hwd.youSent" viClassName={CAPTION_VI} />
            </p>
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

  // phase === "form" (C5 STU, R8 V1): a teacher's note on a video sent back, the recorder with the task first (its cue
  // card), sending and a failed send under it, then what the teacher looks for (folded) and the share switch. In a
  // sheet the recorder's one primary is at the foot.
  const criteria = state.looking_for?.criteria ?? [];
  return (
    <>
      {momentLayer}
      <div className="min-w-0 space-y-4">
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
          // R10 X4: the task's words are printed and read aloud above (the sheet's "What to do"): nothing to read here
          listenText={taskListen && promptShown ? null : listenText}
          vocabulary={state.looking_for?.vocabulary ?? []}
          onUse={startSend}
          onTakeChange={onTakeChange}
          busy={send.isPending}
          kid={kid}
          viBeneath={beneath}
          primarySlot={sendSlot}
          secondarySlot={asideSlot}
          sendFailed={failed}
        />

        {send.isPending && (
          <div role="status" aria-live="polite" className="space-y-2">
            <Progress value={progress} className="h-2" aria-label={en("vhw.sending")} />
            <p className="text-hec-small text-hec-ink-soft">
              <Bi k="vhw.sending" viClassName="text-hec-caption" />
            </p>
          </div>
        )}

        {/* A send that failed says so in the school's words; the recorder's send now reads "Try again" (R8 V2). */}
        {failed && <FailPanel ref={alertRef} title="vhw.failTitle" body="vhw.failBody" className="scroll-mb-24" />}

        {criteria.length ? (
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => setShowCriteria((v) => !v)}
              aria-expanded={showCriteria}
              aria-controls={criteriaId}
              className={cn(
                "flex min-h-hec-target w-full items-center justify-between gap-3 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-2 text-left text-hec-small font-medium text-hec-ink hover:bg-hec-sunken",
                pressClass,
                FOCUS,
              )}
            >
              <span className="flex min-w-0 items-start gap-2">
                <Star className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                {/* R14 B4: balanced, so at 320 it reads "What your teacher / looks for", never "for" alone */}
                <Bi k="vhw.lookingForToggle" className="min-w-0 text-balance" viClassName="text-hec-caption text-balance" />
              </span>
              <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0", showCriteria && "rotate-180")} />
            </button>
            <Disclosure id={criteriaId} open={showCriteria}>
              <ul className="list-disc space-y-0.5 pb-1 pl-9 pt-3 text-hec-body text-hec-ink">
                {criteria.map((c) => (
                  <li key={c} className="break-words">{c}</li>
                ))}
              </ul>
            </Disclosure>
          </div>
        ) : null}

        {shareRow}
      </div>
    </>
  );
}
