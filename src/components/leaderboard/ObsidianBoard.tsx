/**
 * Flagship Gemini / Antigravity Obsidian Leaderboard.
 *
 * One responsive, animation-rich dark glass board built for every surface:
 *  - Students on phones and tablets (pinned "Your Standing" hero card, gliding category tabs, smooth rank shifts)
 *  - Teachers in class (selection checkboxes, one-tap +5 / +10 / +25 live awarding, economy support, Spotlight #1)
 *  - Classroom projectors (fullscreen obsidian stage, 60fps weather + prismatic shockwaves, rolling digit odometers)
 *
 * Zero emoji; every score and rank comes from the server (`leaderboard_json`).
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Sparkles, Star, Trophy } from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { LogSpendButton } from "@/components/shared/EconomyActions";
import type { BoardEntry, PodiumBoardProps } from "@/components/shared/PodiumBoard";
import { WeatherPill } from "@/components/fx/WeatherAtmosphere";
import { useMotionLevel } from "@/components/fx/motion";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { getAvatarUrl, getRandomAvatarUrl } from "@/lib/avatars";
import { awardPoints } from "@/lib/pointsHelper";
import { soundManager } from "@/lib/soundManager";
import { cn } from "@/lib/utils";
import type { WeatherKind } from "@/lib/weather/currentWeather";
import { BOARD_CATEGORIES, type BoardCategory, type BoardExtras, type BoardRow } from "./types";
import "./obsidian-board.css";

export interface ObsidianBoardProps extends PodiumBoardProps {
  /** Class name shown in the obsidian header. */
  title?: string;
  /** e.g. "December 2026" or "This week". */
  periodLabel?: string;
  /** Server-ranked rows for the active category tab. */
  rows: BoardRow[];
  extras?: BoardExtras;
  activeCategory?: BoardCategory["key"] | null;
  onCategoryChange?: (key: BoardCategory["key"] | null) => void;
  /** Full-viewport classroom projector presentation. */
  fullscreen?: boolean;
  /** Optional demo-only quick award override (used by /board-preview/obsidian). */
  onDemoAward?: (studentId: string, amount: number) => void;
}

const GEMINI_ACCENTS = ["#4285f4", "#9b72cb", "#6de3ff", "#8ab4f8", "#c4a7ff", "#7ce8ff"];

function accentFor(row: BoardRow, index: number): string {
  if (row.rank === 1) return "#4285f4";
  if (row.rank === 2) return "#9b72cb";
  if (row.rank === 3) return "#6de3ff";
  return GEMINI_ACCENTS[index % GEMINI_ACCENTS.length];
}

function formatPoints(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function padRank(rank: number): string {
  if (!rank || rank <= 0) return "\u2013";
  return rank < 10 ? `0${rank}` : String(rank);
}

/* ---------------------------------------------------------------- SVG motifs */

function GeminiStar({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={cn("obs-star shrink-0", className)} aria-hidden="true">
      <defs>
        <linearGradient id="obs-gstar" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6de3ff" />
          <stop offset="48%" stopColor="#9b72cb" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.2 C12.95 7.9 16.1 11.05 22.8 12 C16.1 12.95 12.95 16.1 12 22.8 C11.05 16.1 7.9 12.95 1.2 12 C7.9 11.05 11.05 7.9 12 1.2 Z"
        fill="url(#obs-gstar)"
      />
    </svg>
  );
}

function DockWeatherCap({ kind }: { kind: WeatherKind | "off" }) {
  if (kind === "snow") {
    return (
      <div className="obs-drift pointer-events-none absolute -top-3.5 left-3.5 right-3.5" aria-hidden="true">
        <svg viewBox="0 0 900 20" preserveAspectRatio="none" className="block h-4 w-full">
          <defs>
            <linearGradient id="obs-sdg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f2f7ff" />
              <stop offset="68%" stopColor="#dce9fb" />
              <stop offset="100%" stopColor="#bed5f2" />
            </linearGradient>
          </defs>
          <path
            d="M0 20 Q22 7 58 10 Q105 14 152 6 Q204 2 260 9 Q315 14 374 6 Q436 2 502 9 Q562 14 624 6 Q688 2 752 10 Q810 14 858 7 Q884 6 900 20 Z"
            fill="url(#obs-sdg)"
          />
        </svg>
      </div>
    );
  }
  if (kind === "rain" || kind === "storm") {
    return (
      <div className="pointer-events-none absolute -top-2 left-3.5 right-3.5" aria-hidden="true">
        <svg viewBox="0 0 900 12" preserveAspectRatio="none" className="block h-2.5 w-full">
          <path d="M0 12 Q150 5 300 8 Q450 11 600 6 Q750 4 900 12 Z" fill="rgba(128,204,255,0.34)" />
          <circle cx="170" cy="6" r="2.2" fill="#e0f4ff" />
          <circle cx="470" cy="5" r="2" fill="#e0f4ff" />
          <circle cx="710" cy="6" r="2.4" fill="#e0f4ff" />
        </svg>
      </div>
    );
  }
  if (kind === "cloudy" || kind === "fog") {
    return (
      <div className="pointer-events-none absolute -top-2.5 left-3.5 right-3.5" aria-hidden="true">
        <svg viewBox="0 0 900 14" preserveAspectRatio="none" className="block h-3 w-full">
          <path d="M0 14 Q120 3 260 8 Q410 12 560 4 Q710 1 830 8 Q870 9 900 14 Z" fill="rgba(200,222,252,0.22)" />
        </svg>
      </div>
    );
  }
  return null;
}

function FrostEtch({ mirror = false }: { mirror?: boolean }) {
  return (
    <svg
      viewBox="0 0 156 92"
      width="144"
      height="84"
      className={cn(
        "pointer-events-none absolute opacity-85",
        mirror ? "right-0 top-0 rotate-180" : "bottom-0 left-0",
      )}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="obs-frg" cx="0%" cy="100%" r="92%">
          <stop offset="0%" stopColor="rgba(232,244,255,0.28)" />
          <stop offset="52%" stopColor="rgba(196,224,255,0.08)" />
          <stop offset="100%" stopColor="rgba(196,224,255,0)" />
        </radialGradient>
      </defs>
      <rect width="156" height="92" fill="url(#obs-frg)" />
      <g stroke="rgba(236,246,255,0.58)" strokeLinecap="round" fill="none">
        <path d="M0 90 L52 54 M14 90 L82 68 M3 72 L38 38 M0 52 L24 24 M36 90 L108 80 M6 84 L62 60" strokeWidth="0.9" />
        <path d="M26 72 L20 60 M26 72 L38 72 M50 78 L45 69 M50 78 L62 77 M14 56 L24 51 M36 52 L32 43" strokeWidth="0.68" />
        <circle cx="32" cy="80" r="1.1" fill="#fff" />
        <circle cx="64" cy="82" r="0.95" fill="#fff" />
        <circle cx="20" cy="48" r="0.85" fill="#fff" />
        <circle cx="48" cy="61" r="0.85" fill="#fff" />
      </g>
    </svg>
  );
}

/* ----------------------------------------------------- Odometer digit drum */

function OdometerNumber({ value, animate }: { value: number; animate: boolean }) {
  const formatted = formatPoints(value);
  const [settled, setSettled] = useState(!animate);

  useEffect(() => {
    if (!animate) {
      setSettled(true);
      return;
    }
    setSettled(false);
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, [formatted, animate]);

  return (
    <span className="obs-odo-wrap" aria-label={formatted}>
      {formatted.split("").map((ch, idx) => {
        if (ch < "0" || ch > "9") {
          return (
            <span key={`${idx}-${ch}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        const digit = Number(ch);
        const startDigit = settled ? digit : (digit + 7) % 10;
        return (
          <span key={`${idx}-${formatted.length}`} className="obs-odo-col" aria-hidden="true">
            <span
              className="obs-odo-strip"
              style={{
                transform: `translateY(${-startDigit * 1.05}em)`,
                transitionDelay: `${idx * 32}ms`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/* ----------------------------------------------------- Avatar Progress Ring */

function AvatarRing({
  row,
  color,
  size = 44,
}: {
  row: BoardRow;
  color: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getAvatarUrl(row.avatarUrl) || getRandomAvatarUrl(row.studentId);
  const pct = Math.min(100, Math.max(16, row.levelPct || 35)) / 100;
  const r = size / 2 - 2.5;
  const c = 2 * Math.PI * r;
  const off = c * (1 - pct);
  const innerSize = size - 8;

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={off.toFixed(1)}
          style={{ filter: `drop-shadow(0 0 6px ${color}aa)` }}
        />
      </svg>
      <div
        className="flex items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold tracking-tight text-white"
        style={{
          width: innerSize,
          height: innerSize,
          background: "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.18), rgba(14,18,28,0.92))",
        }}
      >
        {src && !imgFailed ? (
          <img
            src={src}
            alt=""
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{row.initial}</span>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------- 120fps Canvas FX & Weather Engine */

interface BurstController {
  fire: (x: number, y: number) => void;
}

/**
 * High-refresh (120fps / ProMotion / 144Hz) frame-rate-independent light & weather engine.
 * Driven by performance.now() delta-time (`dt`) with exponential spring damping so motion
 * scales effortlessly to 120Hz+ displays without speeding up or dropping smoothness.
 */
function ObsidianCanvas({
  weatherKind,
  enabled,
  controllerRef,
}: {
  weatherKind: WeatherKind | "off";
  enabled: boolean;
  controllerRef: React.MutableRefObject<BurstController | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) {
      controllerRef.current = null;
      return;
    }
    const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true }) ?? canvas.getContext("2d");
    if (!ctx) return;

    type Particle = {
      x: number;
      y: number;
      depth: number;
      r: number;
      vx: number;
      vy: number;
      phase: number;
      alpha: number;
    };
    type Spark = {
      x: number;
      y: number;
      px: number;
      py: number;
      vx: number;
      vy: number;
      r: number;
      life: number;
      decayRate: number;
      color: string;
    };
    type Ring = { x: number; y: number; r: number; maxR: number; alpha: number; width: number };
    type Splash = { x: number; y: number; r: number; maxR: number; alpha: number };

    const sparks: Spark[] = [];
    const rings: Ring[] = [];
    const splashes: Splash[] = [];
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;
    let lastNow = performance.now();
    let elapsed = 0;

    const palette = ["#4285f4", "#9b72cb", "#6de3ff", "#d96570", "#ffffff"];

    const initParticles = (w: number, h: number) => {
      particles = [];
      if (weatherKind === "off") return;
      const isRain = weatherKind === "rain" || weatherKind === "storm";
      const isCloud = weatherKind === "cloudy" || weatherKind === "fog";
      const count = weatherKind === "snow" ? 84 : isRain ? 92 : isCloud ? 24 : 56;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          depth,
          r: weatherKind === "snow" ? 0.85 + depth * 2.15 : isCloud ? 52 + depth * 68 : 0.75 + depth * 1.4,
          // Units in pixels per second (frame-rate independent at 60Hz / 120Hz / 144Hz)
          vx: isRain ? -(90 + depth * 105) : isCloud ? 10 + depth * 16 : (Math.random() - 0.5) * 18,
          vy: isRain ? 460 + depth * 460 : weatherKind === "snow" ? 22 + depth * 64 : weatherKind === "clear-day" ? -(10 + depth * 16) : 0,
          phase: Math.random() * Math.PI * 2,
          alpha: isCloud ? 0.032 + depth * 0.048 : 0.22 + depth * 0.65,
        });
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initParticles(width, height);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    controllerRef.current = {
      fire(cx: number, cy: number) {
        // Dual concentric Gemini prismatic shockwave rings
        rings.push({ x: cx, y: cy, r: 14, maxR: 295, alpha: 0.95, width: 2.2 });
        rings.push({ x: cx, y: cy, r: 6, maxR: 210, alpha: 0.65, width: 1.2 });
        for (let i = 0; i < 40; i++) {
          const ang = (Math.PI * 2 * i) / 40 + (Math.random() - 0.5) * 0.22;
          const spd = 120 + Math.random() * 290;
          const sx = cx + (Math.random() - 0.5) * 28;
          const sy = cy + (Math.random() - 0.5) * 18;
          sparks.push({
            x: sx,
            y: sy,
            px: sx,
            py: sy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 36,
            r: 1.2 + Math.random() * 2.2,
            life: 1,
            decayRate: 0.95 + Math.random() * 0.85,
            color: palette[i % palette.length],
          });
        }
      },
    };

    const tick = (now: number) => {
      // Exact high-refresh delta time (clamped for tab-switch safety)
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;
      ctx.clearRect(0, 0, width, height);

      // Subtle autonomous volumetric light filament sweeping smoothly across the stage
      const beamX = ((Math.sin(elapsed * 0.22) + 1) * 0.5) * width;
      const beamGrad = ctx.createRadialGradient(beamX, height * 0.12, 10, beamX, height * 0.12, Math.max(width * 0.42, 260));
      beamGrad.addColorStop(0, "rgba(109, 227, 255, 0.045)");
      beamGrad.addColorStop(0.5, "rgba(155, 114, 203, 0.022)");
      beamGrad.addColorStop(1, "rgba(66, 133, 244, 0)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        if (weatherKind === "snow") {
          const curl =
            Math.sin(elapsed * 0.95 + p.phase) * (15 + p.depth * 22) +
            Math.cos(elapsed * 0.42 + p.phase * 1.7) * (6 + p.depth * 9);
          p.x += (p.vx + curl) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 8) { p.y = -8; p.x = Math.random() * width; }
          if (p.x < -8) p.x = width + 8;
          if (p.x > width + 8) p.x = -8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(235, 245, 255, ${p.alpha.toFixed(2)})`;
          if (p.depth > 0.72) {
            ctx.shadowBlur = 9;
            ctx.shadowColor = "rgba(180,224,255,0.78)";
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.fill();
        } else if (weatherKind === "rain" || weatherKind === "storm") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > height - 48 && p.depth > 0.6 && splashes.length < 18 && Math.random() < dt * 8) {
            splashes.push({ x: p.x, y: height - 50, r: 1, maxR: 7 + p.depth * 7, alpha: 0.45 });
          }
          if (p.y > height + 26) { p.y = -26; p.x = Math.random() * (width + 140); }
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
          ctx.strokeStyle = `rgba(154, 214, 255, ${(p.alpha * 0.68).toFixed(2)})`;
          ctx.lineWidth = 0.8 + p.depth * 0.85;
          ctx.stroke();
        } else if (weatherKind === "cloudy" || weatherKind === "fog") {
          p.x += p.vx * dt;
          if (p.x - p.r > width + 30) p.x = -p.r - 30;
          const g = ctx.createRadialGradient(p.x, p.y * 0.58, 4, p.x, p.y * 0.58, p.r);
          g.addColorStop(0, `rgba(196, 220, 255, ${p.alpha.toFixed(3)})`);
          g.addColorStop(1, "rgba(196, 220, 255, 0)");
          ctx.shadowBlur = 0;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y * 0.58, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (weatherKind === "clear-day") {
          p.x += Math.sin(elapsed * 0.65 + p.phase) * 14 * dt;
          p.y += p.vy * dt;
          if (p.y < -10) { p.y = height + 10; p.x = Math.random() * width; }
          ctx.shadowBlur = p.depth > 0.7 ? 7 : 0;
          ctx.shadowColor = "rgba(255, 226, 158, 0.72)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 236, 186, ${(p.alpha * 0.74).toFixed(2)})`;
          ctx.fill();
        } else if (weatherKind === "clear-night") {
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * (0.75 + p.depth) + p.phase));
          ctx.shadowBlur = p.depth > 0.75 ? 6 : 0;
          ctx.shadowColor = "rgba(140,210,255,0.82)";
          ctx.beginPath();
          ctx.arc(p.x, p.y * 0.72, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(225, 240, 255, ${(p.alpha * tw).toFixed(2)})`;
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;

      // Rain micro-splashes along top of bottom dock
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i];
        sp.r += (sp.maxR - sp.r) * (1 - Math.exp(-8 * dt));
        sp.alpha *= Math.exp(-6.5 * dt);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.32, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(180, 232, 255, ${sp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (sp.alpha < 0.02) splashes.splice(i, 1);
      }

      // Exponentially damped prismatic shockwave rings
      const ringEase = 1 - Math.exp(-5.4 * dt);
      const ringFade = Math.exp(-4.3 * dt);
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.r += (ring.maxR - ring.r) * ringEase;
        ring.alpha *= ringFade;
        const grad = ctx.createLinearGradient(ring.x - ring.r, ring.y, ring.x + ring.r, ring.y);
        grad.addColorStop(0, `rgba(66,133,244,${ring.alpha.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(155,114,203,${ring.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(109,227,255,${ring.alpha.toFixed(3)})`);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = ring.width;
        ctx.stroke();
        if (ring.alpha < 0.02) rings.splice(i, 1);
      }

      // Celebratory 120fps Gemini light motes with tapered velocity trails
      const sparkDrag = Math.exp(-2.2 * dt);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.px = sp.x;
        sp.py = sp.y;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= sparkDrag;
        sp.vy *= sparkDrag;
        sp.life -= sp.decayRate * dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.shadowBlur = 11;
        ctx.shadowColor = sp.color;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(0.8, sp.r * sp.life);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sp.px, sp.py);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(0.6, sp.r * 0.55 * sp.life), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controllerRef.current = null;
    };
  }, [weatherKind, enabled, controllerRef]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true" />;
}

/* ----------------------------------------------------------- Main Component */

export function ObsidianBoard({
  title = "Standings",
  periodLabel = "",
  rows,
  entries,
  activeCategory = null,
  onCategoryChange,
  fullscreen = false,
  classId,
  currentStudentId,
  canManagePoints,
  isEconomyMode,
  economyCash,
  pendingByStudent,
  selectedStudents,
  onToggleSelect,
  onOpenAnalytics,
  monitorStudentId,
  periodNote,
  onDemoAward,
}: ObsidianBoardProps) {
  const queryClient = useQueryClient();
  const motionLevel = useMotionLevel();
  const animate = motionLevel !== "off";
  const { effectiveKind } = useCurrentWeather();

  const stageRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<BurstController | null>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const [tabPill, setTabPill] = useState<{ left: number; width: number } | null>(null);

  const [spotlight, setSpotlight] = useState(false);
  const [replaySeed, setReplaySeed] = useState(0);
  const [quickAmt, setQuickAmt] = useState<5 | 10 | 25>(10);
  const [awardingId, setAwardingId] = useState<string | null>(null);
  const [awardFlash, setAwardFlash] = useState<{ id: string; amt: number; key: number } | null>(null);
  const [takeoverToast, setTakeoverToast] = useState<{ text: string; key: number } | null>(null);

  // Map BoardEntry by studentId for analytics & economy callbacks
  const entryById = useMemo(() => new Map<string, BoardEntry>(entries.map((e) => [e.student_id, e])), [entries]);

  // Split ranked podium (top 3 with rank > 0) and everyone else
  const top3 = useMemo(() => rows.filter((r) => r.rank > 0).slice(0, 3), [rows]);
  const rest = useMemo(() => {
    const topIds = new Set(top3.map((r) => r.studentId));
    return rows.filter((r) => !topIds.has(r.studentId));
  }, [rows, top3]);

  const maxPts = useMemo(() => Math.max(1, rows[0]?.points ?? 1), [rows]);
  const totalPts = useMemo(() => rows.reduce((s, r) => s + (r.points || 0), 0), [rows]);

  // Viewer's own student (for Student Phone / Family pinned "Your Standing" card)
  const selfIdx = useMemo(() => {
    if (currentStudentId) {
      const idx = rows.findIndex((r) => r.studentId === currentStudentId);
      if (idx >= 0) return idx;
    }
    return rows.findIndex((r) => r.isSelf);
  }, [rows, currentStudentId]);
  const selfRow = selfIdx >= 0 ? rows[selfIdx] : null;
  const aheadRow = selfIdx > 0 ? rows[selfIdx - 1] : null;
  const gapToAhead = aheadRow && selfRow ? Math.max(0, Math.round((aheadRow.points - selfRow.points) * 10) / 10) : 0;

  const fireBurstForStudent = useCallback((studentId: string) => {
    const stage = stageRef.current;
    const ctrl = burstRef.current;
    if (!stage || !ctrl) return;
    const el = stage.querySelector<HTMLElement>(`[data-obs-id="${studentId}"]`);
    if (!el) return;
    const sr = stage.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    ctrl.fire(er.left - sr.left + er.width * 0.5, er.top - sr.top + er.height * 0.45);
  }, []);

  // Detect live point increases & rank overtakes (realtime updates, voice awards, quick awards)
  const prevSnapshotRef = useRef<{
    tabKey: string;
    points: Map<string, number>;
    leaderId: string | null;
  }>({ tabKey: "", points: new Map(), leaderId: null });

  useEffect(() => {
    const tabKey = `${classId}:${activeCategory ?? "all"}:${periodLabel}`;
    const prev = prevSnapshotRef.current;

    if (prev.tabKey === tabKey && prev.points.size > 0) {
      const newLeader = top3[0] ?? null;
      let bestGainer: { row: BoardRow; delta: number } | null = null;
      for (const r of rows) {
        const old = prev.points.get(r.studentId);
        if (old != null && r.points > old) {
          const delta = Math.round((r.points - old) * 10) / 10;
          if (!bestGainer || delta > bestGainer.delta) bestGainer = { row: r, delta };
        }
      }
      if (bestGainer) {
        const key = Date.now();
        setAwardFlash({ id: bestGainer.row.studentId, amt: bestGainer.delta, key });
        const tookLead = newLeader && newLeader.studentId === bestGainer.row.studentId && prev.leaderId && prev.leaderId !== newLeader.studentId;
        setTakeoverToast({
          text: tookLead
            ? `New Leader \u00b7 ${bestGainer.row.name} takes #1`
            : `${bestGainer.row.name} earned +${formatPoints(bestGainer.delta)} pts`,
          key,
        });
        window.setTimeout(() => fireBurstForStudent(bestGainer!.row.studentId), 90);
      }
    }

    prevSnapshotRef.current = {
      tabKey,
      points: new Map(rows.map((r) => [r.studentId, r.points])),
      leaderId: top3[0]?.studentId ?? null,
    };
  }, [rows, top3, classId, activeCategory, periodLabel, fireBurstForStudent]);

  // Clear transient award flash / toast after their animations complete
  useEffect(() => {
    if (!awardFlash) return;
    const t = window.setTimeout(() => setAwardFlash(null), 1800);
    return () => window.clearTimeout(t);
  }, [awardFlash]);

  useEffect(() => {
    if (!takeoverToast) return;
    const t = window.setTimeout(() => setTakeoverToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [takeoverToast]);

  // Measure sliding frosted pill for category tabs
  const measureTabPill = useCallback(() => {
    const bar = tabBarRef.current;
    if (!bar) return;
    const active = bar.querySelector<HTMLElement>('[data-active="true"]');
    if (active) {
      setTabPill({ left: active.offsetLeft, width: active.offsetWidth });
    }
  }, []);

  useLayoutEffect(() => {
    measureTabPill();
    window.addEventListener("resize", measureTabPill);
    return () => window.removeEventListener("resize", measureTabPill);
  }, [measureTabPill, activeCategory]);

  // Pointer-reactive glass spotlight
  const handleMouseMove = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--obs-mx", `${((e.clientX - rect.left) / Math.max(1, rect.width)) * 100}%`);
    el.style.setProperty("--obs-my", `${((e.clientY - rect.top) / Math.max(1, rect.height)) * 100}%`);
  }, []);

  // Teacher one-tap live award (+5 / +10 / +25)
  const handleQuickAward = useCallback(
    async (row: BoardRow, e: ReactMouseEvent) => {
      e.stopPropagation();
      if (awardingId) return;
      if (onDemoAward) {
        onDemoAward(row.studentId, quickAmt);
        return;
      }
      setAwardingId(row.studentId);
      try {
        await awardPoints({
          studentIds: [row.studentId],
          classId,
          skill: "participation",
          points: quickAmt,
          notes: "Live class board award",
          allowOffline: true,
        });
        soundManager.play("success");
        fireBurstForStudent(row.studentId);
        const key = Date.now();
        setAwardFlash({ id: row.studentId, amt: quickAmt, key });
        queryClient.invalidateQueries({ queryKey: ["class-board", classId] });
        queryClient.invalidateQueries({ queryKey: ["monthly-leader"] });
        queryClient.invalidateQueries({ queryKey: ["student-points"] });
        queryClient.invalidateQueries({ queryKey: ["point-history"] });
      } catch (err) {
        sonnerToast.error(err instanceof Error ? err.message : "Could not award points right now.");
      } finally {
        setAwardingId(null);
      }
    },
    [awardingId, onDemoAward, classId, quickAmt, fireBurstForStudent, queryClient],
  );

  const openStudent = useCallback(
    (studentId: string) => {
      const entry = entryById.get(studentId);
      if (entry) onOpenAnalytics(entry);
    },
    [entryById, onOpenAnalytics],
  );

  const toggleSpotlight = useCallback(() => {
    setSpotlight((prev) => {
      const next = !prev;
      if (next && top3[0]) {
        window.setTimeout(() => fireBurstForStudent(top3[0].studentId), 80);
      }
      return next;
    });
  }, [top3, fireBurstForStudent]);

  const showFrostCorners = effectiveKind === "snow" || effectiveKind === "clear-night";

  // Arrange top 3 on desktop as #2 (left), #1 (elevated center), #3 (right)
  const desktopOrder = useMemo(() => {
    if (top3.length < 2) return top3.map((r, i) => ({ row: r, slot: i + 1 }));
    if (top3.length === 2) return [{ row: top3[1], slot: 2 }, { row: top3[0], slot: 1 }];
    return [
      { row: top3[1], slot: 2 },
      { row: top3[0], slot: 1 },
      { row: top3[2], slot: 3 },
    ];
  }, [top3]);

  return (
    <div
      ref={stageRef}
      data-hec-board=""
      data-spotlight={spotlight ? "true" : "false"}
      data-motion={animate ? "full" : "off"}
      onMouseMove={handleMouseMove}
      className={cn(
        "obs-root w-full overflow-hidden border border-white/[0.09] p-4 sm:p-6",
        fullscreen ? "flex min-h-full flex-col justify-between rounded-none border-0 p-6 sm:p-8" : "rounded-[24px] shadow-[0_28px_80px_rgba(0,0,0,0.6)]",
      )}
    >
      {/* Volumetric Gemini Nebula + Precision Grid + Cursor Spotlight + 60fps Canvas FX */}
      <div className="obs-nebula-1 pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="obs-nebula-2 pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="obs-nebula-3 pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="obs-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="obs-spotlight pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="obs-spotlight-cone absolute inset-0 z-10" aria-hidden="true" />
      <ObsidianCanvas weatherKind={effectiveKind} enabled={animate} controllerRef={burstRef} />

      {/* Takeover / Award Celebration Toast */}
      {takeoverToast && (
        <div
          key={takeoverToast.key}
          className="obs-toast obs-dock absolute left-1/2 top-4 z-40 flex items-center gap-2 whitespace-nowrap rounded-full border border-[#6de3ff]/45 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_0_32px_rgba(109,227,255,0.3)]"
          role="status"
          aria-live="polite"
        >
          <GeminiStar size={14} />
          <span>{takeoverToast.text}</span>
        </div>
      )}

      <div className="relative z-10 flex flex-1 flex-col">
        {/* Top Obsidian Header */}
        <div className="obs-dim flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="obs-card flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
              <GeminiStar size={18} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a95b0]">
                Happy English Club{periodLabel ? ` \u00b7 ${periodLabel}` : ""}
              </div>
              <h3 className="truncate font-display text-lg font-bold tracking-[-0.025em] text-white sm:text-[22px]">
                {title}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <WeatherPill allowOverride className="border-white/[0.12] bg-white/[0.06] text-[#ced8ee] hover:bg-white/[0.12]" />
            {top3.length > 0 && (
              <button
                type="button"
                onClick={toggleSpotlight}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6de3ff]",
                  spotlight
                    ? "border-[#6de3ff]/60 bg-[#6de3ff]/20 text-white"
                    : "border-white/[0.12] bg-white/[0.06] text-[#ced8ee] hover:bg-white/[0.12] hover:text-white",
                )}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{spotlight ? "Exit spotlight" : "Spotlight #1"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSpotlight(false);
                setReplaySeed((k) => k + 1);
              }}
              aria-label="Replay entrance animation"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-1 font-medium text-[#ced8ee] transition-colors hover:bg-white/[0.12] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6de3ff]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Replay</span>
            </button>
          </div>
        </div>

        {periodNote && (
          <p className="obs-dim mb-3 text-center text-xs text-[#95a2be]">
            {periodNote}: fair to children who joined part-way.
          </p>
        )}

        {/* Gliding Precision Category Tabs */}
        {onCategoryChange && (
          <div
            ref={tabBarRef}
            role="tablist"
            aria-label="Leaderboard categories"
            className="obs-dim relative mb-5 flex items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.035] p-1 text-xs"
          >
            {tabPill && (
              <div
                className="obs-tab-pill"
                style={{ left: tabPill.left, width: tabPill.width }}
                aria-hidden="true"
              />
            )}
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === null}
              data-active={activeCategory === null ? "true" : "false"}
              onClick={() => onCategoryChange(null)}
              className={cn(
                "relative z-10 min-h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition-colors",
                activeCategory === null ? "text-white" : "text-[#8b96b0] hover:text-white/90",
              )}
            >
              Overall
            </button>
            {BOARD_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => onCategoryChange(cat.key)}
                  className={cn(
                    "relative z-10 min-h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition-colors",
                    active ? "text-white" : "text-[#8b96b0] hover:text-white/90",
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State */}
        {rows.length === 0 ? (
          <div className="obs-card my-4 grid min-h-[240px] place-items-center rounded-2xl p-8 text-center">
            <div>
              <Trophy className="mx-auto mb-3 h-10 w-10 text-[#6e7a96]" aria-hidden="true" />
              <p className="font-display text-lg font-semibold text-white">Nothing on the board yet</p>
              <p className="mt-1 text-sm text-[#8d98b2]">Points awarded in this period will show up here.</p>
            </div>
          </div>
        ) : (
          <div key={replaySeed}>
            {/* Student / Family Pinned "Your Standing" Hero Card */}
            {selfRow && !canManagePoints && (
              <button
                type="button"
                onClick={() => openStudent(selfRow.studentId)}
                className="obs-dim obs-enter mb-4 block w-full rounded-2xl border border-[#6de3ff]/35 bg-gradient-to-br from-[#4285f4]/15 via-[#9b72cb]/10 to-[#0c101a]/90 p-3.5 text-left shadow-[0_12px_36px_rgba(66,133,244,0.16)] transition hover:border-[#6de3ff]/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6de3ff]"
                style={{ ["--obs-d" as string]: "0.03s" }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8ceaff]">
                    <GeminiStar size={13} />
                    Your Standing
                  </span>
                  <span className="text-[11px] font-medium tabular-nums text-[#b9c4dc]">
                    {selfRow.rank > 0 ? `Rank #${selfRow.rank} of ${rows.length}` : "No points yet"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarRing row={selfRow} color="#6de3ff" size={42} />
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-semibold text-white">{selfRow.name}</div>
                      <div className="truncate text-xs text-[#9aa6c1]">
                        {aheadRow
                          ? gapToAhead === 0
                            ? `Tied with ${aheadRow.name}`
                            : `${formatPoints(gapToAhead)} pts to pass ${aheadRow.name}`
                          : selfRow.rank === 1
                            ? "Holding #1 in class"
                            : "Earn your first points to climb"}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display text-2xl font-bold tracking-tight text-white">
                      <OdometerNumber value={selfRow.points} animate={animate} />
                    </div>
                    {selfRow.level > 0 && (
                      <div className="text-[10px] text-[#8b96b0]">Level {selfRow.level}</div>
                    )}
                  </div>
                </div>
                <div className="obs-filament-track mt-3">
                  <div
                    className="obs-filament-fill"
                    style={{ width: `${Math.max(10, Math.round((selfRow.points / maxPts) * 100))}%` }}
                  />
                </div>
              </button>
            )}

            {/* Top 3 Sculpted Monolith Podium */}
            {top3.length > 0 && (
              <div className="mb-4 grid grid-cols-1 gap-3.5 sm:grid-cols-11 sm:items-stretch">
                {desktopOrder.map(({ row, slot }) => {
                  const isFirst = slot === 1;
                  const accent = accentFor(row, slot - 1);
                  const isSelected = selectedStudents.has(row.studentId);
                  const isAwarded = awardFlash?.id === row.studentId;
                  const isSelf = currentStudentId ? currentStudentId === row.studentId : !!row.isSelf;
                  const cash = economyCash?.get(row.studentId) ?? 0;
                  const pending = pendingByStudent.get(row.studentId) ?? 0;
                  const delay = isFirst ? "0.06s" : slot === 2 ? "0.16s" : "0.24s";

                  // Mobile puts #1 first, #2 second, #3 third; sm+ uses #2 left, #1 center, #3 right
                  const orderClass = isFirst
                    ? "order-1 sm:order-2 sm:col-span-5 sm:-translate-y-1.5"
                    : slot === 2
                      ? "order-2 sm:order-1 sm:col-span-3 sm:mt-2"
                      : "order-3 sm:order-3 sm:col-span-3 sm:mt-2";

                  const cardBody = (
                    <div
                      onClick={() => openStudent(row.studentId)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openStudent(row.studentId);
                        }
                      }}
                      className={cn(
                        "relative flex h-full cursor-pointer flex-col justify-between p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#6de3ff]",
                        isAwarded && "obs-flash",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {canManagePoints && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSelect({ id: row.studentId, name: row.name, avatarUrl: row.avatarUrl }, e);
                              }}
                            >
                              <Checkbox
                                checked={isSelected}
                                aria-label={`Select ${row.name}`}
                                className="h-4 w-4 rounded border-white/30 data-[state=checked]:border-[#6de3ff] data-[state=checked]:bg-[#6de3ff] data-[state=checked]:text-[#040509]"
                              />
                            </span>
                          )}
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]",
                              isFirst ? "obs-gem-text" : "text-[#8f9ab3]",
                            )}
                          >
                            {isFirst ? (
                              <GeminiStar size={15} />
                            ) : (
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
                              />
                            )}
                            {row.tied ? `Tied \u00b7 ${padRank(row.rank)}` : isFirst ? "Leader \u00b7 01" : `Rank ${padRank(row.rank)}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(row.isMonitor || monitorStudentId === row.studentId) && (
                            <span
                              title="Class monitor"
                              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4285f4]/25 text-[#9bc5ff] ring-1 ring-[#6de3ff]/40"
                            >
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                            </span>
                          )}
                          {row.level > 0 && (
                            <span className="rounded-full border border-white/[0.09] bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#b4bfd8]">
                              Lvl {row.level}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="my-3.5 flex items-center gap-3">
                        <AvatarRing row={row} color={accent} size={isFirst ? 50 : 42} />
                        <div className="min-w-0 flex-1">
                          <div
                            className={cn(
                              "truncate font-display font-semibold tracking-[-0.02em] text-white",
                              isFirst ? "text-base sm:text-lg" : "text-sm sm:text-base",
                            )}
                          >
                            {row.name}
                            {isSelf && <span className="ml-1.5 text-xs font-normal text-[#8ceaff]">(you)</span>}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8d98b2]">
                            {row.isNew && (
                              <span className="rounded-full border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#c7d4ee]">
                                New
                              </span>
                            )}
                            {pending > 0 && (
                              <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                                {pending} pending
                              </span>
                            )}
                            {isEconomyMode && (
                              <span className="font-semibold text-[#8ceaff]">{"\u20ab"}{cash}</span>
                            )}
                            {!row.isNew && pending === 0 && !isEconomyMode && (
                              <span>{Math.round((row.points / maxPts) * 100)}% of leader</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-end justify-between gap-2 border-t border-white/[0.07] pt-2.5">
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.14em] text-[#78839e]">Points</div>
                          <div
                            className={cn(
                              "mt-1 font-display font-bold leading-none tracking-[-0.035em] text-white",
                              isFirst ? "text-[30px] sm:text-[34px]" : "text-2xl sm:text-[26px]",
                            )}
                          >
                            <OdometerNumber value={row.points} animate={animate} />
                          </div>
                        </div>
                        {canManagePoints ? (
                          <button
                            type="button"
                            disabled={awardingId === row.studentId}
                            onClick={(e) => handleQuickAward(row, e)}
                            className="cursor-pointer rounded-full border border-white/15 bg-white/[0.09] px-3 py-1 text-xs font-semibold text-white transition hover:border-[#6de3ff]/50 hover:bg-white/[0.18] disabled:opacity-50"
                          >
                            +{quickAmt}
                          </button>
                        ) : (
                          <div className="text-right">
                            <div className="text-[10px] uppercase tracking-wider text-[#6f7a94]">Share</div>
                            <div className="text-xs font-semibold tabular-nums text-[#c7d3eb]">
                              {Math.round((row.points / maxPts) * 100)}%
                            </div>
                          </div>
                        )}
                      </div>

                      {isAwarded && (
                        <div className="obs-delta pointer-events-none absolute right-3.5 top-3 rounded-full bg-gradient-to-r from-[#6de3ff] via-[#b89cff] to-[#ffffff] px-2.5 py-0.5 text-xs font-bold text-[#050811] shadow-[0_0_20px_rgba(109,227,255,0.65)]">
                          +{formatPoints(awardFlash.amt)}
                        </div>
                      )}
                    </div>
                  );

                  if (isFirst) {
                    return (
                      <motion.div
                        key={row.studentId}
                        layout={animate}
                        transition={{ type: "spring", stiffness: 260, damping: 28 }}
                        data-obs-id={row.studentId}
                        className={cn("obs-hero-col obs-enter transition-transform duration-500", orderClass)}
                        style={{ ["--obs-d" as string]: delay }}
                      >
                        <div className="obs-hero-shell h-full">
                          <div className="obs-hero-inner h-full">
                            <div className="obs-hero-sheen" aria-hidden="true" />
                            {showFrostCorners && (
                              <>
                                <FrostEtch />
                                <FrostEtch mirror />
                              </>
                            )}
                            {cardBody}
                          </div>
                        </div>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div
                      key={row.studentId}
                      layout={animate}
                      transition={{ type: "spring", stiffness: 260, damping: 28 }}
                      data-obs-id={row.studentId}
                      className={cn(
                        "obs-dim obs-enter obs-card relative overflow-hidden rounded-[22px]",
                        orderClass,
                        isSelected && "ring-2 ring-[#6de3ff]",
                      )}
                      style={{ ["--obs-d" as string]: delay }}
                    >
                      {cardBody}
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* Ranks 4+ Glass Rows (and unranked children if any) */}
            {rest.length > 0 && (
              <div className="mb-5 space-y-2">
                {top3.length === 0 && (
                  <div className="obs-dim mb-2 flex items-center justify-between px-1 text-xs text-[#8a95b0]">
                    <span className="font-semibold uppercase tracking-[0.14em]">No points yet</span>
                    <span className="tabular-nums">{rest.length} students</span>
                  </div>
                )}
                {rest.map((row, idx) => {
                  const fullIndex = top3.length + idx;
                  const prevRow = fullIndex > 0 ? rows[fullIndex - 1] : null;
                  const gap = prevRow ? Math.max(0, Math.round((prevRow.points - row.points) * 10) / 10) : 0;
                  const pct = row.points > 0 ? Math.max(12, Math.round((row.points / maxPts) * 100)) : 4;
                  const accent = accentFor(row, fullIndex);
                  const isSelf = currentStudentId ? currentStudentId === row.studentId : !!row.isSelf;
                  const isSelected = selectedStudents.has(row.studentId);
                  const isAwarded = awardFlash?.id === row.studentId;
                  const cash = economyCash?.get(row.studentId) ?? 0;
                  const pending = pendingByStudent.get(row.studentId) ?? 0;

                  return (
                    <motion.div
                      key={row.studentId}
                      layout={animate}
                      transition={{ type: "spring", stiffness: 280, damping: 30 }}
                      data-obs-id={row.studentId}
                      onClick={() => openStudent(row.studentId)}
                      className={cn(
                        "obs-dim obs-enter relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-2xl px-3.5 py-2.5",
                        isSelf
                          ? "border border-[#6de3ff]/45 bg-white/[0.08] shadow-[0_0_24px_rgba(109,227,255,0.14)]"
                          : "obs-card",
                        isSelected && !isSelf && "ring-2 ring-[#6de3ff]",
                        isAwarded && "obs-flash",
                      )}
                      style={{ ["--obs-d" as string]: `${(0.24 + Math.min(idx, 12) * 0.04).toFixed(2)}s` }}
                    >
                      {canManagePoints && (
                        <span
                          className="shrink-0"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSelect({ id: row.studentId, name: row.name, avatarUrl: row.avatarUrl }, e);
                          }}
                        >
                          <Checkbox
                            checked={isSelected}
                            aria-label={`Select ${row.name}`}
                            className="h-4 w-4 rounded border-white/30 data-[state=checked]:border-[#6de3ff] data-[state=checked]:bg-[#6de3ff] data-[state=checked]:text-[#040509]"
                          />
                        </span>
                      )}

                      <span className="w-6 shrink-0 text-xs font-semibold tabular-nums text-[#7b86a1]">
                        {padRank(row.rank)}
                      </span>

                      <AvatarRing row={row} color={accent} size={34} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-display text-sm font-semibold text-white">
                              {row.name}
                            </span>
                            {(row.isMonitor || monitorStudentId === row.studentId) && (
                              <Star className="h-3.5 w-3.5 shrink-0 fill-[#8ab4f8] text-[#8ab4f8]" aria-label="Class monitor" />
                            )}
                            {isSelf && (
                              <span className="shrink-0 rounded-full border border-[#6de3ff]/35 bg-[#6de3ff]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8ceaff]">
                                You
                              </span>
                            )}
                            {row.isNew && (
                              <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#c7d4ee]">
                                New
                              </span>
                            )}
                            {pending > 0 && (
                              <span className="shrink-0 rounded-full border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                                {pending} pending
                              </span>
                            )}
                            {prevRow && row.rank > 0 && (
                              <span className="hidden truncate text-[11px] text-[#737e99] sm:inline">
                                {gap === 0 ? "Tied" : `${formatPoints(gap)} pts to #${prevRow.rank}`}
                              </span>
                            )}
                            {isEconomyMode && (
                              <span className="shrink-0 text-[11px] font-semibold text-[#8ceaff]">
                                {"\u20ab"}{cash}
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {row.level > 0 && (
                              <span className="hidden text-[11px] tabular-nums text-[#737e99] md:inline">
                                Lvl {row.level}
                              </span>
                            )}
                            <span className="font-display text-sm font-bold text-white">
                              <OdometerNumber value={row.points} animate={animate} />
                            </span>
                          </div>
                        </div>

                        <div className="obs-filament-track mt-2">
                          <div className="obs-filament-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      {isEconomyMode && canManagePoints && cash > 0 && (
                        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          <LogSpendButton
                            studentId={row.studentId}
                            classId={classId}
                            studentName={row.name}
                            cashOnHand={cash}
                          />
                        </div>
                      )}

                      {canManagePoints && (
                        <button
                          type="button"
                          disabled={awardingId === row.studentId}
                          onClick={(e) => handleQuickAward(row, e)}
                          className="shrink-0 cursor-pointer rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:border-[#6de3ff]/50 hover:bg-white/[0.17] disabled:opacity-50"
                        >
                          +{quickAmt}
                        </button>
                      )}

                      {isAwarded && (
                        <div className="obs-delta pointer-events-none absolute right-4 top-1 rounded-full bg-gradient-to-r from-[#6de3ff] to-[#c4a7ff] px-2 py-0.5 text-xs font-bold text-[#050811]">
                          +{formatPoints(awardFlash.amt)}
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Exact Antigravity Frosted Bottom Dock */}
      <div className="obs-dim obs-dock relative z-10 mt-6 overflow-visible rounded-2xl px-4 py-3 text-xs">
        <DockWeatherCap kind={effectiveKind} />
        {showFrostCorners && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
            <FrostEtch />
            <FrostEtch mirror />
          </div>
        )}

        {canManagePoints ? (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#b8c4dc]">
              <GeminiStar size={15} />
              <span className="font-semibold text-white">Live Class Control</span>
              <span className="hidden text-[#6f7a94] sm:inline">&middot;</span>
              <span className="hidden text-[#8e9ab5] sm:inline">Tap + on any student to award live</span>
            </div>
            <div className="flex items-center gap-1.5">
              {([5, 10, 25] as const).map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setQuickAmt(amt)}
                  className={cn(
                    "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                    quickAmt === amt
                      ? "bg-white text-[#070a12]"
                      : "border border-white/15 bg-white/[0.08] text-white/85 hover:bg-white/[0.15]",
                  )}
                >
                  +{amt}
                </button>
              ))}
            </div>
          </div>
        ) : selfRow ? (
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <GeminiStar size={14} />
              <span className="truncate font-medium text-white/90">
                {aheadRow
                  ? gapToAhead === 0
                    ? `Tied with ${aheadRow.name} for #${aheadRow.rank}`
                    : `${formatPoints(gapToAhead)} pts to pass ${aheadRow.name}`
                  : selfRow.rank === 1
                    ? `Leading ${title} with ${formatPoints(selfRow.points)} pts`
                    : `${rows.length} students on the board`}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[#8ceaff]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6de3ff] shadow-[0_0_8px_#6de3ff]" />
              Live
            </span>
          </div>
        ) : (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <GeminiStar size={15} />
              <span className="truncate font-medium text-white/90">
                {top3[0] ? (
                  <>
                    <strong className="font-semibold text-white">{top3[0].name}</strong> leads with{" "}
                    <span className="font-semibold tabular-nums text-[#a6d4ff]">{formatPoints(top3[0].points)}</span> pts
                  </>
                ) : (
                  <span>Ready for this period&apos;s first points</span>
                )}
              </span>
              {totalPts > 0 && (
                <>
                  <span className="hidden text-[#66718c] sm:inline">&middot;</span>
                  <span className="hidden tabular-nums text-[#8f9ab5] sm:inline">
                    Class total {formatPoints(totalPts)}
                  </span>
                </>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8ceaff]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6de3ff] shadow-[0_0_8px_#6de3ff]" />
              Live synced
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
