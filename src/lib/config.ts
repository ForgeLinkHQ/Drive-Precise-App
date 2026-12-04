/**
 * Where this build talks to.
 *
 * The phone builds have the addresses baked in at build time (EXPO_PUBLIC_*,
 * set per EAS environment). The web build the website serves at /app does
 * not: the website hands it them at load time (`window.__DP_CONFIG__`, from
 * its /app/config.js), so one copy of the build works on any deployment of the
 * website and no address is committed with it.
 */
type RuntimeConfig = { supabaseUrl?: string; supabasePublishableKey?: string; coreApiUrl?: string };

const runtime: RuntimeConfig = ((globalThis as { __DP_CONFIG__?: RuntimeConfig }).__DP_CONFIG__ ?? {}) as RuntimeConfig;

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || runtime.supabaseUrl || '';
export const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || runtime.supabasePublishableKey || '';
export const CORE_API_URL = (process.env.EXPO_PUBLIC_CORE_API_URL || runtime.coreApiUrl || '').replace(/\/$/, '');
