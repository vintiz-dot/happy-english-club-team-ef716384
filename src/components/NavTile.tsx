/**
 * A place's icon as a small coloured tile: a white glyph on one steady colour (the look of January 2027,
 * docs/DESIGN_SYSTEM.md s.0). The colour belongs to the place, so a person finds "Homework" by its orange before they
 * read it, in the rail, the menus and the staff sidebar alike. Decorative: the label beside it says the name.
 *
 * Tones are keyed by the icon's name in src/components/navIcons.ts (staff, family) or the student item's id, never by
 * a label. A place without one takes the default blue. The colours are in src/index.css (.hec-tile).
 */
import type { ElementType } from "react";
import { cn } from "@/lib/utils";

export type TileTone = "blue" | "indigo" | "purple" | "pink" | "red" | "orange" | "gold" | "green" | "teal" | "sky" | "slate";

const TONES: Record<string, TileTone> = {
  // staff and family: icon names
  Home: "blue", CalendarDays: "red", ListTodo: "green", BookOpenCheck: "orange", ClipboardList: "purple", NotebookPen: "gold",
  FileAudio: "pink", FileBarChart2: "indigo", TrendingUp: "green", Images: "pink", Film: "pink", ScanText: "sky", Sparkles: "purple",
  FolderOpen: "sky", BookOpen: "orange", Languages: "teal", Mic: "pink", Trophy: "gold", PiggyBank: "green", Wallet: "green",
  UsersRound: "blue", UserCog: "indigo", UserPlus: "sky", UserCheck: "teal", Building2: "indigo", School: "orange", Receipt: "teal",
  Megaphone: "red", Tv: "indigo", Settings2: "slate", Wrench: "slate", HardDrive: "slate", Plug: "slate", History: "slate", Gauge: "slate",
  Bot: "purple", AudioLines: "pink", Scale: "indigo", Video: "red", ShieldCheck: "teal", MessagesSquare: "sky", Sprout: "green",
  Inbox: "sky", Printer: "slate", Gamepad2: "purple", LayoutGrid: "blue",
  // the student's own items: ids (src/lib/navSections.ts STUDENT_NAV)
  dashboard: "blue", homework: "orange", lessons: "purple", "class-reports": "purple", record: "red", schedule: "red", reports: "indigo",
  journal: "gold", tuition: "green", achievements: "gold", resources: "sky", vocabulary: "purple", mywork: "pink", "class-gallery": "pink",
  videos: "indigo", "picture-reader": "teal", defend: "indigo", me: "teal", grownups: "slate", journey: "green", games: "pink",
};

export const tileTone = (key: string): TileTone => TONES[key] ?? "blue";

export function NavTile({
  icon: Icon,
  tone,
  size = "md",
  className,
}: {
  icon: ElementType;
  /** an icon name or a student item id (see TONES) */
  tone: string;
  /** "sm" 26 px (the staff sidebar), "md" 32 px (menus and sheets) */
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-tone={tileTone(tone)}
      className={cn("hec-tile", size === "sm" ? "h-[26px] w-[26px] rounded-[7px]" : "h-8 w-8 rounded-[9px]", className)}
    >
      <Icon className={size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]"} strokeWidth={2.25} />
    </span>
  );
}
