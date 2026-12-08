// Does the file service Worker run main's code? (.github/workflows/deploy.yml, 8 Dec 2026)
//
// Compares the fingerprint of the Worker's files here (scripts/code-hash.mjs, part "worker") with the one the Worker
// says at /healthz (its version tag "<fingerprint>-<commit>", set by hec-files/worker/deploy.mjs). Prints
// "deploy=yes" or "deploy=no" for $GITHUB_OUTPUT, and why to stderr. A Worker that says no fingerprint (deployed by
// hand before 8 Dec 2026, or not with npm run deploy), or does not answer, is deployed.
//   --after   wait up to 90 s for the Worker to say this fingerprint; exit 1 if it never does.
import { partHash } from "../code-hash.mjs";

const URL_ = process.env.HEC_FILES_URL || "https://hec-files.vintizfjes.workers.dev";
const repo = process.cwd();

export function parseTag(tag) {
  const m = /^([0-9a-f]{12})(?:-([0-9a-f]{7}))?$/.exec(String(tag ?? "").trim());
  return m ? m[1] : null;
}

async function running() {
  try {
    const r = await fetch(`${URL_}/healthz`, { cache: "no-store" });
    const j = await r.json().catch(() => null);
    return r.ok && j?.ok === true ? { answered: true, code: parseTag(j?.version?.tag), tag: j?.version?.tag ?? null } : { answered: false };
  } catch {
    return { answered: false };
  }
}

const want = partHash(repo, "worker", { useGit: false });
if (!want) { console.error("No Worker files here"); process.exit(2); }

if (process.argv.includes("--after")) {
  for (let i = 0; i < 18; i++) {
    const now = await running();
    if (now.answered && now.code === want) { console.error(`The Worker runs ${want} (main's code).`); process.exit(0); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.error(`The Worker does not say ${want} 90 s after the deploy.`);
  process.exit(1);
}

const now = await running();
const why = !now.answered ? "it did not answer" : !now.code ? `it says no fingerprint (${now.tag ?? "untagged"})` : now.code === want ? null : `it runs ${now.code}, main's is ${want}`;
console.error(why ? `Deploy the Worker: ${why}.` : `The Worker already runs main's code (${want}).`);
console.log(`deploy=${why ? "yes" : "no"}`);
