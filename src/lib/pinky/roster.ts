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

const ROSTER_FRESH_TTL_MS = 60_000;
const ROSTER_SWR_MAX_AGE_MS = 15 * 60_000;
const NICKNAME_CACHE_TTL_MS = 10 * 60_000;

let rosterCache: CachedRosterEntry | null = null;
const inFlightRosterByKey = new Map<string, Promise<{ students: PinkyRosterStudent[]; registerSaved: boolean }>>();
const nicknameCacheByClass = new Map<string, { at: number; map: Map<string, string[]> }>();

export function invalidatePinkyRosterCache(clearNicknames = false): void {
  rosterCache = null;
  inFlightRosterByKey.clear();
  if (clearNicknames) {
    nicknameCacheByClass.clear();
  }
}

function buildRosterCacheKey(
  userId: string | null | undefined,
  classId: string,
  sessionId: string | null,
): string {
  return `${userId || "anon"}:${classId}:${sessionId || "none"}`;
}

/** Synchronous 0 ms read of the warm class roster when cached within the 15-minute SWR window. */
export function peekPinkyClassRoster(
  classId: string | null,
  sessionId: string | null,
  userId?: string | null,
): { students: PinkyRosterStudent[]; registerSaved: boolean } | null {
  if (!classId || !rosterCache) return null;
  const cacheKey = buildRosterCacheKey(userId, classId, sessionId);
  if (rosterCache.key !== cacheKey) return null;
  if (Date.now() - rosterCache.at >= ROSTER_SWR_MAX_AGE_MS) return null;
  return { students: rosterCache.students, registerSaved: rosterCache.registerSaved };
}

async function fetchFreshPinkyRoster(
  classId: string,
  sessionId: string | null,
  cacheKey: string,
): Promise<{ students: PinkyRosterStudent[]; registerSaved: boolean }> {
  const existing = inFlightRosterByKey.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const today = hanoiNow().date;
    const monthStart = `${today.slice(0, 7)}-01`;

    // Single parallel wave: sessions, attendance, enrollments, AND class point_transactions run simultaneously
    const [sessRes, attRes, enrRes, ptsRes] = await Promise.all([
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
      supabase
        .from("point_transactions")
        .select("student_id, points, date")
        .eq("class_id", classId)
        .gte("date", monthStart),
    ]);

    const byId = new Map<
      string,
      { id: string; name: string; mark: string | null; here: boolean }
    >();

    for (const r of attRes.data ?? []) {
      const st = r.students;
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
    for (const r of enrRes.data ?? []) {
      if (r.end_date && String(r.end_date) < today) continue;
      const st = r.students;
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

    // A class that could not be read is not an empty class.
    if (!byId.size && (attRes.error || enrRes.error)) throw new Error("class_list_unreadable");
    const readAll = !attRes.error && !enrRes.error && !ptsRes.error && !sessRes.error;

    const ordered = [...byId.values()].sort((a, b) => {
      if (a.here !== b.here) return a.here ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const registerSaved = sessRes.data?.status === "Held";
    if (!ordered.length) {
      rosterCache = { key: cacheKey, at: Date.now(), students: [], registerSaved };
      return { students: [], registerSaved };
    }

    const studentIds = ordered.map((s) => s.id);
    const studentIdSet = new Set(studentIds);

    // Reuse 10-minute per-class nickname cache so background SWR refreshes take only 1 parallel wave
    let nickMap: Map<string, string[]>;
    const cachedNicks = nicknameCacheByClass.get(classId);
    if (cachedNicks && Date.now() - cachedNicks.at < NICKNAME_CACHE_TTL_MS) {
      nickMap = cachedNicks.map;
    } else {
      nickMap = new Map<string, string[]>();
      const nickRes = await supabase
        .from("student_nicknames")
        .select("student_id, nickname")
        .in("student_id", studentIds);
      if (!nickRes.error && Array.isArray(nickRes.data)) {
        for (const row of nickRes.data) {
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
      if (!nickRes.error) nicknameCacheByClass.set(classId, { at: Date.now(), map: nickMap });
    }

    const todayPts = new Map<string, number>();
    const monthPts = new Map<string, number>();
    // No totals at all when they could not be read: an error is never 0 points.
    const ptsRead = !ptsRes.error && Array.isArray(ptsRes.data);
    if (ptsRead) {
      for (const row of ptsRes.data ?? []) {
        const sid = String(row.student_id || "");
        if (!studentIdSet.has(sid)) continue;
        const pts = Number(row.points);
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
      ...(ptsRead
        ? {
            pts: {
              today: todayPts.get(s.id) ?? 0,
              month: monthPts.get(s.id) ?? 0,
              total: monthPts.get(s.id) ?? 0,
            },
          }
        : {}),
    }));

    rosterCache = {
      key: cacheKey,
      // Part of it could not be read: use it now, and read it again next time.
      at: readAll ? Date.now() : Date.now() - ROSTER_FRESH_TTL_MS,
      students,
      registerSaved,
    };
    return { students, registerSaved };
  })();

  inFlightRosterByKey.set(cacheKey, task);
  try {
    return await task;
  } finally {
    if (inFlightRosterByKey.get(cacheKey) === task) {
      inFlightRosterByKey.delete(cacheKey);
    }
  }
}

export async function loadPinkyClassRoster(opts: {
  classId: string | null;
  sessionId: string | null;
  userId?: string | null;
  force?: boolean;
}): Promise<{ students: PinkyRosterStudent[]; registerSaved: boolean }> {
  const { classId, sessionId, userId } = opts;
  if (!classId) return { students: [], registerSaved: false };

  const cacheKey = buildRosterCacheKey(userId, classId, sessionId);
  if (!opts.force && rosterCache && rosterCache.key === cacheKey) {
    const age = Date.now() - rosterCache.at;
    if (age < ROSTER_FRESH_TTL_MS) {
      return { students: rosterCache.students, registerSaved: rosterCache.registerSaved };
    }
    if (age < ROSTER_SWR_MAX_AGE_MS) {
      // Return warm roster in 0 ms and revalidate silently in the background
      void fetchFreshPinkyRoster(classId, sessionId, cacheKey).catch(() => undefined);
      return { students: rosterCache.students, registerSaved: rosterCache.registerSaved };
    }
  }

  return fetchFreshPinkyRoster(classId, sessionId, cacheKey);
}
