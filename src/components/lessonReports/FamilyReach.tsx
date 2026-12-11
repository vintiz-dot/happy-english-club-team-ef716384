/**
 * Approve and share: how many families of the class can read the report in the app (UX audit, 12 Dec 2026).
 * "Approve and share with families" puts the report on each child's report page, and a family sees it there only once
 * the school has sent that page and the family has opened it (3 children of 59 on 11 Dec 2026). The line says how many
 * have, and its link opens Admin > Fix it > Parent report pages on this class, where the owner sends the rest their page
 * on Zalo, one family at a time (ParentLinks, `?links=<class id>`).
 *
 * Admin only: `parent_links_overview` is the admin's list. For anyone else, while it loads, when it cannot be read, or
 * when the class has no child in it, nothing is drawn: the line is information, never a step before approving.
 * The link opens in a new tab, because the draft's edits live on this page until it is approved.
 */
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { classReach, reachWords, type ReachRow } from "@/lib/familyReach";
import { cn } from "@/lib/utils";

/** The address of Fix it's parent report pages, opened on one class. */
export const parentPagesHref = (classId: string) => `/admin?tab=fix-it&links=${encodeURIComponent(classId)}`;

export function FamilyReach({ classId }: { classId: string | null | undefined }) {
  const { role } = useAuth();
  const admin = role === "admin";
  const rows = useQuery({
    queryKey: ["lesson-report", "family-reach"],
    enabled: admin && !!classId,
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<ReachRow[]> => {
      const { data, error } = await (supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>)
        .call(supabase, "parent_links_overview");
      if (error) throw error;
      return Array.isArray(data) ? (data as ReachRow[]) : [];
    },
  });
  if (!admin || !classId || !rows.data) return null;
  const reach = classReach(rows.data, classId);
  if (!reach) return null;
  const { line, send } = reachWords(reach);
  return (
    <div className="space-y-2" data-family-reach={`${reach.opened}/${reach.families}`}>
      <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
        <Users aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="text-pretty">{line}</span>
      </p>
      {send ? (
        <a href={parentPagesHref(classId)} target="_blank" rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "ml-6 whitespace-normal text-left")}>
          {send}
          <ExternalLink aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : null}
    </div>
  );
}
