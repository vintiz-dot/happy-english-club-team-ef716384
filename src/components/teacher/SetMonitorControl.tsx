import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Shield, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SkeletonText } from "@/components/aurelia";
import { toast } from "sonner";

interface SetMonitorDialogProps {
  classId: string;
  roster: Array<{ id: string; full_name: string }>;
}

export function SetMonitorControl({ classId, roster }: SetMonitorDialogProps) {
  const queryClient = useQueryClient();
  const [selectedStudent, setSelectedStudent] = useState<string>("");

  const { data: currentMonitor, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["class-monitor", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("class_monitors")
        .select("id, student_id, students:student_id(full_name)")
        .eq("class_id", classId)
        .maybeSingle();
      // Round 2: a failed read is a failure, not "no monitor" (which would offer an insert
      // the table then refuses). Same request as before.
      if (error) throw error;
      return data;
    },
  });

  const assignMutation = useMutation({
    mutationFn: async (studentId: string) => {
      // Upsert - replace existing monitor
      if (currentMonitor) {
        const { error } = await supabase
          .from("class_monitors")
          .update({ student_id: studentId, assigned_at: new Date().toISOString() })
          .eq("class_id", classId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("class_monitors")
          .insert({ class_id: classId, student_id: studentId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["class-monitor", classId] });
      toast.success("Class monitor assigned!");
      setSelectedStudent("");
    },
    onError: () => toast.error("Failed to assign monitor"),
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("class_monitors")
        .delete()
        .eq("class_id", classId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["class-monitor", classId] });
      toast.success("Monitor removed");
    },
    onError: () => toast.error("Failed to remove monitor"),
  });

  const monitorName = (currentMonitor as any)?.students?.full_name;

  // Presentation only: the reads and the two writes above are as they were.
  return (
    <div className="flex flex-col gap-3 rounded-hec-lg border border-hec-line bg-hec-sunken p-4">
      <div className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
        <Shield className="h-4 w-4 text-hec-brass" aria-hidden="true" />
        <span>Class monitor</span>
      </div>

      {isLoading ? (
        <SkeletonText lines={1} label="Loading the class monitor" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink">
          <span className="min-w-0">The class monitor could not be loaded. Nothing was changed.</span>
          <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      ) : currentMonitor ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 whitespace-normal break-words text-hec-body font-semibold text-hec-ink">
            {monitorName || "Name not available"}
            <span className="ml-2 text-hec-small font-normal text-hec-ink-soft">is the monitor</span>
          </p>
          <Button
            variant="outline"
            size="sm"
            className="min-h-hec-target"
            onClick={() => removeMutation.mutate()}
            disabled={removeMutation.isPending}
          >
            <X className="mr-1 h-4 w-4" aria-hidden="true" />
            {removeMutation.isPending ? "Removing..." : "Remove monitor"}
          </Button>
        </div>
      ) : (
        <p className="text-hec-small text-hec-ink-soft">No monitor assigned yet.</p>
      )}

      {/* The picker waits for the monitor read: which write to use depends on its answer. */}
      {isLoading || isError ? null : (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor={`monitor-pick-${classId}`} className="mb-1 block text-hec-small font-medium text-hec-ink">
            {currentMonitor ? "Choose a different monitor" : "Choose a monitor"}
          </label>
          <Select value={selectedStudent} onValueChange={setSelectedStudent}>
            <SelectTrigger id={`monitor-pick-${classId}`} className="min-h-hec-target text-hec-small" aria-label="Class monitor">
              <SelectValue placeholder="Select a child" />
            </SelectTrigger>
            <SelectContent>
              {roster.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {/* Outline: the page's one filled primary is "Give points". */}
        <Button
          size="sm"
          variant="outline"
          className="min-h-hec-target"
          disabled={!selectedStudent || assignMutation.isPending}
          onClick={() => selectedStudent && assignMutation.mutate(selectedStudent)}
        >
          {assignMutation.isPending ? "Saving..." : "Make monitor"}
        </Button>
      </div>
      )}
    </div>
  );
}
