import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";

export function AccountInfoManager() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({
    org_name: '',
    org_address: '',
    bank_name: '',
    account_number: '',
    account_name: '',
    vietqr_storage_key: '',
  });
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saved" | "failed">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [confirmRemoveQr, setConfirmRemoveQr] = useState(false);

  useEffect(() => {
    fetchBankInfo();
  }, []);

  const fetchBankInfo = async () => {
    setLoadFailed(false);
    try {
      const { data, error } = await supabase
        .from('bank_info')
        .select('*')
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setFormData({
          org_name: data.org_name || 'Happy English Club',
          org_address: data.org_address || '',
          bank_name: data.bank_name || '',
          account_number: data.account_number || '',
          account_name: data.account_name || '',
          vietqr_storage_key: data.vietqr_storage_key || '',
        });
        
        // Load QR code preview if exists
        if (data.vietqr_storage_key) {
          const { data: urlData } = supabase.storage
            .from('qr-codes')
            .getPublicUrl(data.vietqr_storage_key);
          setQrPreviewUrl(urlData.publicUrl);
        }
      }
    } catch (error: any) {
      setLoadFailed(true);
      toast({
        title: "Error loading account info",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `qr-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('qr-codes')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('qr-codes')
        .getPublicUrl(fileName);

      setFormData({ ...formData, vietqr_storage_key: fileName });
      setQrPreviewUrl(urlData.publicUrl);

      toast({
        title: "Uploaded",
        description: "QR code uploaded successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error uploading",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveQr = async () => {
    if (!formData.vietqr_storage_key) return;

    try {
      const { error } = await supabase.storage
        .from('qr-codes')
        .remove([formData.vietqr_storage_key]);

      if (error) throw error;

      setFormData({ ...formData, vietqr_storage_key: '' });
      setQrPreviewUrl(null);

      toast({
        title: "Removed",
        description: "QR code removed successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error removing",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveState("idle");
    try {
      const { error } = await supabase
        .from('bank_info')
        .upsert({
          id: 1,
          ...formData,
          updated_at: new Date().toISOString(),
        });

      if (error) throw error;

      setSaveState("saved");
      toast({
        title: "Saved",
        description: "Account information updated successfully",
      });
    } catch (error: any) {
      setSaveState("failed");
      setSaveMessage(error.message);
      toast({
        title: "Error saving",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <SkeletonRows rows={4} label="Loading school payment details" />;
  }

  if (loadFailed) {
    return (
      <ErrorState
        title="The school payment details could not be loaded"
        body="Nothing was changed. Try again."
        onRetry={() => {
          setLoading(true);
          fetchBankInfo();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="org_name">Organisation name</Label>
          <Input
            id="org_name"
            value={formData.org_name}
            onChange={(e) => setFormData({ ...formData, org_name: e.target.value })}
            placeholder="Happy English Club"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="org_address">Organisation address</Label>
          <Textarea
            id="org_address"
            value={formData.org_address}
            onChange={(e) => setFormData({ ...formData, org_address: e.target.value })}
            placeholder="Enter your organization's address"
            rows={3}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="bank_name">Bank name</Label>
            <Input
              id="bank_name"
              value={formData.bank_name}
              onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
              placeholder="Sacombank"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="account_name">Account name</Label>
            <Input
              id="account_name"
              value={formData.account_name}
              onChange={(e) => setFormData({ ...formData, account_name: e.target.value })}
              placeholder="Nguyen Thi Thu Huong"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="account_number">Account number</Label>
          <Input
            id="account_number"
            className="tabular-nums"
            inputMode="numeric"
            value={formData.account_number}
            onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
            placeholder="020975679889"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="vietqr-file">VietQR code</Label>
          <div className="flex flex-col gap-3">
            {qrPreviewUrl ? (
              <div className="flex flex-wrap items-end gap-3">
                <img 
                  src={qrPreviewUrl} 
                  alt="QR Code Preview" 
                  className="h-32 w-32 rounded border border-hec-line object-contain"
                />
                <Button
                  type="button"
                  variant="destructive-quiet"
                  size="sm"
                  onClick={() => setConfirmRemoveQr(true)}
                >
                  Remove QR code
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Input
                  id="vietqr-file"
                  type="file"
                  accept="image/*"
                  onChange={handleQrUpload}
                  disabled={uploading}
                  className="flex-1"
                />
                {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              </div>
            )}
            <p className="text-hec-caption text-hec-ink-soft">
              {qrPreviewUrl
                ? "This QR code is printed on invoices so families can pay by scanning it."
                : "Choosing an image uploads it at once; it reaches invoices when you press Save changes."}
            </p>
          </div>
        </div>

        <p className="text-hec-caption text-hec-ink-soft">
          Saving replaces the school's payment details shown on invoices, for every family.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={handleSave} disabled={saving} className="w-full md:w-auto">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
          {saveState === "saved" && (
            <span role="status" className="text-hec-small text-hec-ink-soft">Saved.</span>
          )}
          {saveState === "failed" && (
            <span role="alert" className="text-hec-small text-hec-danger">Not saved: {saveMessage}</span>
          )}
        </div>

        <ConfirmDestructiveDialog
          open={confirmRemoveQr}
          onOpenChange={setConfirmRemoveQr}
          title="Remove the VietQR code?"
          description="The QR image is deleted from storage now and invoices will show no QR code until you upload another. The other details are not saved until you press Save changes."
          keepLabel="Keep the QR code"
          actionLabel="Remove QR code"
          busyLabel="Removing..."
          onConfirm={handleRemoveQr}
        />
    </div>
  );
}
