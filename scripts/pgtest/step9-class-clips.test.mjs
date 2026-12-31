// Step 9 (HEC app check, 31 December 2026): Repair the class clips.
//
// 1. Proves `recording_last_chunk_ends` checks permission (`recorder_can_read_recording`) ONCE per recording
//    instead of once per 30-second piece (preventing the 44 statement timeouts / 24 hours).
// 2. Proves `shrinkForTv`'s `fitVideoBitrate` caps bitrate for a 47 MB 60-90s clip so the output fits under 40 MB,
//    and `MAX_CLIP_BYTES` matches the `class-highlights` bucket's real 40 MB (`41,943,040` bytes) limit.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const M_QUOTA = find("20261207210000_quota_trim");
const M_CLIPS = find("20261231111500_repair_class_clips");

if (!M_QUOTA || !M_CLIPS) {
  console.log("usage: step9-class-clips.test.mjs <quota_trim> <repair_class_clips>");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const db = new PGlite();
await db.exec(`
  CREATE SCHEMA auth;
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE TABLE public.perm_counter(calls int NOT NULL DEFAULT 0);
  INSERT INTO public.perm_counter VALUES (0);
  CREATE TABLE public.class_recordings(id uuid PRIMARY KEY, owner uuid NOT NULL);
  CREATE TABLE public.class_recording_chunks(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
    track text NOT NULL,
    seq int NOT NULL,
    t_end_ms bigint NOT NULL,
    confirmed_at timestamptz
  );
  -- Deliberately VOLATILE counter so we measure the exact number of permission checks evaluated per query!
  CREATE OR REPLACE FUNCTION public.recorder_can_read_recording(p_recording uuid)
  RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $f$
  BEGIN
    UPDATE public.perm_counter SET calls = calls + 1;
    RETURN EXISTS (SELECT 1 FROM public.class_recordings r WHERE r.id = p_recording AND r.owner = auth.uid());
  END $f$;
  ALTER TABLE public.class_recording_chunks ENABLE ROW LEVEL SECURITY;
  CREATE POLICY class_recording_chunks_read ON public.class_recording_chunks
    FOR SELECT TO authenticated
    USING (public.recorder_can_read_recording(recording_id));
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT SELECT ON public.class_recordings, public.class_recording_chunks, public.perm_counter TO authenticated;
  GRANT EXECUTE ON FUNCTION public.recorder_can_read_recording(uuid) TO authenticated;
`);

const ME = "11111111-1111-4000-8000-111111111111";
const OTHER = "22222222-2222-4000-8000-222222222222";
const R1 = "00000000-0000-4000-8000-000000000001";
const R2 = "00000000-0000-4000-8000-000000000002";
const R3 = "00000000-0000-4000-8000-000000000003";

await db.query(`INSERT INTO public.class_recordings (id, owner) VALUES ($1, $2), ($3, $2), ($4, $5)`, [R1, ME, R2, R3, OTHER]);
// 60 pieces per recording = 180 pieces total across 3 recordings
for (const rid of [R1, R2, R3]) {
  for (let seq = 0; seq < 30; seq++) {
    const endMs = (seq + 1) * 30_000;
    await db.query(
      `INSERT INTO public.class_recording_chunks (recording_id, track, seq, t_end_ms, confirmed_at)
       VALUES ($1, 'teacher', $2, $3, now()), ($1, 'room', $2, $4, now())`,
      [rid, seq, endMs, endMs + 1000],
    );
  }
}
// Plus an unconfirmed piece and a mic1 piece that must be ignored
await db.query(
  `INSERT INTO public.class_recording_chunks (recording_id, track, seq, t_end_ms, confirmed_at)
   VALUES ($1, 'room', 99, 9999999, NULL), ($1, 'mic1', 1, 8888888, now())`,
  [R1],
);

await db.exec(readFileSync(M_QUOTA, "utf8").replace(/notify pgrst[^;]*;/i, ""));

async function callEnds() {
  await db.exec(`RESET ROLE`);
  await db.exec(`UPDATE public.perm_counter SET calls = 0`);
  await db.query(`SELECT set_config('test.uid', $1, false)`, [ME]);
  await db.exec(`SET ROLE authenticated`);
  const res = await db.query(`SELECT recording_id, t_end_ms FROM public.recording_last_chunk_ends($1::uuid[]) ORDER BY recording_id`, [[R1, R2, R3, R1]]);
  await db.exec(`RESET ROLE`);
  const calls = (await db.query(`SELECT calls FROM public.perm_counter`)).rows[0].calls;
  return { rows: res.rows.map((r) => [r.recording_id, Number(r.t_end_ms)]), calls };
}

const before = await callEnds();
ok("before 20261231111500: permission was checked per piece (180+ calls for 3 recordings)", before.calls >= 180, `calls=${before.calls}`);

const sql = readFileSync(M_CLIPS, "utf8");
await db.exec(sql);
await db.exec(sql); // idempotent

const after = await callEnds();
eq("after 20261231111500: exact same recordings and newest confirmed ends returned (other teacher's recording excluded)",
  after.rows,
  [[R1, 901000], [R2, 901000]]);
eq("permission is now checked ONCE per distinct recording (3 calls instead of 182)", after.calls, 3);

// Bundle queue.ts + shrinkForTv.ts helpers to verify 40 MB limit alignment and 47 MB clip bitrate capping
const tmp = mkdtempSync(join(tmpdir(), "step9-clips-"));
const modOut = await build({
  stdin: {
    contents: `
      export { MAX_CLIP_BYTES } from "./lib/highlightUploads/queue";
      export { fitVideoBitrate } from "./lib/video/shrinkForTv";
    `,
    resolveDir: resolve(repo, "src"),
    loader: "ts",
  },
  external: ["mediabunny"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
});
const modPath = join(tmp, "mod.mjs");
writeFileSync(modPath, modOut.outputFiles[0].text);
const M = await import(pathToFileURL(modPath).href);

eq("MAX_CLIP_BYTES matches the class-highlights bucket's 40 MB (41,943,040 bytes)", M.MAX_CLIP_BYTES, 41_943_040);
const bps60 = M.fitVideoBitrate(60, M.MAX_CLIP_BYTES);
const bps90 = M.fitVideoBitrate(90, M.MAX_CLIP_BYTES);
ok("60 s 47 MB clip gets a safe <= 4 Mbps bitrate keeping output well under 40 MB",
  bps60 <= 4_000_000 && ((bps60 + 128_000) * 60) / 8 < M.MAX_CLIP_BYTES, `bps60=${bps60}`);
ok("90 s clip reduces bitrate below 4 Mbps so 90 s output stays comfortably under 40 MB",
  bps90 < 3_300_000 && ((bps90 + 128_000) * 90) / 8 <= M.MAX_CLIP_BYTES * 0.9, `bps90=${bps90}`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
