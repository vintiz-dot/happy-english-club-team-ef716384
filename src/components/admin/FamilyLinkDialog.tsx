import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Link as LinkIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { StatusBadge } from "@/components/aurelia";
import { LinkedUserPanel } from "@/components/admin/profile/LinkedUserPanel";

interface FamilyLinkDialogProps {
  family: any;
  onClose: () => void;
  onSuccess?: () => void;
}

export function FamilyLinkDialog({ family, onClose, onSuccess }: FamilyLinkDialogProps) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState("");

  const { data: users, isLoading } = useQuery({
    queryKey: ["users-for-family-link"],
    queryFn: async () => {
      const response = await supabase.functions.invoke("manage-admin-users", {
        body: { action: "listUsers" },
      });

      if (response.error) throw response.error;
      return response.data.users;
    },
  });

  const linkMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await supabase.functions.invoke("manage-admin-users", {
        body: { 
          action: "linkToFamily", 
          userId: userId, 
          familyId: family.id 
        },
      });

      if (response.error) throw response.error;
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["family-detail", family.id] });
      queryClient.invalidateQueries({ queryKey: ["families-list"] });
      toast.success("Family linked to user successfully");
      onSuccess?.();
    },
    onError: (error: any) => {
      toast.error("Failed to link family: " + error.message);
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("families")
        .update({ primary_user_id: null })
        .eq("id", family.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["family-detail", family.id] });
      queryClient.invalidateQueries({ queryKey: ["families-list"] });
      toast.success("Family unlinked from user");
      onSuccess?.();
    },
    onError: (error: any) => {
      toast.error("Failed to unlink family: " + error.message);
    },
  });

  const handleLink = () => {
    if (!selectedUserId) {
      toast.error("Please select a user");
      return;
    }
    linkMutation.mutate(selectedUserId);
  };

  const handleUnlink = () => {
    if (window.confirm("Are you sure you want to unlink this family from the user account?")) {
      unlinkMutation.mutate();
    }
  };

  // Filter out already linked users
  const availableUsers = users?.filter((user: any) => {
    return !user.family || user.id === family.primary_user_id;
  });

  // Find currently linked user
  const linkedUser = users?.find((user: any) => user.id === family.primary_user_id);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Connect {family.name} to a user account</DialogTitle>
          <DialogDescription>
            Link this family to a registered account for portal access.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {family.primary_user_id && linkedUser && (
            <LinkedUserPanel
              email={linkedUser.email}
              roles={linkedUser.roles}
              onUnlink={handleUnlink}
              unlinking={unlinkMutation.isPending}
            />
          )}

          <div className="space-y-2">
            <Label htmlFor="user-select">User account</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger id="user-select">
                <SelectValue placeholder="Choose a user" />
              </SelectTrigger>
              <SelectContent>
                {isLoading ? (
                  <SelectItem value="loading" disabled>
                    Loading users...
                  </SelectItem>
                ) : availableUsers && availableUsers.length > 0 ? (
                  availableUsers.map((user: any) => (
                    <SelectItem key={user.id} value={user.id}>
                      <div className="flex w-full flex-wrap items-center gap-2">
                        <span className="break-all">{user.email}</span>
                        <span className="text-hec-caption text-hec-ink-soft">
                          {user.id.slice(0, 8)}
                        </span>
                        {user.roles?.length > 0 && (
                          <span className="flex gap-1">
                            {user.roles.map((role: string) => (
                              <StatusBadge key={role} icon={null}>
                                {role}
                              </StatusBadge>
                            ))}
                          </span>
                        )}
                      </div>
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="none" disabled>
                    No available users
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-hec-small">
              Linking a family allows the user to access all student records and information for this family through the parent portal.
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleLink}
            disabled={!selectedUserId || linkMutation.isPending}
          >
            {linkMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LinkIcon className="h-4 w-4" aria-hidden="true" />
            )}
            {linkMutation.isPending ? "Linking..." : "Link family"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
