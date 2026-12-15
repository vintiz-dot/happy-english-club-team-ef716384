import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Section, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { PayRateHistory } from "@/components/admin/staff/PayRateHistory";

export function TAProfileEditForm({ ta }: { ta: any }) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState(ta?.full_name || "");
  const [email, setEmail] = useState(ta?.email || "");
  const [phone, setPhone] = useState(ta?.phone || "");
  const [bio, setBio] = useState(ta?.bio || "");
  const [isActive, setIsActive] = useState(ta?.is_active ?? true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (ta) {
      setFullName(ta.full_name || "");
      setEmail(ta.email || "");
      setPhone(ta.phone || "");
      setBio(ta.bio || "");
      setIsActive(ta.is_active ?? true);
    }
  }, [ta]);

  const handleSave = async () => {
    if (!ta?.id) return;
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("teaching_assistants")
        .update({
          full_name: fullName,
          email,
          phone,
          bio,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ta.id);
      if (error) throw error;
      toast.success("Teaching assistant updated");
      queryClient.invalidateQueries({ queryKey: ["teaching-assistants"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-profile", "assistant", ta.id] });
    } catch (error: any) {
      toast.error(error?.message || "Failed to update teaching assistant");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <Section title="Profile details" description="Contact information, bio, and active status." size="md" divided={false}>
        <Surface padding="md" className="max-w-2xl space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ta-full-name">Full name</Label>
            <Input id="ta-full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ta-email">Email</Label>
              <Input id="ta-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ta-phone">Phone</Label>
              <Input id="ta-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ta-bio">Bio &amp; notes</Label>
            <Textarea id="ta-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="ta-active">Active</Label>
            <Switch id="ta-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
          <Button onClick={handleSave} disabled={isSaving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {isSaving ? "Saving..." : "Save changes"}
          </Button>
        </Surface>
      </Section>

      <Section title="Pay rate" description="Effective-dated rate history for payroll." size="md" divided={false}>
        <Surface padding="md" className="max-w-2xl">
          <PayRateHistory staffId={ta.id} staffType="assistant" staff={ta} />
        </Surface>
      </Section>
    </div>
  );
}
