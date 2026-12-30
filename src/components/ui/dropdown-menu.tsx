import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Circle } from "lucide-react";

import { cn } from "@/lib/utils";
import { useOverlayContainer } from "@/hooks/useFullscreenContainer";
import { useIvory } from "@/hooks/useIvory";

// Ivory menu item (DESIGN_SYSTEM s.15): 44 px, body text, sunken wash on hover / keyboard focus, brass focus ring.
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring";
const IVORY_ITEM =
  `relative flex min-h-hec-target cursor-default select-none items-center gap-2 rounded-hec-sm px-3 text-hec-body text-hec-ink outline-none transition-colors duration-hec-1 ease-hec data-[disabled]:pointer-events-none data-[disabled]:opacity-50 hover:bg-hec-sunken focus:bg-hec-sunken data-[highlighted]:bg-hec-sunken ${FOCUS}`;

const DropdownMenu = DropdownMenuPrimitive.Root;

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

const DropdownMenuGroup = DropdownMenuPrimitive.Group;

const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

const DropdownMenuSub = DropdownMenuPrimitive.Sub;

const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger> & {
    inset?: boolean;
  }
>(({ className, inset, children, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <DropdownMenuPrimitive.SubTrigger
      ref={ref}
      className={cn(
        ivory
          ? `${IVORY_ITEM} data-[state=open]:bg-hec-sunken`
          : "flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none data-[state=open]:bg-warmGray data-[state=open]:text-royalGreen focus:bg-warmGray focus:text-royalGreen dark:data-[state=open]:bg-warmGray-dark dark:data-[state=open]:text-royalGreen-light dark:focus:bg-warmGray-dark dark:focus:text-royalGreen-light",
        inset && "pl-8",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRight className="ml-auto h-4 w-4 shrink-0 transition-transform duration-hec-menu ease-hec data-[state=open]:translate-x-0.5" />
    </DropdownMenuPrimitive.SubTrigger>
  );
});
DropdownMenuSubTrigger.displayName = DropdownMenuPrimitive.SubTrigger.displayName;

const DropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, collisionPadding = 8, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <DropdownMenuPrimitive.SubContent
      ref={ref}
      collisionPadding={collisionPadding}
      className={cn(
        ivory
          ? "compositing-group z-[105] min-w-[8rem] overflow-hidden rounded-hec-md border border-hec-line bg-hec-raised p-1 text-hec-ink shadow-hec-2 [transform-origin:var(--radix-dropdown-menu-content-transform-origin)] data-[state=open]:animate-hec-menu-in data-[state=closed]:animate-hec-menu-out"
          : "compositing-group z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg [transform-origin:var(--radix-dropdown-menu-content-transform-origin)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className,
      )}
      {...props}
    />
  );
});
DropdownMenuSubContent.displayName = DropdownMenuPrimitive.SubContent.displayName;

const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 4, collisionPadding = 8, ...props }, ref) => {
  // into the fullscreen element while there is one, else document.body (as before)
  const [container, contentRef] = useOverlayContainer(ref);
  const ivory = useIvory();
  return (
  <DropdownMenuPrimitive.Portal container={container}>
  <DropdownMenuPrimitive.Content
    ref={contentRef}
    sideOffset={sideOffset}
    collisionPadding={collisionPadding}
    className={cn(
      ivory
        ? "compositing-group z-[100] min-w-[8rem] overflow-hidden rounded-hec-md border border-hec-line bg-hec-raised p-1 text-hec-ink shadow-hec-2 [transform-origin:var(--radix-dropdown-menu-content-transform-origin)] data-[state=open]:animate-hec-menu-in data-[state=closed]:animate-hec-menu-out"
        : "compositing-group z-[100] min-w-[8rem] overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl [transform-origin:var(--radix-dropdown-menu-content-transform-origin)] data-[state=open]:animate-spring-in data-[state=closed]:animate-spring-out",
      className,
    )}
    {...props}
  />
  </DropdownMenuPrimitive.Portal>
  );
});
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => {
  const ivory = useIvory();
  return (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      ivory
        ? IVORY_ITEM
        : "relative flex cursor-default select-none items-center rounded-lg px-2 py-1.5 text-sm outline-none transition-all duration-200 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 hover:bg-warmGray hover:text-royalGreen focus:bg-warmGray focus:text-royalGreen dark:hover:bg-warmGray-dark dark:hover:text-royalGreen-light dark:focus:bg-warmGray-dark dark:focus:text-royalGreen-light hover:scale-[1.01]",
      inset && "pl-8",
      className,
    )}
    {...props}
  />
  );
});
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <DropdownMenuPrimitive.CheckboxItem
      ref={ref}
      className={cn(
        ivory
          ? `${IVORY_ITEM} pl-9 data-[state=checked]:bg-hec-sunken/70 data-[state=checked]:font-semibold`
          : "relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 focus:bg-accent focus:text-accent-foreground",
        className,
      )}
      checked={checked}
      {...props}
    >
      <span className={ivory ? "absolute left-3 flex h-4 w-4 items-center justify-center text-hec-brass" : "absolute left-2 flex h-3.5 w-3.5 items-center justify-center"}>
        <DropdownMenuPrimitive.ItemIndicator>
          <Check className="h-4 w-4" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
});
DropdownMenuCheckboxItem.displayName = DropdownMenuPrimitive.CheckboxItem.displayName;

const DropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => {
  const ivory = useIvory();
  return (
  <DropdownMenuPrimitive.RadioItem
    ref={ref}
    className={cn(
      ivory
        ? `${IVORY_ITEM} pl-9 data-[state=checked]:bg-hec-sunken/70 data-[state=checked]:font-semibold`
        : "relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 focus:bg-accent focus:text-accent-foreground",
      className,
    )}
    {...props}
  >
    <span className={ivory ? "absolute left-3 flex h-4 w-4 items-center justify-center text-hec-brass" : "absolute left-2 flex h-3.5 w-3.5 items-center justify-center"}>
      <DropdownMenuPrimitive.ItemIndicator>
        <Circle className="h-2 w-2 fill-current" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.RadioItem>
  );
});
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName;

const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn("px-2 py-1.5 text-sm font-semibold", inset && "pl-8", className)}
    {...props}
  />
));
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => {
  const ivory = useIvory();
  return (
    <DropdownMenuPrimitive.Separator ref={ref} className={cn(ivory ? "-mx-1 my-1 h-px bg-hec-line" : "-mx-1 my-1 h-px bg-muted", className)} {...props} />
  );
});
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

const DropdownMenuShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => {
  return <span className={cn("ml-auto font-mono text-hec-caption font-medium tracking-wider text-hec-ink-soft", className)} {...props} />;
};
DropdownMenuShortcut.displayName = "DropdownMenuShortcut";

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
};
