/**
 * Remotion GTA VI-style cinematic mystery trailers & visual explainers for
 * The Midnight Guest and Case Files.
 *
 * Pure frame-driven compositions (`useCurrentFrame()`), zero emoji, zero graphic words
 * (respects both the harmless mystery cover and the oldest-classes murder cover from
 * docs/agents/arcade-midnight-guest.md & arcade-case-files.md).
 */
import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { TraitId } from "@/lib/arcade/mystery/cast";
import { TraitIcon, traitTag } from "./ClueVisuals";

export const EXPLAIN_W = 840;
export const EXPLAIN_H = 440;
export const EXPLAIN_FPS = 30;
/** 4-Act GTA VI-style cinematic mystery trailer (18s at 30fps). */
export const HOWTO_FRAMES = 540;
export const CLUE_FRAMES = 120;
export const PROOF_FRAMES = 135;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const GOLD = "#ffcf7a";
const GREEN = "#57d996";
const CORAL = "#ff6b57";

export interface GtaMysteryIntroProps extends Record<string, unknown> {
  solo: boolean;
  isMurder?: boolean;
  gameKind?: "midnight" | "casefiles";
  storyTitle?: string;
  storyTagline?: string;
  setting?: string;
  blackoutTitle?: string;
  blackoutLine?: string;
  goalTitle?: string;
  introActs?: [string, string, string, string];
  maskedLabels?: string[];
}

export type MidnightHowToProps = GtaMysteryIntroProps;
export type CaseFilesHowToProps = GtaMysteryIntroProps;

/** Resolve the 4 cinematic narrator acts for the GTA VI trailer (used both on screen and by studio TTS). */
export function resolveTrailerCopy(p: GtaMysteryIntroProps) {
  const kind = p.gameKind ?? "midnight";
  const murder = !!p.isMurder;
  const defaults = murder
    ? {
        title: kind === "casefiles" ? "CASE FILES: BLACKOUT" : "HOTEL MIDNIGHT",
        tagline: "ONE STORM. ONE BLACKOUT. ONE GUILTY GUEST.",
        setting: "FRIDAY · 11:45 PM",
        blackoutTitle: "ROOM 12 · LOCKED FROM INSIDE",
        blackoutLine: "When the lamps came back on, a guest was gone — and every hotel door was bolted shut.",
        goalTitle: "UNMASK THE CULPRIT BEFORE MIDNIGHT",
        acts: [
          "11:45 PM. A storm locks every guest inside Hotel Midnight.",
          "12:00 AM. The lights cut out. Inside Room 12, a guest is found dead — and nobody left the building.",
          "Every clue is masked. Look closely — their clothes, their stories, and their shadows are hiding the truth.",
          "Listen closely to every single detail. Answer questions to break the locks and uncover who did it before midnight.",
        ] as [string, string, string, string],
      }
    : kind === "casefiles"
      ? {
          title: "CASE FILES: BLACKOUT",
          tagline: "FIVE SUSPECTS. SEALED EVIDENCE. CATCH THE LIE.",
          setting: "HOTEL MIDNIGHT · 11:45 PM",
          blackoutTitle: "FIVE ALIBIS. ONLY ONE STORY BREAKS.",
          blackoutLine: "Every guest swears where they were at midnight — but the sealed envelopes tell another story.",
          goalTitle: "SPOT THE CONTRADICTION & SOLVE THE CASE",
          acts: [
            "11:45 PM at Hotel Midnight. Five guests are in the hall when the storm hits.",
            "At midnight the power fails. One guest slips away in the dark — leaving sealed evidence behind.",
            "Every clue is masked inside classified folders. Suspects will try to fool you with fake alibis.",
            "Listen to every word they say. Compare their stories against the evidence, catch the lie, and close the case.",
          ] as [string, string, string, string],
        }
      : {
          title: "THE MIDNIGHT MYSTERY",
          tagline: "THE MOON DIAMOND VANISHED IN THE DARK.",
          setting: "HOTEL MIDNIGHT · 11:45 PM",
          blackoutTitle: "EMPTY PEDESTAL · 12:00 AM",
          blackoutLine: "The lights flickered out for ten seconds. When they returned, the Moon Diamond was gone!",
          goalTitle: "FIND WHO TOOK THE DIAMOND BEFORE MIDNIGHT",
          acts: [
            "11:45 PM. A rainy night at Hotel Midnight, where the famous Moon Diamond is on display.",
            "12:00 AM. The lights go out! When the lamps turn back on, the velvet pedestal is completely empty.",
            "The clues are masked behind golden locks. Only one guest in this hall matches every hidden detail.",
            "Listen carefully to every clue. Answer questions, clear innocent guests, and uncover the Midnight Guest!",
          ] as [string, string, string, string],
        };

  const customActs = p.introActs;
  const acts: [string, string, string, string] = [
    customActs?.[0]?.trim() || defaults.acts[0],
    customActs?.[1]?.trim() || defaults.acts[1],
    customActs?.[2]?.trim() || defaults.acts[2],
    customActs?.[3]?.trim() || defaults.acts[3],
  ];

  return {
    title: p.storyTitle?.trim() || defaults.title,
    tagline: p.storyTagline?.trim() || defaults.tagline,
    setting: p.setting?.trim() || defaults.setting,
    blackoutTitle: p.blackoutTitle?.trim() || defaults.blackoutTitle,
    blackoutLine: p.blackoutLine?.trim() || defaults.blackoutLine,
    goalTitle: p.goalTitle?.trim() || defaults.goalTitle,
    acts,
    maskedLabels:
      p.maskedLabels && p.maskedLabels.length >= 4
        ? p.maskedLabels.slice(0, 4)
        : ["HAT · MASKED", "GLASSES · MASKED", "ITEM · MASKED", "ALIBI · MASKED"],
  };
}

function CinemaShell({
  actTag,
  subtitle,
  children,
}: {
  actTag: string;
  subtitle: string;
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  // Diagonal deterministic noir rain streaks (pure SVG, zero external assets)
  const rainDrops = Array.from({ length: 28 }, (_, i) => {
    const x = ((i * 73 + 19) % 100) * 8.6;
    const speed = 14 + (i % 5) * 4;
    const y = ((frame * speed + i * 97) % 520) - 40;
    const len = 20 + (i % 4) * 9;
    return { x, y, len, op: 0.14 + (i % 4) * 0.06 };
  });

  // Sweeping searchlight cone
  const beamX = 420 + Math.sin(frame / 22) * 290;

  return (
    <AbsoluteFill
      style={{
        background: "#04040a",
        color: "#ffffff",
        fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif',
        fontWeight: 800,
        overflow: "hidden",
      }}
    >
      {children}

      {/* Sweeping spotlight */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(300px circle at ${beamX}px 210px, rgba(255, 198, 108, 0.14), rgba(130, 92, 255, 0.05) 55%, transparent 80%)`,
          pointerEvents: "none",
        }}
      />

      {/* Noir rain streaks */}
      <svg viewBox="0 0 840 440" width={840} height={440} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {rainDrops.map((d, i) => (
          <line
            key={i}
            x1={d.x}
            y1={d.y}
            x2={d.x - d.len * 0.22}
            y2={d.y + d.len}
            stroke={`rgba(190, 224, 255, ${d.op.toFixed(2)})`}
            strokeWidth="1.2"
          />
        ))}
      </svg>

      {/* Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(ellipse 84% 72% at 50% 50%, transparent 42%, rgba(0,0,0,0.78) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* 2.39:1 Cinema Letterbox Top */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 44,
          background: "#020206",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 22px",
        }}
      >
        <span style={{ fontSize: 11, letterSpacing: "0.24em", color: "rgba(255,255,255,0.6)" }}>
          HEC INTERACTIVE CINEMA · CASE BRIEFING
        </span>
        <span style={{ fontSize: 11, letterSpacing: "0.2em", color: GOLD }}>{actTag}</span>
      </div>

      {/* Live Subtitle Bar */}
      <div
        style={{
          position: "absolute",
          left: 42,
          right: 42,
          bottom: 52,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            padding: "7px 18px",
            borderRadius: 999,
            background: "rgba(5, 6, 14, 0.86)",
            border: "1px solid rgba(255,255,255,0.18)",
            fontSize: 15,
            fontWeight: 700,
            color: "#f8fafc",
            textAlign: "center",
            lineHeight: 1.25,
          }}
        >
          {subtitle}
        </div>
      </div>

      {/* 2.39:1 Cinema Letterbox Bottom */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 40,
          background: "#020206",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 22px",
        }}
      >
        <span style={{ fontSize: 11, letterSpacing: "0.18em", color: "rgba(255,255,255,0.52)" }}>
          CLUES MASKED · LISTEN CLOSELY TO UNCOVER DETAILS
        </span>
        <span style={{ fontSize: 11, letterSpacing: "0.12em", color: "rgba(255,255,255,0.68)" }}>
          {`00:${String(Math.floor(frame / EXPLAIN_FPS)).padStart(2, "0")} / 00:18`}
        </span>
      </div>
    </AbsoluteFill>
  );
}

function SilhouetteSvg({ id }: { id: number }) {
  return (
    <svg viewBox="0 0 120 150" width={92} height={112} style={{ margin: "0 auto", display: "block" }}>
      <defs>
        <linearGradient id={`gta-sil-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#121524" />
          <stop offset="100%" stopColor="#05060c" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="46" r="22" fill={`url(#gta-sil-${id})`} stroke="rgba(255,255,255,0.25)" strokeWidth="2" />
      <path d="M18 148 C22 102 36 82 60 82 C84 82 98 102 102 148 Z" fill={`url(#gta-sil-${id})`} stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
      <text x="60" y="55" textAnchor="middle" fill="rgba(255,207,122,0.88)" fontSize="28" fontWeight="900">
        ?
      </text>
    </svg>
  );
}

/** Shared 4-Act GTA VI-Style Cinematic Mystery Intro (18s). */
function GtaMysteryTrailerScene(props: GtaMysteryIntroProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const copy = resolveTrailerCopy(props);

  const act = frame < 135 ? 0 : frame < 270 ? 1 : frame < 414 ? 2 : 3;
  const actTags = [
    `ACT I · ${copy.setting.toUpperCase()}`,
    "ACT II · 12:00 AM BLACKOUT",
    "ACT III · MASKED CLUES",
    "ACT IV · LISTEN TO UNCOVER",
  ];

  // Lightning flash right at Act II transition (frames 134..148)
  const flashOp =
    frame >= 134 && frame <= 148
      ? Math.sin(((frame - 134) / 14) * Math.PI) * 0.72
      : 0;

  return (
    <CinemaShell actTag={actTags[act]} subtitle={copy.acts[act]}>
      {/* ACT I: Vice-Midnight Hotel Skyline & GTA Title Slam */}
      {act === 0 && (() => {
        const zoom = interpolate(frame, [0, 135], [1, 1.09], clamp);
        const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
        return (
          <AbsoluteFill
            style={{
              background: "linear-gradient(180deg, #1b0c2e 0%, #3d1646 42%, #b24156 76%, #0c0a18 100%)",
              transform: `scale(${zoom})`,
            }}
          >
            <svg viewBox="0 0 840 440" width={840} height={440} style={{ position: "absolute", inset: 0 }}>
              <rect x="0" y="305" width="840" height="140" fill="#070711" />
              <rect x="65" y="185" width="115" height="160" fill="#0b0b18" />
              <rect x="225" y="118" width="390" height="225" fill="#090915" stroke="rgba(255,207,122,0.38)" strokeWidth="2" />
              <polygon points="205,118 420,68 635,118" fill="#0d0c1c" stroke="rgba(255,130,170,0.42)" strokeWidth="2" />
              <rect x="660" y="175" width="125" height="170" fill="#0b0b18" />
              {Array.from({ length: 18 }, (_, i) => {
                const col = i % 6;
                const row = Math.floor(i / 6);
                const lit = i === 1 || i === 4 || i === 9 || i === 13;
                return (
                  <rect
                    key={i}
                    x={262 + col * 56}
                    y={146 + row * 48}
                    width="26"
                    height="32"
                    rx="3"
                    fill={lit ? GOLD : "rgba(110,130,190,0.16)"}
                  />
                );
              })}
            </svg>
            <div
              style={{
                position: "absolute",
                inset: "54px 36px 96px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                opacity: pop,
                transform: `translateY(${(1 - pop) * 24}px)`,
              }}
            >
              <div
                style={{
                  padding: "4px 14px",
                  borderRadius: 999,
                  background: "rgba(0,0,0,0.58)",
                  border: "1px solid rgba(255,207,122,0.5)",
                  fontSize: 12,
                  letterSpacing: "0.24em",
                  color: GOLD,
                  marginBottom: 8,
                }}
              >
                {copy.setting.toUpperCase()}
              </div>
              <div
                style={{
                  fontSize: copy.title.length > 22 ? 46 : 58,
                  lineHeight: 1.02,
                  letterSpacing: "0.06em",
                  fontWeight: 900,
                  color: "#fff5e0",
                  textShadow: "0 8px 28px rgba(0,0,0,0.92), 0 0 24px rgba(255,123,137,0.45)",
                }}
              >
                {copy.title.toUpperCase()}
              </div>
              <div style={{ marginTop: 10, fontSize: 15, letterSpacing: "0.2em", color: GOLD }}>
                {copy.tagline.toUpperCase()}
              </div>
            </div>
          </AbsoluteFill>
        );
      })()}

      {/* ACT II: 12:00 AM Blackout + Caution Tape + What Happened */}
      {act === 1 && (() => {
        const lf = frame - 135;
        const pop = spring({ frame: lf, fps, config: { damping: 14, stiffness: 130 } });
        const tapeX = interpolate(lf, [0, 135], [-40, 26], clamp);
        return (
          <AbsoluteFill
            style={{
              background: "radial-gradient(circle at 50% 42%, rgba(190,34,62,0.3) 0%, #090612 58%, #040308 100%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: "56px 52px 96px",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: -80,
                right: -80,
                top: 86,
                padding: "6px 0",
                background: "#ffcf4a",
                color: "#140e04",
                fontSize: 13,
                fontWeight: 900,
                letterSpacing: "0.24em",
                transform: `rotate(-2.6deg) translateX(${tapeX}px)`,
                boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
              }}
            >
              CASE FILE OPEN · DO NOT LEAVE THE HALL · CLUES MASKED · LISTEN CLOSELY · CASE FILE OPEN
            </div>
            <div style={{ marginTop: 34, opacity: pop, transform: `scale(${0.92 + pop * 0.08})`, maxWidth: 640 }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "4px 14px",
                  borderRadius: 999,
                  background: "rgba(255,77,109,0.22)",
                  border: "1px solid rgba(255,77,109,0.65)",
                  fontSize: 12,
                  letterSpacing: "0.22em",
                  color: "#ff9eb0",
                  marginBottom: 10,
                }}
              >
                12:00 AM · POWER OUT
              </div>
              <div
                style={{
                  fontSize: 42,
                  lineHeight: 1.05,
                  letterSpacing: "0.05em",
                  fontWeight: 900,
                  color: "#ffffff",
                  textShadow: "0 6px 24px rgba(255,77,109,0.45)",
                }}
              >
                {copy.blackoutTitle.toUpperCase()}
              </div>
              <div style={{ marginTop: 12, fontSize: 18, color: "rgba(255,255,255,0.88)", lineHeight: 1.35, fontWeight: 600 }}>
                {copy.blackoutLine}
              </div>
            </div>
          </AbsoluteFill>
        );
      })()}

      {/* ACT III: Slanted GTA Suspect Posters with Redacted Masked Clues */}
      {act === 2 && (() => {
        const lf = frame - 270;
        const panels = [
          { label: "SUSPECT 01", clue: copy.maskedLabels[0], bg: "linear-gradient(160deg,#ff5e7e,#4c1638)" },
          { label: "SUSPECT 02", clue: copy.maskedLabels[1], bg: "linear-gradient(160deg,#8b5cf6,#1e1446)" },
          { label: "SUSPECT 03", clue: copy.maskedLabels[2], bg: "linear-gradient(160deg,#06b6d4,#0d2a4a)" },
          { label: "SUSPECT 04", clue: copy.maskedLabels[3], bg: "linear-gradient(160deg,#f59e0b,#45210a)" },
        ];
        return (
          <AbsoluteFill
            style={{
              background: "linear-gradient(180deg,#0a0814,#130d24)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "56px 28px 98px",
            }}
          >
            <div style={{ display: "flex", gap: 10, width: "100%", height: "100%", alignItems: "stretch" }}>
              {panels.map((k, i) => {
                const cp = spring({ frame: lf - i * 8, fps, config: { damping: 14, stiffness: 140 } });
                return (
                  <div
                    key={k.label}
                    style={{
                      flex: 1,
                      clipPath: "polygon(9% 0, 100% 0, 91% 100%, 0 100%)",
                      background: k.bg,
                      border: "2px solid rgba(255,255,255,0.22)",
                      padding: "12px 14px",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      opacity: cp,
                      transform: `translateY(${(1 - cp) * 34}px)`,
                    }}
                  >
                    <div style={{ fontSize: 11, letterSpacing: "0.2em", color: "rgba(255,255,255,0.88)", paddingLeft: 10 }}>
                      {k.label}
                    </div>
                    <SilhouetteSvg id={i} />
                    <div
                      style={{
                        borderRadius: 10,
                        padding: "7px 8px",
                        textAlign: "center",
                        background:
                          "repeating-linear-gradient(-45deg, rgba(12,12,18,0.94), rgba(12,12,18,0.94) 8px, rgba(255,196,77,0.18) 8px, rgba(255,196,77,0.18) 16px)",
                        border: "1.5px solid rgba(255,207,122,0.75)",
                      }}
                    >
                      <div style={{ fontSize: 10, letterSpacing: "0.18em", color: GOLD }}>LOCKED CLUE</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: "#fff" }}>{k.clue}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </AbsoluteFill>
        );
      })()}

      {/* ACT IV: Glowing Studio Voice Soundwave — Listen for Every Detail */}
      {act === 3 && (() => {
        const lf = frame - 414;
        const pop = spring({ frame: lf, fps, config: { damping: 14, stiffness: 135 } });
        const bars = 36;
        return (
          <AbsoluteFill
            style={{
              background: "radial-gradient(circle at 50% 50%, rgba(66,133,244,0.22) 0%, #080714 62%, #030308 100%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: "56px 36px 96px",
            }}
          >
            {/* Glowing animated waveform bars */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: 92, marginBottom: 14, opacity: pop }}>
              {Array.from({ length: bars }, (_, i) => {
                const dist = Math.abs(i - bars / 2) / (bars / 2);
                const h = Math.round((1 - dist * 0.7) * (20 + 64 * Math.abs(Math.sin(lf * 0.24 + i * 0.45))));
                return (
                  <div
                    key={i}
                    style={{
                      width: 6,
                      height: h,
                      borderRadius: 4,
                      background: "linear-gradient(180deg, #6de3ff 0%, #ffcf7a 52%, #ff6b8b 100%)",
                    }}
                  />
                );
              })}
            </div>
            <div style={{ opacity: pop, transform: `scale(${0.92 + pop * 0.08})` }}>
              <div
                style={{
                  display: "inline-block",
                  padding: "4px 14px",
                  borderRadius: 999,
                  background: "rgba(0,0,0,0.6)",
                  border: "1px solid rgba(109,227,255,0.55)",
                  fontSize: 12,
                  letterSpacing: "0.22em",
                  color: "#8ceaff",
                  marginBottom: 8,
                }}
              >
                LISTEN CAREFULLY · STUDIO VOICE
              </div>
              <div style={{ fontSize: 46, lineHeight: 1.04, letterSpacing: "0.05em", fontWeight: 900, color: "#fff" }}>
                LISTEN FOR EVERY DETAIL
              </div>
              <div style={{ marginTop: 8, fontSize: 15, letterSpacing: "0.18em", color: GOLD }}>
                {copy.goalTitle.toUpperCase()}
              </div>
            </div>
          </AbsoluteFill>
        );
      })()}

      {/* Lightning blackout flash overlay */}
      {flashOp > 0.01 && (
        <AbsoluteFill style={{ background: `rgba(255,245,255,${flashOp.toFixed(2)})`, pointerEvents: "none" }} />
      )}
    </CinemaShell>
  );
}

export function MidnightHowToScene(props: MidnightHowToProps) {
  return <GtaMysteryTrailerScene {...props} gameKind="midnight" />;
}

export function CaseFilesHowToScene(props: CaseFilesHowToProps) {
  return <GtaMysteryTrailerScene {...props} gameKind="casefiles" />;
}

// ------------------------------------------------------------------ 2. Midnight Guest: Per-Clue Visual Explainer (4s)

export interface MidnightClueProps extends Record<string, unknown> {
  trait: TraitId;
  value: boolean;
  clueText: string;
  keepLabel: string;
  sendLabel: string;
  band: number;
}

export function MidnightClueExplainScene({ trait, value, clueText, keepLabel, sendLabel, band }: MidnightClueProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const noteIn = spring({ frame, fps, config: { damping: 16, stiffness: 130 } });
  const leftIn = spring({ frame: frame - 18, fps, config: { damping: 14, stiffness: 130 } });
  const rightIn = spring({ frame: frame - 34, fps, config: { damping: 12, stiffness: 150 } });
  const pulse = 1 + Math.sin(interpolate(frame, [45, 115], [0, Math.PI * 3], clamp)) * 0.04;

  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(120% 95% at 50% 10%, #241942 0%, #120d24 62%, #070512 100%)",
        color: "#fff8eb",
        fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif',
        fontWeight: 800,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 18,
          left: 24,
          right: 24,
          padding: "14px 20px",
          borderRadius: 14,
          background: "linear-gradient(175deg, #fbf1d6, #ecdcae)",
          color: "#2a2118",
          textAlign: "center",
          transform: `translateY(${(1 - noteIn) * -18}px)`,
          opacity: noteIn,
        }}
      >
        <div style={{ fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.65 }}>UNMASKED CLUE</div>
        <div style={{ fontSize: clueText.length > 44 ? 22 : 27, lineHeight: 1.18, marginTop: 2 }}>{clueText}</div>
      </div>

      <div style={{ position: "absolute", top: 132, left: 24, right: 24, bottom: 22, display: "flex", gap: 20, alignItems: "stretch" }}>
        <div
          style={{
            flex: 1,
            borderRadius: 20,
            padding: "16px 18px",
            background: "rgba(255, 207, 122, 0.13)",
            border: `3px solid ${GOLD}`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            transform: `scale(${0.85 + leftIn * 0.15})`,
            opacity: leftIn,
          }}
        >
          <div style={{ fontSize: 15, letterSpacing: "0.14em", color: GOLD }}>KEEP ON WALL</div>
          <TraitIcon trait={trait} value={value} size={82} />
          <div style={{ fontSize: 22, color: "#fff8eb" }}>{traitTag(trait, value, band)}</div>
          <div style={{ fontSize: 16, color: "#f6deb0", lineHeight: 1.2 }}>{keepLabel}</div>
        </div>

        <div
          style={{
            flex: 1,
            borderRadius: 20,
            padding: "16px 18px",
            background: "rgba(87, 217, 150, 0.18)",
            border: `3px solid ${GREEN}`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            transform: `scale(${(0.85 + rightIn * 0.15) * (frame > 45 ? pulse : 1)})`,
            opacity: rightIn,
            boxShadow: "0 0 28px rgba(87, 217, 150, 0.3)",
          }}
        >
          <div style={{ fontSize: 15, letterSpacing: "0.14em", color: GREEN }}>SAFE — TAP TO SEND HOME</div>
          <TraitIcon trait={trait} value={!value} size={82} />
          <div style={{ fontSize: 22, color: "#d8ffe9" }}>{traitTag(trait, !value, band)}</div>
          <div style={{ fontSize: 16, color: "#b9f5d4", lineHeight: 1.2 }}>{sendLabel}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

// ------------------------------------------------------------------ 3. Case Files: Contradiction Proof Explainer (4.5s)

export interface CaseFilesProofProps extends Record<string, unknown> {
  who: string;
  said: string;
  evidenceTitle: string;
  why: string;
}

export function CaseFilesProofScene({ who, said, evidenceTitle, why }: CaseFilesProofProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const leftIn = spring({ frame, fps, config: { damping: 15, stiffness: 130 } });
  const rightIn = spring({ frame: frame - 18, fps, config: { damping: 15, stiffness: 130 } });
  const stamp = spring({ frame: frame - 42, fps, config: { damping: 10, stiffness: 190 } });
  const whyIn = spring({ frame: frame - 64, fps, config: { damping: 16, stiffness: 120 } });

  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(120% 95% at 50% 10%, #241942 0%, #120d24 62%, #070512 100%)",
        color: "#fff8eb",
        fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif',
        fontWeight: 800,
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", top: 18, left: 24, right: 24, textAlign: "center", fontSize: 20, letterSpacing: "0.14em", color: GOLD }}>
        WHY THIS PROVES A LIE
      </div>

      <div style={{ position: "absolute", top: 62, left: 24, right: 24, display: "flex", gap: 18, alignItems: "stretch" }}>
        <div
          style={{
            flex: 1,
            padding: "16px 18px",
            borderRadius: 16,
            background: "#fffaf0",
            color: "#2a2118",
            position: "relative",
            transform: `translateX(${(1 - leftIn) * -32}px)`,
            opacity: leftIn,
          }}
        >
          <div style={{ fontSize: 13, letterSpacing: "0.12em", color: "#9a6a12", textTransform: "uppercase" }}>{who} SAID</div>
          <div style={{ fontSize: said.length > 52 ? 19 : 22, marginTop: 6, lineHeight: 1.2, textDecoration: frame >= 45 ? "line-through" : "none", opacity: frame >= 45 ? 0.65 : 1 }}>
            &ldquo;{said}&rdquo;
          </div>
          {frame >= 42 && (
            <div
              style={{
                position: "absolute",
                right: 10,
                top: 10,
                padding: "3px 10px",
                borderRadius: 8,
                border: `2.5px solid ${CORAL}`,
                color: CORAL,
                fontSize: 16,
                transform: `rotate(-8deg) scale(${stamp})`,
                background: "#fffaf0",
              }}
            >
              CAUGHT!
            </div>
          )}
        </div>

        <div
          style={{
            flex: 1,
            padding: "16px 18px",
            borderRadius: 16,
            background: "linear-gradient(175deg, #fbf1d6, #ecdcae)",
            color: "#2a2118",
            border: `2.5px solid ${GOLD}`,
            transform: `translateX(${(1 - rightIn) * 32}px)`,
            opacity: rightIn,
          }}
        >
          <div style={{ fontSize: 13, letterSpacing: "0.12em", color: "#6b4a1e", textTransform: "uppercase" }}>EVIDENCE CARD</div>
          <div style={{ fontSize: 22, marginTop: 6, lineHeight: 1.2 }}>{evidenceTitle}</div>
          <div style={{ fontSize: 16, marginTop: 6, color: "#5c4317" }}>Does NOT match what {who} claimed!</div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 24,
          right: 24,
          bottom: 22,
          padding: "16px 20px",
          borderRadius: 16,
          background: "rgba(87, 217, 150, 0.16)",
          border: `2px solid ${GREEN}`,
          transform: `translateY(${(1 - whyIn) * 24}px)`,
          opacity: whyIn,
        }}
      >
        <div style={{ fontSize: 13, letterSpacing: "0.14em", color: GREEN, textTransform: "uppercase" }}>WHAT THIS PROVES</div>
        <div style={{ fontSize: why.length > 70 ? 20 : 23, color: "#fff8eb", marginTop: 4, lineHeight: 1.22 }}>{why}</div>
      </div>
    </AbsoluteFill>
  );
}
