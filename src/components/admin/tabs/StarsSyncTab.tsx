/**
 * Stars Sync - mirrors registers and points from Pixel Pal into HEC.
 *
 * Every decision about a child's record is made in the database
 * (stars_sync_apply_page, 20261027100000); the edge function stars-sync
 * fetches Pixel Pal's feed and calls it, every five minutes or when an
 * admin presses "Run now". This page is where an admin sets it up, sees
 * what it did, and settles what it would not do on its own.
 *
 * THE PAGE IS IN FOUR PARTS. Records and Tools are where an admin spends
 * their time once it is running - see StarsRecordsCenter and StarsTools in
 * ../stars. To settle is the conflicts. Setup keeps the order of setting
 * it up: start date and teacher, then classes, then children, then one
 * supervised run, then the switch.
 *
 * PIXEL PAL'S LIST OF CHILDREN IS NEVER STORED. It reaches this page's
 * memory live from the stars-roster function, or from a paste, and only the
 * pairs of ids an admin confirms are saved. Names stay in Pixel Pal, where
 * they came from.
 *
 * See docs/STARS_SYNC_SETUP.md.
 */
import { useCallback, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { SectionHeader } from "@/components/quest/SectionHeader";
import { toast } from "sonner";
import { dayjs } from "@/lib/date";
import { parsePastedRoster } from "@/lib/starsRoster";
import { starsResolveRefusalText } from "@/lib/lessonPayGuard";
import { toRecords, type RecordContext, type RecordsView, type StarsRecord } from "@/lib/starsRecords";
import { StarsRecordsCenter, type RecordsFocus } from "@/components/admin/stars/StarsRecordsCenter";
import { StarsTools } from "@/components/admin/stars/StarsTools";
import { mergeRosters, useBeforeStartCount, useLiveRoster, useStarsRecords } from "@/components/admin/stars/useStarsData";
import {
  AlertTriangle, CheckCircle2, ClipboardPaste, Link2, ListChecks, Loader2,
  PauseCircle, Play, Scale, Settings2, Trash2, Users, Wrench,
} from "lucide-react";

/** A Select item cannot have an empty value; this stands for "none". */
const NONE = "__none__";

const SECTIONS = ["records", "tools", "settle", "setup"] as const;
type Section = (typeof SECTIONS)[number];

// Remembered here rather than in the address: the sidebar marks the page
// it is on by comparing the whole query string with "?tab=stars-sync".
const SECTION_KEY = "hec.stars.section.v1";

function readSection(): Section | null {
  try {
    const stored = localStorage.getItem(SECTION_KEY);
    return SECTIONS.includes(stored as Section) ? (stored as Section) : null;
  } catch {
    return null;
  }
}

const OUTCOME_LABEL: Record<string, string> = {
  applied: "Applied",
  conflict: "Conflict",
  retracted: "Withdrawn",
  rejected: "Refused",
  duplicate: "Duplicate",
  skipped_unmapped: "Waiting: not matched",
  skipped_no_session: "Waiting: no lesson",
  skipped_no_homework: "Waiting: no homework",
  skipped_disabled: "Waiting: paused",
  skipped_not_permitted: "Waiting: teacher",
  skipped_not_enrolled: "Waiting: not enrolled",
  skipped_unsupported: "Waiting: not supported yet",
  skipped_before_start: "Before start date",
};

type ReadinessStatus = "ready" | "partial" | "paused" | "blocked";

interface Readiness {
  stars_class_id: string;
  class_id: string;
  class_name: string;
  teacher_id: string | null;
  teacher_name: string | null;
  can_sync: boolean;
  via_roster: boolean;
  map_enabled: boolean;
  status: ReadinessStatus;
  detail: string;
}

interface SyncStatus {
  schedule_installed: boolean;
  http_installed: boolean;
  function_known: boolean;
  running: boolean;
  pending: number;
  open_conflicts: number;
  effects_queued?: number;
  effects_failing?: number;
  /** Only there once 20261104090000 is applied. */
  homework_engine?: boolean;
}

interface RunSummary {
  counts?: Record<string, number>;
  pages?: number;
  warnings?: string[];
}

const STATUS_BADGE: Record<ReadinessStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" }> = {
  ready: { label: "Ready", variant: "success" },
  partial: { label: "Works for now", variant: "warning" },
  paused: { label: "Paused", variant: "secondary" },
  blocked: { label: "Blocked", variant: "destructive" },
};

function describeCounts(counts: Record<string, number> | undefined): string {
  if (!counts) return "nothing to do";
  const parts = Object.entries(counts)
    .filter(([k, n]) => n > 0 && k !== "already_done")
    .map(([k, n]) => `${n} ${(OUTCOME_LABEL[k] ?? k).toLowerCase()}`);
  return parts.length ? parts.join(", ") : "nothing new";
}

/** A function error's own message, where the response carried one. */
async function functionErrorMessage(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } })?.context;
  try {
    const body = (await ctx?.json?.()) as { error?: string; message?: string } | undefined;
    if (body?.error) return body.error;
    if (body?.message) return body.message;
  } catch {
    // fall through to the generic message
  }
  return error instanceof Error ? error.message : "The sync could not be run.";
}

export default function StarsSyncTab() {
  const queryClient = useQueryClient();
  const refresh = () => {
    for (const k of ["stars-connection", "stars-cursor", "stars-status", "stars-class-map",
                     "stars-student-map", "stars-readiness", "stars-records",
                     "stars-records-before-start", "stars-link-evidence", "stars-conflicts",
                     "stars-enrolled"]) {
      queryClient.invalidateQueries({ queryKey: [k] });
    }
  };
  const fail = (e: unknown, fallback: string) => toast.error(e instanceof Error ? e.message : fallback);

  /* --------------------------------------------------------- reads */

  const connection = useQuery({
    queryKey: ["stars-connection"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stars_sync_connection")
        .select("enabled, default_teacher_id, sync_from, max_points_per_event, max_points_per_day")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const cursor = useQuery({
    queryKey: ["stars-cursor"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stars_sync_cursor")
        .select("last_seq, last_run_at, last_error, last_summary, last_run_by")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: 60_000,
  });

  const status = useQuery({
    queryKey: ["stars-status"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("stars_sync_status");
      if (error) throw error;
      return data as unknown as SyncStatus;
    },
    refetchInterval: 60_000,
  });

  const teachers = useQuery({
    queryKey: ["stars-teachers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers").select("id, full_name, is_active, user_id").order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const classes = useQuery({
    queryKey: ["stars-classes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes").select("id, name, is_active").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const students = useQuery({
    queryKey: ["stars-students"],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("id, full_name").order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const classMap = useQuery({
    queryKey: ["stars-class-map"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stars_class_map").select("stars_class_id, class_id, teacher_id, enabled");
      if (error) throw error;
      return data ?? [];
    },
  });

  const studentMap = useQuery({
    queryKey: ["stars-student-map"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stars_student_map").select("stars_student_id, student_id, created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const readiness = useQuery({
    queryKey: ["stars-readiness"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("stars_sync_readiness");
      if (error) throw error;
      return (data ?? []) as unknown as Readiness[];
    },
  });

  // Children enrolled now in each mapped class: what the matcher offers.
  const mappedClassIds = useMemo(() => (classMap.data ?? []).map((m) => m.class_id), [classMap.data]);
  const enrolled = useQuery({
    queryKey: ["stars-enrolled", mappedClassIds],
    enabled: mappedClassIds.length > 0,
    queryFn: async () => {
      const today = dayjs().format("YYYY-MM-DD");
      const { data, error } = await supabase
        .from("enrollments")
        .select("student_id, class_id, start_date, end_date")
        .in("class_id", mappedClassIds);
      if (error) throw error;
      return (data ?? []).filter((e) => e.start_date <= today && (!e.end_date || e.end_date >= today));
    },
  });

  const [includeBeforeStart, setIncludeBeforeStart] = useState(false);
  const recordsQuery = useStarsRecords(includeBeforeStart);
  const beforeStart = useBeforeStartCount();
  const liveRoster = useLiveRoster();

  const conflicts = useQuery({
    queryKey: ["stars-conflicts"],
    // A conflict can be settled under the admin's feet - by the sync,
    // when Pixel Pal withdraws its mark, or by another admin. The settle
    // call refuses a stale one anyway; this keeps the list honest too.
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stars_sync_conflicts")
        .select("id, event_id, session_id, student_id, ours, theirs, detected_at, students(full_name), sessions(date, classes(name))")
        .is("resolved_at", null)
        .order("detected_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  /* -------------------------------------------------------- writes */

  const saveConnection = useMutation({
    mutationFn: async (patch: {
      enabled?: boolean; default_teacher_id?: string | null; sync_from?: string | null;
      max_points_per_event?: number; max_points_per_day?: number;
    }) => {
      const { error } = await supabase
        .from("stars_sync_connection")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", true);
      if (error) throw error;
      return patch;
    },
    onSuccess: (patch) => {
      if (patch.enabled !== undefined) {
        toast.success(patch.enabled
          ? "Schedule on — Pixel Pal is read every five minutes"
          : "Schedule off — nothing is read until it is turned back on");
      } else {
        toast.success("Saved");
      }
      refresh();
    },
    onError: (e) => fail(e, "Could not save"),
  });

  const runNow = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("stars-sync", { body: {} });
      if (error) throw new Error(await functionErrorMessage(error));
      return data as { status?: string; message?: string; counts?: Record<string, number> };
    },
    onSuccess: (data) => {
      if (data?.status === "busy") toast.info(data.message ?? "A sync is already running.");
      else toast.success(`Sync finished: ${describeCounts(data?.counts)}.`);
      refresh();
    },
    onError: (e) => { fail(e, "The sync could not be run"); refresh(); },
  });

  const addClass = useMutation({
    mutationFn: async (v: { starsId: string; classId: string; teacherId: string | null }) => {
      const { error } = await supabase.from("stars_class_map").insert({
        stars_class_id: v.starsId.trim(), class_id: v.classId, teacher_id: v.teacherId,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Class mapped"); refresh(); },
    onError: (e) => fail(e, "Could not map that class"),
  });

  const updateClass = useMutation({
    mutationFn: async (v: { starsId: string; patch: { teacher_id?: string | null; enabled?: boolean } }) => {
      const { error } = await supabase.from("stars_class_map").update(v.patch).eq("stars_class_id", v.starsId);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => fail(e, "Could not update that class"),
  });

  const removeClass = useMutation({
    mutationFn: async (starsId: string) => {
      const { error } = await supabase.from("stars_class_map").delete().eq("stars_class_id", starsId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Class unmapped"); refresh(); },
    onError: (e) => fail(e, "Could not unmap that class"),
  });

  const addStudents = useMutation({
    mutationFn: async (pairs: { stars_student_id: string; student_id: string }[]) => {
      const { error } = await supabase.from("stars_student_map").insert(pairs);
      if (error) throw error;
      return pairs.length;
    },
    onSuccess: (n) => { toast.success(`${n} ${n === 1 ? "child" : "children"} matched`); refresh(); },
    onError: (e) => fail(e, "Could not save the matches"),
  });

  const removeStudent = useMutation({
    mutationFn: async (starsId: string) => {
      const { error } = await supabase.from("stars_student_map").delete().eq("stars_student_id", starsId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Child unmatched"); refresh(); },
    onError: (e) => fail(e, "Could not unmatch that child"),
  });

  // One call, one transaction. It refuses - with nothing written - if the
  // conflict was settled meanwhile, if Pixel Pal withdrew its mark, or if
  // the register no longer shows what it showed when the conflict was
  // raised. It used to call mark-attendance first and check afterwards,
  // in a second request, which could overwrite a teacher's mark with a
  // value nobody wanted any more.
  const resolve = useMutation({
    mutationFn: async (v: { conflictId: string; resolution: "kept_ours" | "took_theirs" }) => {
      const { error } = await supabase.rpc("stars_sync_resolve_conflict", {
        p_conflict_id: v.conflictId, p_resolution: v.resolution,
      });
      if (error) throw error;
      return v.resolution;
    },
    onSuccess: (r) => {
      toast.success(r === "took_theirs" ? "Pixel Pal's mark applied" : "HEC's mark kept");
      refresh();
    },
    // D4 step 3A (review N-1): Pixel Pal's mark refused for lesson pay (a closed
    // payroll month) is said in words, with what to do first.
    onError: (e) => {
      const payText = starsResolveRefusalText(e);
      if (payText) toast.error(payText);
      else fail(e, "Could not settle that conflict");
      refresh();
    },
  });

  /* ------------------------------------------------------ local state */

  const [newClassStarsId, setNewClassStarsId] = useState("");
  const [newClassId, setNewClassId] = useState("");
  const [newClassTeacher, setNewClassTeacher] = useState(NONE);
  const [singleStarsId, setSingleStarsId] = useState("");
  const [singleChildId, setSingleChildId] = useState("");
  const [pasted, setPasted] = useState("");
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [confirmUnmapClass, setConfirmUnmapClass] = useState<Readiness | null>(null);
  const [confirmUnmatch, setConfirmUnmatch] = useState<string | null>(null);
  const [confirmSwitchOn, setConfirmSwitchOn] = useState(false);
  // The start date is typed into a draft and saved deliberately. Saving on
  // every change stored half-typed dates - a browser reports "0002-10-20"
  // after the first digit of the year - and the field then snapped back
  // and lost the rest of what was typed.
  const [fromDraft, setFromDraft] = useState<string | null>(null);
  const [confirmEarlier, setConfirmEarlier] = useState<string | null>(null);
  const [chosenSection, setChosenSection] = useState<Section | null>(readSection);
  const [recordsFocus, setRecordsFocus] = useState<RecordsFocus | null>(null);
  const [toolFocus, setToolFocus] = useState<{ child: string | null; cls: string | null }>({ child: null, cls: null });
  // Kept mounted once opened, so moving between parts of the page does not
  // lose a half-built view or the list of links just made.
  const [opened, setOpened] = useState<Set<Section>>(new Set());

  const teacherName = (id: string | null | undefined) =>
    (teachers.data ?? []).find((t) => t.id === id)?.full_name ?? "—";
  const studentName = (id: string) =>
    (students.data ?? []).find((s) => s.id === id)?.full_name ?? "Unknown child";

  const matchedStudentIds = useMemo(() => new Set((studentMap.data ?? []).map((m) => m.student_id)), [studentMap.data]);
  const matchedStarsIds = useMemo(() => new Map((studentMap.data ?? []).map((m) => [m.stars_student_id, m.student_id])), [studentMap.data]);
  const mappedHecClassIds = useMemo(() => new Set(mappedClassIds), [mappedClassIds]);
  const usedStarsClassIds = useMemo(() => new Set((classMap.data ?? []).map((m) => m.stars_class_id)), [classMap.data]);
  const hecClassForStars = useMemo(
    () => new Map((classMap.data ?? []).map((m) => [m.stars_class_id, m.class_id])),
    [classMap.data],
  );
  const enrolledIn = useMemo(() => {
    const byClass = new Map<string, Set<string>>();
    for (const e of enrolled.data ?? []) {
      const set = byClass.get(e.class_id) ?? new Set<string>();
      set.add(e.student_id);
      byClass.set(e.class_id, set);
    }
    return byClass;
  }, [enrolled.data]);

  // Pixel Pal's list, parsed in memory only.
  const pastedRoster = useMemo(() => parsePastedRoster(pasted), [pasted]);
  const pastedRows = useMemo(() => {
    const roster = pastedRoster.roster;
    if (!roster) return [] as { id: string; name: string; starsClass: string | null }[];
    return [...roster.students.entries()]
      .map(([id, name]) => ({ id, name, starsClass: roster.studentClasses.get(id)?.[0] ?? null }))
      .sort((a, b) => (a.starsClass ?? "").localeCompare(b.starsClass ?? "") || a.name.localeCompare(b.name));
  }, [pastedRoster]);

  // Pixel Pal's names, wherever they came from, for showing a child who is
  // not linked by name rather than by number.
  const roster = useMemo(
    () => mergeRosters(liveRoster.data?.roster, pastedRoster.roster),
    [liveRoster.data?.roster, pastedRoster.roster],
  );

  const recordContext = useMemo<RecordContext>(() => {
    const classNames = new Map((classes.data ?? []).map((c) => [c.id, c.name]));
    const childNames = new Map((students.data ?? []).map((s) => [s.id, s.full_name]));
    return {
      classes: new Map((classMap.data ?? []).map((m) => [m.stars_class_id, classNames.get(m.class_id) ?? "A class"])),
      children: new Map((studentMap.data ?? []).map((m) => [
        m.stars_student_id,
        { studentId: m.student_id, name: childNames.get(m.student_id) ?? "Unknown child" },
      ])),
      pixelPalChildren: roster.students,
      pixelPalClasses: roster.classes,
    };
  }, [classes.data, students.data, classMap.data, studentMap.data, roster]);

  const records = useMemo<StarsRecord[]>(
    () => toRecords(recordsQuery.data?.rows ?? [], recordContext),
    [recordsQuery.data?.rows, recordContext],
  );
  const unlinkedChildren = useMemo(
    () => new Set(records.filter((r) => r.why === "child_unlinked").map((r) => r.childRef)).size,
    [records],
  );

  const goSection = useCallback((next: Section) => {
    setChosenSection(next);
    try {
      localStorage.setItem(SECTION_KEY, next);
    } catch {
      // Without storage it opens on Records next time; nothing else changes.
    }
  }, []);

  const fixFromRecords = useCallback((
    fix: NonNullable<StarsRecord["fix"]>,
    target: { childRef?: string | null; classRef?: string | null },
  ) => {
    if (fix === "link_child" || fix === "link_class") {
      setToolFocus({ child: fix === "link_child" ? target.childRef ?? null : null, cls: fix === "link_class" ? target.classRef ?? null : null });
      goSection("tools");
    } else {
      goSection(fix === "settle" ? "settle" : "setup");
    }
  }, [goSection]);

  const showRecords = useCallback((filters: Partial<RecordsView>) => {
    setRecordsFocus({ nonce: Date.now(), filters });
    goSection("records");
  }, [goSection]);

  const clearToolFocus = useCallback(() => setToolFocus({ child: null, cls: null }), []);

  const pickedChildIds = useMemo(() => new Set(Object.values(picks).filter((v) => v && v !== NONE)), [picks]);
  const pendingPairs = useMemo(
    () => Object.entries(picks)
      .filter(([starsId, childId]) => childId && childId !== NONE && !matchedStarsIds.has(starsId))
      .map(([stars_student_id, student_id]) => ({ stars_student_id, student_id })),
    [picks, matchedStarsIds],
  );

  const conn = connection.data;
  const fromValid = (() => {
    if (!fromDraft || !/^\d{4}-\d{2}-\d{2}$/.test(fromDraft)) return false;
    const d = dayjs(fromDraft);
    return d.isValid() && d.year() >= 2024 && !d.isAfter(dayjs().add(1, "year"));
  })();
  const rows = readiness.data ?? [];
  const notReady = rows.filter((r) => r.status === "blocked" || r.status === "partial").length;
  const schedOn = conn?.enabled === true;
  const st = status.data;
  const lastSummary = (cursor.data?.last_summary ?? null) as RunSummary | null;

  // This page ships with the code; the database migration is pasted by
  // hand. Until 20261028090000 is applied, stars_sync_status() has no
  // effects_queued, and a run would use the engine that migration fixes -
  // the one that refuses every historical mark as late. Nothing starts a
  // run from here until it is applied. Unknown (status not loaded) counts
  // as not applied.
  const fixesApplied = st?.effects_queued !== undefined;

  // What still stands between now and a working sync, in order.
  const missing: string[] = [];
  if (st && !fixesApplied) {
    missing.push("Apply supabase/migrations/20261028090000_stars_sync_review_fixes.sql in the SQL editor. Until then the sync cannot be run from here.");
  }
  if (!conn?.sync_from) missing.push("Choose the date to sync lessons from.");
  if (!conn?.default_teacher_id && rows.every((r) => !r.teacher_id)) missing.push("Choose the teacher the sync acts as.");
  if (rows.length === 0) missing.push("Map at least one Pixel Pal class.");
  if ((studentMap.data ?? []).length === 0) missing.push("Match the children.");
  if (st && !st.function_known) missing.push("Run it once by hand — the schedule cannot start until somebody has.");
  if (st && (!st.schedule_installed || !st.http_installed)) {
    missing.push("The automatic schedule is not installed (pg_cron / pg_net). \"Run now\" works without it; see the setup guide.");
  }

  const loadError = connection.error || cursor.error || classMap.error || readiness.error || studentMap.error;
  if (loadError) {
    return (
      <Page variant="workspace">
        <PageHeader eyebrow="System" title="Stars Sync" />
        <ErrorState
          title="Stars Sync could not be loaded"
          body={`${loadError instanceof Error ? loadError.message : "Something went wrong."} If a table is reported missing from the schema cache, migration 20261027100000 has not been applied yet. Nothing was changed.`}
          onRetry={() => {
            void connection.refetch(); void cursor.refetch(); void classMap.refetch(); void readiness.refetch(); void studentMap.refetch();
          }}
        />
      </Page>
    );
  }

  const loading = connection.isLoading || classMap.isLoading || readiness.isLoading;

  // Until a class is mapped the only useful part of this page is Setup.
  const section: Section = chosenSection ?? (rows.length === 0 ? "setup" : "records");
  if (!loading && !opened.has(section)) setOpened(new Set(opened).add(section));

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="System"
        title="Stars Sync"
        description="Applies what is recorded in Pixel Pal to HEC as your teacher: when you press Run now, or every five minutes while the schedule is on. Every link between a Pixel Pal child or class and HEC is made by an administrator; nothing is matched automatically."
      />

      {loading ? (
        <SkeletonRows rows={4} label="Loading Stars Sync" />
      ) : (
        <>
          {/* --------------------------------------------- state of play */}
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={schedOn ? "success" : "secondary"}>{schedOn ? "Schedule on" : "Schedule off"}</Badge>
                    {st?.running && <Badge variant="outline"><Loader2 className="mr-1 h-3 w-3 animate-spin" />Running</Badge>}
                    {(st?.open_conflicts ?? 0) > 0 && <Badge variant="warning" className="tabular-nums">{st?.open_conflicts} to settle</Badge>}
                    {(st?.pending ?? 0) > 0 && <Badge variant="outline" className="tabular-nums">{st?.pending} waiting</Badge>}
                    {(st?.effects_failing ?? 0) > 0 && (
                      <Badge variant="outline" title="Tuition or streak updates that were refused and will be retried">
                        {st?.effects_failing} follow-up{st?.effects_failing === 1 ? "" : "s"} retrying
                      </Badge>
                    )}
                  </div>
                  <p className="text-hec-caption text-hec-ink-soft">
                    {cursor.data?.last_run_at
                      ? <>Last run {dayjs(cursor.data.last_run_at).format("D MMM, HH:mm")}
                          {cursor.data.last_run_by ? ` (${cursor.data.last_run_by})` : ""}: {cursor.data.last_error ? "failed" : describeCounts(lastSummary?.counts)}.</>
                      : "Never run."}
                  </p>
                  {cursor.data?.last_error && (
                    <p className="break-words text-hec-caption font-medium text-hec-danger">{cursor.data.last_error}</p>
                  )}
                  {(lastSummary?.warnings ?? []).length > 0 && (
                    <p className="text-hec-caption text-hec-warn">{lastSummary?.warnings?.join(" ")}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => runNow.mutate()}
                    disabled={runNow.isPending || !conn?.sync_from || st?.running || !fixesApplied}
                    variant="outline"
                  >
                    {runNow.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                    Run now
                  </Button>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="stars-schedule" className="text-hec-small font-medium text-hec-ink">Schedule</Label>
                    <Switch
                      id="stars-schedule"
                      checked={schedOn}
                      // Off is always allowed; on waits for the migration.
                      disabled={saveConnection.isPending || (!schedOn && !fixesApplied)}
                      onCheckedChange={(on) => (on ? setConfirmSwitchOn(true) : saveConnection.mutate({ enabled: false }))}
                    />
                  </div>
                </div>
              </div>
              <p className="text-hec-caption text-hec-ink-soft">
                "Run now" runs once, even with the schedule off — that is how the first,
                supervised run happens. The schedule then repeats it every five minutes.
                Turning it off loses nothing: records wait in Pixel Pal and arrive when it is back on.
              </p>
              {missing.length > 0 && (
                <div className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
                  <p className="mb-1 flex items-center gap-2 font-medium"><AlertTriangle className="h-4 w-4 shrink-0 text-hec-warn" aria-hidden /> Still to do</p>
                  <ol className="list-decimal space-y-0.5 pl-4">
                    {missing.map((m) => <li key={m}>{m}</li>)}
                  </ol>
                </div>
              )}
            </CardContent>
          </Card>

          <Tabs value={section} onValueChange={(value) => goSection(value as Section)} className="space-y-6">
            <div>
              <TabsList className="h-auto w-full flex-wrap sm:w-auto">
                <TabsTrigger value="records" className="gap-1.5">
                  <ListChecks className="h-4 w-4" /> Records
                  {(st?.pending ?? 0) > 0 && <Badge variant="outline" className="ml-0.5 px-2 py-0 tabular-nums">{st?.pending}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="tools" className="gap-1.5">
                  <Wrench className="h-4 w-4" /> Link children
                  {unlinkedChildren > 0 && <Badge variant="warning" className="ml-0.5 px-2 py-0 tabular-nums">{unlinkedChildren}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="settle" className="gap-1.5">
                  <Scale className="h-4 w-4" /> To settle
                  {(st?.open_conflicts ?? 0) > 0 && <Badge variant="warning" className="ml-0.5 px-2 py-0 tabular-nums">{st?.open_conflicts}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="setup" className="gap-1.5">
                  <Settings2 className="h-4 w-4" /> Setup
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="records" forceMount className="mt-0 data-[state=inactive]:hidden">
              {opened.has("records") && (
                <StarsRecordsCenter
                  records={records}
                  loading={recordsQuery.isLoading}
                  fetching={recordsQuery.isFetching}
                  error={recordsQuery.error instanceof Error ? recordsQuery.error.message : recordsQuery.error ? "Something went wrong." : null}
                  truncated={recordsQuery.data?.truncated ?? false}
                  loadedAt={recordsQuery.data?.loadedAt ?? null}
                  includeBeforeStart={includeBeforeStart}
                  onIncludeBeforeStart={setIncludeBeforeStart}
                  beforeStartCount={beforeStart.data ?? null}
                  onRefresh={() => { void recordsQuery.refetch(); }}
                  onFix={fixFromRecords}
                  focus={recordsFocus}
                />
              )}
            </TabsContent>

            <TabsContent value="tools" forceMount className="mt-0 data-[state=inactive]:hidden">
              {opened.has("tools") && (
                <StarsTools
                  records={records}
                  roster={roster}
                  rosterState={liveRoster.isLoading ? "loading" : liveRoster.data?.state ?? "unavailable"}
                  rosterFetchedAt={liveRoster.data?.fetchedAt ?? null}
                  pasted={pasted}
                  onPaste={(text) => { setPasted(text); setPicks({}); }}
                  pasteError={pastedRoster.error}
                  pastedCount={pastedRoster.roster?.students.size ?? 0}
                  classMap={classMap.data ?? []}
                  studentMap={studentMap.data ?? []}
                  classes={classes.data ?? []}
                  homeworkEngine={st?.homework_engine === true}
                  focusChild={toolFocus.child}
                  focusClass={toolFocus.cls}
                  onFocusHandled={clearToolFocus}
                  onShowRecords={showRecords}
                  onRunNow={() => runNow.mutate()}
                  running={runNow.isPending || st?.running === true}
                  canRun={Boolean(conn?.sync_from) && fixesApplied}
                />
              )}
            </TabsContent>

            <TabsContent value="settle" className="mt-0">
          {/* ----------------------------------------------- conflicts */}
          <SectionHeader title="To settle" subtitle="Both apps hold a different mark or grade. HEC kept its own; you decide." />
          <Card>
            <CardContent className="pt-6">
              {(conflicts.data ?? []).length === 0 ? (
                <p className="py-4 text-hec-small text-hec-ink-soft">Nothing to settle.</p>
              ) : (
                <div className="space-y-2">
                  {(conflicts.data ?? []).map((c) => {
                    const ours = (c.ours ?? {}) as { status?: string };
                    const theirs = (c.theirs ?? {}) as { status?: string; grade?: string; homework_title?: string };
                    const child = (c.students as { full_name?: string } | null)?.full_name ?? "A child";
                    const lessonInfo = c.sessions as { date?: string; classes?: { name?: string } | null } | null;
                    return (
                      <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-surface p-3">
                        <div className="min-w-0 flex-1 basis-56 text-hec-small text-hec-ink">
                          <span className="whitespace-normal break-words font-medium">{child}</span>
                          <span className="text-hec-ink-soft">
                            {" "}· {theirs.homework_title ?? lessonInfo?.classes?.name ?? "lesson"} {lessonInfo?.date ? dayjs(lessonInfo.date).format("D MMM") : ""}
                          </span>
                          <p className="text-hec-caption">
                            HEC has <strong>{ours.status ?? "?"}</strong>, Pixel Pal says <strong>{theirs.status ?? "?"}</strong>.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" disabled={resolve.isPending}
                            onClick={() => resolve.mutate({ conflictId: c.id, resolution: "kept_ours" })}>
                            Keep HEC's
                          </Button>
                          {/* Before 20261028090000 the database's resolve only records the
                              choice - the old page wrote the mark itself first - so taking
                              Pixel Pal's would close the conflict and write nothing. */}
                          <Button size="sm" disabled={resolve.isPending || (!c.session_id && !theirs.grade) || !c.student_id || !theirs.status || !fixesApplied}
                            onClick={() => resolve.mutate({ conflictId: c.id, resolution: "took_theirs" })}>
                            Use Pixel Pal's
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
            </TabsContent>

            <TabsContent value="setup" className="mt-0 space-y-6">
          {/* --------------------------------------------------- setup */}
          <SectionHeader title="Setup" subtitle="Where to start, who the sync acts as, and its limits." />
          <Card>
            <CardContent className="grid gap-5 pt-6 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="stars-from" className="text-hec-small font-medium text-hec-ink">Sync lessons from</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="stars-from"
                    type="date"
                    className="w-full sm:w-[200px]"
                    min="2024-01-01"
                    max={dayjs().add(1, "year").format("YYYY-MM-DD")}
                    value={fromDraft ?? conn?.sync_from ?? ""}
                    onChange={(e) => setFromDraft(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!fromValid || fromDraft === (conn?.sync_from ?? "") || saveConnection.isPending}
                    onClick={() => {
                      if (!fromDraft) return;
                      // Moving the start EARLIER imports history, which is
                      // where hand-typed points get counted twice.
                      if (conn?.sync_from && fromDraft < conn.sync_from) setConfirmEarlier(fromDraft);
                      else saveConnection.mutate({ sync_from: fromDraft }, { onSuccess: () => setFromDraft(null) });
                    }}
                  >
                    Save date
                  </Button>
                </div>
                {fromDraft !== null && !fromValid && (
                  <p className="text-hec-caption text-hec-danger">Choose a full date between 2024 and a year from now.</p>
                )}
                <p className="text-hec-caption text-hec-ink-soft">
                  Nothing for a lesson before this date is imported. If anybody has been typing
                  Pixel Pal's points into HEC by hand, start after the last day they did —
                  otherwise those points are added twice.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="stars-teacher" className="text-hec-small font-medium text-hec-ink">Acts as</Label>
                <Select
                  value={conn?.default_teacher_id ?? NONE}
                  onValueChange={(v) => saveConnection.mutate({ default_teacher_id: v === NONE ? null : v })}
                >
                  <SelectTrigger id="stars-teacher" className="w-full sm:w-[280px]">
                    <SelectValue placeholder="Choose a teacher" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Nobody</SelectItem>
                    {(teachers.data ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.full_name}{t.is_active === false ? " (archived)" : ""}{!t.user_id ? " — no login" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-hec-caption text-hec-ink-soft">
                  Marks and points are recorded as this teacher, and only where they teach in
                  HEC. Nothing reaches money, families, staff or a class you have not mapped.
                  A class below can name its own teacher instead.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="stars-cap-award" className="text-hec-small font-medium text-hec-ink">Largest single award</Label>
                <Input
                  id="stars-cap-award"
                  type="number"
                  min={1}
                  max={1000}
                  className="w-[140px]"
                  defaultValue={conn?.max_points_per_event ?? 100}
                  key={`award-${conn?.max_points_per_event}`}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 1 && n <= 1000 && n !== conn?.max_points_per_event) {
                      saveConnection.mutate({ max_points_per_event: n });
                    }
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stars-cap-day" className="text-hec-small font-medium text-hec-ink">Most points one child can gain from Pixel Pal in a day</Label>
                <Input
                  id="stars-cap-day"
                  type="number"
                  min={1}
                  max={5000}
                  className="w-[140px]"
                  defaultValue={conn?.max_points_per_day ?? 300}
                  key={`day-${conn?.max_points_per_day}`}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 1 && n <= 5000 && n !== conn?.max_points_per_day) {
                      saveConnection.mutate({ max_points_per_day: n });
                    }
                  }}
                />
                <p className="text-hec-caption text-hec-ink-soft">
                  A safety limit, not a judgement: a fault in another app must not be able to
                  award a child thousands of points. Awards over it are refused and listed below.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ------------------------------------------------- classes */}
          <SectionHeader title="Classes" subtitle="Any Pixel Pal class to any HEC class." />
          {notReady > 0 && (
            <Card className="border-hec-warn/30 bg-hec-warn-tint">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-start gap-2 text-hec-h3">
                  <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-hec-warn" />
                  {notReady} class{notReady === 1 ? "" : "es"} will not sync as things stand
                </CardTitle>
                <CardDescription>Each row says why. Records for these classes wait until it is fixed.</CardDescription>
              </CardHeader>
            </Card>
          )}
          <Card>
            <CardContent className="pt-6">
              {rows.length === 0 ? (
                <p className="py-6 text-center text-hec-small text-hec-ink-soft">No classes mapped yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Pixel Pal</TableHead>
                        <TableHead>HEC class</TableHead>
                        <TableHead>Acts as</TableHead>
                        <TableHead className="text-center">On</TableHead>
                        <TableHead>Will it work?</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => {
                        const own = (classMap.data ?? []).find((m) => m.stars_class_id === r.stars_class_id)?.teacher_id;
                        const badge = STATUS_BADGE[r.status] ?? STATUS_BADGE.blocked;
                        return (
                          <TableRow key={r.stars_class_id}>
                            <TableCell className="font-mono text-xs">{r.stars_class_id}</TableCell>
                            <TableCell className="min-w-40 whitespace-normal break-words font-medium">{r.class_name}</TableCell>
                            <TableCell>
                              <Select
                                value={own ?? NONE}
                                onValueChange={(v) => updateClass.mutate({
                                  starsId: r.stars_class_id, patch: { teacher_id: v === NONE ? null : v } })}
                              >
                                <SelectTrigger className="w-[180px]" aria-label={`Acts as, ${r.class_name}`}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NONE}>Default ({teacherName(conn?.default_teacher_id)})</SelectItem>
                                  {(teachers.data ?? []).map((t) => (
                                    <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="text-center">
                              <Switch
                                aria-label={`Sync ${r.class_name}`}
                                checked={r.map_enabled}
                                disabled={updateClass.isPending}
                                onCheckedChange={(enabled) => updateClass.mutate({ starsId: r.stars_class_id, patch: { enabled } })}
                              />
                            </TableCell>
                            <TableCell className="max-w-md">
                              <Badge variant={badge.variant} className="mb-1 whitespace-nowrap">
                                {r.status === "ready" && <CheckCircle2 className="mr-1 h-3 w-3" />}
                                {r.status === "paused" && <PauseCircle className="mr-1 h-3 w-3" />}
                                {(r.status === "partial" || r.status === "blocked") && <AlertTriangle className="mr-1 h-3 w-3" />}
                                {badge.label}
                              </Badge>
                              <p className="text-hec-caption text-hec-ink-soft">{r.detail}</p>
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon"
                                aria-label={`Unmap ${r.class_name}`} onClick={() => setConfirmUnmapClass(r)}>
                                <Trash2 className="h-4 w-4 text-hec-danger" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              <div className="mt-6 grid gap-3 border-t border-hec-line pt-5 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <div className="space-y-1.5">
                  <Label htmlFor="new-stars-class" className="text-hec-small font-medium text-hec-ink">Pixel Pal class number</Label>
                  <Input id="new-stars-class" value={newClassStarsId} placeholder="e.g. 19"
                    onChange={(e) => setNewClassStarsId(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-hec-class" className="text-hec-small font-medium text-hec-ink">HEC class</Label>
                  <Select value={newClassId} onValueChange={setNewClassId}>
                    <SelectTrigger id="new-hec-class"><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>
                      {(classes.data ?? []).filter((c) => !mappedHecClassIds.has(c.id)).map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}{c.is_active === false ? " (archived)" : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-class-teacher" className="text-hec-small font-medium text-hec-ink">Acts as</Label>
                  <Select value={newClassTeacher} onValueChange={setNewClassTeacher}>
                    <SelectTrigger id="new-class-teacher"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Default ({teacherName(conn?.default_teacher_id)})</SelectItem>
                      {(teachers.data ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    className="w-full sm:w-auto"
                    disabled={!newClassStarsId.trim() || usedStarsClassIds.has(newClassStarsId.trim()) || !newClassId || addClass.isPending}
                    onClick={() => addClass.mutate(
                      { starsId: newClassStarsId, classId: newClassId, teacherId: newClassTeacher === NONE ? null : newClassTeacher },
                      { onSuccess: () => { setNewClassStarsId(""); setNewClassId(""); setNewClassTeacher(NONE); } },
                    )}
                  >
                    <Link2 className="mr-2 h-4 w-4" /> Map
                  </Button>
                </div>
              </div>
              {usedStarsClassIds.has(newClassStarsId.trim()) && (
                <p className="mt-2 text-hec-caption text-hec-danger">That Pixel Pal class is already mapped.</p>
              )}
            </CardContent>
          </Card>

          {/* ------------------------------------------------ children */}
          <SectionHeader title="Children" subtitle="Nothing syncs for a child who is not matched. That is deliberate." />
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-hec-h3">
                <ClipboardPaste className="h-4 w-4 shrink-0 text-hec-ink-soft" /> Match from Pixel Pal's list
              </CardTitle>
              <CardDescription>
                Paste the list Pixel Pal gave you. Each child is offered only the children
                enrolled in the HEC class their Pixel Pal class is mapped to, so a nickname
                cannot be matched to a child in another class. The list is not saved — only
                the matches are.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                value={pasted}
                onChange={(e) => { setPasted(e.target.value); setPicks({}); }}
                placeholder='{ "classes": { … }, "students": { … }, "student_classes": { … } }'
                className="min-h-[90px] font-mono text-xs"
              />
              {pastedRoster.error && <p className="text-hec-caption text-hec-danger">{pastedRoster.error}</p>}
              {pastedRows.length > 0 && (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Pixel Pal</TableHead>
                          <TableHead>Name in Pixel Pal</TableHead>
                          <TableHead>Class</TableHead>
                          <TableHead>Child in HEC</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pastedRows.map((r) => {
                          const already = matchedStarsIds.get(r.id);
                          const hecClass = r.starsClass ? hecClassForStars.get(r.starsClass) : undefined;
                          const pool = hecClass ? [...(enrolledIn.get(hecClass) ?? [])] : [];
                          const choice = picks[r.id] ?? NONE;
                          return (
                            <TableRow key={r.id}>
                              <TableCell className="font-mono text-xs">{r.id}</TableCell>
                              <TableCell className="min-w-32 whitespace-normal break-words">{r.name}</TableCell>
                              <TableCell className="text-hec-caption text-hec-ink-soft">{r.starsClass ?? "—"}</TableCell>
                              <TableCell>
                                {already ? (
                                  <span className="whitespace-normal break-words text-hec-small"><CheckCircle2 className="mr-1 inline h-3 w-3 text-hec-leaf" />{studentName(already)}</span>
                                ) : !hecClass ? (
                                  <span className="text-hec-caption text-hec-ink-soft">Map class {r.starsClass ?? "?"} first</span>
                                ) : (
                                  <Select value={choice} onValueChange={(v) => setPicks((p) => ({ ...p, [r.id]: v }))}>
                                    <SelectTrigger className="w-[220px]" aria-label={`Child in HEC for ${r.name}`}><SelectValue placeholder="Choose" /></SelectTrigger>
                                    <SelectContent className="max-h-72">
                                      <SelectItem value={NONE}>Not yet</SelectItem>
                                      {pool
                                        .filter((sid) => !matchedStudentIds.has(sid) && (!pickedChildIds.has(sid) || choice === sid))
                                        .map((sid) => ({ sid, name: studentName(sid) }))
                                        .sort((a, b) => a.name.localeCompare(b.name))
                                        .map(({ sid, name }) => <SelectItem key={sid} value={sid}>{name}</SelectItem>)}
                                    </SelectContent>
                                  </Select>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="min-w-0 flex-1 basis-56 text-hec-caption text-hec-ink-soft">
                      Check every nickname. A wrong match moves one child's marks and points onto another.
                    </p>
                    <Button
                      disabled={pendingPairs.length === 0 || addStudents.isPending}
                      onClick={() => addStudents.mutate(pendingPairs, { onSuccess: () => setPicks({}) })}
                    >
                      <Users className="mr-2 h-4 w-4" /> Save {pendingPairs.length} match{pendingPairs.length === 1 ? "" : "es"}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-hec-h3">Matched (<span className="font-sans tabular-nums">{(studentMap.data ?? []).length}</span>)</CardTitle>
            </CardHeader>
            <CardContent>
              {(studentMap.data ?? []).length === 0 ? (
                <p className="py-4 text-hec-small text-hec-ink-soft">No children matched yet.</p>
              ) : (
                <div className="max-h-80 overflow-y-auto">
                  <Table>
                    <TableBody>
                      {[...(studentMap.data ?? [])]
                        .sort((a, b) => studentName(a.student_id).localeCompare(studentName(b.student_id)))
                        .map((m) => (
                          <TableRow key={m.stars_student_id}>
                            <TableCell className="w-24 font-mono text-xs">{m.stars_student_id}</TableCell>
                            <TableCell className="whitespace-normal break-words font-medium">{studentName(m.student_id)}</TableCell>
                            <TableCell className="w-10">
                              <Button variant="ghost" size="icon"
                                aria-label={`Unmatch ${studentName(m.student_id)}`}
                                onClick={() => setConfirmUnmatch(m.stars_student_id)}>
                                <Trash2 className="h-4 w-4 text-hec-danger" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="mt-4 grid gap-3 border-t border-hec-line pt-4 sm:grid-cols-[1fr_1fr_auto]">
                <Input value={singleStarsId} placeholder="Pixel Pal number" aria-label="Pixel Pal student number"
                  onChange={(e) => setSingleStarsId(e.target.value)} />
                <Select value={singleChildId} onValueChange={setSingleChildId}>
                  <SelectTrigger aria-label="Child in HEC"><SelectValue placeholder="Child in HEC" /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    {(students.data ?? []).filter((s) => !matchedStudentIds.has(s.id)).map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  disabled={!singleStarsId.trim() || matchedStarsIds.has(singleStarsId.trim()) || !singleChildId || addStudents.isPending}
                  onClick={() => addStudents.mutate(
                    [{ stars_student_id: singleStarsId.trim(), student_id: singleChildId }],
                    { onSuccess: () => { setSingleStarsId(""); setSingleChildId(""); } },
                  )}
                >
                  Match one
                </Button>
              </div>
            </CardContent>
          </Card>

            </TabsContent>
          </Tabs>
        </>
      )}

      {/* ------------------------------------------------ confirmations */}
      <AlertDialog open={confirmSwitchOn} onOpenChange={setConfirmSwitchOn}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn the schedule on?</AlertDialogTitle>
            <AlertDialogDescription>
              Pixel Pal will be read every five minutes and its registers and points applied
              to HEC as {teacherName(conn?.default_teacher_id)}. Before this, run it once by
              hand and check one child's register and points against Pixel Pal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={() => { saveConnection.mutate({ enabled: true }); setConfirmSwitchOn(false); }}>
              Turn on
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmEarlier !== null} onOpenChange={(o) => !o && setConfirmEarlier(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start earlier, on {confirmEarlier ? dayjs(confirmEarlier).format("D MMM YYYY") : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              Records for lessons from then until {conn?.sync_from ? dayjs(conn.sync_from).format("D MMM") : "the old start"} that
              Pixel Pal still holds will be imported on the next run. If any of those points were
              already typed into HEC by hand, they will be counted twice.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the current date</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (confirmEarlier) saveConnection.mutate({ sync_from: confirmEarlier }, { onSuccess: () => setFromDraft(null) });
              setConfirmEarlier(null);
            }}>Start earlier</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmUnmapClass !== null} onOpenChange={(o) => !o && setConfirmUnmapClass(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unmap {confirmUnmapClass?.class_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Records already in HEC stay as they are. New records for this class will wait,
              unmatched, until it is mapped again. To pause it instead, use its On switch.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the class mapped</AlertDialogCancel>
            <AlertDialogAction className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90" onClick={() => {
              if (confirmUnmapClass) removeClass.mutate(confirmUnmapClass.stars_class_id);
              setConfirmUnmapClass(null);
            }}>Unmap the class</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmUnmatch !== null} onOpenChange={(o) => !o && setConfirmUnmatch(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unmatch this child?</AlertDialogTitle>
            <AlertDialogDescription>
              Their records in HEC stay as they are. New Pixel Pal records for them will wait
              until they are matched again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the match</AlertDialogCancel>
            <AlertDialogAction className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90" onClick={() => {
              if (confirmUnmatch) removeStudent.mutate(confirmUnmatch);
              setConfirmUnmatch(null);
            }}>Unmatch the child</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
