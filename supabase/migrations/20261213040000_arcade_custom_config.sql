-- Allow teachers to save full per-game custom configurations (story intro, cast, clues,
-- evidence, timers, crew names, monsters, words) imported from the Master Custom Game Template.
ALTER TABLE public.arcade_sets
  ADD COLUMN IF NOT EXISTS custom_config jsonb
  CHECK (custom_config IS NULL OR (jsonb_typeof(custom_config) = 'object' AND length(custom_config::text) <= 120000));
