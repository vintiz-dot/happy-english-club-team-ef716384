// The database check's manifest, made from supabase/migrations at build time by scripts/vite/migration-check.mjs
// (the vite plugin in vite.config.ts). Only Admin > Fix it imports it, lazily.
declare module "virtual:hec-migration-check" {
  export const files: { file: string; version: string; markers: string[][]; makes: string[] }[];
  /** One migration file's SQL (its own small chunk), or null for a name not in the manifest. */
  export function loadSql(file: string): Promise<string | null>;
}
