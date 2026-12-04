import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { CORE_API_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { secureSessionStorage } from './storage';

/**
 * Sign-in is the Drive Precise Control Centre's Supabase Auth — the same
 * accounts as the website's /account. The app never reads tables with this
 * client; everything goes through the Control Centre's /api/customer.
 */
const url = SUPABASE_URL;
const publishableKey = SUPABASE_PUBLISHABLE_KEY;

/** True when this build is connected to the Control Centre. */
export const backendConfigured = Boolean(url && publishableKey && CORE_API_URL);

export const supabase: SupabaseClient | null = backendConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        storage: secureSessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
        flowType: 'pkce',
        // Passkeys are beta in Supabase Auth and need an explicit opt-in.
        experimental: { passkey: true },
      },
    })
  : null;
