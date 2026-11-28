/**
 * FamilyDashboard — the parents' home, "The Learning Portrait" (Aurelia FAM-HOME).
 *
 * Family-role users previously had NO landing page at all (Dashboard.tsx
 * redirected every other role and left family on a blank screen). This
 * gives parents a per-child portrait — the teacher-approved CEFR level,
 * points, attendance, the latest approved lesson note and practice at home —
 * plus the HEC assistant behind a button for questions in their own words.
 *
 * Every query here runs through the parent's own session, so RLS decides
 * what is visible: their children, and only their children (policies from
 * migration 20260730130000). It never calls a tuition function: the
 * "needs you" card states no amount (NeedsYouCard).
 *
 * Aurelia FAM-HOME (29 Nov 2026): the reads are the same tables, filters and
 * row limits as before; the attendance select gains its `date` column and
 * the approved-level row's `assessed_at` (already selected) is kept, so the
 * portrait can draw a register strip and date the level. A failed read is
 * shown as a failure with Retry, never as "no children" or an empty part.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { PointsHistoryDialog } from "@/components/student/PointsHistoryDialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import Layout from "@/components/Layout";
import {
  EmptyState,
  ErrorState,
  Page,
  SkeletonCard,
  SkeletonRows,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { Welcome } from "@/components/fx/Welcome";
import { motionDur, useMotionLevel } from "@/components/fx/motion";
import { NeedsYouCard } from "@/components/family/NeedsYouCard";
import { greetingKey } from "@/components/family/FamilyGreeting";
import { FamilyBi } from "@/components/family/FamilyBi";
import { ChildPortrait } from "@/components/family/portrait/ChildPortrait";
import { FamilyAssistant } from "@/components/family/portrait/FamilyAssistant";
import type { AttendanceMark } from "@/components/family/portrait/AttendanceStrip";
import { familyCopy } from "@/lib/copy/family";

interface ChildSummary {
  id: string;
  full_name: string;
  avatar_url: string | null;
  cefr: string | null;
  journey: string | null;
  total_points: number;
  /** The child's level (server), when the summary is available. */
  level?: number;
  attendance: { present: number; total: number };
  lessons: Array<{ lesson_date: string; title: string | null; summary: string | null; homework: string | null }>;
  /** Aurelia FAM-HOME: when the approved level was assessed (cefr_assessments.assessed_at). */
  cefrAt?: string | null;
  /** Aurelia FAM-HOME: the approved-level read failed (not "no level"). */
  levelFailed?: boolean;
  /** Aurelia FAM-HOME: the points read failed, so the figure would not be the child's. */
  pointsFailed?: boolean;
}

// BEGIN fetchChildren
/**
 * Aurelia FAM-HOME: the portrait needs each register row's DATE, and to know when a read failed (so a failure is
 * not drawn as "no marks" or "no note"). Both ride on a symbol key: JSON.stringify skips symbol keys, so the output
 * that scripts/familyDashboardBatch.test.ts compares with the original stays byte-identical, and object spread
 * (withApprovedLevels, withPoints) carries it along.
 */
const PORTRAIT_EXTRA = Symbol.for("hec.family.portraitExtra");
type AttRow = { date: string; status: string };
function withPortraitExtra(c: ChildSummary, attendance: AttRow[] | null, lessonsFailed: boolean): ChildSummary {
  (c as unknown as Record<symbol, unknown>)[PORTRAIT_EXTRA] = {
    attendance: attendance ? attendance.map((r) => ({ date: r.date, status: r.status })) : null,
    lessonsFailed,
  };
  return c;
}

interface Kid { id: string; full_name: string; avatar_url: string | null }
/** The one thing fetchChildren needs from a client: the caller's own supabase client. */
type Query = any; // PostgREST builder; the generated types do not list every table used here
interface Db { from(table: string): Query }

/** PostgREST returns at most this many rows per request unless told otherwise. */
const POSTGREST_ROW_CAP = 1000;

/** Original shape: five requests per child. Kept verbatim as the fallback. */
async function fetchChildrenPerChild(client: Db, children: Kid[], since: string): Promise<ChildSummary[]> {
  return Promise.all(
    children.map(async (kid): Promise<ChildSummary> => {
      const [profile, points, att, enr] = await Promise.all([
        client
          .from("student_learning_profiles")
          .select("summary, cefr_estimate")
          .eq("student_id", kid.id).maybeSingle(),
        client
          .from("student_points")
          .select("total_points").eq("student_id", kid.id).maybeSingle(),
        client
          .from("attendance")
          .select("date, status").eq("student_id", kid.id).gte("date", since),
        client
          .from("enrollments").select("class_id").eq("student_id", kid.id),
      ]);

      const classIds = [...new Set((enr.data || []).map((r: { class_id: string }) => r.class_id))];
      let lessons: ChildSummary["lessons"] = [];
      let lessonsFailed = !!enr.error;
      if (classIds.length) {
        const { data: ov, error: ovError } = await client
          .from("lesson_overviews")
          .select("lesson_date, title, summary, homework")
          .in("class_id", classIds)
          .order("lesson_date", { ascending: false })
          .limit(3);
        lessons = ov || [];
        if (ovError) lessonsFailed = true;
      }

      const attRows: AttRow[] = att.data || [];
      return withPortraitExtra({
        id: kid.id,
        full_name: kid.full_name,
        avatar_url: kid.avatar_url,
        cefr: profile.data?.cefr_estimate ?? null,
        journey: profile.data?.summary ?? null,
        total_points: points.data?.total_points ?? 0,
        attendance: {
          present: attRows.filter((a) => a.status === "Present" || a.status === "Late").length,
          total: attRows.length,
        },
        lessons,
      }, att.error ? null : attRows, lessonsFailed);
    }),
  );
}

/**
 * One request per table (.in("student_id", ids)) instead of one per child.
 * Same tables, same column lists, same caller client (RLS unchanged).
 * lesson_overviews stays one request per distinct class set: its .limit(3)
 * is per child, so it cannot be batched without changing which rows return.
 * Returns null (caller falls back to the per-child path) when a batched
 * request errored or came back as long as PostgREST's row cap allows.
 */
async function fetchChildrenBatched(client: Db, children: Kid[], since: string): Promise<ChildSummary[] | null> {
  const ids = children.map((k) => k.id);
  const [profiles, points, att, enr] = await Promise.all([
    client.from("student_learning_profiles").select("student_id, summary, cefr_estimate").in("student_id", ids),
    client.from("student_points").select("student_id, total_points").in("student_id", ids),
    client.from("attendance").select("student_id, date, status").in("student_id", ids).gte("date", since),
    client.from("enrollments").select("student_id, class_id").in("student_id", ids),
  ]);
  for (const r of [profiles, points, att, enr]) {
    if (r.error || !Array.isArray(r.data) || r.data.length >= POSTGREST_ROW_CAP) return null;
  }

  const group = <T extends { student_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) {
      const l = m.get(r.student_id);
      if (l) l.push(r); else m.set(r.student_id, [r]);
    }
    return m;
  };
  const profBy = group<{ student_id: string; summary: string | null; cefr_estimate: string | null }>(profiles.data);
  const ptsBy = group<{ student_id: string; total_points: number }>(points.data);
  const attBy = group<{ student_id: string; date: string; status: string }>(att.data);
  const enrBy = group<{ student_id: string; class_id: string }>(enr.data);
  // .maybeSingle() yields no data for zero rows AND for more than one row.
  const single = <T,>(m: Map<string, T[]>, id: string): T | null => {
    const l = m.get(id);
    return l && l.length === 1 ? l[0] : null;
  };

  // One lesson_overviews request per distinct class set, shared by children with that set.
  const lessonsBySet = new Map<string, Promise<{ rows: ChildSummary["lessons"]; failed: boolean }>>();
  return Promise.all(
    children.map(async (kid): Promise<ChildSummary> => {
      const classIds = [...new Set((enrBy.get(kid.id) || []).map((r) => r.class_id))];
      let lessons: ChildSummary["lessons"] = [];
      let lessonsFailed = false;
      if (classIds.length) {
        const key = JSON.stringify([...classIds].sort());
        let p = lessonsBySet.get(key);
        if (!p) {
          p = (async () => {
            const { data: ov, error: ovError } = await client
              .from("lesson_overviews")
              .select("lesson_date, title, summary, homework")
              .in("class_id", classIds)
              .order("lesson_date", { ascending: false })
              .limit(3);
            return { rows: ov || [], failed: !!ovError };
          })();
          lessonsBySet.set(key, p);
        }
        const got = await p;
        lessons = [...got.rows];
        lessonsFailed = got.failed;
      }
      const profile = single(profBy, kid.id);
      const pts = single(ptsBy, kid.id);
      const attRows = attBy.get(kid.id) || [];
      return withPortraitExtra({
        id: kid.id,
        full_name: kid.full_name,
        avatar_url: kid.avatar_url,
        cefr: profile?.cefr_estimate ?? null,
        journey: profile?.summary ?? null,
        total_points: pts?.total_points ?? 0,
        attendance: {
          present: attRows.filter((a) => a.status === "Present" || a.status === "Late").length,
          total: attRows.length,
        },
        lessons,
      }, attRows, lessonsFailed);
    }),
  );
}

export async function fetchChildren(client: Db): Promise<ChildSummary[]> {
  // RLS: a family user's students select returns exactly their children.
  const { data: kids, error: kidsError } = await client
    .from("students")
    .select("id, full_name, avatar_url")
    .eq("is_active", true)
    .order("full_name");
  // A failed lookup is not "no children": let the page say it could not load.
  if (kidsError) throw new Error(kidsError.message || "Could not load the family's students");
  const children: Kid[] = kids || [];
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  if (!children.length) return [];
  return (await fetchChildrenBatched(client, children, since)) ?? fetchChildrenPerChild(client, children, since);
}
// END fetchChildren

/**
 * Each child's level: the latest APPROVED CEFR level (cefr_assessments holds
 * only published points - a teacher's own, or a model's once a teacher
 * approved it: 20261117151000), and no model-written summary. The learning
 * profile (an AI summary and estimate no teacher approves) is staff-only
 * since 20261117152000; fetchChildren still asks for it (its batching is
 * tested against the original) and now gets nothing, and whatever it returns
 * is dropped here so a stale policy could not put it back on the card.
 * Aurelia FAM-HOME: keeps the row's assessed_at (already selected) as the
 * level's date, and marks a failed read instead of showing no level.
 */
export async function withApprovedLevels(client: Db, children: ChildSummary[]): Promise<ChildSummary[]> {
  const cleared = children.map((c) => ({ ...c, cefr: null, journey: null, cefrAt: null }));
  if (!cleared.length) return cleared;
  const { data, error } = await client
    .from("cefr_assessments")
    .select("student_id, level, assessed_at, created_at")
    .in("student_id", cleared.map((c) => c.id))
    .order("assessed_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(POSTGREST_ROW_CAP);
  if (error || !Array.isArray(data)) return cleared.map((c) => ({ ...c, levelFailed: true }));
  const latest = new Map<string, { level: string; at: string | null }>();
  for (const r of data as Array<{ student_id: string; level: string; assessed_at: string | null }>) {
    if (!latest.has(r.student_id)) latest.set(r.student_id, { level: r.level, at: r.assessed_at ?? null });
  }
  return cleared.map((c) => {
    const l = latest.get(c.id);
    return { ...c, cefr: l?.level ?? null, cefrAt: l?.at ?? null };
  });
}

/**
 * Each child's points: every point ever earned, every class, with the
 * level, from student_points_summary (20261117120000). fetchChildren read
 * "the" student_points row with maybeSingle, but there is one per class
 * per month, so any child with two came back as 0 - 51 of 57 children on
 * 17 Nov 2026. fetchChildren is left as it was (its batching is tested
 * against the original); the figure shown is replaced here.
 * Aurelia FAM-HOME: a failed read is marked, so the portrait says the points
 * could not be loaded instead of showing the old per-row figure.
 */
async function withPoints(children: ChildSummary[]): Promise<ChildSummary[]> {
  if (!children.length) return children;
  const { data, error } = await supabase.rpc("student_points_summary" as never, {
    p_students: children.map((c) => c.id),
  } as never);
  if (error || !data) return children.map((c) => ({ ...c, pointsFailed: true }));
  const byId = data as unknown as Record<string, { all_time: number; level: { level: number } }>;
  return children.map((c) => (byId[c.id] ? { ...c, total_points: Number(byId[c.id].all_time) || 0, level: byId[c.id].level?.level } : c));
}

function useChildren(userId?: string) {
  return useQuery<ChildSummary[]>({
    queryKey: ["family-children", userId],
    enabled: !!userId,
    queryFn: async () => withPoints(await withApprovedLevels(supabase, await fetchChildren(supabase))),
  });
}

/** The register rows and read failures fetchChildren carried on its symbol key (see PORTRAIT_EXTRA). */
function portraitExtraOf(c: ChildSummary): { attendance: AttendanceMark[] | null; lessonsFailed: boolean } {
  const raw = (c as unknown as Record<symbol, unknown>)[PORTRAIT_EXTRA] as
    | { attendance: AttendanceMark[] | null; lessonsFailed: boolean }
    | undefined;
  if (!raw) return { attendance: [], lessonsFailed: false };
  return { attendance: raw.attendance, lessonsFailed: raw.lessonsFailed };
}

function Loading() {
  return (
    <div className="space-y-8">
      <SkeletonCard lines={1} label={familyCopy["home.loading"].en} />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <SkeletonRows rows={4} figure={false} className="lg:col-span-8" label={familyCopy["home.loading"].en} />
        <SkeletonCard figure className="lg:col-span-4" label={familyCopy["home.loading"].en} />
      </div>
    </div>
  );
}

export default function FamilyDashboard() {
  const { user } = useAuth();
  const { studentId, setStudentId } = useStudentProfile();
  const { data: children = [], isLoading, isError, refetch, isFetching } = useChildren(user?.id);
  const [historyFor, setHistoryFor] = useState<{ id: string; name: string } | null>(null);
  const motionLevel = useMotionLevel();

  // The selected child is the app's one selection (StudentProfileContext, the header switcher's), so the tabs,
  // the switcher and the student pages a parent opens from here all name the same child.
  const selected = children.find((c) => c.id === studentId) ?? children[0] ?? null;
  const ready = !isLoading && !isError;

  const portraitOf = (kid: ChildSummary) => {
    const extra = portraitExtraOf(kid);
    return (
      <ChildPortrait
        child={kid}
        marks={extra.attendance ?? []}
        attendanceFailed={extra.attendance === null}
        lessonsFailed={extra.lessonsFailed}
        onOpenPoints={() => setHistoryFor({ id: kid.id, name: kid.full_name })}
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  };

  return (
    <Layout title="Family Dashboard">
      {historyFor && (
        <PointsHistoryDialog
          studentId={historyFor.id}
          studentName={historyFor.name}
          open={!!historyFor}
          onOpenChange={(o) => !o && setHistoryFor(null)}
        />
      )}
      {/* The shell's <main> already sets the 16 px gutter, so the Page adds none of its own. */}
      <Page variant="workspace" className="px-0 pt-0 sm:px-0 lg:px-0 lg:pt-4">
        <Welcome
          scope="family-home"
          userId={user?.id}
          lines={[
            <span key="greet" className="block text-hec-h2 text-hec-ink-soft">
              <FamilyBi k={greetingKey()} viClassName="font-sans text-hec-small" />
            </span>,
            <FamilyBi key="heading" k="home.heading" viClassName="font-display text-hec-h3 text-hec-ink-soft" />,
          ]}
        >
          <p className="max-w-prose text-hec-body text-hec-ink-soft">
            <FamilyBi k="home.description" viClassName="text-hec-small" />
          </p>
        </Welcome>

        {/* Something that needs the parent comes first, plainly worded, with its own action (the tuition link). */}
        {ready && children.length > 0 && <NeedsYouCard />}

        {isLoading && <Loading />}

        {!isLoading && isError && (
          <ErrorState
            as="h2"
            title={<FamilyBi k="home.failed" viClassName="text-hec-small" />}
            body={<FamilyBi k="home.failedBody" viClassName="text-hec-caption" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={familyCopy["home.retry"].en}
            retryingLabel={familyCopy["home.retrying"].en}
          />
        )}

        {ready && children.length === 0 && (
          <EmptyState
            as="h2"
            kind="none"
            title={<FamilyBi k="home.noChildren" viClassName="font-sans text-hec-small" />}
            body={<FamilyBi k="home.noChildrenBody" viClassName="text-hec-caption" />}
          />
        )}

        {ready && children.length === 1 && selected && portraitOf(selected)}

        {ready && children.length > 1 && selected && (
          <UnderlineTabs
            label={familyCopy["home.chooseChild"].en}
            items={children.map((kid) => ({ value: kid.id, label: kid.full_name }))}
            value={selected.id}
            onValueChange={(id) => setStudentId(id)}
          >
            {children.map((kid) => (
              <UnderlineTabsContent key={kid.id} value={kid.id} className="mt-8">
                {/* A calm cross-fade between children: opacity only, the tab duration; at once when motion is off. */}
                <motion.div
                  initial={motionLevel === "off" ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: motionLevel === "off" ? 0 : motionDur.tab }}
                >
                  {portraitOf(kid)}
                </motion.div>
              </UnderlineTabsContent>
            ))}
          </UnderlineTabs>
        )}

        {ready && children.length > 0 && <FamilyAssistant className="border-t border-hec-line pt-8" />}
      </Page>
    </Layout>
  );
}
