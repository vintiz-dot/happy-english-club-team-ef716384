// Real photos for the lesson-deck words (owner, 9 Dec 2026: "find real images").
// Run by hand: DECK_PICTURES_UA="<name/version (contact URL)>" node scripts/deck-pictures/fetch.mjs
// (Wikimedia's robot policy needs a contact in the User-Agent).
//
//   mode "candidates": for each word's English Wikipedia article, collect the
//     Wikidata image (P18) and the article's free lead image, download small
//     copies and make labelled contact sheets with sheets.py
//     (/tmp/ph/review, not committed) so a person can pick the right one by eye.
//     With "search" (word -> Commons search phrases) it searches Commons itself
//     instead, up to 8 photos per phrase: for words with no article of their own
//     ("melt / freeze", "rescue").
//   mode "final": download the chosen Commons file for each word into
//     public/deck-photos/<slug>.jpg (320 px, by sheets.py) and write public/deck-photos/credits.json
//     (author, licence, source page) for the attribution the licences need.
//
// Only freely licensed Commons files are used (no "fair use" images).
import fs from "node:fs";
import path from "node:path";

const UA = process.env.DECK_PICTURES_UA;
if (!UA) throw new Error("Set DECK_PICTURES_UA (Wikimedia needs a contact in the User-Agent)");
const req = JSON.parse(fs.readFileSync("scripts/deck-pictures/request.json", "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// API answers are cached in /tmp/ph/cache, so a run that Wikimedia's rate
// limit stops can start again where it was.
import crypto from "node:crypto";
const CACHE = "/tmp/ph/cache";
fs.mkdirSync(CACHE, { recursive: true });
async function api(host, params) {
  const body = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const key = path.join(CACHE, crypto.createHash("sha1").update(host + body).digest("hex") + ".json");
  if (fs.existsSync(key)) return JSON.parse(fs.readFileSync(key, "utf8"));
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`https://${host}/w/api.php`, { method: "POST", body, headers: { "User-Agent": UA } });
    if (r.ok) { const t = await r.text(); fs.writeFileSync(key, t); return JSON.parse(t); }
    console.log("api", r.status, "retry", i);
    await sleep(Math.min(60000, 10000 * (i + 1)));
  }
  throw new Error(`api failed ${host} ${body}`);
}
async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return true;
  for (let i = 0; i < 20; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.ok) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return true; }
    await sleep(Math.min(60000, 15000 * (i + 1)));
  }
  console.log("download failed", url);
  return false;
}
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const slug = (w) => w.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const strip = (h) => String(h ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function fileInfo(files, width) {
  const out = {};
  for (const part of chunk([...new Set(files)], 40)) {
    const j = await api("www.wikidata.org", {
      action: "query", prop: "imageinfo", iiprop: "url|extmetadata|mime|size", iiurlwidth: String(width),
      titles: part.map((f) => `File:${f}`).join("|"),
    });
    const norm = Object.fromEntries((j.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of j.query.pages ?? []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata ?? {};
      const key = (norm[p.title] ?? p.title).replace(/^File:/, "");
      out[key] = {
        file: p.title.replace(/^File:/, ""), thumb: ii.thumburl?.replace("//thumb.wikimedia.org/", "//upload.wikimedia.org/").replace(/\?.*$/, ""), mime: ii.mime, page: ii.descriptionshorturl ?? ii.descriptionurl,
        author: strip(m.Artist?.value) || "Unknown", license: strip(m.LicenseShortName?.value), licenseUrl: m.LicenseUrl?.value ?? "",
        free: !/fair use|non-free/i.test(m.NonFree?.value ?? "") && !!(m.LicenseShortName?.value),
      };
    }
    await sleep(300);
  }
  return out;
}

async function searchCommons(queries) {
  const out = [];
  for (const q of queries) {
    const j = await api("commons.wikimedia.org", { action: "query", list: "search", srsearch: `filetype:bitmap ${q}`, srnamespace: "6", srlimit: "8" });
    for (const r of j.query?.search ?? []) out.push(r.title.replace(/^File:/, ""));
    await sleep(500);
  }
  return [...new Set(out)];
}

async function candidates() {
  if (req.search) {
    const want = {};
    for (const [w, qs] of Object.entries(req.search)) want[w] = await searchCommons(qs);
    return sheetsFor(want, 260);
  }
  // Wikidata's image (P18) is the picture its editors chose to show the thing
  // itself; up to two per word. (Wikipedia's own API rate-limits shared cloud
  // addresses hard, so only Wikidata is asked.)
  const words = req.words;
  const titles = [...new Set(Object.values(words))];
  const item = {};
  for (const part of chunk(titles, 25)) {
    const j = await api("www.wikidata.org", { action: "wbgetentities", sites: "enwiki", titles: part.join("|"), props: "claims|sitelinks", sitefilter: "enwiki" });
    for (const e of Object.values(j.entities ?? {})) {
      const t = e.sitelinks?.enwiki?.title;
      if (t) item[t] = (e.claims?.P18 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean).slice(0, 2);
    }
    console.log("items", Object.keys(item).length);
    await sleep(500);
  }
  for (const t of titles.filter((t) => !item[t])) { // redirects: ask one by one
    const j = await api("www.wikidata.org", { action: "wbgetentities", sites: "enwiki", titles: t, props: "claims", redirects: "yes" });
    const e = Object.values(j.entities ?? {})[0];
    item[t] = (e?.claims?.P18 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean).slice(0, 2);
    await sleep(500);
  }
  const want = {};
  for (const [w, t] of Object.entries(words)) want[w] = (item[t] ?? []).map((f) => f.replace(/_/g, " "));
  return sheetsFor(want, 330);
}

async function sheetsFor(want, width) {
  console.log("files", Object.values(want).flat().length);
  const info = await fileInfo(Object.values(want).flat(), width);
  const dir = "/tmp/cand";
  fs.mkdirSync(dir, { recursive: true });
  const manifest = {};
  let n = 0;
  for (const [w, files] of Object.entries(want)) {
    manifest[w] = [];
    for (const [i, f] of files.entries()) {
      const inf = info[f] ?? info[f.replace(/ /g, "_")];
      if (!inf || !inf.free || !inf.thumb) continue;
      const local = path.join(dir, `${slug(w)}-${i}.img`);
      if (await download(inf.thumb, local)) manifest[w].push({ ...inf, local, n: i + 1 });
      if (++n % 20 === 0) console.log("downloaded", n);
      await sleep(1500);
    }
  }
  fs.writeFileSync("/tmp/cand/manifest.json", JSON.stringify(manifest, null, 1));
}

async function final() {
  const out = "public/deck-photos";
  fs.mkdirSync(out, { recursive: true });
  // Words that already have their photo and credit are kept as they are; only new ones are fetched.
  const old = fs.existsSync(path.join(out, "credits.json")) ? JSON.parse(fs.readFileSync(path.join(out, "credits.json"), "utf8")) : {};
  const credits = {};
  for (const [w, c] of Object.entries(old)) if (req.chosen[w] === c.file && fs.existsSync(path.join(out, c.photo))) credits[w] = c;
  const chosen = Object.fromEntries(Object.entries(req.chosen).filter(([w]) => !credits[w])); // word -> Commons file name
  const info = await fileInfo(Object.values(chosen), 500);
  for (const [w, f] of Object.entries(chosen)) {
    const inf = info[f] ?? info[f.replace(/ /g, "_")];
    if (!inf || !inf.free || !inf.thumb) { console.log("no free file for", w, f); continue; }
    const file = `${slug(w)}.jpg`;
    if (await download(inf.thumb, path.join(out, `${slug(w)}.src`))) {
      credits[w] = { photo: file, file: inf.file, author: inf.author, license: inf.license, licenseUrl: inf.licenseUrl, page: inf.page };
    }
    await sleep(150);
  }
  const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(path.join(out, "credits.json"), JSON.stringify(sorted, null, 1) + "\n");
}

if (req.mode === "final") await final(); else await candidates();
