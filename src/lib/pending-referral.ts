/**
 * A friend's referral code, kept from the moment an invite link opens the app
 * until the customer joins the Car Club — through sign-in, Apple and Google
 * included, and through the app being closed in between. Without this the code
 * in `/account/club?ref=CODE` was dropped on the way in and never reached
 * `club.join`, so neither friend got their points.
 */
import { cleanReferralCode } from './referral';
import { loadJSON, removeKey, saveJSON } from './storage';

const KEY = 'dp.referral.pending.v1';

export async function rememberReferral(code: string): Promise<void> {
  const clean = cleanReferralCode(code);
  if (clean.length >= 6) await saveJSON(KEY, clean);
}

export async function pendingReferral(): Promise<string | null> {
  return loadJSON<string | null>(KEY, null);
}

export async function forgetReferral(): Promise<void> {
  await removeKey(KEY);
}

/**
 * Where a link was taking someone who had to sign in first. Kept in memory: it
 * only matters for the sign-in that follows straight after.
 */
let intended: string | null = null;

export function rememberRoute(route: string): void {
  intended = route === '/(tabs)' || route === '/' ? null : route;
}

export function takeIntendedRoute(): string | null {
  const route = intended;
  intended = null;
  return route;
}
