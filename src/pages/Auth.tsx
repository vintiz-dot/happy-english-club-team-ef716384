import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Lock, ArrowRight, KeyRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia/UnderlineTabs";
import { motionDur, useMotionLevel } from "@/components/fx/motion";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authEn, authText, type BiText } from "@/components/auth/BiLine";
import { describeAuthError } from "@/components/auth/authErrors";
import { readClaimArrival } from "@/components/auth/claimArrival";
import { authCopy } from "@/lib/copy/auth";
import { LINK_BUTTON } from "@/components/auth/recipes";
import { takeFirstPaintTyping } from "@/lib/firstPaint";
import { syncRouteMeta } from "@/lib/routeMeta";

// What a visitor may say they are when they join. It is a note for the school
// and nothing more: the database gives every self-made account the student
// role and no access to any child until an admin links it (migration
// 20261113100000). Staff accounts are created by an admin, never here.
type UserRole = "family" | "student";

// The only demo account permitted in this app. It is a student-role sandbox
// (own-row RLS + enrolled solely in "Demo Class"), locked behind a password
// an admin sets in the dashboard. Never add a privileged demo account: this
// deployment holds real student and family records.
const DEMO_STUDENT_EMAIL = "student@demo.com";

/**
 * True for a school-issued login handle like `hanh@hanh.com`, where the local
 * part matches the domain label. Those addresses are minted by the front-desk
 * recovery flow for families with no email; nothing is ever delivered to them
 * and the school does not own the domain, so password-reset mail must not be
 * sent. Recovery for these accounts is a new access card from the school.
 */
function isSchoolIssuedHandle(email: string): boolean {
  const m = /^([^@\s]+)@([^@\s.]+)\.com$/i.exec(email.trim());
  if (!m) return false;
  // hanh@hanh.com and hanh2@hanh.com both belong to the same generated family.
  return m[1].toLowerCase().replace(/\d+$/, "") === m[2].toLowerCase();
}

/** An error said in place: tied to one field (`aria-describedby`) or to the whole form (`role="alert"`). */
type FormError = { text: BiText; next?: BiText | null; detail?: string | null; field?: "email" };


/** Another page may open the sign-in page in "forgot" mode (Reset's "Request a new link"), through router state. */
function initialMode(state: unknown): "login" | "forgot" {
  return state && typeof state === "object" && (state as { mode?: unknown }).mode === "forgot" ? "forgot" : "login";
}

const Auth = () => {
  const location = useLocation();
  // Arriving from the access-card page with the password set but not signed in (ClaimAccess, lead's ruling 3).
  const [arrival] = useState(() => readClaimArrival(location.state));
  const [mode, setMode] = useState<"login" | "signup" | "forgot">(() => (arrival ? "login" : initialMode(location.state)));
  const [email, setEmail] = useState(() => arrival?.email ?? "");
  const [password, setPassword] = useState("");
  const [demoPassword, setDemoPassword] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [loading, setLoading] = useState(false);
  const [showBootstrap, setShowBootstrap] = useState(false);
  const [checkingAdmins, setCheckingAdmins] = useState(true);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [formError, setFormError] = useState<FormError | null>(null);
  const [notice, setNotice] = useState<BiText | null>(null);
  // the always-mounted notice region (round 3), and whether the next mode change should focus it
  const noticeRef = useRef<HTMLDivElement>(null);
  const focusNotice = useRef(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const nextParam = new URLSearchParams(location.search).get("next");
  const oauthNext = nextParam ? oauthReturnPath(nextParam) : null;
  // A sign-in always lands on the dashboard (owner, 22 Nov 2026). It used to
  // return to the page that sent the browser here, which after a sign-out is
  // the previous person's page. The one exception is an explicit OAuth
  // `?next=` for the agent-integration consent screen.
  const afterAuth = () => oauthNext ?? "/dashboard";
  // C1: that same return destination travels with the person to the access-card page and back, so a parent who
  // arrived from the consent screen and sets a password with the card still lands where they were going. Only the
  // already-checked same-origin path (oauthReturnPath) is passed on, never the raw parameter.
  // (a refused value comes back as "/": no destination to carry)
  const nextSearch = oauthNext && oauthNext !== "/" ? `?next=${encodeURIComponent(oauthNext)}` : "";

  useEffect(() => {
    if (user) {
      navigate(afterAuth(), { replace: true });
    }
  }, [user, navigate, location]);

  // Round 3 (R2-AUTH Minor 4, lead's G1): the claimed login and the "forgot" mode arrive in router state, which the
  // browser keeps with this history entry (Back, reload). They were read into this page's state on mount; the entry's
  // copy is cleared once, so on a shared phone Back or reload after a sign-out does not show "Your login: ..." again.
  // A navigation to this same address with no state: no auth call, no new history entry.
  useEffect(() => {
    if (arrival || initialMode(location.state) === "forgot") {
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
    // once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkForAdmins = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "checkAdmins" },
      });
      if (!error) setShowBootstrap(!data.hasAdmins);
    } catch (e) {
      console.error("Error checking for admins:", e);
    } finally {
      setCheckingAdmins(false);
    }
  };

  const handleBootstrap = async () => {
    setBootstrapping(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "bootstrap" },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      if (data.temporaryPassword && data.email) {
        toast.success(
          `Admin account created!\n\nEmail: ${data.email}\nTemporary Password: ${data.temporaryPassword}\n\nPlease save these credentials and change the password immediately!`,
          // C1: the Vietnamese beneath (presentation only; the toast's own text and duration are as they were)
          { duration: 30000, description: authCopy["toast.bootstrapDone"].vi }
        );
        setEmail(data.email);
        setShowBootstrap(false);
        setMode("login");
      } else {
        throw new Error("Bootstrap failed - no credentials returned from server");
      }
    } catch (error: any) {
      toast.error("Bootstrap failed: " + error.message, { description: authCopy["toast.bootstrapFailed"].vi });
    } finally {
      setBootstrapping(false);
    }
  };

  useEffect(() => {
    checkForAdmins();
  }, []);

  useEffect(() => {
    const title = mode === "signup" ? "Create account" : mode === "forgot" ? "Reset password" : "Sign in";
    syncRouteMeta({ title, canonicalPath: "/auth" });
  }, [mode]);

  // Demo access is a STUDENT sandbox account only, gated by a password an
  // admin sets in the dashboard. Nothing is hardcoded here: this app holds
  // real student and family data, so there is no privileged demo and no
  // credential in the source. There is also no client-side provisioning —
  // if the demo is disabled, sign-in simply fails.
  const handleDemoLogin = async (demoPass: string) => {
    if (!demoPass) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: DEMO_STUDENT_EMAIL,
        password: demoPass,
      });
      if (error) {
        throw new Error(
          "That demo password isn't right, or the demo is currently switched off. Please contact us for access.",
        );
      }
      toast.success("Welcome to the demo!", { description: authCopy["toast.demoWelcome"].vi });
      navigate("/student/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Demo login failed", { description: authCopy["toast.demoFailed"].vi });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back!", { description: authCopy["toast.welcomeBack"].vi });
        navigate(afterAuth());
      } else if (mode === "forgot") {
        // School-issued handles look like hanh@hanh.com — the local part and
        // the domain match. Those domains are NOT owned by the school and
        // have no mailbox, so a reset mail would either vanish or, worse, be
        // delivered to whoever actually owns that domain. Refuse locally.
        //
        // This is a pure string check on what the user typed: it performs no
        // lookup and so cannot be used to probe which accounts exist.
        if (isSchoolIssuedHandle(email)) {
          // Said under the email field, in both languages (it used to be a toast only).
          setFormError({ text: authText("error.schoolHandle"), field: "email" });
          return;
        }
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) throw error;
        // Said once, in place and in both languages, by the notice below (it was also a toast: said twice).
        // Round 3 (Minor 3): focus goes to that notice, not to the email field, so it is what a screen reader says.
        focusNotice.current = true;
        setMode("login");
        setNotice(authText("notice.resetSent"));
      } else {
        const redirectUrl = oauthNext ? new URL(oauthNext, window.location.origin).href : `${window.location.origin}/`;
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectUrl, data: { role } },
        });
        if (error) throw error;
        toast.success("Account created!", { description: authCopy["toast.accountCreated"].vi });
        navigate(afterAuth());
      }
    } catch (error: any) {
      // Said in place, beside the form, with the same information the toast carried.
      setFormError(describeAuthError(error.message || "Authentication failed"));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------- presentation
  // The form paints at once. The admin check above runs in the background and
  // only adds the "System setup required" notice if it answers that none exists;
  // nothing else on the page depends on it.

  const level = useMotionLevel();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const switched = useRef(false);
  const firstRender = useRef(true);

  // A change of state (sign in, create account, reset) moves focus to the first field of the form now shown,
  // including a tab chosen from the tab list (lead's ruling 7). On arrival from the access-card page with the
  // login filled in, the password is the field left to type.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      if (arrival?.email) passwordRef.current?.focus();
      return;
    }
    if (focusNotice.current) {
      focusNotice.current = false;
      noticeRef.current?.focus();
      return;
    }
    emailRef.current?.focus();
  }, [mode]);

  /** Typing again means the last refusal no longer describes what is in the fields. */
  const clearError = () => {
    if (formError) setFormError(null);
  };

  /** A change of state chosen by the person: the old message no longer applies. */
  const switchMode = (next: "login" | "signup" | "forgot") => {
    switched.current = true;
    setFormError(null);
    setNotice(null);
    setMode(next);
  };

  // Opacity only, the tab duration, and not on the first paint or under motion "off". Web Animations, not
  // framer-motion (checkpoint 9, KNOWN_ISSUES A41): the library sat on sign-in's critical path for this one fade.
  const formBox = useRef<HTMLFormElement>(null);
  const headingBox = useRef<HTMLDivElement>(null);

  // C17 (A41): the HTML copy of this page (index.html) can be typed in before the app's code arrives. The frame took it
  // away in its own layout effect, which runs before this one, and moved the cursor to the same field here; this puts
  // what was typed into the fields in the same commit, before the browser paints. A press of Sign in (or Enter) made on
  // the copy sends the form once, as the person's own press would, with its checks.
  const [sendTyped, setSendTyped] = useState(false);
  useLayoutEffect(() => {
    const t = takeFirstPaintTyping();
    if (!t) return;
    if (t.values.email) setEmail(t.values.email);
    if (t.values.password && mode !== "forgot") setPassword(t.values.password);
    if (t.submit && mode === "login") setSendTyped(true);
    // once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!sendTyped) return;
    setSendTyped(false);
    const form = formBox.current;
    if (!form) return;
    if (typeof form.requestSubmit === "function") form.requestSubmit();
    else form.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  }, [sendTyped]);
  useLayoutEffect(() => {
    if (!switched.current || level === "off") return;
    for (const el of [formBox.current, headingBox.current]) {
      if (el && typeof el.animate === "function") {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: motionDur.tab * 1000, easing: "ease-out" });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const titleKey = mode === "login" ? "login.title" : mode === "signup" ? "signup.title" : "forgot.title";
  // One heading, then the tabs: sign-in and sign-up carry no sub-line (the tab and the button already say it).
  // Only "forgot" keeps one, because it says something new: a link will be emailed.
  const submitKey = mode === "login" ? "submit.login" : mode === "signup" ? "submit.signup" : "submit.forgot";
  const busyKey = mode === "login" ? "submit.loginBusy" : mode === "signup" ? "submit.signupBusy" : "submit.forgotBusy";
  const emailError = formError?.field === "email" ? formError.text : null;
  const formLevelError = formError && formError.field !== "email" ? formError : null;

  const form = (
    <form key={mode} ref={formBox} onSubmit={handleSubmit} className="space-y-6">
      <AuthField id="email" label={<BiLine k="field.email" viClassName="text-hec-caption" />} error={emailError}>
        {(describedBy, invalid) => (
          <Input
            ref={emailRef}
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearError();
            }}
            required
            autoComplete="email"
            inputMode="email"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </AuthField>

      {mode !== "forgot" && (
        <div className="space-y-1">
          <AuthField
            id="password"
            label={<BiLine k="field.password" viClassName="text-hec-caption" />}
            helper={mode === "signup" ? <BiLine k="field.passwordRule6" viClassName="text-hec-caption" /> : undefined}
          >
            {(describedBy) => (
              <PasswordInput
                ref={passwordRef}
                id="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError();
                }}
                required
                minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                // round 3 (Minor 3): on arrival from the card page the notice (which login, password saved) is part
                // of the password field's description, since focus lands here
                aria-describedby={
                  [describedBy, arrival && mode === "login" ? "claim-arrival-notice" : null].filter(Boolean).join(" ") ||
                  undefined
                }
              />
            )}
          </AuthField>
          {mode === "login" && (
            <div className="flex justify-end">
              <button type="button" className={LINK_BUTTON} onClick={() => switchMode("forgot")}>
                <BiLine k="forgot.link" className="text-right" viClassName="text-hec-caption font-normal" />
              </button>
            </div>
          )}
        </div>
      )}

      {mode === "signup" && (
        <fieldset className="space-y-2" aria-describedby="signup-role-help">
          <legend className="mb-2 block text-hec-small font-medium text-hec-ink">
            <BiLine k="role.legend" viClassName="text-hec-caption" />
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["student", "family"] as const).map((value) => (
              <label key={value} className="relative block min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name="signup-role"
                  value={value}
                  checked={role === value}
                  onChange={() => setRole(value)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex min-h-hec-target w-full items-center justify-center rounded-hec-md border px-3 py-2 text-center text-hec-small font-medium transition-colors duration-hec-hover ease-hec",
                    "border-hec-line-strong bg-hec-raised text-hec-ink-soft hover:bg-hec-sunken",
                    "peer-checked:border-hec-ink peer-checked:bg-hec-surface peer-checked:text-hec-ink peer-checked:shadow-hec-1",
                    "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hec-ring",
                  )}
                >
                  <BiLine k={value === "student" ? "role.student" : "role.family"} viClassName="text-hec-caption" />
                </span>
              </label>
            ))}
          </div>
          <div id="signup-role-help" className="space-y-2 text-hec-caption text-hec-ink-soft">
            <p>
              <BiLine k={role === "student" ? "role.studentHelp" : "role.familyHelp"} viClassName="text-hec-caption" />
            </p>
            <p>
              <BiLine k="role.staffHelp" viClassName="text-hec-caption" />
            </p>
          </div>
        </fieldset>
      )}

      {formLevelError && (
        <FormAlert tone="error" text={formLevelError.text} next={formLevelError.next} detail={formLevelError.detail} />
      )}

      <Button type="submit" disabled={loading} className="h-auto w-full whitespace-normal py-3">
        <BiLine
          k={loading ? busyKey : submitKey}
          className="text-center"
          viClassName="text-hec-caption text-current font-normal"
        />
      </Button>

      {mode === "forgot" && (
        <div className="flex justify-center">
          <button type="button" className={LINK_BUTTON} onClick={() => switchMode("login")}>
            <BiLine k="back.toSignIn" className="text-center" viClassName="text-hec-caption font-normal" />
          </button>
        </div>
      )}
    </form>
  );

  return (
    <AuthFrame>
      <div key={`heading-${mode}`} ref={headingBox}>
        <AuthHeading
          title={<BiLine k={titleKey} viClassName="mt-1 font-sans text-hec-small" />}
          sub={mode === "forgot" ? <BiLine k="forgot.sub" viClassName="text-hec-caption" /> : undefined}
        />
      </div>

      {/* Round 3 (R2-AUTH Minor 3): ONE always-mounted polite region for the page's notices; the notices are rendered
          into it (no role of their own), so a notice that appears is announced, and after "Send reset link" focus
          comes here (tabIndex -1) instead of to the email field. Empty, it takes no space. */}
      <div ref={noticeRef} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
      {/* From the access-card page: the password IS set; say so, and which login to use (ruling 3). */}
      {arrival && mode === "login" ? (
        <FormAlert
          tone="notice"
          live={false}
          id="claim-arrival-notice"
          className="mb-6"
          text={arrival.saved ? authText("arrive.saved") : authText("arrive.unsure")}
          next={
            arrival.email
              ? {
                  en: authCopy["arrive.login"].en.replace("{email}", arrival.email),
                  vi: authCopy["arrive.login"].vi.replace("{email}", arrival.email),
                }
              : authText("arrive.loginFromCard")
          }
        />
      ) : null}
      {notice && <FormAlert tone="notice" live={false} text={notice} className="mb-6" />}
      </div>

      {/* Bootstrap notice: appears only when the background admin check answers that none exists. */}
      {!checkingAdmins && showBootstrap && (
        <div className="mb-6 rounded-hec-lg border border-hec-warn/30 bg-hec-warn-tint p-4">
          <div className="flex items-start gap-3">
            <Lock aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-hec-warn" />
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-hec-small font-semibold text-hec-ink">
                <BiLine k="bootstrap.title" viClassName="text-hec-caption font-normal" />
              </p>
              <p className="mb-3 text-hec-caption text-hec-ink-soft">
                <BiLine k="bootstrap.body" viClassName="text-hec-caption" />
              </p>
              <Button onClick={handleBootstrap} disabled={bootstrapping} className="h-auto w-full whitespace-normal py-2">
                <BiLine
                  k={bootstrapping ? "bootstrap.busy" : "bootstrap.action"}
                  className="text-center"
                  viClassName="text-hec-caption text-current font-normal"
                />
              </Button>
            </div>
          </div>
        </div>
      )}

      {mode === "forgot" ? (
        form
      ) : (
        <UnderlineTabs
          label={authEn("tabs.label")}
          value={mode}
          onValueChange={(v) => switchMode(v === "signup" ? "signup" : "login")}
          activationMode="manual"
          items={[
            { value: "login", label: <BiLine k="tab.login" viClassName="text-hec-caption" /> },
            { value: "signup", label: <BiLine k="tab.signup" viClassName="text-hec-caption" /> },
          ]}
          listClassName="gap-x-8"
        >
          {/* The panels only wrap a form: not a tab stop of their own (Radix gives them tabIndex 0). */}
          <UnderlineTabsContent value="login" tabIndex={-1}>
            {mode === "login" ? form : null}
          </UnderlineTabsContent>
          <UnderlineTabsContent value="signup" tabIndex={-1}>
            {mode === "signup" ? form : null}
          </UnderlineTabsContent>
        </UnderlineTabs>
      )}

      {/* Access card redemption.
          The whole point of the front-desk card is that the family has
          lost BOTH their password and the email they signed up with — so
          every other route on this page is closed to them. The card was
          printed with a web address but nothing here pointed at /claim,
          which left the holder of a valid code with no way in. In "forgot"
          mode this is the likeliest answer, so it is stated plainly. */}
      {mode !== "signup" && (
        <div className="mt-8 border-t border-hec-line pt-6">
          <Link
            to={`/claim${nextSearch}`}
            className={cn(
              "flex min-h-hec-target items-center gap-3 rounded-hec-lg border border-hec-line bg-hec-surface px-4 py-3 shadow-hec-1 transition-shadow duration-hec-hover ease-hec hover:shadow-hec-2",
              FOCUS,
            )}
          >
            <KeyRound aria-hidden="true" className="h-5 w-5 shrink-0 text-hec-brass" />
            <span className="min-w-0 space-y-1">
              <span className="block text-hec-small font-semibold text-hec-ink">
                <BiLine k="card.title" viClassName="text-hec-caption font-normal" />
              </span>
              {/* `text-pretty` (inherited by both lines): no word left alone on a line ("password." was at 390, R11 Minor 8). */}
              <span className="block text-pretty text-hec-caption text-hec-ink-soft">
                <BiLine k={mode === "forgot" ? "card.bodyForgot" : "card.bodyLogin"} viClassName="text-hec-caption" />
              </span>
              <span className="block text-hec-small font-semibold text-hec-brass">
                <BiLine k="card.action" viClassName="text-hec-caption font-normal text-hec-brass" />
              </span>
            </span>
            <ArrowRight aria-hidden="true" className="ml-auto h-4 w-4 shrink-0 text-hec-ink-soft" />
          </Link>
        </div>
      )}

      {/* Demo access — STUDENT ONLY, and only with the password an admin
          set. This is a live app holding real student and family data:
          there is deliberately no admin/teacher/family demo, and no
          password is published here or anywhere in the source. */}
      <details className="group mt-8 border-t border-hec-line pt-6">
        <summary
          className={cn(
            "flex min-h-hec-target cursor-pointer list-none items-center justify-center rounded-hec-sm text-center text-hec-small font-semibold text-hec-brass underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden",
            FOCUS,
          )}
        >
          <BiLine k="demo.summary" viClassName="text-hec-caption font-normal" />
        </summary>
        <div className="mt-3">
          <p className="mb-3 text-center text-hec-caption text-hec-ink-soft">
            <BiLine k="demo.body" viClassName="text-hec-caption" />
          </p>
          <div className="space-y-4">
            <AuthField id="demo-password" label={<BiLine k="demo.password" viClassName="text-hec-caption" />}>
              {(describedBy) => (
                <Input
                  id="demo-password"
                  type="password"
                  value={demoPassword}
                  onChange={(e) => setDemoPassword(e.target.value)}
                  autoComplete="off"
                  aria-describedby={describedBy}
                />
              )}
            </AuthField>
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full whitespace-normal py-2"
              onClick={() => handleDemoLogin(demoPassword)}
              disabled={loading || demoPassword.length < 4}
            >
              <BiLine k="demo.enter" className="text-center" viClassName="text-hec-caption font-normal" />
            </Button>
          </div>
        </div>
      </details>
    </AuthFrame>
  );
};

export default Auth;
