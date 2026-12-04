/**
 * Mechanic mode: the Control Centre's /api/staff, from the app.
 *
 * The same sign-in as customers (Supabase Auth on the Control Centre). The
 * Control Centre decides who is staff — the owner, or a sign-in marked as
 * this business's mechanic — and the app simply asks: a sign-in /api/staff
 * answers for opens mechanic mode.
 */
import { CORE_API_URL } from './config';
import { CoreError } from './core';
import { supabase } from './supabase';

export type SheetKind = 'service' | 'inspection' | 'check';
export type ItemResult = 'ok' | 'advise' | 'urgent' | 'excellent' | 'good' | 'fair' | 'poor' | 'not_fitted' | 'not_checked';
export type Scale = 'tick' | 'condition';

export interface StaffJob {
  id: string;
  reference: string | null;
  status: string;
  source: string;
  platformWork: boolean;
  date: string | null;
  slot: string | null;
  requestedDate: string | null;
  requestedSlot: string | null;
  work: string;
  notes: string | null;
  address: string | null;
  postcode: string | null;
  etaMinutes: number | null;
  paymentStatus: string | null;
  customer: { id: string; name: string; phone: string | null } | null;
  vehicle: { id: string; registration: string; make: string | null; model: string | null; mileage: number | null } | null;
  sheets: { id: string; title: string; kind: SheetKind; status: 'in_progress' | 'completed' | 'sent' }[];
  quotes: { id: string; reference: string; status: string }[];
  invoice: { id: string; number: string; status: string; total: number } | null;
}

export interface StaffDay {
  version: number;
  today: string;
  me: { name: string; role: 'owner' | 'mechanic' };
  templates: { id: string; name: string; kind: SheetKind }[];
  jobs: StaffJob[];
}

export interface SheetItem {
  id: string;
  section: string;
  label: string;
  itemType: 'check' | 'measure';
  unit: string | null;
  result: ItemResult | null;
  reading: number | null;
  note: string | null;
}

export interface SheetData {
  sheet: {
    id: string;
    title: string;
    kind: SheetKind;
    scale: Scale;
    status: 'in_progress' | 'completed' | 'sent';
    mileage: number | null;
    summary: string | null;
    score: number | null;
    customer: { id: string; name: string } | null;
    vehicle: { registration: string; car: string } | null;
    job: { id: string } | null;
  };
  items: SheetItem[];
  photos: { id: string; entityId: string; url: string; caption: string | null }[];
  gaps: { itemId: string; label: string; reason: string }[];
  findings: { key: string; label: string; severity: 'urgent' | 'advise'; text: string }[];
  proposals: { description: string; detail: string; priority: 'urgent' | 'advised'; quantity: number; unitPrice: number | null; findingKeys: string[] }[];
  quotes: { id: string; reference: string; status: string }[];
}

export interface QuoteData {
  quote: { id: string; reference: string; status: string; message: string | null; vehiclePlate: string; car: string; customers: { name: string } | null };
  lines: { id: string; description: string; detail: string | null; priority: 'urgent' | 'advised' | 'optional'; quantity: number; unitPrice: number | null; decision: string }[];
  totals: { total: number; approved: number; unpriced: number; lines: number };
  blockers: string[];
}

export const RESULT_LABEL: Record<ItemResult, string> = {
  ok: 'Checked',
  advise: 'Advise',
  urgent: 'Urgent',
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
  not_fitted: 'Not fitted',
  not_checked: 'Not checked',
};

export const SCALE_RESULTS: Record<Scale, ItemResult[]> = {
  tick: ['ok', 'advise', 'urgent', 'not_fitted', 'not_checked'],
  condition: ['excellent', 'good', 'fair', 'poor', 'not_fitted', 'not_checked'],
};

async function call(init: RequestInit & { query?: string } = {}): Promise<Record<string, unknown>> {
  if (!supabase || !CORE_API_URL) throw new CoreError(503, 'not_configured', 'This build isn’t connected to Drive Precise.');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new CoreError(401, 'signed_out', 'Sign in to continue.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetch(`${CORE_API_URL}/api/staff${init.query ?? ''}`, {
      ...init,
      signal: controller.signal,
      headers: { accept: 'application/json', 'x-client': 'app', authorization: `Bearer ${data.session.access_token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
    });
  } catch {
    throw new CoreError(0, 'offline', 'No signal — nothing was sent. Try again when you have signal.');
  } finally {
    clearTimeout(timer);
  }
  const body = (await response.json().catch(() => null)) as { ok?: boolean; code?: string; error?: string } | null;
  if (!response.ok || !body?.ok) throw new CoreError(response.status, body?.code ?? 'error', body?.error ?? 'Something went wrong. Please try again.');
  return body as Record<string, unknown>;
}

export async function fetchDay(): Promise<StaffDay> {
  return (await call()).day as StaffDay;
}

export async function fetchSheet(id: string): Promise<SheetData> {
  return (await call({ query: `?sheet=${encodeURIComponent(id)}` })).sheet as SheetData;
}

export async function fetchStaffQuote(id: string): Promise<QuoteData> {
  return (await call({ query: `?quote=${encodeURIComponent(id)}` })).quote as QuoteData;
}

export async function staffAction<T extends Record<string, unknown>>(action: Record<string, unknown>): Promise<{ result: T; day: StaffDay }> {
  const body = await call({ method: 'POST', body: JSON.stringify(action) });
  return { result: (body.result ?? {}) as T, day: body.day as StaffDay };
}

/** "08:30 · Gary · AB12 CDE BMW 320d" */
export function jobLine(job: StaffJob): string {
  return [job.slot, job.customer?.name, job.vehicle ? `${job.vehicle.registration} ${[job.vehicle.make, job.vehicle.model].filter(Boolean).join(' ')}` : null].filter(Boolean).join(' · ');
}

/** A maps link for the visit address, on whichever phone this is. */
export function mapsUrl(job: StaffJob): string | null {
  const where = [job.address, job.postcode].filter(Boolean).join(', ');
  return where ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}` : null;
}
