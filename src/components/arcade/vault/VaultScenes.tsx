/**
 * Spell Vault's big moments as Remotion compositions (owner, 11 Dec 2026: "use remotion and Apple design skills and
 * more animations to make it captivating"). Three scenes, every move drawn from useCurrentFrame() so the same scene
 * plays in the page (VaultPlayer) or renders to a video in Remotion Studio:
 *
 *   IntroScene   a new word: the vault's dial spins, the word's empty tiles drop into place, the crew to start.
 *   OpenScene    the word found: the dial spins, the bolts pull back, the door swings open in a burst of gold and
 *                the letters fly out into a row; or, when the rows ran out, the door holds and the word appears.
 *   FinaleScene  the end: every word tried lands on the wall and the crews' gems count up.
 *
 * Springs land things (Apple's rule: a bounce only for a reward), eased counts for numbers. Remotion is used under
 * its Free Licence (HEC is one person; see leaderboard/remotion/BoardPlayer.tsx for the rule and when it changes).
 * The scenes make no sound and hold no rules: lib/arcade/spellVault.ts decides, these only show.
 */
import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const VAULT_FPS = 30;
export const VAULT_W = 1280;
export const VAULT_H = 720;
export const INTRO_FRAMES = 70;
export const OPEN_FRAMES = 110;
export const FINALE_FRAMES = 150;

const GOLD = "#ffd166";
const CYAN = "#5eeaff";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** A small seeded random, so a scene draws the same sparks every time it plays. */
function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The vault door: rings, a dial and twelve bolts. `open` 0..1 swings it on its hinge; `bolts` 0..1 pulls them in. */
function Door({ size, spin, open = 0, bolts = 0, glow = 0 }: { size: number; spin: number; open?: number; bolts?: number; glow?: number }) {
  const r = size / 2;
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", width: size, height: size, marginLeft: -r, marginTop: -r, perspective: 1600 }}>
      <div style={{ width: "100%", height: "100%", transformOrigin: "0% 50%", transform: `rotateY(${-open * 105}deg)`, transformStyle: "preserve-3d" }}>
        <svg viewBox="0 0 200 200" width={size} height={size} style={{ overflow: "visible", filter: `drop-shadow(0 0 ${12 + glow * 40}px rgba(255,209,102,${0.25 + glow * 0.6}))` }}>
          <defs>
            <radialGradient id="vd-face" cx="40%" cy="35%" r="75%"><stop offset="0" stopColor="#3b3486" /><stop offset=".6" stopColor="#1d1850" /><stop offset="1" stopColor="#0d0b2a" /></radialGradient>
            <linearGradient id="vd-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3c4" /><stop offset=".5" stopColor={GOLD} /><stop offset="1" stopColor="#9a6b12" /></linearGradient>
          </defs>
          <circle cx="100" cy="100" r="96" fill="url(#vd-face)" stroke="url(#vd-rim)" strokeWidth="5" />
          <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(124,108,255,.45)" strokeWidth="1.5" strokeDasharray="3 5" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * 30 * Math.PI) / 180, d = 88 - bolts * 10;
            return <rect key={i} x={100 + Math.cos(a) * d - 4} y={100 + Math.sin(a) * d - 4} width="8" height="8" rx="2" fill={GOLD} opacity={0.85 - bolts * 0.4} transform={`rotate(${i * 30} ${100 + Math.cos(a) * d} ${100 + Math.sin(a) * d})`} />;
          })}
          <g transform={`rotate(${spin} 100 100)`}>
            <circle cx="100" cy="100" r="44" fill="#14113a" stroke="url(#vd-rim)" strokeWidth="3" />
            {Array.from({ length: 24 }, (_, i) => <line key={i} x1="100" y1="60" x2="100" y2={i % 2 ? 64 : 68} stroke={GOLD} strokeWidth="1.4" transform={`rotate(${i * 15} 100 100)`} opacity=".8" />)}
            {[0, 120, 240].map((d) => <rect key={d} x="96" y="62" width="8" height="34" rx="4" fill="url(#vd-rim)" transform={`rotate(${d} 100 100)`} />)}
            <circle cx="100" cy="100" r="10" fill="url(#vd-rim)" />
          </g>
        </svg>
      </div>
    </div>
  );
}

function Tile({ ch, size, style, kind = "empty" }: { ch?: string; size: number; style?: CSSProperties; kind?: "empty" | "gold" | "silver" }) {
  const bg = kind === "gold" ? "linear-gradient(160deg,#ffe08a,#f5b730)" : kind === "silver" ? "linear-gradient(160deg,#d9e4ff,#8ea2d6)" : "rgba(255,255,255,.08)";
  const border = kind === "gold" ? "#fff3c4" : kind === "silver" ? "#eef3ff" : "rgba(255,255,255,.35)";
  return (
    <div className="hb-d" style={{ width: size, height: size, borderRadius: size * 0.2, background: bg, border: `3px solid ${border}`, display: "grid", placeItems: "center", fontSize: size * 0.58, color: kind === "empty" ? "#fff" : "#2a1a00",
      boxShadow: kind === "gold" ? "0 0 30px rgba(255,209,102,.7)" : "0 10px 30px rgba(0,0,0,.4)", ...style }}>
      {ch?.toUpperCase()}
    </div>
  );
}

const Back = ({ children }: { children: React.ReactNode }) => (
  <AbsoluteFill style={{ background: "radial-gradient(120% 90% at 50% 20%, #2a1d6b 0%, #120d38 50%, #05060f 100%)", color: "#fff", fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif', fontWeight: 800, overflow: "hidden" }}>{children}</AbsoluteFill>
);

// ------------------------------------------------------------------------------------------------ a new word

export interface IntroProps extends Record<string, unknown> {
  letters: number;
  tries: number;
  index: number;
  total: number;
  /** who starts: a crew's name, or the child's name alone */
  who: string;
  colour: string;
}

export function IntroScene({ letters, tries, index, total, who, colour }: IntroProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const door = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const spin = interpolate(frame, [0, 40], [0, -540], { ...clamp, easing: outCubic });
  const label = spring({ frame: frame - 6, fps, config: { damping: 200 } });
  const size = Math.min(120, 1000 / Math.max(letters, 1) - 14);
  const startIn = spring({ frame: frame - 42, fps, config: { damping: 10, stiffness: 170, mass: 0.7 } });
  const fade = interpolate(frame, [INTRO_FRAMES - 10, INTRO_FRAMES], [1, 0], clamp);
  return (
    <Back>
      <div style={{ position: "absolute", inset: 0, opacity: 0.35 * fade, transform: `scale(${0.7 + door * 0.3})` }}><Door size={600} spin={spin} /></div>
      <div style={{ position: "absolute", top: 70, width: "100%", textAlign: "center", opacity: label, transform: `translateY(${(1 - label) * 30}px)`, letterSpacing: "0.2em", fontSize: 30, color: GOLD }}>
        WORD {index} OF {total}
      </div>
      <div style={{ position: "absolute", top: 300 - size / 2, width: "100%", display: "flex", justifyContent: "center", gap: 14 }}>
        {Array.from({ length: letters }, (_, i) => {
          const s = spring({ frame: frame - 12 - i * 3, fps, config: { damping: 11, stiffness: 180, mass: 0.6 } });
          return <Tile key={i} size={size} style={{ transform: `translateY(${(1 - s) * -360}px) rotate(${(1 - s) * (i % 2 ? 14 : -14)}deg)`, opacity: Math.min(1, s * 2) * fade }} />;
        })}
      </div>
      <div className="hb-d" style={{ position: "absolute", top: 300 + size / 2 + 34, width: "100%", textAlign: "center", fontSize: 40, opacity: spring({ frame: frame - 30, fps, config: { damping: 200 } }) * fade }}>
        {letters} LETTERS · {tries} TRIES
      </div>
      <div className="hb-d" style={{ position: "absolute", top: 520, width: "100%", textAlign: "center", fontSize: 76, color: colour, transform: `scale(${startIn})`, opacity: fade, textShadow: `0 0 40px ${colour}` }}>
        {who.toUpperCase()}
      </div>
    </Back>
  );
}

// ------------------------------------------------------------------------------------------------ the vault opens

export interface OpenProps extends Record<string, unknown> {
  word: string;
  solved: boolean;
  /** the gems the finding row earned (0 when not found) */
  gems: number;
  colour: string;
  /** "Tigers · Duc spelled it", "Found in 3 tries" */
  line: string;
}

export function OpenScene({ word, solved, gems, colour, line }: OpenProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = word.length;
  const size = Math.min(130, 1100 / Math.max(n, 1) - 16);
  const rowW = n * size + (n - 1) * 16;
  const spin = interpolate(frame, [0, 28], [0, solved ? 720 : 40], { ...clamp, easing: outCubic });
  const shake = solved ? 0 : Math.sin(frame * 1.7) * interpolate(frame, [0, 18], [10, 0], clamp);
  const bolts = solved ? interpolate(frame, [18, 32], [0, 1], { ...clamp, easing: outCubic }) : 0;
  const open = solved ? spring({ frame: frame - 30, fps, config: { damping: 15, stiffness: 70 } }) : 0;
  const burst = solved ? interpolate(frame, [32, 60, 100], [0, 1, 0.55], clamp) : 0;
  const rnd = seeded(hash(word));
  const sparks = solved ? Array.from({ length: 34 }, () => ({ a: rnd() * Math.PI * 2, d: 260 + rnd() * 420, s: 4 + rnd() * 9, at: 34 + rnd() * 14, c: rnd() < 0.7 ? GOLD : colour })) : [];
  const counted = Math.round(gems * interpolate(frame, [62, 92], [0, 1], { ...clamp, easing: outCubic }));
  const head = spring({ frame: frame - (solved ? 40 : 8), fps, config: solved ? { damping: 9, stiffness: 160, mass: 0.8 } : { damping: 200 } });
  return (
    <Back>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at 50% 46%, rgba(255,209,102,${0.75 * burst}) 0%, rgba(255,160,40,${0.25 * burst}) 28%, transparent 60%)` }} />
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${shake}px) scale(${1 + open * 0.08})`, opacity: solved ? 1 - interpolate(frame, [70, 100], [0, 0.75], clamp) : 0.5 }}>
        <Door size={520} spin={spin} bolts={bolts} open={open} glow={burst} />
      </div>
      {sparks.map((p, i) => {
        const t = interpolate(frame, [p.at, p.at + 40], [0, 1], { ...clamp, easing: outCubic });
        if (t <= 0) return null;
        return <div key={i} style={{ position: "absolute", left: 640 + Math.cos(p.a) * p.d * t - p.s / 2, top: 330 + Math.sin(p.a) * p.d * t - p.s / 2 + t * t * 60, width: p.s, height: p.s, borderRadius: "50%", background: p.c, opacity: 1 - t, boxShadow: `0 0 12px ${p.c}` }} />;
      })}
      <div className="hb-d" style={{ position: "absolute", top: 46, width: "100%", textAlign: "center", fontSize: 92, color: solved ? GOLD : "#c8b8ff", transform: `scale(${head})`, textShadow: solved ? "0 0 50px rgba(255,209,102,.8)" : "none" }}>
        {solved ? "VAULT OPEN!" : "THE WORD WAS"}
      </div>
      {word.split("").map((c, i) => {
        const at = (solved ? 44 : 16) + i * 4;
        const s = spring({ frame: frame - at, fps, config: solved ? { damping: 10, stiffness: 150, mass: 0.7 } : { damping: 200, stiffness: 90 } });
        const x = 640 - rowW / 2 + i * (size + 16), y = 330 - size / 2;
        const fromX = 640 - size / 2, fromY = 330 - size / 2;
        return (
          <Tile key={i} ch={c} size={size} kind={solved ? "gold" : "silver"}
            style={{ position: "absolute", left: solved ? fromX + (x - fromX) * s : x, top: solved ? fromY + (y - fromY) * s - Math.sin(s * Math.PI) * 120 : y,
              transform: `scale(${solved ? 0.3 + s * 0.7 : 0.9 + s * 0.1}) rotate(${solved ? (1 - s) * 220 : 0}deg)`, opacity: Math.min(1, s * 1.5), filter: solved ? "none" : `blur(${(1 - s) * 10}px)` }} />
        );
      })}
      <div style={{ position: "absolute", top: 330 + size / 2 + 40, width: "100%", textAlign: "center", fontSize: 32, opacity: spring({ frame: frame - (solved ? 66 : 40), fps, config: { damping: 200 } }) }}>{line}</div>
      {solved && gems > 0 && (
        <div className="hb-d" style={{ position: "absolute", top: 330 + size / 2 + 96, width: "100%", textAlign: "center", fontSize: 64, color: colour, opacity: interpolate(frame, [60, 66], [0, 1], clamp), textShadow: `0 0 30px ${colour}` }}>+{counted.toLocaleString("en")}</div>
      )}
    </Back>
  );
}

// ------------------------------------------------------------------------------------------------ the end

export interface FinaleProps extends Record<string, unknown> {
  words: { word: string; solved: boolean }[];
  crews: { name: string; colour: string; gems: number }[];
  solo: boolean;
}

export function FinaleScene({ words, crews, solo }: FinaleProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const title = spring({ frame, fps, config: { damping: 12, stiffness: 140 } });
  const most = Math.max(1, ...crews.map((c) => c.gems));
  const found = words.filter((w) => w.solved).length;
  return (
    <Back>
      <div className="hb-d" style={{ position: "absolute", top: 40, width: "100%", textAlign: "center", fontSize: 84, transform: `scale(${title})`, textShadow: "0 0 50px rgba(94,234,255,.55)" }}>EVERY VAULT TRIED!</div>
      <div style={{ position: "absolute", top: 150, width: "100%", textAlign: "center", fontSize: 30, color: GOLD, letterSpacing: "0.12em", opacity: spring({ frame: frame - 10, fps, config: { damping: 200 } }) }}>
        {found} OF {words.length} WORDS FOUND
      </div>
      <div style={{ position: "absolute", top: 210, left: 80, right: 80, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14 }}>
        {words.map((w, i) => {
          const s = spring({ frame: frame - 16 - i * 5, fps, config: { damping: 10, stiffness: 170, mass: 0.6 } });
          return (
            <div key={w.word} className="hb-d" style={{ padding: "10px 24px", borderRadius: 999, fontSize: 36, transform: `scale(${s}) translateY(${(1 - s) * 40}px)`,
              background: w.solved ? "linear-gradient(160deg,#ffe08a,#f5b730)" : "rgba(255,255,255,.1)", color: w.solved ? "#2a1a00" : "rgba(255,255,255,.8)", border: `2px solid ${w.solved ? "#fff3c4" : "rgba(255,255,255,.3)"}` }}>
              {w.word.toUpperCase()}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", bottom: 60, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 40, height: 300 }}>
        {crews.map((c, i) => {
          const grow = interpolate(frame, [50 + i * 6, 110 + i * 6], [0, 1], { ...clamp, easing: outCubic });
          const h = 40 + (c.gems / most) * 200 * grow;
          return (
            <div key={c.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: 200 }}>
              <div className="hb-d" style={{ fontSize: 44, color: c.colour }}>{Math.round(c.gems * grow).toLocaleString("en")}</div>
              <div style={{ width: 150, height: h, borderRadius: "20px 20px 6px 6px", background: `linear-gradient(180deg, ${c.colour}, rgba(20,16,60,.9))`, boxShadow: `0 0 30px ${c.colour}` }} />
              <div className="hb-d" style={{ fontSize: 30 }}>{solo ? "YOUR GEMS" : c.name.toUpperCase()}</div>
            </div>
          );
        })}
      </div>
    </Back>
  );
}
