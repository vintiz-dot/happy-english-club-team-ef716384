/**
 * CatTestRunner — the child's side of the adaptive Defend My Level test (owner, 5 Dec 2026).
 *
 * One question at a time. The child picks an answer and presses Next; the
 * server (cefr-defense answer_item) marks it, re-estimates and sends the next
 * question, or the writing tasks once it knows the level. There is no going
 * back and no right/wrong shown: that is how an adaptive test works, and the
 * child never sees an estimate (only their teacher's approved level, later).
 *
 * Listening questions play a pre-generated MP3 audio file (`audio_url`) so
 * every browser and device hears the exact same voices, at most twice; if an
 * item has no generated audio yet, it falls back to the device voice. The
 * writing is kept on this device until it is sent, like the staged test's
 * answers.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Loader2, PenLine, Volume2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/aurelia";
import { useSpeech } from "@/components/lessonDecks/speech";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { fill } from "@/lib/copy/student";
import { studentDefendCopy, type StudentDefendKey } from "@/lib/copy/studentDefend";

export interface CatChildItem {
  id: string;
  skill: string;
  passage: string | null;
  audio_script: string | null;
  audio_url?: string | null;
  prompt: string;
  options: string[];
}

export interface CatChildTest {
  id: string;
  status: string;
  engine: "cat";
  answered: number;
  phase: "mcq" | "writing" | "done";
  active_item: CatChildItem | null;
  writing_tasks: Array<{ id: string; prompt: string; expected_words: number | null }>;
}

const MAX_PLAYS = 2;

/** A listening script as lines by speaker: "Tom: ... Anna: ..." (one voice each), else one narrator. */
export function scriptLines(script: string): { speaker: string; text: string }[] {
  const parts = script.split(/\n+|(?=\b[A-Z][a-zA-Z]{1,15}:\s)/).map((p) => p.trim()).filter(Boolean);
  const lines = parts.map((p) => {
    const m = /^([A-Z][a-zA-Z]{1,15}):\s*(.+)$/s.exec(p);
    return m ? { speaker: m[1], text: m[2] } : { speaker: "Narrator", text: p };
  });
  return lines.length ? lines : [{ speaker: "Narrator", text: script }];
}

const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function CatTestRunner({
  test,
  viBeneath,
  invoke,
  onTest,
  onFailed,
  onSent,
  onWritingWords,
}: {
  test: CatChildTest;
  viBeneath: boolean;
  invoke: (body: Record<string, unknown>) => Promise<any>;
  /** The test as the server answered it: the page puts it in its cache (no full reload between questions). */
  onTest: (test: any) => void;
  onFailed: (k: StudentDefendKey) => (e: unknown) => void;
  onSent: () => void;
  onWritingWords?: (words: number) => void;
}) {
  const motionLevel = useMotionLevel();
  const speech = useSpeech();
  const item = test.active_item;
  const [choice, setChoice] = useState<number | null>(null);
  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const draftKey = `hec-defend-writing:${test.id}`;
  const [writing, setWriting] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(draftKey) ?? "{}") ?? {}; } catch { return {}; }
  });

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlaying(false);
    speech.stop();
  };

  // A new question starts clean.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the question changes
  useEffect(() => { setChoice(null); setPlays(0); setAudioError(false); stopAudio(); }, [item?.id]);
  useEffect(() => () => stopAudio(), []);
  useEffect(() => {
    if (!Object.keys(writing).length) return;
    try { localStorage.setItem(draftKey, JSON.stringify(writing)); } catch { /* storage off */ }
  }, [draftKey, writing]);

  useEffect(() => {
    if (!onWritingWords || test.phase !== "writing") return;
    const total = test.writing_tasks.reduce((sum, w) => sum + countWords(String(writing[w.id] ?? "")), 0);
    onWritingWords(total);
  }, [writing, test.phase, test.writing_tasks, onWritingWords]);

  const en = (k: StudentDefendKey, vars?: Record<string, string | number>) => fill(studentDefendCopy[k].en, vars);
  const vi = (k: StudentDefendKey, vars?: Record<string, string | number>) =>
    viBeneath ? <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">{fill(studentDefendCopy[k].vi, vars)}</span> : null;

  const answer = useMutation({
    mutationFn: () => invoke({ action: "answer_item", test_id: test.id, item_id: item!.id, answer: choice }),
    onSuccess: (d) => { if (d?.test) onTest(d.test); },
    onError: onFailed("defend.cat.answerFailed"),
  });

  const missing = test.writing_tasks.filter((w) => !String(writing[w.id] ?? "").trim()).length;
  const send = useMutation({
    mutationFn: async () => {
      if (missing) throw Object.assign(new Error(`Please answer everything — ${missing} left`), { missing });
      return invoke({
        action: "submit_writing",
        test_id: test.id,
        answers: test.writing_tasks.map((w) => ({ item_id: w.id, answer: writing[w.id] ?? "" })),
      });
    },
    onSuccess: (d) => {
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      if (d?.test) onTest(d.test);
      onSent();
    },
    onError: onFailed("defend.toast.sendFailed"),
  });

  const isListening = item?.skill === "listening" && (!!item.audio_url || !!item.audio_script);
  const hasRecordedAudio = !!item?.audio_url;
  const canPlay = hasRecordedAudio || speech.supported;
  const lines = useMemo(() => (isListening && !hasRecordedAudio && item?.audio_script ? scriptLines(item.audio_script) : []), [isListening, hasRecordedAudio, item]);
  const play = async () => {
    if (!canPlay || playing || plays >= MAX_PLAYS) return;
    if (hasRecordedAudio && item?.audio_url) {
      setAudioError(false);
      stopAudio();
      const audio = new Audio(item.audio_url);
      audioRef.current = audio;
      audio.onended = () => { setPlaying(false); audioRef.current = null; };
      audio.onerror = () => { setPlaying(false); setAudioError(true); audioRef.current = null; };
      setPlaying(true);
      try {
        await audio.play();
        setPlays((p) => p + 1);
      } catch {
        setPlaying(false);
        setAudioError(true);
        audioRef.current = null;
      }
      return;
    }
    speech.speakScript(lines);
    setPlays((p) => p + 1);
  };
  const mustListen = isListening && canPlay && plays === 0;

  if (test.phase === "writing") {
    return (
      <Surface padding="md" className="space-y-5">
        <div className="space-y-2">
          <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
            {en("defend.cat.writingTitle")}
            {vi("defend.cat.writingTitle")}
          </h2>
          <p className="text-hec-small text-hec-ink-soft">{en("defend.cat.writingHow")}{vi("defend.cat.writingHow")}</p>
        </div>
        {test.writing_tasks.map((w, i) => {
          const n = countWords(String(writing[w.id] ?? ""));
          return (
            <div key={w.id} className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3 sm:p-4">
              <p className="flex items-center gap-1.5 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                <PenLine className="h-3 w-3" aria-hidden />
                <span>{en("defend.writing", { n: i + 1 })}</span>
              </p>
              <p className="text-hec-body font-medium text-hec-ink">{w.prompt}</p>
              <Textarea
                aria-label={en("defend.writing", { n: i + 1 })}
                placeholder={en("defend.writePlaceholder")}
                value={String(writing[w.id] ?? "")}
                onChange={(e) => setWriting((a) => ({ ...a, [w.id]: e.target.value }))}
                className="min-h-[140px]"
              />
              <p className="text-hec-caption tabular-nums text-hec-ink-soft">
                {en("defend.cat.words", { n })}
                {w.expected_words ? ` · ${en("defend.cat.wordsTarget", { n: w.expected_words })}` : ""}
              </p>
            </div>
          );
        })}
        <div className="flex justify-end">
          <Button className="min-h-hec-target" disabled={send.isPending || missing > 0} onClick={() => send.mutate()}>
            {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {en("defend.finish")}
          </Button>
        </div>
      </Surface>
    );
  }

  if (!item) {
    // Between questions (or an answer that crossed another tap): the page reloads the test.
    return (
      <Surface padding="md" className="flex items-center gap-2 text-hec-body text-hec-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> …
      </Surface>
    );
  }

  return (
    <Surface padding="md" className="space-y-5">
      <div className="space-y-2">
        <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
          {en("defend.cat.question", { n: test.answered + 1 })}
          {vi("defend.cat.question", { n: test.answered + 1 })}
        </h2>
        <p className="text-hec-small text-hec-ink-soft">{en("defend.cat.howTo")}{vi("defend.cat.howTo")}</p>
      </div>

      <motion.div
        key={item.id}
        initial={motionLevel === "off" ? false : { opacity: 0, ...(motionLevel === "full" ? { y: 8 } : {}) }}
        animate={{ opacity: 1, y: 0 }}
        transition={motionLevel === "off" ? { duration: 0 } : { duration: dur.reveal, ease }}
        className="select-none space-y-3 rounded-hec-md border border-hec-line p-3 sm:p-4"
      >
        <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{item.skill}</p>
        {isListening && (
          <div className="space-y-1">
            {canPlay ? (
              <Button type="button" variant="outline" className="min-h-hec-target" onClick={() => { void play(); }} disabled={playing || plays >= MAX_PLAYS}>
                <Volume2 className="h-4 w-4" aria-hidden />
                {playing
                  ? en("defend.cat.playing")
                  : plays === 0
                    ? en("defend.cat.listen")
                    : plays < MAX_PLAYS
                      ? en("defend.cat.listenAgain", { n: MAX_PLAYS - plays })
                      : en("defend.cat.listenUsed")}
              </Button>
            ) : (
              <p className="text-hec-small text-hec-danger">{en("defend.cat.noSpeech")}{vi("defend.cat.noSpeech")}</p>
            )}
            {audioError ? <p className="text-hec-small text-hec-danger">{en("defend.cat.audioFailed")}{vi("defend.cat.audioFailed")}</p> : null}
            {mustListen ? <p className="text-hec-caption text-hec-ink-soft">{en("defend.cat.listenFirst")}{vi("defend.cat.listenFirst")}</p> : null}
          </div>
        )}
        {item.passage && <p className="whitespace-pre-line rounded-hec-sm bg-hec-sunken p-3 text-hec-body text-hec-ink">{item.passage}</p>}
        <p className="text-hec-body font-medium text-hec-ink">{item.prompt}</p>
        <RadioGroup
          value={choice === null ? undefined : String(choice)}
          onValueChange={(v) => setChoice(Number(v))}
          className="space-y-1.5"
          aria-label={item.prompt}
        >
          {item.options.map((opt, oi) => (
            <div key={oi} className="flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong px-3 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken">
              <RadioGroupItem value={String(oi)} id={`${item.id}-${oi}`} disabled={mustListen} />
              <Label htmlFor={`${item.id}-${oi}`} className="flex-1 cursor-pointer text-hec-body font-normal text-hec-ink">{opt}</Label>
            </div>
          ))}
        </RadioGroup>
      </motion.div>

      <div className="flex justify-end">
        <Button className="min-h-hec-target" disabled={choice === null || answer.isPending} onClick={() => answer.mutate()}>
          {answer.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {en("defend.cat.next")}
          {!answer.isPending ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
        </Button>
      </div>
    </Surface>
  );
}
