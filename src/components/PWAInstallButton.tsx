import { useEffect, useState, type CSSProperties } from "react";
import { Download } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";

interface PWAInstallButtonProps {
  className?: string;
  variant?: "ghost" | "outline" | "default" | "secondary" | "link";
  sidebarOpen?: boolean;
}

// The browser's own <install> control drew as a grey system box in the sidebar, the one element outside the palette
// (a mid-grey slab in dark). The parts the browser lets a page style take the theme's tokens (R7-TEACHER N5).
const INSTALL_THEME: CSSProperties = {
  backgroundColor: "hsl(var(--hec-surface))",
  color: "hsl(var(--hec-ink-soft))",
  border: "1px solid hsl(var(--hec-line))",
  borderRadius: "0.5rem",
  font: "inherit",
};

export function PWAInstallButton({ className, variant = "outline", sidebarOpen = true }: PWAInstallButtonProps) {
  const [supportsInstallElement, setSupportsInstallElement] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const ivory = useIvory();

  useEffect(() => {
    // 1. Check if running in standalone mode (already installed and opened)
    const checkStandalone = () => {
      const isStandaloneMode = 
        window.matchMedia("(display-mode: standalone)").matches || 
        (navigator as any).standalone === true;
      setIsInstalled(isStandaloneMode);
    };

    checkStandalone();

    // 2. Check support for declarative <install> element
    if ("HTMLInstallElement" in window) {
      setSupportsInstallElement(true);
    }

    // 3. Listen to beforeinstallprompt event for fallback triggering
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    // 4. Listen to appinstalled event to hide the prompt immediately
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    
    // Trigger prompt
    deferredPrompt.prompt();
    
    // Wait for response
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User response to install prompt: ${outcome}`);
    
    // Reset prompt variable
    setDeferredPrompt(null);
    setIsInstallable(false);
  };

  // If already installed and running standalone, do not render
  if (isInstalled) return null;

  // If the browser supports <install> element
  if (supportsInstallElement) {
    // In a bar (sidebarOpen false: the phone header) the browser's own install control keeps its natural size and is
    // centred on the bar's line; stretched to 100% of a box with no height it drew above the header (R5 reviews, shell).
    // C9 (R12-FAMILY, carried): its natural height was 36 px. Chrome keeps the control content-box with 8 px padding and
    // a 1 px border whatever the page says, so a 26 px content floor is a 44 px target (measured), not stretched.
    if (!sidebarOpen) {
      return (
        <div className={cn("inline-flex items-center justify-center", className)}>
          <install style={{ display: "inline-block", minHeight: "26px", ...INSTALL_THEME }} />
        </div>
      );
    }
    return (
      <div className={cn("inline-block", className)}>
        <install style={{ display: "block", width: "100%", height: "100%", minHeight: "44px", ...INSTALL_THEME }} />
      </div>
    );
  }

  // Fallback: If PWA is installable (beforeinstallprompt fired), show the custom button
  if (!isInstallable) return null;

  return (
    <Button
      onClick={handleInstallClick}
      variant={variant}
      className={
        ivory
          ? cn("gap-2", !sidebarOpen && "justify-center px-0", className)
          : cn(
              "gap-2 transition-all duration-200",
              !sidebarOpen && "justify-center p-2 min-w-10",
              className
            )
      }
      title="Install Happy English App"
      // Ivory: the collapsed sidebar shows the icon only, so the button needs a name of its own.
      aria-label={ivory && !sidebarOpen ? "Install App" : undefined}
    >
      {/* A still brass icon everywhere (Aurelia AUTH): no bounce, no blue, no raw palette even outside the scope. */}
      <Download aria-hidden="true" className="h-4 w-4 text-hec-brass" />
      {sidebarOpen && <span>Install App</span>}
    </Button>
  );
}
