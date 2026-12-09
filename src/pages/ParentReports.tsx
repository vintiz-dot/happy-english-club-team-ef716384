/**
 * Public: a parent opens the button of a Zalo message (/r/<token>) and reads their child's lesson reports
 * (owner, 9 Dec 2026). No sign-in: the secret link is the key. The rows are the ones the family reads signed in
 * (lesson_reports_by_parent_link: the class part and THIS child's part, cleaned the same way), drawn by the same
 * LessonReports list. A wrong or renewed link says so; nothing else is shown.
 *
 * Above the reports, "Get an alert for each new report" (ParentAlerts; owner, 9 Dec 2026: free phone alerts instead
 * of paid Zalo messages). The school sends this link once (Admin > Fix it > Parent report pages).
 *
 * The page's style is ParentVideos': the family home's calm reading frame, English with the Vietnamese beneath.
 */
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Link2Off } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ErrorState, Page, SkeletonCard, Surface } from "@/components/aurelia";
import { EYEBROW, NAME } from "@/components/aurelia/shared";
import { LessonReports } from "@/components/student/LessonReports";
import { ParentAlerts } from "@/components/parent/ParentAlerts";
import { cn } from "@/lib/utils";

const TOKEN = /^[0-9a-f]{32}$/;

function Bi({ en, vi, viClassName }: { en: string; vi: string; viClassName?: string }) {
  return (
    <>
      <span className="block">{en}</span>
      <span lang="vi" className={cn("block text-hec-ink-soft", viClassName)}>{vi}</span>
    </>
  );
}

export default function ParentReports() {
  const { token = "" } = useParams();
  const wellFormed = TOKEN.test(token);
  const child = useQuery({
    queryKey: ["parent-link-child", token],
    enabled: wellFormed,
    retry: false,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      // Not in the generated types yet (20261209200000).
      const rpc = (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> }).rpc
        .bind(supabase);
      const { data, error } = await rpc("parent_link_child", { p_token: token });
      if (error) throw error;
      return (data ?? null) as { name: string } | null;
    },
  });
  const badLink = !wellFormed || (child.isSuccess && !child.data);
  const name = child.data?.name?.trim();

  return (
    <div className="min-h-screen bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading">
        <header className="space-y-2 text-center">
          <p className={EYEBROW}>Happy English Club</p>
          <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink")}>
            {name ? (
              <Bi en={`${name}'s class reports`} vi={`Báo cáo buổi học của ${name}`} viClassName="font-display text-hec-h3" />
            ) : (
              <Bi en="Class reports" vi="Báo cáo buổi học" viClassName="font-display text-hec-h3" />
            )}
          </h1>
          <p className="text-hec-body text-hec-ink-soft">
            <Bi en="What the class did and how your child got on. Each report was checked by a teacher."
              vi="Lớp đã học gì và con học thế nào. Mỗi báo cáo đều do giáo viên kiểm tra." viClassName="text-hec-small" />
          </p>
        </header>

        {child.isLoading && wellFormed && <SkeletonCard lines={3} label="Loading" />}

        {badLink && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                <Bi en="This link does not work" vi="Đường dẫn này không còn dùng được" viClassName="font-sans text-hec-small" />
              </h2>
              <p className="text-hec-body text-hec-ink-soft">
                <Bi en="Please ask the school for a new one, or open the newest Zalo message from the school."
                  vi="Phụ huynh vui lòng xin trường đường dẫn mới, hoặc mở tin Zalo mới nhất của trường." viClassName="text-hec-small" />
              </p>
            </div>
          </Surface>
        )}

        {child.isError && (
          <ErrorState
            as="h2"
            title={<Bi en="The reports could not be opened" vi="Chưa mở được báo cáo" viClassName="text-hec-small" />}
            body={<Bi en="Check the internet connection and try again." vi="Vui lòng kiểm tra mạng và thử lại." viClassName="text-hec-caption" />}
            onRetry={() => child.refetch()}
            retrying={child.isFetching}
            retryLabel="Try again · Thử lại"
            retryingLabel="Trying… · Đang thử…"
          />
        )}

        {name && <ParentAlerts token={token} />}

        {name && <LessonReports studentId={`link-${token}`} parentLinkToken={token} audience="family" />}
      </Page>
    </div>
  );
}
