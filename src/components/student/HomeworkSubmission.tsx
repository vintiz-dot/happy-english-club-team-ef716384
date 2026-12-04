/**
 * The answer box of one homework (Aurelia STU-DOING, C1 STU-HW). A lesson quiz and a video homework have their own
 * flows; this file's own part is the written answer: text and one photo or file.
 *
 * The written hand-in, as a journey (C1 STU-HW, 30 Nov 2026):
 *   form     the answer and a photo. What is typed is kept on this device as a draft (src/lib/homeworkDraft.ts) and
 *            comes back after closing the dialog or reloading; a chosen photo's NAME is kept too, so the form can ask
 *            for it again (a file is never stored). In the homework dialog the one primary button sits pinned at the
 *            dialog's foot (`sendSlot`): "Write my answer" while there is nothing to send, else "Send to my teacher".
 *   sending  then the hand-in moment, only after the server answered.
 *   waiting  the server confirmed; the saved answer is being read back from the live homework list.
 *   result   "Handed in" with its date and time (Hanoi), the saved text and photo as the database holds them. A reload
 *            shows the same. "Change my answer" opens the form again.
 * A failed upload or save keeps the text AND the chosen file and says which step failed (English, Vietnamese
 * beneath). Try again re-runs it; when the photo was already uploaded and only the save failed, it is not uploaded a
 * second time (the same stored path is handed in, so a retry leaves no second copy). A photo uploaded on a try whose
 * save failed, which the child then removes or replaces, stays in storage: the browser deletes nothing.
 * The instructions read keeps its old rule: when it answers with an error the hand-in still goes through, with no
 * instructions saved, exactly as before.
 *
 * The writes are the ones this form always made, with the same columns and values: the upload under
 * submissions/<homework>/<student>/<time>-<name>, the homework_submissions upsert, and the early-bonus row (its +5 is
 * written by a database trigger). The one get_student_homeworks read inside the send stays because its `body` is the
 * upsert's assignment_instructions; the separate "homework-details" read that duplicated it is gone (its due date
 * and class now come from that same send-time read, or the list's copy of the homework when that read gave nothing).
 *
 * C2 STU (R5 m4, m12, 30 Nov 2026), presentation only: the saved result says "Handed in" once in its box (a leaf tick
 * and the sentence with the time; the sheet's header badge already gives the state), and the buttons are the shared
 * recipes (nova/ivory BUTTON, BUTTON_SECONDARY), the same as the button beside them in the sheet's foot.
 *
 * C4 STU (R7-STUDENT, 1 Dec 2026), presentation and flow only:
 *   S1  a video homework hands in through the same journey: the band's recorder (the easy one only for the young and
 *       early bands), the hand-in moment, the saved result with its time and "Next homework" at the sheet's foot. The
 *       video flow reports its own state (VideoHomeworkSubmission `onPhaseChange`); in a sheet that stays on the saved
 *       result it no longer closes the sheet.
 *   S2  the early-bonus line is no longer a toast fired inside the send (it rose over the sheet's foot while the
 *       moment played, on almost every hand-in, and said "early" on the due day). The send returns what was written
 *       and the saved result says it: "Handed in early" before the due DAY, "Handed in on time" on it, with the points
 *       the row was written with. A sheet that closes after the moment says it as the page shows again. The row and
 *       its rule (first hand-in before 23:59 of the due date) are unchanged.
 *   S3  every toast here gives the Vietnamese only to the bands that read it (as the check-in and the catalogue do).
 *
 * C5 STU (R8-STUDENT, 1 Dec 2026), presentation and flow only; the upload, the upsert, the bonus row and every read
 * keep their arguments:
 *   V1  a video homework gets the sheet's foot too (`sendSlot`, and `asideSlot` for "Choose a video"), so its one
 *       primary is in view at the thumb, and its form reports "form" like the written one.
 *   V2  a failed send has ONE way to send again: the primary reads "Try again"; the panel above it only says what
 *       happened (it had its own Try again, which did the same thing).
 *   V4  a failure is said by its panel (or the too-big line) alone: no toast lands on the sheet's foot beside it.
 *   V5  the panels, the read-back failure, the photo-again and too-big lines and every Try again follow the band's
 *       rule (Bi), like the toasts.
 *   V7  a file that is not a photo is called a file ("Your file did not upload."), chosen from the file itself.
 *
 * C6 STU (R9-STUDENT, 2 Dec 2026), presentation only; the upload, the upsert, the bonus row, the thank-you insert and
 * every read keep their arguments:
 *   W2  a video homework's cue card is told the task the sheet printed, so it is not printed twice.
 *   W3  "Say thank you" sends no toast: the line that replaces the button ("You said thank you") is a status line, and
 *       a thank-you that failed is one line under the button, which stays. Nothing covers the sheet's foot.
 *   W4  the marked result says "Graded" once (the sheet's header badge): its card keeps the grade and the date.
 *   W5  the marked result's lines carry their Vietnamese for the bands that read it.
 *   W6  a failed hand-in says only what is still there (the writing and the file, or the file alone), and the chosen
 *       file's chip is neutral: leaf is for what succeeded, and "ready to send" is not a success.
 *   W10 a saved answer that cannot be read back yet says so in the one failure look (FailPanel, the quiet note).
 *
 * C7 STU (R10-STUDENT, 2 Dec 2026), presentation only; every write and read keeps its arguments:
 *   X4  `taskListen`: the sheet's "What to do" reads the task aloud for the young bands, so a video's recorder does not.
 *   X5  that read-back note is bare inside the leaf "Handed in" box (no warn box nested in it).
 *
 * C9 STU (R12-STUDENT Z7, 2 Dec 2026), presentation only; every write and read keeps its arguments: toasts now sit at
 * the top of the screen, over the sheet's close button, so nothing here raises one while a sheet is up. The child's
 * own file that does not open says so in a line under it, with Try again (FileOpen, as the teacher's files do), and
 * shows "Opening…" while it is read; the early-bonus line, when the child is already changing the answer as the
 * hand-in moment ends, is said in the form (the leaf box at its top) instead of a toast. A sheet that closes after
 * the moment still says it as a toast, over the page and no longer over a sheet.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload, FileText, Heart, CheckCircle2, RotateCw, ImageOff, PencilLine, AlertCircle, Star } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text";
import { RichText } from "@/components/homework/RichText";
import { soundManager } from "@/lib/soundManager";
import { StatusBadge, SkeletonText } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HandInMoment } from "./HandInMoment";
import { pressClass } from "@/components/fx/Pressable";
import { useMotionLevel } from "@/components/fx/motion";
import { BUTTON, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { isShrinkablePhoto, shrinkPhoto } from "@/lib/shrinkPhoto";
import { hasAnswerText, useHomeworkDraft, useInitialDraft } from "@/lib/homeworkDraft";
import { handedWhen } from "@/components/student/homework/handedWhen";
import { FailPanel } from "@/components/student/homework/FailPanel";
import { FileOpenFailed, FileOpening, useFileOpen } from "@/components/student/homework/FileOpen";
import { CAPTION_VI, shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import VideoHomeworkSubmission, { useVideoHomework, type VideoHandInPhase } from "@/components/video-homework/VideoHomeworkSubmission";
import LessonQuizPlayer, { useLessonQuiz } from "@/components/homework/LessonQuizPlayer";

/** Which state the written answer box is in, so the dialog can put the right actions at its foot. */
export type SubmissionPhase = "loading" | "form" | "waiting" | "result" | "graded" | "other";

interface HomeworkSubmissionProps {
  homeworkId: string;
  studentId: string;
  existingSubmission?: any;
  /** after the hand-in moment, when the flow does not stay on the saved result (a page holding a copy closes, as before) */
  onSuccess?: () => void;
  /** the written and the video flow stay on the saved result after the hand-in moment instead of calling onSuccess */
  stayOnResult?: boolean;
  /** the homework as the live list holds it: its due date and class when the send-time read gives nothing */
  homework?: any;
  /** where the one primary button goes (the dialog's pinned foot); not given = drawn in the form, as before */
  sendSlot?: HTMLElement | null;
  /** where a secondary goes beside that primary (a video's "Choose a video"); not given = in the form */
  asideSlot?: HTMLElement | null;
  /** told whenever the state changes (form, waiting, result, graded, written or video; "other" for a quiz) */
  onPhaseChange?: (phase: SubmissionPhase) => void;
  /** the live homework list's last read failed, and its retry (the saved result is read back from that list) */
  listFailed?: boolean;
  listRetrying?: boolean;
  onRetryList?: () => void;
  /**
   * The task the page around this has already printed (a video homework's cue card does not print it again, R9 W2).
   * Not given: the given `homework`'s body, which the homework sheet prints as "1 What to do"; neither: as before.
   */
  taskShown?: string | null;
  /**
   * The page that printed the task also reads it aloud (the homework sheet's "Listen to the task" for the young
   * bands, R10 X4): a video homework's recorder then offers no Listen of its own for the same words. Not given: as before.
   */
  taskListen?: boolean;
}

/** The secondary button of the system (nova/ivory), small, for the small actions of the form. */
const SECONDARY = cn(BUTTON_SECONDARY, "max-w-full px-4 text-hec-small");


/**
 * The one primary button of the dialog: the same recipe as the dialog's own primary beside it. C3 STU (R6 N1): in the
 * sheet's foot on a phone it fills its own row (the slot is the row's full width), so "Write my answer" and "Send to
 * my teacher" stay on one line each, the Vietnamese centred beneath; from `sm` it is as wide as its words.
 */
const PRIMARY = cn(BUTTON, "w-full py-2 text-center bg-hec-action text-hec-on-action hover:bg-hec-action/90");

const MAX_BYTES = 5 * 1024 * 1024;

type SendStage = "upload" | "save" | "tooBig" | "other";
type StagedError = Error & { stage: SendStage };

function stagedError(stage: SendStage, cause?: unknown): StagedError {
  const message = cause && typeof cause === "object" && "message" in cause ? String((cause as { message: unknown }).message) : stage;
  const e = new Error(message) as StagedError;
  e.stage = stage;
  return e;
}
const stageOf = (error: unknown): SendStage =>
  error && typeof error === "object" && "stage" in error ? ((error as StagedError).stage ?? "other") : "other";

const IMAGE_FILE = /\.(jpe?g|png|webp|gif)$/i;

/**
 * A photo is called a photo; anything else the child chose (a PDF, a document) a file (C5 STU, R8 V7). By name too
 * for a phone's own photo formats (an iPhone's .heic), which the browser cannot show but which are still photos.
 */
const PHOTO_NAME = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const isPhoto = (name: string | null | undefined, type?: string) => (type ?? "").startsWith("image/") || PHOTO_NAME.test(name ?? "");

/**
 * What a failed step says, in the school's words; "photo" or "file" by what was chosen (R8 V7), and "your writing"
 * only when there is some (R9 W6: a hand-in with only a file said "Your writing and the file ... are still here"
 * over an empty answer box).
 */
function failWords(stage: SendStage, photo: boolean, writing: boolean): { title: StudentCopyKey; body: StudentCopyKey | null } {
  if (stage === "upload") {
    return photo
      ? { title: "hwd.failUploadTitle", body: writing ? "hwd.failUploadBody" : "hwd.failUploadOnlyBody" }
      : { title: "hwd.failUploadFileTitle", body: writing ? "hwd.failUploadFileBody" : "hwd.failUploadFileOnlyBody" };
  }
  if (stage === "save") {
    const body: StudentCopyKey = photo
      ? writing ? "hwd.failSaveBody" : "hwd.failSaveOnlyBody"
      : writing ? "hwd.failSaveFileBody" : "hwd.failSaveFileOnlyBody";
    return { title: "hwd.failSaveTitle", body };
  }
  if (stage === "tooBig") return { title: "hwd.tooBig", body: null };
  return { title: "hwd.failTitle", body: "hwd.failBody" };
}

/** The early-bonus row this hand-in wrote, for the saved result's line (C4 STU, R7 S2). */
interface BonusWritten {
  points: number;
  /** handed in before the due DAY (Hanoi): "early"; on the due day itself: "on time" */
  early: boolean;
}

export default function HomeworkSubmission(props: HomeworkSubmissionProps) {
  const { en } = useCopy();
  // A video homework has its own flow (record, send, teacher-approved report).
  // Until the video migration is applied the lookup fails and this falls
  // through to the written form, exactly as before.
  const { data: video, isLoading } = useVideoHomework(props.homeworkId, props.studentId);
  // A lesson review quiz (set by an approved lesson report) is answered in the app and marked by the database.
  const { data: quiz, isLoading: quizLoading } = useLessonQuiz(props.homeworkId, props.studentId);
  const kind = isLoading || quizLoading ? "loading" : quiz ? "quiz" : video?.submission_type === "video" ? "video" : "written";
  const { onPhaseChange } = props;
  // the written form and the video flow report their own states; while the lookups run it is "loading", a quiz "other"
  useEffect(() => {
    if (kind === "loading") onPhaseChange?.("loading");
    else if (kind === "quiz") onPhaseChange?.("other");
  }, [kind, onPhaseChange]);
  // C4 STU (R7 S1): the video's states map onto the sheet's: waiting, the saved result and the teacher's report are the
  // written flow's own phases. C5 STU (R8 V1): its form is "form" too, now that its one primary is at the sheet's foot.
  const onVideoPhase = useCallback((p: VideoHandInPhase) => onPhaseChange?.(p), [onPhaseChange]);
  // a skeleton the size of the answer box (not nothing), so the dialog does not jump when the lookups end
  if (kind === "loading") return <SkeletonText lines={4} label={en("hwd.preparing")} />;
  if (kind === "quiz" && quiz) {
    return <LessonQuizPlayer homeworkId={props.homeworkId} studentId={props.studentId} quiz={quiz} />;
  }
  if (kind === "video") {
    return (
      <VideoHomeworkSubmission
        homeworkId={props.homeworkId}
        studentId={props.studentId}
        // the sheet that stays on the saved result keeps it ("Next homework" at its foot); a page holding a copy of
        // the homework closes after the moment, as the written flow does. No `kid`: the recorder follows the band.
        onSuccess={props.stayOnResult ? undefined : props.onSuccess}
        onPhaseChange={onVideoPhase}
        // C5 STU (R8 V1): the sheet's foot holds the recorder's one primary, and "Choose a video" beside it
        sendSlot={props.sendSlot}
        asideSlot={props.asideSlot}
        // C6 STU (R9 W2): the page has printed the task (the sheet: its body as "1 What to do", none when the body is
        // empty; the older list passes its own); the recorder's cue card does not print it again. Neither: as before.
        taskShown={props.taskShown !== undefined ? props.taskShown : props.homework ? (props.homework.body ?? null) : undefined}
        // C7 STU (R10 X4): the sheet's "What to do" has its own Listen for the young bands
        taskListen={props.taskListen}
      />
    );
  }
  return <WrittenHomeworkSubmission {...props} />;
}

/**
 * The child's own handed-in file as a button: its name, and "Opening…" under it while it is read (Z7). One recipe for
 * the three places it shows (the saved result, the marked result, the form's "Sent before").
 */
function OwnFileButton({ onOpen, opening, children }: { onOpen: () => void; opening: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onOpen} aria-busy={opening || undefined} className={cn(SECONDARY, pressClass, FOCUS)}>
      <FileText className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 whitespace-normal break-words text-left">
        {children}
        {opening && <FileOpening className="block text-hec-caption font-normal text-hec-ink-soft" />}
      </span>
    </button>
  );
}

/** The handed-in photo, read back from storage, with the file's own button beside it. */
function SavedFile({
  storageKey,
  fileName,
  onOpen,
  opening = false,
  failed = null,
}: {
  storageKey: string | null;
  fileName: string;
  onOpen: () => void;
  /** Z7: the file is being read */
  opening?: boolean;
  /** Z7: the line saying it did not open (with Try again), under the button */
  failed?: ReactNode;
}) {
  const { en, vi, beneath } = useCopy();
  const isImage = IMAGE_FILE.test(fileName) || IMAGE_FILE.test(storageKey ?? "");
  const [broken, setBroken] = useState(false);
  const { data: url, isLoading, isError } = useQuery({
    queryKey: ["homework-submission-photo", storageKey],
    queryFn: () => files.signedUrl("homework", storageKey as string, 3600),
    enabled: isImage && !!storageKey,
    staleTime: 50 * 60 * 1000,
    retry: false,
  });
  return (
    <div className="space-y-2">
      {isImage && storageKey ? (
        isLoading ? (
          <div role="status" className="hec-skeleton h-40 w-full max-w-sm rounded-hec-md bg-hec-sunken">
            <span className="sr-only">{en("hwd.photoLoading")}</span>
          </div>
        ) : url && !isError && !broken ? (
          <img
            src={url}
            alt={en("hwd.photoAlt")}
            onError={() => setBroken(true)}
            className="block max-h-80 w-auto max-w-full rounded-hec-md border border-hec-line bg-hec-sunken object-contain"
          />
        ) : (
          <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
            <ImageOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              {en("hwd.photoNotShown")}
              {beneath && <span lang="vi" className="block text-hec-caption">{vi("hwd.photoNotShown")}</span>}
            </span>
          </p>
        )
      ) : null}
      <OwnFileButton onOpen={onOpen} opening={opening}>
        {fileName}
      </OwnFileButton>
      {failed}
    </div>
  );
}

function WrittenHomeworkSubmission({
  homeworkId,
  studentId,
  existingSubmission,
  onSuccess,
  stayOnResult = false,
  homework,
  sendSlot,
  onPhaseChange,
  listFailed = false,
  listRetrying = false,
  onRetryList,
}: HomeworkSubmissionProps) {
  const isGraded = existingSubmission?.status === "graded";
  const isSent = existingSubmission?.status === "submitted";
  const baseline: string = existingSubmission?.submission_text || "";
  const restored = useInitialDraft(studentId, homeworkId, existingSubmission?.submitted_at);

  const [submissionText, setSubmissionText] = useState<string>(restored ? restored.text : baseline);
  const [file, setFile] = useState<File | null>(null);
  /** the name of a photo chosen before a close or reload: the file itself is gone, so the form asks for it again */
  const [photoAgain, setPhotoAgain] = useState<string | null>(restored?.photoName ?? null);
  const [tooBig, setTooBig] = useState(false);
  const [thanked, setThanked] = useState(false);
  const [showMoment, setShowMoment] = useState(false);
  /** the early bonus this visit's first hand-in wrote (R7 S2): said in the saved result, not over the sheet's foot */
  const [bonus, setBonus] = useState<BonusWritten | null>(null);
  // A handed-in answer opens on its saved result; an unsent draft (or nothing handed in yet) opens the form.
  const [editing, setEditing] = useState<boolean>(!isSent || !!restored);
  /** set by a hand-in this visit: the submitted_at the list held BEFORE it ("none" when there was none) */
  const [sentFrom, setSentFrom] = useState<string | null>(null);
  /** the photo already stored by an attempt whose save then failed: Try again hands this in, without uploading again */
  const uploaded = useRef<{ file: File; storageKey: string; fileName: string; fileSize: number } | null>(null);
  const queryClient = useQueryClient();
  const answerId = useId();
  const answerBox = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const focusTarget = useRef<HTMLParagraphElement>(null);
  const motion = useMotionLevel();
  const { en, vi, beneath } = useCopy();
  /** A toast in the student copy: the Vietnamese beneath only for the bands that read it (C4 STU, R7 S3). */
  const sayLine = (k: StudentCopyKey, vars?: Record<string, string | number>) =>
    beneath ? { description: vi(k, vars) } : undefined;

  const landed = sentFrom !== null && (existingSubmission?.submitted_at ?? "none") !== sentFrom;
  const phase: SubmissionPhase = isGraded
    ? "graded"
    : editing
      ? "form"
      : sentFrom !== null && !landed
        ? "waiting"
        : isSent
          ? "result"
          : "form";

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  const draft = useHomeworkDraft({
    studentId,
    homeworkId,
    text: submissionText,
    photoName: file ? file.name : photoAgain,
    baseline,
    enabled: phase === "form",
  });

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
      // the client answers a refusal with { error } (it does not throw): "sent" is said only when it was
      const { error } = await supabase.from("feedback_reactions").insert({
        submission_id: existingSubmission.id,
        student_id: studentId,
      });
      if (error) throw error;
    },
    // C6 STU (R9 W3): no toast either way. The line that replaces the button says it was sent (a status line, so it is
    // heard); a failure is one line under the button, which stays for another go. A toast repeated the line and lay
    // over the sheet's foot, its only control, for four seconds.
    onSuccess: () => {
      setThanked(true);
      soundManager.play("success");
    },
    onError: (error: unknown) => {
      console.error("Thank you not sent:", error);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (): Promise<{ before: string; bonus: BonusWritten | null }> => {
      // what the list held before this hand-in: the saved result shows once the list has moved on from it
      const before: string = existingSubmission?.submitted_at ?? "none";
      let storageKey = existingSubmission?.storage_key;
      let fileName = existingSubmission?.file_name;
      let fileSize = existingSubmission?.file_size;

      if (file) {
        const done = uploaded.current;
        if (done && done.file === file) {
          // the photo went up on an earlier try and only the save failed: hand in that stored copy
          storageKey = done.storageKey;
          fileName = done.fileName;
          fileSize = done.fileSize;
        } else {
          // Shrink a phone photo first, so the 5 MB limit applies to what is stored.
          const upload = await shrinkPhoto(file);
          if (upload.size > MAX_BYTES) throw stagedError("tooBig");

          const timestamp = Date.now();
          const sanitizedFileName = upload.name.replace(/[^a-zA-Z0-9.-]/g, "_");
          const filePath = `submissions/${homeworkId}/${studentId}/${timestamp}-${sanitizedFileName}`;

          try {
            await files.upload("homework", filePath, upload);
          } catch (uploadError: unknown) {
            console.error("Storage upload error:", uploadError);
            throw stagedError("upload", uploadError);
          }

          uploaded.current = { file, storageKey: filePath, fileName: upload.name, fileSize: upload.size };
          storageKey = filePath;
          fileName = upload.name;
          fileSize = upload.size;
        }
      }

      // Kept on purpose: this read's `body` is the upsert's assignment_instructions (the instructions as they are at
      // the moment of the hand-in), so it cannot be dropped without changing what is written.
      let homeworkData: any;
      try {
        const { data: rpcData } = await supabase.rpc("get_student_homeworks", {
          p_student_id: studentId,
        });
        const hwList = (rpcData as any)?.homeworks || [];
        homeworkData = hwList.find((h: any) => h.id === homeworkId);
      } catch (readError: unknown) {
        throw stagedError(file ? "save" : "other", readError);
      }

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

      if (error) throw stagedError(file ? "save" : "other", error);

      // The server holds the hand-in now: the draft and the stored-photo memory are done with.
      draft.clear();
      uploaded.current = null;

      // Early submission bonus. A hiccup here never turns a saved hand-in into "it was not sent".
      let bonusWritten: BonusWritten | null = null;
      try {
        const dueSource = homeworkData ?? homework;
        const isFirstSubmission = !existingSubmission?.submitted_at;
        const isEarly = dueSource?.due_date && new Date() < new Date(dueSource.due_date + "T23:59:59");

        if (isFirstSubmission && isEarly && dueSource?.class_id) {
          const { data: existingBonus } = await supabase
            .from("early_submission_rewards")
            .select("id")
            .eq("homework_id", homeworkId)
            .eq("student_id", studentId)
            .maybeSingle();

          if (!existingBonus) {
            const { error: bonusInsertError } = await supabase
              .from("early_submission_rewards")
              .insert({
                homework_id: homeworkId,
                student_id: studentId,
                points_awarded: 5
                // The +5 points row is written by a database trigger on this insert (migration 20261130090000):
                // a student's login may not write points itself.
              });

            // STU-PAGES-R2 (ruling 7, minor 16): no emoji and no exclamation in any band. Said only when the row
            // was written (a refused insert answers { error }), so the child is never told of an early bird it lost.
            // C4 STU (R7 S2): said by the saved result after the moment, not as a toast here; "early" only before the
            // due DAY, "on time" on the day itself, on the same clock as the rule above (the device's, so the word and
            // the bonus never disagree). The points are the row's own (5, above).
            if (!bonusInsertError) {
              bonusWritten = { points: 5, early: new Date() < new Date(String(dueSource.due_date).slice(0, 10) + "T00:00:00") };
            } else {
              console.error("Early bonus not recorded:", bonusInsertError);
            }
          }
        }
      } catch (bonusError: unknown) {
        console.error("Early bonus check failed:", bonusError);
      }
      return { before, bonus: bonusWritten };
    },
    onSuccess: ({ before, bonus: written }) => {
      if (written) setBonus(written);
      setSentFrom(before);
      setEditing(false);
      setFile(null);
      setPhotoAgain(null);
      setTooBig(false);
      // the hand-in moment: shown only because the server answered
      setShowMoment(true);
      soundManager.play("questComplete");
      // the one refresh of the list: the saved result is read back from it
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["homework-submission", homeworkId, studentId] });
      queryClient.invalidateQueries({ queryKey: ["homework-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["student-total-points", studentId] });
    },
    onError: (error: unknown) => {
      // STU-PAGES-R3 (m17): the child is never shown the server's own words (in English, "Permission denied ...").
      // The in-form alert below says which step failed, and the primary then reads "Try again" (C5 STU, R8 V2). No
      // toast beside it (R8 V4: it landed on the sheet's foot and a screen reader heard it twice). The server's text
      // stays in the console for whoever looks into it.
      console.error("Homework submission error:", error);
      if (stageOf(error) === "tooBig") {
        // the file must change: it is taken off, the form says why (the text stays)
        setFile(null);
        setPhotoAgain(null);
        uploaded.current = null;
        setTooBig(true);
      }
    },
  });

  const sending = uploadMutation.isPending;
  const failedStage: SendStage | null = uploadMutation.isError && !sending ? stageOf(uploadMutation.error) : null;

  // a failure is said where the child's eyes are: the alert scrolls into view (it is also announced)
  useEffect(() => {
    if (!failedStage || failedStage === "tooBig") return;
    alertRef.current?.scrollIntoView({ block: "nearest", behavior: motion === "full" ? "smooth" : "auto" });
  }, [failedStage, motion]);

  // after a hand-in, focus goes to the "Handed in" line that replaced the form (the Send button is gone)
  useEffect(() => {
    if (sentFrom === null || showMoment) return;
    if (phase !== "waiting" && phase !== "result") return;
    focusTarget.current?.focus({ preventScroll: false });
  }, [phase, sentFrom, showMoment]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    // so the same photo can be chosen again after Remove
    e.target.value = "";
    if (!selectedFile) return;
    // A phone photo is shrunk before it is uploaded and checked again then, so only a file that cannot be shrunk is
    // refused here for its size.
    if (selectedFile.size > MAX_BYTES && !isShrinkablePhoto(selectedFile.type, selectedFile.size)) {
      // said by the line under the photo box alone (R8 V4)
      setTooBig(true);
      return;
    }
    setTooBig(false);
    uploaded.current = null;
    if (uploadMutation.isError) uploadMutation.reset();
    setFile(selectedFile);
    setPhotoAgain(null);
  };

  const removeFile = () => {
    setFile(null);
    setPhotoAgain(null);
    uploaded.current = null;
    // the failure was about the file that is gone: its panel goes with it
    if (uploadMutation.isError) uploadMutation.reset();
  };

  // Z7: the child's own file: read and handed over as before (the same bucket and path); "Opening…" while it is read,
  // and a failure is said in a line under the file with Try again, never in a toast over the sheet's close button
  const ownFile = useFileOpen();
  const downloadFile = () => {
    if (!existingSubmission?.storage_key) return;
    void ownFile.open("own", existingSubmission.storage_key, existingSubmission.file_name || "file");
  };
  const ownFileOpening = ownFile.opening === "own";
  const ownFileFailed = ownFile.failed === "own" ? <FileOpenFailed onRetry={downloadFile} className="mt-2" /> : null;

  const canSend = hasAnswerText(submissionText) || !!file;
  const send = () => uploadMutation.mutate();

  /** "Write my answer": bring the answer box into view and put the cursor in it */
  const goToAnswer = () => {
    answerBox.current?.scrollIntoView({ block: "center", behavior: motion === "full" ? "smooth" : "auto" });
    const box = document.getElementById(`${answerId}-text`) ?? answerBox.current?.querySelector<HTMLElement>("[contenteditable='true'], textarea");
    box?.focus({ preventScroll: true });
  };

  const pinned = sendSlot !== undefined;
  /** a send failed (not for the file's size): the one primary is how to send again (R8 V2) */
  const retrying = !!failedStage && failedStage !== "tooBig";
  const sendLabel = sending ? (
    <Bi k="hwd.sending" viClassName="text-hec-on-action/80" />
  ) : (
    <>
      {retrying && <RotateCw className="h-5 w-5 shrink-0" aria-hidden />}
      <Bi k={retrying ? "hwd.retry" : isSent ? "hwd.sendAgain" : "hwd.send"} viClassName="text-hec-on-action/80" />
    </>
  );
  const sendButton =
    pinned && !canSend && !sending ? (
      <button type="button" onClick={goToAnswer} className={cn(PRIMARY, pressClass, FOCUS, "sm:w-auto")}>
        <PencilLine className="h-5 w-5 shrink-0" aria-hidden />
        <Bi k="hwd.write" viClassName="text-hec-on-action/80" />
      </button>
    ) : (
      <button
        type="button"
        onClick={send}
        disabled={sending || !canSend}
        aria-describedby={!canSend ? `${answerId}-hint` : undefined}
        className={cn(PRIMARY, pressClass, FOCUS, pinned && "sm:w-auto")}
      >
        {sendLabel}
      </button>
    );
  const sendBar = (
    <>
      {sendButton}
      <span role="status" aria-live="polite" className="sr-only">{sending ? en("hwd.sending") : ""}</span>
    </>
  );

  const momentLayer = (
    <HandInMoment
      show={showMoment}
      onComplete={() => {
        setShowMoment(false);
        // The moment never blocks taps (C2 STU, R5 M1): a child who already pressed "Change my answer" while it was up
        // is editing, so the dialog is not closed under them (the latest render's `editing`: HandInMoment keeps the
        // newest onComplete).
        const closes = !stayOnResult && !editing && !!onSuccess;
        if (closes) onSuccess?.();
        // C4 STU (R7 S2): when the saved result will not be seen because the sheet closes after the moment, the bonus
        // line is said as a toast now, after the moment, never over it. C9 STU (R12 Z7): a child already changing the
        // answer sees it in the form instead (a toast now sits on the sheet's close button)
        if (bonus && closes) {
          const k: StudentCopyKey = bonus.early ? "hwd.bonusEarly" : "hwd.bonusOnTime";
          toast.success(en(k, { n: bonus.points }), sayLine(k, { n: bonus.points }));
        }
      }}
    />
  );

  /** The early bonus this visit's hand-in wrote, as one quiet line in the saved result (R7 S2). */
  const bonusLine = bonus ? (
    <p className="flex items-start gap-2 text-hec-small text-hec-ink">
      <Star className="mt-0.5 h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
      <Bi k={bonus.early ? "hwd.bonusEarly" : "hwd.bonusOnTime"} vars={{ n: bonus.points }} viClassName="text-hec-caption" />
    </p>
  ) : null;

  const when = handedWhen(existingSubmission?.submitted_at);
  /**
   * when it was marked: "Tue 1 Dec", and "1/12" beneath for the bands that read Vietnamese (R9 W5). C11 STU (R14 B6):
   * the one day line (homeworkLook `shortDate` / `shortDateVi`), the list card's "Graded Tue 1 Dec"; it was "1 Dec".
   */
  const gradedAt = existingSubmission?.graded_at ? new Date(existingSubmission.graded_at) : null;
  const gradedOn = gradedAt && !Number.isNaN(gradedAt.getTime()) ? { en: shortDate(gradedAt), vi: shortDateVi(gradedAt) } : null;
  const thankedNow = !!existingReaction || thanked;

  if (isGraded) {
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-4">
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
            {/* R9 W4: "Graded" is said once, by the sheet's header badge; here the date (R9 W5: and its Vietnamese) */}
            <p className="min-w-0 text-hec-small tabular-nums text-hec-ink-soft">
              <span>{gradedOn ? en("hwl.gradedOn", { date: gradedOn.en }) : en("hwd.markedNoDate")}</span>
              {beneath && (
                <span lang="vi" className="block text-hec-caption">
                  {gradedOn ? vi("hwl.gradedOn", { date: gradedOn.vi }) : vi("hwd.markedNoDate")}
                </span>
              )}
            </p>
          </div>

          {/* Teacher's words, as written */}
          {existingSubmission.teacher_feedback && (
            <div className="min-w-0 space-y-2">
              <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                <Bi k="hwd.teacherSays" viClassName={CAPTION_VI} />
              </p>
              <div className="rounded-hec-lg border border-hec-line bg-hec-sunken px-4 py-3">
                <p className="whitespace-pre-wrap break-words text-hec-body text-hec-ink">{existingSubmission.teacher_feedback}</p>
              </div>
              {/* R9 W3: the button, then one line: "You said thank you" (a status line, heard when it appears) or, after
                  a failed try, why it was not sent (the button stays for another go). No toast. */}
              <div className="min-w-0">
                {!thankedNow && (
                  <button
                    type="button"
                    className={cn(SECONDARY, pressClass, FOCUS)}
                    onClick={() => thankMutation.mutate()}
                    disabled={thankMutation.isPending}
                  >
                    <Heart className="h-4 w-4 shrink-0" aria-hidden />
                    <Bi k={thankMutation.isPending ? "hwd.sending" : "hwd.thanks"} viClassName="text-hec-caption" />
                  </button>
                )}
                <p role="status" className="text-hec-small text-hec-ink-soft">
                  {thankedNow ? (
                    <span className="flex items-start gap-2">
                      <Heart className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <Bi k="hwd.thanked" className="min-w-0" viClassName="text-hec-caption" />
                    </span>
                  ) : null}
                </p>
                {thankMutation.isError && !thankedNow && (
                  <p role="alert" className="mt-2 flex items-start gap-2 text-hec-small text-hec-ink">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden />
                    <Bi k="hwd.thankFail" className="min-w-0" viClassName="text-hec-caption" />
                  </p>
                )}
              </div>
            </div>
          )}

          {/* What the student sent */}
          {(existingSubmission.submission_text || existingSubmission.file_name) && (
            <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4">
              <p className="mb-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                <Bi k="hwd.youSent" viClassName={CAPTION_VI} />
              </p>
              {existingSubmission.submission_text && (
                <RichText html={existingSubmission.submission_text} size="sm" />
              )}
              {existingSubmission.file_name && (
                <div className="mt-3">
                  <OwnFileButton onOpen={downloadFile} opening={ownFileOpening}>
                    {existingSubmission.file_name}
                  </OwnFileButton>
                  {ownFileFailed}
                </div>
              )}
            </div>
          )}
        </div>
      </>
    );
  }

  /**
   * The "Handed in" line, focused after a hand-in so a screen reader hears it. Said once (R5 m4): a leaf tick and the
   * sentence, with the time on the saved result ("Handed in Mon 30 Nov, 13:11"), no badge beside it.
   */
  const withTime = phase === "result" && !!when;
  const handedLine = (
    <p ref={focusTarget} tabIndex={-1} className="flex items-start gap-2 rounded-hec-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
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

  if (phase === "waiting") {
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-3 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
          {handedLine}
          {bonusLine}
          {listFailed ? (
            // R9 W10: the one failure look; the quiet note, because the answer IS handed in (the line above says so).
            // R10 X5: bare, inside the leaf box (not a warn box nested in it)
            <FailPanel tone="warn" bare title="hwd.readbackFailTitle" onRetry={onRetryList} retrying={listRetrying} />
          ) : (
            <SkeletonText lines={2} label={en("hwd.waiting")} />
          )}
        </div>
      </>
    );
  }

  if (phase === "result") {
    const savedText: string = existingSubmission?.submission_text || "";
    return (
      <>
        {momentLayer}
        <div className="min-w-0 space-y-4">
          <div className="space-y-1 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
            {handedLine}
            <p className="text-hec-body text-hec-ink">
              <Bi k="hwd.handedLine" />
            </p>
            {bonusLine && <div className="pt-1">{bonusLine}</div>}
          </div>
          {(hasAnswerText(savedText) || existingSubmission?.file_name) && (
            <div className="min-w-0 space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4">
              <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                <Bi k="hwd.youSent" viClassName={CAPTION_VI} />
              </p>
              {hasAnswerText(savedText) && <RichText html={savedText} size="sm" />}
              {existingSubmission?.file_name && (
                <SavedFile
                  storageKey={existingSubmission.storage_key ?? null}
                  fileName={existingSubmission.file_name}
                  onOpen={downloadFile}
                  opening={ownFileOpening}
                  failed={ownFileFailed}
                />
              )}
            </div>
          )}
          <button type="button" onClick={() => setEditing(true)} className={cn(SECONDARY, pressClass, FOCUS)}>
            <PencilLine className="h-4 w-4 shrink-0" aria-hidden />
            <Bi k="hwd.change" />
          </button>
        </div>
      </>
    );
  }

  // phase === "form"
  const fail =
    failedStage && failedStage !== "tooBig" ? failWords(failedStage, isPhoto(file?.name, file?.type), hasAnswerText(submissionText)) : null;
  const againKey: StudentCopyKey = isPhoto(photoAgain) ? "hwd.photoAgain" : "hwd.fileAgain";
  return (
    <>
      {momentLayer}
      <div className="min-w-0 space-y-4">
        {/* What has been handed in already, and its state (changing it and sending again) */}
        {isSent && (
          <div className="space-y-1 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <StatusBadge tone="success">{en("hwl.badge.handed")}</StatusBadge>
              {when && (
                <span className="text-hec-small tabular-nums text-hec-ink-soft">
                  <span>{when.en}</span>
                  {beneath && <span lang="vi" className="block text-hec-caption">{when.vi}</span>}
                </span>
              )}
            </div>
            <p className="text-hec-body text-hec-ink">
              <Bi k="hwd.handedLine" />
            </p>
            {/* Z7: the bonus this visit's hand-in wrote, when the child was already changing the answer as the moment
                ended (said here, not in a toast over the sheet's close button) */}
            {bonusLine && <div className="pt-1">{bonusLine}</div>}
          </div>
        )}
        {/* (the list has not caught up with the hand-in yet: the bonus line on its own, in the same leaf box) */}
        {!isSent && bonusLine && (
          <div className="rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint px-4 py-3">{bonusLine}</div>
        )}

        {restored && hasAnswerText(restored.text) && submissionText === restored.text && (
          <p className="text-hec-small text-hec-ink-soft">
            <Bi k="hwd.draftRestored" viClassName="text-hec-caption" />
          </p>
        )}

        <div ref={answerBox} className="hw-answer-editor min-w-0 scroll-mt-4 scroll-mb-24">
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
            disabled={sending}
          />
          {photoAgain && !file && (
            <p role="status" className="flex items-start gap-2 rounded-hec-md border border-hec-line-strong bg-hec-sunken px-4 py-3 text-hec-small text-hec-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <Bi k={againKey} vars={{ name: photoAgain }} className="min-w-0 whitespace-normal break-words" viClassName="text-hec-caption" />
            </p>
          )}
          {file ? (
            // R9 W6: neutral, not the leaf success look: nothing has been sent yet (and a send may just have failed)
            <div className="flex items-center gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-3">
              <FileText className="h-6 w-6 shrink-0 text-hec-ink-soft" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block whitespace-normal break-words text-hec-body font-medium text-hec-ink">{file.name}</span>
                <span className="block text-hec-caption text-hec-ink-soft">
                  {(file.size / 1024).toFixed(0)} KB · {en("hwd.ready")}
                  {beneath && <span lang="vi" className="block">{vi("hwd.ready")}</span>}
                </span>
              </span>
              <button
                type="button"
                onClick={removeFile}
                disabled={sending}
                className={cn("min-h-hec-target shrink-0 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink hover:bg-hec-raised disabled:opacity-50", FOCUS)}
              >
                <Bi k="hwd.remove" viClassName="text-hec-caption" />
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
          {tooBig && (
            <p role="alert" className="flex items-start gap-2 text-hec-small text-hec-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden />
              <Bi k="hwd.tooBig" className="min-w-0" viClassName="text-hec-caption" />
            </p>
          )}
          {existingSubmission?.file_name && !file && (
            <div>
              <OwnFileButton onOpen={downloadFile} opening={ownFileOpening}>
                {en("hwd.sentBefore")}: {existingSubmission.file_name}
                {beneath && <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{vi("hwd.sentBefore")}</span>}
              </OwnFileButton>
              {ownFileFailed}
            </div>
          )}
        </div>

        {/* A send that failed says which step failed; the answer and the photo stay, and the one primary below (or at the
            sheet's foot) now reads "Try again" (R8 V2). The panel is the only thing that says it (V4). */}
        {fail && <FailPanel ref={alertRef} title={fail.title} body={fail.body} className="scroll-mb-24" />}

        {!canSend && (
          <p id={`${answerId}-hint`} className="text-center text-hec-small text-hec-ink-soft">
            <Bi k="hwd.sendHint" />
          </p>
        )}

        {/* The one primary button: pinned at the dialog's foot when the dialog gives a place for it, else here. */}
        {pinned ? (sendSlot ? createPortal(sendBar, sendSlot) : null) : sendBar}
      </div>
    </>
  );
}
