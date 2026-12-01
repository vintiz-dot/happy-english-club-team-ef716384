import { ReactNode, Suspense, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { AppLoader } from "./AppLoader";
import { lazyRetry } from "@/lib/lazyRetry";
// The admin unlock gate is loaded only for an admin route (checkpoint 7 review: it was in every first page).
const AdminUnlockGate = lazyRetry(() => import("@/components/admin/AdminUnlockGate").then((m) => ({ default: m.AdminUnlockGate })));

type Role = "admin" | "teacher" | "family" | "student";

interface ProtectedRouteProps {
  children: ReactNode;
  /**
   * One role, or several. Several is for pages that more than one kind of
   * user legitimately needs — the teacher area, for instance, which admins
   * also open for support and which teaching assistants reach holding the
   * teacher role.
   */
  allowedRole: Role | Role[];
}

export function ProtectedRoute({ children, allowedRole }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth();
  const allowed = Array.isArray(allowedRole) ? allowedRole : [allowedRole];
  const isAllowed = !!role && allowed.includes(role as Role);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (loading) return;

    // No user session - to sign-in. No "return to this page": after a sign-out
    // this page belongs to the previous person, and sign-in goes to the dashboard.
    if (!user) {
      navigate("/auth", { replace: true });
      return;
    }

    // User logged in but wrong role
    if (role && !isAllowed) {
      toast.error("Access denied. You don't have permission to view this page.");
      
      // Redirect to appropriate dashboard
      if (role === "teacher") {
        navigate("/teacher/dashboard", { replace: true });
      } else if (role === "student" || role === "family") {
        navigate("/dashboard", { replace: true });
      } else if (role === "admin") {
        navigate("/dashboard", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role, loading, isAllowed, navigate, location]);

  if (loading) {
    return <AppLoader message="Verifying access" />;
  }

  if (!user || !isAllowed) {
    return null;
  }

  // The sign-in gate guards the admin area and nothing else. Putting it
  // here rather than on the Admin page covers every admin-only route -
  // students, teachers, families, tuition - with one wrapper, and it sits
  // after the role check so a teacher is never asked to unlock something
  // they could not reach anyway.
  if (role === "admin" && allowed.includes("admin") && allowed.length === 1) {
    return <Suspense fallback={<AppLoader />}><AdminUnlockGate>{children}</AdminUnlockGate></Suspense>;
  }

  return <>{children}</>;
}
