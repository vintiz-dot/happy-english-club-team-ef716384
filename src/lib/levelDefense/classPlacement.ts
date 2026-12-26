/**
 * classPlacement — pure active HEC class recommender for completed adaptive
 * diagnostic tests (mirrored between src/lib/levelDefense/classPlacement.ts
 * and supabase/functions/_lib/diagnostic-placement.ts).
 *
 * Combines four live signals on each active class:
 *   1. Median approved/working CEFR level of currently enrolled peers;
 *   2. Explicit CEFR tags or HEC curriculum names (Oxford Discover, Look,
 *      Reach Higher, Cambridge YLE/Main Suite, IELTS) in `curriculum`,
 *      `name`, or `description`;
 *   3. Age fit against `classes.age_range` and enrolled peers' ages;
 *   4. Seat availability (`enrolled_count` vs `max_students`) and schedule.
 */

export const PLACEMENT_LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"] as const;
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

export interface WeeklyScheduleSlot {
  dayOfWeek: number;
  startTime: string;
  endTime?: string;
}

export interface PlacementClassCandidate {
  id: string;
  name: string;
  curriculum?: string | null;
  age_range?: string | null;
  description?: string | null;
  max_students?: number | null;
  teacher_name?: string | null;
  schedule_template?: { weeklySlots?: WeeklyScheduleSlot[] } | null;
  enrolled_count: number;
  peer_levels: string[];
  peer_ages: number[];
}

export interface RecommendedClass {
  id: string;
  name: string;
  teacher_name: string | null;
  curriculum: string | null;
  inferred_level: PlacementLevel | null;
  level_source: "peers" | "curriculum" | "age_band" | "unknown";
  match_tier: "best_fit" | "good_fit" | "stretch_or_support";
  score: number;
  enrolled_count: number;
  max_students: number | null;
  seats_left: number | null;
  is_full: boolean;
  age_fit: "exact" | "near" | "mismatch" | "unknown";
  age_label: string | null;
  schedule_label: string | null;
  reasons: string[];
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function normalizeToBaseCefr(raw: string | null | undefined): PlacementLevel | null {
  if (!raw) return null;
  const trimmed = String(raw).trim().replace(/\+$/, "");
  if (trimmed === "C2") return "C1";
  return (PLACEMENT_LEVELS as readonly string[]).includes(trimmed) ? (trimmed as PlacementLevel) : null;
}

export function placementLevelIndex(level: string | null | undefined): number {
  const norm = normalizeToBaseCefr(level);
  return norm ? PLACEMENT_LEVELS.indexOf(norm) : -1;
}

export function inferCurriculumLevel(text: string): PlacementLevel | null {
  const s = text.trim();
  if (!s) return null;

  // 1. Explicit CEFR tokens (Pre-A1 checked before A1)
  if (/\bpre[\s-]*a1\b/i.test(s)) return "Pre-A1";
  if (/\bc[12]\b/i.test(s)) return "C1";
  if (/\bb2\+?\b/i.test(s)) return "B2";
  if (/\bb1\+?\b/i.test(s)) return "B1";
  if (/\ba2\+?\b/i.test(s)) return "A2";
  if (/\ba1\+?\b/i.test(s)) return "A1";

  // 2. HEC / Oxford / NatGeo / Cambridge / IELTS curriculum markers
  if (/\b(first\s*words|phonics|look\s*1|starters|foundation|kindy|kindergarten)\b/i.test(s)) return "Pre-A1";
  if (/\b(oxford\s*discover\s*1|od2?e?\s*[-l]*1\b|look\s*[23]|movers)\b/i.test(s)) return "A1";
  if (/\b(oxford\s*discover\s*[23]|od2?e?\s*[-l]*[23]\b|reach\s*higher|flyers|\bket\b|key\s*for\s*schools)\b/i.test(s)) return "A2";
  if (/\b(oxford\s*discover\s*[45]|od2?e?\s*[-l]*[45]\b|\bpet\b|preliminary|pre[\s-]*ielts)\b/i.test(s)) return "B1";
  if (/\b(oxford\s*discover\s*6|od2?e?\s*[-l]*6\b|\bfce\b|first\s*for\s*schools|\bielts\b)\b/i.test(s)) return "B2";
  if (/\b(\bcae\b|c1\s*advanced)\b/i.test(s)) return "C1";

  return null;
}

export function parseAgeRange(raw: string | null | undefined): [number, number] | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const range = /(\d{1,2})\s*[-–to]+\s*(\d{1,2})/i.exec(s);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (a >= 3 && b >= a && b <= 25) return [a, b];
  }
  const plus = /(\d{1,2})\s*\+/.exec(s);
  if (plus) {
    const a = Number(plus[1]);
    if (a >= 3 && a <= 25) return [a, 20];
  }
  const single = /\b(\d{1,2})\b/.exec(s);
  if (single) {
    const a = Number(single[1]);
    if (a >= 3 && a <= 25) return [Math.max(3, a - 1), a + 1];
  }
  return null;
}

function medianIndex(indices: number[]): number | null {
  if (!indices.length) return null;
  const sorted = [...indices].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export function formatScheduleLabel(tpl?: { weeklySlots?: WeeklyScheduleSlot[] } | null): string | null {
  const slots = Array.isArray(tpl?.weeklySlots) ? tpl!.weeklySlots! : [];
  if (!slots.length) return null;
  const sorted = [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || String(a.startTime).localeCompare(String(b.startTime)));
  const sameTime = sorted.every((s) => s.startTime === sorted[0].startTime);
  if (sameTime && sorted[0].startTime) {
    const days = sorted.map((s) => DAY_SHORT[s.dayOfWeek] ?? `D${s.dayOfWeek}`).join("/");
    return `${days} ${sorted[0].startTime}`;
  }
  return sorted
    .slice(0, 3)
    .map((s) => `${DAY_SHORT[s.dayOfWeek] ?? ""}${s.startTime ? ` ${s.startTime}` : ""}`.trim())
    .join(", ");
}

export function recommendClassesForDiagnostic(input: {
  levelEstimate: string;
  interval?: [string, string] | null;
  candidateAge?: number | null;
  classes: PlacementClassCandidate[];
  limit?: number;
}): RecommendedClass[] {
  const targetIdx = placementLevelIndex(input.levelEstimate);
  if (targetIdx < 0) return [];

  const loIdx = input.interval ? placementLevelIndex(input.interval[0]) : targetIdx;
  const hiIdx = input.interval ? placementLevelIndex(input.interval[1]) : targetIdx;
  const age = typeof input.candidateAge === "number" && Number.isFinite(input.candidateAge) ? input.candidateAge : null;

  const scored: RecommendedClass[] = [];

  for (const cls of input.classes) {
    const peerIdx = cls.peer_levels.map(placementLevelIndex).filter((i) => i >= 0);
    const currLevel = inferCurriculumLevel([cls.curriculum, cls.name, cls.description].filter(Boolean).join(" "));

    let inferred: PlacementLevel | null = null;
    let levelSource: RecommendedClass["level_source"] = "unknown";

    if (peerIdx.length >= 2) {
      inferred = PLACEMENT_LEVELS[medianIndex(peerIdx)!];
      levelSource = "peers";
    } else if (currLevel) {
      inferred = currLevel;
      levelSource = "curriculum";
    } else if (peerIdx.length === 1) {
      inferred = PLACEMENT_LEVELS[peerIdx[0]];
      levelSource = "peers";
    }

    const explicitAges = parseAgeRange(cls.age_range);
    const validPeerAges = cls.peer_ages.filter((a) => Number.isFinite(a) && a >= 3 && a <= 25).sort((a, b) => a - b);
    const ageBounds: [number, number] | null = explicitAges
      ?? (validPeerAges.length >= 2
        ? [Math.max(3, validPeerAges[0] - 1), validPeerAges[validPeerAges.length - 1] + 1]
        : null);
    const ageLabel = cls.age_range?.trim()
      ? `Ages ${cls.age_range.trim()}`
      : ageBounds
        ? `Peers ${ageBounds[0]}–${ageBounds[1]} yrs`
        : null;

    if (!inferred && ageBounds) {
      const midAge = (ageBounds[0] + ageBounds[1]) / 2;
      inferred = midAge <= 7 ? "Pre-A1" : midAge <= 9.5 ? "A1" : midAge <= 12.5 ? "A2" : "B1";
      levelSource = "age_band";
    }

    const inferredIdx = inferred ? placementLevelIndex(inferred) : -1;
    const dist = inferredIdx >= 0 ? Math.abs(inferredIdx - targetIdx) : 99;
    if (inferredIdx >= 0 && dist > 1) continue;

    let ageFit: RecommendedClass["age_fit"] = "unknown";
    if (age !== null && ageBounds) {
      if (age >= ageBounds[0] && age <= ageBounds[1]) ageFit = "exact";
      else if (age >= ageBounds[0] - 1 && age <= ageBounds[1] + 1) ageFit = "near";
      else ageFit = "mismatch";
    }
    if (ageFit === "mismatch" && dist > 0) continue;

    const max = typeof cls.max_students === "number" && cls.max_students > 0 ? cls.max_students : null;
    const seatsLeft = max !== null ? Math.max(0, max - cls.enrolled_count) : null;
    const isFull = seatsLeft !== null && seatsLeft <= 0;

    const inBand = inferredIdx >= 0 && loIdx >= 0 && hiIdx >= 0 && inferredIdx >= loIdx && inferredIdx <= hiIdx;
    let score = dist === 0 ? 100 : inBand ? 78 : inferredIdx >= 0 ? 58 : 35;
    if (levelSource === "peers") score += 8;
    if (levelSource === "curriculum") score += 6;
    if (ageFit === "exact") score += 18;
    else if (ageFit === "near") score += 7;
    else if (ageFit === "mismatch") score -= 28;
    if (isFull) score -= 25;

    const reasons: string[] = [];
    if (inferred) {
      if (dist === 0) {
        reasons.push(
          levelSource === "peers"
            ? `Matches ${inferred} (enrolled peers' median is ${inferred})`
            : levelSource === "curriculum"
              ? `Matches ${inferred}${cls.curriculum ? ` (${cls.curriculum})` : ""}`
              : `Typical ${inferred} age band`,
        );
      } else {
        reasons.push(
          inBand
            ? `${inferred} sits inside the 95% test interval (${input.interval?.[0]}–${input.interval?.[1]})`
            : `Adjacent level (${inferred})`,
        );
      }
    } else if (cls.curriculum) {
      reasons.push(cls.curriculum);
    }
    if (ageLabel) {
      reasons.push(ageFit === "exact" ? `${ageLabel} (fits age ${age})` : ageLabel);
    }
    if (isFull) {
      reasons.push(`Full (${cls.enrolled_count}/${max})`);
    } else if (seatsLeft !== null) {
      reasons.push(`${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} open (${cls.enrolled_count}/${max})`);
    } else {
      reasons.push(`${cls.enrolled_count} enrolled`);
    }

    const matchTier: RecommendedClass["match_tier"] =
      dist === 0 && ageFit !== "mismatch" && !isFull
        ? "best_fit"
        : dist === 0 || inBand
          ? "good_fit"
          : "stretch_or_support";

    scored.push({
      id: cls.id,
      name: cls.name,
      teacher_name: cls.teacher_name ?? null,
      curriculum: cls.curriculum ?? null,
      inferred_level: inferred,
      level_source: levelSource,
      match_tier: matchTier,
      score,
      enrolled_count: cls.enrolled_count,
      max_students: max,
      seats_left: seatsLeft,
      is_full: isFull,
      age_fit: ageFit,
      age_label: ageLabel,
      schedule_label: formatScheduleLabel(cls.schedule_template),
      reasons,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, input.limit ?? 5);
}
