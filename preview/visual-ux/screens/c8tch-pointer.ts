// C8 TCH (R11 N7): &pointer=coarse makes the page take its touch layout, as the phone in a teacher's hand does.
// The phone frame (phone.html) is an iframe inside a desktop browser, so its pointer is fine: the 390 captures showed
// the register's keyboard hint ("Keyboard: 1 Present, 2 Absent, …"), which the sheet hides on a coarse pointer
// (`[@media(pointer:fine)]:inline`). With the flag, on any screen:
//   - every CSS @media rule that asks about the pointer or hover is rewritten in place (CSSOM, no reload) to answer as a
//     touch phone does: (pointer: coarse) and (hover: none) always match, (pointer: fine | none) and (hover: hover)
//     never do, `any-pointer` / `any-hover` the same; style sheets added later (lazy pages, Vite's own CSS) too;
//   - window.matchMedia answers the same for those features (every other feature is the browser's own);
//   - navigator.maxTouchPoints reads 5, and <html data-preview-pointer="coarse"> marks a capture taken this way.
// Use it inside the frame's query: /phone.html?w=375&h=812&q=screen%3Dc7-register-failed%26pointer%3Dcoarse
// Imported once by c7tch.ts (registered in screens/index.ts), so it runs before the app renders. Made-up data only;
// nothing here reads or writes data.
import { param } from "../helpers";

const ALWAYS = "(min-width: 0px)";
const NEVER = "(max-width: 0px)";

/** A media query's text as a coarse-pointer, no-hover device answers it. Pure. */
export function coarseMediaText(text: string): string {
  return text
    .replace(/\(\s*(?:any-)?pointer\s*:\s*coarse\s*\)/gi, ALWAYS)
    .replace(/\(\s*(?:any-)?pointer\s*:\s*(?:fine|none)\s*\)/gi, NEVER)
    .replace(/\(\s*(?:any-)?hover\s*:\s*none\s*\)/gi, ALWAYS)
    .replace(/\(\s*(?:any-)?hover\s*:\s*hover\s*\)/gi, NEVER)
    .replace(/\(\s*(?:any-)?pointer\s*\)/gi, ALWAYS)
    .replace(/\(\s*(?:any-)?hover\s*\)/gi, NEVER);
}

const ASKS_POINTER = /\(\s*(?:any-)?(?:pointer|hover)\s*[:)]/i;

function rewriteRules(rules: CSSRuleList | undefined | null) {
  if (!rules) return;
  for (const rule of Array.from(rules)) {
    if (typeof CSSMediaRule !== "undefined" && rule instanceof CSSMediaRule) {
      const before = rule.media.mediaText;
      if (ASKS_POINTER.test(before)) {
        try {
          rule.media.mediaText = coarseMediaText(before);
        } catch {
          console.error(`[preview:pointer=coarse] could not rewrite @media ${before}`);
        }
      }
    }
    // Rules inside @media, @supports and @layer blocks.
    const inner = (rule as CSSGroupingRule).cssRules;
    if (inner) rewriteRules(inner);
  }
}

function rewriteSheet(sheet: CSSStyleSheet | null) {
  if (!sheet) return;
  try {
    rewriteRules(sheet.cssRules);
  } catch {
    /* a cross-origin sheet (none in the preview): its rules cannot be read */
  }
}

function rewriteElement(el: Element) {
  if (el instanceof HTMLStyleElement) rewriteSheet(el.sheet);
  else if (el instanceof HTMLLinkElement && /stylesheet/i.test(el.rel)) {
    if (el.sheet) rewriteSheet(el.sheet);
    el.addEventListener("load", () => rewriteSheet(el.sheet));
  }
}

function installCoarsePointer() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  document.documentElement.setAttribute("data-preview-pointer", "coarse");

  const realMatchMedia = window.matchMedia?.bind(window);
  if (realMatchMedia) window.matchMedia = (query: string) => realMatchMedia(coarseMediaText(query));
  try {
    Object.defineProperty(window.navigator, "maxTouchPoints", { configurable: true, get: () => 5 });
  } catch {
    /* read-only in this browser: the CSS and matchMedia still answer as a phone */
  }

  for (const sheet of Array.from(document.styleSheets)) rewriteSheet(sheet as CSSStyleSheet);
  // Sheets added or replaced later in <head> (Vite injects a <style> per CSS module there and replaces its text on a
  // change; sonner and react-remove-scroll add theirs there too). The body's own changes are not watched (the app's).
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "childList") {
        for (const node of Array.from(r.addedNodes)) {
          if (node instanceof Element) {
            rewriteElement(node);
            node.querySelectorAll?.("style, link[rel~='stylesheet']").forEach(rewriteElement);
          } else if (node.parentElement instanceof HTMLStyleElement) {
            rewriteElement(node.parentElement);
          }
        }
        if (r.target instanceof HTMLStyleElement) rewriteElement(r.target);
      } else if (r.type === "characterData" && r.target.parentElement instanceof HTMLStyleElement) {
        rewriteElement(r.target.parentElement);
      }
    }
  }).observe(document.head, { childList: true, subtree: true, characterData: true });
}

export const COARSE_POINTER = param("pointer") === "coarse";
if (COARSE_POINTER) installCoarsePointer();
