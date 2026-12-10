/**
 * Plays the end-of-game scene (WinScene) once with Remotion's Player and rests on its last frame. With motion
 * calm or off the Player opens on the last frame and never plays: the same score, stars and line, no movement.
 * Loaded lazily by Results, so a child who never finishes a game never downloads Remotion.
 */
import { Player } from "@remotion/player";
import { useMotionLevel } from "@/components/fx/motion";
import { WIN_FPS, WIN_FRAMES, WIN_H, WIN_W, WinScene, type WinSceneProps } from "./WinScene";

export default function WinPlayer(props: WinSceneProps) {
  const level = useMotionLevel();
  const plays = level === "full";
  return (
    <div className="w-full overflow-hidden rounded-hec-lg border border-hec-line shadow-hec-2" style={{ aspectRatio: `${WIN_W} / ${WIN_H}` }} aria-hidden="true">
      <Player
        component={WinScene}
        inputProps={props}
        compositionWidth={WIN_W}
        compositionHeight={WIN_H}
        fps={WIN_FPS}
        durationInFrames={WIN_FRAMES}
        initialFrame={plays ? 0 : WIN_FRAMES - 1}
        autoPlay={plays}
        loop={false}
        controls={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        moveToBeginningWhenEnded={false}
        // The scene makes no sound; without this the Player waits for a click before it may play.
        initiallyMuted
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
