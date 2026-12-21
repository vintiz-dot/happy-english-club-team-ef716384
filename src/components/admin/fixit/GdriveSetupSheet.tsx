/**
 * Google Drive encrypted backup setup dialog for Admin > Fix it and Admin > Control center (17 Dec 2026).
 *
 * Lets an admin configure or update the Oracle lesson server's Google Drive credentials (Personal OAuth2 or
 * Workspace Shared Drive Service Account) plus the `age` public encryption key, and optionally trigger an
 * immediate encrypted upload (`sync_gdrive`) right after saving. Raw secrets never come back to the browser.
 */
import { useEffect, useState } from "react";
import { Check, CloudUpload, Copy, Download, KeyRound, Loader2, Trash2 } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { extractDriveFolderId, generateAgeKeyPair, isValidAgeRecipient, isValidAgeSecretKey, recipientFromAgeSecretKey, type AgeKeyPair } from "@/lib/ops/ageKeygen";
import { whenWords, type GdriveConfigStatus } from "@/lib/ops/backupCheck";
import { saveGdriveConfig } from "./backupData";

export interface GdriveSetupSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: GdriveConfigStatus | null | undefined;
  canSyncNow: boolean;
  onSaved: (next: GdriveConfigStatus, uploadNow: boolean) => Promise<void> | void;
}

export function GdriveSetupSheet({ open, onOpenChange, config, canSyncNow, onSaved }: GdriveSetupSheetProps) {
  const [mode, setMode] = useState<"oauth" | "sa">("oauth");
  const [recipient, setRecipient] = useState("");
  const [ageKey, setAgeKey] = useState("");
  const [clearAgeKey, setClearAgeKey] = useState(false);
  const [verifyOnBackup, setVerifyOnBackup] = useState(false);

  const [folderId, setFolderId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [refreshToken, setRefreshToken] = useState("");

  const [sharedDriveId, setSharedDriveId] = useState("");
  const [saJson, setSaJson] = useState("");

  const [generated, setGenerated] = useState<AgeKeyPair | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [busy, setBusy] = useState<"save" | "upload" | "clear" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(config?.mode === "sa" ? "sa" : "oauth");
    setRecipient(config?.age_recipient ?? "");
    setAgeKey("");
    setClearAgeKey(false);
    setVerifyOnBackup(!!config?.verify_on_backup);
    setFolderId(config?.folder_id ?? "");
    setClientId(config?.client_id ?? "");
    setClientSecret("");
    setRefreshToken("");
    setSharedDriveId(config?.shared_drive_id ?? "");
    setSaJson("");
    setGenerated(null);
    setCopiedKey(false);
    setError(null);
  }, [open, config]);

  const makeKeyPair = () => {
    const pair = generateAgeKeyPair();
    setGenerated(pair);
    setRecipient(pair.recipient);
    if (verifyOnBackup) setAgeKey(pair.secretKey);
    setClearAgeKey(false);
    setCopiedKey(false);
    setError(null);
  };

  const copyGeneratedSecret = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(`# HEC Google Drive backup recovery key\n# Public recipient: ${generated.recipient}\n${generated.secretKey}\n`);
      setCopiedKey(true);
    } catch {
      setError("Clipboard blocked — select and copy the recovery key manually.");
    }
  };

  const downloadGeneratedSecret = () => {
    if (!generated) return;
    const text = `# HEC Google Drive backup recovery key\n# Created: ${new Date().toISOString()}\n# Public recipient: ${generated.recipient}\n${generated.secretKey}\n`;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hec-gdrive-backup-recovery-key.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const submit = async (uploadNow: boolean) => {
    setError(null);
    const cleanRec = recipient.trim();
    if (!cleanRec || !isValidAgeRecipient(cleanRec)) {
      setError("Enter a valid age public encryption key (starts with age1...), or press Generate new key.");
      return;
    }
    const cleanAgeKey = ageKey.trim();
    if (cleanAgeKey && !isValidAgeSecretKey(cleanAgeKey)) {
      setError("The optional age secret key must start with AGE-SECRET-KEY-1... and have a valid checksum.");
      return;
    }
    if (cleanAgeKey) {
      const derived = recipientFromAgeSecretKey(cleanAgeKey);
      if (derived && derived !== cleanRec) {
        setError("The optional age secret key does not match the age1... public key above.");
        return;
      }
    }
    setBusy(uploadNow ? "upload" : "save");
    try {
      const next = await saveGdriveConfig({
        mode,
        ageRecipient: cleanRec,
        ageKey: cleanAgeKey || null,
        clearAgeKey,
        verifyOnBackup,
        folderId: extractDriveFolderId(folderId) || null,
        clientId: clientId.trim() || null,
        clientSecret: clientSecret.trim() || null,
        refreshToken: refreshToken.trim() || null,
        sharedDriveId: extractDriveFolderId(sharedDriveId) || null,
        saJson: saJson.trim() || null,
      });
      await onSaved(next, uploadNow);
      onOpenChange(false);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  const clearAll = async () => {
    setError(null);
    setBusy("clear");
    try {
      const next = await saveGdriveConfig({ mode: "off" });
      await onSaved(next, false);
      onOpenChange(false);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Google Drive encrypted backup</DialogTitle>
          <DialogDescription>
            Every database backup is encrypted with your age key before leaving the lesson server. Saved secrets stay on the server and are never shown back in the browser.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 text-hec-small">
          <StatusBadge tone={config?.configured ? "success" : "neutral"}>
            {config?.configured
              ? config.mode === "sa" ? "Connected · Shared Drive" : "Connected · Personal Drive"
              : "Not set up yet"}
          </StatusBadge>
          {config?.updated_at && config.mode !== "off" ? (
            <span className="text-hec-caption text-hec-ink-soft">Saved {whenWords(config.updated_at, Date.now())}</span>
          ) : null}
        </div>

        <div className="space-y-5 text-hec-small">
          <Surface tone="sunken" padding="sm" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="gdrive-age-recipient" className="font-semibold">1. Encryption key (age public key)</Label>
              <Button type="button" size="sm" variant="outline" onClick={makeKeyPair} disabled={busy !== null}>
                <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />Generate new key
              </Button>
            </div>
            <Input
              id="gdrive-age-recipient"
              placeholder="age1..."
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              disabled={busy !== null}
              className="font-mono text-xs"
            />
            {generated ? (
              <div role="alert" className="space-y-2 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-3">
                <p className="font-medium text-hec-ink">Save your private recovery key now (shown once)</p>
                <p className="text-hec-caption text-hec-ink-soft">
                  You need this key to decrypt Google Drive backups in an emergency. Store it in your password manager before saving.
                </p>
                <code className="block break-all rounded bg-hec-surface px-2 py-1.5 font-mono text-xs">{generated.secretKey}</code>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={copyGeneratedSecret}>
                    {copiedKey ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
                    {copiedKey ? "Copied" : "Copy recovery key"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={downloadGeneratedSecret}>
                    <Download aria-hidden="true" className="h-3.5 w-3.5" />Download .txt
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="space-y-2 border-t border-hec-line pt-2">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="gdrive-verify-toggle"
                  checked={verifyOnBackup}
                  onCheckedChange={(v) => {
                    const next = v === true;
                    setVerifyOnBackup(next);
                    if (next && generated && !ageKey) setAgeKey(generated.secretKey);
                  }}
                  disabled={busy !== null}
                />
                <Label htmlFor="gdrive-verify-toggle" className="font-normal leading-snug">
                  Also test-decrypt and restore-check each uploaded Google Drive copy on the lesson server
                </Label>
              </div>
              {verifyOnBackup || config?.has_age_key ? (
                <div className="space-y-1.5 pl-6">
                  <Label htmlFor="gdrive-age-secret" className="text-hec-caption">
                    Private decryption key {config?.has_age_key ? "(saved; leave blank to keep)" : "(AGE-SECRET-KEY-1...)"}
                  </Label>
                  <Input
                    id="gdrive-age-secret"
                    type="password"
                    autoComplete="off"
                    placeholder={config?.has_age_key ? "Saved on server" : "AGE-SECRET-KEY-1..."}
                    value={ageKey}
                    onChange={(e) => { setAgeKey(e.target.value); if (e.target.value) setClearAgeKey(false); }}
                    disabled={busy !== null}
                    className="font-mono text-xs"
                  />
                  {config?.has_age_key ? (
                    <label className="flex items-center gap-2 text-hec-caption text-hec-ink-soft">
                      <Checkbox checked={clearAgeKey} onCheckedChange={(v) => setClearAgeKey(v === true)} disabled={busy !== null} />
                      Remove saved decryption key from the server
                    </label>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Surface>

          <Surface tone="sunken" padding="sm" className="space-y-3">
            <p className="font-semibold">2. Google Drive connection</p>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Google Drive connection type">
              <Button type="button" size="sm" variant={mode === "oauth" ? "default" : "outline"} onClick={() => setMode("oauth")} disabled={busy !== null}>
                Personal Drive (OAuth)
              </Button>
              <Button type="button" size="sm" variant={mode === "sa" ? "default" : "outline"} onClick={() => setMode("sa")} disabled={busy !== null}>
                Workspace Shared Drive (Service Account)
              </Button>
            </div>

            {mode === "oauth" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="gdrive-folder">Drive folder link or Folder ID</Label>
                  <Input id="gdrive-folder" placeholder="https://drive.google.com/drive/folders/..." value={folderId} onChange={(e) => setFolderId(e.target.value)} disabled={busy !== null} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gdrive-client-id">OAuth Client ID</Label>
                  <Input id="gdrive-client-id" value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={busy !== null} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gdrive-client-secret">Client Secret {config?.has_client_secret ? "(saved; blank keeps)" : ""}</Label>
                  <Input id="gdrive-client-secret" type="password" autoComplete="off" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} disabled={busy !== null} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="gdrive-refresh-token">Refresh Token {config?.has_refresh_token ? "(saved; blank keeps)" : ""}</Label>
                  <Input id="gdrive-refresh-token" type="password" autoComplete="off" value={refreshToken} onChange={(e) => setRefreshToken(e.target.value)} disabled={busy !== null} />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="gdrive-shared-drive">Shared Drive link or ID</Label>
                    <Input id="gdrive-shared-drive" placeholder="0AF..." value={sharedDriveId} onChange={(e) => setSharedDriveId(e.target.value)} disabled={busy !== null} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="gdrive-sa-folder">Subfolder link or ID (optional)</Label>
                    <Input id="gdrive-sa-folder" placeholder="Optional folder inside Shared Drive" value={folderId} onChange={(e) => setFolderId(e.target.value)} disabled={busy !== null} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gdrive-sa-json">
                    Service Account JSON key {config?.has_sa_json ? `(saved${config.sa_client_email ? ` for ${config.sa_client_email}` : ""}; leave blank to keep)` : ""}
                  </Label>
                  <Textarea
                    id="gdrive-sa-json"
                    rows={4}
                    placeholder='{"type": "service_account", "client_email": "...", "private_key": "..."}'
                    value={saJson}
                    onChange={(e) => setSaJson(e.target.value)}
                    disabled={busy !== null}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            )}
          </Surface>

          {error ? <p role="alert" className="text-hec-small font-medium text-hec-danger">{error}</p> : null}
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div>
            {config?.mode && config.mode !== "off" ? (
              <Button type="button" size="sm" variant="ghost" className="text-hec-danger hover:text-hec-danger" onClick={clearAll} disabled={busy !== null}>
                {busy === "clear" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden="true" className="h-4 w-4" />}
                Clear credentials
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy !== null}>Cancel</Button>
            <Button type="button" variant="outline" onClick={() => void submit(false)} disabled={busy !== null}>
              {busy === "save" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              Save settings
            </Button>
            {canSyncNow ? (
              <Button type="button" onClick={() => void submit(true)} disabled={busy !== null}>
                {busy === "upload" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <CloudUpload aria-hidden="true" className="h-4 w-4" />}
                Save & upload now
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
