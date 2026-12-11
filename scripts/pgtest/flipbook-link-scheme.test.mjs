// A teacher's flipbook link is a plain web address (20261212010000, security review 12 Dec 2026).
// The link is framed in the lesson deck with this site's origin allowed and opened from the Books page, so a
// "javascript:" link ran as whoever opened it. Runs the real migration over a minimal teacher_flipbooks table, with
// an old bad row already in place (it must not stop the migration), then checks what the table takes from then on.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = process.argv.slice(2).find((f) => f.includes("flipbook_link_web_only"));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
if (!MIG) { console.log("usage: flipbook-link-scheme.test.mjs <20261212010000_flipbook_link_web_only.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }

const db = new PGlite();
await db.exec(`
  CREATE TABLE public.teacher_flipbooks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL,
    url text NOT NULL, teacher_id uuid NOT NULL, class_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now());
`);
const T = "00000000-0000-4000-8000-00000000000a";
const add = async (url) => {
  try { await db.query(`INSERT INTO public.teacher_flipbooks (title, url, teacher_id) VALUES ('Book', $1, $2)`, [url, T]); return "taken"; }
  catch (e) { return /teacher_flipbooks_url_web/.test(String(e?.message)) ? "refused" : `error: ${e?.message}`; }
};

// before the migration: a real link and an old bad one
await add("https://online.flipbuilder.com/hec/abcd/");
await add("javascript:alert(document.cookie)");
const old = (await db.query(`SELECT id FROM public.teacher_flipbooks WHERE url LIKE 'javascript:%'`)).rows[0].id;

let applied = true;
try { await db.exec(readFileSync(MIG, "utf8")); } catch (e) { applied = false; ok("the migration runs over an old bad row", false, e?.message); }
if (applied) ok("the migration runs over an old bad row (it is checked again only when changed)", true);
try { await db.exec(readFileSync(MIG, "utf8")); ok("running it twice is harmless", true); }
catch (e) { ok("running it twice is harmless", false, e?.message); }

const want = (n, url, w) => add(url).then((got) => ok(n, got === w, got === w ? "" : `got ${got}, want ${w}`));
await want("an https flipbook link is taken", "https://online.flipbuilder.com/hec/efgh/index.html", "taken");
await want("an http link is taken", "http://example.org/book", "taken");
await want("upper-case scheme is taken", "HTTPS://Example.org/Book", "taken");
await want("a link with a query and a fragment is taken", "https://heyzine.com/flip-book/abc.html?p=2#page/3", "taken");
await want("javascript: is refused", "javascript:alert(1)", "refused");
await want("JavaScript: in another case is refused", "JaVaScRiPt:alert(1)", "refused");
await want("javascript: behind spaces is refused", "  javascript:alert(1)", "refused");
await want("a tab inside the scheme is refused", "java\tscript:alert(1)", "refused");
await want("data: is refused", "data:text/html,<script>alert(1)</script>", "refused");
await want("vbscript: is refused", "vbscript:msgbox(1)", "refused");
await want("file: is refused", "file:///C:/Windows/System32/calc.exe", "refused");
await want("a link with no scheme is refused", "online.flipbuilder.com/hec/abcd", "refused");
await want("a scheme-relative link is refused", "//evil.example/x", "refused");
await want("https with nothing after it is refused", "https://", "refused");
await want("a space inside the link is refused", "https://example.org/a b", "refused");
await want("a line break inside the link is refused", "https://example.org/\njavascript:alert(1)", "refused");
await want("an empty link is refused", "", "refused");

// the old bad row: it stays (nothing is deleted) but cannot be saved again as it is
let blocked = false;
try { await db.query(`UPDATE public.teacher_flipbooks SET title = 'Renamed' WHERE id = $1`, [old]); }
catch (e) { blocked = /teacher_flipbooks_url_web/.test(String(e?.message)); }
ok("the old bad row cannot be saved again without a web link", blocked);
await db.query(`UPDATE public.teacher_flipbooks SET url = 'https://online.flipbuilder.com/hec/fixed/' WHERE id = $1`, [old]);
ok("...and saves once its link is a web address",
  (await db.query(`SELECT url FROM public.teacher_flipbooks WHERE id = $1`, [old])).rows[0].url === "https://online.flipbuilder.com/hec/fixed/");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
