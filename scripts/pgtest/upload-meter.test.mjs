// The upload speed shown on the Lark panel (src/lib/uploadMeter.ts; owner, 5 Dec 2026: "show upload speed").
import { makeUploadMeter, mbitText, timeLeftText, METER_WINDOW_MS } from "../../src/lib/uploadMeter.ts";
import { makeFileStore } from "../../src/lib/fileStore.ts";

let pass = 0, fail = 0;
const eq = (n, got, want) => { const c = JSON.stringify(got) === JSON.stringify(want); console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${c ? "" : ` :: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); c ? pass++ : fail++; };

let t = 0;
const m = makeUploadMeter(() => t);
eq("nothing landed: no speed yet", m.rate(), null);
t = 60_000; m.sent(3_750_000);
t = 120_000; m.sent(3_750_000);
eq("7.5 MB in 2 minutes = 62 500 B/s", Math.round(m.rate()), 62500);
eq("in Mbit/s", mbitText(m.rate()), "0.50 Mbit/s");
t = 120_000 + METER_WINDOW_MS + 1;
eq("old parts drop out of the window", m.rate(), 0);
eq("time left at 0.5 Mbit/s for 60 MB", timeLeftText(60e6, 62500), "about 16 min left");
eq("hours", timeLeftText(1.4e9, 62500), "about 6 h 13 min left");
eq("no speed, no estimate", timeLeftText(1e6, 0), null);
eq("fast lines get one decimal", mbitText(2.5e6), "20.0 Mbit/s");

// The file helper reports what landed, and only that.
const got = [];
const store = makeFileStore({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) }, storage: { from: () => ({ upload: async () => ({ data: {}, error: null }) }) } },
  workerUrl: "https://x", r2Buckets: new Set(), onSent: (n) => got.push(n),
});
await store.upload("student-work", "a.txt", new Blob(["12345"]));
eq("an upload that landed is counted", got, [5]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
