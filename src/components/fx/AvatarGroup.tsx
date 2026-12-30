/**
 * AvatarGroup — stacked user avatar row with staggered horizontal fan-out,
 * subtle lift, and accessible full-name pill reveal (hover on pointer devices,
 * tap/press toggle on touch devices; full names are never truncated).
 */
import * as React from "react";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initialsOf } from "@/hooks/useIdentity";
import { getAvatarUrl } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { snappy, useMotionLevel } from "./motion";

export interface AvatarGroupMember {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface AvatarGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  members: AvatarGroupMember[];
  /** Maximum avatars rendered before "+N" counter (default 4). */
  max?: number;
  size?: "sm" | "md";
}

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function AvatarGroup({ members, max = 4, size = "sm", className, ...rest }: AvatarGroupProps) {
  const level = useMotionLevel();
  const [fanned, setFanned] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  if (!members.length) return null;

  const shown = members.slice(0, max);
  const overflow = Math.max(0, members.length - shown.length);
  const dim = size === "sm" ? "h-8 w-8 text-hec-caption" : "h-10 w-10 text-hec-small";
  const overlapPx = size === "sm" ? -8 : -10;
  const still = level === "off";

  const activeMember = shown.find((m) => m.id === activeId) ?? null;

  return (
    <div
      className={cn("compositing-group relative inline-flex flex-col items-start gap-1", className)}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setFanned(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") {
          setFanned(false);
          setActiveId(null);
        }
      }}
      {...rest}
    >
      <div className="inline-flex items-center">
        {shown.map((member, idx) => {
          const isFocused = activeId === member.id;
          const xOffset = fanned && !still ? idx * 6 : 0;
          const yOffset = isFocused && !still ? -3 : fanned && !still ? -1 : 0;
          return (
            <motion.button
              key={member.id}
              type="button"
              aria-label={member.name}
              aria-pressed={isFocused}
              onFocus={() => {
                setFanned(true);
                setActiveId(member.id);
              }}
              onBlur={() => {
                setActiveId((cur) => (cur === member.id ? null : cur));
                setFanned(false);
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setActiveId(member.id);
              }}
              onClick={(e) => {
                e.stopPropagation();
                const next = activeId === member.id ? null : member.id;
                setActiveId(next);
                setFanned(next !== null);
              }}
              animate={{ x: xOffset, y: yOffset }}
              transition={still ? { duration: 0 } : { ...snappy, delay: idx * 0.018 }}
              style={{ marginLeft: idx === 0 ? 0 : overlapPx, zIndex: isFocused ? 20 : shown.length - idx }}
              className={cn(
                "relative inline-flex shrink-0 items-center justify-center rounded-full ring-2 ring-hec-surface",
                FOCUS,
              )}
            >
              <Avatar className={cn(dim, "border border-hec-line")}>
                <AvatarImage src={getAvatarUrl(member.avatarUrl ?? null) || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-hec-sunken font-medium text-hec-ink">
                  {initialsOf(member.name)}
                </AvatarFallback>
              </Avatar>
            </motion.button>
          );
        })}
        {overflow > 0 ? (
          <motion.span
            animate={{ x: fanned && !still ? shown.length * 6 : 0 }}
            transition={still ? { duration: 0 } : { ...snappy, delay: shown.length * 0.018 }}
            style={{ marginLeft: overlapPx, zIndex: 0 }}
            className={cn(
              dim,
              "relative inline-flex shrink-0 items-center justify-center rounded-full border border-hec-line bg-hec-sunken font-semibold tabular-nums text-hec-ink-soft ring-2 ring-hec-surface",
            )}
          >
            +{overflow}
          </motion.span>
        ) : null}
      </div>

      {activeMember ? (
        <span
          role="status"
          className="max-w-xs whitespace-normal break-words rounded-hec-sm border border-hec-line bg-hec-raised px-2.5 py-1 text-hec-caption font-medium text-hec-ink shadow-hec-1"
        >
          {activeMember.name}
        </span>
      ) : null}
    </div>
  );
}
