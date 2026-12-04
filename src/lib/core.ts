/**
 * The Control Centre's customer API, from the app.
 *
 * One account, one record: the same snapshot the website's /account reads.
 * The access token comes from the Supabase session; the Control Centre checks
 * it and scopes everything to this customer.
 */
import { CUSTOMER_API_VERSION, type CustomerAction, type CustomerReport, type CustomerSnapshot, type PublicSnapshot } from './contract';
import { supabase } from './supabase';

export class CoreError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
  /** No answer at all: the phone is offline or the server unreachable. */
  get offline(): boolean {
    return this.status === 0;
  }
}

function base(): string {
  const url = process.env.EXPO_PUBLIC_CORE_API_URL?.replace(/\/$/, '');
  if (!url) throw new CoreError(503, 'not_configured', 'This build isn’t connected to Drive Precise. Please update the app.');
  return url;
}

async function token(): Promise<string> {
  if (!supabase) throw new CoreError(503, 'not_configured', 'This build isn’t connected to Drive Precise.');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new CoreError(401, 'signed_out', 'Sign in to continue.');
  return data.session.access_token;
}

async function call(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = { accept: 'application/json', 'x-client': 'app' };
  if (init.auth !== false) headers.authorization = `Bearer ${await token()}`;
  if (init.body) headers['content-type'] = 'application/json';
  let response: Response;
  // On one bar of signal a request can hang for minutes; give up and say so instead.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    response = await fetch(`${base()}${path}`, { ...init, signal: controller.signal, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  } catch {
    // Whether the change is kept depends on the change: the store says which (see outbox.ts).
    throw new CoreError(0, 'offline', 'No connection right now.');
  } finally {
    clearTimeout(timer);
  }
  const body = (await response.json().catch(() => null)) as { ok?: boolean; code?: string; error?: string } | null;
  if (!response.ok || !body?.ok) throw new CoreError(response.status, body?.code ?? 'error', body?.error ?? 'Something went wrong. Please try again.');
  return body as Record<string, unknown>;
}

const REQUEST_TIMEOUT_MS = 20_000;

function checkVersion<T extends { version: number }>(snapshot: T): T {
  if (snapshot.version !== CUSTOMER_API_VERSION) throw new CoreError(409, 'version', 'Please update the app to carry on.');
  return snapshot;
}

export async function fetchAccount(): Promise<CustomerSnapshot> {
  return checkVersion((await call('/api/customer')).snapshot as CustomerSnapshot);
}

export async function fetchPublic(): Promise<PublicSnapshot> {
  return checkVersion((await call('/api/customer/public', { auth: false })).public as PublicSnapshot);
}

export async function fetchReport(id: string): Promise<CustomerReport> {
  return (await call(`/api/customer?report=${encodeURIComponent(id)}`)).report as CustomerReport;
}

export async function postAction<T extends Record<string, unknown>>(action: CustomerAction): Promise<{ result: T; snapshot: CustomerSnapshot | null }> {
  const body = await call('/api/customer', { method: 'POST', body: JSON.stringify(action) });
  return { result: (body.result ?? {}) as T, snapshot: (body.snapshot as CustomerSnapshot | undefined) ?? null };
}

/* ── One-tap links (no sign-in) ──────────────────────────────────────────── */

export interface LinkView {
  scope: { purpose: 'booking' | 'quote' | 'report' | 'car' | 'club'; entityId: string | null };
  snapshot: CustomerSnapshot;
  report: CustomerReport | null;
}

/** What a link from a text or email opens. The link itself is the credential. */
export async function fetchLink(token: string): Promise<LinkView> {
  const body = await call(`/api/customer/link?t=${encodeURIComponent(token)}`, { auth: false });
  return { scope: body.scope as LinkView['scope'], snapshot: checkVersion(body.snapshot as CustomerSnapshot), report: (body.report as CustomerReport | null) ?? null };
}

export async function postLinkAction<T extends Record<string, unknown>>(token: string, action: CustomerAction): Promise<{ result: T; view: LinkView }> {
  const body = await call('/api/customer/link', { method: 'POST', auth: false, body: JSON.stringify({ t: token, ...action }) });
  return { result: (body.result ?? {}) as T, view: { scope: body.scope as LinkView['scope'], snapshot: checkVersion(body.snapshot as CustomerSnapshot), report: (body.report as CustomerReport | null) ?? null } };
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
