import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, ExternalLink, Loader2, RefreshCw, ShieldCheck, ShieldOff, Wifi } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIvory } from "@/hooks/useIvory";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openHttpUrl } from "@/lib/safeUrl";
import { cn } from "@/lib/utils";

interface WifiDnsEndpoints {
  ipv4Primary: string;
  ipv4Secondary: string;
  ipv6: string;
  dotHost: string;
  dohUrl: string;
}

interface SchoolWifiStatus {
  connected: boolean;
  tokenSource: "env" | "db" | "none";
  liveVerified: boolean;
  blocking: boolean;
  schoolIpv4: string;
  callerIpv4: string | null;
  ipMatchesCaller: boolean;
  dns: WifiDnsEndpoints;
  updatedAt: string | null;
  warning: string | null;
}

const FALLBACK_DNS: WifiDnsEndpoints = {
  ipv4Primary: "172.64.36.1",
  ipv4Secondary: "172.64.36.2",
  ipv6: "2a06:98c1:54::83:80b6",
  dotHost: "hwrf7y1hwt.cloudflare-gateway.com",
  dohUrl: "https://hwrf7y1hwt.cloudflare-gateway.com/dns-query",
};

const QUERY_KEY = ["school-wifi-status"] as const;

async function callSchoolWifi(body: Record<string, unknown>): Promise<SchoolWifiStatus> {
  const { data, error } = await supabase.functions.invoke("school-wifi", { body });
  if (error) {
    let msg = error.message || "Could not reach school Wi-Fi service.";
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const errBody = await ctx.json();
        if (errBody?.error) msg = String(errBody.error);
      }
    } catch {
      // keep error.message
    }
    throw new Error(msg);
  }
  if (data?.error) {
    throw new Error(String(data.error));
  }
  return data as SchoolWifiStatus;
}

function CopyRow({ label, value, ivory }: { label: string; value: string; ivory: boolean }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="min-w-0">
        <div className={ivory ? "text-hec-caption text-hec-ink-soft" : "text-[11px] text-muted-foreground"}>
          {label}
        </div>
        <code
          className={
            ivory
              ? "block truncate font-mono text-hec-caption text-hec-ink"
              : "block truncate font-mono text-xs text-foreground"
          }
        >
          {value}
        </code>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onCopy}
        aria-label={`Copy ${label}`}
        className={ivory ? "h-8 shrink-0 px-2 text-hec-ink-soft" : "h-7 shrink-0 px-2"}
      >
        {copied ? <Check className={ivory ? "h-3.5 w-3.5 text-hec-leaf" : "h-3.5 w-3.5 text-emerald-600"} /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

/**
 * Admin-bar switch to turn the school Wi-Fi social media & YouTube DNS block ON or OFF
 * (while keeping Zalo and Happy English Club allowed). Renders only for signed-in admins.
 */
export function SchoolWifiSwitch({ compact = false }: { compact?: boolean }) {
  const { user, role } = useAuth();
  const ivory = useIvory();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [tokenDraft, setTokenDraft] = useState("");
  const [showDns, setShowDns] = useState(false);

  const isAdmin = Boolean(user && role === "admin");

  const statusQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => callSchoolWifi({ action: "status" }),
    enabled: isAdmin,
    staleTime: 60_000,
    retry: 1,
  });

  const status = statusQuery.data;
  const blocking = status?.blocking ?? true;
  const connected = status?.connected ?? false;
  const dns = status?.dns ?? FALLBACK_DNS;

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => callSchoolWifi({ action: "toggle", enabled }),
    onSuccess: (next) => {
      qc.setQueryData(QUERY_KEY, next);
      toast.success(
        next.blocking
          ? "School Wi-Fi filter ON — YouTube, TikTok & social media blocked (Zalo allowed)."
          : "School Wi-Fi filter OFF — YouTube & social media unblocked on Wi-Fi.",
      );
    },
    onError: (err: Error) => {
      setOpen(true);
      toast.error(err.message);
    },
  });

  const saveTokenMutation = useMutation({
    mutationFn: (token: string) => callSchoolWifi({ action: "save_token", token }),
    onSuccess: (next) => {
      qc.setQueryData(QUERY_KEY, next);
      setTokenDraft("");
      toast.success("Cloudflare Zero Trust connected — the Admin bar Wi-Fi switch is now live.");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const syncIpMutation = useMutation({
    mutationFn: () => callSchoolWifi({ action: "sync_ip" }),
    onSuccess: (next) => {
      qc.setQueryData(QUERY_KEY, next);
      toast.success(`School Wi-Fi IP updated to ${next.schoolIpv4}.`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  if (!isAdmin) return null;

  const busy = toggleMutation.isPending || saveTokenMutation.isPending || syncIpMutation.isPending;

  const handleBarSwitch = (nextChecked: boolean) => {
    if (!connected) {
      setOpen(true);
      return;
    }
    toggleMutation.mutate(nextChecked);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className={cn(
          "inline-flex shrink-0 items-center rounded-full border transition-colors",
          ivory
            ? "min-h-hec-target border-hec-line bg-hec-surface pl-2.5 pr-1 text-hec-small text-hec-ink"
            : "h-9 border-border/60 bg-card/80 pl-2.5 pr-1 text-xs font-medium text-foreground",
        )}
      >
        <div className="flex items-center gap-1.5">
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : blocking ? (
            <ShieldCheck
              className={cn("h-4 w-4 shrink-0", ivory ? "text-hec-leaf" : "text-emerald-600")}
              aria-hidden="true"
            />
          ) : (
            <ShieldOff
              className={cn("h-4 w-4 shrink-0", ivory ? "text-hec-ink-soft" : "text-amber-600")}
              aria-hidden="true"
            />
          )}
          {!compact && (
            <span className="hidden lg:inline select-none whitespace-nowrap">
              Wi-Fi Block
            </span>
          )}
          <Switch
            checked={blocking}
            disabled={busy}
            onCheckedChange={handleBarSwitch}
            aria-label="Block YouTube, TikTok, Facebook and social media on school Wi-Fi"
            className="scale-90"
          />
        </div>

        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="School Wi-Fi filter details and router DNS"
            title="School Wi-Fi filter details & router DNS"
            className={cn(
              "ml-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors",
              ivory
                ? "text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </PopoverTrigger>
      </div>

      <PopoverContent align="end" className="w-80 sm:w-96 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <Wifi className="h-4 w-4 shrink-0" />
              <span>School Wi-Fi Filter</span>
            </div>
            <p className={ivory ? "text-hec-caption text-hec-ink-soft" : "text-xs text-muted-foreground"}>
              Blocks YouTube, TikTok, Facebook, Instagram &amp; social media · Keeps Zalo allowed
            </p>
          </div>
          <Switch
            checked={blocking}
            disabled={busy || !connected}
            onCheckedChange={(v) => toggleMutation.mutate(v)}
            aria-label="Toggle school Wi-Fi social media filter"
          />
        </div>

        <div
          className={cn(
            "flex items-center justify-between rounded-lg px-3 py-2 text-xs",
            blocking
              ? ivory
                ? "border border-hec-line bg-hec-sunken text-hec-ink"
                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : ivory
                ? "border border-hec-line bg-hec-sunken text-hec-ink-soft"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
          )}
        >
          <span className="font-medium">
            {blocking ? "Active: Social media & YouTube blocked" : "Off: All apps & sites open on Wi-Fi"}
          </span>
          <span className="opacity-75">~60s DNS TTL</span>
        </div>

        {!connected && (
          <form
            className={cn(
              "space-y-2 rounded-lg border p-3",
              ivory ? "border-hec-line bg-hec-paper" : "border-border bg-muted/40",
            )}
            onSubmit={(e) => {
              e.preventDefault();
              if (tokenDraft.trim()) saveTokenMutation.mutate(tokenDraft.trim());
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">One-time switch setup</span>
              <button
                type="button"
                onClick={() => openHttpUrl("https://dash.cloudflare.com/profile/api-tokens")}
                className="inline-flex items-center gap-1 text-xs underline opacity-80 hover:opacity-100"
              >
                Open Cloudflare <ExternalLink className="h-3 w-3" />
              </button>
            </div>
            <p className={ivory ? "text-hec-caption text-hec-ink-soft" : "text-[11px] text-muted-foreground"}>
              Blocking is already live on Cloudflare. Create an API Token with{" "}
              <strong>Account → Zero Trust → Edit</strong> and paste it once to flip this switch from the bar:
            </p>
            {status?.warning && (
              <p className={ivory ? "text-hec-caption text-hec-danger" : "text-[11px] text-destructive"}>{status.warning}</p>
            )}
            <div className="flex gap-2">
              <Input
                type="password"
                autoComplete="off"
                placeholder="Paste Cloudflare API token…"
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                className="h-8 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={saveTokenMutation.isPending || tokenDraft.trim().length < 20}
                className="h-8 shrink-0"
              >
                {saveTokenMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Connect"}
              </Button>
            </div>
          </form>
        )}

        {connected && status?.callerIpv4 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={ivory ? "text-hec-caption text-hec-ink-soft" : "text-muted-foreground"}>
              School IPv4: <code className="font-mono">{status.schoolIpv4}</code>
              {!status.ipMatchesCaller ? ` (this network: ${status.callerIpv4})` : " (synced)"}
            </span>
            {!status.ipMatchesCaller && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncIpMutation.isPending}
                onClick={() => syncIpMutation.mutate()}
                className="h-7 gap-1 px-2 text-xs"
              >
                <RefreshCw className={cn("h-3 w-3", syncIpMutation.isPending && "animate-spin")} />
                Use this IP
              </Button>
            )}
          </div>
        )}

        <div className={cn("border-t pt-2", ivory ? "border-hec-line" : "border-border/60")}>
          <button
            type="button"
            onClick={() => setShowDns((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium opacity-85 hover:opacity-100"
          >
            <span>Router DNS (192.168.1.1) &amp; teacher PC bypass</span>
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showDns && "rotate-180")} />
          </button>

          {showDns && (
            <div className="mt-2 space-y-1">
              <CopyRow label="Router IPv4 Primary DNS" value={dns.ipv4Primary} ivory={ivory} />
              <CopyRow label="Router IPv4 Secondary DNS" value={dns.ipv4Secondary} ivory={ivory} />
              <CopyRow label="Router IPv6 DNS (required on Viettel)" value={dns.ipv6} ivory={ivory} />
              <p className={ivory ? "pt-1 text-hec-caption text-hec-ink-soft" : "pt-1 text-[11px] text-muted-foreground"}>
                <strong>Exempt a teacher PC:</strong> set that computer&apos;s Wi-Fi DNS manually to{" "}
                <code className="font-mono">1.1.1.1</code> (IPv4) and{" "}
                <code className="font-mono">2606:4700:4700::1111</code> (IPv6).
              </p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
