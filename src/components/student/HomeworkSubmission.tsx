import { useState, useId } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload, FileText, Heart, CheckCircle2, RotateCw } from "lucide-react";
import { format } from "date-fns";
import { RichTextEditor } from "@/components/rich-text";
import { RichText } from "@/components/homework/RichText";
import { dayjs } from "@/lib/date";
import { soundManager } from "@/lib/soundManager";
import { StatusBadge, SkeletonText } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HandInMoment } from "./HandInMoment";
import { pressClass } from "@/components/fx/Pressable";
import { FOCUS } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { studentPagesCopy } from "@/lib/copy/studentPages";
import VideoHomeworkSubmission, { useVideoHomework } from "@/components/video-homework/VideoHomeworkSubmission";
import LessonQuizPlayer, { useLessonQuiz } from "@/components/homework/LessonQuizPlayer";

interface HomeworkSubmissionProps {
  homeworkId: string;
  studentId: string;
  existingSubmission?: any;
  onSuccess?: () => void;
}

/** The secondary button of the system, used for the small actions of the form. */
const SECONDARY =
  "inline-flex min-h-hec-target max-w-full items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-50";

export default function HomeworkSubmission(props: HomeworkSubmissionProps) {
  const { en } = useCopy();
  // A video homework has its own flow (record, send, teacher-approved report).
  // Until the video migration is applied the lookup fails and this falls
  // through to the written form, exactly as before.
  const { data: video, isLoading } = useVideoHomework(props.homeworkId, props.studentId);
  // A lesson review quiz (set by an approved lesson report) is answered in the app and marked by the database.
  const { data: quiz, isLoading: quizLoading } = useLessonQuiz(props.homeworkId, props.studentId);
  // a skeleton the size of the answer box (not nothing), so the dialog does not jump when the lookups end
  if (isLoading || quizLoading) return <SkeletonText lines={4} label={en("hwd.preparing")} />;
  if (quiz) {
    return <LessonQuizPlayer homeworkId={props.homeworkId} studentId={props.studentId} quiz={quiz} />;
  }
  if (video?.submission_type === "video") {
    return <VideoHomeworkSubmission homeworkId={props.homeworkId} studentId={props.studentId} onSuccess={props.onSuccess} kid />;
  }
  return <WrittenHomeworkSubmission {...props} />;
}

function WrittenHomeworkSubmission({
  homeworkId,
  studentId,
  existingSubmission,
  onSuccess,
}: HomeworkSubmissionProps) {
  const [submissionText, setSubmissionText] = useState(
    existingSubmission?.submission_text || ""
  );
  const [file, setFile] = useState<File | null>(null);
  const [thanked, setThanked] = useState(false);
  const [showCheckmark, setShowCheckmark] = useState(false);
  // STU-PAGES-R2 (ruling 9, minor 15): after a hand-in the server accepted, the form is locked ("Handed in") until
  // the refetched submission arrives (its submitted_at changes), so a second tap cannot send again and meet the
  // unique key as a false "We couldn't send". The write itself is unchanged.
  const [lockedAt, setLockedAt] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const answerId = useId();
  const { en } = useCopy();
  const handedLock = lockedAt !== null && (existingSubmission?.submitted_at ?? "none") === lockedAt;

  // Check if student already thanked
  const { data: existingReaction } = useQuery({
    queryKey: ["feedback-reaction", existingSubmission?.id, studentId],
    queryFn: async () => {
      if (!existingSubmission?.id) return null;
      const { data } = await supabase
        .from("feedback_reactions")
        .select("id")
        .eq("submission_id", existingSubmission.id)
        .eq("student_id", studentId)
        .maybeSingle();
      return data;
    },
    enabled: !!existingSubmission?.id && existingSubmission?.status === "graded",
  });

  const thankMutation = useMutation({
    mutationFn: async () => {
      if (!existingSubmission?.id) return;
      await supabase.from("feedback_reactions").insert({
        submission_id: existingSubmission.id,
        student_id: studentId,
      });
    },
    onSuccess: () => {
      setThanked(true);
      soundManager.play("success");
      toast.success("Thank you sent to your teacher.");
    },
    onError: () => {
      toast.error("Could not send reaction");
    },
  });

  // Fetch homework details to check due date
  const { data: homework } = useQuery({
    queryKey: ["homework-details", homeworkId],
    queryFn: async () => {
      // Use RPC to avoid RLS 500 error
      const { data } = await supabase.rpc("get_student_homeworks", {
        p_student_id: studentId,
      });
      const hwList = (data as any)?.homeworks || [];
      return hwList.find((h: any) => h.id === homeworkId);
    }
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      let storageKey = existingSubmission?.storage_key;
      let fileName = existingSubmission?.file_name;
      let fileSize = existingSubmission?.file_size;

      if (file) {
        // Shrink a phone photo first, so the 5 MB limit applies to what is stored.
        const upload = await shrinkPhoto(file);
        if (upload.size > 5 * 1024 * 1024) {
          throw new Error("File size must be less than 5MB");
        }

        const timestamp = Date.now();
        const sanitizedFileName = upload.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filePath = `submissions/${homeworkId}/${studentId}/${timestamp}-${sanitizedFileName}`;

        try {
          await files.upload("homework", filePath, upload);
        } catch (uploadError: any) {
          console.error("Storage upload error:", uploadError);
          throw new Error(`Upload failed: ${uploadError.message}`);
        }

        storageKey = filePath;
        fileName = upload.name;
        fileSize = upload.size;
      }

      const { data: rpcData } = await supabase.rpc("get_student_homeworks", {
        p_student_id: studentId,
      });
      const hwList = (rpcData as any)?.homeworks || [];
      const homeworkData = hwList.find((h: any) => h.id === homeworkId);

      const { error } = await supabase.from("homework_submissions").upsert({
        id: existingSubmission?.id,
        homework_id: homeworkId,
        student_id: studentId,
        submission_text: submissionText || null,
        storage_key: storageKey,
        file_name: fileName,
        file_size: fileSize,
        status: "submitted",
        submitted_at: new Date().toISOString(),
        assignment_instructions: homeworkData?.body || null,
      });

      if (error) throw error;

      // Early submission bonus
      const isFirstSubmission = !existingSubmission?.submitted_at;
      const isEarly = homework?.due_date && new Date() < new Date(homework.due_date + 'T23:59:59');

      if (isFirstSubmission && isEarly && homework?.class_id) {
        const { data: existingBonus } = await supabase
          .from("early_submission_rewards")
          .select("id")
          .eq("homework_id", homeworkId)
          .eq("student_id", studentId)
          .maybeSingle();

        if (!existingBonus) {
          const effectiveDate = homework.due_date || dayjs().format("YYYY-MM-DD");
          const month = effectiveDate.slice(0, 7);

          const { data: pointTx } = await supabase
            .from("point_transactions")
            .insert({
              student_id: studentId,
              class_id: homework.class_id,
              homework_id: homeworkId,
              homework_title: homework.title,
              points: 5,
              type: "early_submission",
              // `notes`, not `reason` - point_transactions has no reason column,
              // so this insert was rejected every time it ran.
              notes: "Early submission bonus",
              date: effectiveDate,
              month
            })
            .select("id")
            .single();

          await supabase
            .from("early_submission_rewards")
            .insert({
              homework_id: homeworkId,
              student_id: studentId,
              points_awarded: 5,
              point_transaction_id: pointTx?.id
            });

          // STU-PAGES-R2 (ruling 7, minor 16): no emoji and no exclamation in any band.
          toast.success(studentPagesCopy["streak.earlyBird"].en);
        }
      }
    },
    onSuccess: () => {
      setLockedAt(existingSubmission?.submitted_at ?? "none");
      // Show checkmark animation
      setShowCheckmark(true);
      soundManager.play("questComplete");
      // the hand-in moment (below) carries these words now: it is shown only because this succeeded
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["homework-submission", homeworkId, studentId] });
      queryClient.invalidateQueries({ queryKey: ["homework-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["student-total-points", studentId] });
      setFile(null);
    },
    onError: (error: any) => {
      console.error("Homework submission error:", error);
      const errorMessage = error.message || "Failed to submit homework";
      if (errorMessage.includes("policy")) {
        toast.error("Permission denied. Please make sure you're logged in as a student.");
      } else if (errorMessage.includes("storage")) {
        toast.error("File upload failed. Please check your file and try again.");
      } else {
        toast.error(errorMessage);
      }
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.size > 5 * 1024 * 1024) {
        toast.error("File size must be less than 5MB");
        return;
      }
      setFile(selectedFile);
    }
  };

  const downloadFile = async () => {
    if (!existingSubmission?.storage_key) return;
    let data: Blob;
    try { data = await files.download("homework", existingSubmission.storage_key); }
    catch { toast.error("Failed to download file"); return; }
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = existingSubmission.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isGraded = existingSubmission?.status === "graded";
  const isSent = existingSubmission?.status === "submitted";
  const sending = uploadMutation.isPending;

  return (
    <>
      <HandInMoment
        show={showCheckmark}
        onComplete={() => {
          setShowCheckmark(false);
          onSuccess?.();
        }}
      />
      <div className="min-w-0 space-y-4">
        {isGraded ? (
          <div className="space-y-4">
            {/* Result: the grade as a medallion, then when it was marked. The teacher's name is not on this page. */}
            <div className="flex items-center gap-4 rounded-hec-lg border border-hec-brass/40 bg-hec-surface p-4">
              <span className="relative flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-[3px] border-hec-brass bg-hec-surface px-1 text-center shadow-hec-1">
                <span aria-hidden className="absolute inset-1.5 rounded-full border border-hec-brass/40" />
                {existingSubmission.grade ? (
                  <span className="relative min-w-0 break-words font-sans text-hec-h2 font-semibold leading-tight text-hec-ink">
                    <span className="sr-only">{en("hwd.grade")}: </span>
                    {existingSubmission.grade}
                  </span>
                ) : (
                  <CheckCircle2 aria-hidden className="relative h-7 w-7 text-hec-ink" strokeWidth={1.75} />
                )}
              </span>
              <div className="min-w-0 space-y-1">
                <StatusBadge tone="brass">{en("hwl.badge.graded")}</StatusBadge>
                <p className="text-hec-small tabular-nums text-hec-ink-soft">
                  {existingSubmission.graded_at
                    ? en("hwl.gradedOn", { date: format(new Date(existingSubmission.graded_at), "d MMM") })
                    : en("hwd.markedNoDate")}
                </p>
              </div>
            </div>

            {/* Teacher's words, as written */}
            {existingSubmission.teacher_feedback && (
              <div className="min-w-0 space-y-2">
                <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{en("hwd.teacherSays")}</p>
                <div className="rounded-hec-lg border border-hec-line bg-hec-sunken px-4 py-3">
                  <p className="whitespace-pre-wrap break-words text-hec-body text-hec-ink">{existingSubmission.teacher_feedback}</p>
                </div>
                {!existingReaction && !thanked ? (
                  <button
                    type="button"
                    className={cn(SECONDARY, pressClass, FOCUS)}
                    onClick={() => thankMutation.mutate()}
                    disabled={thankMutation.isPending}
                  >
                    <Heart className="h-4 w-4 shrink-0" aria-hidden />
                    <Bi k="hwd.thanks" />
                  </button>
                ) : (
                  <p className="flex items-center gap-2 text-hec-small text-hec-ink-soft">
                    <Heart className="h-4 w-4 shrink-0" aria-hidden /> {en("hwd.thanked")}
                  </p>
                )}
              </div>
            )}

            {/* What the student sent */}
            {(existingSubmission.submission_text || existingSubmission.file_name) && (
              <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4">
                <p className="mb-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{en("hwd.youSent")}</p>
                {existingSubmission.submission_text && (
                  <RichText html={existingSubmission.submission_text} size="sm" />
                )}
                {existingSubmission.file_name && (
                  <button type="button" onClick={downloadFile} className={cn(SECONDARY, pressClass, FOCUS, "mt-3")}>
                    <FileText className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 whitespace-normal break-words text-left">{existingSubmission.file_name}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* What has been handed in already, and its state */}
            {isSent && (
              <div className="space-y-1 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusBadge tone="success">{en("hwl.badge.handed")}</StatusBadge>
                  {existingSubmission?.submitted_at && (
                    <span className="text-hec-small tabular-nums text-hec-ink-soft">
                      {format(new Date(existingSubmission.submitted_at), "d MMM 'at' h:mm a")}
                    </span>
                  )}
                </div>
                <p className="text-hec-body text-hec-ink">
                  <Bi k="hwd.handedLine" />
                </p>
              </div>
            )}

            <div className="hw-answer-editor min-w-0">
              <Label id={`${answerId}-label`} htmlFor={`${answerId}-text`} className="sr-only">{en("hwd.answer")}</Label>
              <RichTextEditor
                id={`${answerId}-text`}
                ariaLabelledBy={`${answerId}-label`}
                toolbar="minimal"
                value={submissionText}
                onChange={setSubmissionText}
                placeholder={en("hwd.placeholder")}
                fallback={<div className="flex h-40 items-center justify-center rounded-hec-lg border border-hec-line text-hec-ink-soft">{en("hwd.preparing")}</div>}
              />
            </div>

            {/* Photo or file */}
            <div className="space-y-2">
              <input
                id={`submission-file-${homeworkId}`}
                type="file"
                className="sr-only"
                onChange={handleFileChange}
              />
              {file ? (
                <div className="flex items-center gap-3 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint p-3">
                  <FileText className="h-6 w-6 shrink-0 text-hec-leaf" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-normal break-words text-hec-body font-medium text-hec-ink">{file.name}</span>
                    <span className="block text-hec-caption text-hec-ink-soft">{(file.size / 1024).toFixed(0)} KB · {en("hwd.ready")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    disabled={sending || handedLock}
                    className={cn("min-h-hec-target shrink-0 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink hover:bg-hec-sunken disabled:opacity-50", FOCUS)}
                  >
                    {en("hwd.remove")}
                  </button>
                </div>
              ) : (
                <label
                  htmlFor={`submission-file-${homeworkId}`}
                  className={cn(
                    "flex min-h-hec-target cursor-pointer items-center justify-center gap-2 rounded-hec-md border border-dashed border-hec-line-strong bg-hec-surface px-4 py-3 text-center text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hec-ring",
                    pressClass,
                  )}
                >
                  <Upload className="h-5 w-5 shrink-0" aria-hidden />
                  <Bi k="hwd.addFile" />
                  <span className="font-normal text-hec-ink-soft">({en("hwd.upTo")})</span>
                </label>
              )}
              {existingSubmission?.file_name && !file && (
                <button type="button" onClick={downloadFile} className={cn(SECONDARY, pressClass, FOCUS)}>
                  <FileText className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 whitespace-normal break-words text-left">{en("hwd.sentBefore")}: {existingSubmission.file_name}</span>
                </button>
              )}
            </div>

            {/* A send that failed says so in words and offers the same send again; the answer is still here. */}
            {uploadMutation.isError && !sending && (
              <div role="alert" className="flex flex-col gap-3 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="text-hec-body font-semibold text-hec-ink">{en("hwd.failTitle")}</p>
                  <p className="text-hec-small text-hec-ink-soft">{en("hwd.failBody")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => uploadMutation.mutate()}
                  className={cn(SECONDARY, pressClass, FOCUS, "shrink-0 justify-center")}
                >
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden />
                  {en("hwd.retry")}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => uploadMutation.mutate()}
              disabled={sending || handedLock || (!submissionText && !file)}
              className={cn(
                "inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md bg-hec-action px-6 text-hec-body font-medium text-hec-on-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/90 disabled:cursor-not-allowed disabled:opacity-50",
                pressClass,
                FOCUS,
              )}
            >
              {sending ? (
                en("hwd.sending")
              ) : handedLock ? (
                <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />{en("hwl.badge.handed")}</span>
              ) : (
                <Bi k={isSent ? "hwd.sendAgain" : "hwd.send"} viClassName="text-hec-on-action/80" />
              )}
            </button>
            <span role="status" aria-live="polite" className="sr-only">{sending ? en("hwd.sending") : handedLock ? en("hwl.badge.handed") : ""}</span>
            {!submissionText && !file && !handedLock && (
              <p className="-mt-1 text-center text-hec-small text-hec-ink-soft">
                <Bi k="hwd.sendHint" />
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
