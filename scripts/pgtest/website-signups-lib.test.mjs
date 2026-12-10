// The admin list of website sign-ups: links built from what a parent typed, and the CSV.
// Drives the real src/lib/websiteSignups.ts. All the people here are made up.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/websiteSignups.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "website-signups-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const L = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); const c = g === w; console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${c ? "" : ` :: got ${g}, want ${w}`}`); c ? pass++ : fail++; };

console.log("=== Zalo, WhatsApp and call links ===");
eq("a local number as typed", L.zaloLink("0975 679 889"), "https://zalo.me/0975679889");
eq("+84 becomes 0", L.zaloLink("+84 975-679-889"), "https://zalo.me/0975679889");
eq("84 with no plus becomes 0", L.zaloLink("84975679889"), "https://zalo.me/0975679889");
eq("a foreign number has no Zalo link", L.zaloLink("+44 7700 900123"), null);
eq("WhatsApp takes a local number as +84", L.whatsappLink("0975 679 889"), "https://wa.me/84975679889");
eq("WhatsApp keeps a foreign number", L.whatsappLink("+44 7700 900123"), "https://wa.me/447700900123");
eq("a call link keeps only digits and +", L.telLink("+84 (975) 679-889"), "tel:+84975679889");

console.log("=== words ===");
eq("a child with a number grade and a level", L.childLine({ name: "Minh", grade: "3", english: "some" }), "Minh, Grade 3, talks in short sentences");
eq("a child with no name", L.childLine({ grade: "Kindergarten" }), "A child, Kindergarten");
eq("camp", L.whatLine({ kind: "camp", camp_year: 2027, program: null }), "Summer camp 2027");
eq("enquiry with a programme", L.whatLine({ kind: "enquiry", camp_year: null, program: "IELTS – Sun Class" }), "Enquiry: IELTS – Sun Class");
eq("an unknown status reads as New", L.statusOf("odd").label, "New");
eq("children that are not a list read as none", L.childrenOf({ children: null }), []);

console.log("=== came from ===");
eq("no source", L.sourceLabel(null), null);
eq("an ad version", L.sourceLabel("fb-a"), "Facebook or Instagram ad (a)");
eq("an ad click with no tag", L.sourceLabel("facebook"), "Facebook or Instagram ad");
eq("a Google ad", L.sourceLabel("google-ads"), "Google ad");
eq("a friend's named link", L.sourceLabel("ref-lan"), "A friend's link (lan)");
eq("Google search by referrer", L.sourceLabel("web:www.google.com.vn"), "Google search");
eq("Facebook post by referrer", L.sourceLabel("web:l.facebook.com"), "Facebook or Instagram (not an ad)");
eq("another site", L.sourceLabel("web:example.org"), "The website example.org");
eq("an unknown tag stays as typed", L.sourceLabel("Poster-Lang"), "poster-lang");

console.log("=== CSV ===");
const csv = L.toCsv([{ id: "1", kind: "camp", camp_year: 2027, parent_name: "=HYPERLINK(\"x\")", phone: "0975679889", email: null, zalo: null,
  contact_by: "zalo", children: [{ name: "Minh", grade: "3" }, { name: "An", grade: "1" }], program: null, returning_family: true,
  message: "line one\nline two, with comma", lang: "vi", page: null, status: "new", admin_note: null, handled_at: null, created_at: "2026-12-07T06:00:00Z", source: "fb-b" }]);
const [head, row] = csv.split("\r\n");
eq("a header row", head.split(",")[0], "Received");
eq("a formula is defused", row.includes(`"'=HYPERLINK(""x"")"`), true);
eq("came from is the last column", row.endsWith("Facebook or Instagram ad (b)"), true);
eq("children joined in one cell", row.includes("Minh, Grade 3; An, Grade 1"), true);
eq("a message with a new line and a comma stays one quoted cell", row.includes(`"line one\nline two, with comma"`), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
