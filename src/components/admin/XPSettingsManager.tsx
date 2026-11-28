import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { EmptyState, ErrorState, RowItem, RowList, Section, SkeletonRows, StatusBadge, Table, Tbody, Td, TdNum, Th, Thead, Tr, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

export function XPSettingsManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPoints, setEditPoints] = useState<number>(0);
  const [showAddQuest, setShowAddQuest] = useState(false);
  const [questToDelete, setQuestToDelete] = useState<{ id: string; name: string } | null>(null);
  const [newQuest, setNewQuest] = useState({
    name: "",
    description: "",
    points: 10,
    icon: "⭐",
    category: "general",
  });

  // Fetch XP settings
  const { data: xpSettings, isLoading: loadingSettings, isError: settingsFailed, refetch: refetchSettings, isFetching: fetchingSettings } = useQuery({
    queryKey: ["xp-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("xp_settings")
        .select("*")
        .order("category", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  // Fetch custom quests
  const { data: customQuests, isLoading: loadingQuests, isError: questsFailed, refetch: refetchQuests, isFetching: fetchingQuests } = useQuery({
    queryKey: ["custom-quests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("custom_quests")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Update XP setting mutation
  const updateSettingMutation = useMutation({
    mutationFn: async ({ id, points, is_active }: { id: string; points?: number; is_active?: boolean }) => {
      const updateData: Record<string, unknown> = {};
      if (points !== undefined) updateData.points = points;
      if (is_active !== undefined) updateData.is_active = is_active;
      
      const { error } = await supabase
        .from("xp_settings")
        .update(updateData)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["xp-settings"] });
      toast({ title: "Setting updated", description: "XP setting has been saved." });
      setEditingId(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Create quest mutation
  const createQuestMutation = useMutation({
    mutationFn: async (quest: typeof newQuest) => {
      const { error } = await supabase.from("custom_quests").insert([quest]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["custom-quests"] });
      toast({ title: "Quest created", description: "New quest has been added." });
      setShowAddQuest(false);
      setNewQuest({ name: "", description: "", points: 10, icon: "⭐", category: "general" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Delete quest mutation
  const deleteQuestMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("custom_quests").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["custom-quests"] });
      toast({ title: "Quest deleted", description: "Quest has been removed." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Toggle quest active status
  const toggleQuestMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("custom_quests")
        .update({ is_active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["custom-quests"] });
    },
  });

  const emojiOptions = ["⭐", "🎯", "🏆", "💎", "🔥", "⚡", "🎮", "📚", "🎓", "🌟", "💪", "🚀"];

  const pointsOf = (setting: any) =>
    editingId === setting.id ? (
      <Input
        type="number"
        value={editPoints}
        onChange={(e) => setEditPoints(Number(e.target.value))}
        aria-label={`Points for ${setting.setting_name}`}
        className="w-24 tabular-nums"
      />
    ) : (
      <span className="font-semibold tabular-nums text-hec-ink">{setting.points}</span>
    );

  const activeOf = (setting: any) => (
    <span className="inline-flex items-center gap-2">
      <Switch
        aria-label={`${setting.setting_name} active`}
        checked={setting.is_active}
        onCheckedChange={(checked) =>
          updateSettingMutation.mutate({ id: setting.id, is_active: checked })
        }
      />
      <span className="text-hec-caption text-hec-ink-soft">{setting.is_active ? "On" : "Off"}</span>
    </span>
  );

  const editOf = (setting: any) =>
    editingId === setting.id ? (
      <span className="inline-flex gap-2">
        <Button
          size="sm"
          className="min-h-hec-target"
          onClick={() => updateSettingMutation.mutate({ id: setting.id, points: editPoints })}
          disabled={updateSettingMutation.isPending}
        >
          {updateSettingMutation.isPending ? "Saving..." : "Save points"}
          <span className="sr-only"> for {setting.setting_name}</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-h-hec-target"
          disabled={updateSettingMutation.isPending}
          onClick={() => setEditingId(null)}
        >
          Cancel
        </Button>
      </span>
    ) : (
      <Button
        size="sm"
        variant="outline"
        className="min-h-hec-target"
        onClick={() => {
          setEditingId(setting.id);
          setEditPoints(setting.points);
        }}
      >
        Edit points<span className="sr-only"> for {setting.setting_name}</span>
      </Button>
    );

  const deleteOf = (quest: any) => (
    <Button
      size="sm"
      variant="destructive-quiet"
      className="min-h-hec-target"
      onClick={() => setQuestToDelete({ id: quest.id, name: quest.name })}
    >
      Delete<span className="sr-only"> quest {quest.name}</span>
    </Button>
  );

  const questActive = (quest: any) => (
    <span className="inline-flex items-center gap-2">
      <Switch
        aria-label={`${quest.name} active`}
        checked={quest.is_active}
        onCheckedChange={(checked) =>
          toggleQuestMutation.mutate({ id: quest.id, is_active: checked })
        }
      />
      <span className="text-hec-caption text-hec-ink-soft">{quest.is_active ? "On" : "Off"}</span>
    </span>
  );

  return (
    <Section
      divided={false}
      size="md"
      title="XP and quest settings"
      description="Point values for events, and custom quests for students. Saving a points value updates that setting; the Active switch turns a setting or quest on or off at once."
    >
      <UnderlineTabs
        label="XP views"
        defaultValue="settings"
        items={[
          { value: "settings", label: "What earns what", count: xpSettings?.length },
          { value: "quests", label: "Custom quests", count: customQuests?.length },
        ]}
      >
        <UnderlineTabsContent value="settings">
          {loadingSettings ? (
            <SkeletonRows rows={6} label="Loading XP settings" />
          ) : settingsFailed ? (
            <ErrorState
              title="The XP settings could not be loaded"
              body="Nothing was changed. Try again."
              onRetry={() => refetchSettings()}
              retrying={fetchingSettings}
            />
          ) : !xpSettings || xpSettings.length === 0 ? (
            <EmptyState kind="none" title="No XP settings" body="There are no point rules to show." />
          ) : (
            <>
              <div className="hidden sm:block">
                <Table caption="What earns what">
                  <Thead>
                    <tr>
                      <Th>Category</Th>
                      <Th>Setting</Th>
                      <Th>Description</Th>
                      <Th numeric>Points</Th>
                      <Th>Active</Th>
                      <Th>Action</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {xpSettings.map((setting) => (
                      <Tr key={setting.id}>
                        <Td>
                          <StatusBadge tone="neutral" icon={null}>{setting.category}</StatusBadge>
                        </Td>
                        <Td className="whitespace-normal font-medium">{setting.setting_name}</Td>
                        <Td className="whitespace-normal text-hec-ink-soft">{setting.description}</Td>
                        <TdNum>{pointsOf(setting)}</TdNum>
                        <Td>{activeOf(setting)}</Td>
                        <Td>{editOf(setting)}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden">
                {xpSettings.map((setting) => (
                  <RowItem
                    key={setting.id}
                    title={setting.setting_name}
                    description={setting.description}
                    trailing={<StatusBadge tone="neutral" icon={null}>{setting.category}</StatusBadge>}
                    fields={[
                      { label: "Points", value: pointsOf(setting), numeric: true },
                      { label: "Active", value: activeOf(setting) },
                    ]}
                    actions={editOf(setting)}
                  />
                ))}
              </RowList>
            </>
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="quests">
          <div className="mb-4 flex justify-end">
            <Button onClick={() => setShowAddQuest(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              Add quest
            </Button>
          </div>
              <Dialog open={showAddQuest} onOpenChange={setShowAddQuest}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create new quest</DialogTitle>
                    <DialogDescription>Adds a custom quest with the points and category you choose.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="quest-icon">Icon</Label>
                      <Select value={newQuest.icon} onValueChange={(v) => setNewQuest({ ...newQuest, icon: v })}>
                        <SelectTrigger id="quest-icon">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {emojiOptions.map((emoji) => (
                            <SelectItem key={emoji} value={emoji}>
                              {emoji}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="quest-name">Name</Label>
                      <Input
                        id="quest-name"
                        value={newQuest.name}
                        onChange={(e) => setNewQuest({ ...newQuest, name: e.target.value })}
                        placeholder="Quest name"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="quest-description">Description</Label>
                      <Textarea
                        id="quest-description"
                        value={newQuest.description}
                        onChange={(e) => setNewQuest({ ...newQuest, description: e.target.value })}
                        placeholder="How to complete this quest"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="quest-points">Points</Label>
                      <Input
                        id="quest-points"
                        type="number"
                        className="tabular-nums"
                        value={newQuest.points}
                        onChange={(e) => setNewQuest({ ...newQuest, points: Number(e.target.value) })}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="quest-category">Category</Label>
                      <Select value={newQuest.category} onValueChange={(v) => setNewQuest({ ...newQuest, category: v })}>
                        <SelectTrigger id="quest-category">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general">General</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="homework">Homework</SelectItem>
                          <SelectItem value="participation">Participation</SelectItem>
                          <SelectItem value="achievements">Achievements</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button
                      onClick={() => createQuestMutation.mutate(newQuest)}
                      disabled={!newQuest.name || createQuestMutation.isPending}
                    >
                      Create quest
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

          {loadingQuests ? (
            <SkeletonRows rows={4} label="Loading quests" />
          ) : questsFailed ? (
            <ErrorState
              title="The quests could not be loaded"
              body="Nothing was changed. Try again."
              onRetry={() => refetchQuests()}
              retrying={fetchingQuests}
            />
          ) : !customQuests || customQuests.length === 0 ? (
            <EmptyState kind="none" title="No custom quests yet" body="Create one with Add quest." />
          ) : (
            <>
              <div className="hidden sm:block">
                <Table caption="Custom quests">
                  <Thead>
                    <tr>
                      <Th>Icon</Th>
                      <Th>Name</Th>
                      <Th>Description</Th>
                      <Th numeric>Points</Th>
                      <Th>Category</Th>
                      <Th>Active</Th>
                      <Th>Actions</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {customQuests.map((quest) => (
                      <Tr key={quest.id}>
                        <Td className="text-2xl" aria-hidden>{quest.icon}</Td>
                        <Td className="whitespace-normal break-words font-medium">{quest.name}</Td>
                        <Td className="whitespace-normal text-hec-ink-soft">{quest.description}</Td>
                        <TdNum>{quest.points} XP</TdNum>
                        <Td>
                          <StatusBadge tone="neutral" icon={null}>{quest.category}</StatusBadge>
                        </Td>
                        <Td>{questActive(quest)}</Td>
                        <Td>{deleteOf(quest)}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden">
                {customQuests.map((quest) => (
                  <RowItem
                    key={quest.id}
                    title={quest.name}
                    description={quest.description}
                    leading={<span aria-hidden className="text-2xl">{quest.icon}</span>}
                    trailing={<StatusBadge tone="neutral" icon={null}>{quest.category}</StatusBadge>}
                    fields={[
                      { label: "Points", value: `${quest.points} XP`, numeric: true },
                      { label: "Active", value: questActive(quest) },
                    ]}
                    actions={deleteOf(quest)}
                  />
                ))}
              </RowList>
            </>
          )}
        </UnderlineTabsContent>
      </UnderlineTabs>

      <ConfirmDestructiveDialog
        open={questToDelete !== null}
        onOpenChange={(next) => {
          if (!next) setQuestToDelete(null);
        }}
        title={questToDelete ? `Delete the quest "${questToDelete.name}"?` : "Delete this quest?"}
        description="The quest is removed for everyone and cannot be restored."
        keepLabel="Keep quest"
        actionLabel="Delete quest"
        busyLabel="Deleting..."
        onConfirm={() => {
          if (questToDelete) deleteQuestMutation.mutate(questToDelete.id);
        }}
      />
    </Section>
  );
}
