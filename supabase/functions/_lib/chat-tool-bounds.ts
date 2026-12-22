/**
 * _lib/chat-tool-bounds.ts — Layer 3 & Layer 4:
 *   - Zero-Trust Identity Propagation & Default-Deny RBAC
 *   - Strict Runtime JSON-Schema Tool Input Validation
 *   - Per-Tool Execution Timeouts & Deterministic Idempotency Keys
 *   - Hard Server-Side Financial/Business Caps & HITL Approval Queue Tiering
 */
import { computeConfigHash, type AssistantRole } from "./chat-context.ts";
import { dong } from "./chat-plan.ts";

/**
 * Fields an LLM is NEVER allowed to self-assert in tool arguments.
 * Identity and role come exclusively from the verified server JWT context.
 */
export const FORBIDDEN_IDENTITY_ARGS = [
  "user_id",
  "userId",
  "role",
  "roles",
  "caller_id",
  "callerId",
  "actor_id",
  "actorId",
  "is_admin",
  "isAdmin",
  "service_role",
  "serviceRole",
  "tenant_id",
  "tenantId",
] as const;

export const BUSINESS_CAPS = {
  /** Hard maximum single-turn payment proposal allowed via chat (50,000,000 ₫). */
  MAX_PAYMENT_VND: 50_000_000,
  /** Threshold above which a payment proposal enters elevated HITL review (10,000,000 ₫). */
  HITL_ELEVATED_PAYMENT_VND: 10_000_000,
  /** Hard maximum single-turn fixed bill discount via chat (10,000,000 ₫). */
  MAX_AMOUNT_OFF_VND: 10_000_000,
  /** Threshold above which an amount_off enters elevated HITL review (2,000,000 ₫). */
  HITL_ELEVATED_AMOUNT_OFF_VND: 2_000_000,
  /** Hard maximum custom price per single lesson via chat (2,000,000 ₫). */
  MAX_LESSON_PRICE_VND: 2_000_000,
  /** Hard maximum promotional discount duration via chat (12 months). */
  MAX_DISCOUNT_MONTHS_CHAT: 12,
  /** Percentage discount above which elevated HITL review is flagged. */
  HITL_ELEVATED_DISCOUNT_PERCENT: 30,
  /** Discount duration above which elevated HITL review is flagged. */
  HITL_ELEVATED_DISCOUNT_MONTHS: 3,
  /** Max string length accepted in any single tool argument. */
  MAX_STRING_ARG_CHARS: 1_000,
  /** Max array length accepted in any single tool argument. */
  MAX_ARRAY_ARG_ITEMS: 50,
  /** Per-tool execution timeout for standard DB read tools. */
  DEFAULT_TOOL_TIMEOUT_MS: 15_000,
  /** Per-tool execution timeout for calculator edge-function tools. */
  CALCULATOR_TOOL_TIMEOUT_MS: 42_000,
} as const;

export class ZeroTrustViolationError extends Error {
  readonly field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.name = "ZeroTrustViolationError";
    this.field = field;
  }
}

export class ToolSchemaValidationError extends Error {
  readonly issues: string[];
  constructor(toolName: string, issues: string[]) {
    super(`Invalid arguments for ${toolName}: ${issues.join("; ")}`);
    this.name = "ToolSchemaValidationError";
    this.issues = issues;
  }
}

export interface HitlReviewStatus {
  required: boolean;
  tier: "standard_confirm" | "elevated";
  queue: "admin_confirm_card" | "admin_hitl_approval";
  reasons: string[];
}

export interface DeterministicBoundCheck {
  allowed: boolean;
  refuseReason?: string;
  idempotencyKey: string;
  hitlReview: HitlReviewStatus;
}

const VALID_ROLES = new Set<AssistantRole>(["student", "family", "teacher", "admin"]);

/**
 * Layer 4: Default-deny RBAC check enforced inside the tool execution gate.
 */
export function assertToolRole(
  _toolName: string,
  allowedRoles: readonly string[] | undefined,
  callerRole: AssistantRole,
): { allowed: boolean; reason: string } {
  if (!VALID_ROLES.has(callerRole)) {
    return { allowed: false, reason: "caller has no verified role" };
  }
  if (!Array.isArray(allowedRoles) || !allowedRoles.includes(callerRole)) {
    return { allowed: false, reason: "tool not available for this role" };
  }
  return { allowed: true, reason: `role:${callerRole} authorized` };
}

function scanObjectForForbiddenIdentityKeys(obj: unknown, depth = 0): string | null {
  if (!obj || typeof obj !== "object" || depth > 4) return null;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = scanObjectForForbiddenIdentityKeys(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if ((FORBIDDEN_IDENTITY_ARGS as readonly string[]).includes(key)) {
      return key;
    }
    const nested = scanObjectForForbiddenIdentityKeys((obj as Record<string, unknown>)[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}

/**
 * Layer 3 & 4: Validates tool inputs against the tool's JSON Schema, strips or
 * rejects undeclared properties, and hard-blocks any self-asserted identity field.
 */
export function validateToolInput(
  toolName: string,
  schema: Record<string, any> | undefined,
  rawArgs: unknown,
): Record<string, unknown> {
  if (rawArgs === null || rawArgs === undefined) rawArgs = {};
  if (typeof rawArgs !== "object" || Array.isArray(rawArgs)) {
    throw new ToolSchemaValidationError(toolName, ["arguments must be a JSON object"]);
  }

  const forbiddenField = scanObjectForForbiddenIdentityKeys(rawArgs);
  if (forbiddenField) {
    throw new ZeroTrustViolationError(
      `Zero-trust violation: self-asserted identity field "${forbiddenField}" is forbidden in ${toolName}`,
      forbiddenField,
    );
  }

  if (!schema || schema.type !== "object") {
    return { ...(rawArgs as Record<string, unknown>) };
  }

  const props: Record<string, any> = schema.properties ?? {};
  const required: string[] = Array.isArray(schema.required) ? schema.required : [];
  const strictProps = schema.additionalProperties === false;
  const issues: string[] = [];
  const out: Record<string, unknown> = {};
  const input = rawArgs as Record<string, unknown>;

  for (const reqKey of required) {
    if (input[reqKey] === undefined || input[reqKey] === null) {
      issues.push(`missing required field "${reqKey}"`);
    }
  }

  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    const spec = props[k];
    if (!spec) {
      if (strictProps) issues.push(`unknown field "${k}"`);
      // Drop undeclared keys on non-strict schemas so arbitrary unvalidated fields never pass through
      continue;
    }

    if (v === null) {
      out[k] = v;
      continue;
    }

    if (spec.type === "string") {
      if (typeof v !== "string") {
        issues.push(`field "${k}" must be a string`);
        continue;
      }
      if (v.length > BUSINESS_CAPS.MAX_STRING_ARG_CHARS) {
        issues.push(`field "${k}" exceeds ${BUSINESS_CAPS.MAX_STRING_ARG_CHARS} chars`);
        continue;
      }
      if (Array.isArray(spec.enum) && spec.enum.length > 0) {
        const matched = spec.enum.find((e: unknown) => String(e).toLowerCase() === v.trim().toLowerCase());
        if (matched === undefined) {
          issues.push(`field "${k}" must be one of: ${spec.enum.join(", ")}`);
          continue;
        }
        out[k] = matched;
        continue;
      }
      out[k] = v;
    } else if (spec.type === "number" || spec.type === "integer") {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        issues.push(`field "${k}" must be a finite number`);
        continue;
      }
      if (spec.type === "integer" && !Number.isInteger(v)) {
        issues.push(`field "${k}" must be an integer`);
        continue;
      }
      out[k] = v;
    } else if (spec.type === "boolean") {
      if (typeof v !== "boolean") {
        issues.push(`field "${k}" must be a boolean`);
        continue;
      }
      out[k] = v;
    } else if (spec.type === "array") {
      if (!Array.isArray(v)) {
        issues.push(`field "${k}" must be an array`);
        continue;
      }
      if (v.length > BUSINESS_CAPS.MAX_ARRAY_ARG_ITEMS) {
        issues.push(`field "${k}" exceeds ${BUSINESS_CAPS.MAX_ARRAY_ARG_ITEMS} items`);
        continue;
      }
      if (spec.items?.type === "string" && v.some((item) => typeof item !== "string" || item.length > BUSINESS_CAPS.MAX_STRING_ARG_CHARS)) {
        issues.push(`field "${k}" must contain bounded strings`);
        continue;
      }
      out[k] = v;
    } else {
      out[k] = v;
    }
  }

  if (issues.length) throw new ToolSchemaValidationError(toolName, issues);
  return out;
}

/**
 * Per-tool timeout guard with clean timer disposal so Node/Deno never leak handles.
 */
export async function withToolTimeout<T>(
  toolName: string,
  timeoutMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Tool ${toolName} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([fn(), timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function deriveIdempotencyKey(namespace: string, args: Record<string, unknown>, scope = ""): string {
  const canonical = JSON.stringify(
    Object.keys(args)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = args[k];
        return acc;
      }, {}),
  );
  return `idem_${namespace}_${computeConfigHash(`${scope}|${canonical}`)}`;
}

/**
 * Deterministic server-side business caps and HITL approval tiering for `propose_changes`.
 */
export function evaluateProposalBounds(
  args: Record<string, unknown>,
  opts: { injectionFlagged?: boolean; actorId?: string; day?: string } = {},
): DeterministicBoundCheck {
  const idempotencyKey = deriveIdempotencyKey("propose_changes", args, `${opts.actorId ?? ""}:${opts.day ?? ""}`);

  if (opts.injectionFlagged) {
    return {
      allowed: false,
      refuseReason:
        "Blocked by security guardrail: untrusted prompt injection signal was detected in this turn, so state-changing proposals are disabled. Please perform this change directly on the admin screen.",
      idempotencyKey,
      hitlReview: {
        required: true,
        tier: "elevated",
        queue: "admin_hitl_approval",
        reasons: ["prompt_injection_signal_detected"],
      },
    };
  }

  const reasons: string[] = [];

  if (args.payment_amount !== undefined && args.payment_amount !== null) {
    const amt = Number(args.payment_amount);
    if (!Number.isFinite(amt) || amt > BUSINESS_CAPS.MAX_PAYMENT_VND) {
      return {
        allowed: false,
        refuseReason: `Payments above ${dong(BUSINESS_CAPS.MAX_PAYMENT_VND)} exceed the assistant's deterministic automated cap. Record larger transfers directly on the Finance > Payments screen.`,
        idempotencyKey,
        hitlReview: {
          required: true,
          tier: "elevated",
          queue: "admin_hitl_approval",
          reasons: [`payment_exceeds_hard_cap:${BUSINESS_CAPS.MAX_PAYMENT_VND}`],
        },
      };
    }
    if (amt >= BUSINESS_CAPS.HITL_ELEVATED_PAYMENT_VND) {
      reasons.push(`High-value tuition payment (${dong(amt)} >= ${dong(BUSINESS_CAPS.HITL_ELEVATED_PAYMENT_VND)})`);
    }
  }

  if (args.discount_months !== undefined && args.discount_months !== null) {
    const months = Number(args.discount_months);
    if (Number.isFinite(months) && months > BUSINESS_CAPS.MAX_DISCOUNT_MONTHS_CHAT) {
      return {
        allowed: false,
        refuseReason: `Discounts longer than ${BUSINESS_CAPS.MAX_DISCOUNT_MONTHS_CHAT} months exceed the assistant's automated cap. Assign multi-year discounts on the student's page.`,
        idempotencyKey,
        hitlReview: {
          required: true,
          tier: "elevated",
          queue: "admin_hitl_approval",
          reasons: [`discount_months_exceeds_cap:${BUSINESS_CAPS.MAX_DISCOUNT_MONTHS_CHAT}`],
        },
      };
    }
    if (Number.isFinite(months) && months > BUSINESS_CAPS.HITL_ELEVATED_DISCOUNT_MONTHS) {
      reasons.push(`Extended discount duration (${months} months)`);
    }
  }

  if (args.discount_percent !== undefined && args.discount_percent !== null) {
    const pct = Number(args.discount_percent);
    if (Number.isFinite(pct) && pct > BUSINESS_CAPS.HITL_ELEVATED_DISCOUNT_PERCENT) {
      reasons.push(`Elevated percentage discount (${pct}% > ${BUSINESS_CAPS.HITL_ELEVATED_DISCOUNT_PERCENT}%)`);
    }
  }

  const elevated = reasons.length > 0;
  return {
    allowed: true,
    idempotencyKey,
    hitlReview: {
      required: true, // All HEC proposals require human Confirm; elevated ones flag HITL queue review
      tier: elevated ? "elevated" : "standard_confirm",
      queue: elevated ? "admin_hitl_approval" : "admin_confirm_card",
      reasons,
    },
  };
}

/**
 * Deterministic server-side business caps and HITL approval tiering for `propose_money_change`.
 */
export function evaluateMoneyChangeBounds(
  args: Record<string, unknown>,
  opts: { injectionFlagged?: boolean; actorId?: string; day?: string; requiresSecondAdmin?: boolean } = {},
): DeterministicBoundCheck {
  const idempotencyKey = deriveIdempotencyKey("propose_money_change", args, `${opts.actorId ?? ""}:${opts.day ?? ""}`);

  if (opts.injectionFlagged) {
    return {
      allowed: false,
      refuseReason:
        "Blocked by security guardrail: untrusted prompt injection signal was detected in this turn, so bill-touching proposals are disabled. Please use the admin screen directly.",
      idempotencyKey,
      hitlReview: {
        required: true,
        tier: "elevated",
        queue: "admin_hitl_approval",
        reasons: ["prompt_injection_signal_detected"],
      },
    };
  }

  const reasons: string[] = [];

  if (args.amount_vnd !== undefined && args.amount_vnd !== null) {
    const amt = Number(args.amount_vnd);
    if (Number.isFinite(amt) && amt > BUSINESS_CAPS.MAX_AMOUNT_OFF_VND) {
      return {
        allowed: false,
        refuseReason: `A single bill reduction above ${dong(BUSINESS_CAPS.MAX_AMOUNT_OFF_VND)} exceeds the assistant's automated cap. Assign larger adjustments on the student's Tuition page.`,
        idempotencyKey,
        hitlReview: {
          required: true,
          tier: "elevated",
          queue: "admin_hitl_approval",
          reasons: [`amount_off_exceeds_hard_cap:${BUSINESS_CAPS.MAX_AMOUNT_OFF_VND}`],
        },
      };
    }
    if (Number.isFinite(amt) && amt >= BUSINESS_CAPS.HITL_ELEVATED_AMOUNT_OFF_VND) {
      reasons.push(`High-value bill discount (${dong(amt)})`);
    }
  }

  if (args.price_vnd !== undefined && args.price_vnd !== null) {
    const price = Number(args.price_vnd);
    if (Number.isFinite(price) && price > BUSINESS_CAPS.MAX_LESSON_PRICE_VND) {
      return {
        allowed: false,
        refuseReason: `A lesson rate above ${dong(BUSINESS_CAPS.MAX_LESSON_PRICE_VND)} per single lesson exceeds the assistant's safety cap. Update custom rates on the student's page.`,
        idempotencyKey,
        hitlReview: {
          required: true,
          tier: "elevated",
          queue: "admin_hitl_approval",
          reasons: [`lesson_price_exceeds_hard_cap:${BUSINESS_CAPS.MAX_LESSON_PRICE_VND}`],
        },
      };
    }
  }

  if (opts.requiresSecondAdmin) {
    reasons.push("Database money check requires second-administrator approval");
  }

  const elevated = reasons.length > 0;
  return {
    allowed: true,
    idempotencyKey,
    hitlReview: {
      required: true,
      tier: elevated ? "elevated" : "standard_confirm",
      queue: elevated ? "admin_hitl_approval" : "admin_confirm_card",
      reasons,
    },
  };
}
