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

interface ClassSelectorProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * The class filter on the Assignments tabs. The same reads as before; a failed
 * read is now said in words (with Retry) instead of offering only "All classes".
 */
export function ClassSelector({ value, onChange }: ClassSelectorProps) {
  const { data: classes = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-classes"],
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

      let classIds: string[] = [];

      if (teacher) {
        const { data: sessions, error } = await supabase
          .from("sessions")
          .select("class_id")
          .eq("teacher_id", teacher.id);
        if (error) throw error;

        classIds = [...new Set(sessions?.map(s => s.class_id) || [])];
      } else {
        // Try TA
        const { data: ta, error: taError } = await supabase
          .from("teaching_assistants")
          .select("id")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (taError) throw taError;

        if (!ta) return [];

        const { data: spData, error } = await supabase
          .from("session_participants")
          .select("sessions!inner(class_id)")
          .eq("teaching_assistant_id", ta.id)
          .eq("participant_type", "teaching_assistant");
        if (error) throw error;

        classIds = [...new Set((spData || []).map((sp: any) => sp.sessions?.class_id).filter(Boolean))] as string[];
      }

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

  if (isLoading) {
    return <SkeletonText lines={2} label="Loading your classes" />;
  }

  return (
    <div className="space-y-2">
      {/* "Show", so it is not taken for the set-homework form's own Class field below it (R1). */}
      <Label htmlFor="class-select" className="text-hec-small font-medium text-hec-ink">Show class</Label>
      <Select value={value} onValueChange={onChange}>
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
