import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawPublicKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const supabasePublishableKey = rawPublicKey.startsWith('sb_secret_') ? '' : rawPublicKey;

/**
 * True when both public Supabase environment variables are present.
 * Kept non-fatal so the existing website and Gemini chatbot continue working
 * before Supabase credentials are configured.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

let browserClient: SupabaseClient | null = null;

/**
 * Reusable browser-side Supabase client initialized strictly with the
 * public URL and publishable (anon) key. Never pass a service-role key here.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return browserClient;
}

export const supabase = getSupabaseClient();
