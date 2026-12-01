// Run with node --test scripts/finance-reception-navigation.test.mjs
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
process.env.TZ = "America/Los_Angeles";

// Use the actual tab panels, controls, dialogs and the preview's in-memory data.
const bundle = await build({
  absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
  alias: {
    "@/integrations/supabase/client": "./preview/visual-ux/fakeSupabase.ts",
    "@/lib/files": "./preview/visual-ux/fakeFiles.ts",
    "@": "./src",
  },
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
  loader: { ".css": "empty", ".png": "empty", ".jpg": "empty" },
  stdin: {
    resolveDir: repo, loader: "tsx", contents: `
      import { createRoot } from "react-dom/client";
      import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
      import { BrowserRouter } from "react-router-dom";
      import { AuthProvider } from "@/hooks/useAuth";
      import FinanceTab from "@/components/admin/tabs/FinanceTab";
      import ReceptionTab from "@/components/admin/tabs/ReceptionTab";
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
      client.setQueryData(["earliest-finance-month"], "2022-01");
      const Screen = location.search.includes("admin-reception") ? ReceptionTab : FinanceTab;
      const root = createRoot(document.getElementById("app"));
      root.render(<QueryClientProvider client={client}><BrowserRouter><AuthProvider><Screen /></AuthProvider></BrowserRouter></QueryClientProvider>);
      window.finish = () => { root.unmount(); client.clear(); };
    `,
  },
});

function openScreen(screen) {
  const dom = new JSDOM('<div id="app"></div>', {
    url: `https://hec.test/admin?screen=${screen}`, runScripts: "outside-only", pretendToBeVisual: true,
  });
  const w = dom.window;
  w.fetch = () => Promise.reject(new Error("The navigation fixture has no network"));
  w.Response = Response;
  w.Request = Request;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(bundle.outputFiles[0].text);
  return dom;
}

async function until(read, description) {
  const deadline = Date.now() + 5000;
  do {
    const found = read();
    if (found) return found;
    await new Promise((done) => setTimeout(done, 15));
  } while (Date.now() < deadline);
  assert.fail(description);
}

function byText(doc, selector, label) {
  return [...doc.querySelectorAll(selector)].find(el => el.textContent.trim() === label);
}

async function selectMonth(dom, trigger, monthLabel) {
  trigger.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  const option = await until(() => byText(dom.window.document, '[role="option"]', monthLabel), "No month option: " + monthLabel);
  option.focus();
  option.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await until(() => !dom.window.document.querySelector('[role="listbox"]'), "The month picker did not close");
}

async function openTab(dom, label) {
  const doc = dom.window.document;
  const tab = await until(() => byText(doc, '[role="tab"] > span:first-child', label)?.parentElement, "No tab: " + label);
  tab.focus();
  tab.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await until(() => tab.getAttribute("aria-selected") === "true", "Could not select " + label);
}

test("Summary, Recorded, bulk invoices and close confirmation follow the selected month", async () => {
  const dom = openScreen("admin-finance");
  const doc = dom.window.document;
  try {
    const picker = await until(() => doc.querySelector('[aria-label$="choose a month"]'), "No Summary month control");
    await selectMonth(dom, picker, "February 2022");
    // The header's Close names the month in words (C4, R7 Minor 9: was "Close Feb 2022").
    const close = await until(() => byText(doc, "button", "Close February 2022"), "Close action did not follow Summary");
    close.click();
    await until(() => doc.querySelector('[role="dialog"]')?.textContent.includes("Close tuition for February 2022?"), "Close dialog used another period");
    byText(doc, "button", "Keep the month open").click();
    await until(() => !doc.querySelector('[role="dialog"]'), "Cancel did not close the dialog");
    await openTab(dom, "Recorded");
    const recorded = await until(() => doc.querySelector("#recorded-payment-month"), "No Recorded month control");
    await until(() => recorded.textContent.includes("February 2022"), "Historical month missing from Recorded");
    await openTab(dom, "Bulk Download");
    await until(() => doc.querySelector('[role="tabpanel"][data-state="active"]')?.textContent.includes("2022-02"), "Bulk invoices discarded the historical month");
    await selectMonth(dom, doc.querySelector('[aria-label$="choose a month"]'), "March 2022");
    await openTab(dom, "Summary");
    await until(() => byText(doc, "button", "Close March 2022") && doc.querySelector('[aria-label="March 2022, choose a month"]'), "Bulk month did not propagate to Summary and Close");
  } finally {
    dom.window.finish?.(); dom.window.close();
  }
});

test("Reception's four controls lead to the built-in visitor form", async () => {
  const dom = openScreen("admin-reception");
  const doc = dom.window.document;
  try {
    await openTab(dom, "Feedback");
    const tabs = doc.querySelector('[role="tablist"][aria-label="Reception display"]');
    assert.equal(tabs.querySelectorAll('[role="tab"]').length, 4);
    assert.ok(tabs.classList.contains("max-sm:flex-wrap"));
    const link = doc.querySelector('[role="tabpanel"][data-state="active"] a[href="/feedback"]');
    assert.match(link?.textContent ?? "", /Open visitor feedback form/);
    assert.equal(link.target, "_blank");
  } finally {
    dom.window.finish?.(); dom.window.close();
  }
});
