/**
 * Real-time Hanoi weather visual simulation components:
 *   - WeatherBackdrop: gentle drifting snowflakes, angled raindrops, gliding clouds + breeze wisps, sunbeams/motes, or twinkling stars.
 *   - WeatherCardAccent: organic accumulating top-edge snowdrift / rain-bead / cloud-bank / sunlit rim + crystalline frost corners.
 *   - WeatherPill: compact live Hanoi weather badge with optional 1-click preview/override menu.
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
      y: Math.round((b * 82 + 4) * 10) / 10,
      size: Math.round((4 + c * 5) * 10) / 10,
      len: Math.round(24 + c * 36),
      dur: Math.round((5 + b * 7) * 10) / 10,
      delay: Math.round((-a * 12) * 10) / 10,
      sway: Math.round((c - 0.5) * 60),
      opacity: Math.round((0.55 + b * 0.4) * 100) / 100,
    });
  }
  return out;
}

const PARTICLES_FULL = makeParticles(30);
const PARTICLES_LIGHT = makeParticles(20);

const CLOUDS = [
  { y: 6, w: 280, dur: 26, delay: -4, op: 0.42 },
  { y: 20, w: 220, dur: 20, delay: -13, op: 0.36 },
  { y: 38, w: 320, dur: 31, delay: -21, op: 0.34 },
  { y: 58, w: 250, dur: 23, delay: -8, op: 0.32 },
  { y: 74, w: 290, dur: 28, delay: -17, op: 0.3 },
];

function CloudSilhouette({ surface }: { surface: "dark" | "light" }) {
  const top = surface === "light" ? "#9ab3d4" : "#d8e9ff";
  const bot = surface === "light" ? "#6c8ab5" : "#95b7e0";
  const stroke = surface === "light" ? "rgba(64, 96, 142, 0.32)" : "rgba(232, 244, 255, 0.35)";
  return (
    <svg viewBox="0 0 240 88" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`wx-cl-${surface}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={top} stopOpacity="0.88" />
          <stop offset="100%" stopColor={bot} stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <path
        d="M36 74 H204 C220 74 230 64 230 52 C230 40 220 31 206 31 C204 16 190 6 172 6 C158 6 146 13 140 24 C133 14 120 8 104 8 C82 8 64 22 60 40 C56 38 50 37 44 37 C24 37 10 49 10 61 C10 69 21 74 36 74 Z"
        fill={`url(#wx-cl-${surface})`}
        stroke={stroke}
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** Pointer-events-none weather particle & cloud layer (`placement="bottom"` restricts motion to the lower edge, Antigravity-style). */
export function WeatherBackdrop({
  surface = "dark",
  fixed = false,
  density = "normal",
  placement = "full",
  className = "",
}: {
  surface?: "dark" | "light";
  fixed?: boolean;
  density?: "normal" | "light";
  placement?: "full" | "bottom";
  className?: string;
}) {
  const motion = useMotionLevel();
  const { effectiveKind } = useCurrentWeather();
  if (motion === "off" || effectiveKind === "off") return null;

  const isRain = effectiveKind === "rain" || effectiveKind === "storm";
  const isCloud = effectiveKind === "fog" || effectiveKind === "cloudy";
  const list = density === "light" || placement === "bottom" ? PARTICLES_LIGHT : PARTICLES_FULL;

  return (
    <div
      className={`wx-backdrop ${className}`}
      data-kind={effectiveKind}
      data-surface={surface}
      data-fixed={fixed ? "true" : "false"}
      data-placement={placement}
      aria-hidden="true"
    >
      {effectiveKind === "storm" && motion === "full" && <div className="wx-storm-glow" />}
      {effectiveKind === "clear-day" && <div className="wx-sunbeam" />}

      {isCloud &&
        CLOUDS.map((cl, i) => (
          <div
            key={`cl-${i}`}
            className="wx-cloud"
            style={
              {
                "--wx-cy": `${cl.y}%`,
                "--wx-cw": `${cl.w}px`,
                "--wx-cd": `${cl.dur}s`,
                "--wx-cdl": `${cl.delay}s`,
                "--wx-co": String(effectiveKind === "fog" ? cl.op + 0.14 : cl.op),
              } as CSSProperties
            }
          >
            <CloudSilhouette surface={surface} />
          </div>
        ))}

      {list.map((p, i) => {
        const dur = isRain
          ? Math.max(0.75, (effectiveKind === "storm" ? 0.8 : 1.15) + (i % 5) * 0.18)
          : isCloud
            ? 6.5 + (i % 5) * 1.4
            : effectiveKind === "clear-night"
              ? 2.8 + (i % 5) * 0.8
              : p.dur;
        const style = {
          "--wx-x": `${p.x}%`,
          "--wx-y": `${p.y}%`,
          "--wx-s": `${p.size}px`,
          "--wx-len": `${p.len}px`,
          "--wx-d": `${dur.toFixed(2)}s`,
          "--wx-dl": `${(isRain ? -(i * 0.19) : p.delay).toFixed(2)}s`,
          "--wx-sway": `${p.sway}px`,
          "--wx-o": String(p.opacity),
        } as CSSProperties;
        return <span key={i} className="wx-particle" style={style} />;
      })}
    </div>
  );
}

/** Etched crystalline ice-frost, rain-dew, or warm sunlit corner filigree tuned for light & dark surfaces. */
function FrostCornerSvg({ tint, surface }: { tint: "ice" | "dew" | "gold"; surface: "dark" | "light" }) {
  const stroke =
    tint === "gold"
      ? surface === "light" ? "#c98b1c" : "#f5d388"
      : tint === "dew"
        ? surface === "light" ? "#2d6bb8" : "#a6d5ff"
        : surface === "light" ? "#4b7cb8" : "#dceeff";
  const fill =
    tint === "gold"
      ? surface === "light" ? "rgba(228, 168, 52, 0.24)" : "rgba(245, 211, 136, 0.2)"
      : tint === "dew"
        ? surface === "light" ? "rgba(56, 122, 204, 0.22)" : "rgba(155, 208, 255, 0.22)"
        : surface === "light" ? "rgba(90, 138, 198, 0.24)" : "rgba(220, 238, 255, 0.28)";
  return (
    <svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id={`wx-fg-${tint}-${surface}`} cx="0%" cy="100%" r="92%">
          <stop offset="0%" stopColor={fill} />
          <stop offset="65%" stopColor={fill} stopOpacity="0.28" />
          <stop offset="100%" stopColor={fill} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="120" height="80" fill={`url(#wx-fg-${tint}-${surface})`} />
      {tint === "ice" && (
        <g stroke={stroke} strokeLinecap="round" fill="none" opacity={surface === "light" ? 0.62 : 0.72}>
          <path d="M0 78 L36 50 M12 78 L58 62 M2 62 L26 36 M0 46 L18 24 M26 78 L76 70" strokeWidth="1.35" />
          <path d="M18 64 L14 54 M18 64 L27 64 M34 69 L30 62 M34 69 L42 68 M10 52 L17 48" strokeWidth="1" />
          <circle cx="22" cy="70" r="1.5" fill={stroke} />
          <circle cx="44" cy="72" r="1.2" fill={stroke} />
          <circle cx="14" cy="44" r="1.2" fill={stroke} />
          <circle cx="34" cy="56" r="1.1" fill={stroke} />
        </g>
      )}
      {tint === "dew" && (
        <g fill={stroke} opacity={surface === "light" ? 0.52 : 0.62}>
          <circle cx="14" cy="66" r="3.4" />
          <circle cx="28" cy="72" r="2.5" />
          <circle cx="46" cy="74" r="1.8" />
          <circle cx="10" cy="50" r="2.4" />
          <circle cx="24" cy="58" r="1.8" />
          <circle cx="38" cy="64" r="1.4" />
        </g>
      )}
      {tint === "gold" && (
        <g fill={stroke} opacity="0.5">
          <circle cx="18" cy="66" r="4.5" />
          <circle cx="38" cy="72" r="2.6" />
          <circle cx="12" cy="48" r="2.4" />
        </g>
      )}
    </svg>
  );
}

/**
 * Signature card / input-bar weather accent:
 *   - Top-edge organic snowdrift mound / beaded rain film / cloud-mist ridge / warm sunlit rim
 *   - Corner crystalline frost / dew / warm halo inside the card edges
 */
export function WeatherCardAccent({
  variant = "card",
  surface = "dark",
}: {
  variant?: "composer" | "card" | "arcade" | "auth";
  surface?: "dark" | "light";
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
    <div
      className="wx-card-accent"
      data-kind={effectiveKind}
      data-variant={variant}
      data-surface={surface}
      aria-hidden="true"
    >
      <div
        className={`wx-crest ${
          isSnow ? "wx-crest-snow" : isRain ? "wx-crest-rain" : isMist ? "wx-crest-mist" : "wx-crest-sun"
        }`}
      >
        {isSnow && (
          <svg viewBox="0 0 600 22" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id={`wx-snow-fill-${surface}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="68%" stopColor={surface === "light" ? "#d5e8fc" : "#d9ebff"} />
                <stop offset="100%" stopColor={surface === "light" ? "#9cc2ed" : "#b9d7f8"} />
              </linearGradient>
            </defs>
            <path
              d="M0 22 Q16 8 44 10 Q74 13 106 7 Q142 2 184 9 Q224 14 266 7 Q304 1 348 8 Q392 14 436 6 Q476 2 520 9 Q562 14 584 9 Q594 8 600 22 Z"
              fill={`url(#wx-snow-fill-${surface})`}
              stroke={surface === "light" ? "rgba(92, 144, 206, 0.55)" : "none"}
              strokeWidth={surface === "light" ? "1.2" : "0"}
            />
          </svg>
        )}

        {isRain && (
          <svg viewBox="0 0 600 18" preserveAspectRatio="none" width="100%" height="100%">
            <path
              d="M0 18 Q60 10 120 14 Q190 17 260 11 Q330 8 400 14 Q480 17 550 11 Q580 10 600 18 Z"
              fill={surface === "light" ? "rgba(56, 118, 198, 0.45)" : "rgba(168, 214, 255, 0.48)"}
            />
            <circle cx="96" cy="9" r="3.4" fill={surface === "light" ? "#3b7fd1" : "rgba(220, 242, 255, 0.9)"} />
            <circle cx="248" cy="7" r="2.8" fill={surface === "light" ? "#5594df" : "rgba(220, 242, 255, 0.85)"} />
            <circle cx="412" cy="9" r="3.5" fill={surface === "light" ? "#3b7fd1" : "rgba(220, 242, 255, 0.9)"} />
            <circle cx="518" cy="8" r="2.6" fill={surface === "light" ? "#5594df" : "rgba(220, 242, 255, 0.8)"} />
          </svg>
        )}

        {isMist && (
          <svg viewBox="0 0 600 22" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id={`wx-mist-fill-${surface}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={surface === "light" ? "#b6cbe6" : "#dceaff"} stopOpacity="0.82" />
                <stop offset="100%" stopColor={surface === "light" ? "#7d9fc9" : "#9dbbe0"} stopOpacity="0.48" />
              </linearGradient>
            </defs>
            <path
              d="M0 22 Q45 9 96 12 Q152 4 218 11 Q280 2 346 10 Q412 4 476 12 Q536 7 600 22 Z"
              fill={`url(#wx-mist-fill-${surface})`}
              stroke={surface === "light" ? "rgba(86, 122, 168, 0.48)" : "rgba(224, 238, 255, 0.4)"}
              strokeWidth="1.2"
            />
          </svg>
        )}

        {(isSun || effectiveKind === "clear-night") && (
          <svg viewBox="0 0 600 14" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id={`wx-rim-${effectiveKind}-${surface}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="transparent" />
                <stop offset="25%" stopColor={isSun ? (surface === "light" ? "rgba(226, 162, 42, 0.72)" : "rgba(255, 224, 144, 0.75)") : (surface === "light" ? "rgba(74, 118, 184, 0.65)" : "rgba(205, 230, 255, 0.62)")} />
                <stop offset="50%" stopColor={isSun ? (surface === "light" ? "rgba(244, 186, 62, 0.95)" : "rgba(255, 244, 198, 0.95)") : (surface === "light" ? "rgba(110, 156, 224, 0.9)" : "rgba(235, 246, 255, 0.88)")} />
                <stop offset="75%" stopColor={isSun ? (surface === "light" ? "rgba(226, 162, 42, 0.72)" : "rgba(255, 224, 144, 0.75)") : (surface === "light" ? "rgba(74, 118, 184, 0.65)" : "rgba(205, 230, 255, 0.62)")} />
                <stop offset="100%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <rect x="0" y="8" width="600" height="5" rx="2.5" fill={`url(#wx-rim-${effectiveKind}-${surface})`} />
          </svg>
        )}
      </div>

      <div className="wx-corners">
        <div className="wx-frost-bl">
          <FrostCornerSvg tint={cornerTint} surface={surface} />
        </div>
        <div className="wx-frost-tr">
          <FrostCornerSvg tint={cornerTint} surface={surface} />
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
  { id: "cloudy", label: "Cloudy" },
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

/** Compact live Hanoi weather status pill with an optional 1-click switcher. */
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
