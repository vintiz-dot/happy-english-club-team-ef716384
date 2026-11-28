import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { GraduationCap } from "lucide-react";

interface SessionTASelectorProps {
  selectedTAIds: string[];
  onChange: (ids: string[]) => void;
}

export function SessionTASelector({ selectedTAIds, onChange }: SessionTASelectorProps) {
  const { data: assistants = [] } = useQuery({
    queryKey: ["teaching-assistants-active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teaching_assistants")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data || [];
    },
  });

  if (assistants.length === 0) return null;

  const toggleTA = (id: string) => {
    if (selectedTAIds.includes(id)) {
      onChange(selectedTAIds.filter(i => i !== id));
    } else {
      onChange([...selectedTAIds, id]);
    }
  };

  return (
    <div className="space-y-2">
      <Label className="flex items-center gap-1.5 text-hec-small font-medium text-hec-ink">
        <GraduationCap className="h-4 w-4" />
        Teaching Assistants
      </Label>
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-hec-md border border-hec-line-strong p-2">
        {assistants.map((ta) => (
          <label key={ta.id} className="flex min-h-hec-target cursor-pointer items-center gap-3 rounded-hec-sm px-2 hover:bg-hec-sunken">
            <Checkbox
              checked={selectedTAIds.includes(ta.id)}
              onCheckedChange={() => toggleTA(ta.id)}
            />
            <span className="min-w-0 whitespace-normal break-words text-hec-small text-hec-ink">{ta.full_name}</span>
          </label>
        ))}
      </div>
      {selectedTAIds.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedTAIds.map(id => {
            const ta = assistants.find(a => a.id === id);
            return ta ? (
              <Badge key={id} variant="secondary" className="whitespace-normal break-words text-hec-caption">
                {ta.full_name}
              </Badge>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}
