/**
 * The "currently linked user" block that the student, teacher and family link
 * dialogs all show in the same place, with the same words. Presentation only:
 * the dialogs keep their own queries, writes and confirmations.
 */
import { Loader2, Unlink, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/aurelia";

export function LinkedUserPanel({
  email,
  userId,
  roles,
  onUnlink,
  unlinking,
}: {
  email: string;
  userId?: string;
  roles?: string[];
  onUnlink: () => void;
  unlinking: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint p-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-hec-leaf" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="text-hec-small font-medium text-hec-ink">Currently linked user</p>
          <p className="break-all text-hec-small text-hec-ink-soft">{email}</p>
          {userId ? <p className="text-hec-caption text-hec-ink-soft">ID: {userId.slice(0, 8)}...</p> : null}
          {roles && roles.length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-1">
              {roles.map((role) => (
                <StatusBadge key={role} icon={null}>
                  {role}
                </StatusBadge>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <Button size="sm" variant="destructive-quiet" onClick={onUnlink} disabled={unlinking}>
        {unlinking ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Unlink className="h-4 w-4" aria-hidden="true" />
        )}
        Unlink
      </Button>
    </div>
  );
}
