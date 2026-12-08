/** What this build of the website is (scripts/vite/build-stamp.mjs; Admin > Fix it, 8 Dec 2026). */
declare const __HEC_BUILD__: {
  /** The commit it was built from, or null (built without git). */
  sha: string | null;
  branch: string | null;
  /** When it was built (ISO). */
  at: string;
  /** Code fingerprints (scripts/code-hash.mjs) of the lesson server's and the file service Worker's files. */
  server: string | null;
  worker: string | null;
};
