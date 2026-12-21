/**
 * Public: a parent opens the button of a Zalo message (/r/<token>) and reads their child's lesson reports
 * (owner, 9 Dec 2026). No sign-in: the secret link is the key. The rows are the ones the family reads signed in
 * (lesson_reports_by_parent_link: the class part and THIS child's part, cleaned the same way), drawn by the same
 * LessonReports list. A wrong or renewed link says so; nothing else is shown.
 *
 * Owner, 10 Dec 2026: from this page a parent who has not signed up gets the child's account in very few taps, and the
 * phone stays signed in. So, top to bottom:
 *   - ParentWelcome: whose page it is and the child's month in plain numbers (parent_link_summary);
 *   - ParentSignup: "Open <child>'s HEC app" (one tap, a 4-digit PIN the first time and on a new phone). The report's
 *     Review quiz button starts the same tap and lands on the quiz;
 *   - the reports, with the lesson's class clips;
 *   - ParentZalo: "Get each report on Zalo" through the school's free Zalo Bot, when the school has it on (owner,
 *     10 Dec 2026);
 *   - ParentAlerts: "Get an alert for each new report" (owner, 9 Dec 2026: free phone alerts);
 *   - ParentFooter: thanks, how to reach the school, an invitation to pass on.
 * A phone already signed in to this child's family (parent_link_me) does not stop here: it goes straight to the
 * child's reports inside the app. Staff signed in on the device stay on this page and see what a parent sees, with a
 * note in place of the sign-up button.
 *
 * A database without 20261210170000 yet has no summary: the page falls back to the name alone (parent_link_child) and
 * shows no sign-up card, as before.
 */
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Link2Off } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ErrorState, Page, SkeletonCard, Surface } from "@/components/aurelia";
import { LessonReports } from "@/components/student/LessonReports";
import { ParentAlerts } from "@/components/parent/ParentAlerts";
import { ParentZalo } from "@/components/parent/ParentZalo";
import { ParentBi } from "@/components/parent/ParentBi";
import { ParentFooter } from "@/components/parent/ParentFooter";
import { ParentSignup, type SignupRequest } from "@/components/parent/ParentSignup";
import { ParentWelcome } from "@/components/parent/ParentWelcome";
import { ParentLinkLeaderboards } from "@/components/parent/ReportLeaderboards";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { rememberLink, reportsPath, toParentSummary, type ParentSummary } from "@/lib/parentSignup";

const TOKEN = /^[0-9a-f]{32}$/;

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
// Not in the generated types yet (20261209200000, 20261210170000).
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc.call(supabase, fn, args);

interface LinkChild { name: string; summary: ParentSummary | null; signup: "off" | "link" | "pin" }

async function readChild(token: string): Promise<LinkChild | null> {
  const s = await rpc("parent_link_summary", { p_token: token });
  if (!s.error) {
    const summary = toParentSummary(s.data);
    if (!summary) return null;
    const mode = (s.data as { signup?: unknown } | null)?.signup;
    return { name: summary.name, summary, signup: mode === "pin" || mode === "link" ? mode : "off" };
  }
  // A database that has no summary yet, or a read that failed: the name alone, as before.
  const { data, error } = await rpc("parent_link_child", { p_token: token });
  if (error) throw error;
  const name = String((data as { name?: unknown } | null)?.name ?? "").trim();
  return name ? { name, summary: null, signup: "off" } : null;
}

export default function ParentReports() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { user, role, loading: authLoading } = useAuth();
  const { setStudentId } = useStudentProfile();
  const [request, setRequest] = useState<SignupRequest | null>(null);
  const wellFormed = TOKEN.test(token);
  const staff = role === "teacher" || role === "admin";

  const child = useQuery({
    queryKey: ["parent-link-child", token],
    enabled: wellFormed,
    retry: false,
    staleTime: 60 * 60 * 1000,
    queryFn: () => readChild(token),
  });

  // Signed in on this phone as this child's family: the app, not this page.
  const mayBeMine = wellFormed && !authLoading && !!user && !staff;
  const mine = useQuery({
    queryKey: ["parent-link-me", token, user?.id ?? null],
    enabled: mayBeMine,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parent_link_me", { p_token: token });
      if (error) return null;
      const id = (data as { student_id?: unknown } | null)?.student_id;
      return typeof id === "string" ? id : null;
    },
  });
  const myChild = mayBeMine ? mine.data ?? null : null;
  useEffect(() => {
    if (!myChild) return;
    try { rememberLink(window.localStorage, myChild, token); } catch { /* not kept */ }
    setStudentId(myChild);
    navigate(reportsPath(myChild), { replace: true });
  }, [myChild, token, setStudentId, navigate]);

  const badLink = !wellFormed || (child.isSuccess && !child.data);
  const name = child.data?.name ?? null;
  // Until the phone's own sign-in has been read (and, signed in, asked whose child this is) the page holds its place.
  const deciding = wellFormed && !badLink && (authLoading || (mayBeMine && mine.isLoading) || !!myChild);

  return (
    <div className="min-h-screen bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading">
        <ParentWelcome summary={child.data?.summary ?? null} name={name} />

        {((child.isLoading && wellFormed) || (deciding && !child.isError)) && <SkeletonCard lines={3} label="Loading" />}

        {badLink && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                <ParentBi vi="Đường dẫn này không còn dùng được" en="This link does not work" />
              </h2>
              <ParentBi
                className="text-hec-body text-hec-ink"
                vi="Phụ huynh vui lòng xin trường đường dẫn mới, hoặc mở tin Zalo mới nhất của trường."
                en="Please ask the school for a new one, or open the newest Zalo message from the school."
              />
            </div>
          </Surface>
        )}

        {child.isError && (
          <ErrorState
            as="h2"
            title={<ParentBi vi="Chưa mở được báo cáo" en="The reports could not be opened" />}
            body={<ParentBi vi="Vui lòng kiểm tra mạng và thử lại." en="Check the internet connection and try again." enClassName="text-hec-caption" />}
            onRetry={() => child.refetch()}
            retrying={child.isFetching}
            retryLabel="Thử lại · Try again"
            retryingLabel="Đang thử… · Trying…"
          />
        )}

        {name && !deciding ? (
          <>
            {child.data?.signup !== "off" ? <ParentSignup token={token} name={name} request={request} /> : null}
            <LessonReports
              studentId={`link-${token}`}
              parentLinkToken={token}
              audience="family"
              onLinkSignIn={child.data?.signup !== "off" ? (next) => setRequest((r) => ({ next, n: (r?.n ?? 0) + 1 })) : undefined}
            />
            <ParentLinkLeaderboards token={token} />
            <ParentZalo token={token} />
            <ParentAlerts token={token} />
            <ParentFooter name={name} />
          </>
        ) : null}
      </Page>
    </div>
  );
}
