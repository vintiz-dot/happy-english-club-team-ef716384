/**
 * Real-time Hanoi weather visual simulation components:
 *   - WeatherBackdrop: gentle drifting snowflakes, angled raindrops, mist ribbons, sun motes, or twinkling stars.
 *   - WeatherCardAccent: organic accumulating top-edge snowdrift / rain-bead / sunlit rim + crystalline frost corners.
 *   - WeatherPill: compact live Hanoi weather badge with optional 1-click preview/override menu for staff.
 * Zero emoji; respects useMotionLevel() and prefers-reduced-motion.
 */
import { useState, type CSSProperties } from "react";
import { Cloud, CloudFog, CloudLightning, CloudRain, Moon, Snowflake, Sun } from "lucide-react";
import { useMotionLevel } from "@/components/fx/motion";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import type { WeatherKind, WeatherOverride } from "@/lib/weather/currentWeather";
import "./weather.css";

interface ParticleSeed {
  x: number;
  y: number;
  size: number;
  len: number;
  w: number;
  h: number;
  dur: number;
  delay: number;
  sway: number;
  opacity: number;
}

function makeParticles(count: number): ParticleSeed[] {
  const out: ParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const a = ((i * 73 + 19) % 100) / 100;
    const b = ((i * 41 + 7) % 100) / 100;
    const c = ((i * 29 + 13) % 100) / 100;
    out.push({
      x: Math.round((a * 96 + 2) * 10) / 10,
      y: Math.round((b * 78 + 4) * 10) / 10,
      size: Math.round((3 + c * 5) * 10) / 10,
      len: Math.round(14 + c * 18),
      w: Math.round(180 + c * 220),
      h: Math.round(42 + b * 44),
      dur: Math.round((5 + b * 9) * 10) / 10,
      delay: Math.round((-a * 12) * 10) / 10,
      sway: Math.round((c - 0.5) * 56),
      opacity: Math.round((0.45 + b * 0.45) * 100) / 100,
    });
  }
  return out;
}

const PARTICLES_FULL = makeParticles(30);
const PARTICLES_LIGHT = makeParticles(18);

/** Full-bleed pointer-events-none weather particle layer. */
export function WeatherBackdrop({
  surface = "dark",
  fixed = false,
  density = "normal",
  className = "",
}: {
  surface?: "dark" | "light";
  fixed?: boolean;
  density?: "normal" | "light";
  className?: string;
}) {
  const motion = useMotionLevel();
  const { effectiveKind } = useCurrentWeather();
  if (motion === "off" || effectiveKind === "off") return null;

  const isRain = effectiveKind === "rain" || effectiveKind === "storm";
  const isMist = effectiveKind === "fog" || effectiveKind === "cloudy";
  const list = density === "light" || isMist ? PARTICLES_LIGHT.slice(0, isMist ? 7 : 18) : PARTICLES_FULL;

  return (
    <div
      className={`wx-backdrop ${className}`}
      data-kind={effectiveKind}
      data-surface={surface}
      data-fixed={fixed ? "true" : "false"}
      aria-hidden="true"
    >
      {effectiveKind === "storm" && motion === "full" && <div className="wx-storm-glow" />}
      {list.map((p, i) => {
        const dur = isRain
          ? Math.max(0.75, (effectiveKind === "storm" ? 0.85 : 1.25) + (i % 5) * 0.18)
          : isMist
            ? 16 + (i % 4) * 5
            : effectiveKind === "clear-night"
              ? 3.2 + (i % 5) * 0.9
              : p.dur;
        const style = {
          "--wx-x": `${p.x}%`,
          "--wx-y": `${p.y}%`,
          "--wx-s": `${p.size}px`,
          "--wx-len": `${p.len}px`,
          "--wx-w": `${p.w}px`,
          "--wx-h": `${p.h}px`,
          "--wx-d": `${dur.toFixed(2)}s`,
          "--wx-dl": `${(isRain ? -(i * 0.21) : p.delay).toFixed(2)}s`,
          "--wx-sway": `${p.sway}px`,
          "--wx-o": String(p.opacity),
        } as CSSProperties;
        return <span key={i} className="wx-particle" style={style} />;
      })}
    </div>
  );
}

/** Etched crystalline ice-frost corner filigree matching snow & starry-night glass aesthetics. */
function FrostCornerSvg({ tint }: { tint: "ice" | "dew" | "gold" }) {
  const stroke = tint === "gold" ? "#f5d388" : tint === "dew" ? "#a6d5ff" : "#dceeff";
  const fill = tint === "gold" ? "rgba(245, 211, 136, 0.2)" : tint === "dew" ? "rgba(155, 208, 255, 0.22)" : "rgba(220, 238, 255, 0.26)";
  return (
    <svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id={`wx-fg-${tint}`} cx="0%" cy="100%" r="92%">
          <stop offset="0%" stopColor={fill} />
          <stop offset="65%" stopColor={fill} stopOpacity="0.25" />
          <stop offset="100%" stopColor={fill} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="120" height="80" fill={`url(#wx-fg-${tint})`} />
      {tint === "ice" && (
        <g stroke={stroke} strokeLinecap="round" fill="none" opacity="0.65">
          <path d="M0 78 L34 52 M12 78 L54 64 M2 62 L24 38 M0 46 L16 26 M26 78 L72 72" strokeWidth="1.2" />
          <path d="M18 64 L14 54 M18 64 L27 64 M34 69 L30 62 M34 69 L42 68 M10 52 L17 48" strokeWidth="0.9" />
          <circle cx="22" cy="70" r="1.4" fill={stroke} />
          <circle cx="44" cy="72" r="1.1" fill={stroke} />
          <circle cx="14" cy="44" r="1.1" fill={stroke} />
          <circle cx="34" cy="56" r="1" fill={stroke} />
        </g>
      )}
      {tint === "dew" && (
        <g fill={stroke} opacity="0.55">
          <circle cx="14" cy="66" r="3" />
          <circle cx="28" cy="72" r="2.2" />
          <circle cx="46" cy="74" r="1.6" />
          <circle cx="10" cy="50" r="2.1" />
          <circle cx="24" cy="58" r="1.5" />
          <circle cx="38" cy="64" r="1.2" />
        </g>
      )}
      {tint === "gold" && (
        <g fill={stroke} opacity="0.45">
          <circle cx="18" cy="66" r="4" />
          <circle cx="38" cy="72" r="2.4" />
          <circle cx="12" cy="48" r="2.2" />
        </g>
      )}
    </svg>
  );
}

/**
 * Signature card / input-bar weather accent:
 *   - Top-edge organic snowdrift mound / beaded rain film / mist ridge / warm sunlit rim
 *   - Corner crystalline frost / dew / warm halo inside the card edges
 */
export function WeatherCardAccent({
  variant = "card",
}: {
  variant?: "composer" | "card" | "arcade" | "auth";
}) {
  const motion = useMotionLevel();
  const { effectiveKind } = useCurrentWeather();
  if (motion === "off" || effectiveKind === "off") return null;

  const isSnow = effectiveKind === "snow";
  const isRain = effectiveKind === "rain" || effectiveKind === "storm";
  const isMist = effectiveKind === "fog" || effectiveKind === "cloudy";
  const isSun = effectiveKind === "clear-day";
  const cornerTint: "ice" | "dew" | "gold" = isSun ? "gold" : isRain ? "dew" : "ice";

  return (
    <div className="wx-card-accent" data-kind={effectiveKind} data-variant={variant} aria-hidden="true">
      {/* Top accumulation ridge */}
      <div
        className={`wx-crest ${
          isSnow ? "wx-crest-snow" : isRain ? "wx-crest-rain" : isMist ? "wx-crest-mist" : "wx-crest-sun"
        }`}
      >
        {isSnow && (
          <svg viewBox="0 0 600 22" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id="wx-snow-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f4f9ff" />
                <stop offset="68%" stopColor="#d9ebff" />
                <stop offset="100%" stopColor="#b9d7f8" />
              </linearGradient>
            </defs>
            <path
              d="M0 22 Q16 8 44 10 Q74 13 106 7 Q142 2 184 9 Q224 14 266 7 Q304 1 348 8 Q392 14 436 6 Q476 2 520 9 Q562 14 584 9 Q594 8 600 22 Z"
              fill="url(#wx-snow-fill)"
            />
          </svg>
        )}

        {isRain && (
          <svg viewBox="0 0 600 18" preserveAspectRatio="none" width="100%" height="100%">
            <path
              d="M0 18 Q60 11 120 14 Q190 17 260 12 Q330 9 400 14 Q480 17 550 12 Q580 11 600 18 Z"
              fill="rgba(168, 214, 255, 0.42)"
            />
            <circle cx="96" cy="9" r="3" fill="rgba(220, 242, 255, 0.85)" />
            <circle cx="248" cy="7" r="2.4" fill="rgba(220, 242, 255, 0.8)" />
            <circle cx="412" cy="9" r="3.2" fill="rgba(220, 242, 255, 0.85)" />
            <circle cx="518" cy="8" r="2.2" fill="rgba(220, 242, 255, 0.75)" />
          </svg>
        )}

        {isMist && (
          <svg viewBox="0 0 600 18" preserveAspectRatio="none" width="100%" height="100%">
            <path
              d="M0 18 Q90 4 190 10 Q310 16 420 6 Q510 2 600 18 Z"
              fill="rgba(216, 230, 246, 0.34)"
            />
          </svg>
        )}

        {(isSun || effectiveKind === "clear-night") && (
          <svg viewBox="0 0 600 14" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id={`wx-rim-${effectiveKind}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="transparent" />
                <stop offset="28%" stopColor={isSun ? "rgba(255, 224, 144, 0.7)" : "rgba(205, 230, 255, 0.58)"} />
                <stop offset="50%" stopColor={isSun ? "rgba(255, 244, 198, 0.92)" : "rgba(235, 246, 255, 0.84)"} />
                <stop offset="72%" stopColor={isSun ? "rgba(255, 224, 144, 0.7)" : "rgba(205, 230, 255, 0.58)"} />
                <stop offset="100%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <rect x="0" y="9" width="600" height="4" rx="2" fill={`url(#wx-rim-${effectiveKind})`} />
          </svg>
        )}
      </div>

      {/* Corner crystalline frost / dew / warm halo */}
      <div className="wx-corners">
        <div className="wx-frost-bl">
          <FrostCornerSvg tint={cornerTint} />
        </div>
        <div className="wx-frost-tr">
          <FrostCornerSvg tint={cornerTint} />
        </div>
      </div>
    </div>
  );
}

const WEATHER_OPTIONS: { id: WeatherOverride; label: string }[] = [
  { id: "auto", label: "Live Hanoi (Auto)" },
  { id: "snow", label: "Winter Snow" },
  { id: "rain", label: "Rain" },
  { id: "storm", label: "Storm" },
  { id: "fog", label: "Misty" },
  { id: "clear-day", label: "Sunny" },
  { id: "clear-night", label: "Starry Night" },
  { id: "off", label: "Off" },
];

function WeatherIcon({ kind }: { kind: WeatherKind | "off" }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (kind) {
    case "snow": return <Snowflake className={cls} aria-hidden="true" />;
    case "storm": return <CloudLightning className={cls} aria-hidden="true" />;
    case "rain": return <CloudRain className={cls} aria-hidden="true" />;
    case "fog": return <CloudFog className={cls} aria-hidden="true" />;
    case "cloudy": return <Cloud className={cls} aria-hidden="true" />;
    case "clear-day": return <Sun className={cls} aria-hidden="true" />;
    case "clear-night": return <Moon className={cls} aria-hidden="true" />;
    default: return <Cloud className={cls} aria-hidden="true" />;
  }
}

/** Compact live Hanoi weather status pill with an optional 1-click switcher for staff. */
export function WeatherPill({ allowOverride = false, className = "" }: { allowOverride?: boolean; className?: string }) {
  const { weather, effectiveKind, override, setOverride } = useCurrentWeather();
  const [open, setOpen] = useState(false);

  const text =
    effectiveKind === "off"
      ? "Weather off"
      : override === "auto"
        ? `Hanoi${weather.tempC != null ? ` · ${weather.tempC}°C` : ""} · ${weather.labelEn}`
        : `Preview · ${weather.labelEn}`;

  if (!allowOverride) {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full border border-hec-line bg-hec-raised/85 px-2.5 py-1 text-xs text-hec-ink-soft ${className}`}>
        <WeatherIcon kind={effectiveKind} />
        <span>{text}</span>
      </span>
    );
  }

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-full border border-hec-line bg-hec-raised px-3 py-1 text-xs font-medium text-hec-ink shadow-sm transition-colors hover:bg-hec-sunken"
        title="Live Hanoi weather effect (click to preview or turn off)"
      >
        <WeatherIcon kind={effectiveKind} />
        <span>{text}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-hec-line bg-hec-raised p-1 shadow-lg"
        >
          {WEATHER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitemradio"
              aria-checked={override === opt.id}
              onClick={() => {
                setOverride(opt.id);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                override === opt.id ? "bg-hec-sunken font-semibold text-hec-ink" : "text-hec-ink-soft hover:bg-hec-sunken/70"
              }`}
            >
              <span>{opt.label}</span>
              {override === opt.id ? <span>On</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
