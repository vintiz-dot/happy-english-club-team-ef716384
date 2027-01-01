// Preview harness: real screens, made-up data, no sign-in. The Supabase
// client is replaced by an in-memory fake, so nothing here can reach the
// real project. Run: node ./node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
// The admin screens import these two made-at-build lists, like the real build does.
import { migrationCheck } from "../../scripts/vite/migration-check.mjs";
import { llmFunctionsPlugin } from "../../scripts/vite/llm-functions.mjs";

const here = __dirname;
const root = path.resolve(here, "../..");

export default defineConfig({
  root: here,
  // The app's own static files (the mascot's pose files live in public/mascot).
  publicDir: path.resolve(root, "public"),
  cacheDir: path.resolve(here, ".vite-cache"),
  plugins: [react(), migrationCheck({ dir: path.resolve(root, "supabase/migrations") }), llmFunctionsPlugin({ dir: path.resolve(root, "supabase/functions") })],
  css: { postcss: root },
  server: { host: "localhost", port: 8091, strictPort: true, fs: { strict: false } },
  resolve: {
    alias: [
      { find: "@/integrations/supabase/client", replacement: path.resolve(here, "fakeSupabase.ts") },
      { find: "@/lib/files", replacement: path.resolve(here, "fakeFiles.ts") },
      { find: "@", replacement: path.resolve(root, "src") },
    ],
  },
});
