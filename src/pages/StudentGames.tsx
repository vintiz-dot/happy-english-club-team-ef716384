import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { Missions, missionsOf } from "@/components/arcade/home/Missions";
import { CustomAvatarStudio } from "@/components/student/CustomAvatarStudio";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { asksLeftChildren, CHILD_PARAM, normalizeChildId } from "@/components/family/childSelection";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";
import { SpeakGames } from "@/components/speakGames/SpeakGames";
import { SpeakWords, T } from "@/components/speakGames/text";
import { useChildAudience } from "@/components/student/familyAudience";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { supabase } from "@/integrations/supabase/client";
import { assignedFor, notReady } from "@/lib/arcade/api";
import { HOME_GAMES } from "@/lib/arcade/types";
import { givenName } from "@/lib/givenName";
import { classBook } from "@/lib/lessonDecks/views";
import { databaseStore } from "@/lib/speakGames/api";
import { databasePip } from "@/lib/speakGames/pip";
import { sw } from "@/lib/speakGames/copy";
import type { GameClass } from "@/lib/speakGames/useClassBank";
import { cn } from "@/lib/utils";

/**
 * /student/games, "Speak & Play" (owner, 10 Dec 2026): games a child wins only by speaking English aloud, built
 * from the lessons of the child's own class. The child's own login plays as itself; a family login plays as the
 * child chosen at the top of the page (the remembered-child rule every child page uses), so a parent who came in
 * from the lesson report link can hand the phone over with no password. The database decides who may read and
 * save (can_view_student, and the child must be in the class today).
 */
export default function StudentGames() {
  const { user, role, loading: authLoading } = useAuth();
  const { studentId, view } = useRememberedChildShown();
  const { family, childName } = useChildAudience();
  const { viBeneath } = useAgeBand();
  // The family home's row names the child in the address: that child becomes the one this device shows (the
  // remembered-child rule then decides whether this login may draw him, and the database whether it may read him).
  const [params] = useSearchParams();
  // The home's "game from your teacher" card names the class whose game waits (?class=): that class opens first.
  // A class the child is not in falls back to the first class, as before.
  const [picked, setPicked] = useState<string | null>(() => params.get("class"));
  const { studentId: remembered, setStudentId } = useStudentProfile();
  const named = normalizeChildId(params.get(CHILD_PARAM));
  useEffect(() => {
    if (named && named !== normalizeChildId(remembered)) setStudentId(named);
  }, [named, remembered, setStudentId]);
  const title = sw("title");

  // A child's own login with no child remembered on this device: the student record linked to the login.
  const own = useQuery({
    queryKey: ["resolve-student-id", user?.id, studentId],
    enabled: !!user && !studentId && !authLoading && !asksLeftChildren(role, false),
    queryFn: async () => (await supabase.from("students").select("id").eq("linked_user_id", user!.id).maybeSingle()).data?.id ?? null,
  });
  const child = studentId || own.data || undefined;

  const classes = useQuery({
    queryKey: ["speak-classes", child],
    enabled: !!child,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("enrollments")
        .select("class_id, start_date, end_date, classes!inner(id, name, curriculum, age_range)")
        .eq("student_id", child!);
      if (error) throw error;
      const out: GameClass[] = [];
      for (const e of (data ?? []) as unknown as { start_date: string | null; end_date: string | null; classes: { id: string; name: string | null; curriculum: string | null; age_range: string | null } | null }[]) {
        if (!e.classes?.id || (e.end_date && e.end_date < today) || out.some((c) => c.id === e.classes!.id)) continue;
        out.push({ id: e.classes.id, name: e.classes.name || "Class", curriculum: e.classes.curriculum, ageRange: e.classes.age_range });
      }
      // classes whose book has games first
      return out.sort((a, b) => Number(classBook(b.curriculum) !== null) - Number(classBook(a.curriculum) !== null) || a.name.localeCompare(b.name));
    },
  });

  // Where each class is: the deck its teacher last presented (the lesson slides shelf asks the same question).
  const now = useQuery({
    queryKey: ["student-class-deck-now", child],
    enabled: !!child,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc.call(supabase, "student_class_deck_now", { p_student_id: child });
      const out: Record<string, string> = {};
      if (!error) for (const r of (data ?? []) as { class_id: string; deck_id: string }[]) out[r.class_id] = r.deck_id;
      return out;
    },
  });

  // Only the teacher assigns a game (owner, 11 Dec 2026): the child sees the games set for home for this class,
  // and nothing else. The database refuses a play of a game that is not set, so this list is only what is shown.
  const set = useQuery({
    queryKey: ["arcade-assigned", child],
    enabled: !!child,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try { return await assignedFor(child!); }
      catch (e) { if (notReady(e)) return null; throw e; } // before the update that brings assigning: as it was
    },
  });

  const list = classes.data ?? [];
  const cls = list.find((c) => c.id === picked) ?? list[0] ?? null;
  const store = useMemo(() => (child && cls ? databaseStore(child, cls.id) : null), [child, cls]);
  const pip = useMemo(() => (child && cls ? databasePip(child, cls.id) : undefined), [child, cls]);
  // the older home games set for this class (the arcade's own games on a question set are the missions below)
  const allowed = useMemo(() => (set.data === null ? undefined : (set.data ?? []).filter((a) => a.place === "home" && a.classId === cls?.id && HOME_GAMES.some((g) => g.id === a.game)).map((a) => a.game)), [set.data, cls?.id]);
  // Missions: an arcade game on the teacher's question set, set for home for this class.
  const missions = useMemo(() => missionsOf(set.data, cls?.id), [set.data, cls?.id]);
  // ONLY this child's own record (name + avatar_url): never reads any classmate.
  const me = useQuery({
    queryKey: ["arcade-mission-self", child],
    enabled: !!child,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("students").select("full_name, avatar_url").eq("id", child!).maybeSingle();
      return {
        fullName: data?.full_name ?? "",
        given: givenName(data?.full_name ?? ""),
        avatarUrl: data?.avatar_url ?? null,
      };
    },
  });

  if (view === "family") {
    return (
      <Layout title={title.en}>
        <Page variant="reading"><FamilyNoChildShown page="games" /></Page>
      </Layout>
    );
  }

  const lead = family && childName ? sw("lead.family", { name: childName }) : sw("lead.child");
  const vi = viBeneath || family;

  return (
    <Layout title={title.en}>
      <Page variant="workspace">
        <SpeakWords vi={vi} viFirst={family}>
          <PageHeader
            title={<T k="title" viClassName="font-sans" />}
            description={
              <>
                {family && vi ? (
                  <>
                    <span lang="vi" className="block">{lead.vi}</span>
                    <span className="block text-hec-small">{lead.en}</span>
                  </>
                ) : (
                  <>
                    <span className="block">{lead.en}</span>
                    {vi && <span lang="vi" className="block text-hec-small">{lead.vi}</span>}
                  </>
                )}
                {vi && <span className="mt-2 block text-hec-caption text-hec-ink-faint"><T k="viDraft" /></span>}
              </>
            }
          />
          {list.length > 1 && (
            <div role="group" aria-label="Class" className="flex flex-wrap gap-2">
              {list.map((c) => (
                <button
                  key={c.id} type="button" aria-pressed={cls?.id === c.id} onClick={() => setPicked(c.id)}
                  className={cn(
                    "min-h-hec-target rounded-full border px-4 py-2 text-hec-small font-medium transition-colors duration-hec-hover ease-hec", FOCUS,
                    cls?.id === c.id ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {!child || classes.isLoading || now.isLoading || set.isLoading ? (
            view === "own" && !own.isLoading && !child ? <EmptyState kind="none" title={<T k="noBook" />} /> : <SkeletonRows rows={4} label={sw("loading").en} />
          ) : (classes.isError && !classes.data) || (set.isError && set.data === undefined) ? (
            // a list that could not be read is not an empty list: never "nothing set"
            <ErrorState
              title={<T k="list.failed" />} body={<T k="list.failed.body" />} data-games-list-failed
              retrying={classes.isFetching || set.isFetching} retryLabel={sw("pip.retry").en} onRetry={() => { void classes.refetch(); void set.refetch(); }}
            />
          ) : !cls || !store ? (
            <EmptyState kind="none" title={<T k="noBook" />} body={<T k="noBook.body" />} />
          ) : (
            <>
              <CustomAvatarStudio
                compact
                studentId={child}
                studentName={childName || me.data?.fullName || me.data?.given || "Student"}
                currentAvatarUrl={me.data?.avatarUrl ?? null}
              />
              {missions.length > 0 && (
                <Missions
                  key={`m:${child}:${cls.id}`}
                  studentId={child}
                  name={childName || me.data?.given || ""}
                  avatarUrl={me.data?.avatarUrl ?? null}
                  cls={cls}
                  missions={missions}
                  vi={vi}
                  viFirst={family}
                  onChanged={() => { void set.refetch(); }}
                />
              )}
              {allowed && allowed.length === 0 ? (
                missions.length === 0 && <EmptyState kind="none" title={<T k="notSet" />} body={<T k="notSet.body" />} data-games-not-set />
              ) : (
                <SpeakGames key={`${child}:${cls.id}`} store={store} pip={pip} storeKey={`${child}:${cls.id}`} cls={cls} nowDeckId={now.data?.[cls.id] ?? null} allowed={allowed} />
              )}
            </>
          )}
        </SpeakWords>
      </Page>
    </Layout>
  );
}
