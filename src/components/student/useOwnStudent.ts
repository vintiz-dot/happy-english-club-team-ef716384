import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/** The child whose own sign-in this is (students.linked_user_id); null for a login that is nobody's own. */
export function useOwnStudent(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["own-student", user?.id],
    enabled: enabled && !!user?.id,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("id, full_name").eq("linked_user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}
