import { useEffect, useRef, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { ChangePassword } from "@/components/auth/ChangePassword";
import { Ban, KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sparkles, Sun, UserRound, Volume2, VolumeX, Wind } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useThemeChoice } from "@/components/theme/IvoryScope";
import type { ThemeChoice } from "@/lib/ivoryScope";
import { setMotionLevel, useMotionLevel, useMotionLocked, type MotionLevel } from "@/components/fx/motion";
import { soundManager } from "@/lib/soundManager";
import { VoiceMenuSection } from "@/components/voiceAward/VoiceMenuSection";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const CHOICES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

const MOTION_CHOICES: { value: MotionLevel; label: string; icon: typeof Sun }[] = [
  { value: "full", label: "Full", icon: Sparkles },
  { value: "calm", label: "Calm", icon: Wind },
  { value: "off", label: "Off", icon: Ban },
];

/**
 * The account menu of the Ivory shell: who is signed in, the appearance
 * choice (System / Light / Dark, remembered for this person on this device)
 * and Sign out. Rendered only on migrated screens, where dark mode exists.
 */
export function UserMenu({
  name,
  role,
  avatarUrl,
  onSignOut,
}: {
  name: string;
  role: string | null;
  avatarUrl: string | null;
  onSignOut: () => void;
}) {
  const navigate = useNavigate();
  const [choice, setChoice] = useThemeChoice();
  // Motion level (DESIGN_SYSTEM s.9b): what is in force, and whether the device itself asked for none.
  const motion = useMotionLevel();
  const motionLocked = useMotionLocked();
  // Sound on or off for this device: the same stored setting the speaker button on the young homes writes.
  const soundOn = useSyncExternalStore(soundManager.subscribe, () => soundManager.isEnabled(), () => false);

  // Change password (round 2): one way in, here, labelled; it used to be a large button in the header of every
  // page. The dialog and its call are ChangePassword's own (auth package), mounted outside the menu so closing the
  // menu does not close it. Its own trigger is hidden; the menu item presses it once the menu has closed, and when
  // the dialog closes and hands focus back to that hidden trigger, focus goes on to this menu's button.
  const accountButton = useRef<HTMLButtonElement>(null);
  const passwordSlot = useRef<HTMLSpanElement>(null);
  const openPassword = useRef(false);
  // Voice points' set-up dialog lives at the app root (the provider owns it), so the menu closing cannot unmount it.
  const { openSetup } = useVoiceAward();
  const openVoice = useRef(false);
  useEffect(() => {
    passwordSlot.current?.querySelector("button")?.setAttribute("tabindex", "-1");
  }, []);
  return (
    <>
    <span
      ref={passwordSlot}
      className="sr-only"
      aria-hidden="true"
      onFocusCapture={() => accountButton.current?.focus()}
    >
      <ChangePassword />
    </span>
    {/* modal={false}: the page behind stays in the accessibility tree (no aria-hidden over focusable content). */}
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        ref={accountButton}
        aria-label={name ? `Account menu, signed in as ${name}` : "Account menu"}
        className={`inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-full text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken ${FOCUS}`}
      >
        {/* Initials are decoration here; the label above says who it is. */}
        <Avatar aria-hidden="true" className="h-8 w-8 border border-hec-line">
          <AvatarImage src={avatarUrl || undefined} alt="" />
          {/* An icon, not initials: visible letters that are not in the button's label fail
              WCAG 2.5.3 (label in name). The name is in the label and in the menu. */}
          <AvatarFallback className="bg-hec-sunken text-hec-ink">
            <UserRound className="h-4 w-4" />
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        // A phone is shorter than the menu with Voice points in it: it scrolls inside the screen (8 px clear of the
        // edges), so Change password and Sign out stay reachable.
        collisionPadding={8}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain"
        onCloseAutoFocus={(e) => {
          if (openVoice.current) {
            // Opening the voice set-up: it takes focus; it hands it back to the account button when it closes.
            openVoice.current = false;
            e.preventDefault();
            openSetup();
            return;
          }
          if (!openPassword.current) return;
          // Opening the password dialog: let it take focus instead of the menu's button.
          openPassword.current = false;
          e.preventDefault();
          passwordSlot.current?.querySelector("button")?.click();
        }}
      >
        {name && (
          <>
            <DropdownMenuLabel className="flex flex-col gap-1 px-3 py-2 font-normal">
              <span className="whitespace-normal break-words text-hec-body font-medium text-hec-ink">{name}</span>
              {role && <span className="text-hec-caption capitalize text-hec-ink-soft">{role}</span>}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuLabel id="hec-appearance" className="px-3 pb-1 pt-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
          Appearance
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-labelledby="hec-appearance"
          value={choice}
          onValueChange={(v) => setChoice(v as ThemeChoice)}
        >
          {CHOICES.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}>
              <Icon className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel id="hec-motion" className="px-3 pb-1 pt-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
          Motion
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-labelledby="hec-motion"
          value={motion}
          onValueChange={(v) => setMotionLevel(v as MotionLevel)}
        >
          {MOTION_CHOICES.map(({ value, label, icon: Icon }) => (
            // A device that asks for reduced motion cannot be moved upward: only Off is offered then.
            <DropdownMenuRadioItem key={value} value={value} disabled={motionLocked && value !== "off"} onSelect={(e) => e.preventDefault()}>
              <Icon className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {motionLocked && (
          <p className="px-3 pb-2 text-hec-caption text-hec-ink-soft">This device asks for reduced motion.</p>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel id="hec-sound" className="px-3 pb-1 pt-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
          Sound
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-labelledby="hec-sound"
          value={soundOn ? "on" : "off"}
          onValueChange={(v) => {
            if (v === "on") {
              soundManager.enable();
              soundManager.play("click");
            } else {
              soundManager.disable();
            }
          }}
        >
          <DropdownMenuRadioItem value="on" onSelect={(e) => e.preventDefault()}>
            <Volume2 className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            On
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="off" onSelect={(e) => e.preventDefault()}>
            <VolumeX className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            Off
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        {/* Voice points (staff only: renders nothing for anyone else; ends with its own separator). */}
        <VoiceMenuSection onSetUp={() => { openVoice.current = true; }} />
        {/* An admin's profile, passkeys and devices, and the school's bank details (Admin > Account). */}
        {role === "admin" && (
          <DropdownMenuItem onSelect={() => navigate("/admin?tab=account")}>
            <ShieldCheck className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            Account &amp; security
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => { openPassword.current = true; }}>
          <KeyRound className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          Change password
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </>
  );
}
