/**
 * Pressable - press compression for anything that can be pressed (Aurelia contract s.5).
 *
 * `scale(0.98)` while pressed, over `motionDur.press` (100 ms), then back.
 * Transform only; it never changes layout and never blocks input.
 *
 *   full and calm  compresses (calm keeps press states)
 *   off            no scale (the `data-hec-motion="off"` attribute, and the OS reduced-motion request)
 *
 * Two forms:
 *   - `pressClass`: a class string, for an element you already render.
 *       <button className={cn(BUTTON_SECONDARY, pressClass)}>Save</button>
 *   - `<Pressable>`: a <button> with the class, or `asChild` to put it on your own element.
 *       <Pressable onClick={save}>Save</Pressable>
 *       <Pressable asChild><a href="/report">Open report</a></Pressable>
 *
 * Not for cards with a lifting shadow: those take PaperPress's `pressable`,
 * which also fades the shadow. `duration-hec-press` is the press token
 * (tailwind.config.ts; `duration-[100ms]` was ambiguous to Tailwind and produced no rule).
 */
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export const pressClass = [
  "transition-transform duration-hec-press ease-hec",
  "active:scale-[0.98]",
  "motion-reduce:transform-none motion-reduce:transition-none",
  "[[data-hec-motion=off]_&]:active:scale-100 [[data-hec-motion=off]_&]:transition-none",
].join(" ");

export interface PressableProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** put the press on the single child element instead of a <button> */
  asChild?: boolean;
}

export const Pressable = forwardRef<HTMLButtonElement, PressableProps>(function Pressable(
  { asChild = false, className, type, ...rest },
  ref,
) {
  if (asChild) return <Slot ref={ref} className={cn(pressClass, className)} {...rest} />;
  return <button ref={ref} type={type ?? "button"} className={cn(pressClass, className)} {...rest} />;
});
