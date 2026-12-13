/**
 * Evidence-backed Customizable Mystery Case Studio (primary ELA / ESL higher-order thinking).
 *
 * Research foundations (see docs/MYSTERY_GBL_RESEARCH.md):
 *   - Narrative clue hunting + structured evidence-report templates (Chu et al., 2026, arXiv:2607.09022v2)
 *   - Multi-hop imperfect-information & contradiction deduction (Zhong et al., 2026, arXiv:2604.11741v2;
 *     Wu et al., 2023, arXiv:2312.00746v2)
 *   - Immediate productive-struggle replay (Zhang et al., 2026, arXiv:2601.11586v1)
 *   - Peer concept-explanation & Claim-Evidence-Reasoning dialogue (Zhu et al., 2025, arXiv:2508.01169v1)
 *   - 4-phase inquiry scaffolding (Saito & Tadika, 2025, arXiv:2510.21719v1)
 *   - Target grammar/morphology embedded in interactive turns (Sundstedt et al., 2025, arXiv:2509.22287v1)
 *   - Pedagogy-to-play teacher authoring interface (Yang et al., 2026, arXiv:2603.03644v1;
 *     Moon & Khan, 2024, arXiv:2404.10649v1)
 *
 * Pure module: zero React, zero network calls. Compiles any topic-customized MysteryBlueprint (or
 * Master Template Case Files rows) into a CaseFile verified by checkCase().
 */
import type { Band } from "./levels";
import type { CustomCaseEntry, CustomGameSetup } from "./customTemplate";
import type { Question } from "./types";
import type { Bits, JobId, Look } from "./mystery/cast";
import { ART_KEYS, READING, checkCase } from "./casefiles/check";
import type { CaseFile, CaseSuspect, Cover, Evidence, EvidenceKind, Statement } from "./casefiles/types";

export type MysteryThemeId = "hotel" | "science_lab" | "museum" | "library" | "space_station";
export type BloomLevel = "analyze" | "evaluate" | "synthesize";

export interface MysteryThemeMeta {
  id: MysteryThemeId;
  name: string;
  settingHint: string;
  atmosphere: string;
  defaultArt: "hotel" | "greenhouse" | "door" | "carpet" | "paws" | "bed";
}

export const MYSTERY_THEMES: readonly MysteryThemeMeta[] = [
  {
    id: "library",
    name: "Storybook Library",
    settingHint: "Quiet lanterns, tall bookshelves, reading tables",
    atmosphere: "Warm walnut & brass reading room",
    defaultArt: "door",
  },
  {
    id: "science_lab",
    name: "Discovery Science Lab",
    settingHint: "Weather charts, glass jars, observation notebooks",
    atmosphere: "Deep teal laboratory & luminous glass",
    defaultArt: "greenhouse",
  },
  {
    id: "hotel",
    name: "Grand Hotel Midnight",
    settingHint: "Velvet halls, brass room keys, stormy courtyard",
    atmosphere: "Classic amber & midnight plum hall",
    defaultArt: "hotel",
  },
  {
    id: "museum",
    name: "Starlight Museum Hall",
    settingHint: "Locked display cases, gallery maps, night badges",
    atmosphere: "Royal indigo & gallery gold spotlights",
    defaultArt: "carpet",
  },
  {
    id: "space_station",
    name: "Orbital Science Deck",
    settingHint: "Airlock logs, hydroponic pods, starlight sensors",
    atmosphere: "Deep cosmic navy & cyan console glow",
    defaultArt: "door",
  },
];

export interface BloomGoalMeta {
  id: BloomLevel;
  label: string;
  thinkingVerb: string;
  teacherNote: string;
  defaultCerPrompt: string;
  defaultCerFrame: string;
}

export const BLOOM_GOALS: readonly BloomGoalMeta[] = [
  {
    id: "analyze",
    label: "Analyze (Compare & Spot Contradictions)",
    thinkingVerb: "Compare what each suspect said with real clues",
    teacherNote: "Students break down alibis, match timestamps, and pinpoint the exact clashing detail.",
    defaultCerPrompt: "Which clue breaks the suspect's alibi, and what detail proves it?",
    defaultCerFrame: "We know ___ did it because ___ shows ___, which clashes with their alibi.",
  },
  {
    id: "evaluate",
    label: "Evaluate (Weigh Evidence & Judge Claims)",
    thinkingVerb: "Test every claim against observed evidence",
    teacherNote: "Students separate strong proof from weak guesses and defend why innocent suspects are cleared.",
    defaultCerPrompt: "Why is this clue strong proof, while another clue clears an innocent suspect?",
    defaultCerFrame: "The strongest proof against ___ is ___ because ___.",
  },
  {
    id: "synthesize",
    label: "Synthesize (Reconstruct & Deduce)",
    thinkingVerb: "Connect clues across time to explain the full event",
    teacherNote: "Students link two or more clues into a logical sequence and build a deduction sentence.",
    defaultCerPrompt: "Put two clues together: what happened first, next, and last?",
    defaultCerFrame: "First ___, then ___, so ___ must have taken it.",
  },
];

export interface BlueprintSuspect {
  id: string;
  name: string;
  role: string;
  about: string;
  link: string;
  motive: string;
  publicAlibi: string;
  interrogationQ: string;
  interrogationA: string;
  isCulprit: boolean;
  job?: JobId;
}

export interface BlueprintEvidence {
  id: string;
  title: string;
  kind: EvidenceKind;
  batch: 0 | 1 | 2;
  lines: string[];
  gist: string;
  from?: string;
  art?: string;
  /** If set, this evidence proves that innocent suspect could not have done it. */
  clearsSuspectId?: string;
  /** True if this evidence supports the accusation against the culprit (never set together with clearsSuspectId). */
  supportsAccusation?: boolean;
}

export interface BlueprintContradiction {
  /** "public" targets the culprit's public alibi; "interview" targets their interrogation answer. */
  statementKind: "public" | "interview";
  evidenceId: string;
  why: string;
  reply: string;
}

export interface BlueprintTimelineItem {
  id: string;
  time: string;
  text: string;
  ask: boolean;
}

export interface MysteryBlueprint {
  id: string;
  topic: string;
  languageFocus: string;
  bloomLevel: BloomLevel;
  themeId: MysteryThemeId;
  title: string;
  tagline: string;
  setting: string;
  /** Optional oldest-classes murder cover; strictly ignored below band 2 even if true. */
  allowMurderCover: boolean;
  victimName: string;
  victimAbout: string;
  brief: string[];
  mission: string;
  introActs: [string, string, string, string];
  cerPrompt: string;
  cerFrame: string;
  suspects: BlueprintSuspect[];
  evidence: BlueprintEvidence[];
  contradiction: BlueprintContradiction;
  alibiAsk: string;
  alibiCorrect: string;
  alibiWrong1: string;
  alibiWrong2: string;
  timeline: BlueprintTimelineItem[];
  sayFrame: string;
  /** Must include {name} and be 3-12 words long. */
  sayAnswer: string;
  confession: string;
  caught: string;
  escaped: string;
  twist: string;
  /** Ready topic-aligned practice questions bundled when saving a brand-new Studio set. */
  starterQuestions?: Question[];
}

/* ------------------------------------------------------------------ helpers */

const VALID_JOBS: readonly JobId[] = [
  "librarian", "writer", "teacher", "painter",
  "doctor", "gardener", "explorer", "clockmaker",
  "baker", "chef", "singer", "pilot",
  "sailor", "dancer", "drummer", "magician",
];

const GORE_RE = /\b(kill|blood|stab|shot|shoot|gun|knife|poison|corpse|body|strangl|throat|wound|bleed|gore|scream)\w*/gi;
const DEATH_RE = /\b(dead|death|die[sd]?|murder\w*)\b/gi;

const clean = (s: string | undefined) => String(s ?? "").replace(/\s+/g, " ").trim();
const wordCount = (s: string) => clean(s).split(/\s+/).filter(Boolean).length;

function sanitizeSafety(text: string, allowDeath: boolean): string {
  let out = clean(text).replace(GORE_RE, "trouble");
  if (!allowDeath) out = out.replace(DEATH_RE, "missing");
  return out;
}

/**
 * Ensures every sentence stays within READING[band] words so teacher-edited copy never fails
 * readability checks for younger primary classes.
 */
export function fitBandText(text: string, band: Band, allowDeath = false): string {
  const safe = sanitizeSafety(text, allowDeath);
  if (!safe) return "";
  const limit = READING[band] ?? READING[3];
  const rawSentences = safe.split(/(?<=[.!?])\s+/).filter(Boolean);
  const out: string[] = [];

  for (const s of rawSentences) {
    if (wordCount(s) <= limit) {
      out.push(s);
      continue;
    }
    // Split long sentences at commas, semicolons, or dashes first; then chunk cleanly by word limit.
    const parts = s.split(/[,;—–]+|\s+(?:and|but|because|while|then|so)\s+/i).map(clean).filter(Boolean);
    for (const part of parts) {
      const ws = part.split(/\s+/).filter(Boolean);
      for (let i = 0; i < ws.length; i += limit) {
        let chunk = ws.slice(i, i + limit).join(" ").trim();
        if (!chunk) continue;
        chunk = chunk[0].toUpperCase() + chunk.slice(1);
        if (!/[.!?]$/.test(chunk)) chunk += ".";
        out.push(chunk);
      }
    }
  }
  return out.join(" ");
}

function makePortraitFace(index: number, job?: JobId): CaseSuspect["face"] {
  const n = Math.abs(index);
  const bits: Bits = {
    hat: n % 2 === 0,
    glasses: n % 3 === 1,
    scarf: n % 2 === 1,
    coat: n % 3 !== 0,
    item: n % 2 === 0,
    cat: n % 4 === 2,
    wet: n % 3 === 2,
  };
  const look: Look = {
    skin: n % 6,
    hair: (n * 2 + 1) % 7,
    hairStyle: (n + 2) % 6,
    hatStyle: n % 4,
    face: n % 3,
    brow: (n + 1) % 3,
    mouth: n % 4,
    nose: (n + 2) % 3,
    back: n % 5,
  };
  const safeJob = job && VALID_JOBS.includes(job) ? job : VALID_JOBS[n % VALID_JOBS.length];
  return {
    job: safeJob,
    bits,
    look,
    voice: {
      pitch: Math.round((0.82 + (n % 5) * 0.11) * 100) / 100,
      rate: Math.round((0.92 + (n % 3) * 0.04) * 100) / 100,
    },
  };
}

function rubricFor(band: Band): CaseFile["rubric"] {
  if (band === 0) return { culprit: 16, evidence: 14, say: 10 };
  return { culprit: 10, motive: 6, evidence: 10, alibi: 5, timeline: 5, say: 4 };
}

function safeArt(art: string | undefined, themeId: MysteryThemeId): string {
  if (art && ART_KEYS.includes(art)) return art;
  return MYSTERY_THEMES.find((t) => t.id === themeId)?.defaultArt ?? "hotel";
}

function normalizeTime(raw: string, index: number): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(clean(raw));
  if (m) {
    const h = Math.max(0, Math.min(23, Number(m[1])));
    const min = Math.max(0, Math.min(59, Number(m[2])));
    return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }
  const mins = 9 * 60 + index * 15;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ compiler */

/**
 * Compiles a teacher's MysteryBlueprint into a verified CaseFile for the class's band & cover.
 * Enforces child-safety gates: murder cover is ONLY allowed when band >= 2 AND blueprint allows it.
 */
export function compileBlueprintToCaseFile(
  bp: MysteryBlueprint,
  band: Band,
  requestedCover: Cover = "theft",
): CaseFile {
  const cover: Cover = band >= 2 && bp.allowMurderCover && requestedCover === "murder" ? "murder" : "theft";
  const allowDeath = cover === "murder";

  const suspects: CaseSuspect[] = bp.suspects.slice(0, 6).map((s, i) => ({
    id: clean(s.id) || `s${i + 1}`,
    name: clean(s.name) || `Guest ${i + 1}`,
    role: clean(s.role) || "helper",
    about: fitBandText(s.about || "Works at the school.", band, allowDeath),
    link: fitBandText(s.link || "Was near the room.", band, allowDeath),
    face: makePortraitFace(i, s.job),
  }));

  const culpritIdx = Math.max(0, bp.suspects.findIndex((s) => s.isCulprit));
  const culpritId = suspects[culpritIdx]?.id ?? suspects[0]?.id ?? "s1";

  const statements: Statement[] = [];
  bp.suspects.slice(0, 6).forEach((s, i) => {
    const sid = suspects[i].id;
    statements.push({
      id: `${sid}-pub`,
      by: sid,
      ask: "",
      text: fitBandText(s.publicAlibi || "I was in the hall.", band, allowDeath),
      focus: bp.languageFocus || undefined,
    });
    if (clean(s.interrogationQ) && clean(s.interrogationA)) {
      statements.push({
        id: `${sid}-ask`,
        by: sid,
        ask: fitBandText(s.interrogationQ, band, allowDeath),
        text: fitBandText(s.interrogationA, band, allowDeath),
        focus: bp.languageFocus || undefined,
      });
    }
  });

  const evidence: Evidence[] = bp.evidence.map((e, i) => {
    const id = clean(e.id) || `e${i + 1}`;
    const kind: EvidenceKind = e.kind || "note";
    const lines = (e.lines?.length ? e.lines : [e.gist || "A helpful clue."])
      .map((l) => fitBandText(l, band, allowDeath))
      .filter(Boolean);
    const base: Evidence = {
      id,
      kind,
      title: clean(e.title) || `Clue ${i + 1}`,
      batch: band === 0 ? (e.batch === 0 ? 0 : 1) : e.batch,
      from: clean(e.from) || undefined,
      lines,
      gist: fitBandText(e.gist || lines[0] || "Check this clue.", band, allowDeath),
      focus: bp.languageFocus || undefined,
    };
    if (kind === "photo" || kind === "map") {
      base.art = safeArt(e.art, bp.themeId);
      base.caption = fitBandText(lines[0] || base.gist, band, allowDeath);
    }
    return base;
  });

  // Guarantee at least one scene item (batch 0)
  if (evidence.length > 0 && !evidence.some((e) => e.batch === 0)) {
    evidence[0] = { ...evidence[0], batch: 0 };
  }

  // Ensure key contradiction points to culprit's valid statement & existing evidence
  const wantStmtId =
    bp.contradiction.statementKind === "interview" && statements.some((s) => s.id === `${culpritId}-ask`)
      ? `${culpritId}-ask`
      : `${culpritId}-pub`;
  const keyEvId = evidence.some((e) => e.id === bp.contradiction.evidenceId)
    ? bp.contradiction.evidenceId
    : evidence.find((e) => e.batch !== 0)?.id ?? evidence[0]?.id ?? "e1";

  const contradictions = [
    {
      id: "c-key",
      statement: wantStmtId,
      evidence: keyEvId,
      why: fitBandText(bp.contradiction.why || "This clue proves the alibi is false.", band, allowDeath),
      reply: fitBandText(bp.contradiction.reply || "Wait! You caught my mistake.", band, allowDeath),
      key: true,
    },
  ];

  // Clearing clues for innocent suspects (never clearing the culprit!)
  const clears = bp.evidence
    .filter((e) => e.clearsSuspectId && e.clearsSuspectId !== culpritId && suspects.some((s) => s.id === e.clearsSuspectId))
    .map((e) => ({
      suspect: e.clearsSuspectId!,
      evidence: clean(e.id),
      why: fitBandText(e.gist || "This clue clears this suspect.", band, allowDeath),
    }));

  const clearingEvidenceIds = new Set(clears.map((c) => c.evidence));

  // Supporting evidence: must have >= 2 items, include keyEvId, and NEVER include clearing evidence
  const supportSet = new Set<string>();
  if (evidence.some((e) => e.id === keyEvId) && !clearingEvidenceIds.has(keyEvId)) {
    supportSet.add(keyEvId);
  }
  for (const e of bp.evidence) {
    if (e.supportsAccusation && !clearingEvidenceIds.has(e.id) && evidence.some((x) => x.id === e.id)) {
      supportSet.add(e.id);
    }
  }
  for (const e of evidence) {
    if (supportSet.size >= 2) break;
    if (!clearingEvidenceIds.has(e.id)) supportSet.add(e.id);
  }

  const motives = suspects.map((s, i) => ({
    id: `m-${s.id}`,
    suspect: s.id,
    text: fitBandText(bp.suspects[i]?.motive || "Wanted the prize.", band, allowDeath),
  }));

  // Strictly increasing timeline times
  const rawTimeline = bp.timeline.length >= 3
    ? bp.timeline
    : [
        { id: "t1", time: "09:00", text: "Everyone arrived in the room.", ask: true },
        { id: "t2", time: "09:15", text: "The lights flickered out briefly.", ask: true },
        { id: "t3", time: "09:30", text: "The item was found missing.", ask: true },
      ];
  let prevMin = -1;
  const timeline = rawTimeline.map((t, i) => {
    let time = normalizeTime(t.time, i);
    const [hh, mm] = time.split(":").map(Number);
    let mins = hh * 60 + mm;
    if (mins <= prevMin) {
      mins = prevMin + 5;
      time = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
    }
    prevMin = mins;
    return {
      id: clean(t.id) || `t${i + 1}`,
      time,
      text: fitBandText(t.text, band, allowDeath),
      ask: t.ask,
    };
  });
  const askedCount = timeline.filter((t) => t.ask).length;
  if (askedCount < 3) {
    timeline.slice(0, 3).forEach((t) => { t.ask = true; });
  }

  const sayFrame = clean(bp.sayFrame).includes("___")
    ? clean(bp.sayFrame)
    : "___ took it because the clue proved their alibi false.";
  let sayAnswer = clean(bp.sayAnswer);
  if (!sayAnswer.includes("{name}")) sayAnswer = "{name} must have taken it.";
  const sayWords = wordCount(sayAnswer);
  if (sayWords < 3 || sayWords > 12) {
    sayAnswer = "{name} must have taken the missing item.";
  }

  const brief = (bp.brief.length ? bp.brief : [bp.mission || "A mystery needs sharp eyes."])
    .map((line) => fitBandText(line, band, allowDeath))
    .filter(Boolean);

  if (cover === "murder" && !brief.some((l) => /\bdead\b/i.test(l))) {
    brief.push(`${clean(bp.victimName) || "The host"} was found dead.`);
  }

  return {
    id: `custom-${clean(bp.id) || "case"}`,
    title: clean(bp.title) || "Custom Mystery Case",
    cover,
    band,
    brief,
    mission: fitBandText(bp.mission || "Find the lie and prove who did it.", band, allowDeath),
    victim: {
      name: clean(bp.victimName) || "The Missing Treasure",
      about: fitBandText(bp.victimAbout || "Locked inside before the bell.", band, allowDeath),
    },
    suspects,
    statements,
    evidence,
    contradictions,
    clears,
    culprit: culpritId,
    motives,
    supports: [...supportSet],
    alibi: {
      ask: fitBandText(bp.alibiAsk || "What broke the culprit's alibi?", band, allowDeath),
      options: [
        { id: "a1", text: fitBandText(bp.alibiCorrect || "A clue proved they were there.", band, allowDeath) },
        { id: "a2", text: fitBandText(bp.alibiWrong1 || "They dropped their hat outside.", band, allowDeath) },
        { id: "a3", text: fitBandText(bp.alibiWrong2 || "Nobody heard a sound.", band, allowDeath) },
      ],
      right: "a1",
    },
    timeline,
    say: { frame: sayFrame, answer: sayAnswer },
    rubric: rubricFor(band),
    confession: fitBandText(bp.confession || "You found every clue! I did it.", band, allowDeath),
    caught: fitBandText(bp.caught || "Case closed! Your evidence proved the truth.", band, allowDeath),
    escaped: fitBandText(bp.escaped || "Not quite! Look closely at the clues next time.", band, allowDeath),
    twist: fitBandText(bp.twist || "New sealed clues just arrived on the desk!", band, allowDeath),
  };
}

/**
 * Validates a MysteryBlueprint before saving so teachers see plain-English fairness checks immediately.
 * Returns an empty array when the case is ready to play fairly.
 */
export function validateBlueprint(bp: MysteryBlueprint, band: Band = 2): string[] {
  const issues: string[] = [];
  if (!clean(bp.title)) issues.push("Give your mystery a title.");
  if (!clean(bp.topic)) issues.push("Enter a curriculum topic (for example: Past Tense or Weather Science).");
  if (bp.suspects.length < 3 || bp.suspects.length > 6) {
    issues.push("A fair mystery needs between 3 and 6 suspects.");
  }
  const culprits = bp.suspects.filter((s) => s.isCulprit);
  if (culprits.length !== 1) {
    issues.push("Pick exactly one culprit among the suspects.");
  }
  const culpritId = culprits[0]?.id;
  for (const s of bp.suspects) {
    if (!s.isCulprit) {
      const hasClear = bp.evidence.some((e) => e.clearsSuspectId === s.id);
      if (!hasClear) {
        issues.push(`${s.name || "An innocent suspect"} needs one clue that clears them so teams never have to guess.`);
      }
    }
  }
  if (culpritId && bp.evidence.some((e) => e.clearsSuspectId === culpritId)) {
    issues.push("The culprit cannot also be cleared by a clue.");
  }
  if (issues.length > 0) return issues;

  const compiled = compileBlueprintToCaseFile(bp, band, "theft");
  return checkCase(compiled);
}

/**
 * Converts uploaded Master Excel Workbook `Case Files Story` rows into a playable MysteryBlueprint.
 */
export function blueprintFromCaseEntries(
  setup: CustomGameSetup | undefined,
  entries: CustomCaseEntry[] | undefined,
): MysteryBlueprint | null {
  if (!entries?.length) return null;
  const rawSuspects = entries.filter((e) => e.recordType === "suspect").slice(0, 6);
  const rawQuestions = entries.filter((e) => e.recordType === "question");
  const rawEvidence = entries.filter((e) => e.recordType === "evidence");
  const rawContradiction = entries.find((e) => e.recordType === "contradiction");
  if (rawSuspects.length < 3 || rawEvidence.length < 2) return null;

  let culpritIdx = rawSuspects.findIndex((s) => s.isCulprit);
  if (culpritIdx < 0) culpritIdx = 0;

  const suspects: BlueprintSuspect[] = rawSuspects.map((s, i) => {
    const q = rawQuestions.find((x) => x.roleOrRoom === s.id || x.roleOrRoom.toLowerCase() === s.title.toLowerCase());
    return {
      id: s.id || `s${i + 1}`,
      name: s.title || `Suspect ${i + 1}`,
      role: s.roleOrRoom || "guest",
      about: `${s.title} works as the ${s.roleOrRoom || "guest"}.`,
      link: "Was in the building during the event.",
      motive: i === culpritIdx ? "Wanted the missing treasure first." : `Wanted to protect the ${s.roleOrRoom || "hall"}.`,
      publicAlibi: s.text || "I stayed in the main room.",
      interrogationQ: q?.interrogationQuestion || "Where were you at midnight?",
      interrogationA: q?.text || s.text || "I never left my post.",
      isCulprit: i === culpritIdx,
    };
  });

  const innocentIds = suspects.filter((s) => !s.isCulprit).map((s) => s.id);
  const keyEvId = rawContradiction?.contradictsId && rawEvidence.some((e) => e.id === rawContradiction.contradictsId)
    ? rawContradiction.contradictsId
    : rawEvidence[0].id;

  // Map uploaded evidence plus guarantee clearing clues for every innocent suspect
  const evidence: BlueprintEvidence[] = rawEvidence.map((e, i) => ({
    id: e.id || `e${i + 1}`,
    title: e.title || `Evidence ${i + 1}`,
    kind: i === 0 ? "log" : "note",
    batch: i === 0 ? 0 : i < 3 ? 1 : 2,
    lines: [e.text || "Look closely at this record."],
    gist: e.text || "An important clue.",
    from: e.roleOrRoom || undefined,
    supportsAccusation: e.id === keyEvId || i <= 1,
  }));

  // Ensure there are at least 2 supporting non-clearing clues, then add clearing clues for each innocent suspect
  if (evidence.filter((e) => e.supportsAccusation).length < 2) {
    evidence.push({
      id: "e-scene-mark",
      title: "Room Door Check",
      kind: "note",
      batch: 0,
      lines: ["The brass lock opened from inside."],
      gist: "Someone inside used the key.",
      supportsAccusation: true,
    });
  }

  innocentIds.forEach((sid, idx) => {
    const s = suspects.find((x) => x.id === sid)!;
    evidence.push({
      id: `e-clear-${sid}`,
      title: `${s.name.split(" ")[0]} Witness Note`,
      kind: "witness",
      batch: idx % 2 === 0 ? 1 : 2,
      lines: [`Two staff members saw ${s.name} far away.`],
      gist: `${s.name} was seen far away.`,
      clearsSuspectId: sid,
      supportsAccusation: false,
    });
  });

  const culprit = suspects[culpritIdx];
  const hasCulpritInterview = rawQuestions.some((x) => x.roleOrRoom === culprit.id);

  return {
    id: "excel-case",
    topic: setup?.gameTitle || "Custom Classroom Mystery",
    languageFocus: "Past tense and cause-effect",
    bloomLevel: "analyze",
    themeId: "hotel",
    title: setup?.gameTitle || "Custom Case File",
    tagline: setup?.storyTagline || "LISTEN CLOSELY. CHECK EVERY CLUE.",
    setting: setup?.setting || "Grand Hall - Tonight",
    allowMurderCover: setup?.storyTone === "murder",
    victimName: "The Missing Item",
    victimAbout: setup?.blackoutLine || "Disappeared during the blackout.",
    brief: [
      setup?.blackoutTitle || "Something vanished tonight.",
      setup?.blackoutLine || "Every door stayed locked from inside.",
      "Compare every story with real evidence.",
    ],
    mission: setup?.goalTitle || "Spot the lie and prove who did it.",
    introActs: setup?.introActs ?? [
      "Everyone gathered inside the hall tonight.",
      "The lights went out. Something disappeared.",
      "Every clue is sealed. Check each suspect closely.",
      "Listen for details. Answer questions to uncover the truth.",
    ],
    cerPrompt: BLOOM_GOALS[0].defaultCerPrompt,
    cerFrame: BLOOM_GOALS[0].defaultCerFrame,
    suspects,
    evidence,
    contradiction: {
      statementKind: hasCulpritInterview ? "interview" : "public",
      evidenceId: keyEvId,
      why: rawContradiction?.whyLie || rawContradiction?.text || "This evidence proves the alibi is false.",
      reply: "Oh no! You checked the real record.",
    },
    alibiAsk: `What proved ${culprit.name}'s story was false?`,
    alibiCorrect: rawContradiction?.whyLie || "The record proved they lied about the key.",
    alibiWrong1: "A guest forgot their umbrella.",
    alibiWrong2: "The hall clock stopped early.",
    timeline: [
      { id: "t1", time: "11:40", text: "All guests entered the hall.", ask: true },
      { id: "t2", time: "11:48", text: "The key was signed out quietly.", ask: true },
      { id: "t3", time: "11:55", text: "The lights flickered out.", ask: true },
      { id: "t4", time: "12:00", text: "The treasure was found missing.", ask: true },
    ],
    sayFrame: "___ must have taken it because ___.",
    sayAnswer: "{name} must have taken the missing treasure.",
    confession: "You caught my lie! I hid it away.",
    caught: "Case closed! Your team proved the truth.",
    escaped: "The culprit got away. Check the clues again!",
    twist: "New sealed clues just arrived on the board!",
  };
}

/* ------------------------------------------------------------------ 4 Ready ELA/ESL Blueprints */

const q = (
  id: string,
  prompt: string,
  answer: string,
  options: string[],
  explain: string,
  trap: string,
  trapWhy: string,
  skill: Question["skill"],
  level: 1 | 2 | 3 = 1,
): Question => ({
  id,
  q: prompt,
  type: "choose",
  answer,
  accept: [],
  options,
  explain,
  trap,
  trapWhy,
  picture: "",
  level,
  seconds: 25,
  keywords: [],
  by: "tap",
  skill,
});

/**
 * Four ready-to-play, curriculum-aligned primary ELA/ESL blueprints.
 * Teachers can play them immediately or customize ANY field (topic, theme, story, suspects, clues, CER).
 */
export const TOPIC_BLUEPRINTS: readonly MysteryBlueprint[] = [
  {
    id: "ela-story-ending",
    topic: "ELA Reading: Character Motive & Cause-Effect",
    languageFocus: "Because / So & Character Motives",
    bloomLevel: "analyze",
    themeId: "library",
    title: "The Missing Story Ending",
    tagline: "ONE MISSING PAGE. FOUR READERS. ONE SECRET.",
    setting: "Maple School Library - Friday, 3:30 PM",
    allowMurderCover: false,
    victimName: "The Golden Storybook",
    victimAbout: "The final chapter disappeared before Story Hour.",
    brief: [
      "The final page vanished from our storybook.",
      "Four helpers stayed in the quiet library.",
      "Compare each motive with the real clues.",
    ],
    mission: "Find the missing page and catch the lie.",
    introActs: [
      "3:30 PM. Rain taps on Maple School Library windows before Story Hour.",
      "Oh no! The final page of the Golden Storybook is missing from the stand.",
      "Four library helpers were inside. Their clues are locked behind golden seals.",
      "Listen closely to every motive. Answer questions to break the locks and solve it!",
    ],
    cerPrompt: "Which clue proves who took the page, and what was their motive?",
    cerFrame: "___ took the page because ___ shows they were at the shelf.",
    suspects: [
      {
        id: "milo",
        name: "Milo Reed",
        role: "book artist",
        about: "Milo draws colorful maps for school books.",
        link: "He wanted to draw a new dragon ending.",
        motive: "Wanted to rewrite the dragon ending.",
        publicAlibi: "I never touched the gold book today.",
        interrogationQ: "Why is green ink on your sleeve?",
        interrogationA: "I only painted trees at the back table.",
        isCulprit: true,
        job: "painter",
      },
      {
        id: "tessa",
        name: "Tessa Lin",
        role: "head librarian",
        about: "Tessa keeps every library shelf neat.",
        link: "She holds the key to the glass case.",
        motive: "Wanted to repair a torn corner.",
        publicAlibi: "I checked in returns at the front desk.",
        interrogationQ: "Did you walk past the display stand?",
        interrogationA: "No. I helped three younger readers sign out.",
        isCulprit: false,
        job: "librarian",
      },
      {
        id: "omar",
        name: "Omar Chen",
        role: "story club captain",
        about: "Omar reads loud stories to first graders.",
        link: "He reads the Golden Storybook every Friday.",
        motive: "Wanted extra practice before the show.",
        publicAlibi: "I carried beanbags from the music room.",
        interrogationQ: "Who saw you in the hallway?",
        interrogationA: "The music teacher held the hall door open.",
        isCulprit: false,
        job: "writer",
      },
      {
        id: "nina",
        name: "Nina Bell",
        role: "plant helper",
        about: "Nina waters ferns by the sunny window.",
        link: "Her watering can sits near the book stand.",
        motive: "Accidentally splashed water on the page.",
        publicAlibi: "I watered plants outside in the courtyard.",
        interrogationQ: "Were you inside at three o'clock?",
        interrogationA: "No. I stayed outside until the rain started.",
        isCulprit: false,
        job: "gardener",
      },
    ],
    evidence: [
      {
        id: "ev-stand",
        title: "Open Book Stand",
        kind: "photo",
        batch: 0,
        art: "door",
        lines: ["A fresh green ink smudge marks page forty."],
        gist: "Green paint ink touched the missing page.",
        supportsAccusation: true,
      },
      {
        id: "ev-sketch",
        title: "Crumpled Sketch Note",
        kind: "note",
        batch: 1,
        from: "Art Table",
        lines: ["Page 40 draft: add a friendly dragon! Signed M.R."],
        gist: "Milo planned to rewrite page forty.",
        supportsAccusation: true,
      },
      {
        id: "ev-stamp",
        title: "Green Paint Thumbprint",
        kind: "log",
        batch: 1,
        from: "Book Stand Glass",
        lines: ["3:15 PM: Fresh green ink print matches Milo's brush."],
        gist: "Milo touched the gold book at 3:15.",
        supportsAccusation: true,
      },
      {
        id: "ev-desk",
        title: "Front Desk Stamp Log",
        kind: "log",
        batch: 1,
        from: "Check-Out Desk",
        lines: ["Tessa stamped books nonstop from 3:00 to 3:30."],
        gist: "Tessa stayed at the front desk all afternoon.",
        clearsSuspectId: "tessa",
        supportsAccusation: false,
      },
      {
        id: "ev-hall",
        title: "Music Teacher Note",
        kind: "witness",
        batch: 2,
        from: "Ms. Park",
        lines: ["Omar moved ten beanbags with me at 3:15."],
        gist: "Omar was in the music room at 3:15.",
        clearsSuspectId: "omar",
        supportsAccusation: false,
      },
      {
        id: "ev-gate",
        title: "Courtyard Rain Photo",
        kind: "photo",
        batch: 2,
        art: "greenhouse",
        lines: ["Nina locked the garden gate outside at 3:20."],
        gist: "Nina stayed outside in the courtyard.",
        clearsSuspectId: "nina",
        supportsAccusation: false,
      },
    ],
    contradiction: {
      statementKind: "public",
      evidenceId: "ev-stamp",
      why: "Milo said he never touched the book, but his green ink print is on it.",
      reply: "Okay! I borrowed page forty to draw a happier dragon ending!",
    },
    alibiAsk: "What broke Milo's story?",
    alibiCorrect: "His green paint print was on the book stand.",
    alibiWrong1: "He carried beanbags in the hall.",
    alibiWrong2: "He watered ferns outside in the rain.",
    timeline: [
      { id: "t1", time: "15:00", text: "Storybook sat safe on the stand.", ask: true },
      { id: "t2", time: "15:10", text: "Milo painted green trees nearby.", ask: true },
      { id: "t3", time: "15:15", text: "Green ink smudged the gold book.", ask: true },
      { id: "t4", time: "15:30", text: "Page forty was found missing.", ask: true },
    ],
    sayFrame: "___ took the page because ___.",
    sayAnswer: "{name} took the page to draw a dragon.",
    confession: "I am sorry! Here is page forty, safe in my folder.",
    caught: "Case closed! You read the clues like true detectives.",
    escaped: "Not yet! Compare the ink clue with every alibi.",
    twist: "Two new witness notes just arrived at the desk!",
    starterQuestions: [
      q("ela1", "Milo hid the page ___ he wanted a new dragon ending.", "because", ["because", "before", "under", "until"], "Use because to explain the reason or motive behind an action.", "until", "Until talks about time, not a character's reason.", "concept", 1),
      q("ela2", "Which word means the reason a character acts?", "motive", ["motive", "setting", "chapter", "title"], "A motive is why a character chooses to do something in a story.", "setting", "Setting tells where and when the story happens, not why.", "vocabulary", 1),
      q("ela3", "The floor was wet, ___ Nina grabbed a dry towel.", "so", ["so", "because", "if", "when"], "Use so to show the result that happened next.", "because", "Because introduces the cause, while so introduces the result.", "grammar", 1),
      q("ela4", "Two clues do not match a suspect's story. What did you find?", "a contradiction", ["a contradiction", "a summary", "a title", "a bookmark"], "A contradiction happens when a real clue proves a statement false.", "a summary", "A summary retells main ideas; a contradiction shows a clash.", "concept", 2),
      q("ela5", "Tessa ___ ten library books at three o'clock.", "stamped", ["stamped", "stamp", "stamping", "stamps"], "A finished past action at three o'clock uses past simple: stamped.", "stamp", "Stamp talks about now; yesterday or three o'clock needs stamped.", "grammar", 1),
      q("ela6", "Why is the Front Desk Stamp Log important?", "It clears Tessa.", ["It clears Tessa.", "It proves Tessa lied.", "It shows the weather.", "It names the dragon."], "Evidence that places a suspect somewhere else clears them fairly.", "It proves Tessa lied.", "The log agrees with Tessa's story, so it clears her.", "concept", 2),
    ],
  },

  {
    id: "science-rain-gauge",
    topic: "Primary Science: Weather & Evidence Evaluation",
    languageFocus: "Observation vs. Guess & Past Continuous",
    bloomLevel: "evaluate",
    themeId: "science_lab",
    title: "The Vanishing Rain Gauge",
    tagline: "ONE STORM EXPERIMENT. FOUR YOUNG SCIENTISTS.",
    setting: "Discovery Lab Terrace - Tuesday, 10:00 AM",
    allowMurderCover: false,
    victimName: "Class Rain Gauge",
    victimAbout: "The glass rainfall cylinder vanished before Science Fair.",
    brief: [
      "Our class rain gauge vanished from the roof.",
      "Four lab helpers worked near the terrace.",
      "Weigh real observations against weak guesses.",
    ],
    mission: "Test every claim and find the missing gauge.",
    introActs: [
      "10:00 AM. Our Science Fair weather table is almost ready on the terrace.",
      "Wait! The glass rain gauge with all week's rainfall data has vanished!",
      "Four junior scientists were nearby. Every lab note is sealed for now.",
      "Weigh real data against excuses. Answer questions to unlock the lab proofs!",
    ],
    cerPrompt: "Which observation is strongest proof, and which clue clears another helper?",
    cerFrame: "The strongest proof against ___ is ___ because it shows ___.",
    suspects: [
      {
        id: "kenji",
        name: "Kenji Sato",
        role: "weather tracker",
        about: "Kenji graphs wind and rain every morning.",
        link: "He wanted higher rainfall numbers for his chart.",
        motive: "Wanted to check the glass scale early.",
        publicAlibi: "I stayed dry inside the computer corner.",
        interrogationQ: "Why are your sneakers soaked with rain?",
        interrogationA: "I never went out to the wet terrace.",
        isCulprit: true,
        job: "explorer",
      },
      {
        id: "clara",
        name: "Clara Diaz",
        role: "plant scientist",
        about: "Clara measures bean sprouts in sunlight.",
        link: "She keeps measuring cups beside the rain gauge.",
        motive: "Needed a tall glass cylinder for seeds.",
        publicAlibi: "I measured five bean jars in Lab B.",
        interrogationQ: "Did you borrow any glass tubes?",
        interrogationA: "No. All my plastic cups stayed in Lab B.",
        isCulprit: false,
        job: "doctor",
      },
      {
        id: "sam",
        name: "Sam Osei",
        role: "timekeeper",
        about: "Sam logs every science bell and timer.",
        link: "He locks the terrace door after recess.",
        motive: "Wanted to lock up early before wind.",
        publicAlibi: "I fixed the wall clock in the hall.",
        interrogationQ: "When did you check the terrace?",
        interrogationA: "I did not reach the roof until ten.",
        isCulprit: false,
        job: "clockmaker",
      },
      {
        id: "maya",
        name: "Maya Tran",
        role: "poster designer",
        about: "Maya paints cloud charts for the fair.",
        link: "She sketched the rain gauge yesterday.",
        motive: "Needed to copy the centimeter marks.",
        publicAlibi: "I painted cumulus clouds in the art room.",
        interrogationQ: "Where were you at nine forty-five?",
        interrogationA: "I hung posters with the art teacher.",
        isCulprit: false,
        job: "teacher",
      },
    ],
    evidence: [
      {
        id: "sc-print",
        title: "Wet Terrace Door",
        kind: "photo",
        batch: 0,
        art: "greenhouse",
        lines: ["Wet blue sneaker prints lead back inside."],
        gist: "Someone with wet sneakers walked from the roof.",
        supportsAccusation: true,
      },
      {
        id: "sc-sensor",
        title: "Terrace Door Sensor",
        kind: "log",
        batch: 1,
        from: "Lab Tablet",
        lines: ["9:45 AM: Badge K.S. opened the wet terrace door."],
        gist: "Kenji went onto the terrace at 9:45.",
        supportsAccusation: true,
      },
      {
        id: "sc-chart",
        title: "Damp Graph Notebook",
        kind: "note",
        batch: 1,
        from: "Computer Desk",
        lines: ["Raindrops cover Kenji's 9:48 rainfall note."],
        gist: "Kenji wrote rain numbers right after 9:45.",
        supportsAccusation: true,
      },
      {
        id: "sc-labb",
        title: "Lab B Photo Log",
        kind: "photo",
        batch: 1,
        art: "door",
        lines: ["Clara logged bean heights in Lab B at 9:45."],
        gist: "Clara stayed in Lab B at 9:45.",
        clearsSuspectId: "clara",
        supportsAccusation: false,
      },
      {
        id: "sc-clock",
        title: "Hallway Repair Sign",
        kind: "witness",
        batch: 2,
        from: "Nurse Hoa",
        lines: ["Sam adjusted the hallway clock beside me at 9:45."],
        gist: "Sam was fixing the hallway clock.",
        clearsSuspectId: "sam",
        supportsAccusation: false,
      },
      {
        id: "sc-art",
        title: "Art Room Sign-In",
        kind: "log",
        batch: 2,
        from: "Art Studio",
        lines: ["Maya painted cloud posters from 9:30 to 10:00."],
        gist: "Maya stayed in the art room.",
        clearsSuspectId: "maya",
        supportsAccusation: false,
      },
    ],
    contradiction: {
      statementKind: "public",
      evidenceId: "sc-sensor",
      why: "Kenji said he stayed inside, but his badge opened the terrace door.",
      reply: "Fine! I brought the gauge inside so wind would not tip it!",
    },
    alibiAsk: "Which clue proves Kenji went onto the terrace?",
    alibiCorrect: "His badge opened the terrace door at 9:45.",
    alibiWrong1: "He likes drawing cloud shapes.",
    alibiWrong2: "The bean sprouts grew two centimeters.",
    timeline: [
      { id: "t1", time: "09:30", text: "Rain filled the roof gauge.", ask: true },
      { id: "t2", time: "09:45", text: "Badge K.S. opened the roof door.", ask: true },
      { id: "t3", time: "09:48", text: "Raindrops fell on the graph book.", ask: true },
      { id: "t4", time: "10:00", text: "The empty stand was discovered.", ask: true },
    ],
    sayFrame: "The evidence shows ___ took the gauge because ___.",
    sayAnswer: "{name} took the rain gauge from the roof.",
    confession: "I hid it under my desk so the storm would not break it!",
    caught: "Great scientific thinking! You trusted real data over guesses.",
    escaped: "Re-check the lab logs. Real data never lies!",
    twist: "Two more hallway records just unlocked!",
    starterQuestions: [
      q("sci1", "A rain gauge measures how much ___ fell.", "rain", ["rain", "wind", "sunlight", "sand"], "A rain gauge collects rainwater and measures its depth in millimeters.", "wind", "An anemometer measures wind speed, not a rain gauge.", "vocabulary", 1),
      q("sci2", "Which sentence is a scientific observation, not a guess?", "The shoes are wet.", ["The shoes are wet.", "He looks sneaky.", "Maybe it broke.", "I think he ran."], "An observation states what you can directly see or measure.", "He looks sneaky.", "Saying someone looks sneaky is an opinion, not measured evidence.", "concept", 2),
      q("sci3", "Clara ___ bean sprouts when the bell rang.", "was measuring", ["was measuring", "measured", "measures", "measure"], "Use past continuous (was + -ing) for an action already in progress.", "measures", "Measures is present tense, not an action in the past.", "grammar", 2),
      q("sci4", "If a badge log shows 9:45, what does it prove?", "When the door opened.", ["When the door opened.", "Who likes storms.", "How cold it was.", "Why clouds form."], "A door sensor records the exact badge and time the door opened.", "Who likes storms.", "Logs show factual times and actions, not personal feelings.", "concept", 2),
      q("sci5", "Why should scientists check more than one clue?", "To be sure.", ["To be sure.", "To guess faster.", "To skip the test.", "To hide data."], "Combining two independent clues makes a conclusion much more reliable.", "To guess faster.", "Science values accurate proof over fast guessing.", "concept", 1),
      q("sci6", "Sam ___ not go onto the terrace at 9:45.", "did", ["did", "was", "were", "has"], "Use did not + base verb (did not go) for past negative.", "was", "Was not goes with -ing verbs or adjectives, not base verb go.", "grammar", 1),
    ],
  },

  {
    id: "esl-midnight-bakery",
    topic: "ESL Grammar: Past Tense & Time Sequence",
    languageFocus: "Past Simple & Sequencing (First, Next, Then)",
    bloomLevel: "analyze",
    themeId: "hotel",
    title: "The Midnight Bakery Mix-Up",
    tagline: "ONE MISSING CAKE. FOUR CHEFS. ONE TIMELINE.",
    setting: "Hotel Midnight Kitchen - Saturday, 8:30 PM",
    allowMurderCover: false,
    victimName: "The Starlight Cake",
    victimAbout: "The prize chocolate cake disappeared before dinner.",
    brief: [
      "The Starlight Cake vanished from the cool shelf.",
      "Four hotel helpers walked past the kitchen.",
      "Check the exact times to spot the lie.",
    ],
    mission: "Put the times in order and catch the cake taker.",
    introActs: [
      "8:30 PM. Guests wait in Hotel Midnight for the famous Starlight Cake.",
      "Wait a second! The silver cake stand is empty, and cocoa dust covers the floor!",
      "Four hotel helpers passed the kitchen. Every clue is sealed tight.",
      "Listen for exact times and past-tense clues. Break the locks to solve the mix-up!",
    ],
    cerPrompt: "How does the kitchen timeline prove who told a lie?",
    cerFrame: "First ___, then ___, so ___ could not have been where they claimed.",
    suspects: [
      {
        id: "bruno",
        name: "Chef Bruno",
        role: "pastry helper",
        about: "Bruno frosts tall birthday cakes.",
        link: "He knows the secret fridge code.",
        motive: "Wanted to hide a crooked icing layer.",
        publicAlibi: "I never entered the kitchen after eight.",
        interrogationQ: "Why is silver ribbon in your pocket?",
        interrogationA: "I wrapped tea boxes in the lobby.",
        isCulprit: true,
        job: "baker",
      },
      {
        id: "lena",
        name: "Lena Frost",
        role: "singer",
        about: "Lena sings jazz songs in the lounge.",
        link: "She loves dark chocolate cake.",
        motive: "Wanted a quick slice before her song.",
        publicAlibi: "I sang on stage from eight to eight-thirty.",
        interrogationQ: "Did you take a break at eight-fifteen?",
        interrogationA: "No. Twenty guests clapped for every song.",
        isCulprit: false,
        job: "singer",
      },
      {
        id: "hugo",
        name: "Hugo Marsh",
        role: "bellhop",
        about: "Hugo pushes shiny luggage carts.",
        link: "His cart passes the pantry door.",
        motive: "Wanted a snack after carrying bags.",
        publicAlibi: "I carried suitcases to floor four.",
        interrogationQ: "Who rode the lift with you?",
        interrogationA: "A family of four rode up at eight-fifteen.",
        isCulprit: false,
        job: "pilot",
      },
      {
        id: "pip",
        name: "Pip Clover",
        role: "tea chef",
        about: "Pip brews mint tea for evening guests.",
        link: "She shares the big oven with Bruno.",
        motive: "Needed fridge space for lemon tarts.",
        publicAlibi: "I served hot tea in the garden tent.",
        interrogationQ: "Did you open the cool room?",
        interrogationA: "No. I stayed in the tent pouring tea.",
        isCulprit: false,
        job: "chef",
      },
    ],
    evidence: [
      {
        id: "bk-cocoa",
        title: "Cocoa Footprints",
        kind: "photo",
        batch: 0,
        art: "carpet",
        lines: ["Cocoa prints walk from the fridge to the pantry."],
        gist: "Someone carried the cake into the pantry.",
        supportsAccusation: true,
      },
      {
        id: "bk-code",
        title: "Fridge Keypad Log",
        kind: "log",
        batch: 1,
        from: "Kitchen Fridge",
        lines: ["8:15 PM: Chef Bruno's code opened the fridge."],
        gist: "Bruno opened the kitchen fridge at 8:15.",
        supportsAccusation: true,
      },
      {
        id: "bk-note",
        title: "Icing Fix Note",
        kind: "note",
        batch: 1,
        from: "Pantry Shelf",
        lines: ["Fix the top frosting fast! - B."],
        gist: "Bruno hid the cake to fix the frosting.",
        supportsAccusation: true,
      },
      {
        id: "bk-stage",
        title: "Lounge Song List",
        kind: "witness",
        batch: 1,
        from: "Pianist",
        lines: ["Lena sang nonstop beside my piano at 8:15."],
        gist: "Lena was singing on stage at 8:15.",
        clearsSuspectId: "lena",
        supportsAccusation: false,
      },
      {
        id: "bk-lift",
        title: "Elevator Camera Note",
        kind: "log",
        batch: 2,
        from: "Front Desk",
        lines: ["8:15 PM: Hugo unloaded four bags on floor four."],
        gist: "Hugo was on floor four at 8:15.",
        clearsSuspectId: "hugo",
        supportsAccusation: false,
      },
      {
        id: "bk-tent",
        title: "Tea Tent Receipt",
        kind: "bill",
        batch: 2,
        from: "Garden Tent",
        lines: ["8:15 PM: Pip poured twelve cups of mint tea."],
        gist: "Pip was serving tea outside at 8:15.",
        clearsSuspectId: "pip",
        supportsAccusation: false,
      },
    ],
    contradiction: {
      statementKind: "public",
      evidenceId: "bk-code",
      why: "Bruno said he stayed out after eight, but his code opened the fridge.",
      reply: "Oh! I hid the cake to fix a bumpy icing star!",
    },
    alibiAsk: "What proved Bruno entered the kitchen?",
    alibiCorrect: "His keypad code opened the fridge at 8:15.",
    alibiWrong1: "Lena sang a song in the lounge.",
    alibiWrong2: "Hugo pushed a cart to floor four.",
    timeline: [
      { id: "t1", time: "20:00", text: "The cake chilled inside the fridge.", ask: true },
      { id: "t2", time: "20:15", text: "Bruno's code opened the fridge.", ask: true },
      { id: "t3", time: "20:20", text: "Cocoa dust fell near the pantry.", ask: true },
      { id: "t4", time: "20:30", text: "The silver stand was found empty.", ask: true },
    ],
    sayFrame: "___ took the cake at 8:15 because ___.",
    sayAnswer: "{name} opened the fridge at eight fifteen.",
    confession: "I only wanted the frosting to look perfect! Here is the cake!",
    caught: "Bravo! Your timeline solved the kitchen mix-up.",
    escaped: "Look at the 8:15 clues again and try once more!",
    twist: "Two fresh hotel logs just arrived from the lobby!",
    starterQuestions: [
      q("bk1", "At 8:15, someone ___ the kitchen fridge.", "opened", ["opened", "open", "opening", "opens"], "A completed action at 8:15 uses past simple: opened.", "open", "Open is base form; past simple adds -ed.", "grammar", 1),
      q("bk2", "First the cake chilled. ___ someone took it out.", "Next", ["Next", "Before", "Never", "Under"], "Use Next or Then to show the event that comes second.", "Before", "Before points backward in time, not forward.", "concept", 1),
      q("bk3", "Hugo ___ suitcases up to floor four.", "carried", ["carried", "carryed", "carry", "carries"], "Verbs ending in consonant + y change y to ied in past simple: carried.", "carryed", "Remember to change y to i before adding -ed: carried.", "grammar", 2),
      q("bk4", "Pip did not ___ into the kitchen.", "go", ["go", "went", "going", "goes"], "After did not, always use the base verb: did not go.", "went", "Do not use past tense twice; did already shows past time.", "grammar", 1),
      q("bk5", "Which word means a printed record of times and events?", "a log", ["a log", "a napkin", "a song", "a spoon"], "A log keeps an exact time-ordered list of what happened.", "a song", "A song is music, while a log records factual times.", "vocabulary", 1),
      q("bk6", "Lena ___ on stage when the cake vanished.", "sang", ["sang", "sing", "singed", "sings"], "Sing is an irregular verb; its past simple form is sang.", "singed", "Sing does not take -ed; the past form is sang.", "grammar", 1),
    ],
  },

  {
    id: "upper-museum-blackout",
    topic: "Upper Primary Deduction: Modals & Two-Step Proof",
    languageFocus: "Modals of Deduction (must have / couldn't have)",
    bloomLevel: "synthesize",
    themeId: "museum",
    title: "Blackout at Starlight Museum",
    tagline: "ONE BLACKOUT. FOUR CURATORS. CONNECT TWO CLUES.",
    setting: "Starlight Museum Hall - Midnight",
    allowMurderCover: true,
    victimName: "Curator Sterling",
    victimAbout: "Guarded the Moon Compass before the midnight blackout.",
    brief: [
      "The gallery lights failed right at midnight.",
      "The priceless Moon Compass vanished from Case Four.",
      "Connect two clues to expose the false alibi.",
    ],
    mission: "Synthesize the clues and prove who crossed the gallery.",
    introActs: [
      "11:50 PM. Starlight Museum closes its bronze doors for the night.",
      "12:00 AM. The breaker trips! When emergency lamps glow, Case Four is empty.",
      "Four museum staff hold night passes. Every clue is sealed behind gold locks.",
      "Listen closely and link two clues together. Deduce who must have done it!",
    ],
    cerPrompt: "Synthesize two clues using 'must have' and 'couldn't have' to justify your accusation.",
    cerFrame: "___ must have taken it because ___, and ___ couldn't have done it because ___.",
    suspects: [
      {
        id: "vance",
        name: "Victor Vance",
        role: "clock curator",
        about: "Victor repairs antique brass compasses.",
        link: "He designed the lock on Case Four.",
        motive: "Wanted the rare compass for his private collection.",
        publicAlibi: "I never left the basement workshop tonight.",
        interrogationQ: "How did Case Four open without breaking glass?",
        interrogationA: "Only a master key card works, and I left mine home.",
        isCulprit: true,
        job: "clockmaker",
      },
      {
        id: "nadia",
        name: "Nadia Okafor",
        role: "gallery guide",
        about: "Nadia leads student tours through space exhibits.",
        link: "She closed the gallery curtains at eleven.",
        motive: "Wanted to move the compass for tomorrow's tour.",
        publicAlibi: "I locked the ticket booth at midnight.",
        interrogationQ: "Did you see anyone near the breaker box?",
        interrogationA: "No. I stayed at the front entrance gate.",
        isCulprit: false,
        job: "teacher",
      },
      {
        id: "diego",
        name: "Diego Silva",
        role: "starlight painter",
        about: "Diego restores ceiling star maps.",
        link: "His tall ladder stands beside Case Four.",
        motive: "Wanted to sketch the compass dial up close.",
        publicAlibi: "I cleaned brushes in the rooftop studio.",
        interrogationQ: "Why was your ladder near Case Four?",
        interrogationA: "I left it there at five o'clock.",
        isCulprit: false,
        job: "painter",
      },
      {
        id: "linh",
        name: "Doctor Linh",
        role: "archivist",
        about: "Doctor Linh catalogs ancient sea maps.",
        link: "She wrote the history card for the compass.",
        motive: "Disagreed about lending the compass abroad.",
        publicAlibi: "I scanned old maps in the west vault.",
        interrogationQ: "Did the blackout reach the west vault?",
        interrogationA: "Yes, my scanner logged the exact power cut.",
        isCulprit: false,
        job: "librarian",
      },
    ],
    evidence: [
      {
        id: "mu-case",
        title: "Unlocked Glass Case",
        kind: "photo",
        batch: 0,
        art: "door",
        lines: ["No glass broke. A master card unlocked Case Four."],
        gist: "The culprit used a master key card.",
        supportsAccusation: true,
      },
      {
        id: "mu-badge",
        title: "Hallway Badge Reader",
        kind: "log",
        batch: 1,
        from: "Gallery Door",
        lines: ["11:58 PM: Victor Vance's master card entered Gallery Hall."],
        gist: "Victor used his master card at 11:58.",
        supportsAccusation: true,
      },
      {
        id: "mu-gloves",
        title: "Velvet Watchmaker Pouch",
        kind: "note",
        batch: 1,
        from: "Case Four Floor",
        lines: ["A brass gear and pouch marked V.V. lay inside."],
        gist: "Victor dropped his pouch by Case Four.",
        supportsAccusation: true,
      },
      {
        id: "mu-gate",
        title: "Front Gate Camera",
        kind: "log",
        batch: 1,
        from: "Security Desk",
        lines: ["11:55 to 12:05: Nadia stood outside the front gate."],
        gist: "Nadia could not have entered Gallery Hall.",
        clearsSuspectId: "nadia",
        supportsAccusation: false,
      },
      {
        id: "mu-roof",
        title: "Rooftop Alarm Check",
        kind: "witness",
        batch: 2,
        from: "Night Guard",
        lines: ["I spoke with Diego on the roof at midnight."],
        gist: "Diego was on the roof at midnight.",
        clearsSuspectId: "diego",
        supportsAccusation: false,
      },
      {
        id: "mu-scan",
        title: "West Vault Scanner Log",
        kind: "log",
        batch: 2,
        from: "West Vault",
        lines: ["11:59 PM: Doctor Linh scanned map twelve in Vault W."],
        gist: "Doctor Linh stayed inside the west vault.",
        clearsSuspectId: "linh",
        supportsAccusation: false,
      },
    ],
    contradiction: {
      statementKind: "interview",
      evidenceId: "mu-badge",
      why: "Victor claimed his card was home, yet it unlocked Gallery Hall at 11:58.",
      reply: "Impossible! I thought the blackout erased the badge reader!",
    },
    alibiAsk: "How do two clues prove Victor did it?",
    alibiCorrect: "Case Four needed a master card, and Victor's card scanned in.",
    alibiWrong1: "Diego left a ladder there at five o'clock.",
    alibiWrong2: "The front gate locked before midnight.",
    timeline: [
      { id: "t1", time: "23:40", text: "The museum bronze doors closed.", ask: true },
      { id: "t2", time: "23:48", text: "Victor's card unlocked Gallery Hall.", ask: true },
      { id: "t3", time: "23:52", text: "Doctor Linh scanned map twelve.", ask: true },
      { id: "t4", time: "23:58", text: "The breaker cut gallery power.", ask: false },
    ],
    sayFrame: "___ must have taken it because ___.",
    sayAnswer: "{name} must have unlocked the glass case.",
    confession: "You linked every clue! The Moon Compass is in my workshop.",
    caught: "Brilliant synthesis! You linked the evidence into airtight proof.",
    escaped: "Re-read the card log and the glass case together!",
    twist: "Fresh guard reports just landed from the roof and west vault!",
    starterQuestions: [
      q("mu1", "Victor's card unlocked the hall, so he ___ been there.", "must have", ["must have", "couldn't have", "shouldn't", "might not"], "Use must have + past participle when evidence makes you almost 100% sure.", "couldn't have", "Couldn't have means impossible, the opposite of must have.", "grammar", 2),
      q("mu2", "Nadia stood outside at midnight, so she ___ entered the hall.", "couldn't have", ["couldn't have", "must have", "will have", "has to"], "Use couldn't have + past participle when evidence proves something was impossible.", "must have", "Must have means certainly true, not impossible.", "grammar", 2),
      q("mu3", "Why is linking the glass case and badge log stronger than one clue?", "Together they prove access.", ["Together they prove access.", "One clue is always wrong.", "It skips reading alibis.", "It makes the game shorter."], "Synthesizing two clues proves both how the lock opened and who held the key.", "One clue is always wrong.", "Clues work together to narrow down to one logical conclusion.", "concept", 3),
      q("mu4", "Which word means combining separate facts into one big conclusion?", "synthesize", ["synthesize", "memorize", "repeat", "ignore"], "To synthesize means connecting multiple pieces of evidence to form a new insight.", "memorize", "Memorizing repeats facts without combining them into reasoning.", "vocabulary", 3),
      q("mu5", "The breaker failed right ___ midnight.", "at", ["at", "on", "in", "between"], "Use at with exact clock times and midnight: at midnight.", "in", "Use in for months or years, not exact moments like midnight.", "grammar", 1),
      q("mu6", "If a suspect's story clashes with a timestamp, we call it ___.", "a contradiction", ["a contradiction", "a prediction", "an opinion", "a hobby"], "A contradiction occurs when verified evidence directly disproves a claim.", "a prediction", "A prediction guesses the future; a contradiction tests past claims.", "concept", 2),
    ],
  },
];

export function cloneBlueprint(bp: MysteryBlueprint): MysteryBlueprint {
  return JSON.parse(JSON.stringify(bp)) as MysteryBlueprint;
}

export function blueprintById(id: string): MysteryBlueprint {
  return cloneBlueprint(TOPIC_BLUEPRINTS.find((b) => b.id === id) ?? TOPIC_BLUEPRINTS[0]);
}
