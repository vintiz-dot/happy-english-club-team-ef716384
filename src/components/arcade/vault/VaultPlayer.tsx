/**
 * Plays one of Spell Vault's scenes (VaultScenes.tsx) once with Remotion's Player and rests on its last frame.
 * With motion off (the device asks for reduced motion, or the person chose Off) it opens on the last frame and
 * never plays: the same words and numbers, no movement. "Calm" still plays: calm is what a weak device gets by
 * default (4 cores or fewer, fx/motion.ts), the classroom laptop may be one, and these scenes are a few dozen
 * plain DOM elements, the moments the owner asked to be captivating.
 * Loaded lazily by SpellVault, so Remotion is fetched only when a Spell Vault game starts.
 */
import { useEffect, useRef, type ComponentType } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { useMotionLevel } from "@/components/fx/motion";
import { FINALE_FRAMES, FinaleScene, INTRO_FRAMES, IntroScene, OPEN_FRAMES, OpenScene, VAULT_FPS, VAULT_H, VAULT_W, type FinaleProps, type IntroProps, type OpenProps } from "./VaultScenes";

export type VaultScene =
  | { kind: "intro"; props: IntroProps }
  | { kind: "open"; props: OpenProps }
  | { kind: "finale"; props: FinaleProps };

const SCENES: Record<VaultScene["kind"], { component: ComponentType<Record<string, unknown>>; frames: number }> = {
  intro: { component: IntroScene as unknown as ComponentType<Record<string, unknown>>, frames: INTRO_FRAMES },
  open: { component: OpenScene as unknown as ComponentType<Record<string, unknown>>, frames: OPEN_FRAMES },
  finale: { component: FinaleScene as unknown as ComponentType<Record<string, unknown>>, frames: FINALE_FRAMES },
};

export default function VaultPlayer({ scene, onEnded, className }: { scene: VaultScene; onEnded?: () => void; className?: string }) {
  const level = useMotionLevel();
  const plays = level !== "off";
  const ref = useRef<PlayerRef | null>(null);
  const s = SCENES[scene.kind];
  const ended = useRef(onEnded);
  ended.current = onEnded;
  useEffect(() => {
    if (!plays) { ended.current?.(); return; }
    const p = ref.current;
    if (!p) return;
    const on = () => ended.current?.();
    p.addEventListener("ended", on);
    return () => p.removeEventListener("ended", on);
  }, [plays, scene]);
  return (
    <div className={className} style={{ aspectRatio: `${VAULT_W} / ${VAULT_H}` }} aria-hidden="true" data-sv-scene={scene.kind}>
      <Player
        ref={ref}
        component={s.component}
        inputProps={scene.props}
        compositionWidth={VAULT_W}
        compositionHeight={VAULT_H}
        fps={VAULT_FPS}
        durationInFrames={s.frames}
        initialFrame={plays ? 0 : s.frames - 1}
        autoPlay={plays}
        loop={false}
        controls={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        moveToBeginningWhenEnded={false}
        // the scenes make no sound; without this the Player waits for a click before it may play
        initiallyMuted
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
