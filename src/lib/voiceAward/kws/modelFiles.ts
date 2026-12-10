/**
 * The phrase spotter's model files (10 Dec 2026), served by the app itself from /voice-kws/
 * (public/voice-kws/ in the repository; see the README there for where they come from and the licence).
 *
 * The byte counts are exact: a download that was cut short, or a "page not found" page answered in a
 * file's place, never reaches the model. scripts/pgtest/voice-phrase-spotter.test.mjs compares them
 * with the files.
 *
 * Pure: imports nothing.
 */
export const KWS_MODEL_NAME = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01";
/** Part of the cache key: change it when a file changes. */
export const KWS_MODEL_VERSION = "2024-01-01";
export const KWS_FILES = {
  encoder: { path: "encoder.int8.onnx", bytes: 4_807_159 },
  decoder: { path: "decoder.onnx", bytes: 1_063_189 },
  joiner: { path: "joiner.int8.onnx", bytes: 163_380 },
  tokens: { path: "tokens.txt", bytes: 5_006 },
} as const;

export type KwsFileKey = keyof typeof KWS_FILES;
export const KWS_TOTAL_BYTES = Object.values(KWS_FILES).reduce((a, f) => a + f.bytes, 0);
