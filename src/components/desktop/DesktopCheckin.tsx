/**
 * Mounted in App.tsx only inside the HEC Classroom app, after sign-in: the laptop checks in with its app version
 * while someone is signed in (src/lib/desktopCheckin.ts; Admin > Fix it shows it). Draws nothing.
 */
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { desktop } from "@/lib/desktop";
import { cleanVersion, deviceId, startCheckin } from "@/lib/desktopCheckin";

export function DesktopCheckin() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  useEffect(() => {
    const app = desktop();
    if (!uid || !app) return;
    let store: Storage | null = null;
    try { store = window.localStorage; } catch { store = null; }
    const device = deviceId(store);
    if (!device) return;
    const c = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: unknown }> };
    return startCheckin({
      device,
      version: cleanVersion(app.version),
      detail: { rclone: !!app.rclone },
      send: (p_device, p_version, p_detail) => c.rpc("ops_device_checkin", { p_device, p_version, p_detail }),
      log: (m) => console.info(m),
    });
  }, [uid]);
  return null;
}
