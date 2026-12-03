/**
 * Push notifications for things the garage does, sent through Expo's push service.
 * Wire it up as a Supabase Database Webhook (Database → Webhooks) on:
 *   - bookings  UPDATE  → "Booking confirmed", "We're on our way", "All done — £189"
 *   - quotes    INSERT  → "Extra work found — tap to approve"
 * Add the header  x-webhook-secret: <NOTIFY_WEBHOOK_SECRET>  to the webhook.
 *
 * Date reminders (MOT, tax, insurance, service) are scheduled on the phone itself,
 * so they work offline and aren't duplicated here.
 */
import { admin, json, log } from '../_shared/http.ts';

type Payload = {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  record: Record<string, unknown> | null;
  old_record: Record<string, unknown> | null;
};

const SERVICE: Record<string, string> = {
  'full-service': 'Full service',
  'interim-service': 'Interim service',
  mot: 'MOT prep',
  diagnostics: 'Diagnostics',
  brakes: 'Brakes',
  repair: 'Repair',
};

function niceDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' });
}

function message(p: Payload): { title: string; body: string; url: string; household: string } | null {
  const r = p.record ?? {};
  if (p.table === 'bookings' && p.type === 'UPDATE') {
    const before = p.old_record?.status;
    const now = r.status as string;
    if (before === now) return null;
    const what = SERVICE[r.service as string] ?? 'Your booking';
    const when = `${niceDate(r.date as string)}, ${(r.slot as string) === 'AM' ? 'morning' : 'afternoon'}`;
    const url = `/booking/${r.id}`;
    const household = r.household_id as string;
    if (now === 'confirmed') return { title: 'Booking confirmed', body: `${what} — ${when}.`, url, household };
    if (now === 'in-progress') return { title: 'We’re working on your car', body: `${what} has started. We’ll message you if we find anything.`, url, household };
    if (now === 'completed')
      return { title: 'All done', body: `${what} finished${r.price_gbp ? ` — £${Number(r.price_gbp).toFixed(2)}` : ''}. Thanks for choosing Drive Precise.`, url, household };
    if (now === 'cancelled' && before !== 'cancelled') return { title: 'Booking cancelled', body: `${what} on ${when} has been cancelled.`, url, household };
    return null;
  }
  if (p.table === 'quotes' && p.type === 'INSERT') {
    return { title: 'Extra work found', body: 'Your mechanic has found something. Tap to see prices and approve or decline.', url: `/repairs/${r.id}`, household: r.household_id as string };
  }
  return null;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFY_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return json({ error: 'forbidden' }, 403);

  const p = (await req.json().catch(() => null)) as Payload | null;
  if (!p) return json({ error: 'bad_payload' }, 400);
  const msg = message(p);
  if (!msg || !msg.household) return json({ sent: 0 });

  const db = admin();
  const { data: members } = await db.from('household_members').select('user_id').eq('household_id', msg.household);
  const ids = (members ?? []).map((m) => m.user_id);
  if (!ids.length) return json({ sent: 0 });
  const { data: tokens } = await db.from('push_tokens').select('token').in('user_id', ids);
  const to = (tokens ?? []).map((t) => t.token).filter((t) => t.startsWith('ExponentPushToken'));
  if (!to.length) return json({ sent: 0 });

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}) },
    body: JSON.stringify(to.map((t) => ({ to: t, title: msg.title, body: msg.body, data: { url: msg.url }, sound: 'default', channelId: 'reminders' }))),
  });
  log('push_sent', { table: p.table, recipients: to.length, ok: res.ok });
  return json({ sent: to.length });
});
