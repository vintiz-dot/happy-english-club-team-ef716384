/**
 * Spinner — pick one name, visibly at random.
 *
 * The visible randomness is the feature. A teacher choosing "fairly" in
 * their head is not seen to be fair; a wheel is. So the landing position
 * is genuinely random and the winner is read off where the pointer
 * actually stopped, never decided first and animated to.
 *
 * Real names (owner, 10 Dec 2026): opened during a lesson, the wheel holds the children marked present in that
 * lesson (everyone enrolled until the register is marked, and it says so). A wedge shows the child's class
 * nickname or bracketed nickname; the child picked is announced by the full official name. Any class, or the
 * teacher's own typed list, from the menu above the wheel. See useSpinnerClass.ts and spinnerNames.ts.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Disc3, Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { useIvory } from "@/hooks/useIvory";
import {
  ActionButton,
  QuietButton,
  Stage,
  ToolCard,
} from "./studio/StudioKit";
import {
  TONE_VAR,
  type StudioTone,
} from "./studio/tokens";
import { ClassScreen, ClassScreenButton } from "./studio/ClassScreen";
import { CLASS_SCREEN_ACTION } from "./studio/tokens";
import { useViewport } from "./studio/useViewport";
import { playChime, playClick } from "./audio";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { onTheWheel, sourceLine } from "./spinnerNames";
import { useSpinnerClasses, useSpinnerLesson, useSpinnerPool } from "./useSpinnerClass";

const STORAGE_KEY = "classroom-wheel-entries";
const SLICE_TONES: StudioTone[] = ["sage", "clay", "sky", "butter", "lilac", "rose"];

function parseEntries(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
}

/** Wedge path for slice `i` of `n`, on a unit circle of radius `r`. */
function wedge(cx: number, cy: number, r: number, from: number, to: number) {
  const a0 = (from - 90) * (Math.PI / 180);
  const a1 = (to - 90) * (Math.PI / 180);
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = to - from > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

function Wheel({
  entries,
  angle,
  size,
}: {
  entries: string[];
  angle: number;
  size: number;
}) {
  const r = size / 2;
  const slice = entries.length > 0 ? 360 / entries.length : 360;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      {/* pointer — sits above the wheel at 12 o'clock */}
      <svg
        className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1"
        width={size * 0.1}
        height={size * 0.1}
        viewBox="0 0 20 20"
        aria-hidden
      >
        <path
          d="M10 18 L2 2 Q10 6 18 2 Z"
          style={{ fill: "hsl(var(--studio-ink))" }}
        />
      </svg>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        style={{ transform: `rotate(${angle}deg)` }}
        aria-hidden
      >
        <circle
          cx={r}
          cy={r}
          r={r - 1}
          style={{ fill: "hsl(var(--studio-stage))", stroke: "hsl(var(--studio-line))" }}
          strokeWidth="2"
        />
        {entries.map((entry, i) => {
          const tone = SLICE_TONES[i % SLICE_TONES.length];
          const from = i * slice;
          const mid = from + slice / 2;
          const textR = r * 0.62;
          const a = (mid - 90) * (Math.PI / 180);
          return (
            <g key={`${entry}-${i}`}>
              <path
                d={wedge(r, r, r - 3, from, from + slice)}
                style={{ fill: TONE_VAR[tone].fill, stroke: "hsl(var(--studio-card))" }}
                strokeWidth="1.5"
              />
              <text
                x={r + textR * Math.cos(a)}
                y={r + textR * Math.sin(a)}
                transform={`rotate(${mid} ${r + textR * Math.cos(a)} ${r + textR * Math.sin(a)})`}
                textAnchor="middle"
                dominantBaseline="middle"
                style={{
                  fill: TONE_VAR[tone].ink,
                  fontSize: Math.max(9, Math.min(size * 0.055, (size * 1.6) / entries.length)),
                  fontWeight: 700,
                }}
              >
                {entry.length > 12 ? `${entry.slice(0, 11)}…` : entry}
              </text>
            </g>
          );
        })}
        <circle
          cx={r}
          cy={r}
          r={size * 0.08}
          style={{ fill: "hsl(var(--studio-card))", stroke: "hsl(var(--studio-line))" }}
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

/** One wedge: what it shows, and the name said when it is picked. */
interface WheelItem {
  key: string;
  label: string;
  name: string;
}

/** "auto" = the lesson the Spinner opened on; "own" = the typed list; else a class id. */
type Choice = "auto" | "own" | string;

export function WheelSpinner() {
  const [raw, setRaw] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem(STORAGE_KEY) ?? "Maya, Sam, Ari, Noor, Quinn, Jude";
  });
  const [choice, setChoice] = useState<Choice>("auto");
  const [takenOff, setTakenOff] = useState<Set<string>>(() => new Set());
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [projecting, setProjecting] = useState(false);
  const viewport = useViewport();
  const frameRef = useRef<number | null>(null);
  const ivory = useIvory();

  // Real names (owner, 10 Dec 2026): the lesson in progress, else today's lesson, else a class the teacher picks.
  const { lesson, ready: lessonReady } = useSpinnerLesson();
  const classes = useSpinnerClasses();
  const resolved: Choice = choice === "auto" ? (lesson ? lesson.classId : lessonReady ? "own" : "auto") : choice;
  const classId = resolved !== "own" && resolved !== "auto" ? resolved : null;
  const onLesson = !!lesson && classId === lesson.classId;
  const live = onLesson && lesson!.live;
  const pool = useSpinnerPool(classId, onLesson ? lesson!.sessionId : null, live);

  const ownEntries = useMemo(() => parseEntries(raw), [raw]);
  const items: WheelItem[] = useMemo(() => {
    if (resolved === "own") return ownEntries.map((n, i) => ({ key: `own-${i}-${n}`, label: n, name: n }));
    return onTheWheel(pool.data?.students ?? [], takenOff)
      .slice(0, 50)
      .map((s) => ({ key: s.id, label: s.label, name: s.name }));
  }, [resolved, ownEntries, pool.data, takenOff]);
  const labels = useMemo(() => items.map((i) => i.label), [items]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, raw);
  }, [raw]);

  // A different class is a fresh wheel: nobody taken off, nobody picked.
  useEffect(() => {
    setTakenOff(new Set());
    setWinner(null);
  }, [classId]);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const spin = () => {
    if (items.length < 2 || spinning) return;
    setWinner(null);
    setSpinning(true);

    // The wheel as it was when the spin began: a register read landing mid-spin must not change the answer.
    const spun = items;
    const sliceAngle = 360 / spun.length;
    const finalAngle = angle + (6 + Math.random() * 2) * 360 + Math.random() * 360;
    const startAngle = angle;
    const delta = finalAngle - startAngle;
    const started = performance.now();
    const duration = 4200;
    let slicesPassed = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      const current = startAngle + delta * eased;
      setAngle(current);

      const passed = Math.floor((current - startAngle) / sliceAngle);
      if (passed > slicesPassed) {
        if (t > 0.55 && passed - slicesPassed < 4) playClick();
        slicesPassed = passed;
      }

      if (t >= 1) {
        setSpinning(false);
        // The pointer is fixed at 12 o'clock; the wheel rotated `current`
        // degrees clockwise, so the pointer now sits over this angle on
        // the wheel's own scale.
        const pointerOnWheel = (((360 - (current % 360)) % 360) + 360) % 360;
        setWinner(spun[Math.floor(pointerOnWheel / sliceAngle) % spun.length]);
        playChime();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
  };

  const removeWinner = () => {
    if (!winner) return;
    if (resolved === "own") {
      setRaw(ownEntries.filter((e) => e !== winner.name).join(", "));
    } else {
      setTakenOff((prev) => new Set(prev).add(winner.key));
    }
    setWinner(null);
  };

  const toggleChild = (id: string) => {
    setWinner(null);
    setTakenOff((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const classOptions = classes.data ?? [];
  const selectValue = resolved === "auto" ? "" : resolved;
  const fullList = pool.data?.students ?? [];
  const stageMessage =
    resolved === "auto"
      ? "Looking for your lesson…"
      : resolved === "own"
        ? "Add at least two names below."
        : pool.isError
          ? "Could not read this class's names. Pick the class again, or use your own list."
          : pool.isPending
            ? "Reading who is here…"
            : fullList.length === 0
              ? "Nobody is enrolled in this class yet."
              : "Fewer than two children left on the wheel. Put some back below.";

  const smallText = ivory ? "text-hec-small text-hec-ink-soft" : "text-xs text-ink-faint";
  const linkBtn = ivory
    ? "inline-flex min-h-hec-target items-center self-start rounded-hec-sm px-1 text-hec-small font-medium tabular-nums text-hec-brass underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
    : "studio-focus self-start rounded-full px-1 text-xs font-semibold text-ink-faint underline-offset-4 hover:text-ink hover:underline";

  return (
    <>
      <ToolCard
        icon={Disc3}
        tone="lilac"
        title="Spinner"
        description="One name, chosen where everyone can see it happen."
        action={<ClassScreenButton onClick={() => setProjecting(true)} />}
      >
        <div className="mb-3">
          <Select
            value={selectValue}
            onValueChange={(v) => setChoice(v)}
          >
            <SelectTrigger aria-label="Whose names">
              <SelectValue placeholder="Looking for your lesson…" />
            </SelectTrigger>
            <SelectContent>
              {lesson && !classOptions.some((c) => c.id === lesson.classId) && (
                <SelectItem value={lesson.classId}>{lesson.className}</SelectItem>
              )}
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {lesson?.classId === c.id ? `${c.name} (${lesson.live ? "now" : "today"})` : c.name}
                </SelectItem>
              ))}
              <SelectItem value="own">My own list</SelectItem>
            </SelectContent>
          </Select>
          {classId && pool.data && fullList.length > 0 && (
            <p className={`mt-2 ${smallText}`} aria-live="polite">
              {sourceLine(pool.data.from, live, fullList.length)}
            </p>
          )}
        </div>

        <Stage className="mb-4 min-h-[240px] py-4">
          {items.length < 2 ? (
            <p className={ivory ? "px-6 text-center text-hec-small text-hec-ink-soft" : "px-6 text-center text-sm text-ink-faint"}>
              {stageMessage}
            </p>
          ) : (
            <Wheel entries={labels} angle={angle} size={210} />
          )}
        </Stage>

        {winner && !spinning && (
          <div className={ivory ? "mb-3 flex items-start justify-between gap-2 rounded-hec-md bg-hec-action px-4 py-3 text-hec-on-action animate-in fade-in slide-in-from-bottom-2 duration-hec-2" : "studio-pop mb-3 flex items-center justify-between gap-2 rounded-2xl bg-[hsl(var(--studio-ink))] px-4 py-2.5 text-[hsl(var(--studio-card))]"}>
            <span className={ivory ? "min-w-0 flex-1" : "truncate"}>
              <span className={ivory ? "text-hec-caption font-medium uppercase tracking-wider text-hec-on-action/80" : "text-[0.6875rem] font-bold uppercase tracking-widest opacity-60"}>
                Picked
              </span>
              {/* The picked child's whole official name: it wraps, never cut. */}
              <span className={ivory ? "block whitespace-normal break-words hyphens-none text-balance font-display text-hec-h2 font-medium text-hec-on-action" : "studio-title block truncate text-xl text-[hsl(var(--studio-card))]"}>
                {winner.name}
              </span>
            </span>
            <button
              type="button"
              onClick={removeWinner}
              aria-label={`Take ${winner.name} off the wheel`}
              className={
                ivory
                  ? // On the ink panel the ring is drawn in the panel's own text colour (brass is under 3:1 there).
                    "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-hec-md text-hec-on-action/80 transition-colors duration-hec-1 ease-hec hover:bg-hec-on-action/10 hover:text-hec-on-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                  : "studio-focus shrink-0 rounded-full p-2 opacity-70 transition-opacity hover:opacity-100"
              }
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}

        <ActionButton onClick={spin} disabled={spinning || items.length < 2}>
          {spinning ? "Spinning…" : "Spin"}
        </ActionButton>

        {(resolved === "own" || fullList.length > 0) && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className={`mt-3 ${linkBtn}`}
          >
            {editing
              ? "Hide the list"
              : resolved === "own"
                ? `Edit names (${items.length})`
                : `Who is on the wheel (${items.length} of ${fullList.length})`}
          </button>
        )}
        {editing && resolved === "own" && (
          <Textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={4}
            placeholder="One name per line, or separated by commas"
            className={ivory ? "mt-2 resize-none" : "mt-2 resize-none rounded-2xl border-studio bg-studio-stage text-sm text-ink focus-visible:ring-0 focus-visible:ring-offset-0"}
          />
        )}
        {editing && resolved !== "own" && fullList.length > 0 && (
          <div className="mt-2">
            <p className={`mb-2 ${smallText}`}>Tap a name to take the child off the wheel, or to put them back.</p>
            <ul className="flex flex-wrap gap-2">
              {fullList.map((s) => {
                const off = takenOff.has(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={!off}
                      onClick={() => toggleChild(s.id)}
                      className={
                        off
                          ? "inline-flex min-h-hec-target items-center rounded-full border border-dashed border-hec-line px-3 text-hec-small text-hec-ink-soft line-through focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                          : "inline-flex min-h-hec-target items-center rounded-full border border-hec-line bg-hec-raised px-3 text-hec-small font-medium text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                      }
                    >
                      {s.name}
                    </button>
                  </li>
                );
              })}
            </ul>
            {takenOff.size > 0 && (
              <button type="button" onClick={() => setTakenOff(new Set())} className={`mt-2 ${linkBtn}`}>
                Put everyone back
              </button>
            )}
          </div>
        )}
      </ToolCard>

      <ClassScreen open={projecting} onClose={() => setProjecting(false)} title="Spinner">
        <div className="flex flex-col items-center gap-8">
          <Wheel
            entries={labels}
            angle={angle}
            size={Math.max(240, Math.min(viewport.w * 0.6, viewport.h * 0.62))}
          />
          {winner && !spinning && (
            <p className={ivory ? "max-w-full whitespace-normal break-words hyphens-none text-balance text-center font-display text-[clamp(2rem,7vw,4.5rem)] font-medium leading-snug text-hec-ink animate-in fade-in slide-in-from-bottom-2 duration-hec-2" : "studio-pop studio-title text-[clamp(2rem,7vw,4.5rem)] leading-none"}>
              {winner.name}
            </p>
          )}
          <div className={ivory ? "flex flex-wrap justify-center gap-3" : "flex gap-3"}>
            <ActionButton
              onClick={spin}
              disabled={spinning || items.length < 2}
              className={CLASS_SCREEN_ACTION}
            >
              {spinning ? "Spinning…" : "Spin"}
            </ActionButton>
            {winner && !spinning && (
              <QuietButton size="lg" onClick={removeWinner}>
                <Trash2 className="h-4 w-4" aria-hidden /> Remove
              </QuietButton>
            )}
          </div>
        </div>
      </ClassScreen>
    </>
  );
}
