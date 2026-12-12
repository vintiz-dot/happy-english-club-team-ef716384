/**
 * Compact Remotion video player for Midnight Guest and Case Files animated visual explainers.
 * Lazy-friendly, respects reduced motion (`useMotionLevel`), and offers one-tap Replay.
 */
import { useRef, type ComponentType } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { useMotionLevel } from "@/components/fx/motion";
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

export function ClueVideoPlayer({ clip, label = "Visual guide" }: { clip: ExplainerClip; label?: string }) {
  const ref = useRef<PlayerRef>(null);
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

  const replay = () => {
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
        <button type="button" className="hb-btn hb-tool mg-vid-replay" onClick={replay}>
          Replay
        </button>
      )}
    </div>
  );
}
