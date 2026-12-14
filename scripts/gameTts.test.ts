import { describe, expect, test } from "bun:test";
import {
  GAME_TTS_VOICE,
  buildGameTtsSsml,
  ensureGameAudio,
  gameSpeechHash,
  gameSpeechPath,
  normalizeGameSpeechText,
  normalizePace,
  synthesizeGameSpeech,
} from "../supabase/functions/_lib/game-tts";

describe("unified game-tts engine", () => {
  test("normalizes blanks, arrows, slashes, control chars, and whitespace cleanly", () => {
    expect(normalizeGameSpeechText("She ____ to school → every day / morning!\n")).toBe(
      "She ... to school, every day, morning!",
    );
    expect(normalizeGameSpeechText("   ")).toBe("");
    expect(normalizeGameSpeechText("a".repeat(700)).length).toBe(480);
  });

  test("normalizes pace safely", () => {
    expect(normalizePace("slow")).toBe("slow");
    expect(normalizePace("brisk")).toBe("brisk");
    expect(normalizePace("normal")).toBe("normal");
    expect(normalizePace("unknown")).toBe("normal");
  });

  test("builds SSML pinned to ONE consistent voice with XML escaping", () => {
    const ssml = buildGameTtsSsml("Tom & Jerry <play> \"tag\"!", "slow");
    expect(ssml).toContain(`name="${GAME_TTS_VOICE}"`);
    expect(ssml).toContain('rate="-22%"');
    expect(ssml).toContain("Tom &amp; Jerry &lt;play&gt; &quot;tag&quot;!");
  });

  test("hashes deterministically by text and pace so custom sets cache permanently", async () => {
    const h1 = await gameSpeechHash("What instrument is this?", "normal");
    const h2 = await gameSpeechHash("What instrument is this?", "normal");
    const hSlow = await gameSpeechHash("What instrument is this?", "slow");
    const hDiff = await gameSpeechHash("What animal is this?", "normal");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(hSlow);
    expect(h1).not.toBe(hDiff);
    const p = await gameSpeechPath("Custom uploaded clue", "normal");
    expect(p.path).toStartWith("game-tts/v1/normal/");
    expect(p.path).toEndWith(".mp3");
  });

  test("uses Azure Neural TTS first and falls back to OpenAI TTS cleanly", async () => {
    const fakeMp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);
    let calls = 0;
    const azureRes = await synthesizeGameSpeech("Hello class", "normal", {
      azureKey: "test-azure",
      azureRegion: "southeastasia",
      fetch: (async () => {
        calls++;
        return new Response(fakeMp3, { status: 200 });
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(azureRes.provider).toBe("azure");
    expect(azureRes.bytes.length).toBe(4);

    // Fallback to OpenAI when Azure fails
    const urls: string[] = [];
    const fallbackRes = await synthesizeGameSpeech("Custom question", "slow", {
      azureKey: "test-azure",
      openAiKey: "test-openai",
      fetch: (async (url: string | URL | Request) => {
        urls.push(String(url));
        if (String(url).includes("microsoft.com")) return new Response("fail", { status: 503 });
        return new Response(fakeMp3, { status: 200 });
      }) as typeof fetch,
    });
    expect(urls.length).toBe(2);
    expect(fallbackRes.provider).toBe("openai");
  });

  test("prefers Google Cloud TTS (via Cloud Run or API key) and falls back to OpenAI when Google fails", async () => {
    const fakeMp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x01]);
    const crUrls: string[] = [];
    const googleViaCr = await synthesizeGameSpeech("Good morning class!", "normal", {
      cloudRunUrl: "https://worker.example.run.app",
      workerSecret: "sec-123",
      openAiKey: "test-openai",
      fetch: (async (url: string | URL | Request) => {
        crUrls.push(String(url));
        return new Response(fakeMp3, { status: 200, headers: { "x-tts-provider": "google-cloud-tts" } });
      }) as typeof fetch,
    });
    expect(googleViaCr.provider).toBe("google");
    expect(crUrls).toEqual(["https://worker.example.run.app/v1/tts"]);

    // Falls back to OpenAI if Google Cloud TTS fails
    const fbUrls: string[] = [];
    const openAiFb = await synthesizeGameSpeech("Try again!", "slow", {
      cloudRunUrl: "https://worker.example.run.app",
      workerSecret: "sec-123",
      openAiKey: "test-openai",
      fetch: (async (url: string | URL | Request) => {
        fbUrls.push(String(url));
        if (String(url).includes("worker.example.run.app")) return new Response("err", { status: 503 });
        return new Response(fakeMp3, { status: 200 });
      }) as typeof fetch,
    });
    expect(fbUrls.length).toBe(2);
    expect(openAiFb.provider).toBe("openai");
  });

  test("caches synthesized audio and skips TTS on cache hit", async () => {
    const stored = new Map<string, Uint8Array>();
    let synthCount = 0;
    const fakeSb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        }),
      }),
      storage: {
        from: () => ({
          list: async (dir: string, opts?: { search?: string }) => {
            const full = `${dir}/${opts?.search ?? ""}`;
            return { data: stored.has(full) ? [{ name: opts?.search }] : [], error: null };
          },
          upload: async (path: string, bytes: Uint8Array) => {
            stored.set(path, bytes);
            return { error: null };
          },
          createSignedUrl: async (path: string) => ({
            data: stored.has(path) ? { signedUrl: `https://signed.example/${path}` } : null,
            error: null,
          }),
          createSignedUrls: async (paths: string[]) => ({
            data: paths.filter((p) => stored.has(p)).map((p) => ({ path: p, signedUrl: `https://signed.example/${p}` })),
            error: null,
          }),
        }),
      },
    };
    const env = {
      azureKey: "test-key",
      fetch: (async () => {
        synthCount++;
        return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
      }) as typeof fetch,
    };

    const first = await ensureGameAudio(fakeSb, "Custom teacher question 1", "normal", env);
    expect(first.cached).toBe(false);
    expect(first.provider).toBe("azure");
    expect(first.url).toContain("https://signed.example/game-tts/v1/normal/");
    expect(synthCount).toBe(1);

    const second = await ensureGameAudio(fakeSb, "Custom teacher question 1", "normal", env);
    expect(second.cached).toBe(true);
    expect(second.provider).toBe("cache");
    expect(second.url).toBe(first.url);
    expect(synthCount).toBe(1);
  });
});
