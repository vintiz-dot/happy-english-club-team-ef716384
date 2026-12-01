/**
 * TeacherSmartUpload — the OCR ingestion cockpit.
 *
 * Workflow 1 (Student Work): tap the child's tile and photograph the work
 * (or drop a pile, and the child is identified from the name on the page) →
 * Google Cloud Vision reads it → the file is routed to their directory → the
 * assistant drafts a note as the card comes into view → the teacher reviews,
 * edits and approves → the student sees it on their profile.
 *
 * Workflow 2 (Vocab Scan): photograph a handwritten vocabulary page →
 * Vision extracts [word, meaning, example] → grammar is validated → Google
 * Custom Search fetches 2-3 images per word → new words land in the
 * student's personal word bank with points auto-awarded.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { useAuth } from "@/hooks/useAuth";
import { useTodayLessons } from "@/hooks/useTodayLessons";
import { useClassRoster } from "@/components/lessonDecks/useClassRoster";
import { nowBangkok } from "@/lib/date";
import { fetchAccessibleClasses } from "@/lib/teacherAccess";
import {
  autoDraftEligible, cardChild, classReasonLine, draftErrorText, foldName, lastClassKey, orderTiles, pickClass,
  PAGE_NAME_SURE, type ClassPick, type OrderedTile,
} from "@/lib/smartUpload/rules";
import type { TileState } from "@/components/smart-upload/ChildTiles";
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
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewStudent, setReviewStudent] = useState<Record<string, string>>({});
  // Student-Work tab: one child (a tile per child, or a pile the assistant sorts by name) vs a team
  // (teacher picks the whole team). Link uploads work in either mode.
  const [workMode, setWorkMode] = useState<"individual" | "team">("individual");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkChildId, setLinkChildId] = useState("");

  const { data: classes = [], isLoading: classesLoading, isError: classesFailed, refetch: refetchClasses } = useUploadClasses(user?.id, role);

  // C1 (30 Nov 2026): opened from a lesson (`?class=` / `?session=`), step 1 starts on that class.
  // Owner, 1 Dec 2026 ("it should intuitively pick the class"): with no link, the page starts on the
  // teacher's lesson on now, else their last lesson today, else their only class, else the class last
  // used on this device (pickClass). Once, when nothing is chosen yet; a class the teacher picks is
  // never replaced, and the line under the picker says why. Every upload sends the class shown.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkCtx = readPageContext(searchParams);
  const { lesson: linkLesson, loading: linkLoading } = useLessonContext(linkCtx.sessionId);
  const linkClassId = effectiveClassId(linkCtx, linkLesson && linkLesson !== "failed" ? linkLesson.class_id : null);
  const linkNote = contextNote({
    ctx: linkCtx,
    classes: classesLoading || classesFailed ? null : classes,
    lesson: linkLesson,
  });
  const { data: todayLessons, isLoading: lessonsLoading } = useTodayLessons();
  const [picked, setPicked] = useState<ClassPick | null>(null);
  const pickDone = useRef(false);
  useEffect(() => {
    if (pickDone.current || classId || !user?.id) return;
    if (classesLoading || classesFailed || classes.length === 0 || linkLoading || lessonsLoading) return;
    pickDone.current = true;
    let lastUsed: string | null = null;
    try { lastUsed = localStorage.getItem(lastClassKey(user.id)); } catch { /* private mode */ }
    const pick = pickClass({
      held: classes, linkClassId, lessons: todayLessons ?? [], lastUsed, now: nowBangkok().format("HH:mm"),
    });
    if (!pick) return;
    setPicked(pick);
    setClassId(pick.classId);
  }, [classId, user?.id, classes, classesLoading, classesFailed, linkLoading, lessonsLoading, linkClassId, todayLessons]);
  // The class last used on this device, per person, ids only (re-checked against the teacher's classes).
  useEffect(() => {
    if (!classId || !user?.id) return;
    try { localStorage.setItem(lastClassKey(user.id), classId); } catch { /* private mode */ }
  }, [classId, user?.id]);
  const className = classes.find((c) => c.id === classId)?.name ?? null;
  const classHint = !picked || picked.classId !== classId
    ? null
    : picked.reason.kind === "link"
      ? linkNote.kind === "class"
        ? linkNote.lesson
          ? `Chosen for you: the class of your lesson on ${linkNote.lesson}.`
          : "Chosen for you from the link you followed."
        : null
      : classReasonLine(picked.reason, className ?? "this class");
  const chooseClass = (id: string) => {
    setClassId(id);
    setTeamIds([]);
    setLinkChildId("");
  };
  const clearLink = () => setSearchParams((prev) => withClass(prev, null), { replace: true });

  const { data: students = [], isLoading: studentsLoading, isError: studentsFailed, refetch: refetchStudents } = useQuery<StudentOption[]>({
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
        // scans no longer require one, but it is worth showing on the tile.
        .select("students(id, full_name, linked_user_id)")
        .eq("class_id", classId)
        .or(`end_date.is.null,end_date.gte.${today}`);
      // A failed read is the tiles' error state, never an empty class.
      if (error) throw error;
      const rows = ((data || []) as any[]).map((r: any) => r.students).filter(Boolean) as StudentOption[];
      return [...new Map(rows.map((s) => [s.id, s])).values()].sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
  });
  // Today's register orders the tiles: Present / Late first (the same read the lesson decks use).
  const { data: roomNow } = useClassRoster(classId || null);
  const presentIds = roomNow?.from === "present" ? roomNow.students.map((s) => s.id) : null;
  const tiles = useMemo(() => orderTiles(students, presentIds), [students, presentIds?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Review queue: everything OCR'd and waiting on the teacher ──────────
  const queueKey = useMemo(() => ["student-work-review", user?.id], [user?.id]);
  const { data: reviewQueue = [], refetch: refetchQueue, isLoading: queueLoading, isError: queueFailed, isFetching: queueFetching } = useQuery<any[]>({
    queryKey: queueKey,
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

  const updateJob = (id: string, patch: Partial<UploadJob>) =>
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  // ── Upload + pipeline invocation ───────────────────────────────────────
  // `child`: the tile the teacher tapped. Its photo is filed to that child at once (owner, 1 Dec 2026:
  // "if I pick a student and take a picture why does it ask for the student's name again"); the reader
  // keeps it and the name on the page becomes only a check. Null = a pile: the reader finds the name.
  const runPipeline = async (files: FileList, workflow: "general" | "vocab", child: OrderedTile | null) => {
    if (!user) return;
    if (!classId) { toast.error("Choose a class first"); return; }
    if (workflow === "vocab" && !child) { toast.error("Tap the child whose vocabulary page this is"); return; }
    const childId = child?.id ?? null;
    const sentClass = classId;

    for (const original of Array.from(files)) {
      const jobId = crypto.randomUUID();
      setJobs((prev) => [...prev, { id: jobId, fileName: original.name, status: "uploading", studentId: childId ?? undefined }]);
      let rowId: string | null = null;
      try {
        const file = await shrinkPhoto(original);
        const ext = file.name.split(".").pop() || "jpg";
        const path = `incoming/${crypto.randomUUID()}.${ext}`;
        await fileStore.upload("student-work", path, file, file.type || "image/jpeg");

        const { data: row, error: insErr } = await (supabase as any)
          .from("student_work")
          .insert({
            uploaded_by: user.id,
            class_id: sentClass,
            student_id: childId,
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

        updateJob(jobId, { status: "processing", message: child ? `Filed to ${child.full_name}. Reading the page...` : "Reading the page..." });

        const fn = workflow === "vocab" ? "ocr-vocab-scan" : "ocr-student-work";
        const { data: result, error: fnErr } = await supabase.functions.invoke(fn, {
          body:
            workflow === "vocab"
              ? { work_id: row.id, student_id: childId, class_id: sentClass }
              : { work_id: row.id },
        });
        if (fnErr) throw fnErr;
        if (result?.success === false) throw new Error(result.error || "pipeline failed");

        if (workflow === "vocab") {
          // The words wait for the teacher (review N-8): nothing reaches the
          // child's word bank until they are approved in the queue below.
          const proposed = (result.words || []).filter((w: any) => w.status === "proposed");
          updateJob(jobId, {
            status: "done",
            message: `${proposed.length} word(s) to review below`,
            vocabResult: result,
            workId: row.id,
            studentId: childId ?? undefined,
            classId: sentClass,
          });
        } else if (child) {
          const pageName = result.detected_student_name as string | null;
          const differs = pageName && Number(result.match_confidence ?? 0) >= PAGE_NAME_SURE && foldName(pageName) !== foldName(child.full_name);
          updateJob(jobId, {
            status: "done",
            message: differs
              ? `Filed to ${child.full_name}, but the page seems to say ${pageName}: check it in the review list`
              : `Filed to ${child.full_name}: ready to review`,
          });
        } else {
          updateJob(jobId, {
            status: "done",
            message: result.student_id && result.detected_student_name
              ? `Matched: ${result.detected_student_name} (${Math.round((result.match_confidence || 0) * 100)}%)`
              : "No confident match: choose the child in the review list",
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
        updateJob(jobId, { status: "failed", message: detail });
        toast.error(`${original.name} failed`, { description: detail });
      }
      // Each photo's card appears as soon as it is read, so its note can be drafted while the next uploads.
      void refetchQueue();
    }
    queryClient.invalidateQueries({ queryKey: ["student-work-review"] });
  };

  // What this visit has filed to each child, for the tiles.
  const tileStates = useMemo(() => {
    const out: Record<string, TileState> = {};
    for (const j of jobs) {
      if (!j.studentId) continue;
      const s = (out[j.studentId] ??= { count: 0, busy: false, failed: false });
      if (j.status === "uploading") s.busy = true;
      else if (j.status === "failed") s.failed = true;
      else s.count += 1;
    }
    return out;
  }, [jobs]);

  // Re-run the vocab scan on a page already uploaded — re-reads the photo,
  // re-extracts, and adds any words the first pass missed (words already in
  // the bank simply come back as "duplicate"). Handy when a scan looks thin
  // or the LLM mis-structured a messy page.
  const rescanVocab = async (job: UploadJob) => {
    if (!job.workId || !job.studentId) return;
    updateJob(job.id, { rescanning: true, message: "Re-reading the page…" });
    try {
      const { data: result, error: fnErr } = await supabase.functions.invoke("ocr-vocab-scan", {
        body: { work_id: job.workId, student_id: job.studentId, class_id: job.classId ?? null },
      });
      if (fnErr) throw fnErr;
      if (result?.success === false) throw new Error(result.error || "rescan failed");
      const proposed = (result.words || []).filter((w: any) => w.status === "proposed");
      updateJob(job.id, {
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
      updateJob(job.id, { rescanning: false });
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
      const jobId = crypto.randomUUID();
      setJobs((prev) => [...prev, { id: jobId, fileName: file.name, status: "uploading" }]);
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
        updateJob(jobId, { status: "done", message: `Team of ${teamIds.length} — ready to review` });
      } catch (err: any) {
        console.error("team upload error:", err);
        updateJob(jobId, { status: "failed", message: err.message });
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
      const primary = isTeam ? teamIds[0] : (linkChildId || null);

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
      setLinkChildId("");
      refetchQueue();
      queryClient.invalidateQueries({ queryKey: ["student-work-review"] });
    },
    onError: (e: any) => toast.error("Couldn't add link", { description: e.message }),
  });

  // ── The assistant's note: image + the child's journey → a staff-only draft ──
  // WHAT WAS WRONG (1 Dec 2026): one mutation for the whole page, Approve left on while the note was
  // being written, and the error shown as "Edge Function returned a non-2xx status code". Every draft
  // that day lost the race: Approve published no note, then the draft was refused for reviewed work.
  // Now each card drafts on its own, Approve waits for it (rules.ts approveBlock), the reason is a
  // plain line on the card, and a note is drafted by itself, one at a time, as a card comes into view.
  const [drafting, setDrafting] = useState<Record<string, "auto" | "manual">>({});
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const triedDraft = useRef(new Set<string>());
  const draftPausedUntil = useRef(0);
  const [seenCards, setSeenCards] = useState<Set<string>>(() => new Set());
  const onSeen = useCallback((id: string) => setSeenCards((p) => (p.has(id) ? p : new Set(p).add(id))), []);
  const drop = <T,>(rec: Record<string, T>, id: string) => { const { [id]: _gone, ...rest } = rec; return rest; };

  const draftNote = useCallback(async (work: any, how: "auto" | "manual", childId: string | null) => {
    if (!childId) return;
    triedDraft.current.add(work.id);
    setDrafting((p) => ({ ...p, [work.id]: how }));
    setDraftErrors((p) => drop(p, work.id));
    try {
      const { data, error } = await supabase.functions.invoke("generate-work-feedback", {
        body: { work_id: work.id, student_id: childId },
      });
      if (error) {
        const ctx = (error as any).context;
        let detail = error.message;
        let retryAfter: number | null = null;
        try { const b = await ctx?.json?.(); if (b?.error) detail = b.error; if (b?.retryAfter) retryAfter = Number(b.retryAfter); } catch { /* not json */ }
        throw Object.assign(new Error(detail), { status: typeof ctx?.status === "number" ? ctx.status : null, retryAfter });
      }
      if (data?.success === false) throw Object.assign(new Error(data.error || "no draft"), { status: null });
      const feedback = String(data?.feedback ?? "").trim();
      if (!feedback) throw Object.assign(new Error("no note came back"), { status: null });
      // The draft shows in the note box with the "Assistant's draft" badge until the teacher edits it.
      queryClient.setQueryData<any[]>(queueKey, (rows) => rows?.map((w) => (w.id === work.id ? { ...w, ai_draft: feedback } : w)));
      if (how === "manual") {
        setReviewNotes((p) => drop(p, work.id));
        toast.success("Note drafted: read it and change it freely before approving", {
          description: data?.celebrated ? `Celebrates progress on: ${data.celebrated}` : undefined,
        });
      }
    } catch (e: any) {
      if (e?.status === 429) draftPausedUntil.current = Date.now() + (e.retryAfter ? e.retryAfter * 1000 : 120_000);
      setDraftErrors((p) => ({ ...p, [work.id]: draftErrorText(e?.status ?? null, e?.message) }));
    } finally {
      setDrafting((p) => drop(p, work.id));
    }
  }, [queryClient, queueKey]);

  // One automatic draft at a time, for a card the teacher has seen (Aurelia: drafting every upload
  // at once would spend the per-account limit before anyone reads them). Never over words typed, never
  // twice, never while the page's name and the filed child disagree (the note would name the wrong child).
  useEffect(() => {
    if (Object.values(drafting).includes("auto")) return;
    if (Date.now() < draftPausedUntil.current) return;
    const next = reviewQueue.find((w) => {
      if (!seenCards.has(w.id)) return false;
      const childId = reviewStudent[w.id] || w.student_id;
      if (!autoDraftEligible({ ...w, student_id: childId }, { typed: reviewNotes[w.id] !== undefined, tried: triedDraft.current.has(w.id) })) return false;
      return cardChild(w, reviewStudent[w.id], assignableStudents).kind !== "conflict";
    });
    if (next) void draftNote(next, "auto", reviewStudent[next.id] || next.student_id);
  }, [reviewQueue, seenCards, drafting, reviewNotes, reviewStudent, assignableStudents, draftNote]);

  // ── Review actions ─────────────────────────────────────────────────────
  const reviewMutation = useMutation({
    mutationFn: async ({ work, decision }: { work: any; decision: "approved" | "rejected" }) => {
      const chosenStudent = reviewStudent[work.id] || work.student_id;
      if (decision === "approved" && !chosenStudent) {
        throw new Error("Assign a student before approving");
      }
      // The button is off meanwhile (rules.ts approveBlock); this holds it for any other path.
      if (decision === "approved" && drafting[work.id]) {
        throw new Error("The assistant is still writing the note: read it, then approve");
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

  // The tiles of step 2 (both tabs): the class's children, today's register first.
  const tileProps = {
    tiles,
    loading: !!classId && studentsLoading,
    failed: !!classId && studentsFailed,
    onRetry: () => void refetchStudents(),
    className,
    disabledReason: !classId ? "Choose a class in step 1 first." : null,
    fromRegister: !!presentIds?.length,
    states: tileStates,
  };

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
          description="Tap a child and photograph their work. The assistant reads the page and drafts a note; you check it and decide. Nothing reaches a child until you approve it."
        />

        <ContextPickers
          classId={classId}
          setClassId={chooseClass}
          classesLoading={classesLoading}
          classesFailed={classesFailed}
          onRetryClasses={() => void refetchClasses()}
          classes={classes}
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
            {/* ── Student Work: a tile per child, a pile, or a team ────────── */}
            <UnderlineTabsContent value="general">
              <StudentWorkPanel
                workMode={workMode}
                setWorkMode={setWorkMode}
                classId={classId}
                students={students}
                teamIds={teamIds}
                setTeamIds={setTeamIds}
                tiles={{ ...tileProps, onFiles: (child, files) => void runPipeline(files, "general", child) }}
                linkTitle={linkTitle}
                setLinkTitle={setLinkTitle}
                linkUrl={linkUrl}
                setLinkUrl={setLinkUrl}
                linkChildId={linkChildId}
                setLinkChildId={setLinkChildId}
                submitLinkMutation={submitLinkMutation}
                runTeamPhoto={runTeamPhoto}
                runUnsorted={(files) => void runPipeline(files, "general", null)}
              />
            </UnderlineTabsContent>

            {/* ── Vocab Scan ─────────────────────────────────────────────── */}
            <UnderlineTabsContent value="vocab">
              <VocabScanPanel tiles={{ ...tileProps, onFiles: (child, files) => void runPipeline(files, "vocab", child) }} />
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
          drafting={drafting}
          draftErrors={draftErrors}
          onDraft={(w) => void draftNote(w, "manual", reviewStudent[w.id] || w.student_id)}
          onSeen={onSeen}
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
