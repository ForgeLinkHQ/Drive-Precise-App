/**
 * POST { registration } → vehicle details for the app, merged from:
 *   - DVLA Vehicle Enquiry Service (make, colour, fuel, tax and MOT status)   x-api-key
 *   - DVSA MOT History API (model, every test, mileage, advisories)           OAuth2 client credentials + x-api-key
 * Keys live only here (Supabase secrets), never in the app.
 *
 * Secrets: DVLA_VES_API_KEY, DVSA_CLIENT_ID, DVSA_CLIENT_SECRET, DVSA_TOKEN_URL, DVSA_API_KEY
 * Optional: DVLA_VES_URL (defaults to production), DVSA_SCOPE, LOOKUPS_PER_HOUR (default 30)
 */
import { z } from 'npm:zod@3';

import { admin, cors, env, json, log, requireUser } from '../_shared/http.ts';

const Body = z.object({
  registration: z
    .string()
    .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .pipe(z.string().regex(/^[A-Z0-9]{2,8}$/)),
});

const VES_URL = Deno.env.get('DVLA_VES_URL') ?? 'https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles';
const MOT_URL = 'https://history.mot.api.gov.uk/v1/trade/vehicles/registration/';

type Dvla = {
  make?: string;
  colour?: string;
  fuelType?: string;
  yearOfManufacture?: number;
  monthOfFirstRegistration?: number | string;
  yearOfFirstRegistration?: number;
  taxStatus?: string;
  taxDueDate?: string;
  motStatus?: string;
  motExpiry?: string;
};

type MotDefect = { text?: string; type?: string };
type MotTestRaw = {
  completedDate?: string;
  testResult?: string;
  expiryDate?: string;
  odometerValue?: string | number;
  odometerUnit?: string;
  defects?: MotDefect[];
};
type Mot = {
  make?: string;
  model?: string;
  primaryColour?: string;
  fuelType?: string;
  firstUsedDate?: string;
  registrationDate?: string;
  manufactureDate?: string;
  motTestDueDate?: string;
  motTests?: MotTestRaw[];
};

async function fetchDvla(reg: string): Promise<Dvla | null> {
  const res = await fetch(VES_URL, {
    method: 'POST',
    headers: { 'x-api-key': env('DVLA_VES_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ registrationNumber: reg }),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`dvla_${res.status}`);
  return (await res.json()) as Dvla;
}

let token: { value: string; expires: number } | null = null;
async function dvsaToken(): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const res = await fetch(env('DVSA_TOKEN_URL'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env('DVSA_CLIENT_ID'),
      client_secret: env('DVSA_CLIENT_SECRET'),
      scope: Deno.env.get('DVSA_SCOPE') ?? 'https://tapi.dvsa.gov.uk/.default',
    }),
  });
  if (!res.ok) throw new Error(`dvsa_token_${res.status}`);
  const t = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: t.access_token, expires: Date.now() + t.expires_in * 1000 };
  return token.value;
}

async function fetchMot(reg: string): Promise<Mot | null> {
  const res = await fetch(MOT_URL + encodeURIComponent(reg), {
    headers: { Authorization: `Bearer ${await dvsaToken()}`, 'X-API-Key': env('DVSA_API_KEY'), Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`dvsa_${res.status}`);
  return (await res.json()) as Mot;
}

const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined);
const title = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : undefined);

export function toMiles(v: string | number | undefined, unit?: string): number | undefined {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return (unit ?? '').toUpperCase().startsWith('K') ? Math.round(n * 0.621371) : n;
}

export function merge(reg: string, d: Dvla | null, m: Mot | null) {
  const tests = (m?.motTests ?? [])
    .map((t) => {
      const defects = t.defects ?? [];
      return {
        date: day(t.completedDate)!,
        result: (t.testResult ?? '').toUpperCase().startsWith('PASS') ? 'PASSED' : 'FAILED',
        odometer: toMiles(t.odometerValue, t.odometerUnit),
        expiry: day(t.expiryDate),
        advisories: defects.filter((x) => (x.type ?? '').toUpperCase() === 'ADVISORY').map((x) => x.text ?? '').filter(Boolean),
        failures: defects
          .filter((x) => ['MAJOR', 'DANGEROUS', 'FAIL'].includes((x.type ?? '').toUpperCase()))
          .map((x) => x.text ?? '')
          .filter(Boolean),
      };
    })
    .filter((t) => t.date)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const firstReg =
    day(m?.firstUsedDate) ??
    day(m?.registrationDate) ??
    (d?.yearOfFirstRegistration && d?.monthOfFirstRegistration
      ? `${d.yearOfFirstRegistration}-${String(d.monthOfFirstRegistration).padStart(2, '0')}-01`
      : undefined);

  return {
    registration: reg,
    make: (d?.make ?? m?.make ?? '').toUpperCase(),
    model: m?.model ? m.model : undefined,
    colour: title(d?.colour ?? m?.primaryColour),
    fuelType: title(d?.fuelType ?? m?.fuelType),
    year: d?.yearOfManufacture ?? (m?.manufactureDate ? Number(m.manufactureDate.slice(0, 4)) : undefined),
    firstRegistered: firstReg,
    motExpiry: day(d?.motExpiry) ?? tests.find((t) => t.result === 'PASSED')?.expiry ?? day(m?.motTestDueDate),
    motStatus: d?.motStatus,
    taxDue: day(d?.taxDueDate),
    taxStatus: d?.taxStatus,
    motHistory: tests,
    source: 'dvla',
  };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'unauthorised' }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: 'invalid_registration' }, 400);
  const reg = parsed.data.registration;

  // Per-customer rate limit (DVLA/DVSA keys have their own quotas)
  const db = admin();
  const limit = Number(Deno.env.get('LOOKUPS_PER_HOUR') ?? 30);
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from('lookup_log').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
  if ((count ?? 0) >= limit) {
    log('lookup_rate_limited', { limit });
    return json({ error: 'rate_limited' }, 429);
  }
  await db.from('lookup_log').insert({ user_id: user.id });

  const [dvla, mot] = await Promise.allSettled([fetchDvla(reg), fetchMot(reg)]);
  const d = dvla.status === 'fulfilled' ? dvla.value : null;
  const m = mot.status === 'fulfilled' ? mot.value : null;
  log('lookup', {
    dvla: dvla.status === 'fulfilled' ? (d ? 'found' : 'not_found') : 'error',
    dvsa: mot.status === 'fulfilled' ? (m ? 'found' : 'not_found') : 'error',
  });

  if (!d && !m) {
    const bothMissing = dvla.status === 'fulfilled' && mot.status === 'fulfilled';
    return json({ error: bothMissing ? 'not_found' : 'upstream_unavailable' }, bothMissing ? 404 : 502);
  }
  return json(merge(reg, d, m));
}

if (import.meta.main) Deno.serve(handler);
