import { createContext, useContext, useEffect, useState, ReactNode, useMemo } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { isPublicPath } from "@/lib/publicPaths";
import { gotNoAnswer, waitSignal } from "@/lib/classroomOutboxLive";
import { dropDeviceCopies } from "@/lib/deviceCopy";
import { forgetLinks } from "@/lib/parentSignup";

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

/**
 * The role read last for each person on this device (9 Dec 2026, "Classroom works offline"). Used ONLY when the
 * role read gets no answer at all (a frozen server): before, that read came back empty, the role became null and
 * every protected page went blank in the middle of a lesson, the hourly sign-in renewal included. The server's
 * own rules still decide what is read and written; this only keeps the page on screen.
 */
const ROLE_PREFIX = "hec-role:v1:";

function rememberRole(userId: string, role: UserRole | null) {
  try {
    if (role) window.localStorage.setItem(`${ROLE_PREFIX}${userId}`, role);
    else window.localStorage.removeItem(`${ROLE_PREFIX}${userId}`);
  } catch {
    /* nothing kept */
  }
}

function rememberedRole(userId: string): UserRole | null {
  try {
    const r = window.localStorage.getItem(`${ROLE_PREFIX}${userId}`);
    return r === "admin" || r === "teacher" || r === "family" || r === "student" ? r : null;
  } catch {
    return null;
  }
}

/** The role, or `undefined` when the read got no answer (keep the one there is). */
async function fetchRole(userId: string): Promise<UserRole | null | undefined> {
  let roleData: Array<{ role: string }> | null = null;
  try {
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .order("role", { ascending: true })
      .abortSignal(waitSignal(10_000));
    if (error && gotNoAnswer(error)) return undefined;
    roleData = data;
  } catch {
    return undefined;
  }

  const userRole =
    roleData?.find((r) => r.role === "admin")?.role ||
    roleData?.find((r) => r.role === "teacher")?.role ||
    roleData?.[0]?.role;

  const role = (userRole as UserRole) || null;
  rememberRole(userId, role);
  return role;
}

/** The role to show after a read: the answer, or with no answer the role held now for the same person, else the one kept. */
function roleAfterRead(read: UserRole | null | undefined, userId: string, held: { userId: string | null; role: UserRole | null }): UserRole | null {
  if (read !== undefined) return read;
  if (held.userId === userId && held.role) return held.role;
  return rememberedRole(userId);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    session: null,
    role: null,
    loading: true,
  });
  const navigate = useNavigate();
  const queryClient = useContext(QueryClientContext);
  const { setStudentId } = useStudentProfile();

  useEffect(() => {
    let cancelled = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") {
          if (event === "SIGNED_OUT") {
            queryClient?.clear();
            setStudentId(undefined);
            dropDeviceCopies();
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
            const read = await fetchRole(session.user.id);
            if (cancelled) return;
            setAuthState((prev) => ({
              ...prev,
              role: roleAfterRead(read, session.user.id, { userId: prev.user?.id ?? null, role: prev.role }),
              loading: false,
            }));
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
        const read = await fetchRole(session.user.id);
        if (cancelled) return;
        setAuthState((prev) => ({
          ...prev,
          role: roleAfterRead(read, session.user.id, { userId: prev.user?.id ?? null, role: prev.role }),
          loading: false,
        }));
      } else {
        setAuthState((prev) => ({ ...prev, role: null, loading: false }));
      }
    });

    const handleVisibilityChange = async () => {
      if (document.visibilityState === "visible") {
        // A sign-in that could not be renewed because the server did not answer comes back as an error with no
        // session: the session is still kept in this browser and is renewed when the server answers, so the
        // teacher is not sent to sign-in in the middle of a lesson. Only "no session at all" signs out here.
        const { data: { session }, error } = await supabase.auth.getSession();
        if (!session && !error) {
          setAuthState({ user: null, session: null, role: null, loading: false });
          if (typeof window === "undefined" || !isPublicPath(window.location.pathname)) {
            navigate("/auth", { replace: true });
          }
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [navigate, queryClient, setStudentId]);

  const signOut = async () => {
    queryClient?.clear();
    setStudentId(undefined);
    // The class lists kept on this device for a frozen server (src/lib/deviceCopy.ts). Taps kept on this device
    // and not sent yet stay: they belong to this person and are sent when they sign in again.
    dropDeviceCopies();
    // The children's report links remembered by this browser: the next person at a shared device never opens them.
    try { forgetLinks(window.localStorage); } catch { /* storage refused */ }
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
    queryClient?.clear();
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
