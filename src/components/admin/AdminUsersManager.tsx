import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { UserPlus, UserMinus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { EmptyState, ErrorState, RowItem, RowList, SkeletonRows, StatusBadge, Table, Tbody, Td, Th, Thead, Tr, RowActions } from "@/components/aurelia";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ReasonField } from "@/components/admin/session-guard/Fields";
import { requestApproval } from "@/components/admin/approvals/api";
import { approvalErrorText, grantAdminParams } from "@/lib/approvals";
import { checkReason, REASON_MIN } from "@/lib/sessionGuard";
import { dayjs } from "@/lib/date";

/**
 * The function's own answer for a non-2xx: supabase-js hands back only
 * "Edge Function returned a non-2xx status code"; the body says what happened
 * (D4 step 4, review M-2: "approval_required" with a sentence).
 */
async function invokeError(error: any, data: any): Promise<{ message: string; code?: string; approval?: any }> {
  if (data?.error) return { message: String(data.error), code: data.code, approval: data.approval };
  try {
    const body = await error?.context?.json?.();
    if (body?.error) return { message: String(body.error), code: body.code, approval: body.approval };
  } catch { /* keep the generic message */ }
  return { message: String(error?.message ?? "The request failed.") };
}

interface User {
  id: string;
  email: string;
  created_at: string;
}

interface UserWithRole extends User {
  isAdmin: boolean;
}

export function AdminUsersManager() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
  /** D4 step 4: the account whose administrator role waits for a second administrator's approval. */
  const [grantFor, setGrantFor] = useState<{ userId: string; email: string } | null>(null);
  const [grantReason, setGrantReason] = useState("");
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantMsg, setGrantMsg] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { toast } = useToast();

  const loadUsers = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "listUsers" },
      });

      if (error) {
        // The real reason lives in the response body; error.message is only
        // ever the generic "non-2xx status code".
        let detail = error.message;
        try {
          const body = await (error as any).context?.json?.();
          if (body?.error) detail = body.error;
        } catch { /* keep the generic message */ }
        throw new Error(detail);
      }
      if (data?.error) throw new Error(data.error);

      setUsers(data.users || []);
    } catch (error: any) {
      setLoadFailed(true);
      toast({
        title: "Error loading users",
        description: error.message || "Failed to load users",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({
        title: "Password mismatch",
        description: "Passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (password.length < 6) {
      toast({
        title: "Password too short",
        description: "Password must be at least 6 characters",
        variant: "destructive",
      });
      return;
    }

    setCreateLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "create", email, password },
      });

      if (error || data?.error) throw new Error((await invokeError(error, data)).message);

      toast({
        title: "Admin created",
        description: `Admin user ${email} created successfully`,
      });

      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setCreateOpen(false);
      loadUsers();
    } catch (error: any) {
      toast({
        title: "Error creating admin",
        description: error.message || "Failed to create admin user",
        variant: "destructive",
      });
    } finally {
      setCreateLoading(false);
    }
  };

  const handlePromote = async (userId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "promote", userId },
      });

      if (error || data?.error) {
        const e = await invokeError(error, data);
        if (e.code === "approval_required" && e.approval?.rpc === "grant_admin_role") {
          // nothing was changed: offer the grant request instead
          setGrantFor({ userId, email: users.find((u) => u.id === userId)?.email ?? "this account" });
          setGrantReason("");
          setGrantMsg(e.message);
          return;
        }
        throw new Error(e.message);
      }

      toast({
        title: "User promoted",
        description: "User promoted to admin successfully",
      });

      loadUsers();
    } catch (error: any) {
      toast({
        title: "Error promoting user",
        description: error.message || "Failed to promote user",
        variant: "destructive",
      });
    }
  };

  const sendGrant = async () => {
    if (!grantFor || grantBusy || !checkReason(grantReason, REASON_MIN).ok) return;
    setGrantBusy(true);
    const r = await requestApproval("settings", "grant_admin_role", grantAdminParams(grantFor.userId, grantReason), null);
    setGrantBusy(false);
    if ("error" in r) {
      setGrantMsg(approvalErrorText(r.error.code, r.error.detail));
      return;
    }
    toast({ title: "Sent for approval", description: `${grantFor.email} becomes an administrator once another administrator approves it in Automation, Approvals.` });
    setGrantFor(null);
  };

  const handleRevoke = async () => {
    if (!selectedUser) return;

    try {
      const { data, error } = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "revoke", userId: selectedUser },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: "Admin revoked",
        description: "Admin role revoked successfully",
      });

      loadUsers();
      setRevokeDialogOpen(false);
      setSelectedUser(null);
    } catch (error: any) {
      toast({
        title: "Error revoking admin",
        description: error.message || "Failed to revoke admin role",
        variant: "destructive",
      });
    }
  };


  const selectedEmail = users.find((u) => u.id === selectedUser)?.email ?? "this account";
  // R1 Minor 15: the full list of accounts lives in Sign-in accounts. Here the administrators come first;
  // "Show every account" brings back the others, with Promote, for the same calls as before.
  const shown = showAll ? users : users.filter((u) => u.isAdmin);
  const adminCount = users.filter((u) => u.isAdmin).length;
  const shortDate = (iso: string) => {
    const d = dayjs(iso);
    return d.isValid() ? d.format("D MMM YYYY") : "-";
  };

  const roleBadge = (user: UserWithRole) =>
    user.isAdmin ? <StatusBadge tone="brass">Administrator</StatusBadge> : <StatusBadge tone="neutral">Not an administrator</StatusBadge>;

  const rowButton = (user: UserWithRole) =>
    !user.isAdmin ? (
      <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => handlePromote(user.id)}>
        <UserPlus className="mr-2 h-4 w-4" aria-hidden />
        Promote to administrator
        <span className="sr-only"> {user.email}</span>
      </Button>
    ) : (
      <Button
        variant="destructive-quiet"
        size="sm"
        className="min-h-hec-target"
        onClick={() => {
          setSelectedUser(user.id);
          setRevokeDialogOpen(true);
        }}
      >
        <UserMinus className="mr-2 h-4 w-4" aria-hidden />
        Revoke administrator role
        <span className="sr-only"> from {user.email}</span>
      </Button>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 max-w-prose text-hec-small text-hec-ink-soft" aria-live="polite">
          {loading || loadFailed
            ? "An administrator can open every part of the app, including money and other accounts."
            : showAll
              ? `Every account (${users.length}), with whether it is an administrator. An administrator can open every part of the app, including money and other accounts.`
              : `${adminCount} ${adminCount === 1 ? "administrator" : "administrators"}. An administrator can open every part of the app, including money and other accounts.`}
        </p>
        <Button onClick={() => setCreateOpen(true)} className="w-full sm:w-auto">
          <UserPlus className="mr-2 h-4 w-4" aria-hidden />
          New administrator
        </Button>
      </div>

      {loading ? (
        <SkeletonRows rows={4} label="Loading accounts" />
      ) : loadFailed ? (
        <ErrorState
          title="The accounts could not be loaded"
          body="Nothing was changed. Try again."
          onRetry={loadUsers}
          retrying={loading}
        />
      ) : users.length === 0 ? (
        <EmptyState kind="none" title="No accounts found" body="Create the first administrator with New administrator." />
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-hec-target"
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? "Show administrators only" : "Show every account, to promote one"}
          </Button>
          {shown.length === 0 ? (
            <EmptyState
              kind="filtered"
              compact
              title="No administrator is listed"
              body="Show every account to promote one, or create a new administrator."
            />
          ) : null}
          <div className={shown.length === 0 ? "hidden" : "hidden sm:block"}>
            <Table caption={showAll ? "Every account and whether it is an administrator" : "Administrators"}>
              <Thead>
                <tr>
                  <Th>Account</Th>
                  <Th>Role</Th>
                  <Th>Joined</Th>
                  <Th>Action</Th>
                </tr>
              </Thead>
              <Tbody>
                {shown.map((user) => (
                  <Tr key={user.id}>
                    <Td className="whitespace-normal break-all font-medium">{user.email}</Td>
                    <Td>{roleBadge(user)}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{shortDate(user.created_at)}</Td>
                    <Td>
                      <RowActions>{rowButton(user)}</RowActions>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className={shown.length === 0 ? "hidden" : "sm:hidden"}>
            {shown.map((user) => (
              <RowItem
                key={user.id}
                title={<span className="break-all">{user.email}</span>}
                description={roleBadge(user)}
                fields={[{ label: "Joined", value: shortDate(user.created_at), numeric: true }]}
                actions={rowButton(user)}
              />
            ))}
          </RowList>
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New administrator</DialogTitle>
            <DialogDescription>
              Creates a new account with full administrator privileges. Give them a password they will change.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAdmin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={createLoading}>
                <UserPlus className="mr-2 h-4 w-4" aria-hidden />
                {createLoading ? "Creating..." : "Create administrator"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!grantFor} onOpenChange={(o) => { if (!o && !grantBusy) setGrantFor(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send for approval?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {grantMsg ?? "Giving the administrator role needs a second administrator."} {grantFor ? `Account: ${grantFor.email}.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ReasonField label="Why this account needs the administrator role (required)" value={grantReason} onChange={setGrantReason} min={REASON_MIN} disabled={grantBusy} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={grantBusy}>Keep the current role</AlertDialogCancel>
            <Button onClick={() => sendGrant()} disabled={grantBusy || !checkReason(grantReason, REASON_MIN).ok}>
              Send for approval
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmDestructiveDialog
        open={revokeDialogOpen}
        onOpenChange={setRevokeDialogOpen}
        title={`Revoke the administrator role from ${selectedEmail}?`}
        description="They will no longer be able to open the admin area or manage other users. The account itself stays. This action is logged in the audit trail."
        keepLabel="Keep administrator"
        actionLabel="Revoke administrator role"
        busyLabel="Revoking..."
        onConfirm={handleRevoke}
      />
    </div>
  );
}
