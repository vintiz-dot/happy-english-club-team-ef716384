import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";

import { cn } from "@/lib/utils";
import { useOverlayContainer } from "@/hooks/useFullscreenContainer";
import { useIvory } from "@/hooks/useIvory";

const Popover = PopoverPrimitive.Root;

const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, collisionPadding = 8, ...props }, ref) => {
  // into the fullscreen element while there is one, else document.body (as before)
  const [container, contentRef] = useOverlayContainer(ref);
  const ivory = useIvory();
  return (
  <PopoverPrimitive.Portal container={container}>
  <PopoverPrimitive.Content
    ref={contentRef}
    align={align}
    sideOffset={sideOffset}
    collisionPadding={collisionPadding}
    className={cn(
      ivory
        ? "compositing-group z-[100] w-72 max-w-[calc(100vw-2rem)] rounded-hec-md border border-hec-line bg-hec-raised p-4 text-hec-ink shadow-hec-2 outline-none [transform-origin:var(--radix-popover-content-transform-origin)] data-[state=open]:animate-hec-menu-in data-[state=closed]:animate-hec-menu-out"
        : cn(
            "compositing-group z-[100] w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl outline-none",
            "[transform-origin:var(--radix-popover-content-transform-origin)]",
            "data-[state=open]:animate-spring-in data-[state=closed]:animate-spring-out",
          ),
      className,
    )}
    {...props}
  />
  </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverTrigger, PopoverContent };
