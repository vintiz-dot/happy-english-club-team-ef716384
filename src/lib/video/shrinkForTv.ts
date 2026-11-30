/**
 * Class highlights: make a clip the reception TV plays well, in the browser,
 * before it is uploaded (owner, 30 Nov 2026: "shrink to 1080p").
 *
 * Why: phones record 4K (3840x2160); the 2016 LG TV took ~10 s to start one,
 * and 4K clips are 3-4x the storage. An iPhone may also record HEVC, which
 * the TV's browser cannot play. So a clip is re-encoded to H.264 MP4 at most
 * 1920x1080 (1080x1920 upright) when it is bigger than that, or not H.264, or
 * not MP4. A clip that is already fine is sent as it is.
 *
 * Uses mediabunny (MPL-2.0) on WebCodecs, loaded only when a clip needs it.
 * Where the browser cannot encode H.264 the original is kept and the caller
 * says so; nothing is ever lost.
 */

export const TV_LONG_EDGE = 1920;
export const TV_SHORT_EDGE = 1080;

/** Output size for a w x h picture: fits 1920x1080 (either way up), keeps its shape, even numbers. Null when it already fits. */
export function tvSize(w: number, h: number): { width: number; height: number } | null {
  if (!(w > 0 && h > 0)) return null;
  const long = Math.max(w, h), short = Math.min(w, h);
  const k = Math.min(TV_LONG_EDGE / long, TV_SHORT_EDGE / short, 1);
  if (k >= 1) return null;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { width: even(w * k), height: even(h * k) };
}

export type ShrinkResult =
  | { kind: "kept"; file: File; reason: "already_fits" }
  | { kind: "shrunk"; file: File; from: { width: number; height: number; bytes: number }; to: { width: number; height: number; bytes: number } }
  | { kind: "unsupported"; file: File; detail: string };

export async function shrinkForTv(file: File, onProgress?: (fraction: number) => void): Promise<ShrinkResult> {
  const mb = await import("mediabunny");
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return { kind: "unsupported", file, detail: "no video track found" };
    const w = video.displayWidth, h = video.displayHeight;
    const size = tvSize(w, h);
    const isMp4 = (await input.getFormat()) === mb.MP4;
    const isAvc = video.codec === "avc";
    if (!size && isMp4 && isAvc) return { kind: "kept", file, reason: "already_fits" };

    const target = size ?? { width: w - (w % 2), height: h - (h % 2) };
    if (typeof VideoEncoder === "undefined" || !(await mb.canEncodeVideo("avc", target))) {
      return { kind: "unsupported", file, detail: "this browser cannot encode H.264" };
    }
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    const conversion = await mb.Conversion.init({
      input, output,
      video: { width: target.width, height: target.height, fit: "contain", codec: "avc", bitrate: 4_000_000, forceTranscode: true },
      audio: { codec: "aac", bitrate: 128_000 },
    });
    if (!conversion.isValid) {
      return { kind: "unsupported", file, detail: conversion.discardedTracks.map((t) => t.reason).join(", ") || "cannot convert" };
    }
    if (onProgress) conversion.onProgress = (p) => onProgress(p);
    await conversion.execute();
    const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
    if (!buf) return { kind: "unsupported", file, detail: "conversion produced nothing" };
    const name = file.name.replace(/\.[^.]+$/, "") + "-1080p.mp4";
    const out = new File([buf], name, { type: "video/mp4" });
    return { kind: "shrunk", file: out, from: { width: w, height: h, bytes: file.size }, to: { ...target, bytes: out.size } };
  } finally {
    input.dispose();
  }
}
