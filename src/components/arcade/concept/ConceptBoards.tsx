/**
 * Ten genuinely distinct interactive tabletop & diorama mechanisms for HEC's 10 Conceptual Thinking Games.
 *
 * Every ConceptGameId renders BOTH its own interactive SVG mechanical instrument (responding live to
 * pointer hover, keyboard focus, and spoken A / B / C voice picks) AND its own bespoke tactile control
 * geometry so no two games share a generic 3-button quiz stack. Zero emoji.
 */
import { useEffect, useState, type CSSProperties } from "react";
import type { ConceptMechanicMeta } from "@/lib/arcade/conceptMechanics";
import type { ConceptGameId, ConceptPrompt } from "@/lib/arcade/conceptPrompts";

export const CONCEPT_LETTERS = ["A", "B", "C"] as const;
export type OptionSlot = 0 | 1 | 2;
const SLOTS: readonly OptionSlot[] = [0, 1, 2];

export interface ConceptBoardProps {
  gameId: ConceptGameId;
  prompt: ConceptPrompt;
  mechanic: ConceptMechanicMeta;
  /** Live spoken letter highlight (0 = A, 1 = B, 2 = C) from spokenMcqLetterIndex, or null */
  voiceIndex: number | null;
  onPick: (idx: OptionSlot) => void;
  disabled?: boolean;
}

interface SubBoardProps {
  prompt: ConceptPrompt;
  mechanic: ConceptMechanicMeta;
  focusIdx: OptionSlot | null;
  voiceSlot: OptionSlot | null;
  disabled: boolean;
  onHover: (idx: OptionSlot | null) => void;
  onPick: (idx: OptionSlot) => void;
}

function slotAttrs(idx: OptionSlot, voiceSlot: OptionSlot | null, focusIdx: OptionSlot | null) {
  return {
    "data-option-letter": CONCEPT_LETTERS[idx],
    "data-voice-picked": voiceSlot === idx ? ("true" as const) : undefined,
    "data-focused": focusIdx === idx ? ("true" as const) : ("false" as const),
  };
}

/* 1. cause_chain — Harbour Timber Domino Pier Track */
function DominoPierBoard(p: SubBoardProps) {
  const leadTilt = p.focusIdx !== null ? 27 : 13;
  const targetY = [24, 58, 92] as const;
  return (
    <div className="cgb-shell cgb-kind-domino">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        {/* Cedar pier planks */}
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#2a1e17" stroke="#c89d62" strokeWidth="2" />
        <line x1="16" y1="40" x2="504" y2="40" stroke="#423025" strokeWidth="1.5" />
        <line x1="16" y1="76" x2="504" y2="76" stroke="#423025" strokeWidth="1.5" />
        {/* Lead CAUSE cedar & ivory domino toppling on brass hinge */}
        <g
          style={{
            transformOrigin: "102px 92px",
            transform: `rotate(${leadTilt}deg)`,
            transition: "transform 0.24s cubic-bezier(0.22, 1.2, 0.36, 1)",
          }}
        >
          <rect x="68" y="24" width="34" height="68" rx="6" fill="#f7ebd4" stroke="#8c5327" strokeWidth="2.5" />
          <line x1="72" y1="58" x2="98" y2="58" stroke="#8c5327" strokeWidth="2" />
          <circle cx="85" cy="40" r="4" fill="#b84a27" />
          <circle cx="78" cy="72" r="3.2" fill="#3a281d" />
          <circle cx="92" cy="78" r="3.2" fill="#3a281d" />
        </g>
        <circle cx="102" cy="92" r="4" fill="#e5b869" stroke="#241811" strokeWidth="1.5" />
        <text x="56" y="103" fill="#ebd6b3" fontSize="10" fontWeight="800" letterSpacing="1.2">
          CAUSE TILE
        </text>

        {/* Branching topple trajectories & 3 carved domino arches A, B, C */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const y = targetY[idx];
          const x = 232 + idx * 96;
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <path
                d={`M 118 54 Q 174 ${y} ${x - 22} ${y}`}
                fill="none"
                stroke={active ? "#f2c166" : "#7c6148"}
                strokeWidth={active ? "3" : "1.8"}
                strokeDasharray="5 4"
              />
              <g
                style={{
                  transformOrigin: `${x + 14}px 94px`,
                  transform: `rotate(${active ? 19 : 0}deg)`,
                  transition: "transform 0.22s cubic-bezier(0.22, 1.25, 0.36, 1)",
                }}
              >
                <rect
                  x={x - 16}
                  y="30"
                  width="32"
                  height="64"
                  rx="6"
                  fill={active ? "#fff4dc" : "#dfd0b6"}
                  stroke={active ? "#e06d44" : "#6b5039"}
                  strokeWidth={active ? "2.8" : "2"}
                />
                <line x1={x - 12} y1="62" x2={x + 12} y2="62" stroke="#8c6849" strokeWidth="1.6" />
                <text x={x} y="51" textAnchor="middle" fill="#231710" fontSize="15" fontWeight="900">
                  {CONCEPT_LETTERS[idx]}
                </text>
                <circle cx={x} cy="77" r="5" fill={active ? "#e06d44" : "#6e5540"} />
              </g>
              <circle cx={x + 14} cy="94" r="3.5" fill="#d9a84e" />
            </g>
          );
        })}
      </svg>

      <div className="cgb-domino-grid" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-domino-tile"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-domino-top">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
            </div>
            <span className="cgb-domino-hinge" aria-hidden="true" />
            <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 2. perspective_shift — Brass Rooftop Viewfinder & Rotating Prism Dial */
function ViewfinderPrismBoard(p: SubBoardProps) {
  const angle = p.focusIdx === 0 ? -38 : p.focusIdx === 2 ? 38 : 0;
  const facetPos = [
    { x: 112, y: 66, deg: "315 DEG" },
    { x: 260, y: 24, deg: "000 DEG" },
    { x: 408, y: 66, deg: "045 DEG" },
  ] as const;
  return (
    <div className="cgb-shell cgb-kind-prism">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="14" fill="#182230" stroke="#cfa355" strokeWidth="2" />
        {/* Optical corner reticles */}
        <path d="M22 28 V18 H34 M498 28 V18 H486 M22 88 V98 H34 M498 88 V98 H486" fill="none" stroke="#cfa355" strokeWidth="2" />
        <path d="M 118 84 A 148 110 0 0 1 402 84" fill="none" stroke="#47607d" strokeWidth="1.6" strokeDasharray="3 4" />

        {/* Refracted beam toward focused facet */}
        {p.focusIdx !== null && (
          <line
            x1="260"
            y1="76"
            x2={facetPos[p.focusIdx].x}
            y2={facetPos[p.focusIdx].y}
            stroke="#f3c76b"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.85"
          />
        )}

        {/* Central rotating brass bezel & triangular prism */}
        <g
          style={{
            transformOrigin: "260px 76px",
            transform: `rotate(${angle}deg)`,
            transition: "transform 0.25s cubic-bezier(0.22, 1.15, 0.36, 1)",
          }}
        >
          <circle cx="260" cy="76" r="26" fill="#233246" stroke="#e5bb69" strokeWidth="3" />
          <polygon points="260,55 243,87 277,87" fill="#7bb6de" fillOpacity="0.42" stroke="#f6dd9c" strokeWidth="2" />
          <line x1="260" y1="45" x2="260" y2="52" stroke="#f6dd9c" strokeWidth="2.5" />
        </g>

        {/* 3 Optical Lens Facet Targets */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const pt = facetPos[idx];
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 19 : 16}
                fill={active ? "#f3c76b" : "#24354a"}
                stroke="#e5bb69"
                strokeWidth="2.4"
              />
              <text
                x={pt.x}
                y={pt.y + 5}
                textAnchor="middle"
                fill={active ? "#18202c" : "#f4ead5"}
                fontSize="14"
                fontWeight="900"
              >
                {CONCEPT_LETTERS[idx]}
              </text>
              <text x={pt.x} y={pt.y + 30} textAnchor="middle" fill="#a8bed6" fontSize="9.5" fontWeight="800">
                {pt.deg}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-prism-facets" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-prism-card"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-prism-aperture">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
            </div>
            <div className="cgb-prism-body">
              <div className="cgb-prism-meta">
                <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
                <span className="cgb-vernier">{facetPos[idx].deg}</span>
              </div>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 3. concept_forge — Artisan Kiln & Anvil Sorting Bench */
function KilnAnvilBoard(p: SubBoardProps) {
  const trayX = [172, 296, 420] as const;
  const chuteX = p.focusIdx !== null ? trayX[p.focusIdx] : 296;
  return (
    <div className="cgb-shell cgb-kind-forge">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#291914" stroke="#d4844e" strokeWidth="2" />
        {/* Terracotta brick kiln arch on left */}
        <path d="M 24 96 V 52 A 34 32 0 0 1 92 52 V 96 Z" fill="#4a2519" stroke="#d4844e" strokeWidth="2.5" />
        <path d="M 38 96 V 60 A 20 18 0 0 1 78 60 V 96 Z" fill="#e68a38" opacity="0.88" />
        {/* Blacksmith iron anvil stamp */}
        <path d="M 42 96 H 104 L 96 84 H 50 Z" fill="#59534f" />
        <text x="62" y="30" textAnchor="middle" fill="#f3cfa4" fontSize="9.5" fontWeight="900" letterSpacing="1.1">
          PATTERN KILN
        </text>

        {/* Overhead sliding artisan brass tongs */}
        <line x1="130" y1="24" x2="474" y2="24" stroke="#85553a" strokeWidth="3" />
        <g
          style={{
            transform: `translateX(${chuteX - 296}px)`,
            transition: "transform 0.22s cubic-bezier(0.22, 1.15, 0.36, 1)",
          }}
        >
          <rect x="278" y="15" width="36" height="16" rx="4" fill="#e29850" stroke="#26150f" strokeWidth="1.8" />
          <path d="M 288 31 L 283 45 M 304 31 L 309 45" stroke="#e29850" strokeWidth="2.5" strokeLinecap="round" />
        </g>

        {/* 3 Hammered Copper & Glazed Ceramic Trays */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const cx = trayX[idx];
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <path
                d={`M ${cx - 44} 56 H ${cx + 44} L ${cx + 36} 94 H ${cx - 36} Z`}
                fill={active ? "#d97b43" : "#4d3228"}
                stroke={active ? "#fbe2b4" : "#b8734b"}
                strokeWidth="2.4"
              />
              <circle cx={cx - 44} cy="62" r="4" fill="#e5aa68" />
              <circle cx={cx + 44} cy="62" r="4" fill="#e5aa68" />
              <text
                x={cx}
                y="81"
                textAnchor="middle"
                fill={active ? "#1f120d" : "#f5e3cc"}
                fontSize="16"
                fontWeight="900"
              >
                {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-anvil-trays" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-copper-tray"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <span className="cgb-tray-rivet" aria-hidden="true" />
            <span className="hb-d cgb-letter cgb-wax-stamp">{CONCEPT_LETTERS[idx]}</span>
            <div className="cgb-tray-well">
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
            <span className="cgb-tray-rivet" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

/* 4. argument_court — Interactive Courtroom Balance Scales */
function CourtScalesBoard(p: SubBoardProps) {
  // Without evidence selected, claim side sits heavier (-8 deg); previewing A/B/C tips the proof pan!
  const tilt = p.focusIdx === null ? -8 : p.focusIdx === 0 ? 9 : p.focusIdx === 1 ? 11 : 8;
  return (
    <div className="cgb-shell cgb-kind-scales">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#261b17" stroke="#deb462" strokeWidth="2" />
        {/* Carved marble pedestal & central brass pillar */}
        <rect x="158" y="96" width="84" height="10" rx="3" fill="#efe5d1" />
        <rect x="195" y="24" width="10" height="72" rx="3" fill="#d9ab52" />
        <circle cx="200" cy="24" r="7" fill="#f5d487" stroke="#241914" strokeWidth="2" />

        {/* Pivoting Brass Balance Beam */}
        <g
          style={{
            transformOrigin: "200px 24px",
            transform: `rotate(${tilt}deg)`,
            transition: "transform 0.28s cubic-bezier(0.22, 1.25, 0.36, 1)",
          }}
        >
          <line x1="92" y1="24" x2="308" y2="24" stroke="#f0c76e" strokeWidth="4.5" strokeLinecap="round" />
          {/* Left pan: CLAIM weight */}
          <line x1="98" y1="24" x2="84" y2="62" stroke="#c89e4b" strokeWidth="1.6" />
          <line x1="98" y1="24" x2="112" y2="62" stroke="#c89e4b" strokeWidth="1.6" />
          <path d="M 74 62 Q 98 74 122 62 Z" fill="#d9ab52" />
          <rect x="84" y="45" width="28" height="17" rx="3" fill="#8f3d2f" stroke="#f6dfb0" strokeWidth="1.4" />
          <text x="98" y="57" textAnchor="middle" fill="#fff6e3" fontSize="8.5" fontWeight="900">
            CLAIM
          </text>

          {/* Right pan: PROOF weight (loaded when hovering/speaking A, B, or C) */}
          <line x1="302" y1="24" x2="288" y2="62" stroke="#c89e4b" strokeWidth="1.6" />
          <line x1="302" y1="24" x2="316" y2="62" stroke="#c89e4b" strokeWidth="1.6" />
          <path d="M 278 62 Q 302 74 326 62 Z" fill="#d9ab52" />
          {p.focusIdx !== null && (
            <g>
              <rect x="287" y="41" width="30" height="21" rx="4" fill="#e8ba5a" stroke="#231812" strokeWidth="1.8" />
              <text x="302" y="56" textAnchor="middle" fill="#1e140f" fontSize="13" fontWeight="900">
                {CONCEPT_LETTERS[p.focusIdx]}
              </text>
            </g>
          )}
        </g>

        {/* Right-side marble weight rack for A, B, C */}
        <rect x="358" y="76" width="140" height="12" rx="4" fill="#e8dcc4" />
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const wx = 374 + idx * 44;
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <rect
                x={wx}
                y={active ? 44 : 50}
                width="30"
                height="26"
                rx="5"
                fill={active ? "#f4c96b" : "#785a32"}
                stroke="#f5e6c4"
                strokeWidth="1.8"
              />
              <circle cx={wx + 15} cy={active ? 41 : 47} r="4" fill="none" stroke="#f5e6c4" strokeWidth="1.8" />
              <text
                x={wx + 15}
                y={active ? 62 : 68}
                textAnchor="middle"
                fill={active ? "#1f150e" : "#fff5df"}
                fontSize="13"
                fontWeight="900"
              >
                {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-court-ledger" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-docket-slip"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-weight-medallion">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
            </div>
            <div className="cgb-docket-copy">
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 5. metaphor_bridge — Bay Stone Suspension Bridge Keystone Truss */
function BridgeKeystoneBoard(p: SubBoardProps) {
  const locked = p.focusIdx !== null;
  return (
    <div className="cgb-shell cgb-kind-bridge">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#1a262e" stroke="#7bc2ab" strokeWidth="2" />
        {/* Left & Right stone abutments (Idea 1 <-> Idea 2) */}
        <path d="M 16 98 V 40 H 92 L 106 98 Z" fill="#465761" stroke="#d9c096" strokeWidth="2" />
        <path d="M 504 98 V 40 H 428 L 414 98 Z" fill="#465761" stroke="#d9c096" strokeWidth="2" />
        <text x="54" y="68" textAnchor="middle" fill="#f5ead4" fontSize="10" fontWeight="900">
          IDEA I
        </text>
        <text x="466" y="68" textAnchor="middle" fill="#f5ead4" fontSize="10" fontWeight="900">
          IDEA II
        </text>

        {/* Stone arch & suspension cables */}
        <path
          d="M 96 86 Q 260 12 424 86"
          fill="none"
          stroke={locked ? "#f0c368" : "#6c8a86"}
          strokeWidth={locked ? "5" : "3.5"}
        />
        <path d="M 92 42 Q 170 64 236 44 M 428 42 Q 350 64 284 44" fill="none" stroke="#d9b468" strokeWidth="2" />

        {/* Central Keystone Arch Slot */}
        <polygon
          points="236,30 284,30 275,60 245,60"
          fill={locked ? "#f2c66d" : "#22333d"}
          stroke="#f5e4be"
          strokeWidth="2.4"
          strokeDasharray={locked ? undefined : "4 3"}
        />
        <text
          x="260"
          y="50"
          textAnchor="middle"
          fill={locked ? "#1b2428" : "#9db8b4"}
          fontSize="15"
          fontWeight="900"
        >
          {locked ? CONCEPT_LETTERS[p.focusIdx!] : "?"}
        </text>

        {/* 3 Candidate Keystones along the barge deck */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const kx = 176 + idx * 84;
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <polygon
                points={`${kx - 20},74 ${kx + 20},74 ${kx + 14},98 ${kx - 14},98`}
                fill={active ? "#68ba9e" : "#324752"}
                stroke="#e8d6b3"
                strokeWidth="2"
              />
              <text x={kx} y="91" textAnchor="middle" fill="#fffaf0" fontSize="13" fontWeight="900">
                {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-bridge-truss" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-keystone-block"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-keystone-cap">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
            </div>
            <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 6. time_architect — Heritage Tramway Timeline Switchboard */
function TramSwitchBoard(p: SubBoardProps) {
  const trackY = [30, 56, 82] as const;
  return (
    <div className="cgb-shell cgb-kind-tram">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#182720" stroke="#dfb968" strokeWidth="2" />
        {/* Past / Now / Next Timeline Station Headers */}
        <text x="58" y="24" textAnchor="middle" fill="#e6cfa1" fontSize="9.5" fontWeight="900" letterSpacing="1">
          PAST
        </text>
        <text x="192" y="24" textAnchor="middle" fill="#e6cfa1" fontSize="9.5" fontWeight="900" letterSpacing="1">
          NOW
        </text>
        <text x="322" y="24" textAnchor="middle" fill="#e6cfa1" fontSize="9.5" fontWeight="900" letterSpacing="1">
          NEXT
        </text>

        {/* Main trunk line splitting into 3 switched timeline tracks */}
        <line x1="26" y1="56" x2="106" y2="56" stroke="#dfb968" strokeWidth="4" />
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const y = trackY[idx];
          return (
            <g key={idx}>
              <path
                d={`M 106 56 C 148 56, 152 ${y}, 196 ${y} L 342 ${y}`}
                fill="none"
                stroke={active ? "#f4c86a" : "#4b695b"}
                strokeWidth={active ? "4" : "2.2"}
              />
              <circle cx="196" cy={y} r="5" fill={active ? "#e06848" : "#4b695b"} stroke="#f7ebd2" strokeWidth="1.5" />
              <circle cx="322" cy={y} r="6" fill={active ? "#f4c86a" : "#354d42"} stroke="#f7ebd2" strokeWidth="1.5" />
            </g>
          );
        })}

        {/* Signal-Box Brass Switch Levers A, B, C on right */}
        <rect x="366" y="84" width="134" height="12" rx="4" fill="#3a2c20" stroke="#dfb968" strokeWidth="1.5" />
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const lx = 392 + idx * 41;
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <g
                style={{
                  transformOrigin: `${lx}px 86px`,
                  transform: `rotate(${active ? 20 : -16}deg)`,
                  transition: "transform 0.22s cubic-bezier(0.22, 1.2, 0.36, 1)",
                }}
              >
                <line x1={lx} y1="86" x2={lx} y2="38" stroke="#e5be6b" strokeWidth="4" strokeLinecap="round" />
                <circle
                  cx={lx}
                  cy="34"
                  r="11"
                  fill={active ? "#dc6246" : "#2f473c"}
                  stroke="#f7ebd2"
                  strokeWidth="2"
                />
                <text x={lx} y="38" textAnchor="middle" fill="#fffaf0" fontSize="11.5" fontWeight="900">
                  {CONCEPT_LETTERS[idx]}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      <div className="cgb-tram-levers" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-tram-plate"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-lever-slot">
              <span className="cgb-lever-bar" aria-hidden="true" />
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
            </div>
            <div className="cgb-tram-copy">
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 7. word_alchemy — Botanical Conservatory Alembic Flasks & Intensity Gauge */
function AlembicFlasksBoard(p: SubBoardProps) {
  const flaskX = [174, 276, 378] as const;
  const gaugeFill = p.focusIdx === null ? 24 : 36 + p.focusIdx * 16;
  return (
    <div className="cgb-shell cgb-kind-alembic">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#152722" stroke="#6cc294" strokeWidth="2" />
        {/* Root & Affix source retort on left */}
        <circle cx="64" cy="72" r="22" fill="#214238" stroke="#cbe3d3" strokeWidth="2" />
        <path d="M 64 50 V 28 H 378" fill="none" stroke="#d99f4e" strokeWidth="3" />
        <text x="64" y="76" textAnchor="middle" fill="#e9f7ee" fontSize="9.5" fontWeight="900">
          ROOT
        </text>

        {/* 3 Connected Botanical Reagent Flasks A, B, C */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const fx = flaskX[idx];
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <line x1={fx} y1="28" x2={fx} y2="46" stroke="#d99f4e" strokeWidth="2.5" />
              <rect x={fx - 8} y="44" width="16" height="12" rx="2" fill="#294a3f" stroke="#d7ece0" strokeWidth="1.8" />
              <circle
                cx={fx}
                cy="77"
                r="22"
                fill={active ? "#2d6b52" : "#1d3830"}
                stroke={active ? "#f2cb72" : "#9dc7b2"}
                strokeWidth={active ? "2.8" : "2"}
              />
              <path
                d={`M ${fx - 19} 80 Q ${fx} ${active ? 70 : 78} ${fx + 19} 80 A 19 19 0 0 1 ${fx - 19} 80 Z`}
                fill={active ? "#68d39a" : "#3b7a5e"}
              />
              {active && (
                <>
                  <circle cx={fx - 7} cy="68" r="2.6" fill="#eafff2" />
                  <circle cx={fx + 6} cy="62" r="2" fill="#eafff2" />
                </>
              )}
              <text x={fx} y="83" textAnchor="middle" fill="#fffdf6" fontSize="15" fontWeight="900">
                {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}

        {/* Brass Nuance Intensity Gauge on right */}
        <rect x="458" y="24" width="18" height="72" rx="9" fill="#213830" stroke="#e2b45c" strokeWidth="2" />
        <rect
          x="462"
          y={92 - gaugeFill}
          width="10"
          height={gaugeFill}
          rx="5"
          fill="#f0be5d"
          style={{ transition: "all 0.24s ease" }}
        />
        <text x="467" y="19" textAnchor="middle" fill="#d9eadf" fontSize="8.5" fontWeight="900">
          TONE
        </text>
      </svg>

      <div className="cgb-alembic-rack" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-flask-card"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-flask-stopper">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
            </div>
            <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 8. dilemma_council — Crossroads Civic Compass & Cobblestone Map */
function CivicCompassBoard(p: SubBoardProps) {
  const needleAngle = p.focusIdx === 0 ? -58 : p.focusIdx === 2 ? 58 : 0;
  const routes = [
    { x: 110, y: 34, bearing: "NW · A" },
    { x: 260, y: 20, bearing: "N · B" },
    { x: 410, y: 34, bearing: "NE · C" },
  ] as const;
  return (
    <div className="cgb-shell cgb-kind-compass">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#2a201b" stroke="#e4b254" strokeWidth="2" />
        {/* 3 Cobblestone Radial Routes */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const r = routes[idx];
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <line
                x1="260"
                y1="82"
                x2={r.x}
                y2={r.y}
                stroke={active ? "#f3c15c" : "#6b5547"}
                strokeWidth={active ? "6" : "4"}
                strokeDasharray="7 4"
              />
              <rect
                x={r.x - 26}
                y={r.y - 12}
                width="52"
                height="24"
                rx="12"
                fill={active ? "#d95f43" : "#42322b"}
                stroke="#f5dfc0"
                strokeWidth="2"
              />
              <text x={r.x} y={r.y + 4} textAnchor="middle" fill="#fffaf0" fontSize="11" fontWeight="900">
                {r.bearing}
              </text>
            </g>
          );
        })}

        {/* Central Civic Brass Compass Rose */}
        <circle cx="260" cy="82" r="24" fill="#3b2c23" stroke="#eab95c" strokeWidth="2.6" />
        <circle cx="260" cy="82" r="18" fill="none" stroke="#8a6c53" strokeWidth="1.2" />
        <g
          style={{
            transformOrigin: "260px 82px",
            transform: `rotate(${needleAngle}deg)`,
            transition: "transform 0.25s cubic-bezier(0.22, 1.2, 0.36, 1)",
          }}
        >
          <polygon points="260,60 254,82 266,82" fill="#e25d42" />
          <polygon points="260,102 254,82 266,82" fill="#dfd2be" />
          <circle cx="260" cy="82" r="4" fill="#f4ca72" />
        </g>
      </svg>

      <div className="cgb-compass-routes" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-signpost-card"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-bearing-badge">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
              <small>{routes[idx].bearing.split(" ")[0]}</small>
            </div>
            <div className="cgb-signpost-copy">
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 9. story_director — Hinged Film Clapperboard & 35mm Storyboard Strip */
function DirectorClapperBoard(p: SubBoardProps) {
  const clapAngle = p.focusIdx !== null ? -2 : -14;
  return (
    <div className="cgb-shell cgb-kind-clapper">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#211e24" stroke="#e4b053" strokeWidth="2" />
        {/* Hinged top clapper stick */}
        <g
          style={{
            transformOrigin: "26px 36px",
            transform: `rotate(${clapAngle}deg)`,
            transition: "transform 0.2s cubic-bezier(0.22, 1.3, 0.36, 1)",
          }}
        >
          <rect x="24" y="22" width="184" height="14" rx="3" fill="#2c2830" stroke="#f2e6cf" strokeWidth="1.6" />
          <polygon points="44,22 62,22 50,36 32,36" fill="#f2e6cf" />
          <polygon points="88,22 106,22 94,36 76,36" fill="#f2e6cf" />
          <polygon points="132,22 150,22 138,36 120,36" fill="#f2e6cf" />
          <polygon points="176,22 194,22 182,36 164,36" fill="#f2e6cf" />
        </g>
        {/* Chalk slate body */}
        <rect x="24" y="38" width="184" height="58" rx="5" fill="#2b2930" stroke="#f2e6cf" strokeWidth="1.8" />
        <circle cx="30" cy="37" r="4" fill="#e4b053" />
        <text x="36" y="57" fill="#ebd8b5" fontSize="9.5" fontWeight="800" letterSpacing="1.2">
          COASTAL STAGE · ROLLING
        </text>
        <text x="36" y="80" fill="#f5c96b" fontSize="14" fontWeight="900">
          {p.focusIdx !== null ? `TAKE ${CONCEPT_LETTERS[p.focusIdx]} IN FOCUS` : "SELECT SCENE TAKE"}
        </text>

        {/* 3 Storyboard 35mm Reel Frames on right */}
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const fx = 232 + idx * 92;
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <rect
                x={fx}
                y="24"
                width="80"
                height="70"
                rx="6"
                fill={active ? "#4a3828" : "#2c2832"}
                stroke={active ? "#f4c564" : "#877c73"}
                strokeWidth={active ? "2.6" : "1.8"}
              />
              <line x1={fx + 8} y1="32" x2={fx + 72} y2="32" stroke="#cbbba2" strokeWidth="2" strokeDasharray="4 4" />
              <line x1={fx + 8} y1="86" x2={fx + 72} y2="86" stroke="#cbbba2" strokeWidth="2" strokeDasharray="4 4" />
              <text
                x={fx + 40}
                y="65"
                textAnchor="middle"
                fill={active ? "#ffd980" : "#efe5d4"}
                fontSize="16"
                fontWeight="900"
              >
                TAKE {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-storyboard-strip" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-take-card"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-take-slate">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
            </div>
            <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* 10. logic_vault — Lighthouse Brass Astrolabe Cipher Rings & Tumblers */
function AstrolabeVaultBoard(p: SubBoardProps) {
  const outerRot = p.focusIdx === 0 ? -32 : p.focusIdx === 1 ? 0 : p.focusIdx === 2 ? 32 : -14;
  const innerRot = p.focusIdx === 0 ? 28 : p.focusIdx === 1 ? -24 : p.focusIdx === 2 ? -48 : 18;
  const tumblerX = [254, 344, 434] as const;
  return (
    <div className="cgb-shell cgb-kind-astrolabe">
      <svg className="cgb-svg" viewBox="0 0 520 116" aria-hidden="true">
        <rect x="6" y="8" width="508" height="100" rx="12" fill="#18222e" stroke="#e0b861" strokeWidth="2" />
        {/* Concentric Engraved Brass Astrolabe Cipher Dial */}
        <g
          style={{
            transformOrigin: "110px 58px",
            transform: `rotate(${outerRot}deg)`,
            transition: "transform 0.28s cubic-bezier(0.22, 1.15, 0.36, 1)",
          }}
        >
          <circle cx="110" cy="58" r="42" fill="#213042" stroke="#e2ba64" strokeWidth="3" />
          <circle cx="110" cy="58" r="35" fill="none" stroke="#8aa6bf" strokeWidth="1.5" strokeDasharray="6 5" />
          <rect x="106" y="13" width="8" height="8" rx="2" fill="#f5d484" />
        </g>
        <g
          style={{
            transformOrigin: "110px 58px",
            transform: `rotate(${innerRot}deg)`,
            transition: "transform 0.28s cubic-bezier(0.22, 1.15, 0.36, 1)",
          }}
        >
          <circle cx="110" cy="58" r="24" fill="none" stroke="#f0ca75" strokeWidth="2.4" />
          <line x1="86" y1="58" x2="134" y2="58" stroke="#e2ba64" strokeWidth="1.6" />
          <rect x="107" y="31" width="6" height="7" rx="1.5" fill="#76c4c8" />
        </g>
        <circle
          cx="110"
          cy="58"
          r="10"
          fill={p.focusIdx !== null ? "#f7d988" : "#3a5068"}
          stroke="#fff6df"
          strokeWidth="2"
        />

        {/* Brass Alignment Bolt Bar & 3 Combination Tumblers A, B, C */}
        <line
          x1="154"
          y1="58"
          x2="474"
          y2="58"
          stroke={p.focusIdx !== null ? "#f2cb72" : "#4a5f75"}
          strokeWidth="3"
        />
        {SLOTS.map((idx) => {
          const active = p.focusIdx === idx;
          const tx = tumblerX[idx];
          return (
            <g
              key={idx}
              className="cgb-svg-hit"
              onMouseEnter={() => p.onHover(idx)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => !p.disabled && p.onPick(idx)}
            >
              <rect
                x={tx - 30}
                y={active ? 26 : 32}
                width="60"
                height="56"
                rx="10"
                fill={active ? "#e3ba62" : "#26374a"}
                stroke="#f3dfb6"
                strokeWidth="2.2"
              />
              <text
                x={tx}
                y={active ? 60 : 66}
                textAnchor="middle"
                fill={active ? "#17202b" : "#f5ebd6"}
                fontSize="17"
                fontWeight="900"
              >
                {CONCEPT_LETTERS[idx]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="cgb-vault-tumblers" role="group" aria-label={p.mechanic.artifactName}>
        {SLOTS.map((idx) => (
          <button
            key={idx}
            type="button"
            disabled={p.disabled}
            className="cgb-choice cgb-tumbler-key"
            {...slotAttrs(idx, p.voiceSlot, p.focusIdx)}
            onMouseEnter={() => p.onHover(idx)}
            onMouseLeave={() => p.onHover(null)}
            onFocus={() => p.onHover(idx)}
            onBlur={() => p.onHover(null)}
            onClick={() => p.onPick(idx)}
          >
            <div className="cgb-tumbler-notch">
              <span className="hb-d cgb-letter">{CONCEPT_LETTERS[idx]}</span>
            </div>
            <div className="cgb-tumbler-copy">
              <small className="cgb-slot-tag">{p.mechanic.slotLabels[idx]}</small>
              <span className="cgb-choice-text">{p.prompt.options[idx]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ConceptBoard(p: ConceptBoardProps) {
  const [hovered, setHovered] = useState<OptionSlot | null>(null);

  useEffect(() => {
    setHovered(null);
  }, [p.prompt.id]);

  const voiceSlot: OptionSlot | null =
    p.voiceIndex === 0 || p.voiceIndex === 1 || p.voiceIndex === 2 ? p.voiceIndex : null;
  const focusIdx: OptionSlot | null = hovered ?? voiceSlot;

  const boardStyle = {
    ["--cgb-ink" as string]: p.mechanic.accentInk,
    ["--cgb-paper" as string]: p.mechanic.paperTint,
  } as CSSProperties;

  const sub: SubBoardProps = {
    prompt: p.prompt,
    mechanic: p.mechanic,
    focusIdx,
    voiceSlot,
    disabled: !!p.disabled,
    onHover: setHovered,
    onPick: p.onPick,
  };

  return (
    <div className="cgb-root" data-board-kind={p.mechanic.boardKind} style={boardStyle}>
      <div className="cgb-header-strip">
        <span className="cgb-artifact-pill">{p.mechanic.artifactName}</span>
        <span className="cgb-instruction">{p.mechanic.boardInstruction}</span>
      </div>
      {p.mechanic.boardKind === "domino_cascade" && <DominoPierBoard {...sub} />}
      {p.mechanic.boardKind === "viewfinder_dial" && <ViewfinderPrismBoard {...sub} />}
      {p.mechanic.boardKind === "crucible_anvil" && <KilnAnvilBoard {...sub} />}
      {p.mechanic.boardKind === "balance_scales" && <CourtScalesBoard {...sub} />}
      {p.mechanic.boardKind === "bridge_keystone" && <BridgeKeystoneBoard {...sub} />}
      {p.mechanic.boardKind === "railway_switch" && <TramSwitchBoard {...sub} />}
      {p.mechanic.boardKind === "alembic_flasks" && <AlembicFlasksBoard {...sub} />}
      {p.mechanic.boardKind === "compass_crossroads" && <CivicCompassBoard {...sub} />}
      {p.mechanic.boardKind === "director_clapper" && <DirectorClapperBoard {...sub} />}
      {p.mechanic.boardKind === "astrolabe_rings" && <AstrolabeVaultBoard {...sub} />}
    </div>
  );
}
