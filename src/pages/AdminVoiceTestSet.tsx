import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Play, Square } from "lucide-react";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useTrackClip } from "@/hooks/useTrackClip";
import {
  answerWords, clipSources, KIND_WORDS, micWords, parseAnswers, parseCard, parseProgress, progressLines, spanWords,
  type GoldAnswer, type GoldCard, type GoldKind,
} from "@/lib/voiceGold";

/**
 * /admin/voice-test-set - the hand-checked test set for naming children by voice (owner, 11 Dec 2026, the outside
 * review of the voice work: 300 turns, two people, 99 % of the names right and none wrong before anything names a
 * child by itself).
 *
 * One turn at a time: a few seconds at one Lark mic of a kept lesson. The person listens (the mic's own track where
 * the lesson server gave its place, and the room), then says who speaks. They never see the engine's answer or the
 * other person's. "Third look" shows a turn two people answered differently to someone who gave neither answer, with
 * the two answers and not who gave which. Every rule is the database's (20261211213000_voice_gold_set.sql); this
 * page only asks and shows. Answers are offered once the turn has been played here.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const notInstalled = (m: string) => /voice_gold|does not exist|schema cache|Could not find the function/i.test(m);
const KEY = ["voice-gold"] as const;
type Mode = "answer" | "third";

export default function AdminVoiceTestSet() {
  return (
    <Layout title="Voice test set">
      <Page variant="workspace">
        <PageHeader title="Voice test set" breadcrumb={[{ label: "Admin", to: "/admin" }]}
          description="Short moments from kept lessons, each at one child's microphone. Listen, then say who speaks. Two people answer each one without seeing the other's answer. Naming by voice is judged against these answers before it may name a child by itself." />
        <TestSet />
      </Page>
    </Layout>
  );
}

function TestSet() {
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("answer");
  const progress = useQuery({
    queryKey: [...KEY, "progress"],
    queryFn: async () => {
      const { data, error } = await db.rpc("voice_gold_progress");
      if (error) throw new Error(error.message);
      return parseProgress(data);
    },
    retry: false,
  });
  const next = useQuery({
    queryKey: [...KEY, mode],
    queryFn: async () => {
      // Each name is written out in its own call so the list of the app's database calls (money-write-paths) sees it.
      const { data, error } = mode === "third" ? await db.rpc("voice_gold_third_next") : await db.rpc("voice_gold_next");
      if (error) throw new Error(error.message);
      return { card: parseCard(data?.turn), answers: parseAnswers(data?.answers) };
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [busy, setBusy] = useState(false);
  // The last answer given here, so it can be changed while it is still the turn's only answer.
  const [last, setLast] = useState<GoldCard | null>(null);
  const [redo, setRedo] = useState(false);

  const err = (progress.error ?? next.error) as Error | null;
  if (err && notInstalled(err.message)) {
    return <EmptyState compact kind="none" title="Not switched on yet" body="The test set's database change has not been applied yet." />;
  }
  const p = progress.data ?? null;
  const card = redo && last ? last : next.data?.card ?? null;

  const save = async (c: GoldCard, a: GoldAnswer) => {
    setBusy(true);
    const args = { p_turn: c.id, p_kind: a.kind, p_student: a.studentId, p_among: a.among.length ? a.among : null };
    const { error } = mode === "third" && !redo ? await db.rpc("voice_gold_decide", args) : await db.rpc("voice_gold_label", args);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      if (redo) setRedo(false);
      return;
    }
    toast.success(redo ? "Changed." : "Saved.");
    setLast(mode === "answer" ? c : null);
    setRedo(false);
    void qc.invalidateQueries({ queryKey: KEY });
  };

  return (
    <>
      <Section title="How far it is" size="md" divided={false}>
        {progress.isLoading ? <SkeletonCard lines={2} label="Counting the turns" /> : p ? (
          <div className="space-y-1">
            {progressLines(p).map((l) => <p key={l} className="text-hec-body text-hec-ink">{l}</p>)}
          </div>
        ) : <p className="text-hec-small text-hec-ink-soft">The counts could not be read.</p>}
        <div role="group" aria-label="What to work on" className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant={mode === "answer" ? "default" : "outline"} aria-pressed={mode === "answer"} onClick={() => { setMode("answer"); setRedo(false); }}>Answer turns</Button>
          <Button size="sm" variant={mode === "third" ? "default" : "outline"} aria-pressed={mode === "third"} onClick={() => { setMode("third"); setRedo(false); }}>
            Third look{p?.disputed ? ` (${p.disputed})` : ""}
          </Button>
        </div>
      </Section>

      <Section title={redo ? "Your last answer" : mode === "third" ? "Two people answered this differently" : "Who speaks here?"} size="md">
        {next.isLoading && !redo ? <SkeletonCard lines={4} label="Loading a turn" /> : next.error && !redo ? (
          <ErrorState title="The next turn could not be loaded" body={(next.error as Error).message} onRetry={() => void next.refetch()} retrying={next.isFetching} />
        ) : !card ? (
          <EmptyState compact kind="none" title={mode === "third" ? "Nothing needs a third look from you" : "No turn waits for your answer"}
            body={mode === "third" ? "A third look is for a turn that two other people answered differently." : "Turns you have answered wait for a second person. New turns appear when the lesson server proposes them."} />
        ) : (
          <TurnCard key={`${card.id}:${redo ? "redo" : mode}`} card={card} answers={mode === "third" && !redo ? next.data?.answers ?? [] : []} busy={busy} onAnswer={(a) => void save(card, a)} />
        )}
        {mode === "answer" && last && !redo ? (
          <p className="mt-4 text-hec-small text-hec-ink-soft">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRedo(true)}>Change my last answer</Button>
            {" "}It can be changed until a second person has answered that turn.
          </p>
        ) : null}
        {redo ? <p className="mt-4"><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRedo(false)}>Keep it as it was</Button></p> : null}
      </Section>
    </>
  );
}

function TurnCard({ card, answers, busy, onAnswer }: { card: GoldCard; answers: GoldAnswer[]; busy: boolean; onAnswer: (a: GoldAnswer) => void }) {
  const clip = useTrackClip();
  const [heard, setHeard] = useState(false);
  const [around, setAround] = useState(false);
  const [several, setSeveral] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  const sources = useMemo(() => clipSources(card), [card]);
  const stop = clip.stop;
  useEffect(() => stop, [stop]);

  const playOf = (which: "mic" | "room") => {
    const s = sources[which];
    if (!s) return;
    if (clip.playing === which) { clip.stop(); return; }
    setHeard(true);
    void clip.play({ recordingId: card.recordingId, track: s.track, fromS: s.fromS, toS: s.toS, aroundS: around ? 2 : 0, key: which });
  };
  const playButton = (which: "mic" | "room", label: string) => {
    const on = clip.playing === which;
    return (
      <Button variant={which === "mic" || !sources.mic ? "default" : "outline"} onClick={() => playOf(which)} aria-pressed={on}>
        {on && clip.status === "loading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : on ? <Square className="mr-2 h-4 w-4" aria-hidden /> : <Play className="mr-2 h-4 w-4" aria-hidden />}
        {on ? "Stop" : label}
      </Button>
    );
  };
  const give = (kind: GoldKind, studentId: string | null = null, among: string[] = []) => onAnswer({ kind, studentId, among });
  const can = heard && !busy;
  const nothingToPlay = !sources.mic && !sources.room;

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
          <Button size="sm" variant="ghost" aria-pressed={around} onClick={() => setAround((v) => !v)}>
            {around ? "With 2 seconds around it: on" : "With 2 seconds around it: off"}
          </Button>
        </div>
        {nothingToPlay ? <p className="text-hec-small text-hec-ink">Nothing can be played for this turn, so it cannot be answered here.</p>
          : !sources.mic ? <p className="text-hec-small text-hec-ink-soft">Only the room can be played for this turn. Answer for the voice that leads at {micWords(card.mic)} as well as you can tell.</p>
          : <p className="text-hec-small text-hec-ink-soft">Answer for the voice that leads at this microphone. The room is there to help you place it.</p>}
        {clip.error ? <p role="alert" className="text-hec-small text-hec-danger">{clip.error}</p> : null}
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
        {!heard && !nothingToPlay ? <p className="text-hec-small text-hec-ink-soft">Listen first: the answers switch on once you have played it.</p> : null}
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
