import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';
import { DIRECT_SUPABASE_URL, getSupabaseBaseUrl, supabaseStorageKey, withClosestEdgeRegion } from '@/lib/supabaseUrl';

const SUPABASE_URL = getSupabaseBaseUrl();
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    storageKey: supabaseStorageKey(DIRECT_SUPABASE_URL),
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: withClosestEdgeRegion,
  },
});
