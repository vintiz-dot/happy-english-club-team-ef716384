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

/**
 * Above this a clip is re-encoded even when its size is fine: iPhone 1080p
 * clips at 15-25 Mbps started and then froze on the TV's Wi-Fi (3 Dec 2026).
 */
export const TV_MAX_BITS_PER_SECOND = 8_000_000;

/**
 * True when an MP4 is FRAGMENTED (a top-level `moof` box), as Safari's and
 * iOS's recorders write them. The TV's browser cannot play one at all: three
 * Mars clips recorded in the app gave MEDIA_ERR 4 on the TV (3 Dec 2026).
 * Reads only the box headers.
 */
export async function isFragmentedMp4(blob: Blob): Promise<boolean> {
  let at = 0;
  for (let n = 0; n < 64 && at + 8 <= blob.size; n++) {
    const head = new DataView(await blob.slice(at, at + 16).arrayBuffer());
    let size = head.getUint32(0);
    const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    if (type === "moof" || type === "mvex") return true;
    if (type === "moov") {
      // an mvex box among moov's children also marks a fragmented file
      const end = size ? at + size : blob.size;
      for (let c = at + 8, m = 0; m < 64 && c + 8 <= end; m++) {
        const ch = new DataView(await blob.slice(c, c + 8).arrayBuffer());
        const cs = ch.getUint32(0);
        if (String.fromCharCode(ch.getUint8(4), ch.getUint8(5), ch.getUint8(6), ch.getUint8(7)) === "mvex") return true;
        if (cs < 8) break;
        c += cs;
      }
    }
    if (size === 1 && head.byteLength >= 16) size = Number(head.getBigUint64(8));
    else if (size === 0) break; // to the end of the file
    if (size < 8) break;
    at += size;
  }
  return false;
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
    const seconds = await input.computeDuration().catch(() => 0);
    const tooDense = seconds > 0 && (file.size * 8) / seconds > TV_MAX_BITS_PER_SECOND;
    const fragmented = isMp4 && (await isFragmentedMp4(file).catch(() => false));
    if (!size && isMp4 && isAvc && !tooDense && !fragmented) return { kind: "kept", file, reason: "already_fits" };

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
