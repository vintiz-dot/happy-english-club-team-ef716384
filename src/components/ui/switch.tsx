import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";
import { haptics } from "@/lib/haptics";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, onCheckedChange, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <SwitchPrimitives.Root
      onCheckedChange={(checked) => {
        haptics.tap();
        onCheckedChange?.(checked);
      }}
      className={cn(
        ivory
          ? "peer relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-[1px] transition-[background-color,border-color,transform,box-shadow] duration-hec-1 ease-hec after:absolute after:-inset-2 after:content-[''] motion-safe:active:scale-[0.96] [[data-hec-motion=off]_&]:active:scale-100 data-[state=checked]:border-hec-action data-[state=checked]:bg-hec-action data-[state=checked]:shadow-hec-action data-[state=unchecked]:border-hec-line-strong data-[state=unchecked]:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring disabled:cursor-not-allowed disabled:opacity-50"
          : "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-[background-color,transform] duration-200 data-[state=checked]:bg-primary data-[state=unchecked]:glass-sm hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
      ref={ref}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          ivory
            ? "pointer-events-none block h-5 w-5 rounded-full shadow-hec-1 ring-0 transition-transform duration-hec-1 ease-hec data-[state=checked]:translate-x-5 data-[state=checked]:bg-hec-on-action data-[state=unchecked]:translate-x-0 data-[state=unchecked]:border data-[state=unchecked]:border-hec-line-strong/60 data-[state=unchecked]:bg-hec-raised"
            : "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-all duration-300 data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0",
        )}
      />
    </SwitchPrimitives.Root>
  );
});
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
