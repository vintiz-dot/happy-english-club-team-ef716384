import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Check, ChevronsUpDown, XCircle } from "lucide-react";
import type { StudentOption } from "./types";

/**
 * Searchable student picker for the review queue. A plain <Select> is
 * unusable at 200+ students and was previously fed an empty list; this
 * combobox filters by name as you type and always reflects the full roster.
 */
export function AssignStudentCombobox({
  students, value, onChange,
}: {
  students: StudentOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = students.find((s) => s.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={selected ? `Assigned student: ${selected.full_name}` : "Assign student"}
          className="h-auto w-full justify-between py-2 font-normal"
        >
          <span className={cn("min-w-0 flex-1 whitespace-normal break-words text-left", selected ? "text-hec-ink" : "text-hec-ink-faint")}>
            {/* A child is on the work but the names are still loading: never "Assign" (it reads as unfiled). */}
            {selected ? selected.full_name : value ? (students.length ? "A child who is not in this list" : "Loading the child's name...") : "Assign student…"}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-hec-ink-soft" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start" aria-label="Choose the student">
        <Command>
          <CommandInput placeholder="Search students…" className="h-11 text-hec-body" />
          <CommandList>
            <CommandEmpty>
              {students.length === 0 ? "Loading roster…" : "No student found."}
            </CommandEmpty>
            <CommandGroup>
              {students.map((s) => (
                <CommandItem
                  key={s.id}
                  value={s.full_name}
                  onSelect={() => { onChange(s.id); setOpen(false); }}
                  className="min-h-hec-target text-hec-body"
                >
                  <Check className={cn("mr-2 h-4 w-4 shrink-0", value === s.id ? "opacity-100" : "opacity-0")} />
                  {s.full_name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Multi-select roster picker for building a team. */
export function TeamPicker({
  students, value, onChange, disabled,
}: {
  students: StudentOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  const label =
    value.length === 0 ? "Pick team members…" : `${value.length} student${value.length === 1 ? "" : "s"} selected`;
  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" disabled={disabled} aria-label={`Team members: ${label}`} className="w-full justify-between font-normal">
            <span className={cn("min-w-0 whitespace-normal text-left", value.length === 0 ? "text-hec-ink-faint" : "text-hec-ink")}>{label}</span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-hec-ink-soft" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start" aria-label="Choose the team members">
          <Command>
            <CommandInput placeholder="Search students…" className="h-11 text-hec-body" />
            <CommandList>
              <CommandEmpty>{students.length === 0 ? "Select a class first" : "No student found."}</CommandEmpty>
              <CommandGroup>
                {students.map((s) => (
                  <CommandItem key={s.id} value={s.full_name} onSelect={() => toggle(s.id)} className="min-h-hec-target text-hec-body">
                    <Check className={cn("mr-2 h-4 w-4 shrink-0", value.includes(s.id) ? "opacity-100" : "opacity-0")} />
                    {s.full_name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((id) => {
            const s = students.find((x) => x.id === id);
            return (
              <Badge key={id} variant="secondary" className="gap-1 whitespace-normal py-0 pr-0 font-normal text-hec-ink">
                {s?.full_name || "…"}
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  aria-label={`Remove ${s?.full_name || "student"}`}
                  className="inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-full text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:text-hec-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                >
                  <XCircle className="h-4 w-4" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}
