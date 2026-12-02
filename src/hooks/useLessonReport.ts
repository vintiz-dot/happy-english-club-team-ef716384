import { useCallback, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { sendApproval, type ApprovalArgs } from "@/lib/lessonReportApproval";

/**
 * Lesson reports, stage A (docs/LESSON_REPORTS.md): the staff side.
 * Every read and write is the signed-in person's own; RLS and the contract's
 * functions (20261121130000) decide who may. The tables are not in the
 * generated types yet, hence the cast.
 */
const db = supabase as any;
export const LESSON_PHOTO_BUCKET = "lesson-photos";
export const PHOTO_KINDS = [
  { value: "whiteboard", label: "Whiteboard" },
  { value: "screen", label: "Screen" },
  { value: "worksheet", label: "Worksheet" },
  { value: "material", label: "Other material" },
  { value: "class", label: "The class" },
  { value: "other", label: "Other" },
] as const;

export interface LessonPhoto { id: string; storage_path: string; kind: string; caption: string | null; uploaded_by: string; created_at: string; url?: string | null }
export interface DraftRow { session_id: string; status: "building" | "ready" | "failed"; run: number; body: unknown; model: string | null; error: string | null; started_at: string; finished_at: string | null }
export interface LessonInfo { id: string; class_id: string; date: string; start_time: string; end_time: string; status: string; class_name: string }

const key = (sessionId: string | null | undefined, ...rest: string[]) => ["lesson-report", sessionId ?? "", ...rest];

export function useLessonPhotos(sessionId: string | null | undefined) {
  return useQuery({
    queryKey: key(sessionId, "photos"),
    enabled: !!sessionId,
    queryFn: async (): Promise<LessonPhoto[]> => {
      const { data, error } = await db.from("lesson_report_photos")
        .select("id, storage_path, kind, caption, uploaded_by, created_at").eq("session_id", sessionId).order("created_at");
      if (error) throw error;
      const rows = (data ?? []) as LessonPhoto[];
      if (!rows.length) return rows;
      const { data: signed } = await db.storage.from(LESSON_PHOTO_BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 3600);
      const urls = new Map<string, string>((signed ?? []).filter((s: any) => s.signedUrl).map((s: any) => [s.path, s.signedUrl]));
      return rows.map((r) => ({ ...r, url: urls.get(r.storage_path) ?? null }));
    },
  });
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function useAddLessonPhotos(sessionId: string, classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { files: File[]; kind: string; caption: string }) => {
      let added = 0;
      const failed: string[] = [];
      for (const original of v.files) {
        const file = await shrinkPhoto(original);
        const type = (file.type || "").toLowerCase().replace("image/jpg", "image/jpeg");
        if (!EXT[type]) { failed.push(`${original.name}: use a JPEG, PNG or WebP photo`); continue; }
        const path = `${classId}/${sessionId}/${crypto.randomUUID()}.${EXT[type]}`;
        const up = await db.storage.from(LESSON_PHOTO_BUCKET).upload(path, file, { contentType: type, upsert: false });
        if (up.error) { failed.push(`${original.name}: ${up.error.message}`); continue; }
        const { error } = await db.from("lesson_report_photos").insert({
          session_id: sessionId, class_id: classId, storage_path: path, kind: v.kind, caption: v.caption.trim() || null,
        });
        if (error) {
          await db.storage.from(LESSON_PHOTO_BUCKET).remove([path]);
          failed.push(`${original.name}: ${error.message}`);
          continue;
        }
        added++;
      }
      return { added, failed };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId, "photos") }),
  });
}

export function useDeleteLessonPhoto(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: LessonPhoto) => {
      const { error } = await db.from("lesson_report_photos").delete().eq("id", p.id);
      if (error) throw error;
      // The row is what the report reads; the file goes after it.
      await db.storage.from(LESSON_PHOTO_BUCKET).remove([p.storage_path]);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId, "photos") }),
  });
}

export function useLessonInfo(sessionId: string | undefined) {
  return useQuery({
    queryKey: key(sessionId, "lesson"),
    enabled: !!sessionId,
    queryFn: async (): Promise<LessonInfo | null> => {
      const { data, error } = await db.from("sessions")
        .select("id, class_id, date, start_time, end_time, status, classes(name)").eq("id", sessionId).maybeSingle();
      if (error) throw error;
      return data ? { ...data, class_name: data.classes?.name ?? "" } : null;
    },
  });
}

/** Whether the person may build and approve (a teacher of the class or an admin; a TA may not). */
export function useLessonReportTeacherCan(sessionId: string | undefined) {
  return useQuery({
    queryKey: key(sessionId, "teacher-can"),
    enabled: !!sessionId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await db.rpc("lesson_report_teacher_can", { p_session: sessionId });
      if (error) return false;
      return data === true;
    },
  });
}

export function useLessonDraft(sessionId: string | undefined) {
  return useQuery({
    queryKey: key(sessionId, "draft"),
    enabled: !!sessionId,
    refetchInterval: (q: any) => (q.state.data?.status === "building" ? 5000 : false),
    queryFn: async (): Promise<DraftRow | null> => {
      const { data, error } = await db.from("lesson_report_drafts").select("*").eq("session_id", sessionId).maybeSingle();
      if (error) throw error;
      return data as DraftRow | null;
    },
  });
}

/** The approval of a lesson's report (lesson_reports): when, and by whom (the approver's user id). */
export interface ApprovedReport { id: string; approved_at: string; approved_by: string | null; review_homework_id: string | null; photo_ids: string[] }

/** The one read of the approval, for the page's query and for the check made just before Approve. */
async function readApprovedReport(sessionId: string): Promise<ApprovedReport | null> {
  const { data, error } = await db.from("lesson_reports")
    .select("id, approved_at, approved_by, review_homework_id, photo_ids").eq("session_id", sessionId).maybeSingle();
  if (error) throw error;
  return data as ApprovedReport | null;
}

/**
 * Whether the report was approved, and when. Aurelia C8 (R11 Major 1): read again whenever the page comes back into
 * view, on this query only (the app's default is no refetch on focus, App.tsx): an approval made elsewhere while the
 * page was open (an admin, a co-teacher, the same teacher on a phone) must not leave it saying "No family sees any of it".
 * TanStack Query 5 refetches on `visibilitychange`; a window that gains focus without becoming visible (two windows side
 * by side) is read again too. Approve does not rest on this alone: the page reads again before any dialog
 * (useReadApprovalNow).
 */
export function useApprovedReport(sessionId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: key(sessionId, "report"),
    enabled: !!sessionId,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: () => readApprovedReport(sessionId!),
  });
  useEffect(() => {
    if (!sessionId || typeof window === "undefined") return;
    const again = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      // Joins a read already under way (the visibility change fires with the focus) instead of starting a second one.
      void qc.refetchQueries({ queryKey: key(sessionId, "report"), exact: true }, { cancelRefetch: false });
    };
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, [qc, sessionId]);
  return query;
}

/** How long the check before Approve waits for an answer before it says it could not check. */
const CHECK_TIMEOUT_MS = 15_000;

/**
 * Read the approval NOW, before the page opens the approve dialog (Aurelia C8, R11 Major 1), and put the answer in the
 * page's cache, so the page and the dialog speak from the same fresh answer. A read already under way is cancelled first
 * (it began earlier and could land after this one with an older answer). It never waits on the query's offline pause:
 * no answer within CHECK_TIMEOUT_MS, or a failed read, rejects, and the page then opens no dialog and says so.
 */
export function useReadApprovalNow(sessionId: string) {
  const qc = useQueryClient();
  return useCallback(async (): Promise<ApprovedReport | null> => {
    const k = key(sessionId, "report");
    await qc.cancelQueries({ queryKey: k, exact: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The check took too long.")), CHECK_TIMEOUT_MS);
    });
    try {
      const fresh = await Promise.race([readApprovedReport(sessionId), late]);
      qc.setQueryData(k, fresh);
      return fresh;
    } finally {
      clearTimeout(timer);
    }
  }, [qc, sessionId]);
}

/**
 * Read the lesson workspace again (its header chip and Processing read the approval on their own, useLessonWorkspace.ts),
 * when the page learns of an approval made elsewhere (Aurelia C8, R11 Major 1).
 */
export function useReadWorkspaceAgain(sessionId: string) {
  const qc = useQueryClient();
  return useCallback(() => { void qc.invalidateQueries({ queryKey: ["lesson-workspace", sessionId] }); }, [qc, sessionId]);
}

/**
 * The name of the person who approved the report, to say who approved it while the page was open: a teacher's name
 * (staff may read every teacher), else their profile's display name (readable only for one's own account), else null.
 * Read only when the page asks (`enabled`); a failed read is null, and the page then says who could have approved it.
 */
export function useApproverName(sessionId: string, userId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: key(sessionId, "approver", userId ?? ""),
    enabled: enabled && !!userId,
    staleTime: 5 * 60_000,
    queryFn: () => readApproverName(userId!),
  });
}

async function readApproverName(userId: string): Promise<string | null> {
  const [t, p] = await Promise.all([
    db.from("teachers").select("full_name").eq("user_id", userId).limit(1),
    db.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
  ]);
  const teacher = Array.isArray(t?.data) ? t.data[0]?.full_name : null;
  const profile = p?.data?.display_name ?? null;
  if (typeof teacher === "string" && teacher.trim()) return teacher.trim();
  if (typeof profile === "string" && profile.trim()) return profile.trim();
  return null;
}

/**
 * The approver's name, read before the approve dialog opens so its words are whole when it opens (they are fixed then).
 * Shares useApproverName's cache. Never rejects: a name that cannot be read in a few seconds is null.
 */
export function useReadApproverName(sessionId: string) {
  const qc = useQueryClient();
  return useCallback(async (userId: string | null): Promise<string | null> => {
    if (!userId) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 4_000); });
    try {
      return await Promise.race([
        qc.fetchQuery({ queryKey: key(sessionId, "approver", userId), queryFn: () => readApproverName(userId), staleTime: 5 * 60_000 }),
        late,
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, [qc, sessionId]);
}

/** The records the approval mapping checks against: children enrolled on the day, and whose work is whose. */
export function useLessonRecords(lesson: LessonInfo | null | undefined, workIds: string[]) {
  return useQuery({
    queryKey: key(lesson?.id, "records", workIds.slice().sort().join(",")),
    enabled: !!lesson,
    queryFn: async () => {
      const { data: enr, error } = await db.from("enrollments")
        .select("student_id, students!inner(id, full_name)")
        .eq("class_id", lesson!.class_id).lte("start_date", lesson!.date).or(`end_date.is.null,end_date.gte.${lesson!.date}`);
      if (error) throw error;
      const names: Record<string, string> = {};
      for (const e of enr ?? []) names[e.student_id] = e.students?.full_name ?? "";
      const workOwner: Record<string, string> = {};
      if (workIds.length) {
        const { data: works } = await db.from("student_work").select("id, student_id").in("id", workIds);
        for (const w of works ?? []) if (w.student_id) workOwner[w.id] = w.student_id;
      }
      return { names, enrolled: Object.keys(names), workOwner };
    },
  });
}

async function functionError(error: any): Promise<string> {
  try {
    const body = await error?.context?.json?.();
    if (body?.error) return String(body.error);
  } catch { /* fall through */ }
  return error?.message ?? "The draft could not be started";
}

export function useBuildDraft(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (redo: boolean) => {
      const { data, error } = await supabase.functions.invoke("lesson-report-draft", { body: { session_id: sessionId, redo } });
      if (error) throw new Error(await functionError(error));
      return data as { status: string; run: number };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId, "draft") }),
  });
}

/**
 * Approve. Aurelia C8 (R11 Major 1, the lead's addition): through approve_lesson_report_if_unchanged with the approval time
 * the page read just before (`expectedApprovedAt`, exactly as PostgREST gave it), so the database itself refuses a page
 * that is out of date (APPROVAL_CHANGED, nothing written). Until that migration is pasted (PGRST202) the call is
 * approve_lesson_report with the same arguments as before (sendApproval, src/lib/lessonReportApproval.ts).
 */
export function useApproveReport(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { args: ApprovalArgs; expectedApprovedAt: string | null }) =>
      // The two names written out, so scripts/pgtest/money-write-paths.test.mjs sees both calls (no other name is sent).
      sendApproval((fn, a) => fn === "approve_lesson_report_if_unchanged"
        ? db.rpc("approve_lesson_report_if_unchanged", a)
        : db.rpc("approve_lesson_report", a), v.args, v.expectedApprovedAt),
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId) }),
  });
}
