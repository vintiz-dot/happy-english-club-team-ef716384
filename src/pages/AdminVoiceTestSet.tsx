import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Play, Repeat, Square } from "lucide-react";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CLIP_WORDS, useTrackClip, type ClipRequest, type ClipStatus } from "@/hooks/useTrackClip";
import {
  answerWords, clipSources, KIND_WORDS, micWords, parseAnswers, parseCard, parseProgress, progressLines, spanWords,
  type GoldAnswer, type GoldCard, type GoldKind, type GoldProgress,
} from "@/lib/voiceGold";

/**
 * /admin/voice-test-set - the hand-checked test set for naming children by voice (owner, 11 Dec 2026; updated 16 Dec
 * 2026 to single-admin finalization and auto-playing repeat workflow).
 *
 * One turn at a time: a few seconds at one Lark mic of a kept lesson. One `useTrackClip` instance lives above the card
 * so the audio element, chunk list, and downloaded 4-minute audio blobs stay cached across turns. `voice_gold_next`
 * walks turns in lesson/mic/time order and returns the upcoming card in `next` for prefetching. Once you pick an
 * answer, the next clip starts playing on repeat automatically until you pick the next answer (or click Stop).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const notInstalled = (m: string) => /voice_gold|does not exist|schema cache|Could not find the function/i.test(m);
const KEY = ["voice-gold"] as const;
type Mode = "answer" | "third";
type Which = "mic" | "room";
interface NextData { card: GoldCard | null; nextCard: GoldCard | null; answers: GoldAnswer[] }

const clipKey = (cardId: string, which: Which) => `${cardId}:${which}`;

function primarySource(card: GoldCard): { which: Which; track: string; fromS: number; toS: number } | null {
  const s = clipSources(card);
  if (s.mic) return { which: "mic", ...s.mic };
  if (s.room) return { which: "room", ...s.room };
  return null;
}

function buildRequest(card: GoldCard, which: Which, around: boolean, loop: boolean): ClipRequest | null {
  const s = clipSources(card)[which];
  if (!s) return null;
  return {
    recordingId: card.recordingId,
    track: s.track,
    fromS: s.fromS,
    toS: s.toS,
    aroundS: around ? 2 : 0,
    key: clipKey(card.id, which),
    loop,
  };
}

export default function AdminVoiceTestSet() {
  return (
    <Layout title="Voice test set">
      <Page variant="workspace">
        <PageHeader title="Voice test set" breadcrumb={[{ label: "Admin", to: "/admin" }]}
          description="Short moments from kept lessons, each at one child's microphone. One admin's answer settles a turn. The clip plays on repeat until you choose an answer, then jumps straight to the next one." />
        <TestSet />
      </Page>
    </Layout>
  );
}

function TestSet() {
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("answer");
  const [autoPlay, setAutoPlay] = useState(true);
  const [around, setAround] = useState(false);
  const { status, playing, error: clipError, play: playClip, stop: stopClip, prefetch } = useTrackClip();
  const autoStarted = useRef<string | null>(null);

  const progress = useQuery({
    queryKey: [...KEY, "progress"],
    queryFn: async () => {
      const { data, error } = await db.rpc("voice_gold_progress");
      if (error) throw new Error(error.message);
      return parseProgress(data);
    },
    retry: false,
  });
  const next = useQuery<NextData>({
    queryKey: [...KEY, mode],
    queryFn: async () => {
      // Each name is written out in its own call so the list of the app's database calls (money-write-paths) sees it.
      const { data, error } = mode === "third" ? await db.rpc("voice_gold_third_next") : await db.rpc("voice_gold_next");
      if (error) throw new Error(error.message);
      return { card: parseCard(data?.turn), nextCard: parseCard(data?.next), answers: parseAnswers(data?.answers) };
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [busy, setBusy] = useState(false);
  // The last answer given here, so it can be changed right away on a misclick.
  const [last, setLast] = useState<GoldCard | null>(null);
  const [redo, setRedo] = useState(false);

  const err = (progress.error ?? next.error) as Error | null;
  const p = progress.data ?? null;
  const card = redo && last ? last : next.data?.card ?? null;
  const nextCard = mode === "answer" && !redo ? next.data?.nextCard ?? null : null;
  const activeSlot = card ? `${card.id}:${redo ? "redo" : mode}` : null;

  // Auto-play the active card on repeat whenever the slot changes and autoPlay is enabled.
  useEffect(() => {
    if (!card || !activeSlot || !autoPlay) return;
    if (autoStarted.current === activeSlot) return;
    const src = primarySource(card);
    if (!src) return;
    const req = buildRequest(card, src.which, around, true);
    if (!req) return;
    autoStarted.current = activeSlot;
    void playClip(req);
  }, [card, activeSlot, autoPlay, around, playClip]);

  // Prefetch the upcoming card's audio chunk while the admin listens to the current one.
  useEffect(() => {
    if (!nextCard) return;
    const src = primarySource(nextCard);
    if (!src) return;
    const req = buildRequest(nextCard, src.which, around, autoPlay);
    if (req) prefetch(req);
  }, [nextCard, around, autoPlay, prefetch]);

  // Stop audio if the page leaves with no card left.
  useEffect(() => {
    if (!card) stopClip();
  }, [card, stopClip]);

  if (err && notInstalled(err.message)) {
    return <EmptyState compact kind="none" title="Not switched on yet" body="The test set's database change has not been applied yet." />;
  }

  const toggleAround = () => {
    const nextAround = !around;
    setAround(nextAround);
    if (!card || !playing) return;
    const which: Which | null = playing === clipKey(card.id, "mic") ? "mic" : playing === clipKey(card.id, "room") ? "room" : null;
    if (!which) return;
    const req = buildRequest(card, which, nextAround, autoPlay);
    if (req) void playClip(req);
  };

  const toggleAutoPlay = () => {
    const nextAuto = !autoPlay;
    setAutoPlay(nextAuto);
    if (!card) return;
    const which: Which | null = playing === clipKey(card.id, "mic") ? "mic" : playing === clipKey(card.id, "room") ? "room" : null;
    if (which) {
      const req = buildRequest(card, which, around, nextAuto);
      if (req) void playClip(req);
    } else if (nextAuto) {
      const src = primarySource(card);
      const req = src ? buildRequest(card, src.which, around, true) : null;
      if (req && activeSlot) {
        autoStarted.current = activeSlot;
        void playClip(req);
      }
    }
  };

  const save = async (c: GoldCard, a: GoldAnswer) => {
    setBusy(true);
    stopClip();
    const args = { p_turn: c.id, p_kind: a.kind, p_student: a.studentId, p_among: a.among.length ? a.among : null };
    const isThird = mode === "third" && !redo;
    const { error } = isThird ? await db.rpc("voice_gold_decide", args) : await db.rpc("voice_gold_label", args);
    if (error) {
      setBusy(false);
      if (/already been answered/i.test(error.message)) {
        toast.info("Another admin already answered that turn. Loading the next one.");
        autoStarted.current = null;
        void qc.invalidateQueries({ queryKey: KEY });
        return;
      }
      toast.error(error.message);
      if (redo) setRedo(false);
      return;
    }
    if (redo) toast.success("Changed.");
    if (mode === "answer" && !redo) {
      setLast(c);
      qc.setQueryData<GoldProgress | null>([...KEY, "progress"], (prev) => {
        if (!prev) return prev;
        const oneVoice = a.kind === "child" || a.kind === "teacher" ? 1 : 0;
        return {
          ...prev,
          final: prev.final + 1,
          mine: prev.mine + 1,
          forMe: Math.max(0, prev.forMe - 1),
          none: Math.max(0, prev.none - 1),
          finalOneVoice: prev.finalOneVoice + oneVoice,
        };
      });
      const upcoming = next.data?.nextCard ?? null;
      if (upcoming && upcoming.id !== c.id) {
        if (autoPlay) {
          const src = primarySource(upcoming);
          const req = src ? buildRequest(upcoming, src.which, around, true) : null;
          if (req) {
            autoStarted.current = `${upcoming.id}:answer`;
            void playClip(req);
          }
        } else {
          autoStarted.current = null;
        }
        qc.setQueryData<NextData>([...KEY, "answer"], { card: upcoming, nextCard: null, answers: [] });
        setBusy(false);
        void qc.invalidateQueries({ queryKey: KEY });
        return;
      }
      autoStarted.current = null;
      await qc.refetchQueries({ queryKey: [...KEY, "answer"] });
      setBusy(false);
      void qc.invalidateQueries({ queryKey: [...KEY, "progress"] });
      return;
    }
    if (isThird) setLast(null);
    setRedo(false);
    autoStarted.current = null;
    await qc.refetchQueries({ queryKey: [...KEY, mode] });
    setBusy(false);
    void qc.invalidateQueries({ queryKey: [...KEY, "progress"] });
  };

  const showModeToggle = (p?.disputed ?? 0) > 0 || mode === "third";

  return (
    <>
      <Section title="How far it is" size="md" divided={false}>
        {progress.isLoading ? <SkeletonCard lines={2} label="Counting the turns" /> : p ? (
          <div className="space-y-1">
            {progressLines(p).map((l) => <p key={l} className="text-hec-body text-hec-ink">{l}</p>)}
          </div>
        ) : <p className="text-hec-small text-hec-ink-soft">The counts could not be read.</p>}
        {showModeToggle ? (
          <div role="group" aria-label="What to work on" className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={mode === "answer" ? "default" : "outline"} aria-pressed={mode === "answer"} onClick={() => { autoStarted.current = null; setMode("answer"); setRedo(false); }}>Answer turns</Button>
            <Button size="sm" variant={mode === "third" ? "default" : "outline"} aria-pressed={mode === "third"} onClick={() => { autoStarted.current = null; setMode("third"); setRedo(false); }}>
              Third look{p?.disputed ? ` (${p.disputed})` : ""}
            </Button>
          </div>
        ) : null}
      </Section>

      <Section title={redo ? "Your last answer" : mode === "third" ? "Two people answered this differently" : "Who speaks here?"} size="md">
        {next.isLoading && !redo ? <SkeletonCard lines={4} label="Loading a turn" /> : next.error && !redo ? (
          <ErrorState title="The next turn could not be loaded" body={(next.error as Error).message} onRetry={() => void next.refetch()} retrying={next.isFetching} />
        ) : !card ? (
          <EmptyState compact kind="none" title={mode === "third" ? "Nothing needs a third look from you" : "No turn waits for your answer"}
            body={mode === "third" ? "A third look is for a turn that two other people answered differently." : "Every proposed turn has been answered. New turns appear when the lesson server proposes them."} />
        ) : (
          <TurnCard
            key={activeSlot!}
            card={card}
            answers={mode === "third" && !redo ? next.data?.answers ?? [] : []}
            busy={busy}
            around={around}
            autoPlay={autoPlay}
            clipStatus={status}
            clipPlaying={playing}
            clipError={clipError}
            onPlay={(req) => { autoStarted.current = activeSlot; void playClip(req); }}
            onStop={stopClip}
            onToggleAround={toggleAround}
            onToggleAutoPlay={toggleAutoPlay}
            onAnswer={(a) => void save(card, a)}
          />
        )}
        {mode === "answer" && last && !redo ? (
          <p className="mt-4 text-hec-small text-hec-ink-soft">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { autoStarted.current = null; setRedo(true); }}>Change my last answer</Button>
            {" "}Replays your last turn so you can replace it.
          </p>
        ) : null}
        {redo ? <p className="mt-4"><Button size="sm" variant="ghost" disabled={busy} onClick={() => { autoStarted.current = null; setRedo(false); }}>Keep it as it was</Button></p> : null}
      </Section>
    </>
  );
}

interface TurnCardProps {
  card: GoldCard;
  answers: GoldAnswer[];
  busy: boolean;
  around: boolean;
  autoPlay: boolean;
  clipStatus: ClipStatus;
  clipPlaying: string | null;
  clipError: string | null;
  onPlay: (req: ClipRequest) => void;
  onStop: () => void;
  onToggleAround: () => void;
  onToggleAutoPlay: () => void;
  onAnswer: (a: GoldAnswer) => void;
}

function TurnCard({
  card, answers, busy, around, autoPlay, clipStatus, clipPlaying, clipError,
  onPlay, onStop, onToggleAround, onToggleAutoPlay, onAnswer,
}: TurnCardProps) {
  const [heard, setHeard] = useState(false);
  const [several, setSeveral] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  const sources = useMemo(() => clipSources(card), [card]);

  const micKey = clipKey(card.id, "mic");
  const roomKey = clipKey(card.id, "room");
  const isCardActive = clipPlaying === micKey || clipPlaying === roomKey;

  useEffect(() => {
    if (isCardActive && clipStatus === "playing") setHeard(true);
  }, [isCardActive, clipStatus]);

  const playOf = (which: Which) => {
    const key = clipKey(card.id, which);
    if (clipPlaying === key) { onStop(); return; }
    const req = buildRequest(card, which, around, autoPlay);
    if (req) onPlay(req);
  };
  const playButton = (which: Which, label: string) => {
    const on = clipPlaying === clipKey(card.id, which);
    return (
      <Button variant={which === "mic" || !sources.mic ? "default" : "outline"} onClick={() => playOf(which)} aria-pressed={on}>
        {on && clipStatus === "loading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : on ? <Square className="mr-2 h-4 w-4" aria-hidden /> : <Play className="mr-2 h-4 w-4" aria-hidden />}
        {on && clipStatus === "loading" ? "Loading..." : on ? (autoPlay ? "Stop (repeating)" : "Stop") : label}
      </Button>
    );
  };
  const give = (kind: GoldKind, studentId: string | null = null, among: string[] = []) => onAnswer({ kind, studentId, among });
  const can = heard && !busy;
  const nothingToPlay = !sources.mic && !sources.room;
  const isHeldHint = clipError === CLIP_WORDS.held;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-hec-body font-semibold text-hec-ink">{card.className}</span>
        <span className="text-hec-small text-hec-ink-soft">{card.sessionDate}</span>
        <StatusBadge tone="neutral">{micWords(card.mic)}</StatusBadge>
        <span className="text-hec-small text-hec-ink">{spanWords(card.aS, card.eS)}</span>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {sources.mic ? playButton("mic", `Play ${micWords(card.mic)}`) : null}
          {sources.room ? playButton("room", "Play the room") : null}
          <Button size="sm" variant="ghost" aria-pressed={around} onClick={onToggleAround}>
            {around ? "With 2 seconds around it: on" : "With 2 seconds around it: off"}
          </Button>
          <Button size="sm" variant={autoPlay ? "secondary" : "ghost"} aria-pressed={autoPlay} onClick={onToggleAutoPlay}>
            <Repeat className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            {autoPlay ? "Auto-play & repeat: on" : "Auto-play & repeat: off"}
          </Button>
        </div>
        {nothingToPlay ? <p className="text-hec-small text-hec-ink">Nothing can be played for this turn, so it cannot be answered here.</p>
          : !sources.mic ? <p className="text-hec-small text-hec-ink-soft">Only the room can be played for this turn. Answer for the voice that leads at {micWords(card.mic)} as well as you can tell.</p>
          : <p className="text-hec-small text-hec-ink-soft">Answer for the voice that leads at this microphone. The room is there to help you place it.</p>}
        {clipError ? (
          <p role={isHeldHint ? "status" : "alert"} className={isHeldHint ? "text-hec-small text-hec-ink-soft" : "text-hec-small text-hec-danger"}>
            {clipError}
          </p>
        ) : null}
      </div>

      {answers.length ? (
        <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-3">
          <p className="text-hec-small font-semibold text-hec-ink">The two answers</p>
          <ul className="mt-1 list-disc pl-5 text-hec-small text-hec-ink">
            {answers.map((a, i) => <li key={i}>{answerWords(a, card.children)}</li>)}
          </ul>
          <p className="mt-1 text-hec-small text-hec-ink-soft">Your answer decides this turn and cannot be changed.</p>
        </div>
      ) : null}

      <div className="space-y-3" aria-label="Your answer">
        {!heard && !nothingToPlay ? (
          <p className="text-hec-small text-hec-ink-soft">
            {isCardActive && clipStatus === "loading" ? "Loading audio..." : "Listen first: the answers switch on as soon as playback starts."}
          </p>
        ) : null}
        {card.children.length ? (
          <div role="group" aria-label="One child" className="flex flex-wrap gap-2">
            {card.children.map((k) => <Button key={k.id} variant="outline" disabled={!can} onClick={() => give("child", k.id)}>{k.name}</Button>)}
          </div>
        ) : <p className="text-hec-small text-hec-ink-soft">No child of this class has voiceprint consent, so no child can be named here.</p>}
        <div role="group" aria-label="Another answer" className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!can} title={KIND_WORDS.teacher.hint} onClick={() => give("teacher")}>{KIND_WORDS.teacher.label}</Button>
          <Button variant={several ? "default" : "outline"} disabled={!can} aria-expanded={several} title={KIND_WORDS.several.hint} onClick={() => setSeveral((v) => !v)}>{KIND_WORDS.several.label}</Button>
          <Button variant="outline" disabled={!can} title={KIND_WORDS.no_consent_child.hint} onClick={() => give("no_consent_child")}>{KIND_WORDS.no_consent_child.label}</Button>
          <Button variant="outline" disabled={!can} title={KIND_WORDS.not_speech.hint} onClick={() => give("not_speech")}>{KIND_WORDS.not_speech.label}</Button>
          <Button variant="outline" disabled={!can} title={KIND_WORDS.unclear.hint} onClick={() => give("unclear")}>{KIND_WORDS.unclear.label}</Button>
        </div>
        {several ? (
          <div className="rounded-hec-md border border-hec-line p-3">
            <p className="text-hec-small text-hec-ink">{KIND_WORDS.several.hint}</p>
            <div role="group" aria-label="Children you can tell" className="mt-2 flex flex-wrap gap-2">
              {card.children.map((k) => {
                const on = ticked.has(k.id);
                return (
                  <Button key={k.id} size="sm" variant={on ? "default" : "outline"} aria-pressed={on} disabled={!can}
                    onClick={() => setTicked((s) => { const n = new Set(s); if (on) n.delete(k.id); else n.add(k.id); return n; })}>{k.name}</Button>
                );
              })}
            </div>
            <Button className="mt-3" disabled={!can} onClick={() => give("several", null, [...ticked])}>
              Save: several at once{ticked.size ? ` (${ticked.size} ticked)` : ""}
            </Button>
          </div>
        ) : null}
        <ul className="space-y-0.5 text-hec-small text-hec-ink-soft">
          <li><span className="text-hec-ink">{KIND_WORDS.no_consent_child.label}:</span> {KIND_WORDS.no_consent_child.hint}</li>
          <li><span className="text-hec-ink">{KIND_WORDS.not_speech.label}:</span> {KIND_WORDS.not_speech.hint}</li>
          <li><span className="text-hec-ink">{KIND_WORDS.unclear.label}:</span> {KIND_WORDS.unclear.hint}</li>
        </ul>
      </div>
    </div>
  );
}
