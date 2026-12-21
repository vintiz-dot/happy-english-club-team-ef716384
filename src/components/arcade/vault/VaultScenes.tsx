/**
 * Spell Vault's big moments as Remotion compositions (owner, 11 Dec 2026: "use remotion and Apple design skills and
 * more animations to make it captivating"). Three scenes in the Master Locksmith's Brass & Ivory Letterpress Bank
 * palette, every move drawn from useCurrentFrame() so the same scene plays in the page (VaultPlayer) or renders in
 * Remotion Studio:
 *
 *   IntroScene   a new word: the brass combination dial spins, ivory letterpress tiles drop into place, who starts.
 *   OpenScene    the word found: the brass dial unlocks, twelve bolts pull back, the bronze vault door swings open in
 *                warm amber light and gold letterpress plates fly out; or, when locked, the door holds and vellum tiles show.
 *   FinaleScene  the end: every word tried stamps onto brass/vellum bank plates and the crews' gem columns rise.
 */
import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const VAULT_FPS = 30;
export const VAULT_W = 1280;
export const VAULT_H = 720;
export const INTRO_FRAMES = 70;
export const OPEN_FRAMES = 110;
export const FINALE_FRAMES = 150;

const BRASS = "#f0b93d";
const BRASS_LIGHT = "#fff2c6";
const PARCHMENT = "#f6ebd3";
const INK = "#24160a";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** A small seeded random, so a scene draws the same brass sparks every time it plays. */
function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The locksmith's bronze & brass vault door: engraved rings, combination dial, and twelve machined bolts. */
function Door({ size, spin, open = 0, bolts = 0, glow = 0 }: { size: number; spin: number; open?: number; bolts?: number; glow?: number }) {
  const r = size / 2;
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", width: size, height: size, marginLeft: -r, marginTop: -r, perspective: 1600 }}>
      <div style={{ width: "100%", height: "100%", transformOrigin: "0% 50%", transform: `rotateY(${-open * 105}deg)`, transformStyle: "preserve-3d" }}>
        <svg viewBox="0 0 200 200" width={size} height={size} style={{ overflow: "visible", filter: `drop-shadow(0 10px 24px rgba(12,7,3,0.65)) drop-shadow(0 0 ${10 + glow * 36}px rgba(240,185,61,${0.22 + glow * 0.55}))` }}>
          <defs>
            <radialGradient id="vd-face" cx="38%" cy="34%" r="76%">
              <stop offset="0" stopColor="#63482d" />
              <stop offset=".58" stopColor="#3b2918" />
              <stop offset="1" stopColor="#21160c" />
            </radialGradient>
            <linearGradient id="vd-rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={BRASS_LIGHT} />
              <stop offset=".48" stopColor={BRASS} />
              <stop offset="1" stopColor="#8c5c12" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="96" fill="url(#vd-face)" stroke="url(#vd-rim)" strokeWidth="5.5" />
          <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(240,185,61,.46)" strokeWidth="1.6" strokeDasharray="4 4" />
          <circle cx="100" cy="100" r="64" fill="none" stroke="rgba(255,242,198,.2)" strokeWidth="1.2" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * 30 * Math.PI) / 180, d = 88 - bolts * 11;
            return (
              <rect
                key={i}
                x={100 + Math.cos(a) * d - 4.5}
                y={100 + Math.sin(a) * d - 4.5}
                width="9"
                height="9"
                rx="2"
                fill="url(#vd-rim)"
                stroke="#2b1b0a"
                strokeWidth="1"
                opacity={0.92 - bolts * 0.38}
                transform={`rotate(${i * 30} ${100 + Math.cos(a) * d} ${100 + Math.sin(a) * d})`}
              />
            );
          })}
          <g transform={`rotate(${spin} 100 100)`}>
            <circle cx="100" cy="100" r="45" fill="#291c10" stroke="url(#vd-rim)" strokeWidth="3.5" />
            {Array.from({ length: 24 }, (_, i) => (
              <line key={i} x1="100" y1="59" x2="100" y2={i % 2 ? 64 : 68} stroke={BRASS_LIGHT} strokeWidth="1.5" transform={`rotate(${i * 15} 100 100)`} opacity=".82" />
            ))}
            {[0, 120, 240].map((d) => (
              <rect key={d} x="96" y="62" width="8" height="34" rx="4" fill="url(#vd-rim)" stroke="#2b1b0a" strokeWidth="0.8" transform={`rotate(${d} 100 100)`} />
            ))}
            <circle cx="100" cy="100" r="11" fill="url(#vd-rim)" stroke="#2b1b0a" strokeWidth="1.2" />
            <circle cx="100" cy="99" r="3" fill="#291c10" />
            <path d="M98.5 100h3l1 5h-5Z" fill="#291c10" />
          </g>
        </svg>
      </div>
    </div>
  );
}

/** Tactile woodblock / ivory / burnished-brass letterpress tile. */
function Tile({ ch, size, style, kind = "empty" }: { ch?: string; size: number; style?: CSSProperties; kind?: "empty" | "gold" | "vellum" }) {
  const bg =
    kind === "gold"
      ? "linear-gradient(162deg, #ffe79c 0%, #eab032 62%, #c98618 100%)"
      : kind === "vellum"
        ? "linear-gradient(162deg, #fcf5e3 0%, #e0caa1 100%)"
        : "linear-gradient(165deg, #f8efe0 0%, #e4d0ab 100%)";
  const border = kind === "gold" ? "#fff4ce" : kind === "vellum" ? "#b89664" : "#a88453";
  const bevel = kind === "gold" ? "#664209" : "#4a341e";
  return (
    <div
      className="hb-d"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.18,
        background: bg,
        border: `3px solid ${border}`,
        display: "grid",
        placeItems: "center",
        fontSize: size * 0.58,
        color: INK,
        boxShadow: kind === "gold" ? `0 8px 0 ${bevel}, 0 0 28px rgba(240,185,61,.55)` : `0 8px 0 ${bevel}, 0 14px 28px rgba(0,0,0,.42)`,
        ...style,
      }}
    >
      {ch?.toUpperCase()}
    </div>
  );
}

const Back = ({ children }: { children: React.ReactNode }) => (
  <AbsoluteFill
    style={{
      background: "radial-gradient(120% 92% at 50% 18%, #4d3725 0%, #2b1e14 54%, #160f0a 100%)",
      color: PARCHMENT,
      fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif',
      fontWeight: 800,
      overflow: "hidden",
    }}
  >
    {/* Subtle engraved bank ledger brass corner frame */}
    <div
      style={{
        position: "absolute",
        inset: 22,
        borderRadius: 24,
        border: "2px solid rgba(240, 185, 61, 0.24)",
        boxShadow: "inset 0 0 0 6px rgba(240, 185, 61, 0.06)",
        pointerEvents: "none",
      }}
    />
    {children}
  </AbsoluteFill>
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.42 * fade, transform: `scale(${0.7 + door * 0.3})` }}>
        <Door size={600} spin={spin} />
      </div>
      <div style={{ position: "absolute", top: 68, width: "100%", textAlign: "center", opacity: label, transform: `translateY(${(1 - label) * 30}px)`, letterSpacing: "0.22em", fontSize: 29, color: BRASS }}>
        TUMBLER {index} OF {total}
      </div>
      <div style={{ position: "absolute", top: 300 - size / 2, width: "100%", display: "flex", justifyContent: "center", gap: 14 }}>
        {Array.from({ length: letters }, (_, i) => {
          const s = spring({ frame: frame - 12 - i * 3, fps, config: { damping: 11, stiffness: 180, mass: 0.6 } });
          return <Tile key={i} size={size} style={{ transform: `translateY(${(1 - s) * -360}px) rotate(${(1 - s) * (i % 2 ? 14 : -14)}deg)`, opacity: Math.min(1, s * 2) * fade }} />;
        })}
      </div>
      <div className="hb-d" style={{ position: "absolute", top: 300 + size / 2 + 36, width: "100%", textAlign: "center", fontSize: 40, color: BRASS_LIGHT, opacity: spring({ frame: frame - 30, fps, config: { damping: 200 } }) * fade }}>
        {letters} LETTERS · {tries} TRIES
      </div>
      <div className="hb-d" style={{ position: "absolute", top: 518, width: "100%", textAlign: "center", fontSize: 76, color: colour, transform: `scale(${startIn})`, opacity: fade, textShadow: "0 5px 0 #1c1108" }}>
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
  const sparks = solved ? Array.from({ length: 34 }, () => ({ a: rnd() * Math.PI * 2, d: 260 + rnd() * 420, s: 4 + rnd() * 9, at: 34 + rnd() * 14, c: rnd() < 0.72 ? BRASS : colour })) : [];
  const counted = Math.round(gems * interpolate(frame, [62, 92], [0, 1], { ...clamp, easing: outCubic }));
  const head = spring({ frame: frame - (solved ? 40 : 8), fps, config: solved ? { damping: 9, stiffness: 160, mass: 0.8 } : { damping: 200 } });
  return (
    <Back>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at 50% 46%, rgba(240,185,61,${0.7 * burst}) 0%, rgba(212,132,36,${0.26 * burst}) 30%, transparent 62%)` }} />
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${shake}px) scale(${1 + open * 0.08})`, opacity: solved ? 1 - interpolate(frame, [70, 100], [0, 0.75], clamp) : 0.52 }}>
        <Door size={520} spin={spin} bolts={bolts} open={open} glow={burst} />
      </div>
      {sparks.map((p, i) => {
        const t = interpolate(frame, [p.at, p.at + 40], [0, 1], { ...clamp, easing: outCubic });
        if (t <= 0) return null;
        return <div key={i} style={{ position: "absolute", left: 640 + Math.cos(p.a) * p.d * t - p.s / 2, top: 330 + Math.sin(p.a) * p.d * t - p.s / 2 + t * t * 60, width: p.s, height: p.s, borderRadius: "50%", background: p.c, opacity: 1 - t, boxShadow: `0 0 12px ${p.c}` }} />;
      })}
      <div
        className="hb-d"
        style={{
          position: "absolute",
          top: 46,
          width: "100%",
          textAlign: "center",
          fontSize: 90,
          color: solved ? BRASS_LIGHT : "#ebd7b2",
          transform: `scale(${head})`,
          textShadow: solved ? "0 6px 0 #261608, 0 0 44px rgba(240,185,61,.75)" : "0 5px 0 #1c1108",
        }}
      >
        {solved ? "VAULT UNLOCKED!" : "THE WORD WAS"}
      </div>
      {word.split("").map((c, i) => {
        const at = (solved ? 44 : 16) + i * 4;
        const s = spring({ frame: frame - at, fps, config: solved ? { damping: 10, stiffness: 150, mass: 0.7 } : { damping: 200, stiffness: 90 } });
        const x = 640 - rowW / 2 + i * (size + 16), y = 330 - size / 2;
        const fromX = 640 - size / 2, fromY = 330 - size / 2;
        return (
          <Tile
            key={i}
            ch={c}
            size={size}
            kind={solved ? "gold" : "vellum"}
            style={{
              position: "absolute",
              left: solved ? fromX + (x - fromX) * s : x,
              top: solved ? fromY + (y - fromY) * s - Math.sin(s * Math.PI) * 120 : y,
              transform: `scale(${solved ? 0.3 + s * 0.7 : 0.9 + s * 0.1}) rotate(${solved ? (1 - s) * 220 : 0}deg)`,
              opacity: Math.min(1, s * 1.5),
              filter: solved ? "none" : `blur(${(1 - s) * 10}px)`,
            }}
          />
        );
      })}
      <div style={{ position: "absolute", top: 330 + size / 2 + 42, width: "100%", textAlign: "center", fontSize: 32, color: PARCHMENT, opacity: spring({ frame: frame - (solved ? 66 : 40), fps, config: { damping: 200 } }) }}>
        {line}
      </div>
      {solved && gems > 0 && (
        <div className="hb-d" style={{ position: "absolute", top: 330 + size / 2 + 96, width: "100%", textAlign: "center", fontSize: 64, color: colour, opacity: interpolate(frame, [60, 66], [0, 1], clamp), textShadow: "0 4px 0 #1c1108" }}>
          +{counted.toLocaleString("en")}
        </div>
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
      <div className="hb-d" style={{ position: "absolute", top: 38, width: "100%", textAlign: "center", fontSize: 82, color: BRASS_LIGHT, transform: `scale(${title})`, textShadow: "0 6px 0 #231407, 0 0 42px rgba(240,185,61,.45)" }}>
        LOCKSMITH LEDGER COMPLETE!
      </div>
      <div style={{ position: "absolute", top: 146, width: "100%", textAlign: "center", fontSize: 29, color: BRASS, letterSpacing: "0.14em", opacity: spring({ frame: frame - 10, fps, config: { damping: 200 } }) }}>
        {found} OF {words.length} TUMBLERS CRACKED
      </div>
      <div style={{ position: "absolute", top: 204, left: 80, right: 80, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14 }}>
        {words.map((w, i) => {
          const s = spring({ frame: frame - 16 - i * 5, fps, config: { damping: 10, stiffness: 170, mass: 0.6 } });
          return (
            <div
              key={w.word}
              className="hb-d"
              style={{
                padding: "10px 24px",
                borderRadius: 14,
                fontSize: 35,
                transform: `scale(${s}) translateY(${(1 - s) * 40}px)`,
                background: w.solved ? "linear-gradient(162deg, #ffe594, #e8ac2e)" : "linear-gradient(162deg, #3a2a1d, #291d14)",
                color: w.solved ? INK : "#dfd0b4",
                border: `3px solid ${w.solved ? BRASS_LIGHT : "#7c5e3c"}`,
                boxShadow: w.solved ? "0 5px 0 #664209" : "0 4px 0 #170f09",
              }}
            >
              {w.word.toUpperCase()}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", bottom: 52, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 40, height: 290 }}>
        {crews.map((c, i) => {
          const grow = interpolate(frame, [50 + i * 6, 110 + i * 6], [0, 1], { ...clamp, easing: outCubic });
          const h = 38 + (c.gems / most) * 185 * grow;
          return (
            <div key={c.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: 210 }}>
              <div className="hb-d" style={{ fontSize: 44, color: c.colour, textShadow: "0 3px 0 #1a1007" }}>{Math.round(c.gems * grow).toLocaleString("en")}</div>
              <div
                style={{
                  width: 150,
                  height: h,
                  borderRadius: "16px 16px 6px 6px",
                  background: `linear-gradient(180deg, ${c.colour} 0%, #382515 100%)`,
                  border: `3px solid ${BRASS}`,
                  boxShadow: "0 8px 0 #1a1007",
                }}
              />
              <div className="hb-d" style={{ fontSize: 29, color: PARCHMENT }}>{solo ? "YOUR GEMS" : c.name.toUpperCase()}</div>
            </div>
          );
        })}
      </div>
    </Back>
  );
}
