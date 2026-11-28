import { motion } from "framer-motion";
import { X } from "lucide-react";
import { sanitizeHtml } from "@/lib/sanitize";
import { useIvory } from "@/hooks/useIvory";
import { useAuth } from "@/hooks/useAuth";
import type { Announcement } from "@/hooks/useAnnouncements";

interface Props {
  announcement: Announcement;
  onDismiss?: () => void;
}

// Rendered on every area: ivory classes only while the route is in the system
// (useIvory), the old strings unchanged elsewhere.
export const FooterBarAnnouncement = ({ announcement, onDismiss }: Props) => {
  const ivory = useIvory();
  const config = announcement.style_config || {};
  const bg = config.bg || "hsl(var(--card))";
  const text = config.text || "hsl(var(--card-foreground))";
  // A student or parent has a fixed bottom bar on a phone (and the assistant button above it): the strip sits above
  // that bar, under the assistant button, and leaves room for it on the right. From md it is the bottom edge again.
  const { role } = useAuth();
  const aboveBar = ivory && (role === "student" || role === "family");

  return (
    <motion.div
      role="region"
      aria-label="Announcement"
      className={
        aboveBar
          ? // The bar publishes its real height (safe area included; the early band's bar is taller): sit just above it.
            "fixed inset-x-0 bottom-[var(--hec-bottom-bar,4.5rem)] z-40 border-t border-hec-line pr-16 shadow-hec-2 md:bottom-0 md:z-[150] md:pb-[env(safe-area-inset-bottom)] md:pr-0"
          : ivory
          ? "fixed bottom-0 left-0 right-0 z-[150] border-t border-hec-line pb-[env(safe-area-inset-bottom)] shadow-hec-2"
          : "fixed bottom-0 left-0 right-0 z-[150] border-t shadow-lg"
      }
      style={{ background: bg, color: text }}
      initial={ivory ? { y: 8, opacity: 0 } : { y: 80 }}
      animate={ivory ? { y: 0, opacity: 1 } : { y: 0 }}
      exit={ivory ? { y: 8, opacity: 0 } : { y: 80 }}
      transition={ivory ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] } : { type: "spring", stiffness: 300, damping: 30 }}
    >
      <div className={ivory ? "container mx-auto flex items-center gap-4 px-4 py-2" : "container mx-auto px-4 py-3 flex items-center gap-4"}>
        {announcement.image_url && (
          <img
            src={announcement.image_url}
            alt=""
            className={ivory ? "h-8 w-8 shrink-0 rounded-hec-sm object-cover" : "h-8 w-8 rounded object-cover shrink-0"}
            loading="eager"
          />
        )}
        <div className="flex-1 min-w-0">
          <div
            className={ivory ? "break-words text-hec-small font-medium" : "text-sm font-medium truncate"}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(announcement.body || announcement.title) }}
          />
        </div>
        {announcement.is_dismissible && onDismiss && (
          <button
            onClick={onDismiss}
            aria-label={ivory ? "Dismiss announcement" : undefined}
            className={
              ivory
                ? "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-full transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                : "shrink-0 p-1 rounded-full hover:bg-muted transition-colors"
            }
          >
            <X className={ivory ? "h-5 w-5" : "h-4 w-4"} />
          </button>
        )}
      </div>
    </motion.div>
  );
};
