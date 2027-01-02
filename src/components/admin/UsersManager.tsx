import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown, UserPlus } from "lucide-react";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState, FilterBar, RowActions, RowItem, RowList, Section, SkeletonRows, StatusBadge, Table, Tbody, Td, Th, Thead, Tr } from "@/components/aurelia";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

/** The house short date ("27 Nov 2026"); an unreadable date reads as a dash, never "Invalid Date". */
const shortDate = (iso: string | null | undefined) => {
  const d = iso ? dayjs(iso) : null;
  return d && d.isValid() ? d.format("D MMM YYYY") : "-";
};

/** An error carrying the function's own answer (code, approval offer), not supabase-js's "non-2xx". */
class FnError extends Error {
  code?: string;
  approval?: any;
  constructor(message: string, code?: string, approval?: any) {
    super(message);
    this.code = code;
    this.approval = approval;
  }
}

/** Call manage-admin-users and throw its own sentence on failure. */
async function callUsersFn(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("manage-admin-users", { body });
  if (data?.error) throw new FnError(String(data.error), data.code, data.approval);
  if (error) {
    let b: any = null;
    try { b = await (error as any).context?.json?.(); } catch { /* keep the generic message */ }
    if (b?.error) throw new FnError(String(b.error), b.code, b.approval);
    throw new FnError(error.message);
  }
  return data;
}

export function UsersManager() {
  const queryClient = useQueryClient();
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("");
  /** The account whose administrator role waits for a second administrator's approval. */
  const [grantFor, setGrantFor] = useState<{ userId: string; email: string } | null>(null);
  const [grantReason, setGrantReason] = useState("");
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantMsg, setGrantMsg] = useState<string | null>(null);
  /** An account that cannot be deleted, offered for blocking instead. */
  const [blockFor, setBlockFor] = useState<{ userId: string; email: string; why: string } | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState("");
  const [selectedFamily, setSelectedFamily] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  /** A teacher whose password is being set (2 Jan 2027: no mail leaves our server, so the admin sets it). */
  const [passwordFor, setPasswordFor] = useState<{ userId: string; email: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [isRoleOpen, setIsRoleOpen] = useState(false);
  const [deleteFor, setDeleteFor] = useState<{ userId: string; email: string } | null>(null);
  const [roleFilter, setRoleFilter] = useState("all");
  const [query, setQuery] = useState("");

  const { data: users, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("You are not signed in.");

      const response = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "listUsers" },
      });

      // functions.invoke gives a generic "non-2xx" message; the useful reason
      // (e.g. "Forbidden: Admin only") is in the response body. Without this,
      // every failure looked identical to "there are no users".
      if (response.error) {
        let detail = response.error.message;
        try {
          const body = await (response.error as any).context?.json?.();
          if (body?.error) detail = body.error;
        } catch { /* keep the generic message */ }
        throw new Error(detail);
      }
      if (response.data?.error) throw new Error(response.data.error);
      return (response.data?.users ?? []) as any[];
    },
  });

  const { data: teachers } = useQuery({
    queryKey: ["teachers-for-link"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, full_name, user_id")
        .is("user_id", null);
      if (error) throw error;
      return data;
    },
  });

  const { data: families } = useQuery({
    queryKey: ["families-for-link"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select("id, name, primary_user_id")
        .is("primary_user_id", null);
      if (error) throw error;
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: { email: string; password: string; role: string }) =>
      callUsersFn({ action: "create", email: data.email, password: data.password, role: data.role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User created successfully");
      setIsCreateOpen(false);
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserRole("");
    },
    onError: (error: any) => {
      toast.error("Failed to create user: " + error.message);
    },
  });

  const updateEmailMutation = useMutation({
    mutationFn: async (data: { userId: string; newEmail: string }) =>
      callUsersFn({ action: "updateEmail", userId: data.userId, newEmail: data.newEmail }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("Email updated successfully");
      setIsEditOpen(false);
    },
    onError: (error: any) => {
      toast.error("Failed to update email: " + error.message);
    },
  });

  const passwordMutation = useMutation({
    mutationFn: async (data: { userId: string; password: string }) => callUsersFn({ action: "setTeacherPassword", ...data }),
    onSuccess: (data: any) => {
      if (data?.signedOut) toast.success("New password set. Every device signed in with this account is signed out.");
      else toast.warning("New password set, but devices already signed in may stay signed in for a while.");
      setPasswordFor(null);
      setNewPassword("");
    },
    onError: (error: any) => { toast.error("The password was not changed: " + error.message); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (userId: string) => callUsersFn({ action: "delete", userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User deleted successfully");
    },
    onError: (error: any, userId: string) => {
      if (error instanceof FnError && (error.code === "has_history" || error.code === "family_login")) {
        setBlockFor({ userId, email: users?.find((u: any) => u.id === userId)?.email ?? "this account", why: error.message });
        return;
      }
      toast.error("Failed to delete user: " + error.message);
    },
  });

  const blockMutation = useMutation({
    mutationFn: async (userId: string) => callUsersFn({ action: "deactivate", userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("Sign-in blocked and roles removed; the account's history is kept");
      setBlockFor(null);
    },
    onError: (error: any) => {
      toast.error("Failed to block the account: " + error.message);
    },
  });

  const linkTeacherMutation = useMutation({
    mutationFn: async (data: { userId: string; teacherId: string }) =>
      callUsersFn({ action: "linkToTeacher", userId: data.userId, teacherId: data.teacherId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["teachers-for-link"] });
      toast.success("User linked to teacher successfully");
      setIsLinkOpen(false);
    },
    onError: (error: any) => {
      toast.error("Failed to link user: " + error.message);
    },
  });

  const linkFamilyMutation = useMutation({
    mutationFn: async (data: { userId: string; familyId: string }) =>
      callUsersFn({ action: "linkToFamily", userId: data.userId, familyId: data.familyId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["families-for-link"] });
      toast.success("User linked to family successfully");
      setIsLinkOpen(false);
    },
    onError: (error: any) => {
      toast.error("Failed to link user: " + error.message);
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async (data: { userId: string; role: string }) =>
      callUsersFn({ action: "updateRole", userId: data.userId, role: data.role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User role updated successfully");
      setIsRoleOpen(false);
    },
    onError: (error: any, data: { userId: string; role: string }) => {
      if (error instanceof FnError && error.code === "approval_required" && error.approval?.rpc === "grant_admin_role") {
        // nothing was changed: offer the grant request instead
        setIsRoleOpen(false);
        setGrantFor({ userId: data.userId, email: users?.find((u: any) => u.id === data.userId)?.email ?? "this account" });
        setGrantReason("");
        setGrantMsg(error.message);
        return;
      }
      toast.error("Failed to update role: " + error.message);
    },
  });

  const sendGrant = async () => {
    if (!grantFor || grantBusy || !checkReason(grantReason, REASON_MIN).ok) return;
    setGrantBusy(true);
    const r = await requestApproval("settings", "grant_admin_role", grantAdminParams(grantFor.userId, grantReason), null);
    setGrantBusy(false);
    if ("error" in r) {
      setGrantMsg(approvalErrorText(r.error.code, r.error.detail));
      return;
    }
    toast.success(`Sent for approval: ${grantFor.email} becomes an administrator once another administrator approves it in Automation, Approvals.`);
    setGrantFor(null);
  };

  const handleCreate = () => {
    if (!newUserEmail || !newUserPassword || !newUserRole) {
      toast.error("Email, password and role are required");
      return;
    }
    createMutation.mutate({ email: newUserEmail, password: newUserPassword, role: newUserRole });
  };

  const handleUpdateEmail = () => {
    if (!editEmail) {
      toast.error("Email is required");
      return;
    }
    updateEmailMutation.mutate({ userId: selectedUserId, newEmail: editEmail });
  };

  const handleLinkTeacher = () => {
    if (!selectedTeacher) {
      toast.error("Please select a teacher");
      return;
    }
    linkTeacherMutation.mutate({ userId: selectedUserId, teacherId: selectedTeacher });
  };

  const handleLinkFamily = () => {
    if (!selectedFamily) {
      toast.error("Please select a family");
      return;
    }
    linkFamilyMutation.mutate({ userId: selectedUserId, familyId: selectedFamily });
  };

  const handleUpdateRole = () => {
    if (!selectedRole) {
      toast.error("Please select a role");
      return;
    }
    updateRoleMutation.mutate({ userId: selectedUserId, role: selectedRole });
  };

  const selectedUser = users?.find((u: any) => u.id === selectedUserId);
  const selectedLabel = selectedUser?.email ?? "this account";

  const openEdit = (user: any) => {
    setSelectedUserId(user.id);
    setEditEmail(user.email);
    setIsEditOpen(true);
  };
  const openRole = (user: any) => {
    setSelectedUserId(user.id);
    setSelectedRole("");
    setIsRoleOpen(true);
  };
  const openLink = (user: any) => {
    setSelectedUserId(user.id);
    setSelectedTeacher("");
    setSelectedFamily("");
    setIsLinkOpen(true);
  };

  const rolesOf = (user: any) =>
    user.roles.length > 0 ? (
      <span className="flex flex-wrap gap-1">
        {user.roles.map((role: string) => (
          <StatusBadge key={role} tone={role === "admin" ? "brass" : "neutral"}>
            <span className="capitalize">{role}</span>
          </StatusBadge>
        ))}
      </span>
    ) : (
      <StatusBadge tone="warn">No role</StatusBadge>
    );

  const linkedOf = (user: any) =>
    user.teacher || user.family || (user.students || []).length > 0 ? (
      <span className="flex flex-col gap-0.5 whitespace-normal break-words text-hec-small">
        {user.teacher && <span>Teacher: {user.teacher.name}</span>}
        {user.family && <span>Family: {user.family.name}</span>}
        {(user.students || []).map((st: any) => (
          <span key={st.id}>Student: {st.name}</span>
        ))}
      </span>
    ) : (
      <span className="text-hec-small text-hec-ink-soft">Not linked</span>
    );

  // One visible action per row and the rest in a "More" menu, so a row fits at 375 px.
  // Each item opens the same dialog, through the same handler, as the four buttons did.
  const actionsOf = (user: any) => (
    <RowActions>
      <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => openRole(user)}>
        Change role<span className="sr-only"> for {user.email}</span>
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="min-h-hec-target gap-1">
            More<span className="sr-only"> actions for {user.email}</span>
            <ChevronDown className="h-4 w-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem className="min-h-hec-target" onSelect={() => openEdit(user)}>
            Change email
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-hec-target" onSelect={() => openLink(user)}>
            Link to a teacher or family
          </DropdownMenuItem>
          {user.roles.includes("teacher") && !user.roles.includes("admin") ? (
            <DropdownMenuItem className="min-h-hec-target" onSelect={() => { setNewPassword(""); setPasswordFor({ userId: user.id, email: user.email }); }}>
              Set a new password
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="min-h-hec-target text-hec-danger focus:text-hec-danger"
            onSelect={() => setDeleteFor({ userId: user.id, email: user.email })}
          >
            Delete account...
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </RowActions>
  );

  // Role filter and search (the screen filters the rows it already has; the read is unchanged).
  const shown = (users ?? []).filter((user: any) => {
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    if (roleFilter === "none" ? roles.length > 0 : roleFilter !== "all" && !roles.includes(roleFilter)) return false;
    const q = query.trim().toLowerCase();
    return !q || String(user.email ?? "").toLowerCase().includes(q);
  });
  const filtered = roleFilter !== "all" || query.trim() !== "";

  return (
    <Section
      divided={false}
      size="md"
      title="Sign-in accounts"
      description={
        !isError && users
          ? `Every login, whatever its role (${users.length} accounts): create one, change its role, block or delete it. Administrators lists only the logins that may open the admin area.`
          : "Every login, whatever its role. Administrators lists only the logins that may open the admin area."
      }
      action={
        <Button onClick={() => setIsCreateOpen(true)} className="w-full sm:w-auto">
          <UserPlus className="mr-2 h-4 w-4" aria-hidden />
          Create account
        </Button>
      }
    >
      {!isLoading && !isError && users && users.length > 0 ? (
        <FilterBar
          className="mb-4"
          query={query}
          onQueryChange={setQuery}
          searchLabel="Search by email"
          placeholder="name@example.com"
          resultCount={shown.length}
          formatResultCount={(n) => (n === 1 ? "1 account" : `${n} accounts`)}
          onReset={filtered ? () => { setQuery(""); setRoleFilter("all"); } : undefined}
        >
          <div className="space-y-1.5">
            <Label htmlFor="users-role-filter">Role</Label>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger id="users-role-filter" className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="admin">Administrators</SelectItem>
                <SelectItem value="teacher">Teachers</SelectItem>
                <SelectItem value="family">Families</SelectItem>
                <SelectItem value="student">Students</SelectItem>
                <SelectItem value="none">No role</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>
      ) : null}
      {isLoading ? (
        <SkeletonRows rows={5} label="Loading users" />
      ) : isError ? (
        /* An error used to fall through to "No users found", which made a
           permissions or server failure look like an empty database. */
        <ErrorState
          title="The users could not be loaded"
          body={(error as Error)?.message || "Unknown error"}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      ) : users && users.length > 0 && shown.length === 0 ? (
        <EmptyState
          kind="filtered"
          title="No account matches"
          body="Try another role or search, or reset the filters."
        />
      ) : users && users.length > 0 ? (
        <>
          <div className="hidden sm:block">
            <Table caption="Sign-in accounts">
              <Thead>
                <tr>
                  <Th>Email</Th>
                  <Th>Roles</Th>
                  <Th>Linked to</Th>
                  <Th>Created</Th>
                  <Th>Actions</Th>
                </tr>
              </Thead>
              <Tbody>
                {shown.map((user: any) => (
                  <Tr key={user.id}>
                    <Td className="whitespace-normal break-all font-medium">{user.email}</Td>
                    <Td>{rolesOf(user)}</Td>
                    <Td>{linkedOf(user)}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{shortDate(user.created_at)}</Td>
                    <Td>{actionsOf(user)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {shown.map((user: any) => (
              <RowItem
                key={user.id}
                title={<span className="break-all">{user.email}</span>}
                description={rolesOf(user)}
                fields={[
                  { label: "Linked to", value: linkedOf(user) },
                  { label: "Created", value: shortDate(user.created_at), numeric: true },
                ]}
                actions={actionsOf(user)}
              />
            ))}
          </RowList>
        </>
      ) : (
        <EmptyState kind="none" title="No users found" body="Create the first account with Create user." />
      )}

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create new user</DialogTitle>
            <DialogDescription>Creates a sign-in account with the role you choose.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="user@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-user-role">Role</Label>
              <Select value={newUserRole} onValueChange={setNewUserRole}>
                <SelectTrigger id="new-user-role">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="teacher">Teacher</SelectItem>
                  <SelectItem value="family">Family</SelectItem>
                  <SelectItem value="student">Student</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              {newUserRole === "admin" && (
                <p className="mt-1 text-hec-caption text-hec-ink-soft">
                  While two-administrator approval is on, an administrator account cannot be made here: create it with another role, then change its role to Admin and send that for approval.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreate} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create user"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change email</DialogTitle>
            <DialogDescription className="break-words">Account: {selectedLabel}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="edit-email">New email</Label>
            <Input
              id="edit-email"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button onClick={handleUpdateEmail} disabled={updateEmailMutation.isPending}>
              {updateEmailMutation.isPending ? "Updating..." : "Update email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordFor !== null} onOpenChange={(o) => { if (!o) { setPasswordFor(null); setNewPassword(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set a new password</DialogTitle>
            <DialogDescription className="break-words">
              For {passwordFor?.email}. Tell the teacher the new password yourself. Every device signed in with this account is signed out.
            </DialogDescription>
          </DialogHeader>
          <form
            id="teacher-password-form"
            className="space-y-1.5"
            onSubmit={(e) => { e.preventDefault(); if (passwordFor && newPassword.length >= 8) passwordMutation.mutate({ userId: passwordFor.userId, password: newPassword }); }}
          >
            <Label htmlFor="teacher-new-password">New password, at least 8 characters</Label>
            <Input id="teacher-new-password" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} minLength={8} maxLength={72}
              value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </form>
          <DialogFooter>
            <Button type="submit" form="teacher-password-form" disabled={passwordMutation.isPending || newPassword.length < 8}>
              {passwordMutation.isPending ? "Setting..." : "Set password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isRoleOpen} onOpenChange={setIsRoleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription className="break-words">Account: {selectedLabel}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="change-user-role">New role</Label>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger id="change-user-role">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="teacher">Teacher</SelectItem>
                <SelectItem value="student">Student</SelectItem>
                <SelectItem value="family">Family</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button onClick={handleUpdateRole} disabled={updateRoleMutation.isPending}>
              {updateRoleMutation.isPending ? "Updating..." : "Update role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isLinkOpen} onOpenChange={setIsLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link user</DialogTitle>
            <DialogDescription className="break-words">
              Link {selectedLabel} to a teacher or family record. Only records with no login yet are listed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="link-teacher">Link to teacher</Label>
              <Select value={selectedTeacher} onValueChange={setSelectedTeacher}>
                <SelectTrigger id="link-teacher">
                  <SelectValue placeholder="Select teacher" />
                </SelectTrigger>
                <SelectContent>
                  {teachers?.map((teacher) => (
                    <SelectItem key={teacher.id} value={teacher.id}>
                      {teacher.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleLinkTeacher}
                className="mt-2"
                disabled={!selectedTeacher}
                size="sm"
              >
                Link to teacher
              </Button>
            </div>
            <div>
              <Label htmlFor="link-family">Link to family</Label>
              <Select value={selectedFamily} onValueChange={setSelectedFamily}>
                <SelectTrigger id="link-family">
                  <SelectValue placeholder="Select family" />
                </SelectTrigger>
                <SelectContent>
                  {families?.map((family) => (
                    <SelectItem key={family.id} value={family.id}>
                      {family.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleLinkFamily}
                className="mt-2"
                disabled={!selectedFamily}
                size="sm"
              >
                Link to family
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDestructiveDialog
        open={deleteFor !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteFor(null);
        }}
        title={deleteFor ? `Delete ${deleteFor.email}?` : "Delete this user?"}
        description="The sign-in account is removed and this cannot be undone. If the account has history, the system will refuse and offer to block sign-in instead."
        keepLabel="Keep account"
        actionLabel="Delete account"
        busyLabel="Deleting..."
        onConfirm={() => {
          if (deleteFor) deleteMutation.mutate(deleteFor.userId);
        }}
      />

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

      <AlertDialog open={!!blockFor} onOpenChange={(o) => { if (!o && !blockMutation.isPending) setBlockFor(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Block {blockFor?.email} instead?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {blockFor?.why} Blocking stops this login from signing in and removes all its roles.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={blockMutation.isPending}>Keep the account as it is</AlertDialogCancel>
            <Button variant="destructive" onClick={() => blockFor && blockMutation.mutate(blockFor.userId)} disabled={blockMutation.isPending}>
              Block sign-in
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
