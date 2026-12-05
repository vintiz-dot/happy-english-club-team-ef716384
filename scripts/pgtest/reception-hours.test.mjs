// Reception TV hours from the timetable (owner, 5 Dec 2026: "turn on 20 mins
// before any scheduled class ... let any change in schedule inform the tv").
// Runs supabase/functions/_lib/reception-hours.ts, and checks that
// reception-feed answers op "hours" with it and that the ESP32 firmware and
// the PC helper both ask for it.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const dir = mkdtempSync(join(tmpdir(), "reception-hours-"));
const src = readFileSync(join(root, "supabase/functions/_lib/reception-hours.ts"), "utf8");
writeFileSync(join(dir, "h.mjs"), (await transform(src, { loader: "ts", format: "esm" })).code);
const { screenHours, nextDates, LEAD_MINUTES, AFTER_MINUTES } = await import(pathToFileURL(join(dir, "h.mjs")).href);

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const ok = (n, c) => eq(n, !!c, true);

const S = (date, a, b, status = "Scheduled") => ({ date, start_time: a + ":00", end_time: b + ":00", status });

eq("20 minutes before and after", [LEAD_MINUTES, AFTER_MINUTES], [20, 20]);
eq("one lesson: 20 min before to 20 min after", screenHours([S("2026-12-05", "16:15", "17:45", "Held")], ["2026-12-05"]),
  { "2026-12-05": ["15:55-18:05"] });
eq("back-to-back lessons are one window (Monday 7 Dec)", screenHours([
  S("2026-12-07", "17:30", "19:00"), S("2026-12-07", "19:15", "21:00"), S("2026-12-07", "19:30", "21:00"),
], ["2026-12-07"]), { "2026-12-07": ["17:10-21:20"] });
eq("a long gap gives two windows", screenHours([S("2026-12-13", "08:00", "09:30"), S("2026-12-13", "16:15", "17:45")], ["2026-12-13"]),
  { "2026-12-13": ["07:40-09:50", "15:55-18:05"] });
eq("a cancelled lesson does not switch the TV on", screenHours([S("2026-12-08", "17:30", "19:00", "Canceled")], ["2026-12-08"]),
  { "2026-12-08": [] });
eq("a day with no lesson has no window (stays off)", screenHours([], ["2026-12-06"]), { "2026-12-06": [] });
eq("only the dates asked for", Object.keys(screenHours([S("2026-12-09", "17:30", "19:00")], ["2026-12-08"])), ["2026-12-08"]);
eq("no end time: an hour and a half", screenHours([{ date: "2026-12-10", start_time: "17:30", end_time: null }], ["2026-12-10"]),
  { "2026-12-10": ["17:10-19:20"] });
eq("an early lesson does not go before midnight", screenHours([S("2026-12-10", "00:10", "01:00")], ["2026-12-10"]),
  { "2026-12-10": ["00:00-01:20"] });
eq("next 8 dates cross a month", nextDates("2026-12-28", 8),
  ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]);

const feed = readFileSync(join(root, "supabase/functions/reception-feed/index.ts"), "utf8");
ok("reception-feed answers op hours with screenHours", /op === "hours"[\s\S]{0,600}screenHours\(/.test(feed));
ok("op hours reads times only, never class or child names", /op === "hours"[\s\S]{0,400}select\("date, start_time, end_time, status"\)/.test(feed));
const fw = readFileSync(join(root, "firmware/reception-esp32/src/main.cpp"), "utf8");
ok("the ESP32 asks for the hours", fw.includes('feedBody("hours")'));
ok("the ESP32 keeps the last hours it got (a feed outage keeps the timetable)", fw.includes('prefs.putString("hours"'));
const helper = readFileSync(join(root, "scripts/reception-tv.mjs"), "utf8");
ok("the PC helper asks for the hours", helper.includes('op: "hours"'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
