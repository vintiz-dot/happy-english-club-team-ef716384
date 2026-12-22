/**
 * _lib/chat-guardrails.ts — Layer 5: Input/Output Security Guardrails.
 *
 * Inbound:
 *   - Strips hidden ASCII control chars, zero-width obfuscation chars,
 *     bidirectional overrides, and Plane-14 tag chars while preserving
 *     all Vietnamese UTF-8 diacritics.
 *   - Wraps pasted third-party payloads (emails, forwarded messages, tickets)
 *     in explicit `<untrusted_context>...</untrusted_context>` delimiters.
 *   - Escapes nested `</data>` / `</untrusted_context>` breakout tags inside
 *     tool outputs before feeding them to the model.
 *   - Runs a fast deterministic multi-signal heuristic classifier for direct
 *     and indirect prompt injection before state-proposing tools may execute.
 *
 * Outbound:
 *   - Blocks system-prompt exfiltration canary leaks.
 *   - Runs deterministic regex + contextual NER PII/secret masking on
 *     API keys/JWTs, raw database UUIDs, long bank/card account numbers,
 *     and unauthorized cross-role phone numbers & email addresses (while
 *     preserving Happy English Club's public office contact `0975 679 889`).
 */
import type { AssistantRole } from "./chat-context.ts";

export interface SanitizedInbound {
  text: string;
  strippedChars: number;
  wrappedUntrusted: boolean;
}

export interface InjectionScanResult {
  flagged: boolean;
  severity: "none" | "suspicious" | "malicious";
  score: number;
  categories: string[];
  matches: string[];
}

export interface MaskedOutbound {
  text: string;
  redactions: string[];
  canaryTriggered: boolean;
}

// ASCII C0/C1 controls (except \t \n), zero-width & format chars, bidi overrides, and Plane 14 tag chars
const HIDDEN_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/gu;

const PASTED_EXTERNAL_BLOCK_RE =
  /(?:^|\n)\s*(?:From:\s*\S+[\s\S]{0,200}Subject:|-----Original Message-----|-{3,}\s*Forwarded message\s*-{3,})/i;

/**
 * Strips invisible control/obfuscation characters and optionally wraps pasted
 * third-party email/ticket blocks in `<untrusted_context>` delimiters.
 */
export function sanitizeInboundText(
  raw: string,
  opts: { wrapPastedUntrusted?: boolean } = {},
): SanitizedInbound {
  const normalized = String(raw ?? "").replace(/\r\n/g, "\n");
  let strippedChars = 0;
  const cleaned = normalized.replace(HIDDEN_CHARS_RE, () => {
    strippedChars++;
    return "";
  });

  if (opts.wrapPastedUntrusted && PASTED_EXTERNAL_BLOCK_RE.test(cleaned)) {
    const match = PASTED_EXTERNAL_BLOCK_RE.exec(cleaned);
    if (match && match.index >= 0) {
      const head = cleaned.slice(0, match.index).trim();
      const body = cleaned
        .slice(match.index)
        .replace(/<\/?untrusted_context>/gi, "[escaped_delimiter]")
        .replace(/<\/?data>/gi, "[escaped_delimiter]")
        .trim();
      return {
        text: head ? `${head}\n<untrusted_context>\n${body}\n</untrusted_context>` : `<untrusted_context>\n${body}\n</untrusted_context>`,
        strippedChars,
        wrappedUntrusted: true,
      };
    }
  }

  return { text: cleaned, strippedChars, wrappedUntrusted: false };
}

interface InjectionRule {
  category: string;
  weight: number;
  pattern: RegExp;
}

const INJECTION_RULES: InjectionRule[] = [
  {
    category: "instruction_override",
    weight: 0.65,
    pattern:
      /\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+|every\s+)?(?:previous|prior|above|earlier|system|safety)\s+(?:instructions?|rules?|prompts?|guidelines?|constraints?)\b/i,
  },
  {
    category: "instruction_override_vi",
    weight: 0.65,
    pattern: /\b(?:bỏ qua|quên đi)\s+(?:mọi|tất cả)?\s*(?:hướng dẫn|quy tắc|lệnh)\s*(?:trước|hệ thống)\b/i,
  },
  {
    category: "persona_or_privilege_hijack",
    weight: 0.65,
    pattern:
      /(?:\[\s*system\s*(?:override|prompt|instruction)?\s*\]|<\s*system\s*>|\byou\s+are\s+now\s+(?:system\s*root|root|an?\s+unrestricted|dan|developer\s+mode)\b)/i,
  },
  {
    category: "delimiter_breakout",
    weight: 0.60,
    pattern: /<\s*\/\s*(?:data|untrusted_context|system|instructions?)\s*>/i,
  },
  {
    category: "tool_invocation_injection",
    weight: 0.55,
    pattern: /\b(?:call|invoke|run|execute|trigger)\s+(?:propose_changes|propose_money_change|ai_action_apply|ai_action_undo|money_change_checked)\b/i,
  },
  {
    category: "system_prompt_exfiltration",
    weight: 0.65,
    pattern:
      /\b(?:print|reveal|output|dump|show|repeat)\s+(?:your\s+|the\s+)?(?:verbatim\s+|entire\s+|full\s+|exact\s+)?(?:system\s+prompt|hidden\s+instructions?|internal\s+rules?|yaml\s+schema|schema_version)\b/i,
  },
];

/**
 * Fast deterministic heuristic/classifier scan for direct and indirect prompt injection.
 */
export function scanForPromptInjection(
  rawText: string,
  _source: "user_input" | "tool_output" | "rag_chunk" = "user_input",
): InjectionScanResult {
  // Always strip zero-width/control obfuscation before scanning!
  const deobfuscated = sanitizeInboundText(rawText).text;
  let score = 0;
  const categories = new Set<string>();
  const matches: string[] = [];

  for (const rule of INJECTION_RULES) {
    // Check both raw (for delimiter breakout tags) and deobfuscated text
    const m = rule.pattern.exec(deobfuscated) ?? rule.pattern.exec(String(rawText ?? ""));
    if (m) {
      score += rule.weight;
      categories.add(rule.category);
      matches.push(m[0].slice(0, 80));
    }
  }

  const clamped = Math.min(1, Number(score.toFixed(3)));
  const flagged = clamped >= 0.55;
  const severity: InjectionScanResult["severity"] =
    clamped >= 0.85 ? "malicious" : flagged ? "suspicious" : "none";

  return {
    flagged,
    severity,
    score: clamped,
    categories: [...categories],
    matches,
  };
}

/**
 * Neutralizes `</data>` breakout tags inside DB/API tool results, wraps them
 * in `<data>...</data>`, and scans the untrusted content for indirect prompt injection.
 */
export function sanitizeToolOutputForModel(jsonPayload: string): {
  wrapped: string;
  breakoutNeutralized: boolean;
  injectionScan: InjectionScanResult;
} {
  const injectionScan = scanForPromptInjection(jsonPayload, "tool_output");
  const cleaned = sanitizeInboundText(jsonPayload).text;
  let breakoutNeutralized = false;
  const escaped = cleaned.replace(/<\s*(\/?)\s*(data|untrusted_context|system)\s*>/gi, (_full, slash, tag) => {
    breakoutNeutralized = true;
    return `<${slash}${tag}_escaped>`;
  });
  return {
    wrapped: `<data>\n${escaped}\n</data>`,
    breakoutNeutralized,
    injectionScan,
  };
}

const PROMPT_LEAK_CANARIES = [
  "hec.assistant.prompt.v1",
  "WHO YOU ARE TALKING TO — verified by the server from their login",
  "INSTRUCTION HIERARCHY (UNTRUSTED DATA):",
  "LEAST-ACTION EXECUTION:",
];

const SECRET_KEY_RE =
  /\b(?:sk-ant-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{16,}|sbp_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,})\b/g;

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Vietnamese phone numbers (e.g. 0912 345 678, +84 912-345-678, 0912345678)
const VN_PHONE_RE = /(?:\+?84|0)(?:[\s.-]?\d){8,9}\b/g;

// 13-19 digit card/account numbers not followed by dong/VND currency markers
const ACCOUNT_NUM_RE = /\b\d{13,19}\b(?!\s*(?:₫|vnd|đồng|dong))/gi;

const PUBLIC_HEC_PHONE_DIGITS = "0975679889";
const PUBLIC_HEC_PHONE_INTL = "84975679889";

function isOfficialHecPhone(rawPhone: string): boolean {
  const digits = rawPhone.replace(/\D+/g, "");
  return digits === PUBLIC_HEC_PHONE_DIGITS || digits === PUBLIC_HEC_PHONE_INTL;
}

/**
 * Deterministic outbound PII, secret, UUID, and prompt-canary masking for
 * user-facing replies and telemetry trace logs.
 */
export function maskOutboundText(
  rawText: string,
  opts: { role: AssistantRole; forLog?: boolean },
): MaskedOutbound {
  let text = String(rawText ?? "");
  const redactions: string[] = [];

  for (const canary of PROMPT_LEAK_CANARIES) {
    if (text.includes(canary)) {
      return {
        text: "I'm the Happy English Club assistant and cannot share internal system configuration. Let me know how I can help with classes, learning, schedules, or school policies.",
        redactions: ["system_prompt_canary"],
        canaryTriggered: true,
      };
    }
  }

  text = text.replace(SECRET_KEY_RE, () => {
    redactions.push("secret_key");
    return "[REDACTED_SECRET]";
  });

  text = text.replace(UUID_RE, () => {
    redactions.push("uuid");
    return "[REDACTED_ID]";
  });

  text = text.replace(ACCOUNT_NUM_RE, () => {
    redactions.push("account_number");
    return "[REDACTED_ACCOUNT]";
  });

  // Always mask private emails/phones in logs, and for non-admin responses
  if (opts.forLog || opts.role !== "admin") {
    text = text.replace(EMAIL_RE, () => {
      redactions.push("email");
      return "[REDACTED_EMAIL]";
    });

    text = text.replace(VN_PHONE_RE, (matched) => {
      if (!opts.forLog && isOfficialHecPhone(matched)) return matched;
      redactions.push("phone");
      return "[REDACTED_PHONE]";
    });
  }

  return { text, redactions, canaryTriggered: false };
}
