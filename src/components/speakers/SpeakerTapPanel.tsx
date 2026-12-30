import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleDot, GraduationCap, Loader2, MessagesSquare, MicOff, Undo2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getAvatarUrl } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { MovedToMic } from "@/components/recorder/MicMapBoard";
import { useSpeakerMarks, type SpeakerKid } from "@/hooks/useSpeakerMarks";
import {
  isConversation, LONG_PRESS_MS, NOBODY, offsetLabel, speakingLabel, tap, tapOne,
  type SpeakerKind,
} from "@/lib/speakerMarks";

/**
 * Who's speaking: tap a child when they start speaking, tap again when they
 * stop. Several children tapped at once is a conversation / dialogue. Each
 * tap is one row in lesson_speaker_marks (20261121140000): who speaks from
 * that moment on; the server stamps the time and the offset into the
 * recording. Staff of the lesson only.
 *
 * `embedded`: inside the class recorder while it records - compact tiles,
 * only the children marked present, no bar of its own (the recording bar is
 * at the bottom). Otherwise the full phone page for a TA (/teacher/speakers).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type Kid = SpeakerKid;

const hhmmss = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

export function SpeakerTapPanel({ sessionId, embedded = false }: { sessionId: string; embedded?: boolean }) {
  const lesson = useQuery({
    queryKey: ["speaker-lesson", sessionId],
    enabled: !embedded,
    queryFn: async () => {
      const { data } = await db.from("sessions").select("id, date, start_time, end_time, classes(name)").eq("id", sessionId).maybeSingle();
      return data as { date: string; start_time: string; end_time: string; classes: { name: string } | null } | null;
    },
  });
  const recording = useQuery({
    queryKey: ["speaker-recording", sessionId],
    enabled: !embedded,
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_speaker_recording", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return ((data ?? [])[0] ?? null) as { status: string; started_at: string | null } | null;
    },
    refetchInterval: 30_000,
    retry: false,
  });
  // The reads and the two writes are shared with the strip on the recording bar (useSpeakerMarks).
  const { roster, marks, state, busy, kids, name, send, undo, canUndo } = useSpeakerMarks(sessionId);
  const describe = (m: { kind: SpeakerKind; student_ids: string[] | null }) =>
    m.kind === "teacher" ? "Teacher" : m.kind === "chorus" ? "Everyone (chorus)" : m.kind === "stop" ? "Nobody"
      : `${isConversation(m) ? "Conversation: " : ""}${(m.student_ids ?? []).map(name).join(" + ")}`;

  if (roster.error) {
    const msg = (roster.error as Error).message;
    return <p className="text-destructive">{/does not exist|schema cache/.test(msg) ? "Who's speaking is not switched on yet (the database change is still to be applied)." : msg}</p>;
  }

  const live = recording.data?.status === "recording";
  const isOn = (k: SpeakerKind, id?: string) => state.kind === k && (k !== "student" || state.studentIds.includes(id!));
  const talk = isConversation(state);

  const nowLine = (
    <p className={cn("rounded-lg px-3 py-2 text-sm font-medium flex items-center gap-2 min-h-10",
      talk ? "bg-primary/10 text-primary" : state.kind === "stop" ? "bg-muted text-muted-foreground" : "bg-muted text-foreground")} aria-live="polite">
      {talk ? <MessagesSquare className="h-4 w-4 shrink-0" aria-hidden /> : null}
      <span className="break-words min-w-0">{speakingLabel(state, name)}</span>
    </p>
  );

  const controls = (
    <div className="flex gap-2">
      {/* outline, not "destructive": that variant's glass layer painted it white on white. */}
      <Button variant="outline" className={cn("flex-1 border-2 border-destructive text-destructive font-semibold", embedded ? "min-h-11" : "min-h-14 text-lg")} disabled={busy || state.kind === "stop"} onClick={() => void send(NOBODY)}>
        <MicOff className="h-5 w-5 mr-2" aria-hidden /> Nobody / stop
      </Button>
      <Button variant="outline" className={embedded ? "min-h-11" : "min-h-14"} disabled={busy || !canUndo} onClick={() => void undo()} aria-label="Undo my last mark">
        <Undo2 className="h-5 w-5 mr-1" aria-hidden /> Undo
      </Button>
    </div>
  );

  const recent = (
    <ul className="text-xs text-muted-foreground space-y-0.5 max-h-20 overflow-y-auto">
      {(marks.data ?? []).slice(0, 4).map((m) => (
        <li key={m.id} className="truncate">
          {hhmmss(m.at)}{m.offset_ms != null ? ` (rec ${offsetLabel(m.offset_ms)})` : ""} - {describe(m)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={cn(embedded ? "space-y-3" : "space-y-4")} data-speaker-panel={embedded ? "embedded" : "page"}>
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold break-words">{lesson.data?.classes?.name ?? "Lesson"} - who's speaking</h1>
            <p className="text-sm text-muted-foreground">{lesson.data ? `${lesson.data.date} ${lesson.data.start_time.slice(0, 5)}-${lesson.data.end_time.slice(0, 5)}` : ""}</p>
          </div>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium",
            live ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
            {live ? <CircleDot className="h-4 w-4 fill-destructive motion-safe:animate-pulse" aria-hidden /> : null}
            {live ? "Recording" : recording.isLoading ? "..." : "Not recording (marks still keep the time)"}
          </span>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Tap the child who starts speaking; tapping the next child ends the last one's turn. Tap Teacher when you start speaking, too.
        Hold a name to add a second child (a conversation). To learn a child's voice, tap them and let them talk for about a minute.
      </p>
      {nowLine}

      <div className={cn("grid gap-2", embedded ? "grid-cols-2" : "grid-cols-2 gap-3")}>
        <Tile small={embedded} on={isOn("teacher")} onClick={() => void send(tap(state, { kind: "teacher" }))} disabled={busy}>
          <GraduationCap className={embedded ? "h-5 w-5" : "h-8 w-8"} aria-hidden /> Teacher
        </Tile>
        <Tile small={embedded} on={isOn("chorus")} onClick={() => void send(tap(state, { kind: "chorus" }))} disabled={busy}>
          <Users className={embedded ? "h-5 w-5" : "h-8 w-8"} aria-hidden /> Everyone / chorus
        </Tile>
      </div>

      {roster.isLoading ? <p className="text-muted-foreground"><Loader2 className="inline h-4 w-4 animate-spin" /> Loading the class...</p> : (
        kids.length ? (
          <div className={cn("grid gap-2", embedded ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 gap-3")}>
            {kids.map((k) => (
              <Tile key={k.student_id} small={embedded} on={isOn("student", k.student_id)} disabled={busy}
                onClick={() => void send(tapOne(state, { kind: "student", id: k.student_id }))}
                onLongPress={() => void send(tap(state, { kind: "student", id: k.student_id }))}>
                {k.avatar_url
                  ? <img src={getAvatarUrl(k.avatar_url)} alt="" className={cn("rounded-full object-cover", embedded ? "h-9 w-9" : "h-14 w-14")} />
                  : <span className={cn("rounded-full bg-muted text-foreground flex items-center justify-center font-bold", embedded ? "h-9 w-9 text-base" : "h-14 w-14 text-xl")}>{k.full_name.slice(0, 1)}</span>}
                <span className="break-words text-center leading-tight">{k.full_name}</span>
              </Tile>
            ))}
          </div>
        ) : <p className="text-sm text-muted-foreground">No child is marked present at this lesson yet.</p>
      )}

      {kids.length ? <MovedSection sessionId={sessionId} kids={kids} /> : null}

      {embedded ? (
        <>{controls}{recent}</>
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hec-line bg-hec-surface">
          <div className="max-w-3xl mx-auto p-3 space-y-2">{controls}{recent}</div>
        </div>
      )}
    </div>
  );
}

function Tile({ on, disabled, small, onClick, onLongPress, children }: {
  on: boolean; disabled?: boolean; small?: boolean; onClick: () => void; onLongPress?: () => void; children: React.ReactNode;
}) {
  // A hold of LONG_PRESS_MS is the long press; the click that follows it is swallowed.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return (
    <button type="button" disabled={disabled} aria-pressed={on}
      onClick={() => { if (held.current) { held.current = false; return; } onClick(); }}
      onPointerDown={() => {
        held.current = false;
        if (!onLongPress) return;
        clear();
        timer.current = setTimeout(() => { held.current = true; onLongPress(); }, LONG_PRESS_MS);
      }}
      onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear}
      onContextMenu={(e) => { if (onLongPress) e.preventDefault(); }}
      className={cn("rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 font-semibold transition-colors select-none [-webkit-touch-callout:none] touch-manipulation disabled:opacity-70",
        small ? "p-2 min-h-20 text-sm" : "p-3 min-h-28 gap-2 text-base",
        on ? "border-primary bg-primary text-primary-foreground shadow-lg" : "border-border bg-card hover:bg-muted")}>
      {children}
    </button>
  );
}

/** One-tap "moved to mic N" for a child who changed seat (the Lark mic map). */
function MovedSection({ sessionId, kids }: { sessionId: string; kids: Kid[] }) {
  const [id, setId] = useState("");
  const kid = kids.find((k) => k.student_id === id);
  return (
    <details className="rounded-lg border border-border p-2">
      <summary className="min-h-11 flex items-center cursor-pointer text-sm font-medium">A child moved to another mic</summary>
      <div className="space-y-2 pt-2">
        <select className="w-full min-h-11 rounded-md border border-border bg-card px-2" value={id} onChange={(e) => setId(e.target.value)} aria-label="Which child moved">
          <option value="">Which child?</option>
          {kids.map((k) => <option key={k.student_id} value={k.student_id}>{k.full_name}</option>)}
        </select>
        {kid ? <MovedToMic sessionId={sessionId} childId={kid.student_id} childName={kid.full_name} /> : null}
      </div>
    </details>
  );
}
