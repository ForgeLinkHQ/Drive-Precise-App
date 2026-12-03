import { demoLookup } from './demo';
import { supabase } from './supabase';
import type { Vehicle } from './types';

/** "ab12 cde" → "AB12CDE" */
export function normaliseReg(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/** UK registrations are 2–7 letters/digits. The DVLA is the real judge. */
export function isPlausibleReg(reg: string): boolean {
  return /^[A-Z0-9]{2,7}$/.test(reg) && /\d/.test(reg);
}

export class LookupError extends Error {
  constructor(public code: 'not_found' | 'rate_limited' | 'offline' | 'unknown', message: string) {
    super(message);
  }
}

export type LookupResult = { vehicle: Partial<Vehicle>; demo: boolean };

/**
 * Real vehicle details by registration.
 * The DVLA and DVSA keys never ship in the app: the Supabase edge function
 * `vehicle-lookup` holds them and merges both sources. Without a backend we use demo data.
 */
export async function lookupVehicle(registration: string): Promise<LookupResult> {
  const reg = normaliseReg(registration);
  if (!supabase) {
    await new Promise((r) => setTimeout(r, 700));
    return { vehicle: demoLookup(reg), demo: true };
  }
  const { data, error } = await supabase.functions.invoke('vehicle-lookup', { body: { registration: reg } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 404) throw new LookupError('not_found', 'We couldn’t find that registration.');
    if (status === 429) throw new LookupError('rate_limited', 'Too many lookups — try again in a minute.');
    if (status === undefined) throw new LookupError('offline', 'No connection. Check your signal and try again.');
    throw new LookupError('unknown', 'The DVLA service didn’t answer. Try again, or add the car by hand.');
  }
  return { vehicle: data as Partial<Vehicle>, demo: false };
}
