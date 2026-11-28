import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface RowMenuItem {
  /** What the item does, verb first ("Mark inactive", "Rename"). Ends with "..." when it opens a dialog. */
  label: string;
  onSelect: () => void;
  /** Ends, removes or hides something: written in the danger colour. */
  destructive?: boolean;
  disabled?: boolean;
}

interface RowMoreMenuProps {
  /** The row's name, for the button's accessible name: "More actions for Lan Nguyen". */
  name: string;
  items: RowMenuItem[];
  /** The whole menu is unavailable (the rows are being replaced, or this row is saving). */
  disabled?: boolean;
}

/**
 * The one "More" menu of the people and class directories (Aurelia ADM r2,
 * ruling 5): the row's name is its link, at most one secondary action is
 * visible, and everything else is here. Each item opens its own dialog,
 * which is controlled by the list (so the dialog keeps the row it was opened
 * for). The menu is non-modal so the dialog it opens gets the focus cleanly.
 */
export function RowMoreMenu({ name, items, disabled = false }: RowMoreMenuProps) {
  if (items.length === 0) return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="quiet" size="icon" disabled={disabled} aria-label={`More actions for ${name}`}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[12rem]">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            disabled={item.disabled}
            onSelect={() => item.onSelect()}
            className={cn(item.destructive && "text-hec-danger focus:text-hec-danger data-[highlighted]:text-hec-danger")}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
