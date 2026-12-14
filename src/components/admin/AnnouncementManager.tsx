import { useState } from "react";
import { useAdminAnnouncements, type Announcement } from "@/hooks/useAnnouncements";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Upload, Users } from "lucide-react";
import { format } from "date-fns";
import { EmptyState, ErrorState, Page, PageHeader, RowActions, RowItem, RowList, SkeletonRows, StatusBadge, Table, Tbody, Td, Th, Thead, Tr } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { ZaloBroadcastPanel } from "@/components/admin/announcements/ZaloBroadcastPanel";
import { PreClassHomeworkPanel } from "@/components/admin/announcements/PreClassHomeworkPanel";

const DISPLAY_TYPES = [
  { value: "banner", label: "Banner" },
  { value: "popup", label: "Popup" },
  { value: "sticky_header", label: "Sticky Header" },
  { value: "footer_bar", label: "Footer Bar" },
  { value: "splash", label: "Full-Screen Splash" },
  { value: "toast", label: "Toast" },
];

const AUDIENCES = [
  { value: "everyone", label: "Everyone" },
  { value: "authenticated", label: "All Logged-in Users" },
  { value: "students", label: "Students Only" },
  { value: "teachers", label: "Teachers Only" },
  { value: "families", label: "Families Only" },
  { value: "paying_students", label: "Paying Students" },
];

const PLACEMENTS = [
  { value: "both", label: "Both (Before & After Login)" },
  { value: "before_login", label: "Before Login Only" },
  { value: "after_login", label: "After Login Only" },
];

interface FormState {
  title: string;
  body: string;
  image_url: string;
  display_type: string;
  priority: number;
  target_audience: string;
  placement: string;
  starts_at: string;
  expires_at: string;
  is_active: boolean;
  is_dismissible: boolean;
  style_bg: string;
  style_text: string;
  style_animation: string;
  class_scope: "all" | "specific";
  target_class_ids: string[];
  student_scope: "all" | "specific";
  target_student_ids: string[];
}

const defaultForm: FormState = {
  title: "",
  body: "",
  image_url: "",
  display_type: "banner",
  priority: 0,
  target_audience: "everyone",
  placement: "both",
  starts_at: "",
  expires_at: "",
  is_active: true,
  is_dismissible: true,
  style_bg: "",
  style_text: "",
  style_animation: "",
  class_scope: "all",
  target_class_ids: [],
  student_scope: "all",
  target_student_ids: [],
};

export const AnnouncementManager = () => {
  const { announcements, isLoading, create, update, remove, toggle, isCreating, isUpdating } = useAdminAnnouncements();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // The hook does not report a failed read, so watch the same cache entry it
  // fills (enabled: false means this observer never fetches by itself).
  const feed = useQuery({ queryKey: ["admin_announcements"], enabled: false });
  const feedFailed = feed.isError;
  const [dialogOpen, setDialogOpen] = useState(false);
  // The announcement whose trash icon was pressed: deleted only on confirm.
  const [confirmDelete, setConfirmDelete] = useState<Announcement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<"app" | "zalo" | "preclass">("app");

  // Fetch classes and students for targeting
  const { data: allClasses = [] } = useQuery({
    queryKey: ["admin-all-classes"],
    queryFn: async () => {
      const { data } = await supabase.from("classes").select("id, name").eq("is_active", true).order("name");
      return data ?? [];
    },
  });

  const { data: allStudents = [] } = useQuery({
    queryKey: ["admin-all-students-for-announcements", form.target_class_ids],
    queryFn: async () => {
      let query = supabase.from("students").select("id, full_name, enrollments(class_id)").eq("is_active", true).order("full_name");
      const { data } = await query;
      if (!data) return [];
      // If specific classes selected, filter students enrolled in those classes
      if (form.class_scope === "specific" && form.target_class_ids.length > 0) {
        return data.filter((s: any) =>
          (s.enrollments ?? []).some((e: any) => form.target_class_ids.includes(e.class_id))
        );
      }
      return data;
    },
    enabled: activeTab === "zalo" || form.target_audience === "students" || form.target_audience === "paying_students",
  });

  const resetForm = () => {
    setForm(defaultForm);
    setEditingId(null);
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (a: Announcement) => {
    setEditingId(a.id);
    const classIds = a.target_class_ids ?? [];
    const studentIds = a.target_student_ids ?? [];
    setForm({
      title: a.title,
      body: a.body,
      image_url: a.image_url || "",
      display_type: a.display_type,
      priority: a.priority,
      target_audience: a.target_audience,
      placement: a.placement,
      starts_at: a.starts_at ? a.starts_at.slice(0, 16) : "",
      expires_at: a.expires_at ? a.expires_at.slice(0, 16) : "",
      is_active: a.is_active,
      is_dismissible: a.is_dismissible,
      style_bg: a.style_config?.bg || "",
      style_text: a.style_config?.text || "",
      style_animation: a.style_config?.animation || "",
      class_scope: classIds.length > 0 ? "specific" : "all",
      target_class_ids: classIds,
      student_scope: studentIds.length > 0 ? "specific" : "all",
      target_student_ids: studentIds,
    });
    setDialogOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("announcements").upload(path, file);
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from("announcements").getPublicUrl(path);
      setForm((f) => ({ ...f, image_url: publicUrl }));
      toast.success("Image uploaded");
    } catch (err: any) {
      toast.error("Upload failed", { description: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    const styleConfig: Record<string, string> = {};
    if (form.style_bg) styleConfig.bg = form.style_bg;
    if (form.style_text) styleConfig.text = form.style_text;
    if (form.style_animation) styleConfig.animation = form.style_animation;

    const payload: any = {
      title: form.title,
      body: form.body,
      image_url: form.image_url || null,
      display_type: form.display_type,
      priority: form.priority,
      target_audience: form.target_audience,
      placement: form.placement,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      is_active: form.is_active,
      is_dismissible: form.is_dismissible,
      style_config: styleConfig,
      target_class_ids: (form.target_audience === "students" || form.target_audience === "paying_students") && form.class_scope === "specific" ? form.target_class_ids : [],
      target_student_ids: (form.target_audience === "students" || form.target_audience === "paying_students") && form.student_scope === "specific" ? form.target_student_ids : [],
    };

    try {
      if (editingId) {
        await update({ id: editingId, ...payload });
        toast.success("Announcement updated");
      } else {
        await create({ ...payload, created_by: user!.id });
        toast.success("Announcement created");
      }
      setDialogOpen(false);
      resetForm();
    } catch (err: any) {
      toast.error("Error", { description: err.message });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await remove(id);
      toast.success("Announcement deleted");
    } catch (err: any) {
      toast.error("Error", { description: err.message });
    }
  };

  const getStatusBadge = (a: Announcement) => {
    const now = new Date();
    if (!a.is_active) return <StatusBadge tone="neutral">Disabled</StatusBadge>;
    if (a.expires_at && new Date(a.expires_at) < now) return <StatusBadge tone="neutral">Expired</StatusBadge>;
    if (a.starts_at && new Date(a.starts_at) > now) return <StatusBadge tone="warn">Scheduled</StatusBadge>;
    return <StatusBadge tone="success">Live</StatusBadge>;
  };

  const audienceLabel = (a: Announcement) =>
    AUDIENCES.find((x) => x.value === a.target_audience)?.label ?? a.target_audience.replace("_", " ");

  const typeLabel = (a: Announcement) =>
    DISPLAY_TYPES.find((x) => x.value === a.display_type)?.label ?? a.display_type.replace("_", " ");

  const scheduleLabel = (a: Announcement) =>
    a.starts_at || a.expires_at
      ? `${a.starts_at ? format(new Date(a.starts_at), "MMM d, yyyy HH:mm") : "Now"} to ${a.expires_at ? format(new Date(a.expires_at), "MMM d, yyyy HH:mm") : "forever"}`
      : "Always on";

  const rowActions = (a: Announcement) => (
    <RowActions>
      <Button
        variant="outline"
        size="sm"
        className="min-h-hec-target"
        onClick={() => toggle({ id: a.id, is_active: !a.is_active })}
      >
        {a.is_active ? "Disable" : "Enable"}
        <span className="sr-only"> {a.title}</span>
      </Button>
      <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => openEdit(a)}>
        Edit<span className="sr-only"> {a.title}</span>
      </Button>
      <Button variant="destructive-quiet" size="sm" className="min-h-hec-target" onClick={() => setConfirmDelete(a)}>
        Delete<span className="sr-only"> {a.title}</span>
      </Button>
    </RowActions>
  );

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="Settings"
        title="Announcements & Parent Messages"
        description="Site-wide notices, custom Zalo Bot messages to parents, and the 2-hour pre-class homework & materials reminder."
        meta={!isLoading && !feedFailed && activeTab === "app" ? <span>{announcements.length} announcements</span> : undefined}
        actions={
          activeTab === "app" ? (
            <Button onClick={openCreate} className="w-full gap-2 sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden /> New announcement
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Announcement channels">
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "app"}
          variant={activeTab === "app" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("app")}
        >
          App announcements
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "zalo"}
          variant={activeTab === "zalo" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("zalo")}
        >
          Message parents (Zalo Bot)
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "preclass"}
          variant={activeTab === "preclass" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("preclass")}
        >
          Pre-class check &amp; 2h reminders
        </Button>
      </div>

      {activeTab === "zalo" ? (
        <ZaloBroadcastPanel classes={allClasses} students={allStudents} />
      ) : activeTab === "preclass" ? (
        <PreClassHomeworkPanel />
      ) : isLoading ? (
        <SkeletonRows rows={4} label="Loading announcements" />
      ) : feedFailed ? (
        <ErrorState
          title="The announcements could not be loaded"
          body="Nothing was changed. Try again."
          onRetry={() => queryClient.invalidateQueries({ queryKey: ["admin_announcements"] })}
        />
      ) : announcements.length === 0 ? (
        <EmptyState
          kind="none"
          title="No announcements yet"
          body="Create one to show a notice to students, teachers or families."
          action={<Button onClick={openCreate}>New announcement</Button>}
        />
      ) : (
        <>
          <div className="hidden sm:block">
            <Table caption="Announcements">
              <Thead>
                <tr>
                  <Th>Title</Th>
                  <Th>Audience</Th>
                  <Th>Schedule</Th>
                  <Th>State</Th>
                  <Th>Actions</Th>
                </tr>
              </Thead>
              <Tbody>
                {announcements.map((a) => (
                  <Tr key={a.id}>
                    <Td className="whitespace-normal break-words font-medium">
                      {a.title}
                      <span className="block text-hec-caption font-normal text-hec-ink-soft">{typeLabel(a)}</span>
                    </Td>
                    <Td className="whitespace-normal">{audienceLabel(a)}</Td>
                    <Td className="whitespace-normal tabular-nums">{scheduleLabel(a)}</Td>
                    <Td>{getStatusBadge(a)}</Td>
                    <Td>{rowActions(a)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {announcements.map((a) => (
              <RowItem
                key={a.id}
                title={a.title}
                description={typeLabel(a)}
                trailing={getStatusBadge(a)}
                fields={[
                  { label: "Audience", value: audienceLabel(a) },
                  { label: "Schedule", value: scheduleLabel(a), numeric: true },
                ]}
                actions={rowActions(a)}
              />
            ))}
          </RowList>
        </>
      )}

      <ConfirmDestructiveDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => { if (!open) setConfirmDelete(null); }}
        title="Delete the announcement?"
        description={<>&ldquo;{confirmDelete?.title}&rdquo; stops showing to everyone it was meant for, and is deleted. This cannot be undone.</>}
        keepLabel="Keep the announcement"
        actionLabel="Delete the announcement"
        busyLabel="Deleting..."
        onConfirm={() => (confirmDelete ? handleDelete(confirmDelete.id) : undefined)}
      />

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="break-words">{editingId ? "Edit announcement" : "New announcement"}</DialogTitle>
            <DialogDescription>
              Choose who sees it and when. Nothing shows until you save it with Active on.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="ann-title">Title</Label>
              <Input id="ann-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Announcement title" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ann-body">Body (HTML supported)</Label>
              <Textarea id="ann-body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Announcement content…" rows={4} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ann-image">Image</Label>
              <div className="flex items-center gap-3">
                <Input id="ann-image" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="Image URL (or upload)" className="flex-1" />
                <label className="shrink-0">
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                  <Button variant="outline" size="sm" asChild disabled={uploading}>
                    <span><Upload className="h-3.5 w-3.5 mr-1" />{uploading ? "…" : "Upload"}</span>
                  </Button>
                </label>
              </div>
              {form.image_url && (
                <img src={form.image_url} alt="Preview" className="mt-2 h-20 rounded-hec-md object-cover" />
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ann-type">Display Type</Label>
                <Select value={form.display_type} onValueChange={(v) => setForm({ ...form, display_type: v })}>
                  <SelectTrigger id="ann-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DISPLAY_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ann-priority">Priority</Label>
                <Input id="ann-priority" type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: parseInt(e.target.value) || 0 })} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ann-audience">Target Audience</Label>
                <Select value={form.target_audience} onValueChange={(v) => setForm({ ...form, target_audience: v })}>
                  <SelectTrigger id="ann-audience"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {AUDIENCES.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ann-placement">Placement</Label>
                <Select value={form.placement} onValueChange={(v) => setForm({ ...form, placement: v })}>
                  <SelectTrigger id="ann-placement"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PLACEMENTS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Class & Student targeting — shown for student audiences */}
            {(form.target_audience === "students" || form.target_audience === "paying_students") && (
              <div className="space-y-4 rounded-hec-lg border border-hec-line bg-hec-sunken p-4">
                <p className="flex items-center gap-2 text-hec-small font-medium text-hec-ink-soft">
                  <Users className="h-4 w-4" aria-hidden="true" /> Targeting Options
                </p>

                {/* Class scope */}
                <div className="space-y-2">
                  <Label htmlFor="ann-class-scope">Class Filter</Label>
                  <Select value={form.class_scope} onValueChange={(v) => setForm({ ...form, class_scope: v as "all" | "specific", target_class_ids: [], target_student_ids: [], student_scope: "all" })}>
                    <SelectTrigger id="ann-class-scope"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Classes</SelectItem>
                      <SelectItem value="specific">Specific Classes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {form.class_scope === "specific" && (
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-surface p-2">
                    {allClasses.map((cls) => (
                      <label key={cls.id} className="flex min-h-hec-target cursor-pointer items-center gap-3 rounded-hec-sm px-2 py-2 text-hec-small text-hec-ink hover:bg-hec-sunken">
                        <Checkbox
                          checked={form.target_class_ids.includes(cls.id)}
                          onCheckedChange={(checked) => {
                            setForm((f) => ({
                              ...f,
                              target_class_ids: checked
                                ? [...f.target_class_ids, cls.id]
                                : f.target_class_ids.filter((id) => id !== cls.id),
                              target_student_ids: [],
                              student_scope: "all",
                            }));
                          }}
                        />
                        <span className="min-w-0 whitespace-normal break-words hyphens-none">{cls.name}</span>
                      </label>
                    ))}
                  </div>
                )}

                {/* Student scope */}
                <div className="space-y-2">
                  <Label htmlFor="ann-student-scope">Student Filter</Label>
                  <Select value={form.student_scope} onValueChange={(v) => setForm({ ...form, student_scope: v as "all" | "specific", target_student_ids: [] })}>
                    <SelectTrigger id="ann-student-scope"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Students{form.class_scope === "specific" ? " (in selected classes)" : ""}</SelectItem>
                      <SelectItem value="specific">Specific Students</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {form.student_scope === "specific" && (
                  <div className="max-h-48 space-y-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-surface p-2">
                    {allStudents.length === 0 ? (
                      <p className="py-2 text-center text-hec-caption text-hec-ink-soft">No students found</p>
                    ) : allStudents.map((s: any) => (
                      <label key={s.id} className="flex min-h-hec-target cursor-pointer items-center gap-3 rounded-hec-sm px-2 py-2 text-hec-small text-hec-ink hover:bg-hec-sunken">
                        <Checkbox
                          checked={form.target_student_ids.includes(s.id)}
                          onCheckedChange={(checked) => {
                            setForm((f) => ({
                              ...f,
                              target_student_ids: checked
                                ? [...f.target_student_ids, s.id]
                                : f.target_student_ids.filter((id) => id !== s.id),
                            }));
                          }}
                        />
                        <span className="min-w-0 whitespace-normal break-words hyphens-none">{s.full_name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ann-starts">Starts At (optional)</Label>
                <Input id="ann-starts" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ann-expires">Expires At (optional)</Label>
                <Input id="ann-expires" type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
              </div>
            </div>

            {/* Style Config */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="ann-bg">Background Color</Label>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label="Pick the background colour" value={form.style_bg || "#7c3aed"} onChange={(e) => setForm({ ...form, style_bg: e.target.value })} className="h-11 w-11 shrink-0 cursor-pointer rounded-hec-sm border border-hec-line-strong bg-hec-raised" />
                  <Input id="ann-bg" value={form.style_bg} onChange={(e) => setForm({ ...form, style_bg: e.target.value })} placeholder="#hex" className="flex-1" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ann-text">Text Color</Label>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label="Pick the text colour" value={form.style_text || "#ffffff"} onChange={(e) => setForm({ ...form, style_text: e.target.value })} className="h-11 w-11 shrink-0 cursor-pointer rounded-hec-sm border border-hec-line-strong bg-hec-raised" />
                  <Input id="ann-text" value={form.style_text} onChange={(e) => setForm({ ...form, style_text: e.target.value })} placeholder="#hex" className="flex-1" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ann-animation">Animation</Label>
                <Select value={form.style_animation || "none"} onValueChange={(v) => setForm({ ...form, style_animation: v === "none" ? "" : v })}>
                  <SelectTrigger id="ann-animation"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="pulse">Pulse</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div className="flex min-h-hec-target items-center gap-2">
                <Switch id="active" checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
                <Label htmlFor="active">Active</Label>
              </div>
              <div className="flex min-h-hec-target items-center gap-2">
                <Switch id="dismissible" checked={form.is_dismissible} onCheckedChange={(v) => setForm({ ...form, is_dismissible: v })} />
                <Label htmlFor="dismissible">Dismissible</Label>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button className="w-full sm:w-auto" onClick={handleSubmit} disabled={isCreating || isUpdating}>
                {isCreating || isUpdating ? "Saving..." : editingId ? "Save changes" : "Create announcement"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Page>
  );
};
