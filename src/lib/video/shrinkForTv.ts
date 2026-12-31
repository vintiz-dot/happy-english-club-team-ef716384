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

/**
 * Where a clip's picture stops, in seconds, when it stops well before its sound ends or leaves a long hole; null when
 * the picture runs to the end. `videoTimes` are the video frames' start times (any order). 10 Dec 2026: two clips
 * shrunk in the browser (7 and 8 Dec) had their picture stop at 20 s and 49 s while the sound ran on to 32 s and
 * 90 s, so every player, the TV and Admin alike, showed a frozen picture. The browser's encoder had stopped making
 * frames part-way (a phone that left the app mid-shrink is the likely cause) and nothing checked the result.
 */
export function pictureStops(videoTimes: number[], soundEnd: number, slack = 1.5): number | null {
  if (!videoTimes.length) return 0;
  const t = [...videoTimes].sort((a, b) => a - b);
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > slack) return Math.round(t[i - 1] * 10) / 10;
  const last = t[t.length - 1];
  return soundEnd - last > slack ? Math.round(last * 10) / 10 : null;
}

/** Where a finished MP4's picture stops (frame times only, no picture data), or null when it runs to the end. */
export async function pictureStopsInFile(data: ArrayBuffer): Promise<number | null> {
  return checkPicture(await import("mediabunny"), data);
}

async function checkPicture(mb: typeof import("mediabunny"), data: ArrayBuffer): Promise<number | null> {
  const input = new mb.Input({ source: new mb.BufferSource(data), formats: mb.ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return 0;
    const audio = await input.getPrimaryAudioTrack();
    const soundEnd = audio ? await audio.computeDuration() : await video.computeDuration();
    const times: number[] = [];
    for await (const p of new mb.EncodedPacketSink(video).packets(undefined, undefined, { metadataOnly: true })) times.push(p.timestamp);
    return pictureStops(times, soundEnd);
  } finally {
    input.dispose();
  }
}

export type ShrinkResult =
  | { kind: "kept"; file: File; reason: "already_fits" }
  | { kind: "shrunk"; file: File; from: { width: number; height: number; bytes: number }; to: { width: number; height: number; bytes: number } }
  | { kind: "unsupported"; file: File; detail: string }
  /** The shrink was made twice and both times its picture stopped early: the ORIGINAL is returned, never the broken copy. */
  | { kind: "broken"; file: File; stopsAt: number };

export interface ShrinkOptions {
  /** Target byte ceiling (e.g. 40 MB for class-highlights): files over this are always shrunk and bit-rate capped. */
  maxBytes?: number;
}

/** Pick a target H.264 video bitrate (bps) that keeps an MP4 comfortably under `maxBytes` when duration is known. */
export function fitVideoBitrate(seconds: number, maxBytes?: number, defaultBitrate = 4_000_000): number {
  if (!(maxBytes && maxBytes > 0 && seconds > 0)) return defaultBitrate;
  const audioBps = 128_000;
  const safeTotalBits = maxBytes * 0.88 * 8;
  const capped = Math.floor(safeTotalBits / seconds - audioBps);
  return Math.min(defaultBitrate, Math.max(600_000, capped));
}

/** How many times a shrink whose picture stopped early is made again before the original is sent instead. */
export const SHRINK_TRIES = 2;

export async function shrinkForTv(
  file: File,
  onProgress?: (fraction: number) => void,
  opts?: ShrinkOptions,
): Promise<ShrinkResult> {
  const mb = await import("mediabunny");
  const maxBytes = opts?.maxBytes;
  const probe = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let w = 0, h = 0, seconds = 0, target: { width: number; height: number };
  try {
    const video = await probe.getPrimaryVideoTrack();
    if (!video) return { kind: "unsupported", file, detail: "no video track found" };
    w = video.displayWidth; h = video.displayHeight;
    const size = tvSize(w, h);
    const isMp4 = (await probe.getFormat()) === mb.MP4;
    const isAvc = video.codec === "avc";
    seconds = await probe.computeDuration().catch(() => 0);
    const tooDense = seconds > 0 && (file.size * 8) / seconds > TV_MAX_BITS_PER_SECOND;
    const overMaxBytes = maxBytes != null && maxBytes > 0 && file.size > maxBytes;
    const fragmented = isMp4 && (await isFragmentedMp4(file).catch(() => false));
    if (!size && isMp4 && isAvc && !tooDense && !overMaxBytes && !fragmented) {
      return { kind: "kept", file, reason: "already_fits" };
    }
    target = size ?? { width: w - (w % 2), height: h - (h % 2) };
    if (typeof VideoEncoder === "undefined" || !(await mb.canEncodeVideo("avc", target))) {
      return { kind: "unsupported", file, detail: "this browser cannot encode H.264" };
    }
  } finally {
    probe.dispose();
  }

  let videoBitrate = fitVideoBitrate(seconds, maxBytes, 4_000_000);
  let stopsAt = 0;
  for (let attempt = 0; attempt < SHRINK_TRIES; attempt++) {
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    let buf: ArrayBuffer | null = null;
    try {
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
      const conversion = await mb.Conversion.init({
        input, output,
        video: { width: target.width, height: target.height, fit: "contain", codec: "avc", bitrate: videoBitrate, forceTranscode: true },
        audio: { codec: "aac", bitrate: 128_000 },
      });
      if (!conversion.isValid) {
        return { kind: "unsupported", file, detail: conversion.discardedTracks.map((t) => t.reason).join(", ") || "cannot convert" };
      }
      if (onProgress) conversion.onProgress = (p) => onProgress(p);
      await conversion.execute();
      buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
    } finally {
      input.dispose();
    }
    if (!buf) return { kind: "unsupported", file, detail: "conversion produced nothing" };
    // Never send a copy whose picture stops before its sound (10 Dec 2026).
    const stop = await checkPicture(mb, buf).catch(() => null);
    if (stop === null) {
      if (maxBytes != null && maxBytes > 0 && buf.byteLength > maxBytes && attempt + 1 < SHRINK_TRIES) {
        videoBitrate = Math.max(500_000, Math.floor((videoBitrate * maxBytes * 0.85) / buf.byteLength));
        continue;
      }
      const name = file.name.replace(/\.[^.]+$/, "") + "-1080p.mp4";
      const out = new File([buf], name, { type: "video/mp4" });
      return { kind: "shrunk", file: out, from: { width: w, height: h, bytes: file.size }, to: { ...target, bytes: out.size } };
    }
    stopsAt = stop;
  }
  return { kind: "broken", file, stopsAt };
}
