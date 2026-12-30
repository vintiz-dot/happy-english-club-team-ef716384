/**
 * Handcrafted polaroid/sticker student medallion for the arcade & speaking games.
 *
 * Renders the student's resolved photo, custom paper-cut avatar, or preset character avatar,
 * falling back cleanly to inked initials when `avatarUrl` is null (privacy/initials mode) or fails to load.
 */
import { useEffect, useState } from "react";
import { getAvatarUrl } from "@/lib/avatars";
import { studentInitials } from "@/lib/arcade/playerAvatars";
import type { ModePlayer } from "./modes/mode";

export function lookupPlayerAvatar(
  players: readonly ModePlayer[] | undefined,
  who: { id?: string; name: string; avatarUrl?: string | null },
): string | null {
  if (who.avatarUrl !== undefined) return who.avatarUrl;
  if (!players?.length) return null;
  if (who.id) {
    const byId = players.find((p) => p.id === who.id);
    if (byId) return byId.avatarUrl ?? null;
  }
  const target = who.name.trim().toLowerCase();
  if (!target) return null;
  const byName = players.find((p) => p.name.trim().toLowerCase() === target);
  return byName?.avatarUrl ?? null;
}

export interface GameAvatarProps {
  name: string;
  avatarUrl?: string | null;
  colour?: string;
  className?: string;
  /** Optional text override (e.g. "ALL" when all crews answer simultaneously) */
  badgeText?: string;
}

export function GameAvatar({ name, avatarUrl, colour, className = "hb-face", badgeText }: GameAvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolvedUrl = avatarUrl ? getAvatarUrl(avatarUrl) : "";
  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  const showImg = !badgeText && !!resolvedUrl && !failed;
  const text = badgeText ?? studentInitials(name);

  return (
    <div
      className={`${className} hb-d`}
      data-has-photo={showImg ? "true" : "false"}
      style={colour ? ({ ["--c" as string]: colour } as React.CSSProperties) : undefined}
      aria-hidden="true"
    >
      {showImg ? (
        <img
          src={resolvedUrl}
          alt=""
          className="hb-face-img"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{text}</span>
      )}
    </div>
  );
}

/** Stacked crew member medallions shown on crew intro cards, HUD strips, and team celebrations. */
export function CrewAvatarStack({
  members,
  players,
  colour,
  max = 6,
}: {
  members: readonly { id: string; name: string; avatarUrl?: string | null }[];
  players?: readonly ModePlayer[];
  colour?: string;
  max?: number;
}) {
  const real = members.filter((m) => !m.id.startsWith("crew-"));
  if (real.length === 0) return null;
  const shown = real.slice(0, max);
  const extra = real.length - shown.length;

  return (
    <div className="hb-crew-faces" aria-hidden="true">
      {shown.map((m) => (
        <GameAvatar
          key={m.id}
          name={m.name}
          avatarUrl={lookupPlayerAvatar(players, m)}
          colour={colour}
          className="hb-face hb-face-sm"
        />
      ))}
      {extra > 0 && <span className="hb-face hb-face-sm hb-face-more hb-d">+{extra}</span>}
    </div>
  );
}
