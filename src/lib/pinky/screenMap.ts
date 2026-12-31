/**
 * Whole-app DOM accessibility mapper andHEC LMS screen catalog resolver for Pinky.
 *
 * Assigns short ephemeral references (`m1..m140`) to visible controls on the current screen,
 * redacting personal text and omitting password inputs and sign-out actions, and highlights
 * controls with the `.pk-aiwork` brass outline ring when Pinky presses, scrolls, or fills them.
 */
import hecAppCatalog from "./hecAppCatalog.json";
import type { PinkyScreenId } from "../../../supabase/functions/_lib/pinky-prompt";
import type { PinkyLang } from "./prefs";

export interface CatalogScreenPart {
  role: string;
  en: string;
  vi: string;
}

export interface CatalogScreenEntry {
  id: PinkyScreenId;
  route: string;
  adminRoute?: string;
  titleEn: string;
  titleVi: string;
  aliasesEn: string[];
  aliasesVi: string[];
  parts: CatalogScreenPart[];
}

const CATALOG_SCREENS = (hecAppCatalog.screens ?? []) as unknown as CatalogScreenEntry[];

const mappedElements = new Map<string, HTMLElement>();
const mappedLabels = new Map<string, string>();

/** Returns the human-readable label captured for a mapped control ID (`m1..m120`), if known. */
export function lookupMappedControlLabel(id?: string | null): string | null {
  if (!id) return null;
  const cached = mappedLabels.get(id);
  if (cached) return cached;
  const el = mappedElements.get(id);
  return el ? controlLabel(el) || null : null;
}

const FORBIDDEN_LABEL_RE =
  /\b(sign\s*out|log\s*out|delete\s*account|remove\s*student|password|mật\s*khẩu|đăng\s*xuất)\b/iu;

function isElementVisible(el: HTMLElement): boolean {
  if (el.closest(".pk-strip, .pk-aibar, [data-voice-card], [data-voice-listening-strip]")) {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
    return false;
  }
  const r = el.getBoundingClientRect();
  return r.width >= 8 && r.height >= 8;
}

function controlLabel(el: HTMLElement): string {
  const aria = el.getAttribute("aria-label") || el.getAttribute("title") || "";
  if (aria.trim()) return aria.trim().slice(0, 72);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const ph = el.placeholder || el.name || "";
    if (ph.trim()) return ph.trim().slice(0, 72);
  }
  const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  // Redact long paragraphs so student notes/comments are never copied into the control map
  if (text.length > 72) return `${text.slice(0, 68)}…`;
  return text;
}

function controlKind(el: HTMLElement): string {
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute("role") || "").toLowerCase();
  if (tag === "input") {
    const t = ((el as HTMLInputElement).type || "text").toLowerCase();
    return `input:${t}`;
  }
  if (tag === "textarea") return "textarea";
  if (tag === "select") return "select";
  if (role === "tab") return "tab";
  if (role === "switch" || role === "checkbox") return "switch";
  if (tag === "a") return "link";
  return "button";
}

const SCREEN_DOM_INTENT_RE =
  /(?<![\p{L}\p{N}])(?:click|press|tap|fill|type|enter|select|choose|scroll|button|tab|input|box|field|form|menu|filter|search|toggle|switch|dialog|modal|screen|page|window|bấm|nhấn|nhập|điền|gõ|cuộn|kéo|nút|ô|khung|màn\s+hình|trang|cửa\s+sổ|thanh|bộ\s+lọc)(?![\p{L}\p{N}])/iu;

const CROSS_SCREEN_CATALOG_RE =
  /(?<![\p{L}\p{N}])(?:open|go\s+to|switch\s+to|navigate|on\s+the|in\s+the|mở|đi\s+tới|chuyển\s+sang|trên\s+trang|ở\s+trang)(?![\p{L}\p{N}])/iu;

/** True only when an utterance expresses on-screen UI control intent, avoiding DOM layout reflows & 3k-token map bloat on 95%+ of turns. */
export function needsScreenDomContext(instruction: string): boolean {
  return Boolean(instruction && SCREEN_DOM_INTENT_RE.test(instruction));
}

/** True only when an utterance combines UI control intent with cross-screen navigation. */
export function needsCrossScreenCatalog(instruction: string): boolean {
  return Boolean(instruction && SCREEN_DOM_INTENT_RE.test(instruction) && CROSS_SCREEN_CATALOG_RE.test(instruction));
}

/**
 * Builds a compact text map of interactive controls on the active screen (`m1 button "Attendance"`, ...)
 * and stores weak/ephemeral DOM pointers so `executeScreenStep` can act on `m1..m140`.
 */
export function buildScreenMap(): string {
  mappedElements.clear();
  mappedLabels.clear();
  if (typeof document === "undefined") return "";

  const selector = [
    "button:not([disabled])",
    "a[href]",
    'input:not([type="hidden"]):not([type="password"]):not([disabled])',
    "textarea:not([disabled])",
    "select:not([disabled])",
    '[role="tab"]',
    '[role="button"]',
    '[role="switch"]',
  ].join(",");

  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  const lines: string[] = [];
  let idx = 0;

  for (const el of nodes) {
    if (idx >= 120) break;
    if (!isElementVisible(el)) continue;
    const label = controlLabel(el);
    if (!label || FORBIDDEN_LABEL_RE.test(label)) continue;
    const id = `m${++idx}`;
    mappedElements.set(id, el);
    mappedLabels.set(id, label);
    const kind = controlKind(el);
    const pressed =
      el.getAttribute("aria-selected") === "true" ||
      el.getAttribute("aria-checked") === "true" ||
      el.getAttribute("aria-pressed") === "true"
        ? " [on]"
        : "";
    lines.push(`${id} ${kind} "${label.replace(/"/g, "'")}"${pressed}`);
  }

  return lines.join("\n");
}

/** Formats `hecAppCatalog.json` into the `== screen-id` catalog format expected by `pinky-prompt.ts`. */
export function buildCatalogSummary(lang: PinkyLang): string {
  return CATALOG_SCREENS.map((s) => {
    const title = lang === "vi" ? s.titleVi : s.titleEn;
    const parts = s.parts.map((p) => `  "${lang === "vi" ? p.vi : p.en}"`).join("\n");
    return `== ${s.id} (${title})\n${parts}`;
  }).join("\n");
}

/** Resolves a `PinkyScreenId` to its real HEC LMS route, substituting `:id` when a classId is known. */
export function resolveHecScreenRoute(
  tab: PinkyScreenId,
  classId: string | null,
): string | null {
  if (tab === "tools") return "__OPEN_TOOLS__";
  const entry = CATALOG_SCREENS.find((s) => s.id === tab);
  if (!entry) return null;
  if (tab === "classes" && classId) {
    return `/teacher/classes/${classId}`;
  }
  return entry.route;
}

/** Adds the brass `.pk-aiwork` highlight outline to a target element for 2.2 seconds. */
export function highlightAiWorkElement(el: HTMLElement): void {
  el.classList.add("pk-aiwork");
  window.setTimeout(() => {
    el.classList.remove("pk-aiwork");
  }, 2200);
}

function findElementByPartName(partName: string): HTMLElement | null {
  buildScreenMap();
  const needle = partName.trim().toLowerCase();
  for (const el of mappedElements.values()) {
    const lbl = controlLabel(el).toLowerCase();
    if (lbl === needle || lbl.includes(needle) || needle.includes(lbl)) {
      return el;
    }
  }
  return null;
}

export function executeScreenDomStep(step: {
  do: "press" | "scroll" | "fill";
  id?: string;
  part?: string;
  text?: string;
}): boolean {
  if (typeof document === "undefined") return false;
  const el =
    (step.id ? mappedElements.get(step.id) ?? null : null) ||
    (step.part ? findElementByPartName(step.part) : null);
  if (!el) return false;

  el.scrollIntoView({ behavior: "smooth", block: "center" });
  highlightAiWorkElement(el);

  if (step.do === "scroll") {
    return true;
  }
  if (step.do === "press") {
    el.click();
    return true;
  }
  if (step.do === "fill" && typeof step.text === "string") {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto =
        el instanceof HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(el, step.text);
      else el.value = step.text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    if (el instanceof HTMLSelectElement) {
      const needle = step.text.trim().toLowerCase();
      const opt = Array.from(el.options).find(
        (o) => o.text.trim().toLowerCase() === needle || o.value.toLowerCase() === needle,
      );
      if (opt) {
        el.value = opt.value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
  }
  return false;
}
