/**
 * The Aurelia motion kit (docs/project-aurelia/MOTION_SYSTEM.md).
 *
 * AchievementReveal is deliberately NOT exported here: it is lazy-loaded,
 *   const AchievementReveal = lazy(() => import("@/components/fx/AchievementReveal"));
 * and an export from this index would pull it into every bundle that imports the kit.
 * The older pieces (InkRing, Seal, Tick, Arrive, ...) keep their own import paths.
 */
export { motionDur, soft, snappy, reward, ease, easeDraw, useMotionLevel, useLoopSlot, type MotionLevel } from "./motion";
export { LivingRing, forgetRing, type LivingRingProps } from "./LivingRing";
export { JourneyPath, forgetJourney, type JourneyPathProps, type JourneyStep, type JourneyStepState } from "./JourneyPath";
export { Welcome, type WelcomeProps } from "./Welcome";
export { DataReveal, CountTo, forgetDataReveal, type DataRevealProps, type CountToProps, type CountKind } from "./DataReveal";
export { TabIndicator, type TabIndicatorProps } from "./TabIndicator";
export { Disclosure, type DisclosureProps } from "./Disclosure";
export { Pressable, pressClass, type PressableProps } from "./Pressable";
export { Tilt3D, type Tilt3DProps } from "./Tilt3D";
export { NumberPop, type NumberPopProps } from "./NumberPop";
export { TextSwap, type TextSwapProps } from "./TextSwap";
export { ConfettiBurst, type ConfettiBurstProps } from "./ConfettiBurst";
export { GooeyFab, type GooeyFabProps, type GooeyFabAction } from "./GooeyFab";
export { IconSwap, type IconSwapProps } from "./IconSwap";
export { SuccessCheck, type SuccessCheckProps } from "./SuccessCheck";
export { AvatarGroup, type AvatarGroupProps, type AvatarGroupMember } from "./AvatarGroup";
export { CardStack, type CardStackProps } from "./CardStack";
export { ErrorShake, type ErrorShakeProps } from "./ErrorShake";
export { DissolveClearButton, type DissolveClearButtonProps } from "./DissolveClear";
export { SkeletonReveal, type SkeletonRevealProps } from "./SkeletonReveal";
export { TextReveal, type TextRevealProps } from "./TextReveal";
export { ShimmerText, type ShimmerTextProps } from "./ShimmerText";
export { LikeButton, type LikeButtonProps } from "./LikeButton";
export type { AchievementRevealProps } from "./AchievementReveal";
