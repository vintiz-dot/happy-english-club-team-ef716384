import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";
// Sign-in's own code starts downloading with the entry instead of after it (KNOWN_ISSUES A41).
import { preloadSignIn } from "./scripts/vite/preload-sign-in.mjs";
// Admin > Fix it's database check: what each migration file makes, read from the files at build time.
import { migrationCheck } from "./scripts/vite/migration-check.mjs";
// Admin > Fix it's versions check: this build's commit and the code fingerprints of the server and the Worker.
import { buildStamp } from "./scripts/vite/build-stamp.mjs";
// Lesson packs: each lesson's outline and the books' lesson order as static files, for the 20:00 Zalo run sheet.
import { lessonPackOutlines } from "./scripts/vite/lesson-pack-outlines.mjs";

// mcpPlugin regenerates supabase/functions/mcp/index.ts on every build and
// dev start. On Windows (@lovable.dev/mcp-js 3.3.0) it takes the entry's
// C:\ path for a package name and writes `import mcp from "npm:C:\..."`,
// which cannot boot once deployed. Lovable and Cloudflare build on Linux
// and regenerate it correctly; a build on a Windows machine must leave the
// committed file alone.
const emitsMcpFunction = process.platform !== "win32";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    emitsMcpFunction && mcpPlugin(),
    mode === "development" && componentTagger(),
    preloadSignIn(),
    migrationCheck({ dir: path.resolve(__dirname, "./supabase/migrations") }),
    buildStamp({ repo: __dirname }),
    lessonPackOutlines({ repo: __dirname }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
