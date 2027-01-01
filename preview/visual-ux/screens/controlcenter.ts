// Admin > Control center on our own server (2 Jan 2027). Made-up figures only.
//   control-center   /admin?tab=control-center   &old=1: the newest hourly copy is 3 hours old (amber)
import { param } from "../helpers";
import { adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ago = (h: number) => new Date(Date.now() - h * 3.6e6).toISOString();

function world(): DbPart {
  const real = window.fetch.bind(window);
  window.fetch = async (u, init) => String(u).endsWith("/v1/backup/newest")
    ? new Response(JSON.stringify({ hourly: { at: ago(param("old") === "1" ? 3 : 0.4), bytes: 22 * 1048576 } }))
    : real(u, init);
  const w = adminWorld();
  return {
    tables: {
      ...w.tables,
      ops_backups: [{ id: 1, at: ago(5), ok: true, bytes: 21e6, error: null, run_url: null, made_by: "server", gdrive: null,
        restore: { ok: true, tables: 321, rows: 93000, auth_users: 90, tested_at: ago(5) } }],
      ops_server_checkins: [{ server: "lesson-monitor", last_seen: ago(0.01), started_at: ago(20), state: "waiting", version: "0123456789ab",
        detail: { control: true, gdrive: true, vm: { load: 0.6, cores: 4, mem_mb: 24000, mem_free_mb: 15000, disk_gb: 190, disk_free_gb: 120 } } }],
    },
    rpcs: {
      ...w.rpcs,
      ops_db_vitals: () => ({ at: ago(0), size_bytes: 240e6, connections: 14, max_connections: 100, active: 1, started_at: ago(20), longest_s: 0, recording: 0, uploading: 0 }),
    },
    functions: w.functions,
  };
}

export const CONTROL_CENTER_SCREENS: Record<string, ScreenDef> = {
  "control-center": { role: "admin", path: "/admin", query: { tab: "control-center" }, name: "Cô Nguyễn Thị Lan (admin)", build: world },
};
