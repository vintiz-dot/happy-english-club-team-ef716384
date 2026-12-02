/**
 * DemoAccessManager — admin control for the ONE permitted demo account.
 *
 * THIS APP HOLDS REAL STUDENT AND FAMILY DATA. The demo is a student-role
 * sandbox: own-row RLS plus enrolment restricted to the fictional "Demo
 * Class", so a visitor can never see a real record. There is no admin,
 * teacher or family demo — those were revoked, and the login page no longer
 * carries any credential.
 *
 * The password is chosen here by an admin and set straight onto the auth
 * user by the manage-demo-student function. It is never stored in the
 * database and never committed to source.
 */
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Loader2, Copy } from "lucide-react";
import { ErrorState, Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { dateTimeText } from "@/lib/schoolDateTime";

const invokeDemo = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("manage-demo-student", { body });
  if (error) {
    let detail = error.message;
    try {
      const b = await (error as any).context?.json?.();
      if (b?.error) detail = b.error;
    } catch { /* keep default */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

export function DemoAccessManager() {
  const queryClient = useQueryClient();
  const [pw, setPw] = useState("");

  const { data: status, isLoading, isError, refetch, isFetching } = useQuery<any>({
    queryKey: ["demo-access-status"],
    queryFn: () => invokeDemo({ action: "status" }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["demo-access-status"] });

  const setPasswordMutation = useMutation({
    mutationFn: () => invokeDemo({ action: "set_password", password: pw }),
    onSuccess: () => {
      toast.success("Demo enabled — share the password only with people you choose");
      setPw("");
      refresh();
    },
    onError: (e: any) => toast.error("Couldn't set the demo password", { description: e.message }),
  });

  const disableMutation = useMutation({
    mutationFn: () => invokeDemo({ action: "disable" }),
    onSuccess: () => { toast.success("Demo access switched off"); refresh(); },
    onError: (e: any) => toast.error("Couldn't disable the demo", { description: e.message }),
  });

  const suggest = () => {
    // A readable suggestion (two words and four digits, about 580,000 combinations), generated in this browser.
    // It is easy to type, not strong: type a longer password of your own when that matters.
    const words = ["harbor", "lantern", "meadow", "copper", "willow", "quartz", "cobalt", "cedar"];
    const w = () => words[Math.floor(Math.random() * words.length)];
    setPw(`${w()}-${w()}-${Math.floor(1000 + Math.random() * 9000)}`);
  };

  const [offOpen, setOffOpen] = useState(false);

  return (
    <Section
      title="Demo access"
      size="md"
      divided={false}
      description="One student-only sandbox account, gated by a password you set."
      action={
        !isLoading && !isError ? (
          status?.enabled
            ? <StatusBadge tone="success">Enabled</StatusBadge>
            : <StatusBadge tone="neutral">Disabled</StatusBadge>
        ) : undefined
      }
    >
      <div className="space-y-6">
        <div className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
          This is a live system with real student and family records. Demo access is limited to a
          <strong> student</strong> account enrolled only in the fictional "Demo Class": it cannot
          see real students, families or finances. Admin, teacher and family demo logins have been
          permanently removed.
        </div>

        {isLoading ? (
          <SkeletonRows rows={3} label="Loading the demo account" />
        ) : (
          <>
            {isError ? (
              /* The state is unknown, but setting a password does not depend on reading it, so the form stays below. */
              <ErrorState
                title="The demo account could not be read"
                body="Its state is unknown, so nothing is shown as enabled or disabled. Nothing was changed. You can still set a new password below, which enables the demo."
                onRetry={() => { void refetch(); }}
                retrying={isFetching}
              />
            ) : (
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              <div>
                <dt className="text-hec-caption text-hec-ink-soft">Demo sign-in email</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono text-hec-body font-semibold tabular-nums text-hec-ink">{status?.demo_email}</span>
                  <Button
                    variant="outline" size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(status?.demo_email || "");
                      toast.success("Email copied");
                    }}
                  >
                    <Copy className="h-4 w-4" aria-hidden />Copy the email
                  </Button>
                </dd>
              </div>
              <div>
                <dt className="text-hec-caption text-hec-ink-soft">Password</dt>
                <dd className="text-hec-body text-hec-ink">
                  {status?.password_set_at
                    ? `Last set ${dateTimeText(status.password_set_at)}.`
                    : "No password set yet. The demo account is locked."}
                </dd>
              </div>
            </dl>
            )}

            <div className="space-y-2">
              <Label htmlFor="demo-pw">
                {status?.enabled ? "Change the demo password" : "Set a demo password to enable it"}
              </Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="demo-pw"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="At least 10 characters"
                  className="min-w-[200px] flex-1 font-mono tabular-nums"
                  autoComplete="new-password"
                />
                <Button variant="outline" onClick={suggest}>Suggest a password</Button>
              </div>
              <p className="text-hec-small text-hec-ink-soft">
                Visitors type this on the login page. It is set directly on the account and never
                stored in the database. If you forget it, set a new one. A suggested password is easy to
                type, not strong.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                className="gap-2"
                disabled={pw.length < 10 || setPasswordMutation.isPending}
                onClick={() => setPasswordMutation.mutate()}
              >
                {setPasswordMutation.isPending
                  ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Saving...</>
                  : <><ShieldCheck className="h-4 w-4" aria-hidden />{status?.enabled ? "Update password" : "Enable demo"}</>}
              </Button>
              {status?.enabled && (
                <Button
                  variant="outline" className="gap-2"
                  disabled={disableMutation.isPending}
                  onClick={() => setOffOpen(true)}
                >
                  <ShieldOff className="h-4 w-4" aria-hidden />
                  Switch off demo
                </Button>
              )}
            </div>
          </>
        )}
      </div>
      <ConfirmDestructiveDialog
        open={offOpen}
        onOpenChange={setOffOpen}
        title="Switch off demo access?"
        description="Visitors can no longer sign in to the demo with the current password. To open it again you set a new password."
        keepLabel="Keep it on"
        actionLabel="Switch off demo"
        busyLabel="Switching off..."
        onConfirm={() => { disableMutation.mutate(); }}
      />
    </Section>
  );
}
