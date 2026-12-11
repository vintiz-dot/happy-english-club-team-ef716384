import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonCard, StatusBadge, TextLink } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { PrintStatusList, useVoicePrintStatus } from "@/components/voiceRollCall/PrintStatusList";
import { BeforeYouStart } from "@/components/voiceRollCall/BeforeYouStart";
import { RollCallRunner } from "@/components/voiceRollCall/RollCallRunner";
import { ReadingRunner } from "@/components/voiceRollCall/ReadingRunner";
import { readingTodayKey, useVoiceReadingToday } from "@/components/voiceRollCall/useVoiceReadingToday";
import { SCRIPTS } from "@/content/voiceScripts";
import { childReadsEarly, childScriptBand, classReadsEarly, classScriptBand, scriptFor, SCRIPT_TARGET_S, type DailyScript, type ScriptBand } from "@/lib/voiceScripts";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { MicMapBoard } from "@/components/recorder/MicMapBoard";
import { SHOWN_MICS } from "@/lib/micMap";
import {
  canReadToday, canRollCall, cardBandOf, dailyOrder, dailyReadingHref, isReadingBand, lessonWhen, needsFullRollCall, nextReader, notTodayWords,
  partMark, pickCard, PER_LESSON, PRINT_WORDS, printState, READING_BAND_WORDS, READING_BANDS, READING_CONFIRMATIONS, READING_WHY_NOT,
  registerTaken, rollCallOrder, rollCallsDone, stopMark, trustState, trustWords,
  type Card, type CardBand, type ReadingBand, type ReadingTrust, type RosterChild,
} from "@/lib/voiceRollCall";

/**
 * /teacher/voice-roll-call/:sessionId - Voice roll call (owner, 30 Nov 2026; docs/VOICE_ROLL_CALL.md). During a
 * recorded lesson with the Lark mics on, each child at their own mic reads a card and talks about pictures for about
 * 75 seconds while the teacher stands back. The marks go to lesson_speaker_marks with roll_call_part; the lesson
 * monitor turns them into one voice group per child that the teacher confirms on the lesson report.
 *
 * ?mode=daily - the daily voice reading (owner, 1 Dec 2026, O1/O2): every lesson each child reads today's short text
 * (src/content/voiceScripts, one a lesson for the class) at their own Lark mic, about 25 seconds; roll_call_part
 * 'script' with its script_id. A child with no or a weak print is offered the full roll call first. The daily mode
 * never writes a mic seat: the lesson monitor finds the mic itself, and a seat written here would move the child on
 * the mic board for the rest of the lesson.
 *
 * /teacher/voice-roll-call lists today's lessons; /teacher/voice-roll-call/class/:classId shows a class's prints.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const hanoiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const notInstalled = (m: string) => /roll_call|script_id|does not exist|schema cache|Could not find the function/i.test(m);
const NOT_ON = "The voice roll call is not switched on yet: its database change is still to be pasted.";
const NOT_ON_DAILY = "The daily voice reading is not switched on yet: its database change is still to be pasted.";
/** A read that failed, in the house's words; the server's own message waits behind "Details". */
const failedBody = (detail: string) => (
  <>
    <p>Check the connection, then try again.</p>
    <ServerDetails className="mt-1" detail={detail} />
  </>
);
const START_RECORDER_FIRST = "Start the recorder first: the buttons below stay off until it runs.";

/** The class's text band as a teacher chose it on this device (per class id; no names). */
const bandKey = (classId: string) => `hec.voiceReading.band.${classId}`;
function readSavedBand(classId: string): ReadingBand | null {
  try {
    const v = window.localStorage.getItem(bandKey(classId));
    return isReadingBand(v) ? v : null;
  } catch {
    return null;
  }
}
function saveBand(classId: string, band: ReadingBand | null) {
  try {
    if (band) window.localStorage.setItem(bandKey(classId), band);
    else window.localStorage.removeItem(bandKey(classId));
  } catch {
    // Private mode or blocked storage: the choice lasts for this visit only.
  }
}

export default function VoiceRollCall() {
  const { sessionId, classId } = useParams();
  const [params] = useSearchParams();
  const daily = params.get("mode") === "daily";
  return (
    <Layout title={sessionId && daily ? "Daily voice reading" : "Voice roll call"}>
      <Page variant="workspace">
        {sessionId ? <RollCallLesson key={`${sessionId}:${daily ? "daily" : "full"}`} sessionId={sessionId} daily={daily} />
          : classId ? <ClassPrints classId={classId} /> : <Pick />}
      </Page>
    </Layout>
  );
}

// ---------------------------------------------------------------- a class's prints
function ClassPrints({ classId }: { classId: string }) {
  const cls = useQuery({
    queryKey: ["vrc-class", classId],
    queryFn: async () => (await db.from("classes").select("name").eq("id", classId).maybeSingle()).data as { name: string } | null,
  });
  return (
    <>
      <PageHeader title={`Voiceprints: ${cls.data?.name ?? "class"}`} breadcrumb={[{ label: "Voice roll call", to: "/teacher/voice-roll-call" }]}
        description="Who the lesson monitor can name by voice, whether their readings teach by themselves, and what happened at each child's latest roll call." />
      <PrintStatusList classId={classId} divided={false} />
    </>
  );
}

// ---------------------------------------------------------------- pick a lesson or a class
function Pick() {
  const { user, role } = useAuth();
  const lessons = useQuery({
    queryKey: ["vrc-today", user?.id, role],
    enabled: !!user,
    queryFn: async () => {
      const today = hanoiToday();
      let ids: string[] | null = null;
      if (role !== "admin") {
        const { data: t } = await db.from("teachers").select("id").eq("user_id", user!.id).maybeSingle();
        if (!t?.id) return [];
        const { data } = await db.from("sessions").select("id").eq("date", today).eq("teacher_id", t.id);
        ids = (data ?? []).map((s: { id: string }) => s.id);
        if (!ids.length) return [];
      }
      let qy = db.from("sessions").select("id, class_id, start_time, end_time, classes(name)").eq("date", today).neq("status", "Canceled").order("start_time");
      if (ids) qy = qy.in("id", ids);
      const { data, error } = await qy;
      if (error) throw error;
      return (data ?? []) as { id: string; class_id: string; start_time: string; end_time: string; classes: { name: string } | null }[];
    },
  });
  const classes = useQuery({
    queryKey: ["vrc-classes", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await db.from("lesson_monitor_classes").select("class_id");
      const ids = [...new Set(((data ?? []) as { class_id: string }[]).map((r) => r.class_id))];
      if (!ids.length) return [];
      const { data: cl } = await db.from("classes").select("id, name").in("id", ids).order("name");
      return (cl ?? []) as { id: string; name: string }[];
    },
  });
  return (
    <>
      <PageHeader title="Voice roll call"
        description="So the lesson monitor knows each child's voice. Every lesson, each child reads a short text at their own Lark mic (the daily reading, about 25 seconds). A child with no voiceprint yet does the full roll call first: a card and pictures, about 75 seconds." />
      <Section title="Today's lessons" divided={false} size="md">
        {lessons.isLoading ? <SkeletonCard lines={2} label="Loading today's lessons" /> : !lessons.data?.length ? (
          <EmptyState compact kind="none" title="No lesson of yours today" />
        ) : (
          <ul className="space-y-2">
            {lessons.data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-hec-lg border border-hec-line px-4 py-2">
                <span className="text-hec-body font-medium text-hec-ink">
                  {l.classes?.name ?? "Class"} <span className="font-normal text-hec-ink-soft">{l.start_time.slice(0, 5)}-{l.end_time.slice(0, 5)}</span>
                </span>
                <span className="flex flex-wrap gap-x-4 sm:ml-auto">
                  <TextLink to={dailyReadingHref(l.id)}>Daily reading</TextLink>
                  <TextLink to={`/teacher/voice-roll-call/${l.id}`}>Full roll call</TextLink>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Voiceprints by class" size="md">
        {!classes.data?.length ? <p className="text-hec-small text-hec-ink-soft">No class with the lesson monitor on.</p> : (
          <ul className="flex flex-wrap gap-2">
            {classes.data.map((c) => (
              <li key={c.id}><Button asChild variant="outline"><Link to={`/teacher/voice-roll-call/class/${c.id}`}>{c.name}</Link></Button></li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------- one lesson: the full roll call, or the daily reading
type Active =
  | { kind: "full"; childId: string; part: "read" | "talk"; startedAt: number; markIds: string[]; card: Card; mic: number | null }
  | { kind: "script"; childId: string; startedAt: number; markIds: string[]; script: DailyScript; mic: number | null };
interface RosterRow {
  student_id: string; full_name: string; age_years: number | null; consent: string | null; attendance: string | null; mic: number | null;
  seconds: number | null; lessons: number | null; newest: string | null; published_at: string | null; min_s: number | null;
}
interface LessonRow {
  date: string; class_id: string; start_time: string; end_time: string;
  classes: { name: string; curriculum?: string | null; age_range?: string | null } | null;
}

/** A script, shown big once for the teacher on the daily page (the runner shows it again for the child). */
function ScriptPreview({ script }: { script: DailyScript }) {
  const picture = script.band === "picture";
  return (
    <div className="space-y-2">
      <p className="font-serif text-xl text-hec-ink sm:text-2xl">{script.title}</p>
      {typeof script.vi === "string" && script.vi.trim() ? <p lang="vi" className="text-hec-body text-hec-ink-soft">{script.vi}</p> : null}
      <ol className={cn("space-y-2 text-hec-ink", picture ? "text-2xl leading-snug sm:text-3xl" : "text-xl leading-relaxed sm:text-2xl")}>
        {script.lines.map((l, i) => (
          <li key={i} className="flex items-start gap-3">
            {l.picture ? <span aria-hidden="true" className="shrink-0">{l.picture}</span> : null}
            <span>{l.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RollCallLesson({ sessionId, daily }: { sessionId: string; daily: boolean }) {
  const today = hanoiToday();
  const qc = useQueryClient();
  const [active, setActive] = useState<Active | null>(null);
  const [busy, setBusy] = useState(false);
  const [mics, setMics] = useState<Record<string, number | null>>({});
  const [bands, setBands] = useState<Record<string, CardBand>>({});
  const [pickBand, setPickBand] = useState(false);
  const [bandOverride, setBandOverride] = useState<ReadingBand | null>(null);

  const lesson = useQuery({
    queryKey: ["vrc-lesson", sessionId],
    queryFn: async () => {
      const cols = "id, date, class_id, start_time, end_time";
      const full = await db.from("sessions").select(`${cols}, classes(name, curriculum, age_range)`).eq("id", sessionId).maybeSingle();
      if (!full.error) return full.data as LessonRow | null;
      const { data } = await db.from("sessions").select(`${cols}, classes(name)`).eq("id", sessionId).maybeSingle();
      return data as LessonRow | null;
    },
  });
  const roster = useQuery({
    queryKey: ["vrc-roster", sessionId],
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_voice_roll_call_roster", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return ((data ?? []) as RosterRow[]).map((r): RosterChild => ({
        id: r.student_id, name: r.full_name, ageYears: r.age_years, consent: r.consent, attendance: r.attendance, mic: r.mic,
        seconds: r.seconds === null ? null : Number(r.seconds), lessons: r.lessons, newest: r.newest, publishedAt: r.published_at,
        minS: r.min_s === null ? null : Number(r.min_s),
      }));
    },
    refetchInterval: 60_000,
    retry: false,
  });
  const recording = useQuery({
    queryKey: ["vrc-recording", sessionId],
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_speaker_recording", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return ((data ?? [])[0] ?? null) as { status: string } | null;
    },
    refetchInterval: 20_000,
    retry: false,
  });
  // Who did what in this lesson: a daily reading ('script') or a roll call part ('read' / 'talk').
  const marks = useQuery({
    queryKey: ["vrc-marks", sessionId],
    queryFn: async () => {
      const read = new Set<string>(), roll = new Set<string>();
      const { data, error } = await db.from("lesson_speaker_marks").select("student_ids, roll_call_part")
        .eq("session_id", sessionId).not("roll_call_part", "is", null);
      if (error) return { read, roll };
      for (const m of (data ?? []) as { student_ids: string[] | null; roll_call_part: string | null }[]) {
        for (const id of m.student_ids ?? []) (m.roll_call_part === "script" ? read : roll).add(id);
      }
      return { read, roll };
    },
    retry: false,
  });
  const readingToday = useVoiceReadingToday(daily ? sessionId : null, { poll: daily });
  const rt = readingToday.data ?? null;

  const classId = lesson.data?.class_id ?? rt?.classId ?? null;
  useEffect(() => {
    if (classId) setBandOverride(readSavedBand(classId));
  }, [classId]);
  const status = useVoicePrintStatus(classId);
  const doneBefore = useMemo(() => new Map((status.data?.children ?? []).map((c) => [c.id, rollCallsDone(c)])), [status.data]);
  const trustOf = useMemo(() => {
    const m = new Map<string, ReadingTrust | null>((status.data?.children ?? []).map((c) => [c.id, c.reading]));
    return (id: string) => m.get(id) ?? null;
  }, [status.data]);

  // The class's band: the teacher's choice on this device, else the course label and age range (never the children's
  // dates of birth: hardly any is on file, and a missing one made every class "younger").
  const curriculum = rt?.curriculum ?? lesson.data?.classes?.curriculum ?? null;
  const ageRange = rt?.ageRange ?? lesson.data?.classes?.age_range ?? null;
  const classBand: ScriptBand = bandOverride ?? classScriptBand(curriculum, ageRange);
  // The youngest classes (Mars, Look 1, ages 5-6) rotate through the ten easiest picture texts only.
  const classEarly = classReadsEarly(curriculum, ageRange);
  const ordinal = rt?.ordinal ?? null;
  const scriptIn = (band: ScriptBand, early: boolean = classEarly): DailyScript | null => {
    if (!classId || ordinal === null) return null;
    try {
      return scriptFor(band, classId, ordinal, SCRIPTS, { early });
    } catch {
      return null;
    }
  };
  const todayScript = daily ? scriptIn(classBand) : null;
  const scriptOf = (k: RosterChild) => scriptIn(childScriptBand(k.ageYears, classBand), childReadsEarly(k.ageYears, classEarly));
  const fullBandOf = (k: RosterChild): CardBand => bands[k.id] ?? cardBandOf(childScriptBand(k.ageYears, classBand));

  // The register counts as taken once a PERSON marked a child (lesson_voice_reading_today's register_taken): the hourly
  // evidence job's own Present marks (marked_by NULL) are not a register, so the list and the lesson's count agree.
  // Before the RPC sends it, any mark counts.
  const rtTaken = rt?.registerTaken;
  const taken = typeof rtTaken === "boolean" ? rtTaken : registerTaken(roster.data ?? []);
  const readSet = useMemo(() => marks.data?.read ?? new Set<string>(), [marks.data]);
  const rollSet = useMemo(() => marks.data?.roll ?? new Set<string>(), [marks.data]);
  // The daily list puts the children who already had their turn in this lesson after the rest.
  const kids = useMemo(() => (daily ? dailyOrder(roster.data ?? [], taken, new Set([...readSet, ...rollSet]))
    : rollCallOrder(roster.data ?? [], today, taken)),
  [roster.data, today, daily, taken, readSet, rollSet]);
  const nameOf = (id: string) => kids.find((k) => k.id === id)?.name ?? "a child";
  const live = recording.data?.status === "recording";
  const recorderOff = !recording.isLoading && !live;

  const refresh = () => {
    void marks.refetch();
    void qc.invalidateQueries({ queryKey: readingTodayKey(sessionId) });
  };

  const insertMark = async (row: object): Promise<string | null> => {
    const { data, error } = await db.from("lesson_speaker_marks").insert(row).select("id").single();
    if (error) {
      toast.error(notInstalled(error.message) ? (daily ? NOT_ON_DAILY : NOT_ON) : `Not saved: ${error.message}`);
      return null;
    }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
    return (data as { id: string }).id;
  };

  const startFull = async (k: RosterChild) => {
    // The daily mode never moves a child on the mic board; the full mode keeps the mic the teacher picked.
    const mic = daily ? k.mic : mics[k.id] !== undefined ? mics[k.id] : k.mic;
    setBusy(true);
    if (!daily && mic && mic !== k.mic) {
      // The mic board says where the child sits (a hint for the whole lesson); a TA without the board right goes on.
      const { error } = await db.from("lesson_mic_seats").insert({ session_id: sessionId, student_id: k.id, mic });
      if (error) toast.message("The mic board was not updated; the roll call goes on.");
    }
    const id = await insertMark(partMark(sessionId, k.id, "read"));
    setBusy(false);
    if (!id) return;
    setActive({ kind: "full", childId: k.id, part: "read", startedAt: Date.now(), markIds: [id], card: pickCard(fullBandOf(k), doneBefore.get(k.id) ?? 0), mic: mic ?? null });
  };
  const startReading = async (k: RosterChild) => {
    const script = scriptOf(k);
    if (!script) {
      toast.error("Today's text could not be chosen. Reload the page and try again.");
      return;
    }
    setBusy(true);
    const id = await insertMark(partMark(sessionId, k.id, "script", script.id));
    setBusy(false);
    if (!id) return;
    setActive({ kind: "script", childId: k.id, startedAt: Date.now(), markIds: [id], script, mic: k.mic });
  };
  const next = async () => {
    if (!active || active.kind !== "full") return;
    setBusy(true);
    const id = await insertMark(partMark(sessionId, active.childId, "talk"));
    setBusy(false);
    if (id) setActive({ ...active, part: "talk", startedAt: Date.now(), markIds: [...active.markIds, id] });
  };
  const done = async (then?: RosterChild | null) => {
    if (!active) return;
    const cur = active;
    setBusy(true);
    const id = await insertMark(stopMark(sessionId));
    if (!id) { setBusy(false); return; }
    const who = nameOf(cur.childId);
    if (cur.kind === "full") {
      toast.success(`${who}: done. Confirm their voice on the lesson report after class.`);
    } else {
      const auto = trustState(trustOf(cur.childId)) === "auto";
      toast.success(auto ? `${who}: done. A clear reading teaches their voiceprint by itself after class.`
        : `${who}: done. Confirm the reading on the lesson report after class.`);
    }
    // "Done, next": the next child's reading starts at once, without going back to the list.
    if (cur.kind === "script" && then) {
      const script = scriptOf(then);
      const nid = script ? await insertMark(partMark(sessionId, then.id, "script", script.id)) : null;
      setBusy(false);
      setActive(nid && script ? { kind: "script", childId: then.id, startedAt: Date.now(), markIds: [nid], script, mic: then.mic } : null);
      refresh();
      return;
    }
    setBusy(false);
    setActive(null);
    refresh();
  };
  const cancel = async () => {
    if (!active) return;
    setBusy(true);
    const { error } = await db.from("lesson_speaker_marks").delete().in("id", active.markIds);
    await insertMark(stopMark(sessionId));
    setBusy(false);
    if (error) { toast.error(`Could not undo: ${error.message}`); return; }
    setActive(null);
    refresh();
  };
  const chooseBand = (b: ReadingBand | null) => {
    if (classId) saveBand(classId, b);
    setBandOverride(b);
    setPickBand(false);
  };

  const className = lesson.data?.classes?.name ?? "class";
  const meta = lesson.data ? lessonWhen(lesson.data.date, lesson.data.start_time, lesson.data.end_time) : undefined;
  const recorderWarning = recorderOff ? (
    <p role="status" className="rounded-hec-lg border border-hec-warn bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
      The recorder is not running for this lesson. Start it first: {daily ? "the reading" : "the roll call"} is timed by the recording.
    </p>
  ) : null;
  // 11 Dec 2026 (recording health first): the recorder, the teacher's and the room's microphone and the children's
  // mics in one verdict; until its function is installed, or when its read fails, the notice above stands alone.
  const beforeYouStart = <BeforeYouStart sessionId={sessionId} what={daily ? "reading" : "roll call"} fallback={recorderWarning} />;
  // Said again where the disabled buttons are, so a teacher far down the list knows why.
  const recorderFirst = recorderOff ? (
    <p className="mb-3 rounded-hec-md bg-hec-warn-tint px-3 py-2 text-hec-small text-hec-ink">{START_RECORDER_FIRST}</p>
  ) : null;
  const rosterState = roster.isLoading ? <SkeletonCard lines={4} label="Loading the children" /> : roster.error ? (
    notInstalled((roster.error as Error).message)
      ? <EmptyState compact kind="none" title="Not switched on yet" body={NOT_ON} />
      : <ErrorState title="The children could not be loaded" body={failedBody((roster.error as Error).message)} onRetry={() => void roster.refetch()} retrying={roster.isFetching} />
  ) : !kids.length ? <EmptyState compact kind="none" title="No children in this lesson" /> : null;

  // ---------------------------------------------------------------- the runners
  let runner: JSX.Element | null = null;
  if (active?.kind === "full") {
    runner = (
      <RollCallRunner name={nameOf(active.childId)} mic={active.mic} card={active.card} part={active.part} startedAt={active.startedAt}
        busy={busy} onNext={() => void next()} onDone={() => void done()} onCancel={() => void cancel()} />
    );
  } else if (active?.kind === "script") {
    const doneIds = new Set<string>([...readSet, ...rollSet, active.childId]);
    const following = nextReader(kids, active.childId, doneIds, taken, today);
    runner = (
      <ReadingRunner key={active.markIds[0]} name={nameOf(active.childId)} mic={active.mic} script={active.script} startedAt={active.startedAt} busy={busy}
        next={following ? { name: following.name, mic: following.mic } : null}
        onDoneNext={() => void done(following)} onDone={() => void done()} onCancel={() => void cancel()} />
    );
  }

  // ---------------------------------------------------------------- the full roll call (as it was)
  if (!daily) {
    return (
      <>
        <PageHeader title={lesson.data ? `Voice roll call: ${className}` : "Voice roll call"} breadcrumb={[{ label: "Voice roll call", to: "/teacher/voice-roll-call" }]}
          meta={meta}
          description={`About ${PER_LESSON} children a lesson, 75 seconds each; the rest next lesson. Each child does it again on another day to be ready.`}
          actions={<TextLink to={dailyReadingHref(sessionId)}>Daily reading</TextLink>} />

        {runner ?? (
          <>
            {beforeYouStart}
            <Section title="How to run it" size="md" divided={false}>
              <ol className="list-decimal space-y-1 pl-5 text-hec-body text-hec-ink">
                <li>The recorder is running and every Lark transmitter is on.</li>
                <li>The child sits at their own Lark mic, about a hand's width from it. Pick the mic below.</li>
                <li>Press Start, turn the screen to the child, then <strong>step two big steps back and stay quiet</strong>. The class stays quiet too.</li>
                <li>The child reads the card, then talks about the pictures. Press the button when each part is done.</li>
                <li>After class, add the Lark mics as usual. On the lesson report, listen to each child's voice and confirm it: nothing is learned before you do.</li>
              </ol>
            </Section>
            <Section title="Children" size="md">
              {rosterState ?? (
                <>
                  {recorderFirst}
                  <ul className="divide-y divide-hec-line">
                    {kids.map((k) => {
                      const st = printState(k, today);
                      const can = canRollCall(k, taken);
                      const mic = mics[k.id] !== undefined ? mics[k.id] : k.mic;
                      const band = fullBandOf(k);
                      const did = rollSet.has(k.id);
                      return (
                        <li key={k.id} className={cn("space-y-2 py-3", !can && "opacity-60")}>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-hec-body font-semibold text-hec-ink">{k.name}</span>
                            <StatusBadge tone={PRINT_WORDS[st].tone}>{PRINT_WORDS[st].label}</StatusBadge>
                            {did ? <StatusBadge tone="success">Done today</StatusBadge> : null}
                            {readSet.has(k.id) ? <StatusBadge tone="success">Read today</StatusBadge> : null}
                          </div>
                          {can ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-hec-small text-hec-ink-soft">Lark mic:</span>
                              {SHOWN_MICS.map((m) => (
                                <Button key={m} size="sm" variant={mic === m ? "default" : "outline"} aria-pressed={mic === m}
                                  onClick={() => setMics((s) => ({ ...s, [k.id]: mic === m ? null : m }))}>{m}</Button>
                              ))}
                              <Button size="sm" variant="ghost" onClick={() => setBands((s) => ({ ...s, [k.id]: band === "younger" ? "older" : "younger" }))}>
                                {band === "younger" ? "Younger card" : "Older card"} (change)
                              </Button>
                              {/* A child who already did it today: a quiet "Again", so the next child's Start stands out. */}
                              <Button className="sm:ml-auto" variant={did ? "outline" : "default"} disabled={busy || !live} onClick={() => void startFull(k)}>
                                {did ? "Again" : "Start"}
                              </Button>
                            </div>
                          ) : (
                            <p className="text-hec-small text-hec-ink-soft">{notTodayWords(k, taken)}</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Section>
            {lesson.data?.class_id ? <PrintStatusList classId={lesson.data.class_id} nameOf={nameOf} /> : null}
          </>
        )}
      </>
    );
  }

  // ---------------------------------------------------------------- the daily reading
  const header = (
    <PageHeader title={lesson.data ? `Daily voice reading: ${className}` : "Daily voice reading"} breadcrumb={[{ label: "Voice roll call", to: "/teacher/voice-roll-call" }]}
      meta={meta}
      description={`Each child reads today's text at their own Lark mic, about ${SCRIPT_TARGET_S} seconds, while you stand back. A child's first ${READING_CONFIRMATIONS} readings wait for you on the lesson report; after that a clear reading teaches their voiceprint by itself.`}
      actions={<TextLink to={`/teacher/voice-roll-call/${sessionId}`}>Full roll call</TextLink>} />
  );
  // A reading or roll call under way stays on screen whatever the 30 s poll of today's reading does: a failed poll
  // keeps the last answer (react-query keeps data on a failed refetch) and must never take Done or Cancel away.
  if (runner) return <>{header}{runner}</>;
  if (lesson.isLoading || (!rt && readingToday.isLoading)) {
    return <>{header}<SkeletonCard lines={4} label="Loading today's reading" /></>;
  }
  if (!rt) {
    const msg = readingToday.error ? (readingToday.error as Error).message : "";
    return (
      <>
        {header}
        {!readingToday.error || notInstalled(msg)
          ? <EmptyState compact kind="none" title="Not switched on yet" body={NOT_ON_DAILY} />
          : <ErrorState title="Today's reading could not be loaded" body={failedBody(msg)} onRetry={() => void readingToday.refetch()} retrying={readingToday.isFetching} />}
      </>
    );
  }
  if (!rt.applies && (rt.whyNot === "no_monitor" || rt.whyNot === "no_consent")) {
    return (
      <>
        {header}
        <EmptyState compact kind="none" title="No daily reading for this lesson" body={READING_WHY_NOT[rt.whyNot]} />
        {classId ? <PrintStatusList classId={classId} nameOf={nameOf} /> : null}
      </>
    );
  }

  const canStart = !busy && live;
  return (
    <>
      {header}
      {!rt.applies && rt.whyNot === "no_lark" ? (
        <p role="status" className="rounded-hec-lg border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink">{READING_WHY_NOT.no_lark}</p>
      ) : null}
      {beforeYouStart}

      <Section title="Today's text" size="md" divided={false}
        description={todayScript ? `Text ${todayScript.id}: every child reads it today. A new text each lesson.` : undefined}>
        {/* The band and its Change sit in the body, not beside the title: on a phone they squeezed the title. */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusBadge tone="neutral">{READING_BAND_WORDS[classBand]}</StatusBadge>
          <Button size="sm" variant="ghost" aria-expanded={pickBand} onClick={() => setPickBand((v) => !v)}>Change</Button>
        </div>
        {pickBand ? (
          <div role="group" aria-label="Texts for this class" className="mb-4 flex flex-wrap gap-2">
            {READING_BANDS.map((b) => (
              <Button key={b} size="sm" variant={b === classBand ? "default" : "outline"} aria-pressed={b === classBand} onClick={() => chooseBand(b)}>
                {READING_BAND_WORDS[b]}
              </Button>
            ))}
            {bandOverride ? <Button size="sm" variant="ghost" onClick={() => chooseBand(null)}>Use the course's texts</Button> : null}
            <p className="w-full text-hec-small text-hec-ink-soft">Kept for this class on this device.</p>
          </div>
        ) : null}
        {todayScript ? <ScriptPreview script={todayScript} /> : <p className="text-hec-small text-hec-ink-soft">Today's text could not be chosen.</p>}
      </Section>

      <Section title="How to run it" size="md" divided={false}>
        <ol className="list-decimal space-y-1 pl-5 text-hec-body text-hec-ink">
          <li>The recorder is running and every Lark transmitter is on.</li>
          <li>Each child sits at their own Lark mic. Press Start reading and turn the screen to the child.</li>
          <li><strong>Step two big steps back and stay quiet</strong>. The class stays quiet too.</li>
          <li>The child reads the text out loud. Press Done, or Done, next to go straight to the next child.</li>
          <li>After class, add the Lark mics as usual. Readings that wait for you are on the lesson report.</li>
        </ol>
      </Section>

      {/* Owner, 9 Dec 2026 (Mars): the seating chart is set here, during the reading, and the Lark upload after class
          uses it instead of asking again. The same board as the recorder page's, saved for the whole lesson. */}
      <MicMapBoard sessionId={sessionId} classId={classId ?? undefined}
        onSaved={() => void qc.invalidateQueries({ queryKey: ["vrc-roster", sessionId] })} />

      <Section title="Children" size="md">
        {rosterState ?? (
          <>
            {recorderFirst}
            {!taken ? <p className="mb-2 text-hec-small text-hec-ink-soft">The register is not taken yet, so every child with voiceprint consent is listed.</p> : null}
            <ul className="divide-y divide-hec-line">
              {kids.map((k) => {
                const st = printState(k, today);
                const can = canReadToday(k, taken);
                const read = readSet.has(k.id), rolled = rollSet.has(k.id);
                const tw = trustWords(trustOf(k.id), k.name);
                const full = needsFullRollCall(st);
                return (
                  <li key={k.id} className={cn("space-y-2 py-3", !can && "opacity-60")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-hec-body font-semibold text-hec-ink">{k.name}</span>
                      <StatusBadge tone={PRINT_WORDS[st].tone}>{PRINT_WORDS[st].label}</StatusBadge>
                      {can ? (read ? <StatusBadge tone="success">Read today</StatusBadge>
                        : rolled ? <StatusBadge tone="success">Roll call done today</StatusBadge>
                        : <StatusBadge tone="neutral">Not yet</StatusBadge>) : null}
                      {can && tw ? <StatusBadge tone={tw.tone}>{tw.label}</StatusBadge> : null}
                    </div>
                    {can ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-hec-small text-hec-ink-soft">{k.mic ? `At Lark mic ${k.mic} on the board` : "No Lark mic on the board"}</span>
                          <span className="flex flex-wrap gap-2 sm:ml-auto">
                            {/* A child who already had their turn today: quiet outline buttons, so the next child's stand out. */}
                            {full ? (
                              <>
                                <Button variant={rolled ? "outline" : "default"} disabled={!canStart} onClick={() => void startFull(k)}>
                                  {rolled ? "Full roll call again" : "Full roll call (read + talk)"}
                                </Button>
                                <Button variant="outline" disabled={!canStart || !scriptOf(k)} onClick={() => void startReading(k)}>Reading only</Button>
                              </>
                            ) : (
                              <Button variant={read || rolled ? "outline" : "default"} disabled={!canStart || !scriptOf(k)} onClick={() => void startReading(k)}>
                                {read ? "Read again" : "Start reading"}
                              </Button>
                            )}
                          </span>
                        </div>
                        {full ? <p className="text-hec-small text-hec-ink-soft">{PRINT_WORDS[st].say} The full roll call gives the lesson monitor more of their voice.</p> : null}
                      </>
                    ) : (
                      <p className="text-hec-small text-hec-ink-soft">{notTodayWords(k, taken)}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Section>
      {classId ? <PrintStatusList classId={classId} nameOf={nameOf} /> : null}
    </>
  );
}
