/**
 * Compact Remotion video player for Midnight Guest and Case Files GTA VI-style
 * cinematic mystery intros and animated visual explainers.
 *
 * Plays narrator voiceover cleanly through the unified studio TTS engine (`speak`)
 * on user tap (or replay with voice), while respecting reduced motion and test flags.
 */
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { useMotionLevel } from "@/components/fx/motion";
import { hush, speak } from "./voices";
import {
  CLUE_FRAMES,
  CaseFilesHowToScene,
  CaseFilesProofScene,
  EXPLAIN_FPS,
  EXPLAIN_H,
  EXPLAIN_W,
  HOWTO_FRAMES,
  MidnightClueExplainScene,
  MidnightHowToScene,
  PROOF_FRAMES,
  resolveTrailerCopy,
  type CaseFilesHowToProps,
  type CaseFilesProofProps,
  type MidnightClueProps,
  type MidnightHowToProps,
} from "./ClueVideoScenes";

export type ExplainerClip =
  | { kind: "midnight-howto"; props: MidnightHowToProps }
  | { kind: "midnight-clue"; props: MidnightClueProps }
  | { kind: "casefiles-howto"; props: CaseFilesHowToProps }
  | { kind: "casefiles-proof"; props: CaseFilesProofProps };

export function ClueVideoPlayer({ clip, label = "Case cinema briefing" }: { clip: ExplainerClip; label?: string }) {
  const ref = useRef<PlayerRef>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);
  const [narrating, setNarrating] = useState(false);
  const level = useMotionLevel();
  const plays = level !== "off";

  let component: ComponentType<Record<string, unknown>>;
  let frames: number;
  if (clip.kind === "midnight-howto") {
    component = MidnightHowToScene as unknown as ComponentType<Record<string, unknown>>;
    frames = HOWTO_FRAMES;
  } else if (clip.kind === "midnight-clue") {
    component = MidnightClueExplainScene as unknown as ComponentType<Record<string, unknown>>;
    frames = CLUE_FRAMES;
  } else if (clip.kind === "casefiles-howto") {
    component = CaseFilesHowToScene as unknown as ComponentType<Record<string, unknown>>;
    frames = HOWTO_FRAMES;
  } else {
    component = CaseFilesProofScene as unknown as ComponentType<Record<string, unknown>>;
    frames = PROOF_FRAMES;
  }

  const isTrailer = clip.kind === "midnight-howto" || clip.kind === "casefiles-howto";

  useEffect(() => {
    return () => {
      voiceAbortRef.current?.abort();
      hush();
    };
  }, []);

  const stopVoice = () => {
    voiceAbortRef.current?.abort();
    voiceAbortRef.current = null;
    hush();
    setNarrating(false);
  };

  const playTrailerWithVoice = () => {
    if (!isTrailer) return;
    stopVoice();
    const p = ref.current;
    if (p) {
      p.seekTo(0);
      p.play();
    }
    const copy = resolveTrailerCopy({
      ...clip.props,
      gameKind: clip.kind === "casefiles-howto" ? "casefiles" : "midnight",
    });
    const ac = new AbortController();
    voiceAbortRef.current = ac;
    setNarrating(true);
    void (async () => {
      try {
        for (const line of copy.acts) {
          if (ac.signal.aborted) break;
          await speak(line, { signal: ac.signal, rate: 0.94 });
        }
      } finally {
        if (voiceAbortRef.current === ac) {
          voiceAbortRef.current = null;
          setNarrating(false);
        }
      }
    })();
  };

  const replay = () => {
    stopVoice();
    const p = ref.current;
    if (!p) return;
    p.seekTo(0);
    p.play();
  };

  return (
    <div className="mg-vid" aria-label={label}>
      <Player
        ref={ref}
        key={`${clip.kind}-${JSON.stringify(clip.props)}`}
        component={component}
        inputProps={clip.props}
        compositionWidth={EXPLAIN_W}
        compositionHeight={EXPLAIN_H}
        fps={EXPLAIN_FPS}
        durationInFrames={frames}
        initialFrame={plays ? 0 : frames - 1}
        autoPlay={plays}
        loop={false}
        controls={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        moveToBeginningWhenEnded={false}
        initiallyMuted
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "auto", aspectRatio: `${EXPLAIN_W} / ${EXPLAIN_H}`, display: "block" }}
      />
      {plays && (
        <div style={{ position: "absolute", right: 10, bottom: 10, display: "flex", gap: 6, zIndex: 10 }}>
          {isTrailer && (
            <button
              type="button"
              className="hb-btn hb-tool"
              onClick={narrating ? stopVoice : playTrailerWithVoice}
            >
              {narrating ? "Stop voice" : "Play with voice"}
            </button>
          )}
          <button type="button" className="hb-btn hb-tool" onClick={replay}>
            Replay
          </button>
        </div>
      )}
    </div>
  );
}
