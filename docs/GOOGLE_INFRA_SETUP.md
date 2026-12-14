# Connecting Firebase Realtime Database & Google Cloud Run (Free Tier)

This app is already wired to offload live classroom/monitor updates to **Firebase Realtime Database** (Spark free tier, $0/month) and heavy TTS, AI, PDF, and scheduled database health jobs to **Google Cloud Run** (free tier, 2 million requests/month).

Until you add the two URLs below, every screen automatically uses Supabase as before with zero disruption.

---

## Part 1: Turn on Firebase Realtime Database (about 3 minutes, $0/month)

This moves live updates for the **Defend My Level Live Monitor**, **Reception TV Now Playing**, and **Class Boards** off Supabase's 0.5 GB server. No student names, answers, or private records are ever stored in Firebase — only lightweight update timestamps and public Reception TV scene status.

1. Open [Firebase Console](https://console.firebase.google.com/) and create a free **Spark** project (e.g. `hec-live-sync`).
2. In the left menu, open **Build > Realtime Database > Create Database** and choose region **Singapore (`asia-southeast1`)**.
3. Open the **Rules** tab, paste the contents of `firebase/database.rules.json`, and click **Publish**.
4. Copy your Database URL (looks like `https://hec-live-sync-default-rtdb.asia-southeast1.firebasedatabase.app`).
5. Get a server write secret: **Project Settings > Service accounts > Database secrets** (or legacy secret) and copy it.
6. Add the two settings:
   - **Supabase Edge Function Secrets** (Supabase Dashboard > Edge Functions > Secrets):
     - `FIREBASE_DATABASE_URL` = your Database URL
     - `FIREBASE_DATABASE_SECRET` = your Database Secret
   - **Cloudflare Pages Environment Variables** (Cloudflare Dashboard > Pages > `happy-class-mate` > Settings > Environment variables > Production):
     - `VITE_FIREBASE_DATABASE_URL` = your Database URL
   - Trigger one redeploy on Cloudflare Pages. Live screens will immediately switch to Firebase Realtime Database.

---

## Part 2: Turn on Google Cloud Run Worker & External Scheduler (about 5 minutes, $0/month)

The worker lives in `cloud-run/hec-worker/` and handles:
- `POST /v1/tts` — Neural game & quiz voice audio cached directly to Cloudflare R2
- `POST /v1/ai` — Long-running OpenAI / Gemini jobs
- `POST /v1/pdf` — Fast A4 PDF generation (lesson packs, vocabulary sheets, cards)
- `POST /v1/cron/nightly-db-health` — External watchdog that monitors & restarts Supabase even if Postgres itself is frozen

1. In [Google Cloud Console](https://console.cloud.google.com/), select the same project and enable **Cloud Run API**, **Cloud Build API**, and **Cloud Scheduler API**.
2. Create a Service Account (e.g. `hec-deployer`) with roles **Cloud Run Admin**, **Cloud Build Editor**, and **Service Account User**, and download its JSON key.
3. In GitHub (**Settings > Secrets and variables > Actions**):
   - Add Repository **Variable**: `GCP_PROJECT_ID` = your Google Cloud project ID
   - Add Repository **Secret**: `GCP_SA_KEY` = contents of the JSON key
4. Run **Actions > Deploy Google Cloud Run worker > Run workflow**. Copy the live Cloud Run URL printed at the end (e.g. `https://hec-worker-xxxx-as.a.run.app`).
5. In **Google Cloud Console > Cloud Run > `hec-worker` > Edit & deploy new revision > Variables & Secrets**, add:
   - `SUPABASE_URL` = `https://aswgmbefikhsnhogtryv.supabase.co`
   - `SUPABASE_ANON_KEY` = your Supabase publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service role key
   - `SUPABASE_MGMT_TOKEN` = your Supabase Management API token
   - `HEC_WORKER_SECRET` = any random 32-character password you pick
   - `OPENAI_API_KEY` / `GEMINI_API_KEY` (for TTS and AI; R2 audio caching reuses `SUPABASE_SERVICE_ROLE_KEY` automatically)
   - `FIREBASE_DATABASE_URL` & `FIREBASE_DATABASE_SECRET` (optional, for live pulses)
6. In **Cloudflare Pages > `happy-class-mate` > Environment variables**, add:
   - `VITE_CLOUD_RUN_WORKER_URL` = your Cloud Run URL
7. (Recommended) In **Google Cloud Console > Cloud Scheduler > Create Job**:
   - Name: `hec-nightly-db-watchdog`
   - Frequency: `17 4 * * *` (Timezone: `Asia/Ho_Chi_Minh`)
   - Target: HTTP `POST` to `https://<your-cloud-run-url>/v1/cron/nightly-db-health`
   - Header: `x-worker-secret: <your HEC_WORKER_SECRET>`

Once set, Google Cloud monitors your database from the outside every night (and can also run every 30 minutes to auto-recover if Supabase ever hits error 521).
