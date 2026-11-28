/**
 * Admin home > Points administration: the two tools that change saved
 * standings or delete point history, out of the home's main flow, at the
 * very bottom and closed until asked for. Each tool keeps its own confirm.
 */
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS, Section } from "@/components/aurelia";
import { Disclosure } from "@/components/fx";
import { LeaderboardResetControl } from "@/components/admin/LeaderboardResetControl";
import { PointsResetControl } from "@/components/admin/PointsResetControl";

export function PointsAdministration() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <Section
      title="Points administration"
      description="Save a month's final standings, or reset points for corrections. Resetting deletes point history and cannot be undone."
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
          FOCUS,
        )}
      >
        {open ? "Hide the points tools" : "Show the points tools"}
        <ChevronDown
          aria-hidden
          className={cn("h-4 w-4 transition-transform duration-hec-tab ease-hec motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>
      <Disclosure id={panelId} open={open}>
        <div className="grid gap-10 px-1 pb-1 pt-8 lg:grid-cols-2 lg:gap-12">
          <LeaderboardResetControl />
          <div className="border-t border-hec-line pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
            <PointsResetControl />
          </div>
        </div>
      </Disclosure>
    </Section>
  );
}
