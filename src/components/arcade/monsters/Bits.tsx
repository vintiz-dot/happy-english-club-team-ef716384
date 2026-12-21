/**
 * The pieces of screen the monster modes share (Loudling Keep, Roar Ring): the class's hand-inked creature field guide
 * of Loudlings, the satchel clasp button that opens it, the stars of the last screen, the acoustic shout meter, and
 * each world's illustrated emblems (Watchtower Shield Crest for Keep; Brass Gong & Festival Pennants for Ring).
 * Styles: monsters.css, inside .hb-root with data-monster-theme="keep" | "ring".
 */
import { useEffect, useState } from "react";
import { LOUDLINGS, RARITY_NAME, type Rarity } from "@/lib/arcade/monsters/roster";
import type { Ear } from "@/lib/speakGames/listen";
import { tint } from "../HudBits";
import { usable } from "../QuestionPanel";

export type MonsterTheme = "keep" | "ring";

/** A Loudling's portrait (public/arcade/monsters/thumbs). */
export const thumb = (id: string) => `/arcade/monsters/thumbs/${id}.webp`;

/** Hand-inked naturalist's quill & compass seal for the creature field guide. */
function FieldGuideEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className ?? "mk-guide-ico"} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#f5e6c8" stroke="#3b2818" strokeWidth="2.8" />
      <circle cx="24" cy="24" r="17" fill="none" stroke="#8c6239" strokeWidth="1.4" strokeDasharray="3 3" />
      <path d="M24 9l3.6 10.8L38 24l-10.4 4.2L24 39l-3.6-10.8L10 24l10.4-4.2Z" fill="#d99b26" stroke="#3b2818" strokeWidth="2" strokeLinejoin="round" />
      <path d="M31 13c4 1 6 5 4 10-2 5-8 9-15 12l2-5c4-2 7-5 8-9-3 1-6 3-8 6l-2 4" fill="none" stroke="#3b2818" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24" cy="24" r="3.2" fill="#3b2818" />
    </svg>
  );
}

/** Hand-inked wax/brass specimen rarity seal on album sticker cards. */
export function RaritySeal({ rarity }: { rarity: Rarity }) {
  if (rarity === 3) {
    return (
      <svg viewBox="0 0 36 36" className="mk-rarity-seal" data-rarity="3" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#f5b82e" stroke="#4a2e08" strokeWidth="2.4" />
        <path d="M9 22l2-9 7 4 7-4 2 9Z" fill="#fff4cf" stroke="#4a2e08" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="18" cy="11" r="2" fill="#4a2e08" />
      </svg>
    );
  }
  if (rarity === 2) {
    return (
      <svg viewBox="0 0 36 36" className="mk-rarity-seal" data-rarity="2" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#7ec4cf" stroke="#1b3a44" strokeWidth="2.4" />
        <path d="M18 8l3 7 7 1-5 5 1.4 7L18 24.5 11.6 28 13 21 8 16l7-1Z" fill="#eefbfd" stroke="#1b3a44" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className="mk-rarity-seal" data-rarity="1" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#d8b98a" stroke="#4a3520" strokeWidth="2.4" />
      <path d="M16 23V12l9-2v9" fill="none" stroke="#4a3520" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="14" cy="23" r="3" fill="#4a3520" />
      <circle cx="23" cy="20" r="3" fill="#4a3520" />
    </svg>
  );
}

/** Loudling Keep's illustrated stone watchtower & lantern shield crest. */
export function KeepWatchtowerCrest({ round, totalRounds, boss = false }: { round: number; totalRounds: number; boss?: boolean }) {
  return (
    <div className="kp-crest-badge" data-boss={boss ? "true" : "false"} aria-hidden="true">
      <svg viewBox="0 0 84 92" className="kp-crest-svg">
        <path d="M8 12h68v38c0 22-34 36-34 36S8 72 8 50Z" fill="#3a4f39" stroke="#231a12" strokeWidth="4" strokeLinejoin="round" />
        <path d="M14 17h56v32c0 17-28 29-28 29S14 66 14 49Z" fill="#f3e5c7" stroke="#8b6b43" strokeWidth="2" />
        {/* Stone watchtower battlements */}
        <path d="M26 24h7v7h6v-7h6v7h6v-7h7v13l-4 3v23H30V40l-4-3Z" fill="#7c7365" stroke="#2b231b" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M30 46h24M30 54h24" stroke="#524a3f" strokeWidth="2" />
        {/* Warm hearth-lantern arch window */}
        <path d="M38 52v-8a4 4 0 0 1 8 0v8Z" fill="#ffb838" stroke="#2b231b" strokeWidth="2.2" />
        <circle cx="42" cy="46" r="2.2" fill="#fff7d6" />
        {/* Moss & timber base */}
        <path d="M23 63h38" stroke="#4f7a49" strokeWidth="4.5" strokeLinecap="round" />
      </svg>
      <span className="hb-d kp-crest-num">{boss ? "CHOIR" : `W${round}/${totalRounds}`}</span>
    </div>
  );
}

/** Roar Ring's illustrated red-lacquered wooden frame & hammered brass tournament gong badge. */
export function RingGongBadge({ turn, totalTurns, boss = false }: { turn: number; totalTurns: number; boss?: boolean }) {
  return (
    <div className="rr-gong-badge" data-boss={boss ? "true" : "false"} aria-hidden="true">
      <svg viewBox="0 0 92 92" className="rr-gong-svg">
        {/* Lacquered wooden ring posts & top beam */}
        <path d="M10 18h72l-4 7H14Z" fill="#9e2a1f" stroke="#2b120c" strokeWidth="3" strokeLinejoin="round" />
        <rect x="17" y="24" width="7" height="58" rx="2" fill="#6b2718" stroke="#2b120c" strokeWidth="2.8" />
        <rect x="68" y="24" width="7" height="58" rx="2" fill="#6b2718" stroke="#2b120c" strokeWidth="2.8" />
        {/* Silk cords */}
        <path d="M34 25l4 10M58 25l-4 10" stroke="#d93829" strokeWidth="3" strokeLinecap="round" />
        {/* Hammered brass gong */}
        <circle cx="46" cy="54" r="22" fill="#e8a928" stroke="#2b120c" strokeWidth="3.2" />
        <circle cx="46" cy="54" r="16" fill="#f7ca56" stroke="#9e6710" strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="46" cy="54" r="7.5" fill="#c97e12" stroke="#2b120c" strokeWidth="2.2" />
        <circle cx="44" cy="52" r="2.4" fill="#fff4cc" />
      </svg>
      <span className="hb-d rr-gong-num">{boss ? "FINAL" : `${turn}/${totalTurns}`}</span>
    </div>
  );
}

/** Roar Ring's festival tournament pennant bunting garland. */
export function RingPennantBunting({ className }: { className?: string }) {
  const flags = ["#c93b2b", "#f2b830", "#2f7d6d", "#e36d2d", "#c93b2b", "#f2b830", "#2f7d6d", "#e36d2d", "#c93b2b", "#f2b830"];
  return (
    <svg viewBox="0 0 800 54" preserveAspectRatio="none" className={className ?? "rr-bunting"} aria-hidden="true">
      <path d="M0 6 Q400 22 800 6" fill="none" stroke="#4a2514" strokeWidth="4" />
      {flags.map((fill, i) => {
        const x = 18 + i * 78;
        const y = 8 + Math.sin(((i + 0.5) / flags.length) * Math.PI) * 8;
        return (
          <path
            key={i}
            d={`M${x} ${y} L${x + 56} ${y} L${x + 28} ${y + 38} Z`}
            fill={fill}
            stroke="#2b120c"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

/** Every Loudling: the ones the class has met in colour as hand-inked field-guide plates, the rest as charcoal silhouettes. */
export function Album({ have, onClose, theme = "keep" }: { have: Set<string>; onClose: () => void; theme?: MonsterTheme }) {
  return (
    <div className="kp-album" data-monster-theme={theme} role="dialog" aria-label="Our Loudlings">
      <div className="kp-album-banner">
        <FieldGuideEmblem className="mk-guide-ico mk-guide-ico-lg" />
        <div>
          <small className="kp-album-kicker">{theme === "ring" ? "Tournament Ring · Contender Ledger" : "Watchtower Hatchery · Naturalist's Ledger"}</small>
          <div className="hb-d kp-album-head">OUR LOUDLINGS <span>{have.size} of {LOUDLINGS.length}</span></div>
        </div>
      </div>
      <div className="kp-grid">
        {LOUDLINGS.map((m, idx) => {
          const got = have.has(m.id);
          return (
            <div
              key={m.id}
              className="hb-glass kp-cell"
              data-got={got ? "true" : "false"}
              data-rarity={m.rarity}
              data-tilt={idx % 3}
              style={tint(m.colour)}
            >
              <span className="kp-cell-no">#{String(idx + 1).padStart(2, "0")}</span>
              <RaritySeal rarity={m.rarity} />
              <div className="kp-cell-art">
                <img src={thumb(m.id)} alt={got ? m.name : "A Loudling the class has not met yet"} draggable={false} />
              </div>
              <b className="hb-d">{got ? m.name : "???"}</b>
              <small>{RARITY_NAME[m.rarity]}{got ? ` · “${m.sound}”` : " · Uncharted"}</small>
            </div>
          );
        })}
      </div>
      <button type="button" className="hb-d hb-cta" onClick={onClose} autoFocus>BACK</button>
    </div>
  );
}

/** The field-guide satchel clasp button that opens the album: specimen stamps, new wax seal, and count. */
export function AlbumButton({
  have,
  faces,
  fresh = 0,
  onOpen,
  theme = "keep",
}: {
  have: Set<string>;
  faces: string[];
  fresh?: number;
  onOpen: () => void;
  theme?: MonsterTheme;
}) {
  return (
    <button type="button" className="hb-glass kp-album-open" data-theme={theme} onClick={onOpen}>
      <FieldGuideEmblem />
      {faces.length > 0 && (
        <span className="kp-faces">
          {faces.slice(0, 6).map((id) => <img key={id} src={thumb(id)} alt="" />)}
        </span>
      )}
      <span className="kp-album-label">
        {fresh > 0 ? <em className="hb-d kp-fresh-seal">{fresh} new!</em> : null}
        <span>Field Guide · Our Loudlings: <b className="hb-d">{have.size} of {LOUDLINGS.length}</b></span>
      </span>
    </button>
  );
}

/** One to three hand-inked crest stars; the ones earned pop in one after another. */
export function Stars({ count, theme = "keep" }: { count: number; theme?: MonsterTheme }) {
  return (
    <div className="kp-stars" data-theme={theme} role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 100 100" className="kp-star" data-on={n <= count ? "true" : "false"} style={{ animationDelay: `${0.5 + (n - 1) * 0.45}s` }} aria-hidden="true">
          {theme === "ring" && <circle cx="50" cy="53" r="42" className="kp-star-ring" />}
          <path className="kp-star-body" d="M50 6 62.5 35.5 94 38.5 70 59.5 77.5 91 50 74 22.5 91 30 59.5 6 38.5 37.5 35.5Z" />
          <path className="kp-star-facet" d="M50 18 58 38 79 40 63 54 68 75 50 64 32 75 37 54 21 40 42 38Z" />
        </svg>
      ))}
    </div>
  );
}

/** Hand-inked acoustic horn / gong resonance shout gauge. */
export function ShoutMeter({ meter, theme = "keep" }: { meter: number; theme?: MonsterTheme }) {
  return (
    <div
      className="hb-meter kp-shout-meter"
      data-theme={theme}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(meter * 100)}
    >
      <b style={{ width: `${meter * 100}%` }} />
      <span className="kp-shout-ticks" aria-hidden="true">
        <i /><i /><i /><i />
      </span>
    </div>
  );
}

/**
 * The shout at the end: while `on`, the class's own noise fills a meter (0..1) and `onFull` fires when it is full.
 * Without a microphone the meter stays at 0 and the teacher's key ends the shout. `onLevel` gets the loudness as
 * it is, for the world to answer.
 */
export function useShout(on: boolean, ear: Ear | null, onLevel: (level: number) => void, onFull: () => void): number {
  const [meter, setMeter] = useState(0);
  useEffect(() => {
    if (!on) return;
    setMeter(0);
    if (!usable(ear)) return;
    let m = 0;
    const id = setInterval(() => {
      const level = Math.min(1, ear.level() * 2.4);
      onLevel(level);
      m = Math.max(0, Math.min(1, m + (level > 0.3 ? 0.045 * (0.5 + level) : -0.012)));
      setMeter(m);
      if (m >= 1) { clearInterval(id); onFull(); }
    }, 80);
    return () => { clearInterval(id); onLevel(0); };
    // the callbacks are the screen's own stable ones
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ear]);
  return meter;
}

export async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}
