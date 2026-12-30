import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";
import { haptics } from "@/lib/haptics";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, onCheckedChange, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      onCheckedChange={(checked) => {
        haptics.tap();
        onCheckedChange?.(checked);
      }}
      className={cn(
        ivory
          ? `compositing-group peer relative h-5 w-5 shrink-0 rounded-hec-sm border border-hec-line-strong bg-hec-raised text-hec-on-action shadow-hec-1 transition-[background-color,border-color,transform,box-shadow] duration-hec-press ease-hec after:absolute after:-inset-2.5 after:content-[''] hover:border-hec-ink motion-safe:active:scale-[0.90] [[data-hec-motion=off]_&]:active:scale-100 data-[state=checked]:border-hec-action data-[state=checked]:bg-hec-action data-[state=checked]:shadow-hec-action data-[state=indeterminate]:border-hec-action data-[state=indeterminate]:bg-hec-action disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`
          : "compositing-group peer relative h-4 w-4 shrink-0 rounded border-2 border-primary bg-background ring-offset-background transition-[background-color,border-color,transform] duration-150 motion-safe:active:scale-[0.90] data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.35}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-3.5 w-3.5"
        >
          <path d="M3.25 8.25L6.5 11.5L12.75 4.75" className="hec-check-path" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
