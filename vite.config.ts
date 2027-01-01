import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
// Sign-in's own code starts downloading with the entry instead of after it (KNOWN_ISSUES A41).
import { preloadSignIn } from "./scripts/vite/preload-sign-in.mjs";
// Admin > Fix it's database check: what each migration file makes, read from the files at build time.
import { migrationCheck } from "./scripts/vite/migration-check.mjs";
// Admin > Fix it's versions check: this build's commit and the code fingerprints of the server and the Worker.
import { buildStamp } from "./scripts/vite/build-stamp.mjs";
// Lesson packs: each lesson's outline and the books' lesson order as static files, for the 20:00 Zalo run sheet.
import { lessonPackOutlines } from "./scripts/vite/lesson-pack-outlines.mjs";
// Admin > LLM API Control Center: auto-discovers every edge function in supabase/functions that calls an LLM API.
import { llmFunctionsPlugin } from "./scripts/vite/llm-functions.mjs";

// One changed page renames a few files, not hundreds: nothing imports from the file that lists the lazy pages.
import { stableChunks } from "./scripts/vite/stable-chunks.mjs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    preloadSignIn(),
    migrationCheck({ dir: path.resolve(__dirname, "./supabase/migrations") }),
    buildStamp({ repo: __dirname }),
    lessonPackOutlines({ repo: __dirname }),
    stableChunks(),
    llmFunctionsPlugin({ dir: path.resolve(__dirname, "./supabase/functions") }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
