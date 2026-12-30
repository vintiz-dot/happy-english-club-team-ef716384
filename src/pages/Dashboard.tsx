import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { PageLoading } from "@/components/ui/loading";

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, role, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      navigate("/auth");
      return;
    }

    // Redirect based on user role
    if (role === "admin") {
      navigate("/admin");
    } else if (role === "teacher") {
      navigate("/teacher/dashboard");
    } else if (role === "student") {
      navigate("/student/dashboard");
    } else if (role === "family") {
      // Parents used to fall through to a blank page — they now have a home.
      navigate("/family/dashboard");
    }
    // No role: nothing yet. Right after sign-in the role arrives a moment after the user (useAuth), so a
    // role-less redirect here would flash a wrong page; a truly role-less account is an open item (A1).
  }, [user, role, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-hec-paper">
        <PageLoading />
      </div>
    );
  }

  return null;
}
