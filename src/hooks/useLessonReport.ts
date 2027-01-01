import { useCallback, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { sendApproval, type ApprovalArgs } from "@/lib/lessonReportApproval";
import { childPartsRefusal, whyNobodyNamedFromBody, type PartsFreshness } from "@/lib/childPartEvidence";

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
 * Read through useReadApproverName (C11, R14-LI-AUTH Minor 1: the query hook that read it on render had no caller left
 * and is gone).
 */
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
 * The approver's name, read before the approve dialog opens so its words are whole when it opens (they are fixed then),
 * and before a stopped dialog closes. Cached per approver for five minutes. Never rejects: a name that cannot be read in
 * a few seconds is null.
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

export interface LessonAttendanceRow { student_id: string; status: string }

/** The records the approval mapping checks against: children enrolled on the day, live register marks, and whose work is whose. */
export function useLessonRecords(lesson: LessonInfo | null | undefined, workIds: string[]) {
  const qc = useQueryClient();
  const sortedWork = workIds.slice().sort().join(",");
  const readRecords = useCallback(async () => {
    const [enrRes, attRes] = await Promise.all([
      db.from("enrollments")
        .select("student_id, students!inner(id, full_name)")
        .eq("class_id", lesson!.class_id).lte("start_date", lesson!.date).or(`end_date.is.null,end_date.gte.${lesson!.date}`),
      db.from("attendance")
        .select("student_id, status, students(full_name)")
        .eq("session_id", lesson!.id),
    ]);
    if (enrRes.error) throw enrRes.error;
    const names: Record<string, string> = {};
    const enrolled: string[] = [];
    for (const e of enrRes.data ?? []) {
      names[e.student_id] = e.students?.full_name ?? "";
      enrolled.push(e.student_id);
    }
    const attendance: LessonAttendanceRow[] | null = attRes?.error
      ? null
      : (attRes?.data ?? []).map((a: any) => {
          if (a.student_id && !names[a.student_id] && a.students?.full_name) {
            names[a.student_id] = a.students.full_name;
          }
          return { student_id: String(a.student_id), status: String(a.status ?? "") };
        });
    const workOwner: Record<string, string> = {};
    if (workIds.length) {
      const { data: works } = await db.from("student_work").select("id, student_id").in("id", workIds);
      for (const w of works ?? []) if (w.student_id) workOwner[w.id] = w.student_id;
    }
    return { names, enrolled, workOwner, attendance };
  }, [lesson, sortedWork]);

  const queryKey = key(lesson?.id, "records", sortedWork);
  const query = useQuery({
    queryKey,
    enabled: !!lesson,
    queryFn: readRecords,
  });

  const readAttendanceNow = useCallback(async (): Promise<LessonAttendanceRow[] | null> => {
    if (!lesson) return null;
    await qc.cancelQueries({ queryKey, exact: true });
    const fresh = await readRecords();
    qc.setQueryData(queryKey, fresh);
    return fresh.attendance;
  }, [lesson, qc, queryKey, readRecords]);

  return { ...query, readAttendanceNow };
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
 * Write each child's part again (owner, 11 Dec 2026): lesson-report-draft with `children_of`, which keeps the saved
 * draft and writes only the children's highlights and focus again, from the lesson's voices, taps and mics as they are
 * now (the teacher names voices after the first draft is built). The same claim as a build: one run at a time, six a
 * day, and an approved report only with `redo`. The page loads the new run as it loads any rebuilt draft.
 *
 * The lesson goes as `children_of`, WITHOUT `session_id`, on purpose: a copy of the function from before this request
 * existed then refuses it ("session_id is required") and starts nothing. With a flag beside `session_id` it would have
 * rebuilt the whole draft, which is not what the button says. That refusal is said in plain words (childPartsRefusal).
 */
export function useWriteChildParts(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (redo: boolean) => {
      const { data, error } = await supabase.functions.invoke("lesson-report-draft", { body: { children_of: sessionId, redo } });
      if (error) throw new Error(childPartsRefusal(await functionError(error)));
      return data as { status: string; run: number };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId, "draft") }),
  });
}

/**
 * What the children's parts may not know yet: when the lesson's transcript was last made, when its voices were named,
 * and when the mic board last changed (src/lib/childPartEvidence.ts compares them with when the parts were written).
 * Read as the signed-in person: only the lesson's own teacher can read the transcript's row (RLS), so anyone else gets
 * null and the page says nothing. Read again whenever the page shows the report (`active`) and when it regains focus:
 * voices are named on this same page, in Who spoke. Three small reads, no transcript body.
 */
export function useChildPartsFreshness(sessionId: string | undefined, run: number | null, active: boolean) {
  return useQuery({
    queryKey: key(sessionId, "child-parts-freshness", String(run ?? "")),
    enabled: !!sessionId && run !== null && active,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<PartsFreshness | null> => {
      const { data: reports, error } = await db.from("lesson_monitor_reports").select("id, made_at, body")
        .eq("session_id", sessionId).order("made_at", { ascending: false }).limit(1);
      const report = error ? null : reports?.[0] ?? null;
      if (!report) return null;
      const [groups, seats] = await Promise.all([
        db.from("lesson_monitor_voice_groups").select("answer, answered_at").eq("report_id", report.id),
        db.from("lesson_mic_seats").select("created_at").eq("session_id", sessionId).order("created_at", { ascending: false }).limit(1),
      ]);
      const rows: { answer: string | null; answered_at: string | null }[] = groups.error ? [] : groups.data ?? [];
      const waiting = rows.filter((g) => !g.answer).length;
      const anyChildNamed = rows.some((g) => g.answer === "child");
      return {
        reportMadeAt: typeof report.made_at === "string" ? report.made_at : null,
        answeredAt: rows.filter((g) => g.answer && g.answered_at).map((g) => String(g.answered_at)),
        waiting,
        boardAt: seats.error ? null : seats.data?.[0]?.created_at ?? null,
        whyNone: anyChildNamed ? null : whyNobodyNamedFromBody(report.body, waiting),
      };
    },
  });
}

/**
 * Approve. Aurelia C8 (R11 Major 1, the lead's addition): through approve_lesson_report_if_unchanged with the approval time
 * the page read just before (`expectedApprovedAt`, exactly as PostgREST gave it), so the database itself refuses a page
 * that is out of date (APPROVAL_CHANGED, nothing written). The guarded function is live since 4 Dec 2026 and is the only
 * one called (C11, R14-LI-AUTH Minor 1): approve_lesson_report is no longer executable by signed-in accounts, and the
 * page's old fallback to it is gone (sendApproval, src/lib/lessonReportApproval.ts).
 */
export function useApproveReport(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { args: ApprovalArgs; expectedApprovedAt: string | null }) =>
      // The one name written out, so scripts/pgtest/money-write-paths.test.mjs sees the call: whatever sendApproval asks,
      // only the guarded function is ever sent from here.
      sendApproval((_fn, a) => db.rpc("approve_lesson_report_if_unchanged", a), v.args, v.expectedApprovedAt),
    onSettled: () => qc.invalidateQueries({ queryKey: key(sessionId) }),
  });
}
