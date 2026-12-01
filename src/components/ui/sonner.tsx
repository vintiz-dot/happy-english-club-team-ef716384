import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * The app's toasts (sonner), on the Aurelia surface (C4 STU, R6/R7: they were `glass-premium shadow-2xl`, a blurred
 * glass slab with its own slide that no other surface in the app uses). Now the raised paper of every card: the
 * line, the radius and the shadow tokens, ink and ink-soft for the words, sans at the small size. The tokens resolve
 * on every route (the Ivory scope is on <html> everywhere, src/lib/ivoryScope.ts). Motion: sonner's own entrance only
 * (it stops under the device's reduced-motion request), and none at all when the person's motion setting is Off
 * (`data-hec-motion="off"` on <html>). Action and cancel buttons are 44 px targets with the focus ring.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      // Clear of the classroom-tools tab (44 px at the right edge) and the sheets' footers (R9/R10-TEACHER: a toast sat on
      // Try again and on the tab). On a phone sonner spans the width at its own 16 px; the bottom gap still lifts it.
      offset={{ right: 64, bottom: 24 }}
      mobileOffset={{ bottom: 72 }}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-hec-lg group-[.toaster]:border group-[.toaster]:border-hec-line group-[.toaster]:bg-hec-raised group-[.toaster]:font-sans group-[.toaster]:text-hec-small group-[.toaster]:text-hec-ink group-[.toaster]:shadow-hec-3 [[data-hec-motion=off]_&]:!transition-none",
          description: "group-[.toast]:text-hec-ink-soft",
          actionButton:
            "group-[.toast]:!h-auto group-[.toast]:!min-h-hec-target group-[.toast]:!rounded-hec-md group-[.toast]:!bg-hec-action group-[.toast]:!px-3 group-[.toast]:!text-hec-small group-[.toast]:font-medium group-[.toast]:!text-hec-on-action group-[.toast]:focus-visible:outline group-[.toast]:focus-visible:outline-2 group-[.toast]:focus-visible:outline-offset-2 group-[.toast]:focus-visible:outline-hec-ring",
          cancelButton:
            "group-[.toast]:!h-auto group-[.toast]:!min-h-hec-target group-[.toast]:!rounded-hec-md group-[.toast]:!bg-hec-sunken group-[.toast]:!px-3 group-[.toast]:!text-hec-small group-[.toast]:!text-hec-ink group-[.toast]:focus-visible:outline group-[.toast]:focus-visible:outline-2 group-[.toast]:focus-visible:outline-offset-2 group-[.toast]:focus-visible:outline-hec-ring",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
