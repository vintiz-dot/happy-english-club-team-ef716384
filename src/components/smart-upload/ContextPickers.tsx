import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ErrorState, Section } from "@/components/aurelia";
import type { ClassOption } from "./types";

interface ContextPickersProps {
  classId: string;
  setClassId: (id: string) => void;
  classesLoading: boolean;
  classesFailed?: boolean;
  onRetryClasses?: () => void;
  classes: ClassOption[];
  /** Why the class is already chosen (a lesson link, the lesson on now, ...); null when the teacher chose it. */
  classHint?: string | null;
  /** A link that could not be used, said above the picker (the page's note). */
  notice?: ReactNode;
}

/**
 * Step 1: the class (presentational: the page owns the state). The child is chosen in step 2 by
 * tapping their tile, which takes the photo too (owner, 1 Dec 2026: picking a child and then being
 * asked for the name again).
 */
export function ContextPickers({
  classId, setClassId, classesLoading, classesFailed, onRetryClasses, classes,
  classHint = null, notice = null,
}: ContextPickersProps) {
  return (
    <Section
      as="h2"
      size="md"
      divided={false}
      title="1. The class"
      description="Every photo you add below is filed under this class."
    >
      {notice ? <div className="mb-4">{notice}</div> : null}
      {classesFailed ? (
        <ErrorState
          title="Your classes could not be loaded"
          body="Nothing was changed. This is not the same as having no classes."
          onRetry={onRetryClasses}
        />
      ) : (
        <div className="max-w-md min-w-0 space-y-2">
          <Label htmlFor="smart-upload-class">Class</Label>
          <Select
            value={classId}
            onValueChange={setClassId}
            disabled={classesLoading || classes.length === 0}
          >
            <SelectTrigger id="smart-upload-class" aria-describedby={classHint ? "smart-upload-class-hint" : undefined}>
              <SelectValue placeholder={classesLoading ? "Loading your classes" : "Select a class"} />
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {classHint ? (
            <p id="smart-upload-class-hint" className="text-hec-small text-hec-ink-soft">
              {classHint} Change it if the photos are from another class.
            </p>
          ) : null}
          {/* An empty picker can be legitimate (not assigned to any class), and an unexplained
              dead dropdown reads as a broken page. */}
          {!classesLoading && classes.length === 0 && (
            <p className="text-hec-small text-hec-ink-soft">
              You are not assigned to any classes at the moment, so there is nothing to
              upload against. Ask an admin to put you on a class.
            </p>
          )}
        </div>
      )}
    </Section>
  );
}
