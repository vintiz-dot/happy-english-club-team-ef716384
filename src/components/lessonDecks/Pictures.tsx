// Pictures and illustrations on the lesson slides (fluency revamp, owner 9 Dec 2026):
// a word's picture on a vocabulary card, the "Words you need" strip on a talk slide,
// the picture-recall warm-up (pictures first, words on a tap), the "New partner!"
// card between fluency rounds, and the example talk the children hear before a round.
// Pictures are real photos from Wikimedia Commons, one chosen by eye per word (owner,
// 9 Dec 2026: "find real images"); see pictures.ts. Their credits are on
// /deck-photos/credits.html, linked under the photos. The diagrams are drawn here.
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Volume2 } from "lucide-react";
import { PHOTO_CREDITS, pictureFor, recallKey, type TalkStripItem } from "@/lib/lessonDecks/pictures";
import { ROTATE_SAY } from "@/lib/lessonDecks/lab";
import type { Audience } from "@/lib/lessonDecks/audience";

/**
 * A word's photo, or nothing when the word has none. Decorative: the word is always written next to it.
 * `where`: the unit the word is taught in (pictures.ts unitKey), so "watch" in a unit about looking is not a wristwatch.
 */
export function WordPicture({ word, where, size = 72, className = "" }: { word: string; where?: string | null; size?: number; className?: string }) {
  const src = pictureFor(word, where);
  if (!src) return null;
  return <Photo src={src} size={size} className={className} />;
}

function Photo({ src, size, className = "" }: { src: string; size: number; className?: string }) {
  return (
    <img src={src} alt="" aria-hidden width={size} height={size} loading="lazy" draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none rounded-xl bg-white object-cover shadow-sm ring-1 ring-black/10 ${className}`} />
  );
}

/** The small credit line under photos: the licences ask for it. */
export function PhotoCredit() {
  return (
    <a href={PHOTO_CREDITS} target="_blank" rel="noreferrer" className="text-xs text-hec-ink-soft underline-offset-2 hover:underline print:hidden">
      Photos: Wikimedia Commons (credits)
    </a>
  );
}

/** "Words you need": the pictures of the unit's words that a talk uses, each with its word. */
export function WordStrip({ items }: { items: { word: string; src: string }[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-end gap-3" aria-label="Words you need">
      {items.map((p) => (
        <figure key={p.word} className="flex w-28 flex-col items-center gap-1 rounded-2xl bg-white/80 p-2 shadow-sm ring-1 ring-hec-line dark:bg-hec-surface">
          <Photo src={p.src} size={88} />
          <figcaption className="text-center text-base font-medium leading-tight text-hec-ink">{p.word}</figcaption>
        </figure>
      ))}
      <PhotoCredit />
    </div>
  );
}

/**
 * OD1 60/45/30 s numbered 3–4 picture story strip (Phase 2 item 2.3):
 * guides young learners step-by-step (1 -> 2 -> 3 -> 4) across their timed retell.
 */
export function TalkPictureStrip({ items, speak }: { items: TalkStripItem[]; speak?: (t: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="space-y-2 rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30" aria-label="Talk picture strip">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-800 dark:text-amber-200">
        Talk strip · Point and talk ({items.map((x) => x.step).join(" → ")})
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {items.map((p, idx) => (
          <div key={p.word} className="flex items-center gap-2">
            <figure className="relative flex w-32 flex-col items-center gap-1.5 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-amber-200 dark:bg-hec-surface dark:ring-amber-800">
              <span className="absolute -left-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-white shadow">
                {p.step}
              </span>
              <Photo src={p.src} size={108} />
              <figcaption className="flex items-center gap-1 text-center text-base font-semibold leading-tight text-hec-ink">
                <span>{p.word}</span>
                {speak && (
                  <button
                    type="button"
                    onClick={() => speak(p.word)}
                    aria-label={`Hear ${p.word}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50 print:hidden"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </figcaption>
            </figure>
            {idx < items.length - 1 && (
              <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-amber-500" />
            )}
          </div>
        ))}
      </div>
      <PhotoCredit />
    </div>
  );
}

/**
 * Picture recall: the pictures show first; the class says the word (or a whole
 * sentence) before the teacher taps to show it. On paper the teacher's copy prints
 * the words, the student's copy a line to write on. `unit`: the unit the slide is in; each picture is the
 * photo of the word as the unit it comes from ("Unit 7", "This unit") teaches it.
 */
export function PictureRecall({ pictures, unit, audience, speak }: {
  pictures: { word: string; from?: string }[]; unit?: { curriculum: string; level: number; unit: number } | null; audience?: Audience; speak?: (t: string) => void;
}) {
  const [shown, setShown] = useState<Set<number>>(new Set());
  const all = shown.size === pictures.length;
  const toggle = (i: number) => setShown((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else { n.add(i); speak?.(pictures[i].word); } return n; });
  return (
    <div className="space-y-3">
      {!audience && (
        <button type="button" onClick={() => setShown(all ? new Set() : new Set(pictures.map((_, i) => i)))}
          className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-lg font-semibold text-white hover:bg-amber-600 print:hidden">
          {all ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}{all ? "Hide the words" : "Show all the words"}
        </button>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {pictures.map((p, i) => {
          const open = audience === "teacher" || shown.has(i);
          const Tag = audience ? "div" : "button";
          return (
            <Tag key={i} {...(audience ? {} : { type: "button" as const, onClick: () => toggle(i), "aria-label": open ? p.word : `Picture ${i + 1}: tap to show the word` })}
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-3 text-center dark:border-amber-800 dark:bg-amber-950/30">
              <WordPicture word={p.word} where={recallKey(unit, p.from)} size={150} />
              {open
                ? <span className="text-xl font-semibold text-hec-ink">{p.word}</span>
                : <span className="text-xl text-hec-ink-soft">{audience === "student" ? "________" : "?"}</span>}
              {p.from && <span className="text-xs uppercase tracking-widest text-hec-ink-soft">{p.from}</span>}
            </Tag>
          );
        })}
      </div>
      <PhotoCredit />
    </div>
  );
}

/** How the children move to a new partner: two facing lines, or an inside and outside circle. */
export function RotateDiagram({ how, className = "" }: { how: "lines" | "circle"; className?: string }) {
  const kid = (x: number, y: number, fill: string, k: string) => (
    <g key={k}>
      <circle cx={x} cy={y - 9} r={6} fill={fill} />
      <rect x={x - 7} y={y - 2} width={14} height={14} rx={5} fill={fill} />
    </g>
  );
  if (how === "circle") {
    const n = 8, cx = 90, cy = 70;
    return (
      <svg viewBox="0 0 180 140" role="img" aria-label="An inside circle and an outside circle face each other. The outside circle moves one place." className={className}>
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          return [kid(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, "#0ea5e9", `i${i}`), kid(cx + Math.cos(a) * 58, cy + Math.sin(a) * 52, "#f59e0b", `o${i}`)];
        })}
        <path d="M 150 30 A 70 62 0 0 1 162 78" fill="none" stroke="#e11d48" strokeWidth={4} markerEnd="url(#rot-arrow)" />
        <defs><marker id="rot-arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#e11d48" /></marker></defs>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 120" role="img" aria-label="Two lines face each other. Line B moves one step; the child at the end walks to the start." className={className}>
      <text x={4} y={30} fontSize={14} fontWeight={700} fill="#0369a1">A</text>
      <text x={4} y={96} fontSize={14} fontWeight={700} fill="#b45309">B</text>
      {[0, 1, 2, 3, 4].map((i) => kid(36 + i * 38, 30, "#0ea5e9", `a${i}`))}
      {[0, 1, 2, 3, 4].map((i) => kid(36 + i * 38, 92, "#f59e0b", `b${i}`))}
      <path d="M 40 70 L 196 70" fill="none" stroke="#e11d48" strokeWidth={4} markerEnd="url(#line-arrow)" />
      <path d="M 196 112 Q 116 128 40 112" fill="none" stroke="#e11d48" strokeWidth={2} strokeDasharray="5 4" markerEnd="url(#line-arrow)" />
      <defs><marker id="line-arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#e11d48" /></marker></defs>
    </svg>
  );
}


/** The big card between two rounds. */
export function NewPartnerCard({ how, afterBoth }: { how: "lines" | "circle"; afterBoth?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border-4 border-rose-300 bg-rose-50 p-4 dark:border-rose-700 dark:bg-rose-950/40" role="status">
      <RotateDiagram how={how} className="h-28 w-44 shrink-0" />
      <div>
        <p className="font-display text-4xl font-bold text-rose-700 dark:text-rose-200">New partner!</p>
        {afterBoth && <p className="text-lg font-semibold text-rose-700 dark:text-rose-200">When both partners have talked:</p>}
        <p className="text-xl text-hec-ink">{ROTATE_SAY[how].replace("New partner! ", "")}</p>
        <p className="text-lg text-hec-ink-soft">Same talk, new listener, a little less time.</p>
      </div>
    </div>
  );
}

/** An example of the talk, written out, with a Listen button: what a good round sounds like. */
export function ModelTalk({ model, speak }: { model: { title: string; text: string }; speak?: (t: string) => void }) {
  return (
    <div className="rounded-2xl border-2 border-sky-200 bg-sky-50 p-5 dark:border-sky-800 dark:bg-sky-950/40">
      <p className="mb-2 flex items-center gap-2 text-sm uppercase tracking-widest text-sky-800 dark:text-sky-200">
        {model.title}
        {speak && (
          <button type="button" onClick={() => speak(model.text)} className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1 text-sm font-semibold normal-case tracking-normal text-white hover:bg-sky-700 print:hidden">
            <Volume2 className="h-4 w-4" />Listen
          </button>
        )}
      </p>
      <p className="text-xl leading-relaxed text-hec-ink">{model.text}</p>
    </div>
  );
}
