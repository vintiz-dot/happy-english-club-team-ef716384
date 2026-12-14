import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import {
  assignSpeakerVoices,
  buildDefenseSsml,
  clearItemAudio,
  DEFENSE_AUDIO_BUCKET,
  ensureItemAudio,
  parseScriptLines,
  scriptAudioHash,
  speakableScriptText,
  synthesizeDefenseAudio,
} from "../supabase/functions/_lib/defense-audio.ts";

const repo = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(repo, rel), "utf8");

describe("defense-audio SSML, voices, and hashing", () => {
  test("parses multi-speaker scripts and assigns distinct voices per speaker", () => {
    const lines = parseScriptLines("Tom: Where is my green bag?\nAnna: Look under the desk & chair.");
    expect(lines).toEqual([
      { speaker: "Tom", text: "Where is my green bag?" },
      { speaker: "Anna", text: "Look under the desk & chair." },
    ]);
    const voices = assignSpeakerVoices(lines);
    expect(voices.get("Tom")).not.toBe(voices.get("Anna"));

    const ssml = buildDefenseSsml("Tom: Where is my green bag?\nAnna: Look under the desk & chair.");
    expect(ssml).toContain(`<voice name="${voices.get("Tom")}">`);
    expect(ssml).toContain(`<voice name="${voices.get("Anna")}">`);
    expect(ssml).toContain(`<break time="380ms"/>`);
    expect(ssml).toContain("desk &amp; chair.");
  });

  test("cleans blanks and arrows from speakable text and detects script changes via hash", async () => {
    expect(speakableScriptText("She ___ to school -> home")).toBe("She ... to school -> home");
    expect(speakableScriptText("Go ⟶ right")).toBe("Go , right");
    const h1 = await scriptAudioHash("Tom: Hello there.");
    const h2 = await scriptAudioHash("Tom:   Hello there.");
    const h3 = await scriptAudioHash("Tom: Hello again.");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  test("uses Azure SSML TTS first and falls back to OpenAI TTS when Azure is unavailable", async () => {
    const seen: string[] = [];
    const azureOk = await synthesizeDefenseAudio("Tom: Hello.", {
      azureKey: "az-key",
      azureRegion: "southeastasia",
      openAiKey: "oa-key",
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        seen.push(String(url));
        expect(String(init?.body)).toContain("<speak");
        return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
      }) as typeof fetch,
    });
    expect(azureOk.provider).toBe("azure");
    expect(azureOk.bytes.length).toBe(4);
    expect(seen[0]).toContain("southeastasia.tts.speech.microsoft.com");

    const openAiFallback = await synthesizeDefenseAudio("Tom: Hello.", {
      azureKey: "az-key",
      azureRegion: "southeastasia",
      openAiKey: "oa-key",
      fetch: (async (url: string | URL | Request) => {
        if (String(url).includes("tts.speech.microsoft.com")) {
          return new Response("down", { status: 503 });
        }
        return new Response(new Uint8Array([9, 8, 7]), { status: 200 });
      }) as typeof fetch,
    });
    expect(openAiFallback.provider).toBe("openai");
    expect(openAiFallback.bytes.length).toBe(3);
  });

  test("prefers Google Cloud TTS via Cloud Run for listening audio and falls back to OpenAI when unavailable", async () => {
    const seen: string[] = [];
    const googleRes = await synthesizeDefenseAudio("Tom: Hello.\nAnna: Hi Tom!", {
      cloudRunUrl: "https://worker.example.run.app",
      workerSecret: "sec-123",
      openAiKey: "oa-key",
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        seen.push(String(url));
        expect(String(init?.body)).toContain("Neural2");
        return new Response(new Uint8Array([4, 5, 6, 7]), {
          status: 200,
          headers: { "x-tts-provider": "google-cloud-tts" },
        });
      }) as typeof fetch,
    });
    expect(googleRes.provider).toBe("google");
    expect(seen).toEqual(["https://worker.example.run.app/v1/tts"]);

    const fbRes = await synthesizeDefenseAudio("Tom: Hello.", {
      cloudRunUrl: "https://worker.example.run.app",
      workerSecret: "sec-123",
      openAiKey: "oa-key",
      fetch: (async (url: string | URL | Request) => {
        if (String(url).includes("worker.example.run.app")) return new Response("err", { status: 502 });
        return new Response(new Uint8Array([8, 9]), { status: 200 });
      }) as typeof fetch,
    });
    expect(fbRes.provider).toBe("openai");
  });

  test("ensureItemAudio caches by hash, skips duplicate generation, regenerates on script edit, and clears stale file", async () => {
    const uploads: Array<{ path: string; size: number }> = [];
    const removals: string[][] = [];
    const updates: Array<Record<string, unknown>> = [];
    const fakeSb = {
      storage: {
        from: (bucket: string) => {
          expect(bucket).toBe(DEFENSE_AUDIO_BUCKET);
          return {
            upload: async (path: string, bytes: Uint8Array) => {
              uploads.push({ path, size: bytes.byteLength });
              return { error: null };
            },
            remove: async (paths: string[]) => {
              removals.push(paths);
              return { error: null };
            },
          };
        },
      },
      from: (table: string) => {
        expect(table).toBe("defense_items");
        return {
          update: (patch: Record<string, unknown>) => ({
            eq: async () => {
              updates.push(patch);
              return { error: null };
            },
          }),
        };
      },
    };
    const mockFetch = (async () => new Response(new Uint8Array([10, 20, 30]), { status: 200 })) as typeof fetch;
    const env = { azureKey: "k", openAiKey: null, fetch: mockFetch };

    const first = await ensureItemAudio(
      fakeSb,
      { id: "item-1", skill: "listening", audio_script: "Ben: My bus is late." },
      env,
    );
    expect(first.generated).toBe(true);
    expect(first.audio_path).toMatch(/^items\/item-1\/[a-f0-9]{16}\.mp3$/);
    expect(uploads).toHaveLength(1);
    expect(updates).toHaveLength(1);

    const skipped = await ensureItemAudio(
      fakeSb,
      {
        id: "item-1",
        skill: "listening",
        audio_script: "Ben: My bus is late.",
        audio_path: first.audio_path,
        audio_hash: first.audio_hash,
      },
      env,
    );
    expect(skipped.generated).toBe(false);
    expect(uploads).toHaveLength(1);

    const edited = await ensureItemAudio(
      fakeSb,
      {
        id: "item-1",
        skill: "listening",
        audio_script: "Ben: My train is late.",
        audio_path: first.audio_path,
        audio_hash: first.audio_hash,
      },
      env,
    );
    expect(edited.generated).toBe(true);
    expect(edited.audio_path).not.toBe(first.audio_path);
    expect(removals).toEqual([[first.audio_path!]]);

    await clearItemAudio(fakeSb, { id: "item-1", audio_path: edited.audio_path });
    expect(removals[1]).toEqual([edited.audio_path!]);
    expect(updates[updates.length - 1]).toEqual({
      audio_path: null,
      audio_hash: null,
      audio_generated_at: null,
    });
  });

  test("CatTestRunner uses pre-generated audio_url before falling back to browser speechSynthesis", () => {
    const runner = read("src/components/cefr/CatTestRunner.tsx");
    expect(runner).toContain("new Audio(item.audio_url)");
    expect(runner).toContain("const hasRecordedAudio = !!item?.audio_url");
    expect(runner).toContain("!hasRecordedAudio");
  });
});

describe("defense-audio migration SQL", () => {
  test("applies idempotently, adds defense_items audio columns, and scopes defense-audio bucket to staff only", async () => {
    const db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;
      CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
      CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, linked_user_id uuid);
      CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
      CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
        RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text $f$;
      CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
        RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT current_setting('test.role', true) = 'teacher' $f$;
      CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA auth, public, storage TO anon, authenticated, service_role;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    `);
    await db.exec(read("supabase/migrations/20260730100000_cefr_level_defense.sql"));
    await db.exec(read("supabase/migrations/20261205150000_defend_level_adaptive_bank.sql"));
    const mig = read("supabase/migrations/20261212120000_defense_audio.sql");
    await db.exec(mig);
    await db.exec(mig);

    const cols = await db.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='defense_items' AND column_name IN ('audio_path','audio_hash','audio_generated_at') ORDER BY column_name`,
    );
    expect(cols.rows.map((r: any) => r.column_name)).toEqual(["audio_generated_at", "audio_hash", "audio_path"]);

    const bucket = await db.query(`SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id='defense-audio'`);
    expect(bucket.rows).toEqual([{ public: false, file_size_limit: 10485760, allowed_mime_types: ["audio/mpeg"] }]);

    await db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('defense-audio', 'items/test/abc.mp3')`);
    const readAs = async (role: string) => {
      await db.exec("BEGIN");
      await db.query(`SELECT set_config('test.uid', '11111111-1111-1111-1111-111111111111', true), set_config('test.role', $1, true)`, [role]);
      await db.exec("SET LOCAL ROLE authenticated");
      const res = await db.query(`SELECT name FROM storage.objects WHERE bucket_id='defense-audio'`);
      await db.exec("COMMIT");
      return res.rows;
    };
    expect(await readAs("student")).toEqual([]);
    expect(await readAs("family")).toEqual([]);
    expect((await readAs("teacher")).length).toBe(1);
    expect((await readAs("admin")).length).toBe(1);
  });
});
