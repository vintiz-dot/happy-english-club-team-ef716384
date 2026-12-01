/**
 * `/` - the bare address.
 *
 * What a signed-in person sees here, explicitly (Project Aurelia T11, 29 Nov 2026). A cold load of `/` with a
 * session is sent to /dashboard by StartupGuard before this page renders, and /dashboard sends each role home;
 * the only in-app way here was ProtectedRoute's bounce of a role-less account and NotFound's "Go home" (a full
 * reload, so StartupGuard again). The teacher and family "hubs" this page used to draw were therefore never
 * seen; they now redirect to the same homes:
 *   admin   -> /admin            teacher -> /teacher/dashboard
 *   student -> /dashboard        family  -> /family/dashboard
 *   no role -> a plain "your account is being set up" note (it used to show an empty "Family hub").
 *
 * The hubs' parts are kept, not deleted (TeacherHub, FamilyHub in `pages/legacyHubs.tsx`, unrouted). Everything they showed is
 * reachable elsewhere: attendance marking on /teacher/attendance and the schedule, posting homework on
 * /teacher/assignments, the family's tuition on /tuition, the child's timetable on
 * /student/dashboard?tab=schedule and the homework list on /student/assignments (all in the family navigation).
 */
import { lazy, Suspense, useEffect } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { PageLoading } from "@/components/ui/loading";

// C4 (1 Dec 2026): this page is downloaded by every signed-out visit to the bare address before it is sent on to
// sign-in, so it imports only what that needs. The page frame is loaded for the one case that draws it (a signed-in
// account with no role yet); the old hubs live, unrouted, in `pages/legacyHubs.tsx`.
const Layout = lazy(() => import("@/components/Layout"));

const Index = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      // R8 (sign-in): replace, so Back from sign-in does not land here and bounce straight back (the Back trap).
      navigate("/auth", { replace: true });
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-hec-paper">
        <PageLoading />
      </div>
    );
  }

  if (!user) return null;
  if (role === "student") return <Navigate to="/dashboard" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
  if (role === "family") return <Navigate to="/family/dashboard" replace />;

  // Signed in with no role yet: a teacher's sign-up waits for the school to add the role.
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-hec-paper"><PageLoading /></div>}>
    <Layout>
      <div className="mx-auto max-w-xl space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-6 text-hec-ink shadow-hec-1">
        <h1 className="font-display text-hec-h2 font-medium text-hec-ink">Your account is being set up</h1>
        <p className="text-hec-body text-hec-ink-soft">
          You are signed in, but the school has not given this account its access yet. Please ask the school office, then sign in again.
        </p>
        <p lang="vi" className="text-hec-small text-hec-ink-soft">
          Bạn đã đăng nhập, nhưng nhà trường chưa cấp quyền cho tài khoản này. Vui lòng liên hệ văn phòng nhà trường, rồi đăng nhập lại.
        </p>
      </div>
    </Layout>
    </Suspense>
  );
};

export default Index;
