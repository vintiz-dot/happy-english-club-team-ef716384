/**
 * Remotion animated visual explainers for 4th-grade ESL students in The Midnight Guest and Case Files.
 * Pure frame-driven compositions (`useCurrentFrame()`), silent, zero emoji, zero violence words.
 * Uses Remotion under its Free Licence (see VaultScenes.tsx).
 */
import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { TraitId } from "@/lib/arcade/mystery/cast";
import { TraitIcon, traitTag } from "./ClueVisuals";

export const EXPLAIN_W = 840;
export const EXPLAIN_H = 380;
export const EXPLAIN_FPS = 30;
export const HOWTO_FRAMES = 180;
export const CLUE_FRAMES = 120;
export const PROOF_FRAMES = 135;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const GOLD = "#ffcf7a";
const GREEN = "#57d996";
const CORAL = "#ff6b57";

function Stage({ children }: { children: ReactNode }) {
  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(120% 95% at 50% 10%, #2d1f4d 0%, #19112d 62%, #0e091b 100%)",
        color: "#fff8eb",
        fontFamily: '"Hush Nunito", Nunito, system-ui, sans-serif',
        fontWeight: 800,
        overflow: "hidden",
      }}
    >
      {children}
    </AbsoluteFill>
  );
}

function StepPill({ num, text, active }: { num: number; text: string; active: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 14px",
        borderRadius: 999,
        background: active ? "rgba(255, 207, 122, 0.22)" : "rgba(255, 255, 255, 0.06)",
        border: `2px solid ${active ? GOLD : "rgba(255, 255, 255, 0.16)"}`,
        color: active ? GOLD : "rgba(255, 248, 235, 0.55)",
        fontSize: 18,
        letterSpacing: "0.04em",
      }}
    >
      <span
        style={{
          width: 24,
          height: 24,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: active ? GOLD : "rgba(255,255,255,0.14)",
          color: active ? "#241605" : "#fff",
          fontSize: 15,
        }}
      >
        {num}
      </span>
      {text}
    </div>
  );
}

// ------------------------------------------------------------------ 1. Midnight Guest: How to Play (6s)

export interface MidnightHowToProps extends Record<string, unknown> {
  solo: boolean;
}

export function MidnightHowToScene({ solo }: MidnightHowToProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const step = frame < 60 ? 1 : frame < 120 ? 2 : 3;

  const lockOpen = spring({ frame: frame - 18, fps, config: { damping: 12, stiffness: 150 } });
  const cardIn = spring({ frame: frame - 64, fps, config: { damping: 14, stiffness: 130 } });
  const sendOut = spring({ frame: frame - 134, fps, config: { damping: 16, stiffness: 110 } });
  const checkPop = spring({ frame: frame - 126, fps, config: { damping: 10, stiffness: 180 } });

  return (
    <Stage>
      <div style={{ position: "absolute", top: 18, left: 24, right: 24, display: "flex", justifyContent: "center", gap: 12 }}>
        <StepPill num={1} text="Unlock a Clue" active={step === 1} />
        <StepPill num={2} text="Check the Picture" active={step === 2} />
        <StepPill num={3} text="Send Safe Guests Home" active={step === 3} />
      </div>

      {step === 1 && (
        <div style={{ position: "absolute", inset: "78px 36px 24px", display: "flex", alignItems: "center", justifyContent: "center", gap: 36 }}>
          <div style={{ textAlign: "center" }}>
            <svg viewBox="0 0 120 120" width={132} height={132}>
              <g transform={`translate(0, ${-lockOpen * 12}) rotate(${-lockOpen * 22} 38 46)`}>
                <path d="M36 52 V34 A24 24 0 0 1 84 34 V52" fill="none" stroke={GOLD} strokeWidth="10" strokeLinecap="round" />
              </g>
              <rect x="24" y="50" width="72" height="56" rx="14" fill="#d8a94a" stroke="#fff3c4" strokeWidth="3" />
              <circle cx="60" cy="74" r="8" fill="#2a1c08" />
              <rect x="56" y="76" width="8" height="16" rx="3" fill="#2a1c08" />
            </svg>
          </div>
          <div style={{ maxWidth: 460 }}>
            <div style={{ fontSize: 34, color: GOLD, lineHeight: 1.15 }}>
              {solo ? "Answer a question to open a clue!" : "Answer together to open a clue!"}
            </div>
            <div style={{ fontSize: 22, color: "#e5dcf8", marginTop: 10, lineHeight: 1.3 }}>
              Every right answer opens a lock and reveals one real clue about the mystery guest.
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div
          style={{
            position: "absolute",
            inset: "78px 32px 22px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
            transform: `translateY(${(1 - cardIn) * 28}px)`,
            opacity: Math.min(1, cardIn * 1.4),
          }}
        >
          <div
            style={{
              flex: 1,
              background: "linear-gradient(175deg, #fbf1d6, #ecdcae)",
              color: "#2a2118",
              borderRadius: 16,
              padding: "18px 22px",
              boxShadow: "0 12px 26px rgba(0,0,0,0.45)",
            }}
          >
            <div style={{ fontSize: 15, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.65 }}>EXAMPLE CLUE</div>
            <div style={{ fontSize: 28, marginTop: 6, lineHeight: 1.2 }}>
              "The mystery guest <span style={{ background: "#ffd24a", padding: "0 6px", borderRadius: 6 }}>has a hat</span>."
            </div>
            <div style={{ fontSize: 19, marginTop: 10, color: "#5e4618" }}>Look at the picture icon on each group!</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, width: 280 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 16, background: "rgba(255,207,122,0.16)", border: `2px solid ${GOLD}` }}>
              <TraitIcon trait="hat" value={true} size={52} />
              <div>
                <div style={{ fontSize: 19, color: GOLD }}>HAS HAT</div>
                <div style={{ fontSize: 15, opacity: 0.85 }}>Stays on the wall</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 16, background: "rgba(87,217,150,0.16)", border: `2px solid ${GREEN}` }}>
              <TraitIcon trait="hat" value={false} size={52} />
              <div>
                <div style={{ fontSize: 19, color: GREEN }}>NO HAT</div>
                <div style={{ fontSize: 15, opacity: 0.85 }}>Safe! Send them home</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div style={{ position: "absolute", inset: "78px 34px 22px", display: "flex", alignItems: "center", justifyContent: "space-around" }}>
          <div style={{ textAlign: "center", padding: "16px 24px", borderRadius: 20, background: "rgba(255,207,122,0.14)", border: `2px solid ${GOLD}`, width: 310 }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
              <TraitIcon trait="hat" value={true} size={68} />
            </div>
            <div style={{ fontSize: 23, color: GOLD }}>STAYS ON WALL</div>
            <div style={{ fontSize: 17, color: "#e5dcf8", marginTop: 4 }}>Matches the clue!</div>
          </div>

          <div
            style={{
              textAlign: "center",
              padding: "16px 24px",
              borderRadius: 20,
              background: "rgba(87,217,150,0.16)",
              border: `2px solid ${GREEN}`,
              width: 310,
              transform: `translateX(${sendOut * 34}px) rotate(${sendOut * 4}deg)`,
              opacity: 1 - sendOut * 0.25,
              position: "relative",
            }}
          >
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
              <TraitIcon trait="hat" value={false} size={68} />
            </div>
            <div style={{ fontSize: 23, color: GREEN }}>TAP TO SEND HOME!</div>
            <div style={{ fontSize: 17, color: "#d8ffe9", marginTop: 4 }}>Safe — does NOT match!</div>
            <div
              style={{
                position: "absolute",
                right: -12,
                top: -12,
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: GREEN,
                color: "#062b17",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
                transform: `scale(${checkPop})`,
              }}
            >
              OK
            </div>
          </div>
        </div>
      )}
    </Stage>
  );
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
    <Stage>
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 24,
          right: 24,
          padding: "12px 20px",
          borderRadius: 14,
          background: "linear-gradient(175deg, #fbf1d6, #ecdcae)",
          color: "#2a2118",
          textAlign: "center",
          transform: `translateY(${(1 - noteIn) * -18}px)`,
          opacity: noteIn,
        }}
      >
        <div style={{ fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.65 }}>WHAT THE CLUE SAYS</div>
        <div style={{ fontSize: clueText.length > 44 ? 22 : 27, lineHeight: 1.18, marginTop: 2 }}>{clueText}</div>
      </div>

      <div style={{ position: "absolute", top: 122, left: 24, right: 24, bottom: 20, display: "flex", gap: 20, alignItems: "stretch" }}>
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
    </Stage>
  );
}

// ------------------------------------------------------------------ 3. Case Files: How to Play (6s)

export interface CaseFilesHowToProps extends Record<string, unknown> {
  solo: boolean;
}

export function CaseFilesHowToScene({ solo }: CaseFilesHowToProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const step = frame < 60 ? 1 : frame < 120 ? 2 : 3;

  const pop1 = spring({ frame: frame - 8, fps, config: { damping: 14, stiffness: 140 } });
  const pop2 = spring({ frame: frame - 68, fps, config: { damping: 14, stiffness: 140 } });
  const stamp = spring({ frame: frame - 90, fps, config: { damping: 10, stiffness: 200 } });
  const pop3 = spring({ frame: frame - 128, fps, config: { damping: 13, stiffness: 140 } });

  return (
    <Stage>
      <div style={{ position: "absolute", top: 18, left: 20, right: 20, display: "flex", justifyContent: "center", gap: 10 }}>
        <StepPill num={1} text="Open a Lead" active={step === 1} />
        <StepPill num={2} text="Catch a Lie" active={step === 2} />
        <StepPill num={3} text="Solve the Case" active={step === 3} />
      </div>

      {step === 1 && (
        <div style={{ position: "absolute", inset: "80px 30px 22px", display: "flex", alignItems: "center", justifyContent: "center", gap: 26, opacity: pop1, transform: `scale(${0.92 + pop1 * 0.08})` }}>
          <div style={{ flex: 1, padding: "20px 22px", borderRadius: 18, background: "rgba(255,207,122,0.14)", border: `2px dashed ${GOLD}`, textAlign: "center" }}>
            <svg viewBox="0 0 64 64" width={68} height={68} style={{ margin: "0 auto 8px", display: "block" }}>
              <rect x="8" y="14" width="48" height="36" rx="6" fill="#fbf1d6" stroke="#d8a94a" strokeWidth="3" />
              <path d="M10 18 L32 34 L54 18" fill="none" stroke="#b98a2e" strokeWidth="3" />
            </svg>
            <div style={{ fontSize: 22, color: GOLD }}>OPEN AN ENVELOPE</div>
            <div style={{ fontSize: 17, color: "#e5dcf8", marginTop: 4 }}>Find real evidence on the board</div>
          </div>
          <div style={{ fontSize: 26, color: GOLD }}>OR</div>
          <div style={{ flex: 1, padding: "20px 22px", borderRadius: 18, background: "rgba(94,234,255,0.12)", border: "2px solid rgba(94,234,255,0.65)", textAlign: "center" }}>
            <svg viewBox="0 0 64 64" width={68} height={68} style={{ margin: "0 auto 8px", display: "block" }}>
              <path d="M10 12 H54 V40 H28 L16 52 L18 40 H10 Z" fill="#fffaf0" stroke="#5eeaff" strokeWidth="3" />
              <line x1="20" y1="23" x2="44" y2="23" stroke="#2a2118" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="20" y1="32" x2="36" y2="32" stroke="#2a2118" strokeWidth="3.5" strokeLinecap="round" />
            </svg>
            <div style={{ fontSize: 22, color: "#9fe3ff" }}>ASK A GUEST</div>
            <div style={{ fontSize: 17, color: "#e5dcf8", marginTop: 4 }}>Hear where they say they were</div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ position: "absolute", inset: "80px 28px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18, opacity: pop2 }}>
          <div style={{ flex: 1, padding: "16px 20px", borderRadius: 18, background: "#fffaf0", color: "#2a2118", position: "relative" }}>
            <div style={{ fontSize: 14, letterSpacing: "0.12em", color: "#9a6a12" }}>GUEST SAYS</div>
            <div style={{ fontSize: 24, marginTop: 6, lineHeight: 1.2 }}>"I stayed in the garden all night."</div>
            {frame >= 90 && (
              <div
                style={{
                  position: "absolute",
                  right: 12,
                  bottom: 10,
                  padding: "4px 12px",
                  borderRadius: 10,
                  border: `3px solid ${CORAL}`,
                  color: CORAL,
                  fontSize: 20,
                  transform: `rotate(-8deg) scale(${stamp})`,
                  background: "rgba(255,250,240,0.92)",
                }}
              >
                NOT TRUE!
              </div>
            )}
          </div>
          <div style={{ fontSize: 28, color: CORAL, fontWeight: 900 }}>VS</div>
          <div style={{ flex: 1, padding: "16px 20px", borderRadius: 18, background: "linear-gradient(175deg, #fbf1d6, #ecdcae)", color: "#2a2118", border: `3px solid ${GOLD}` }}>
            <div style={{ fontSize: 14, letterSpacing: "0.12em", color: "#6b4a1e" }}>EVIDENCE SHOWS</div>
            <div style={{ fontSize: 24, marginTop: 6, lineHeight: 1.2 }}>Muddy footprints inside the hall at 9:00!</div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div style={{ position: "absolute", inset: "80px 36px 22px", display: "flex", alignItems: "center", justifyContent: "center", gap: 30, opacity: pop3, transform: `translateY(${(1 - pop3) * 18}px)` }}>
          <div style={{ padding: "18px 24px", borderRadius: 20, background: "rgba(87,217,150,0.16)", border: `2px solid ${GREEN}`, textAlign: "center", width: 280 }}>
            <div style={{ fontSize: 24, color: GREEN }}>CHECK THE PROOF</div>
            <div style={{ fontSize: 18, color: "#d8ffe9", marginTop: 6 }}>Clear honest guests with evidence</div>
          </div>
          <div style={{ fontSize: 32, color: GOLD }}>-&gt;</div>
          <div style={{ padding: "18px 24px", borderRadius: 20, background: "rgba(255,207,122,0.18)", border: `2px solid ${GOLD}`, textAlign: "center", width: 320 }}>
            <div style={{ fontSize: 24, color: GOLD }}>{solo ? "WRITE YOUR REPORT!" : "NAME WHO DID IT!"}</div>
            <div style={{ fontSize: 18, color: "#fff3d6", marginTop: 6 }}>Match the guest, the proof, and why</div>
          </div>
        </div>
      )}
    </Stage>
  );
}

// ------------------------------------------------------------------ 4. Case Files: Contradiction Proof Explainer (4.5s)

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
    <Stage>
      <div style={{ position: "absolute", top: 14, left: 24, right: 24, textAlign: "center", fontSize: 20, letterSpacing: "0.14em", color: GOLD }}>
        WHY THIS PROVES A LIE
      </div>

      <div style={{ position: "absolute", top: 52, left: 24, right: 24, display: "flex", gap: 18, alignItems: "stretch" }}>
        <div
          style={{
            flex: 1,
            padding: "14px 18px",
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
            "{said}"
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
            padding: "14px 18px",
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
          bottom: 18,
          padding: "14px 20px",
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
    </Stage>
  );
}
