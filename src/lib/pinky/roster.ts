/**
 * Loads and caches the active class's student roster, nicknames (`student_nicknames`),
 * session attendance marks (`attendance`), and current-month point totals (`point_transactions`)
 * using the signed-in teacher/admin's own Supabase client (RLS enforced).
 */
import { supabase } from "@/integrations/supabase/client";
import { hanoiNow } from "@/lib/voiceAward/lessonNow";
import type { PinkyRosterStudent } from "./names";

interface CachedRosterEntry {
  key: string;
  at: number;
  students: PinkyRosterStudent[];
  registerSaved: boolean;
}

let rosterCache: CachedRosterEntry | null = null;

export function invalidatePinkyRosterCache(): void {
  rosterCache = null;
}

export async function loadPinkyClassRoster(opts: {
  classId: string | null;
  sessionId: string | null;
  force?: boolean;
}): Promise<{ students: PinkyRosterStudent[]; registerSaved: boolean }> {
  const { classId, sessionId } = opts;
  if (!classId) return { students: [], registerSaved: false };

  const cacheKey = `${classId}:${sessionId || "none"}`;
  if (!opts.force && rosterCache && rosterCache.key === cacheKey && Date.now() - rosterCache.at < 25_000) {
    return { students: rosterCache.students, registerSaved: rosterCache.registerSaved };
  }

  const today = hanoiNow().date;
  const monthStart = `${today.slice(0, 7)}-01`;

  const [sessRes, attRes, enrRes] = await Promise.all([
    sessionId
      ? supabase.from("sessions").select("id, status").eq("id", sessionId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    sessionId
      ? supabase
          .from("attendance")
          .select("student_id, status, students ( id, full_name )")
          .eq("session_id", sessionId)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("enrollments")
      .select("student_id, end_date, students ( id, full_name )")
      .eq("class_id", classId),
  ]);

  const byId = new Map<
    string,
    { id: string; name: string; mark: string | null; here: boolean }
  >();

  for (const r of (attRes.data ?? []) as any[]) {
    const st = Array.isArray(r.students) ? r.students[0] : r.students;
    if (!st?.id || !st?.full_name) continue;
    const mark = typeof r.status === "string" ? r.status : null;
    const away = mark === "Absent" || mark === "Excused";
    byId.set(String(st.id), {
      id: String(st.id),
      name: String(st.full_name).trim(),
      mark,
      here: !away,
    });
  }

  // Fill in any actively enrolled students who do not yet have an attendance row
  for (const r of (enrRes.data ?? []) as any[]) {
    if (r.end_date && String(r.end_date) < today) continue;
    const st = Array.isArray(r.students) ? r.students[0] : r.students;
    if (!st?.id || !st?.full_name) continue;
    const sid = String(st.id);
    if (!byId.has(sid)) {
      byId.set(sid, {
        id: sid,
        name: String(st.full_name).trim(),
        mark: null,
        here: true,
      });
    }
  }

  const ordered = [...byId.values()].sort((a, b) => {
    if (a.here !== b.here) return a.here ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  if (!ordered.length) {
    return { students: [], registerSaved: sessRes.data?.status === "Held" };
  }

  const studentIds = ordered.map((s) => s.id);
  const [nickRes, ptsRes] = await Promise.all([
    (supabase as any)
      .from("student_nicknames")
      .select("student_id, nickname")
      .in("student_id", studentIds),
    supabase
      .from("point_transactions")
      .select("student_id, points_earned, date")
      .eq("class_id", classId)
      .gte("date", monthStart)
      .in("student_id", studentIds),
  ]);

  const nickMap = new Map<string, string[]>();
  if (!nickRes.error && Array.isArray(nickRes.data)) {
    for (const row of nickRes.data as any[]) {
      const sid = String(row.student_id || "");
      const nick = String(row.nickname || "").trim();
      if (!sid || !nick) continue;
      const list = nickMap.get(sid) ?? [];
      if (!list.some((x) => x.toLowerCase() === nick.toLowerCase())) {
        list.push(nick);
      }
      nickMap.set(sid, list);
    }
  }

  const todayPts = new Map<string, number>();
  const monthPts = new Map<string, number>();
  if (!ptsRes.error && Array.isArray(ptsRes.data)) {
    for (const row of ptsRes.data as any[]) {
      const sid = String(row.student_id || "");
      const pts = Number(row.points_earned || 0);
      if (!sid || !Number.isFinite(pts)) continue;
      monthPts.set(sid, (monthPts.get(sid) ?? 0) + pts);
      if (String(row.date || "") === today) {
        todayPts.set(sid, (todayPts.get(sid) ?? 0) + pts);
      }
    }
  }

  const students: PinkyRosterStudent[] = ordered.map((s, index) => ({
    id: s.id,
    ref: `s${index + 1}`,
    name: s.name,
    nicknames: nickMap.get(s.id) ?? [],
    mark: s.mark,
    here: s.here,
    pts: {
      today: todayPts.get(s.id) ?? 0,
      month: monthPts.get(s.id) ?? 0,
      total: monthPts.get(s.id) ?? 0,
    },
  }));

  const registerSaved = sessRes.data?.status === "Held";
  rosterCache = {
    key: cacheKey,
    at: Date.now(),
    students,
    registerSaved,
  };
  return { students, registerSaved };
}
