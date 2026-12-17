/**
 * The review quiz for children who cannot read or write yet (owner's research review, 11 Dec 2026: quiz levels 0 and
 * 1 listen, point, match and trace; nothing is written from memory). One question of the five floor kinds:
 *
 *   listen  a speaker button says the word; the child taps its photo (or, for children starting to read, the word)
 *   match   photos in a row; the child taps a word (it is said aloud), then the photo it belongs to
 *   trace   the word in pale letters; the child draws over it with a finger
 *   copy    the word and a box to type it in, with the model still in view
 *   say     the adult asks the question; the child answers aloud; the adult taps "said it"
 *
 * The device says every word with the browser's own voice (nothing is recorded). The photos are the real ones the
 * games use (lessonQuizPictures.ts); a word with none shows as a word, never as a wrong picture. The database marks.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Eraser, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSpeech } from "@/components/lessonDecks/speech";
import { DONE, matchPieces, placeMatch, type QuizAnswer, type QuizQuestion } from "@/lib/lessonQuiz";
import { quizPicture } from "@/lib/lessonQuizPictures";

/** How much a finger must draw before a word counts as traced (points across the pad). */
const TRACE_POINTS = 12;

function SayButton({ text, label }: { text: string; label: string }) {
  const { speak, supported } = useSpeech();
  if (!supported) return null;
  return (
    <Button type="button" variant="outline" className="min-h-14 gap-2 text-hec-h3" onClick={() => speak(text)} aria-label={label}>
      <Volume2 aria-hidden="true" className="h-6 w-6" /> Listen / Nghe
    </Button>
  );
}

function Photo({ word, className }: { word: string; className?: string }) {
  const src = quizPicture(word);
  if (!src) return <span className={cn("flex items-center justify-center text-hec-h2 font-medium text-hec-ink", className)}>{word}</span>;
  return <img src={src} alt="" width={320} height={240} className={cn("rounded-hec-md object-contain", className)} />;
}

export default function QuizFloorQuestion({ q, answer, picked, onAnswer, onPicked }: {
  q: QuizQuestion;
  answer: QuizAnswer | undefined;
  /** match only: the option under each picture (-1 for none) */
  picked: number[];
  onAnswer: (a: QuizAnswer) => void;
  onPicked: (next: number[]) => void;
}) {
  const { speak } = useSpeech();
  const [hand, setHand] = useState<number | null>(null);
  useEffect(() => setHand(null), [q.id]);

  if (q.kind === "listen") {
    const words = q.show === "word";
    const sentences = words && (q.options ?? []).some((o) => o.trim().includes(" "));
    return (
      <div className="space-y-4" data-testid="quiz-listen">
        <SayButton text={q.heard ?? ""} label={sentences || (q.heard ?? "").trim().includes(" ") ? "Listen" : "Listen to the word"} />
        <div className={cn("grid gap-3", words ? "grid-cols-1" : "grid-cols-3")}>
          {(q.options ?? []).map((o) => {
            const on = answer === o;
            return (
              <button key={o} type="button" aria-pressed={on} aria-label={words ? o : `Picture: ${o}`} onClick={() => onAnswer(o)}
                className={cn("flex min-h-14 items-center rounded-hec-md border-4 transition-colors",
                  sentences ? "justify-start px-4 py-3 text-left" : "justify-center p-2",
                  on ? "border-hec-ink bg-hec-sunken" : "border-hec-line bg-hec-surface hover:border-hec-line-strong")}>
                {words ? <span className={cn("font-medium text-hec-ink", sentences ? "text-hec-h3" : "text-hec-h2")}>{o}</span>
                  : <Photo word={o} className="h-24 w-full sm:h-32" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (q.kind === "match") {
    const pictures = q.pictures ?? [];
    const put = (picture: number, option: number) => {
      const next = placeMatch(picked, pictures.length, picture, option);
      onPicked(next);
      onAnswer(matchPieces(q, next));
      setHand(null);
    };
    return (
      <div className="space-y-4" data-testid="quiz-match">
        <div className="grid grid-cols-3 gap-3">
          {pictures.map((w, i) => {
            const under = (q.options ?? [])[picked[i] ?? -1];
            return (
              <button key={w} type="button" aria-label={`Picture ${i + 1}${under ? `: ${under}` : ""}`}
                onClick={() => (hand !== null ? put(i, hand) : under ? put(i, picked[i]) : undefined)}
                className={cn("flex flex-col items-center gap-2 rounded-hec-md border-4 p-2",
                  hand !== null ? "border-hec-line-strong bg-hec-surface" : "border-hec-line bg-hec-surface")}>
                <Photo word={w} className="h-24 w-full sm:h-32" />
                <span className={cn("flex min-h-10 w-full items-center justify-center rounded-hec-sm border-2 border-dashed px-2 text-hec-h3",
                  under ? "border-hec-ink font-medium text-hec-ink" : "border-hec-line-strong text-hec-ink-soft")}>{under ?? "?"}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Words">
          {(q.options ?? []).map((o, k) => {
            const used = picked.includes(k);
            return (
              <button key={o} type="button" aria-pressed={hand === k} disabled={used}
                onClick={() => { speak(o); setHand(hand === k ? null : k); }}
                className={cn("min-h-12 rounded-hec-md border-2 px-4 text-hec-h3",
                  used ? "border-hec-line bg-hec-sunken text-hec-ink-soft opacity-40"
                    : hand === k ? "border-hec-ink bg-hec-sunken font-medium text-hec-ink" : "border-hec-line bg-hec-surface text-hec-ink hover:border-hec-line-strong")}>
                {o}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (q.kind === "trace") {
    return (
      <div className="space-y-3" data-testid="quiz-trace">
        <SayButton text={q.word ?? ""} label="Listen to the word" />
        <TracePad word={q.word ?? ""} done={answer === DONE} onDone={(d) => onAnswer(d ? DONE : "")} />
      </div>
    );
  }

  if (q.kind === "copy") {
    return (
      <div className="space-y-3" data-testid="quiz-copy">
        <SayButton text={q.word ?? ""} label="Listen to the word" />
        <div className="flex items-center gap-4">
          {quizPicture(q.word) && <Photo word={q.word ?? ""} className="h-24 w-24" />}
          <p className="text-5xl font-medium tracking-widest text-hec-ink" aria-label="The word to copy">{q.word}</p>
        </div>
        <Input value={typeof answer === "string" ? answer : ""} onChange={(e) => onAnswer(e.target.value)}
          placeholder="Copy the word / Chép lại từ" className="h-16 text-3xl tracking-widest"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Copy the word here" />
      </div>
    );
  }

  // say
  return (
    <div className="space-y-4" data-testid="quiz-say">
      <SayButton text={q.prompt} label="Listen to the question" />
      {q.picture && quizPicture(q.picture) && <Photo word={q.picture} className="mx-auto h-40 w-auto max-w-full sm:h-52" />}
      <Button type="button" variant={answer === DONE ? "default" : "outline"} className="min-h-14 w-full gap-2 text-hec-h3"
        aria-pressed={answer === DONE} onClick={() => onAnswer(answer === DONE ? "" : DONE)}>
        {answer === DONE && <Check aria-hidden="true" className="h-6 w-6" />} My child said it / Con đã trả lời
      </Button>
    </div>
  );
}

/** The word in pale letters with a pad over it: the child draws with a finger or the mouse. */
function TracePad({ word, done, onDone }: { word: string; done: boolean; onDone: (done: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const points = useRef(0);

  const clear = () => {
    const c = ref.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    points.current = 0;
    onDone(false);
  };
  // A new word starts with a clean pad.
  useEffect(() => {
    const c = ref.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    points.current = 0;
  }, [word]);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawing.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const g = e.currentTarget.getContext("2d");
    if (!g) return;
    const p = at(e);
    g.lineWidth = 10; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#1f2937";
    g.beginPath(); g.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const g = e.currentTarget.getContext("2d");
    if (!g) return;
    const p = at(e);
    g.lineTo(p.x, p.y); g.stroke();
    points.current += 1;
    if (points.current === TRACE_POINTS) onDone(true);
  };
  const up = () => { drawing.current = false; };

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-hec-md border-2 border-dashed border-hec-line-strong bg-hec-surface">
        <p aria-hidden="true" className="pointer-events-none select-none py-6 text-center font-medium tracking-widest text-hec-ink opacity-20"
          style={{ fontSize: `clamp(3rem, ${Math.max(8, Math.min(22, 110 / Math.max(3, word.length)))}vw, 9rem)`, lineHeight: 1.1 }}>
          {word}
        </p>
        <canvas ref={ref} width={900} height={360} aria-label={`Trace the word ${word}`} data-testid="trace-pad"
          className="absolute inset-0 h-full w-full touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="quiet" size="sm" onClick={clear}><Eraser aria-hidden="true" className="mr-1 h-4 w-4" /> Start again / Làm lại</Button>
        {done && <span className="flex items-center gap-1 text-hec-small font-medium text-hec-ink"><Check aria-hidden="true" className="h-4 w-4" /> Traced / Đã tô</span>}
      </div>
    </div>
  );
}
