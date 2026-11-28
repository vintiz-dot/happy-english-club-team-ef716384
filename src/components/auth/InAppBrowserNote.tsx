/**
 * One quiet line for a page opened inside Zalo, Facebook, Messenger or Instagram: their embedded
 * browsers can lose a sign-in or block the camera, so we say what to do. Never a wall: the page stays
 * fully usable. The detection is the recorder's own (`inAppBrowser` in src/lib/video/kidVideo.ts).
 */
import { useState } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { inAppBrowser } from "@/lib/video/kidVideo";
import { BiLine } from "./BiLine";

export function InAppBrowserNote({ className }: { className?: string }) {
  const [inside] = useState(() => (typeof navigator === "undefined" ? false : inAppBrowser(navigator.userAgent)));
  if (!inside) return null;
  return (
    <p className={cn("flex items-start gap-2 text-hec-caption text-hec-ink-soft", className)}>
      <Info aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-ink-faint" />
      <BiLine k="inApp.note" viClassName="text-hec-caption" />
    </p>
  );
}
