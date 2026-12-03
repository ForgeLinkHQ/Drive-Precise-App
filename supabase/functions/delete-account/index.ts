/**
 * In-app account deletion (required by the App Store and Google Play).
 * Removes the customer's login, profile, club membership and push tokens. If nobody else
 * shares their household, the household's cars and quotes go too. Booking rows are kept
 * without personal links (registration + job + price) for Drive Precise's business records.
 */
import { admin, cors, json, log, requireUser } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'unauthorised' }, 401);

  const db = admin();
  const { data: membership } = await db.from('household_members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (membership) {
    const { count } = await db.from('household_members').select('user_id', { count: 'exact', head: true }).eq('household_id', membership.household_id);
    if ((count ?? 0) <= 1) {
      await db.from('bookings').update({ address: null, notes: null }).eq('household_id', membership.household_id);
      await db.from('households').delete().eq('id', membership.household_id); // cascades vehicles, quotes, members
    }
  }
  const { error } = await db.auth.admin.deleteUser(user.id); // cascades profile, club, tokens, prefs
  if (error) {
    log('account_delete_failed', { code: error.status ?? null });
    return json({ error: 'delete_failed' }, 500);
  }
  log('account_deleted');
  return json({ deleted: true });
});
