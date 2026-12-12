import { useQuery } from "@tanstack/react-query";
import { CircleAlert, RotateCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { SkeletonText } from "@/components/aurelia";
import { cn } from "@/lib/utils";

interface ClassSelectorProps {
  value: string;
  onChange: (value: string) => void;
  /** Width and placement from the page (the filter bar on the Grade tab). */
  className?: string;
  /**
   * The list below already says the same failure with its own Try again (both start from the same `teachers`
   * read): this selector then says nothing of its own, so one failure has one message and one button (R2 N4).
   */
  hideError?: boolean;
}

/** The query key of the class list below; the grading list's Retry refreshes it too. */
export const ASSIGNMENT_CLASSES_KEY = ["teacher-classes"] as const;

/**
 * The classes on the Assignments page's class filter: the same query (key and reads) the selector has always
 * made, exported so the page can check a class from a link against it without a second request.
 */
export function useAssignmentClasses() {
  return useQuery({
    queryKey: ASSIGNMENT_CLASSES_KEY,
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return [];

      // Try teacher first
      const { data: teacher, error: teacherError } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", session.user.id)
        .maybeSingle();
      // A failed read is a failure, not "no classes" (R2 ruling M4).
      if (teacherError) throw teacherError;

      const classIdSet = new Set<string>();

      if (teacher) {
        const { data: sessions, error } = await supabase
          .from("sessions")
          .select("class_id")
          .eq("teacher_id", teacher.id);
        if (error) throw error;

        for (const s of sessions || []) {
          if (s.class_id) classIdSet.add(s.class_id);
        }
      }

      // Also check TA assignments (even if this user also has a teachers row).
      const { data: ta, error: taError } = await supabase
        .from("teaching_assistants")
        .select("id")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (taError) throw taError;

      if (ta) {
        const { data: spData, error } = await supabase
          .from("session_participants")
          .select("sessions!inner(class_id)")
          .eq("teaching_assistant_id", ta.id)
          .eq("participant_type", "teaching_assistant");
        if (error) throw error;

        for (const sp of spData || []) {
          const cid = (sp as any).sessions?.class_id;
          if (cid) classIdSet.add(cid);
        }

        const { data: standing, error: standingError } = await (supabase as any)
          .from("class_teaching_assistants")
          .select("class_id")
          .eq("teaching_assistant_id", ta.id);
        if (standingError) throw standingError;

        for (const row of standing || []) {
          if (row.class_id) classIdSet.add(row.class_id);
        }
      }

      const classIds = [...classIdSet];

      if (classIds.length === 0) return [];

      const { data: classes, error } = await supabase
        .from("classes")
        .select("id, name")
        .in("id", classIds)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;

      return classes || [];
    },
  });
}

/**
 * The class filter on the Assignments tabs. The same reads as before; a failed
 * read is now said in words (with Retry) instead of offering only "All classes".
 */
export function ClassSelector({ value, onChange, className, hideError = false }: ClassSelectorProps) {
  const { data: classes = [], isLoading, isError: readFailed, refetch, isFetching } = useAssignmentClasses();
  const isError = readFailed && !hideError;

  if (isLoading) {
    return (
      <div className={className}>
        <SkeletonText lines={2} label="Loading your classes" />
      </div>
    );
  }

  // A class from a link that is not in the list (not this teacher's, or the list failed): the picker shows
  // "Every class" rather than an empty box; the page's note says why.
  const shownValue = value === "all" || classes.some((c) => c.id === value) ? value : "all";

  return (
    <div className={cn("space-y-2", className)}>
      {/* "Show", so it is not taken for the set-homework form's own Class field below it (R1). */}
      <Label htmlFor="class-select" className="text-hec-small font-medium text-hec-ink">Show class</Label>
      <Select value={shownValue} onValueChange={onChange}>
        <SelectTrigger
          id="class-select"
          className="w-full"
          aria-describedby={isError ? "class-select-error" : undefined}
        >
          <SelectValue placeholder="Choose a class" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Every class</SelectItem>
          {classes.map((cls) => (
            <SelectItem key={cls.id} value={cls.id}>
              {cls.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isError ? (
        // Icon and sentence on one row, the button under them (R2 N4: it broke into three lines before).
        <div id="class-select-error" role="alert" className="flex flex-col items-start gap-1 text-hec-caption text-hec-danger">
          <span className="flex items-start gap-2">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">Your classes could not be loaded, so only "Every class" is offered.</span>
          </span>
          <Button type="button" variant="quiet" size="sm" className="min-h-hec-target" onClick={() => void refetch()} disabled={isFetching}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            {isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
