/**
 * The end of a speaking game, as a Remotion composition: Pip hops in, the score counts up, a star lands for
 * each third of the tasks said right, and the coins won rain past. Three seconds, every move drawn from
 * `useCurrentFrame()` (springs for what lands, an eased count for the number), so the same scene can be played in
 * the page (WinPlayer) or rendered to a video in Remotion Studio.
 *
 * Remotion is used under its Free Licence (HEC is one person; see leaderboard/remotion/BoardPlayer.tsx for the
 * rule and when it changes). Colours are the page's own tokens: the Player draws ordinary DOM inside the stage.
 */
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { seeded } from "@/lib/speakGames/ladder";

export const WIN_FPS = 30;
export const WIN_FRAMES = 96;
export const WIN_W = 800;
export const WIN_H = 450;

export interface WinSceneProps extends Record<string, unknown> {
  score: number;
  rights: number;
  tasks: number;
  coins: number;
  /** "Score" in the reader's words */
  label: string;
  /** "8 of 10 said right" */
  line: string;
}

function Star({ on, at }: { on: boolean; at: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 160, mass: 0.7 } });
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" style={{ transform: `scale(${s}) rotate(${(1 - s) * -40}deg)` }}>
      <path
        d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"
        className={on ? "fill-hec-brass stroke-hec-brass" : "fill-transparent stroke-hec-line-strong"} strokeWidth="1.5" strokeLinejoin="round"
      />
    </svg>
  );
}

export function WinScene({ score, rights, tasks, coins, label, line }: WinSceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pip = spring({ frame: frame - 2, fps, config: { damping: 11, stiffness: 140 } });
  const hop = Math.abs(Math.sin(Math.max(0, frame - 24) / 7)) * interpolate(frame, [24, 70], [26, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const counted = Math.round(score * interpolate(frame, [10, 58], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) }));
  const land = spring({ frame: frame - 58, fps, config: { damping: 8, stiffness: 200, mass: 0.6 } });
  const lineIn = spring({ frame: frame - 44, fps, config: { damping: 200 } });
  const share = tasks > 0 ? rights / tasks : 0;
  const stars = share >= 0.85 ? 3 : share >= 0.6 ? 2 : share > 0 ? 1 : 0;
  const rnd = seeded(score + rights * 31 + 7);
  const rain = Array.from({ length: Math.min(18, Math.ceil(coins / 10)) }, (_, i) => ({ x: 40 + rnd() * (WIN_W - 80), at: 30 + rnd() * 34, size: 14 + rnd() * 12, i }));

  return (
    <AbsoluteFill className="overflow-hidden rounded-hec-lg bg-hec-surface font-sans text-hec-ink">
      {rain.map((c) => {
        const t = interpolate(frame, [c.at, c.at + 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span
            key={c.i}
            className="absolute rounded-full border-2 border-hec-brass bg-hec-brass-fill"
            style={{ left: c.x, top: -30, width: c.size, height: c.size, opacity: t <= 0 || t >= 1 ? 0 : 0.85, transform: `translateY(${t * t * (WIN_H + 60)}px)` }}
          />
        );
      })}
      <AbsoluteFill className="flex-row items-center justify-center gap-10 px-12">
        <Img
          src="/mascot/pip-celebrating.svg" alt="" width={190} height={190}
          style={{ transform: `translateY(${(1 - pip) * 260 - hop}px)`, opacity: Math.min(1, pip * 1.5) }}
        />
        <div className="flex flex-col items-center gap-2">
          <div className="flex gap-2">
            {[1, 2, 3].map((n) => <Star key={n} on={n <= stars} at={50 + n * 7} />)}
          </div>
          <p className="text-[22px] font-medium uppercase tracking-[0.2em] text-hec-ink-soft">{label}</p>
          <p className="font-display text-[104px] font-semibold leading-none tabular-nums text-hec-brass" style={{ transform: `scale(${1 + (land > 0 ? (1 - land) * 0.12 : 0)})` }}>
            {counted}
          </p>
          <p className="text-[26px] text-hec-ink" style={{ opacity: lineIn, transform: `translateY(${(1 - lineIn) * 12}px)` }}>{line}</p>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
