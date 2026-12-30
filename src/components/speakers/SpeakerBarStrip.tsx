/**
 * Who's speaking, and a star for a great moment, on the recording bar of any page (owner, 1 Dec 2026:
 * docs/LESSON_HIGHLIGHTS_BUILD.md, WP1). The bar is plain DOM (components/recorder/session.ts); this strip is React,
 * rendered by RecorderBoot through a portal into a host node that the bar keeps, so it survives the bar's redraws
 * and moves with the bar into and out of full screen.
 *
 * It never calls a recorder API: it only writes lesson_speaker_marks (exactly as the who's-speaking board does)
 * and lesson_highlight_marks, as the signed-in teacher. Capture, Stop and "Start recording now" do not depend on it.
 * Messages are said inside the strip, not as toasts: a toast sits outside a full-screen page and would not show.
 *
 * Collapsed: "Minh speaking" + [Who's speaking] + [Great moment] + [Keys]. Expanded: Teacher, Everyone, each child
 * marked present, Nobody, Undo. Tap = one child speaks; hold (450 ms) = adds a child (a conversation). Star with
 * nobody marked: "who was it?" for 5 s, the pick goes in student_ids; no pick saves the moment on its own.
 * Keys (opt-in): 1-9 the children in order, T, E, 0, S, Z (speakerMarks.keyToTile). localStorage holds booleans only.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, GraduationCap, Keyboard, MicOff, Star, Undo2, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAvatarUrl } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { givenName } from "@/lib/givenName";
import { useSpeakerMarks, type SpeakerKid } from "@/hooks/useSpeakerMarks";
import { useFullscreenContainer } from "@/hooks/useFullscreenContainer";
import {
  highlightsMissing, keyIgnored, keyToTile, keyWaitsForIdle, LONG_PRESS_MS, NOBODY, speakingLabel, starRow, stripStartsOpen, tap, tapOne,
  type KeyAction, type SpeakerKind,
} from "@/lib/speakerMarks";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** How long the "who was it?" chips wait for a pick before the moment is saved on its own. */
export const PICK_MS = 5_000;
/** How long "Highlights ready" is looked for after the lesson stopped. */
export const WATCH_MS = 20 * 60_000;

// ------------------------------------------------------------ what is remembered (booleans only, under the user id)

const PREFS = "hec-speaker-strip:";
interface Prefs { open: boolean; keys: boolean }
function readPrefs(userId: string): Prefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PREFS + userId) : null;
    const p = raw ? JSON.parse(raw) : null;
    return { open: p?.open === true, keys: p?.keys === true };
  } catch { return { open: false, keys: false }; }
}
function writePrefs(userId: string, p: Prefs) {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(PREFS + userId, JSON.stringify({ open: p.open === true, keys: p.keys === true })); } catch { /* none */ }
}

/** A modal dialog (Radix and the like) is open: the keys are left to it. The deck player is not one. */
function modalOpen(): boolean {
  try { return typeof document !== "undefined" && !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"], [aria-modal="true"], dialog[open]'); }
  catch { return false; }
}

interface Note { text: string; tone: "ok" | "bad"; undoStar?: string }

export function SpeakerBarStrip({ sessionId, userId, fullscreen }: { sessionId: string; userId: string; fullscreen: boolean }) {
  const prefs = useRef<Prefs>(readPrefs(userId));
  const [open, setOpenRaw] = useState(() => stripStartsOpen(prefs.current.open, fullscreen));
  const [keysOn, setKeysOn] = useState(prefs.current.keys);
  const [note, setNote] = useState<Note | null>(null);
  const [pick, setPick] = useState(false);
  const [gone, setGone] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const starBusy = useRef(false);
  /** The moment the star was PRESSED while "who was it?" waits for a pick: it is what the row's client_at says. */
  const pressed = useRef<string | null>(null);
  /** A mark or an undo is being written: the next one waits (a fast "3 then Z" must not undo the previous mark). */
  const sending = useRef(false);
  const last = useRef<{ kind: "star"; id: string } | { kind: "mark" } | null>(null);

  // Full screen always starts collapsed; outside it, what the person chose last.
  useEffect(() => { setOpenRaw(stripStartsOpen(prefs.current.open, fullscreen)); }, [fullscreen]);
  const setOpen = (v: boolean) => { setOpenRaw(v); if (!fullscreen) { prefs.current = { ...prefs.current, open: v }; writePrefs(userId, prefs.current); } };
  const toggleKeys = () => { const v = !keysOn; setKeysOn(v); prefs.current = { ...prefs.current, keys: v }; writePrefs(userId, prefs.current); };

  const say = useCallback((text: string, tone: Note["tone"] = "bad", undoStar?: string) => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    setNote({ text, tone, undoStar });
    noteTimer.current = setTimeout(() => setNote(null), undoStar ? 8_000 : 6_000);
  }, []);
  // A star still waiting for a pick when the strip goes (Stop, the recorder screen opening) is saved, with no child.
  const saveRef = useRef<(ids: string[]) => Promise<void>>(async () => {});
  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    if (pickTimer.current) clearTimeout(pickTimer.current);
    if (pressed.current) void saveRef.current([]);
  }, []);

  const onError = useCallback((m: string) => say(m), [say]);
  const sm = useSpeakerMarks(sessionId, { onError, pollMs: 20_000 });
  const { state, busy, kids, send } = sm;

  // Is the star there at all? Not until the migration is pasted (the table is missing).
  const probe = useQuery({
    queryKey: ["highlight-star-probe", sessionId],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      // Only a MISSING table hides the star. Offline, a 5xx or a timeout leave it there: the insert says what failed.
      try {
        const { error } = await db.from("lesson_highlight_marks").select("id").eq("session_id", sessionId).limit(1);
        return { ok: !highlightsMissing(error) };
      } catch { return { ok: true }; }
    },
  });
  const starOk = probe.data?.ok === true && !gone;

  const short = useCallback((id: string) => {
    const k = kids.find((x) => x.student_id === id) ?? (sm.roster.data ?? []).find((x) => x.student_id === id);
    return k ? givenName(k.full_name) || k.full_name : "a child";
  }, [kids, sm.roster.data]);
  const label = speakingLabel(state, short);

  const saveStar = useCallback(async (ids: string[]) => {
    if (pickTimer.current) { clearTimeout(pickTimer.current); pickTimer.current = null; }
    setPick(false);
    const pressedAt = pressed.current ?? new Date().toISOString();
    pressed.current = null;
    if (starBusy.current) return;
    starBusy.current = true;
    try {
      // The server fills class, maker, time, recording and offset. Only the lesson, the picked child and the PRESS time go.
      const row = starRow(sessionId, ids, pressedAt);
      const { data, error } = await db.from("lesson_highlight_marks").insert(row).select("id").single();
      if (error) {
        if (highlightsMissing(error)) setGone(true); else say(`Star not saved: ${error.message}`);
        return;
      }
      last.current = { kind: "star", id: data.id };
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
      say(ids.length ? `Saved for ${short(ids[0])}` : "Saved", "ok", data.id);
    } catch (e) {
      say(`Star not saved: ${e instanceof Error ? e.message : "try again"}`);
    } finally { starBusy.current = false; }
  }, [sessionId, say, short]);
  saveRef.current = saveStar;

  const onStar = useCallback(() => {
    if (!starOk || starBusy.current) return;
    pressed.current = new Date().toISOString();
    if (state.kind === "student" && state.studentIds.length) { void saveStar([]); return; }   // the marks say who it was
    // Nobody is marked: who was it? (the pick goes in student_ids; no pick saves the moment as it is)
    setPick(true);
    if (pickTimer.current) clearTimeout(pickTimer.current);
    pickTimer.current = setTimeout(() => { pickTimer.current = null; void saveStar([]); }, PICK_MS);
  }, [starOk, state, saveStar]);

  const undoStar = async (id: string) => {
    const { error } = await db.from("lesson_highlight_marks").delete().eq("id", id);
    if (error) { say(`Undo failed: ${error.message}`); return; }
    if (last.current?.kind === "star" && last.current.id === id) last.current = null;
    say("Star undone", "ok");
  };
  /** One write at a time for marks and mark-undos: a second key while one is going is dropped, like a disabled chip. */
  const guarded = useCallback((fn: () => Promise<unknown>) => {
    if (sending.current) return;
    sending.current = true;
    void fn().catch(() => null).finally(() => { sending.current = false; });
  }, []);
  const undoLast = useCallback(() => {
    if (last.current?.kind === "star") { void undoStar(last.current.id); return; }
    if (!sm.canUndo) return;   // only this device's own marks are undone
    guarded(async () => { await sm.undo(); last.current = null; });
  }, [sm, guarded]); // eslint-disable-line react-hooks/exhaustive-deps

  const mark = useCallback((next: ReturnType<typeof tapOne>) => {
    guarded(async () => { last.current = { kind: "mark" }; await send(next); });
  }, [send, guarded]);

  /** What a tile or a key does. In "who was it?" a child is the pick; nothing else is a mark. */
  const act = useCallback((a: KeyAction) => {
    if (pick) {
      if (a.kind === "student") void saveStar([a.id]);
      else if (a.kind === "star") void saveStar([]);
      return;
    }
    if (keyWaitsForIdle(a) && (busy || sending.current)) return;
    switch (a.kind) {
      case "student": mark(tapOne(state, { kind: "student", id: a.id })); break;
      case "teacher": mark(tapOne(state, { kind: "teacher" })); break;
      case "chorus": mark(tapOne(state, { kind: "chorus" })); break;
      case "stop": if (state.kind !== "stop") mark(NOBODY); break;
      case "star": onStar(); break;
      case "undo": undoLast(); break;
    }
  }, [pick, busy, state, mark, saveStar, onStar, undoLast]);
  const actRef = useRef(act);
  actRef.current = act;
  const kidIds = useMemo(() => kids.slice(0, 9).map((k) => k.student_id), [kids]);
  const kidIdsRef = useRef(kidIds);
  kidIdsRef.current = kidIds;
  const starOkRef = useRef(starOk);
  starOkRef.current = starOk;

  useEffect(() => {
    if (!keysOn || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      try {
        if (keyIgnored(e, modalOpen())) return;
        const a = keyToTile(e.key, kidIdsRef.current);
        if (!a || (a.kind === "star" && !starOkRef.current)) return;
        e.preventDefault();
        actRef.current(a);
      } catch { /* a key never breaks the page */ }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keysOn]);

  const isOn = (k: SpeakerKind, id?: string) => state.kind === k && (k !== "student" || state.studentIds.includes(id!));
  const showChips = open || pick;
  const rosterError = sm.roster.error ? (highlightsMissing(sm.roster.error as Error) ? "Who's speaking is not switched on yet." : "Who's speaking is not available now.") : null;

  return (
    <div className="max-h-[30vh] overflow-y-auto border-b border-background/30 text-sm" data-speaker-strip>
      <div className="max-w-3xl mx-auto px-3 py-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold break-words min-w-0">{pick ? "Who was it?" : label}</span>
        <button type="button" className={cn(btn, "bg-background text-foreground")} aria-expanded={open} onClick={() => setOpen(!open)}>
          Who's speaking {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
        </button>
        {starOk ? (
          <button type="button" className={cn(btn, "bg-background text-foreground")} onClick={() => act({ kind: "star" })} aria-label="Great moment: star what was just said">
            <Star className="h-4 w-4" aria-hidden /> Great moment
          </button>
        ) : null}
        <button type="button" className={cn(btn, keysOn ? "bg-primary text-primary-foreground" : "border border-background")} aria-pressed={keysOn} onClick={toggleKeys}
          title="Keys: 1-9 a child, T teacher, E everyone, 0 nobody, S star, Z undo">
          <Keyboard className="h-4 w-4" aria-hidden /> Keys {keysOn ? "on" : "off"}
        </button>
        {note ? (
          <span className={cn("flex items-center gap-2 break-words min-w-0", note.tone === "bad" ? "font-semibold" : "")} role={note.tone === "bad" ? "alert" : "status"}>
            {note.tone === "bad" ? "⚠ " : ""}{note.text}
            {note.undoStar ? <button type="button" className={cn(btn, "border border-background")} onClick={() => void undoStar(note.undoStar!)}><Undo2 className="h-4 w-4" aria-hidden /> Undo</button> : null}
          </span>
        ) : null}
      </div>
      {showChips ? (
        <div className="max-w-3xl mx-auto px-3 pb-2 space-y-1.5">
          {pick ? (
            <p className="flex items-center gap-2">
              <span>Tap the child (5 s). No tap saves the moment on its own.</span>
              <button type="button" className={cn(btn, "border border-background")} onClick={() => void saveStar([])}><X className="h-4 w-4" aria-hidden /> Save without a child</button>
            </p>
          ) : null}
          {rosterError ? <p>{rosterError}</p> : null}
          <div className="flex flex-wrap gap-1.5">
            {!pick ? (
              <>
                <Chip on={isOn("teacher")} disabled={busy} onClick={() => act({ kind: "teacher" })}><GraduationCap className="h-4 w-4" aria-hidden /> Teacher{keysOn ? <Key k="T" /> : null}</Chip>
                <Chip on={isOn("chorus")} disabled={busy} onClick={() => act({ kind: "chorus" })}><Users className="h-4 w-4" aria-hidden /> Everyone{keysOn ? <Key k="E" /> : null}</Chip>
              </>
            ) : null}
            {kids.map((k, i) => (
              <Chip key={k.student_id} on={!pick && isOn("student", k.student_id)} disabled={busy && !pick}
                onClick={() => act({ kind: "student", id: k.student_id })}
                onLongPress={pick ? undefined : () => guarded(async () => { last.current = { kind: "mark" }; await send(tap(state, { kind: "student", id: k.student_id })); })}>
                <Avatar kid={k} />
                <span className="break-words">{givenName(k.full_name) || k.full_name}</span>
                {keysOn && i < 9 ? <Key k={String(i + 1)} /> : null}
              </Chip>
            ))}
            {!pick ? (
              <>
                <Chip on={false} disabled={busy || state.kind === "stop"} onClick={() => act({ kind: "stop" })}><MicOff className="h-4 w-4" aria-hidden /> Nobody{keysOn ? <Key k="0" /> : null}</Chip>
                <Chip on={false} disabled={busy || (!sm.canUndo && last.current?.kind !== "star")} onClick={() => act({ kind: "undo" })}><Undo2 className="h-4 w-4" aria-hidden /> Undo{keysOn ? <Key k="Z" /> : null}</Chip>
              </>
            ) : null}
          </div>
          {!pick && !kids.length && !sm.roster.isLoading && !rosterError ? <p>No child is marked present at this lesson yet.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

const btn = "h-8 rounded-md px-2.5 text-sm font-semibold inline-flex items-center gap-1.5 touch-manipulation disabled:opacity-60";

function Key({ k }: { k: string }) {
  return <kbd className="ml-0.5 rounded border border-current px-1 text-xs leading-4 font-mono opacity-80" aria-hidden>{k}</kbd>;
}

function Avatar({ kid }: { kid: SpeakerKid }) {
  const src = getAvatarUrl(kid.avatar_url);
  return src
    ? <img src={src} alt="" className="h-6 w-6 rounded-full object-cover" />
    : <span className="h-6 w-6 rounded-full bg-foreground/20 flex items-center justify-center text-xs font-bold" aria-hidden>{(givenName(kid.full_name) || kid.full_name).slice(0, 1)}</span>;
}

/** A tile: tap = onClick; a hold of LONG_PRESS_MS = onLongPress (the click that follows it is swallowed). */
function Chip({ on, disabled, onClick, onLongPress, children }: { on: boolean; disabled?: boolean; onClick: () => void; onLongPress?: () => void; children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => clear, []);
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
      className={cn("min-h-9 rounded-xl px-2.5 py-1 inline-flex items-center gap-1.5 text-sm font-semibold select-none [-webkit-touch-callout:none] touch-manipulation disabled:opacity-60",
        on ? "bg-primary text-primary-foreground ring-2 ring-background" : "bg-background text-foreground")}>
      {children}
    </button>
  );
}

// ------------------------------------------------------------ "Highlights ready (N)" after Stop

/**
 * For WATCH_MS after the lesson stopped, says "Highlights ready (N) - check them" once the lesson's highlight run
 * is ready and has cards waiting (polled every 30 s, only for that lesson). Hidden while the tables are missing.
 * A small line of its own (the bar is gone or busy saving by then), never part of the recorder bar.
 */
export function HighlightsReadyLine({ sessionId, stoppedAt }: { sessionId: string; stoppedAt: number }) {
  const [over, setOver] = useState(() => Date.now() - stoppedAt >= WATCH_MS);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const left = WATCH_MS - (Date.now() - stoppedAt);
    if (left <= 0) { setOver(true); return; }
    const t = setTimeout(() => setOver(true), left);
    return () => clearTimeout(t);
  }, [stoppedAt]);
  // Only the full-screen element and what is inside it is painted in full screen: the line goes inside it then.
  const fsContainer = useFullscreenContainer();
  const q = useQuery({
    queryKey: ["highlights-ready-line", sessionId],
    enabled: !over && !dismissed,
    retry: false,
    refetchInterval: (query) => (query.state.data?.missing ? false : 30_000),
    queryFn: async () => {
      const run = await db.from("lesson_highlight_runs").select("status").eq("session_id", sessionId).maybeSingle();
      if (run.error) { if (highlightsMissing(run.error)) return { missing: true, drafts: 0 }; throw new Error(run.error.message); }
      if (run.data?.status !== "ready") return { missing: false, drafts: 0 };
      const c = await db.from("lesson_highlight_cards").select("id", { count: "exact", head: true }).eq("session_id", sessionId).eq("status", "draft");
      if (c.error) { if (highlightsMissing(c.error)) return { missing: true, drafts: 0 }; throw new Error(c.error.message); }
      return { missing: false, drafts: c.count ?? 0 };
    },
  });
  const n = q.data?.drafts ?? 0;
  if (over || dismissed || q.data?.missing || n < 1) return null;
  const href = `/teacher/lesson-highlights/${sessionId}`;
  const line = (
    <div className="fixed bottom-16 left-3 z-[60] max-w-[calc(100vw-1.5rem)] rounded-xl bg-foreground text-background shadow-lg px-3 py-2 text-sm font-semibold flex items-center gap-3" role="status" data-highlights-ready>
      <a href={href} className="underline break-words min-w-0"
        onClick={(e) => { e.preventDefault(); window.history.pushState({}, "", href); window.dispatchEvent(new PopStateEvent("popstate")); }}>
        Highlights ready ({n}) - check them
      </a>
      <button type="button" className="h-8 w-8 shrink-0 rounded-md border border-background inline-flex items-center justify-center" aria-label="Hide this" onClick={() => setDismissed(true)}>
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
  return createPortal(line, fsContainer ?? document.body);
}
