/**
 * The phrase spotter on a live microphone (10 Dec 2026): the listening engine hands over stretches of
 * speech with their place in the stream, and gets back where in the stream a phrase was heard.
 *
 * The engine does not feed silence (the spotter costs about 5% of one processor core while it runs),
 * so every stretch of speech starts the spotter afresh (`fresh`) and its frame counts are turned back
 * into sample positions of the microphone's stream here.
 *
 * Pure: imports only kws modules.
 */
import { hitWake } from "./phrases";
import type { PhraseSpotter, SpotterHit } from "./spotter";

/** One output frame of the model is 40 ms of sound. */
export const SPOT_FRAME_SAMPLES = 640;

export interface SpotResult {
  /** "HEC ADD", "HEC YES"... */
  phrase: string;
  /** Sample position (in the stream the engine counts) where the wake word's first piece was heard. */
  wakeStart: number;
  /** ... where its last piece was heard. */
  wakeEnd: number;
  /** ... where the phrase's last piece was heard. */
  end: number;
  /** Mean acoustic probability of the pieces (0..1). */
  prob: number;
}

/** What the engine needs of a spotter (the browser's one lives in a worker, see kwsClient.ts). */
export interface SpotFeed {
  /**
   * `samples` are 16 kHz mono, the first of them at position `at` of the stream. `fresh`: nothing
   * heard before belongs with this (a new stretch of speech). Calls are answered in order.
   */
  accept(samples: Float32Array, at: number, fresh: boolean): Promise<SpotResult[]>;
}

export function toSpotResult(hit: SpotterHit, base: number): SpotResult {
  const { phrase, wakePieces } = hitWake(hit.phrase);
  const at = (i: number) => base + (hit.frames[Math.min(hit.frames.length - 1, Math.max(0, i))] ?? 0) * SPOT_FRAME_SAMPLES;
  return { phrase, wakeStart: at(0), wakeEnd: at(wakePieces - 1), end: at(hit.frames.length - 1), prob: hit.prob };
}

export class SpotStream implements SpotFeed {
  private base = 0;

  constructor(private readonly spotter: Pick<PhraseSpotter, "accept" | "reset">) {}

  accept(samples: Float32Array, at: number, fresh: boolean): Promise<SpotResult[]> {
    if (fresh) {
      this.spotter.reset(); // queued behind what is still being worked on, like the samples below
      this.base = at;
    }
    const base = this.base;
    return this.spotter.accept(samples).then((hits) => hits.map((h) => toSpotResult(h, base)));
  }
}
