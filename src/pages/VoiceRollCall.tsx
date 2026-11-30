import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { PrintStatusList, useVoicePrintStatus } from "@/components/voiceRollCall/PrintStatusList";
import { RollCallRunner } from "@/components/voiceRollCall/RollCallRunner";
import {
  canRollCall, cardBand, partMark, pickCard, PER_LESSON, PRINT_WORDS, printState, rollCallOrder, rollCallsDone, stopMark,
  type Card, type CardBand, type Part, type RosterChild,
} from "@/lib/voiceRollCall";

/**
 * /teacher/voice-roll-call/:sessionId - Voice roll call (owner, 30 Nov 2026; docs/VOICE_ROLL_CALL.md). During a
 * recorded lesson with the Lark mics on, each child at their own mic reads a card and talks about pictures for about
 * 75 seconds while the teacher stands back. The marks go to lesson_speaker_marks with roll_call_part; the lesson
 * monitor turns them into one voice group per child that the teacher confirms on the lesson report.
 * /teacher/voice-roll-call lists today's lessons; /teacher/voice-roll-call/class/:classId shows a class's prints.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const hanoiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const notInstalled = (m: string) => /roll_call|does not exist|schema cache|Could not find the function/i.test(m);
const NOT_ON = "The voice roll call is not switched on yet: its database change is still to be pasted.";

export default function VoiceRollCall() {
  const { sessionId, classId } = useParams();
  return (
    <Layout title="Voice roll call">
      <Page variant="workspace">
        {sessionId ? <RollCallLesson sessionId={sessionId} /> : classId ? <ClassPrints classId={classId} /> : <Pick />}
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
        description="Who the lesson monitor can name by voice, and what happened at each child's latest roll call." />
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
        description="So the lesson monitor knows each child's voice from the first lesson: each child reads a card and talks about pictures at their own Lark mic, about 75 seconds, while you stand back." />
      <Section title="Today's lessons" divided={false} size="md">
        {lessons.isLoading ? <SkeletonCard lines={2} label="Loading today's lessons" /> : !lessons.data?.length ? (
          <EmptyState compact kind="none" title="No lesson of yours today" />
        ) : (
          <ul className="space-y-2">
            {lessons.data.map((l) => (
              <li key={l.id}>
                <Link to={`/teacher/voice-roll-call/${l.id}`} className="block min-h-hec-target rounded-hec-lg border border-hec-line p-4 text-hec-body font-medium text-hec-ink hover:bg-hec-sunken">
                  {l.classes?.name ?? "Class"} <span className="font-normal text-hec-ink-soft">{l.start_time.slice(0, 5)}-{l.end_time.slice(0, 5)}</span>
                </Link>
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

// ---------------------------------------------------------------- one lesson's roll call
interface Active { childId: string; part: Part; startedAt: number; markIds: string[]; card: Card; mic: number | null }
interface RosterRow {
  student_id: string; full_name: string; age_years: number | null; consent: string | null; attendance: string | null; mic: number | null;
  seconds: number | null; lessons: number | null; newest: string | null; published_at: string | null; min_s: number | null;
}

function RollCallLesson({ sessionId }: { sessionId: string }) {
  const today = hanoiToday();
  const [active, setActive] = useState<Active | null>(null);
  const [busy, setBusy] = useState(false);
  const [mics, setMics] = useState<Record<string, number | null>>({});
  const [bands, setBands] = useState<Record<string, CardBand>>({});

  const lesson = useQuery({
    queryKey: ["vrc-lesson", sessionId],
    queryFn: async () => {
      const { data } = await db.from("sessions").select("id, date, class_id, start_time, end_time, classes(name)").eq("id", sessionId).maybeSingle();
      return data as { date: string; class_id: string; start_time: string; end_time: string; classes: { name: string } | null } | null;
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
  const doneToday = useQuery({
    queryKey: ["vrc-done", sessionId],
    queryFn: async () => {
      const { data, error } = await db.from("lesson_speaker_marks").select("student_ids, roll_call_part")
        .eq("session_id", sessionId).not("roll_call_part", "is", null);
      if (error) return new Set<string>();
      return new Set(((data ?? []) as { student_ids: string[] }[]).flatMap((m) => m.student_ids ?? []));
    },
    retry: false,
  });
  const status = useVoicePrintStatus(lesson.data?.class_id);
  const doneBefore = useMemo(() => new Map((status.data?.children ?? []).map((c) => [c.id, rollCallsDone(c)])), [status.data]);

  const kids = useMemo(() => rollCallOrder(roster.data ?? [], today), [roster.data, today]);
  const ages = kids.map((k) => k.ageYears).filter((a): a is number => a !== null).sort((a, b) => a - b);
  const classBand: CardBand = ages.length && ages[Math.floor(ages.length / 2)] > 9 ? "older" : "younger";
  const nameOf = (id: string) => kids.find((k) => k.id === id)?.name ?? "a child";
  const live = recording.data?.status === "recording";

  const insertMark = async (row: object): Promise<string | null> => {
    const { data, error } = await db.from("lesson_speaker_marks").insert(row).select("id").single();
    if (error) {
      toast.error(notInstalled(error.message) ? NOT_ON : `Not saved: ${error.message}`);
      return null;
    }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
    return (data as { id: string }).id;
  };

  const start = async (k: RosterChild) => {
    const mic = mics[k.id] !== undefined ? mics[k.id] : k.mic;
    const band = bands[k.id] ?? cardBand(k.ageYears, classBand);
    setBusy(true);
    if (mic && mic !== k.mic) {
      // The mic board says where the child sits (a hint for the whole lesson); a TA without the board right goes on.
      const { error } = await db.from("lesson_mic_seats").insert({ session_id: sessionId, student_id: k.id, mic });
      if (error) toast.message("The mic board was not updated; the roll call goes on.");
    }
    const id = await insertMark(partMark(sessionId, k.id, "read"));
    setBusy(false);
    if (!id) return;
    setActive({ childId: k.id, part: "read", startedAt: Date.now(), markIds: [id], card: pickCard(band, doneBefore.get(k.id) ?? 0), mic: mic ?? null });
  };
  const next = async () => {
    if (!active) return;
    setBusy(true);
    const id = await insertMark(partMark(sessionId, active.childId, "talk"));
    setBusy(false);
    if (id) setActive({ ...active, part: "talk", startedAt: Date.now(), markIds: [...active.markIds, id] });
  };
  const done = async () => {
    if (!active) return;
    setBusy(true);
    const id = await insertMark(stopMark(sessionId));
    setBusy(false);
    if (!id) return;
    toast.success(`${nameOf(active.childId)}: done. Confirm their voice on the lesson report after class.`);
    setActive(null);
    void doneToday.refetch();
  };
  const cancel = async () => {
    if (!active) return;
    setBusy(true);
    const { error } = await db.from("lesson_speaker_marks").delete().in("id", active.markIds);
    await insertMark(stopMark(sessionId));
    setBusy(false);
    if (error) { toast.error(`Could not undo: ${error.message}`); return; }
    setActive(null);
    void doneToday.refetch();
  };

  const title = lesson.data ? `Voice roll call: ${lesson.data.classes?.name ?? "class"}` : "Voice roll call";
  return (
    <>
      <PageHeader title={title} breadcrumb={[{ label: "Voice roll call", to: "/teacher/voice-roll-call" }]}
        meta={lesson.data ? `${lesson.data.date} ${lesson.data.start_time.slice(0, 5)}-${lesson.data.end_time.slice(0, 5)}` : undefined}
        description={`About ${PER_LESSON} children a lesson, 75 seconds each; the rest next lesson. Each child does it again on another day to be ready.`} />

      {active ? (
        <RollCallRunner name={nameOf(active.childId)} mic={active.mic} card={active.card} part={active.part} startedAt={active.startedAt}
          busy={busy} onNext={() => void next()} onDone={() => void done()} onCancel={() => void cancel()} />
      ) : (
        <>
          <Section title="How to run it" size="md" divided={false}>
            <ol className="list-decimal space-y-1 pl-5 text-hec-body text-hec-ink">
              <li>The recorder is running and every Lark transmitter is on.</li>
              <li>The child sits at their own Lark mic, about a hand's width from it. Pick the mic below.</li>
              <li>Press Start, turn the screen to the child, then <strong>step two big steps back and stay quiet</strong>. The class stays quiet too.</li>
              <li>The child reads the card, then talks about the pictures. Press the button when each part is done.</li>
              <li>After class, add the Lark mics as usual. On the lesson report, listen to each child's voice and confirm it: nothing is learned before you do.</li>
            </ol>
          </Section>
          {!recording.isLoading && !live ? (
            <p role="status" className="rounded-hec-lg border border-hec-warn bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
              The recorder is not running for this lesson. Start it first: the roll call is timed by the recording.
            </p>
          ) : null}
          <Section title="Children" size="md">
            {roster.isLoading ? <SkeletonCard lines={4} label="Loading the children" /> : roster.error ? (
              notInstalled((roster.error as Error).message)
                ? <EmptyState compact kind="none" title="Not switched on yet" body={NOT_ON} />
                : <ErrorState title="The children could not be loaded" body={(roster.error as Error).message} onRetry={() => void roster.refetch()} retrying={roster.isFetching} />
            ) : !kids.length ? <EmptyState compact kind="none" title="No children in this lesson" /> : (
              <ul className="divide-y divide-hec-line">
                {kids.map((k) => {
                  const st = printState(k, today);
                  const can = canRollCall(k);
                  const mic = mics[k.id] !== undefined ? mics[k.id] : k.mic;
                  const band = bands[k.id] ?? cardBand(k.ageYears, classBand);
                  const did = doneToday.data?.has(k.id);
                  return (
                    <li key={k.id} className={cn("space-y-2 py-3", !can && "opacity-60")}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-hec-body font-semibold text-hec-ink">{k.name}</span>
                        <StatusBadge tone={PRINT_WORDS[st].tone}>{PRINT_WORDS[st].label}</StatusBadge>
                        {did ? <StatusBadge tone="success">Done today</StatusBadge> : null}
                        {k.attendance === "Absent" || k.attendance === "Excused" ? <span className="text-hec-small text-hec-ink-soft">{k.attendance} today</span> : null}
                      </div>
                      {can ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-hec-small text-hec-ink-soft">Lark mic:</span>
                          {[1, 2, 3, 4].map((m) => (
                            <Button key={m} size="sm" variant={mic === m ? "default" : "outline"} className="min-h-10 min-w-10" aria-pressed={mic === m}
                              onClick={() => setMics((s) => ({ ...s, [k.id]: mic === m ? null : m }))}>{m}</Button>
                          ))}
                          <Button size="sm" variant="ghost" className="min-h-10" onClick={() => setBands((s) => ({ ...s, [k.id]: band === "younger" ? "older" : "younger" }))}>
                            {band === "younger" ? "Younger card" : "Older card"} (change)
                          </Button>
                          <Button className="min-h-10 sm:ml-auto" disabled={busy || !live} onClick={() => void start(k)}>
                            {did ? "Again" : "Start"}
                          </Button>
                        </div>
                      ) : (
                        <p className="text-hec-small text-hec-ink-soft">{k.consent === "granted" ? "Not here today." : PRINT_WORDS[st].say}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
          {lesson.data?.class_id ? <PrintStatusList classId={lesson.data.class_id} nameOf={nameOf} /> : null}
        </>
      )}
    </>
  );
}
