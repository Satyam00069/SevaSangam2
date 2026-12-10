import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from './env.js';

export interface SupabaseClients {
  admin: SupabaseClient;
  publicClient: SupabaseClient;
}

export function createSupabaseClients(config: AppConfig): SupabaseClients | null {
  if (!config.hasSupabaseCredentials) {
    return null;
  }

  const admin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const publicClient = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_ANON_KEY || config.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  return { admin, publicClient };
}
