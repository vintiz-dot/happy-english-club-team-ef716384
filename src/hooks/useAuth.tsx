import { createContext, useContext, useEffect, useState, ReactNode, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { isPublicPath } from "@/lib/publicPaths";

type UserRole = "admin" | "teacher" | "family" | "student";

interface AuthState {
  user: User | null;
  session: Session | null;
  role: UserRole | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function fetchRole(userId: string): Promise<UserRole | null> {
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .order("role", { ascending: true });

  const userRole =
    roleData?.find((r) => r.role === "admin")?.role ||
    roleData?.find((r) => r.role === "teacher")?.role ||
    roleData?.[0]?.role;

  return (userRole as UserRole) || null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    session: null,
    role: null,
    loading: true,
  });
  const navigate = useNavigate();
  const { setStudentId } = useStudentProfile();

  useEffect(() => {
    let cancelled = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") {
          if (event === "SIGNED_OUT") {
            setAuthState({ user: null, session: null, role: null, loading: false });
            // R7/R8 (reset page), R9 Minor 11 (every public page): a public page says itself that the person is no
            // longer signed in, or needs no sign-in at all (feedback, an access card, a video link); sending it to
            // /auth threw away what was on it. Every other page goes to sign-in, REPLACING its entry, so Back does
            // not return to a page that would only redirect again.
            if (typeof window === "undefined" || !isPublicPath(window.location.pathname)) navigate("/auth", { replace: true });
            return;
          }
        }

        setAuthState((prev) => ({
          ...prev,
          session,
          user: session?.user ?? null,
        }));

        if (session?.user) {
          setTimeout(async () => {
            const role = await fetchRole(session.user.id);
            if (cancelled) return;
            setAuthState((prev) => ({ ...prev, role, loading: false }));
          }, 0);
        } else {
          setAuthState((prev) => ({ ...prev, role: null, loading: false }));
        }
      }
    );

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setAuthState((prev) => ({
        ...prev,
        session,
        user: session?.user ?? null,
      }));

      if (session?.user) {
        const role = await fetchRole(session.user.id);
        if (cancelled) return;
        setAuthState((prev) => ({ ...prev, role, loading: false }));
      } else {
        setAuthState((prev) => ({ ...prev, role: null, loading: false }));
      }
    });

    const handleVisibilityChange = async () => {
      if (document.visibilityState === "visible") {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setAuthState({ user: null, session: null, role: null, loading: false });
          navigate("/auth");
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [navigate]);

  const signOut = async () => {
    setStudentId(undefined);
    // Family payments in flight are NOT forgotten here (C5 lead review): an entry belongs to the admin who sent it and
    // only that admin reads it, so the next person at a shared desk never sees it; forgetting it would let the same
    // admin, signed in again, credit the family a second time with no warning.
    try {
      // This device only (owner, 21 Nov 2026). The default scope is "global",
      // which revoked every session of the account: signing out on a phone
      // ended the laptop's lesson-monitor job mid-lesson. "local" still revokes
      // this session's refresh token on the server, so it cannot be reused.
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) {
        // Server revoke failed (offline, 5xx): supabase-js keeps the local
        // session, which would bounce the user back in from /auth.
        await supabase.auth.signOut({ scope: "local" });
      }
    } catch {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        /* fall through: state is cleared below */
      }
    }
    setAuthState({ user: null, session: null, role: null, loading: false });
    navigate("/auth");
  };

  const value = useMemo<AuthContextValue>(
    () => ({ ...authState, signOut }),
    [authState]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
