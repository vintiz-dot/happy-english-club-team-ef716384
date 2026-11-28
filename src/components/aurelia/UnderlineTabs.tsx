import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { snappy, useMotionLevel } from "@/components/fx/motion";
import { FOCUS } from "./shared";

/** One tab of the strip. */
export interface UnderlineTabItem {
  value: string;
  /** Short label: one or two words. */
  label: React.ReactNode;
  /** An optional count after the label ("Unpaid 4"). Tabular, quiet. */
  count?: number;
  disabled?: boolean;
}

export interface UnderlineTabsProps
  extends Omit<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>, "value" | "defaultValue" | "onValueChange"> {
  items: UnderlineTabItem[];
  /** Controlled value. */
  value?: string;
  /** Uncontrolled start. Default: the first item. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** The tab list's accessible name ("Payroll views"). */
  label: string;
  /** Classes for the tab strip. */
  listClassName?: string;
  /** `UnderlineTabsContent` panels. */
  children?: React.ReactNode;
}

/**
 * Tabs with one brass underline that moves between them (a shared
 * `layoutId`, the `snappy` spring of src/components/fx/motion.ts, within the
 * `--hec-motion-tab` 200 ms budget). Under reduced motion or motion level
 * "off" the underline simply appears under the new tab. Keyboard: arrows move,
 * as Radix gives it. Hairline under the strip; no pill, no fill.
 */
export const UnderlineTabs = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Root>, UnderlineTabsProps>(
  ({ items, value, defaultValue, onValueChange, label, listClassName, className, children, ...rest }, ref) => {
    const [inner, setInner] = React.useState<string | undefined>(defaultValue ?? items[0]?.value);
    const active = value ?? inner;
    const groupId = React.useId();
    const level = useMotionLevel();
    const prefersReduced = useReducedMotion();
    const still = level === "off" || prefersReduced === true;

    return (
      <TabsPrimitive.Root
        ref={ref}
        value={active}
        onValueChange={(next) => {
          if (value === undefined) setInner(next);
          onValueChange?.(next);
        }}
        className={cn("min-w-0", className)}
        {...rest}
      >
        <LayoutGroup id={groupId}>
          <TabsPrimitive.List
            aria-label={label}
            className={cn(
              "flex min-w-0 gap-x-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              listClassName,
            )}
          >
            {items.map((item) => {
              const selected = item.value === active;
              return (
                <TabsPrimitive.Trigger
                  key={item.value}
                  value={item.value}
                  disabled={item.disabled}
                  className={cn(
                    "relative inline-flex min-h-hec-target shrink-0 items-center gap-2 whitespace-nowrap rounded-hec-sm px-1 text-hec-small font-medium text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink disabled:cursor-not-allowed disabled:opacity-50 data-[state=active]:text-hec-ink",
                    FOCUS,
                    "focus-visible:outline-offset-[-2px]",
                  )}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined ? (
                    <span className="tabular-nums text-hec-ink-faint">{item.count.toLocaleString("en-US")}</span>
                  ) : null}
                  {selected ? (
                    still ? (
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-hec-brass" />
                    ) : (
                      <motion.span
                        aria-hidden="true"
                        layoutId="aurelia-underline"
                        transition={snappy}
                        className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-hec-brass"
                      />
                    )
                  ) : null}
                </TabsPrimitive.Trigger>
              );
            })}
          </TabsPrimitive.List>
        </LayoutGroup>
        {children}
      </TabsPrimitive.Root>
    );
  },
);
UnderlineTabs.displayName = "UnderlineTabs";

/** One panel. Shown when its `value` is the active tab. */
export const UnderlineTabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...rest }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("mt-6 min-w-0 rounded-hec-sm", FOCUS, className)} {...rest} />
));
UnderlineTabsContent.displayName = "UnderlineTabsContent";
