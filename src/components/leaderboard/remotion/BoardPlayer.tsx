/**
 * A display board, played by Remotion's Player.
 *
 * Each display board (Star Board, High Scores, Night League) is a Remotion
 * composition: a 1920x1080 component whose every entrance move is drawn
 * from `useCurrentFrame()`. The Player renders it at true size and scales
 * it to the box it is given, which is the job BoardFrame used to do with
 * its own transform.
 *
 * Remotion is used under its Free Licence: HEC is a for-profit company of
 * one person (owner, 10 Dec 2026). If HEC grows past three people in
 * total (part-time staff and contractors count), embedding the Player
 * needs Remotion's Company Licence ("Remotion for Automators", $100 a
 * month minimum). See remotion.dev/docs/license.
 *
 * The timeline is ten hours long and only moves while something on the
 * board is moving (see clock.tsx): a board asks `hold(ms)`, this file plays
 * until the last hold runs out and pauses there. Ten hours of movement is
 * thousands of lessons; if it is ever reached the board simply holds its
 * last frame, which is the finished board.
 *
 * The Player is told never to react to a click, a double click or the
 * space bar on its own: the board's buttons (category tabs, Reveal, a
 * child's card) are ordinary buttons inside it, and the projector's space
 * bar belongs to the teacher.
 */
import { useCallback, useEffect, useMemo, useRef, type ComponentType } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { cn } from "@/lib/utils";
import { BOARD_H, BOARD_W, useBoardFont } from "../BoardFrame";
import type { BoardStyle, BoardViewProps } from "../types";
import { ClockContext, type ClockApi } from "./clock";

export const BOARD_FPS = 30;
const TIMELINE_FRAMES = BOARD_FPS * 60 * 60 * 10;

interface CompositionProps extends Record<string, unknown> {
  View: ComponentType<BoardViewProps>;
  view: BoardViewProps;
  clock: ClockApi;
}

/** The composition: the board, with the clock it asks to keep running. */
function BoardComposition({ View, view, clock }: CompositionProps) {
  return (
    <ClockContext.Provider value={clock}>
      <View {...view} />
    </ClockContext.Provider>
  );
}

export function BoardPlayer({
  style,
  View,
  view,
  className,
  fullscreen = false,
}: {
  style: BoardStyle;
  View: ComponentType<BoardViewProps>;
  view: BoardViewProps;
  className?: string;
  fullscreen?: boolean;
}) {
  useBoardFont(style);
  const ref = useRef<PlayerRef>(null);
  const until = useRef(0);
  const motion = view.motion;

  const hold = useCallback((ms: number) => {
    const p = ref.current;
    const now = p ? p.getCurrentFrame() : 0;
    const end = Math.min(TIMELINE_FRAMES - 1, now + Math.ceil((ms * BOARD_FPS) / 1000));
    until.current = Math.max(until.current, end);
    if (p && !p.isPlaying() && until.current > now) p.play();
  }, []);

  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) => {
      if (e.detail.frame >= until.current) p.pause();
    };
    p.addEventListener("frameupdate", onFrame);
    // A hold asked for before the Player was ready.
    if (until.current > p.getCurrentFrame() && !p.isPlaying()) p.play();
    return () => p.removeEventListener("frameupdate", onFrame);
  }, []);

  const clock = useMemo<ClockApi>(() => ({ hold, motion }), [hold, motion]);
  const inputProps = useMemo<CompositionProps>(() => ({ View, view, clock }), [View, view, clock]);

  return (
    <div
      // Opts the board out of the "Ivory" design system (src/index.css):
      // a display board keeps its own canvas look on every screen.
      data-hec-board=""
      className={cn("relative w-full overflow-hidden", fullscreen ? "h-full" : "", className)}
      style={fullscreen ? undefined : { aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
    >
      <Player
        ref={ref}
        component={BoardComposition}
        inputProps={inputProps}
        compositionWidth={BOARD_W}
        compositionHeight={BOARD_H}
        fps={BOARD_FPS}
        durationInFrames={TIMELINE_FRAMES}
        controls={false}
        autoPlay={false}
        loop={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        moveToBeginningWhenEnded={false}
        // The boards make no sound. Without this the Player waits for the
        // browser to allow audio, which needs a click first: on a projector
        // nobody clicks, and the board would sit on frame 0.
        initiallyMuted
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
