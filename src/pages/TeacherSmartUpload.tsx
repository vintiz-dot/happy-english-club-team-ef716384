/**
 * TeacherSmartUpload — the OCR ingestion cockpit.
 *
 * Workflow 1 (Student Work): photograph physical work → Google Cloud Vision
 * reads it → the student is auto-identified from the page → the file is
 * routed to their directory → teacher reviews/approves with notes → the
 * student sees it on their profile.
 *
 * Workflow 2 (Vocab Scan): photograph a handwritten vocabulary page →
 * Vision extracts [word, meaning, example] → grammar is validated → Google
 * Custom Search fetches 2-3 images per word → new words land in the
 * student's personal word bank with points auto-awarded.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { useAuth } from "@/hooks/useAuth";
import { fetchAccessibleClasses } from "@/lib/teacherAccess";
import Layout from "@/components/Layout";
import { Page, PageHeader, Section, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { toast } from "sonner";
import { showSeal } from "@/components/fx/showSeal";
import { useMotionLevel } from "@/components/fx/motion";
import { ContextPickers } from "@/components/smart-upload/ContextPickers";
import { StudentWorkPanel } from "@/components/smart-upload/StudentWorkPanel";
import { VocabScanPanel } from "@/components/smart-upload/VocabScanPanel";
import { PipelineActivity } from "@/components/smart-upload/PipelineActivity";
import { ReviewQueue } from "@/components/smart-upload/ReviewQueue";
import type { ClassOption, StudentOption, UploadJob } from "@/components/smart-upload/types";
import { useSearchParams } from "react-router-dom";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { contextNote, effectiveClassId, readPageContext, withClass } from "@/lib/teacherPageContext";

/**
 * The classes this person may upload work for.
 *
 * WHAT WAS WRONG. The old query asked `teachers` for a row and, if there
 * wasn't one, fell through to "every active class" under a comment saying
 * "Admins see every active class". A teaching assistant has no `teachers`
 * row - they live in `teaching_assistants` - so every TA fell into the
 * admin branch and the class picker offered them the whole school. From
 * there they could upload a child's work, and read the roster, for classes
 * they have never assisted.
 *
 * It was also wrong for teachers, in the quieter way fetchAccessibleClasses
 * was written to fix: "has ever had one session row for this class" grants
 * a class permanently for covering a single lesson, counts cancelled
 * sessions, keeps archived classes, and misses a class whose sessions have
 * not been generated yet - so a teacher could be missing their own new
 * class while holding one they covered once in March.
 *
 * Now it defers to fetchAccessibleClasses, which is the rule the database
 * enforces (is_teacher_of_class / the TA participant check), so the picker
 * cannot offer a class whose data RLS will then refuse to serve. The admin
 * branch is explicit, keyed off the role rather than off the absence of a
 * staff row.
 */
function useUploadClasses(userId?: string, role?: string | null) {
  return useQuery<ClassOption[]>({
    queryKey: ["smart-upload-classes", userId, role],
    enabled: !!userId && !!role,
    queryFn: async () => {
      if (role === "admin") {
        // Same read; a failure now throws (R3), so step 1's ErrorState fires for an admin too.
        const { data, error } = await supabase
          .from("classes").select("id, name").eq("is_active", true).order("name");
        if (error) throw error;
        return data || [];
      }
      const classes = await fetchAccessibleClasses(userId!);
      return classes.sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

export default function TeacherSmartUpload() {
  const { user, role } = useAuth();
  // Phase 3 effects only: nothing below reads these for a save or a query.
  const level = useMotionLevel();
  const pendingSeal = useRef<{ id: string; at: number } | null>(null);
  const prevQueueLen = useRef<number | null>(null);
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState<string>("");
  const [studentId, setStudentId] = useState<string>("");
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewStudent, setReviewStudent] = useState<Record<string, string>>({});
  // Student-Work tab: individual (OCR auto-routes) vs team (teacher picks
  // the whole team). Link uploads work in either mode.
  const [workMode, setWorkMode] = useState<"individual" | "team">("individual");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");

  const { data: classes = [], isLoading: classesLoading, isError: classesFailed, refetch: refetchClasses } = useUploadClasses(user?.id, role);

  // C1 (30 Nov 2026): opened from a lesson (`?class=` / `?session=`), step 1 starts on that class, once, when it
  // is one of the picker's own classes and nothing is chosen yet; the line under the picker says why. A class the
  // teacher picks is never replaced. Every upload still sends the class the picker shows.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkCtx = readPageContext(searchParams);
  const { lesson: linkLesson } = useLessonContext(linkCtx.sessionId);
  const linkClassId = effectiveClassId(linkCtx, linkLesson && linkLesson !== "failed" ? linkLesson.class_id : null);
  const linkNote = contextNote({
    ctx: linkCtx,
    classes: classesLoading || classesFailed ? null : classes,
    lesson: linkLesson,
  });
  const [classFromLink, setClassFromLink] = useState<string | null>(null);
  const linkApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!linkClassId || classId || linkApplied.current === linkClassId) return;
    if (!classes.some((c) => c.id === linkClassId)) return;
    linkApplied.current = linkClassId;
    setClassFromLink(linkClassId);
    setClassId(linkClassId);
  }, [linkClassId, classes, classId]);
  const classHint =
    classFromLink && classId === classFromLink && linkNote.kind === "class"
      ? linkNote.lesson
        ? `Chosen for you: the class of your lesson on ${linkNote.lesson}.`
        : "Chosen for you from the link you followed."
      : null;
  const clearLink = () => setSearchParams((prev) => withClass(prev, null), { replace: true });

  const { data: students = [] } = useQuery<StudentOption[]>({
    queryKey: ["smart-upload-students", classId],
    enabled: !!classId,
    queryFn: async () => {
      // enrollments has no `status` column — "currently enrolled" means
      // end_date is null or still in the future, same pattern used
      // everywhere else in the app (ClassLeaderboardShared, OverviewStats, …).
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await (supabase as any)
        .from("enrollments")
        // linked_user_id tells us whether the child has an app login. Vocab
        // scans no longer require one, but it is worth showing in the picker.
        .select("students(id, full_name, linked_user_id)")
        .eq("class_id", classId)
        .or(`end_date.is.null,end_date.gte.${today}`);
      if (error) {
        console.error("smart-upload roster fetch failed:", error.message);
        toast.error("Couldn't load this class's roster", { description: error.message });
        return [];
      }
      return ((data || []) as any[])
        .map((r: any) => r.students)
        .filter(Boolean)
        .sort((a: any, b: any) => a.full_name.localeCompare(b.full_name));
    },
  });

  // ── Review queue: everything OCR'd and waiting on the teacher ──────────
  const { data: reviewQueue = [], refetch: refetchQueue, isLoading: queueLoading, isError: queueFailed, isFetching: queueFetching } = useQuery<any[]>({
    queryKey: ["student-work-review", user?.id],
    enabled: !!user?.id,
    refetchInterval: 15_000, // pipeline results appear without a reload
    queryFn: async () => {
      const { data, error: queueError } = await (supabase as any)
        .from("student_work")
        .select("*")
        .in("status", ["needs_review", "processing", "failed"])
        .order("created_at", { ascending: false })
        .limit(40);
      // A failed read is an error state, not an empty queue (Aurelia TCH-MATERIALS).
      if (queueError) throw queueError;
      const rows = data || [];
      // The AI's draft note is staff-only (student_work_ai_drafts, N-6): it
      // pre-fills the review box, and reaches the child only as the
      // teacher_notes a teacher approves.
      const ids = rows.filter((w: any) => w.status === "needs_review").map((w: any) => w.id);
      if (!ids.length) return rows;
      // The words a vocab scan proposed wait here too, staff-only, until
      // the teacher approves them (student_work_vocab_drafts, review N-8).
      const [{ data: drafts }, { data: vocab }] = await Promise.all([
        (supabase as any).from("student_work_ai_drafts").select("work_id, feedback").in("work_id", ids),
        (supabase as any).from("student_work_vocab_drafts").select("work_id, entries").in("work_id", ids),
      ]);
      const byId = new Map<string, string>((drafts || []).map((d: any) => [d.work_id, d.feedback]));
      const vocabById = new Map<string, any[]>((vocab || []).map((d: any) => [d.work_id, d.entries || []]));
      return rows.map((w: any) => ({ ...w, ai_draft: byId.get(w.id) ?? null, vocab_pending: vocabById.get(w.id) ?? null }));
    },
  });

  // Assignment pool for the review queue. Deliberately NOT tied to the class
  // picker at the top of the page: a reviewer often has no class selected,
  // and low-confidence / "general" matches can belong to any student.
  //
  // This asks for every active student, which is safe but reads alarmingly:
  // students RLS answers through can_view_student_in_class, so a teacher or
  // TA gets back only the children in the classes they actually hold, and
  // an admin gets everyone. The breadth here is a request, not a grant.
  const { data: assignableStudents = [] } = useQuery<StudentOption[]>({
    queryKey: ["smart-upload-assignable-students"],
    enabled: reviewQueue.some((w) => w.status === "needs_review"),
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      return (data || []) as StudentOption[];
    },
  });

  const signedUrls = useQuery<Record<string, string>>({
    queryKey: ["student-work-urls", reviewQueue.map((w) => w.id).join(",")],
    enabled: reviewQueue.length > 0,
    queryFn: async () => {
      const out: Record<string, string> = {};
      await Promise.all(
        reviewQueue.map(async (w) => {
          if (!w.storage_path) return; // link uploads have no stored file
          const data = { signedUrl: await fileStore.signedUrl("student-work", w.storage_path, 3600) };
          if (data?.signedUrl) out[w.id] = data.signedUrl;
        }),
      );
      return out;
    },
  });

  const updateJob = (fileName: string, patch: Partial<UploadJob>) =>
    setJobs((prev) => prev.map((j) => (j.fileName === fileName ? { ...j, ...patch } : j)));

  // ── Upload + pipeline invocation ───────────────────────────────────────
  const runPipeline = async (files: FileList, workflow: "general" | "vocab") => {
    if (!user) return;
    if (!classId) { toast.error("Choose a class first"); return; }
    if (workflow === "vocab" && !studentId) { toast.error("Choose the student whose vocab page this is"); return; }

    for (const picked of Array.from(files)) {
      const file = await shrinkPhoto(picked);
      setJobs((prev) => [...prev, { fileName: file.name, status: "uploading" }]);
      let rowId: string | null = null;
      try {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `incoming/${crypto.randomUUID()}.${ext}`;
        await fileStore.upload("student-work", path, file, file.type || "image/jpeg");

        const { data: row, error: insErr } = await (supabase as any)
          .from("student_work")
          .insert({
            uploaded_by: user.id,
            class_id: classId,
            student_id: workflow === "vocab" ? studentId : null,
            storage_path: path,
            original_filename: file.name,
            mime_type: file.type,
            workflow,
            status: "processing",
          })
          .select("id")
          .single();
        if (insErr) throw insErr;
        rowId = row.id;

        updateJob(file.name, { status: "processing", message: "Reading with Cloud Vision…" });

        const fn = workflow === "vocab" ? "ocr-vocab-scan" : "ocr-student-work";
        const { data: result, error: fnErr } = await supabase.functions.invoke(fn, {
          body:
            workflow === "vocab"
              ? { work_id: row.id, student_id: studentId, class_id: classId }
              : { work_id: row.id },
        });
        if (fnErr) throw fnErr;
        if (result?.success === false) throw new Error(result.error || "pipeline failed");

        if (workflow === "vocab") {
          // The words wait for the teacher (review N-8): nothing reaches the
          // child's word bank until they are approved in the queue below.
          const proposed = (result.words || []).filter((w: any) => w.status === "proposed");
          updateJob(file.name, {
            status: "done",
            message: `${proposed.length} word(s) to review below`,
            vocabResult: result,
            workId: row.id,
            studentId,
            classId,
          });
          toast.success(`${file.name}: ${proposed.length} word(s) read`, {
            description: "Check them in the review queue, then approve to add them to the word bank",
          });
        } else {
          updateJob(file.name, {
            status: "done",
            message: result.detected_student_name
              ? `Matched: ${result.detected_student_name} (${Math.round((result.match_confidence || 0) * 100)}%)`
              : "No confident match — assign the student below",
          });
        }
      } catch (err: any) {
        console.error("smart-upload pipeline error:", err);
        // Review N-7: a refusal (429 from the spend limit, or any error)
        // must not leave the row stuck at 'processing'. If the function did
        // not get to mark it, mark it failed here so it can be retried.
        let detail = err?.message ?? "pipeline failed";
        try { const b = await err?.context?.json?.(); if (b?.error) detail = b.error; } catch { /* not json */ }
        if (rowId) {
          await (supabase as any)
            .from("student_work")
            .update({ status: "failed", error_message: String(detail).slice(0, 500), updated_at: new Date().toISOString() })
            .eq("id", rowId)
            .eq("status", "processing");
        }
        updateJob(file.name, { status: "failed", message: detail });
        toast.error(`${file.name} failed`, { description: detail });
      }
    }
    refetchQueue();
    queryClient.invalidateQueries({ queryKey: ["student-work-review"] });
  };

  // Re-run the vocab scan on a page already uploaded — re-reads the photo,
  // re-extracts, and adds any words the first pass missed (words already in
  // the bank simply come back as "duplicate"). Handy when a scan looks thin
  // or the LLM mis-structured a messy page.
  const rescanVocab = async (job: UploadJob) => {
    if (!job.workId || !job.studentId) return;
    updateJob(job.fileName, { rescanning: true, message: "Re-reading the page…" });
    try {
      const { data: result, error: fnErr } = await supabase.functions.invoke("ocr-vocab-scan", {
        body: { work_id: job.workId, student_id: job.studentId, class_id: job.classId ?? null },
      });
      if (fnErr) throw fnErr;
      if (result?.success === false) throw new Error(result.error || "rescan failed");
      const proposed = (result.words || []).filter((w: any) => w.status === "proposed");
      updateJob(job.fileName, {
        rescanning: false,
        status: "done",
        message: `Rescanned — ${proposed.length} new word(s) to review below`,
        vocabResult: result,
      });
      toast.success(`Rescanned ${job.fileName}`, {
        description: proposed.length ? `${proposed.length} new word(s) waiting for your approval` : "No new words found",
      });
      refetchQueue();
    } catch (err: any) {
      updateJob(job.fileName, { rescanning: false });
      toast.error("Rescan failed", { description: err.message });
    }
  };

  // Team photo upload — the team is chosen explicitly, so no name-detection
  // OCR is needed. Inserts directly to the review queue with every member
  // attributed; generate-work-feedback / profile refresh use student_id
  // (the first member) so downstream still works.
  const runTeamPhoto = async (files: FileList) => {
    if (!user) return;
    if (!classId) { toast.error("Choose a class first"); return; }
    if (teamIds.length < 2) { toast.error("Pick at least two students for a team"); return; }

    for (const picked of Array.from(files)) {
      const file = await shrinkPhoto(picked);
      setJobs((prev) => [...prev, { fileName: file.name, status: "uploading" }]);
      try {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `teams/${crypto.randomUUID()}.${ext}`;
        await fileStore.upload("student-work", path, file, file.type || "image/jpeg");

        const { error: insErr } = await (supabase as any)
          .from("student_work")
          .insert({
            uploaded_by: user.id,
            class_id: classId,
            student_id: teamIds[0],
            member_student_ids: teamIds,
            is_teamwork: true,
            workflow: "teamwork",
            storage_path: path,
            original_filename: file.name,
            mime_type: file.type,
            status: "needs_review",
          });
        if (insErr) throw insErr;
        updateJob(file.name, { status: "done", message: `Team of ${teamIds.length} — ready to review` });
      } catch (err: any) {
        console.error("team upload error:", err);
        updateJob(file.name, { status: "failed", message: err.message });
        toast.error(`${file.name} failed`, { description: err.message });
      }
    }
    toast.success("Team work uploaded — approve it in the review queue");
    refetchQueue();
    queryClient.invalidateQueries({ queryKey: ["student-work-review"] });
  };

  // Link submission — work that lives at a URL (Doc/Slides/Canva/photo).
  const submitLinkMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      if (!classId) throw new Error("Choose a class first");
      const url = linkUrl.trim();
      if (!/^https?:\/\/.+/i.test(url)) throw new Error("Enter a valid http(s) link");

      const isTeam = workMode === "team";
      if (isTeam && teamIds.length < 2) throw new Error("Pick at least two students for a team");
      const primary = isTeam ? teamIds[0] : (studentId || null);

      const { error } = await (supabase as any).from("student_work").insert({
        uploaded_by: user.id,
        class_id: classId,
        student_id: primary,
        member_student_ids: isTeam ? teamIds : [],
        is_teamwork: isTeam,
        workflow: isTeam ? "teamwork" : "general",
        external_url: url,
        original_filename: linkTitle.trim() || url,
        status: "needs_review",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Link added — approve it in the review queue");
      setLinkUrl("");
      setLinkTitle("");
      refetchQueue();
      queryClient.invalidateQueries({ queryKey: ["student-work-review"] });
    },
    onError: (e: any) => toast.error("Couldn't add link", { description: e.message }),
  });

  // ── AI feedback: image + student journey context → personalized note ──
  const [feedbackForId, setFeedbackForId] = useState<string | null>(null);
  const feedbackMutation = useMutation({
    mutationFn: async (work: any) => {
      const chosenStudent = reviewStudent[work.id] || work.student_id;
      if (!chosenStudent) throw new Error("Assign a student first — feedback is personalized to their journey");
      setFeedbackForId(work.id);
      const { data, error } = await supabase.functions.invoke("generate-work-feedback", {
        body: { work_id: work.id, student_id: chosenStudent },
      });
      if (error) throw error;
      if (data?.success === false) throw new Error(data.error || "feedback generation failed");
      return { workId: work.id, feedback: data.feedback as string, celebrated: data.celebrated as string | null };
    },
    onSuccess: ({ workId, feedback, celebrated }) => {
      setReviewNotes((p) => ({ ...p, [workId]: feedback }));
      toast.success("AI feedback drafted — edit freely before approving", {
        description: celebrated ? `Celebrates progress on: ${celebrated}` : undefined,
      });
    },
    onError: (e: any) => toast.error("AI feedback failed", { description: e.message }),
    onSettled: () => setFeedbackForId(null),
  });

  // ── Review actions ─────────────────────────────────────────────────────
  const reviewMutation = useMutation({
    mutationFn: async ({ work, decision }: { work: any; decision: "approved" | "rejected" }) => {
      const chosenStudent = reviewStudent[work.id] || work.student_id;
      if (decision === "approved" && !chosenStudent) {
        throw new Error("Assign a student before approving");
      }
      const { error } = await (supabase as any)
        .from("student_work")
        .update({
          status: decision,
          student_id: chosenStudent,
          // Falls back to the AI draft shown in the box when untouched: the
          // teacher approving is what lets the child read it.
          teacher_notes: reviewNotes[work.id] ?? work.teacher_notes ?? work.ai_draft,
          approved_by: user?.id,
          approved_at: decision === "approved" ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", work.id);
      if (error) throw error;
      return decision;
    },
    onSuccess: (decision, { work }) => {
      toast.success(decision === "approved" ? "Approved — now visible on the student's profile" : "Rejected");
      // effects only: a rejection never asks for a Seal
      // the last decision taken decides: a rejection clears any earlier approval's wait
      pendingSeal.current = decision === "approved" ? { id: work.id, at: Date.now() } : null;
      refetchQueue();
      // Approved work is new journey evidence — refresh the living profile
      // in the background (fire-and-forget).
      if (decision === "approved") {
        const sid = reviewStudent[work.id] || work.student_id;
        if (sid) {
          supabase.functions
            .invoke("refresh-student-profile", { body: { student_id: sid } })
            .catch(() => {});
        }
      }
    },
    onError: (e: any) => toast.error("Review failed", { description: e.message }),
  });

  // ── Vocab scans: the teacher approves the words (review N-8) ───────────
  const [vocabDrop, setVocabDrop] = useState<Record<string, string[]>>({});
  const approveVocabMutation = useMutation({
    mutationFn: async (work: any) => {
      const drop = vocabDrop[work.id] ?? [];
      const keep = (work.vocab_pending ?? []).filter((e: any) => e.status === "new" && !drop.includes(e.word)).map((e: any) => e.word);
      const { data, error } = await supabase.functions.invoke("ocr-vocab-scan", {
        body: { work_id: work.id, approve: true, words: keep },
      });
      if (error) {
        let detail = error.message;
        try { const b = await (error as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* not json */ }
        throw new Error(detail);
      }
      if (data?.success === false) throw new Error(data.error || "approval failed");
      return data as { points_awarded: number; entry_ids: string[] };
    },
    onSuccess: (data, work) => {
      toast.success(`${data.entry_ids?.length ?? 0} word(s) added to the word bank`, {
        description: data.points_awarded ? `+${data.points_awarded} points` : undefined,
      });
      pendingSeal.current = { id: work.id, at: Date.now() };
      refetchQueue();
    },
    onError: (e: any) => toast.error("Couldn't approve the words", { description: e.message }),
  });

  // A page that failed (a refusal, a timeout, an unreadable photo) can be
  // read again from the queue (review N-7).
  const retryMutation = useMutation({
    mutationFn: async (work: any) => {
      const vocab = work.workflow === "vocab";
      const { data, error } = await supabase.functions.invoke(vocab ? "ocr-vocab-scan" : "ocr-student-work", {
        body: vocab ? { work_id: work.id, student_id: work.student_id, class_id: work.class_id } : { work_id: work.id },
      });
      if (error) {
        let detail = error.message;
        try { const b = await (error as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* not json */ }
        throw new Error(detail);
      }
      if (data?.success === false) throw new Error(data.error || "it failed again");
      return data;
    },
    onSuccess: () => { toast.success("Read again - check it in the queue"); refetchQueue(); },
    onError: (e: any) => { toast.error("Still failing", { description: e.message }); refetchQueue(); },
  });

  const activeJobs = useMemo(() => jobs.slice(-8).reverse(), [jobs]);

  useEffect(() => {
    const before = prevQueueLen.current;
    prevQueueLen.current = reviewQueue.length;
    const pending = pendingSeal.current;
    if (!pending) return;
    // a wait older than 20 s is stale: clear it, no seal
    if (Date.now() - pending.at > 20_000) {
      pendingSeal.current = null;
      return;
    }
    // not refreshed yet
    if (reviewQueue.some((w) => w.id === pending.id)) return;
    pendingSeal.current = null;
    if (before !== null && before >= 1 && reviewQueue.length === 0) showSeal("All reviewed");
  }, [reviewQueue]);

  return (
    <Layout title="Smart upload">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Student work"
          title="Smart upload"
          description="Photograph a child's work. The assistant reads the page and drafts what it finds; you check it and decide. Nothing reaches a child until you approve it."
        />

        <ContextPickers
          classId={classId}
          setClassId={setClassId}
          studentId={studentId}
          setStudentId={setStudentId}
          classesLoading={classesLoading}
          classesFailed={classesFailed}
          onRetryClasses={() => void refetchClasses()}
          classes={classes}
          students={students}
          classHint={classHint}
          notice={
            linkNote.kind !== "class" ? (
              <PageContextNote note={linkNote} what="Smart upload" instead="no class is chosen yet" onClear={clearLink} />
            ) : null
          }
        />

        <Section
          as="h2"
          size="md"
          title="2. Add the photos"
          description="Choose what you are adding. Photos are made smaller on this device before they are uploaded."
        >
          <UnderlineTabs
            label="What you are adding"
            defaultValue="general"
            items={[
              { value: "general", label: "Student work" },
              { value: "vocab", label: "A vocabulary page" },
            ]}
          >
            {/* ── Student Work: individual (OCR auto-routes) or team ───────── */}
            <UnderlineTabsContent value="general">
              <StudentWorkPanel
                workMode={workMode}
                setWorkMode={setWorkMode}
                classId={classId}
                students={students}
                teamIds={teamIds}
                setTeamIds={setTeamIds}
                linkTitle={linkTitle}
                setLinkTitle={setLinkTitle}
                linkUrl={linkUrl}
                setLinkUrl={setLinkUrl}
                submitLinkMutation={submitLinkMutation}
                runTeamPhoto={runTeamPhoto}
                runPipeline={runPipeline}
              />
            </UnderlineTabsContent>

            {/* ── Vocab Scan ─────────────────────────────────────────────── */}
            <UnderlineTabsContent value="vocab">
              <VocabScanPanel classId={classId} studentId={studentId} runPipeline={runPipeline} />
            </UnderlineTabsContent>
          </UnderlineTabs>
        </Section>

        {/* Live pipeline progress */}
        <PipelineActivity activeJobs={activeJobs} rescanVocab={rescanVocab} />

        {/* Review & approve queue */}
        <ReviewQueue
          reviewQueue={reviewQueue}
          loading={queueLoading}
          failed={queueFailed && reviewQueue.length === 0}
          retrying={queueFetching}
          onRetry={() => void refetchQueue()}
          signedUrls={signedUrls}
          retryMutation={retryMutation}
          approveVocabMutation={approveVocabMutation}
          reviewMutation={reviewMutation}
          feedbackMutation={feedbackMutation}
          feedbackForId={feedbackForId}
          vocabDrop={vocabDrop}
          setVocabDrop={setVocabDrop}
          assignableStudents={assignableStudents}
          reviewStudent={reviewStudent}
          setReviewStudent={setReviewStudent}
          reviewNotes={reviewNotes}
          setReviewNotes={setReviewNotes}
        />
      </Page>
    </Layout>
  );
}
