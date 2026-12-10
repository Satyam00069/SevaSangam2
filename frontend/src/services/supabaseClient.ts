import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const isConfigured =
  Boolean(url) &&
  !url.includes('your-project-ref') &&
  Boolean(anonKey) &&
  !anonKey.includes('your-supabase');

export const supabaseClient: SupabaseClient | null = isConfigured
  ? createClient(url, anonKey)
  : null;
