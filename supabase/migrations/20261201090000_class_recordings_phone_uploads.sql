-- Phone recordings up to 100 MB under Record & transcripts (owner, 1 Dec 2026: "let me be able to upload
-- from my phone").
--
-- An iPhone voice memo of a lesson is about 1 MB a minute (Mars, 30 Nov: 67 minutes, 65 MB). A recording over
-- Whisper's 25 MB cap is now uploaded to R2 through the hec-files Worker and transcribed by the lesson monitor
-- (scripts/lesson-monitor/phone_uploads.py). The Worker takes up to 100 MB, but file_objects' trigger
-- (20261118090000) holds an R2 upload to the bucket's own limit, which for class-recordings is 50 MB.
-- This raises that limit to the Worker's 100 MB. Uploads straight to Supabase Storage are still held to the
-- project's own limit (50 MB on the free plan); the app sends only files under 25 MB there.
--
-- Idempotent; never lowers a limit that is already higher.

UPDATE storage.buckets
   SET file_size_limit = 104857600
 WHERE id = 'class-recordings'
   AND (file_size_limit IS NOT NULL AND file_size_limit < 104857600);
