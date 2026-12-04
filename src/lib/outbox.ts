/**
 * Changes made with no signal, kept until there is one.
 *
 * Only changes that are safe to send late and in any order are queued: dates
 * and details on a car, reminders, preferences, marking a quote as seen and the
 * push token. A booking, a quote decision or a club redemption needs the live
 * diary and the live balance, so those ask for a connection instead.
 */
import type { CustomerAction, CustomerSnapshot } from './contract';

export const QUEUEABLE = new Set<CustomerAction['action']>([
  'vehicle.update',
  'reminder.done',
  'reminder.delete',
  'preferences.update',
  'quote.view',
  'push.register',
]);

export function isQueueable(action: CustomerAction): boolean {
  return QUEUEABLE.has(action.action);
}

/**
 * Add an action to the queue, folding it into an earlier one for the same
 * thing so the queue never sends an older value after a newer one.
 */
export function enqueue(queue: CustomerAction[], action: CustomerAction): CustomerAction[] {
  if (action.action === 'vehicle.update') {
    const index = queue.findIndex((a) => a.action === 'vehicle.update' && a.id === action.id);
    if (index >= 0) {
      const earlier = queue[index] as Extract<CustomerAction, { action: 'vehicle.update' }>;
      const merged = { ...earlier, patch: { ...earlier.patch, ...action.patch } };
      return [...queue.slice(0, index), merged, ...queue.slice(index + 1)];
    }
  }
  if (action.action === 'preferences.update') {
    const index = queue.findIndex((a) => a.action === 'preferences.update');
    if (index >= 0) {
      const earlier = queue[index] as Extract<CustomerAction, { action: 'preferences.update' }>;
      return [...queue.slice(0, index), { ...earlier, patch: { ...earlier.patch, ...action.patch } }, ...queue.slice(index + 1)];
    }
  }
  if (action.action === 'quote.view' || action.action === 'push.register' || action.action === 'reminder.done') {
    if (queue.some((a) => JSON.stringify(a) === JSON.stringify(action))) return queue;
  }
  return [...queue, action];
}

/** Show a queued change on screen before the server has it. Only the shape the UI reads is touched. */
export function applyLocally(snapshot: CustomerSnapshot, action: CustomerAction): CustomerSnapshot {
  switch (action.action) {
    case 'vehicle.update':
      return { ...snapshot, vehicles: snapshot.vehicles.map((v) => (v.id === action.id ? { ...v, ...action.patch } : v)) };
    case 'reminder.delete':
      return { ...snapshot, vehicles: snapshot.vehicles.map((v) => ({ ...v, reminders: v.reminders.filter((r) => r.id !== action.id), due: v.due.filter((d) => !d.key.endsWith(`:custom:${action.id}`)) })) };
    case 'preferences.update':
      return { ...snapshot, preferences: { ...snapshot.preferences, ...action.patch } };
    default:
      return snapshot;
  }
}

/**
 * Notification and email links are paths on the website's /account
 * (`/bookings/<id>` from a push, `https://…/account/bookings/<id>` from an
 * email opened on a phone with the app). These are the app's screens for them.
 */
export function routeForPath(path: string): string {
  let pathname = path;
  try {
    pathname = new URL(path, 'https://app.invalid').pathname;
  } catch {
    // Not a URL at all: treat it as a bare path.
  }
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'account') parts.shift();
  const [section, id] = parts;
  // A one-tap link from a text or email.
  if (section === 'l' && id && /^[A-Za-z0-9_.-]{20,600}$/.test(id)) return `/l/${id}`;
  const safeId = id && /^[A-Za-z0-9-]{1,64}$/.test(id) ? id : undefined;
  switch (section) {
    case 'bookings':
      return safeId ? `/booking/${safeId}` : '/(tabs)/bookings';
    case 'quotes':
      return safeId ? `/quote/${safeId}` : '/(tabs)/bookings';
    case 'reports':
      return safeId ? `/report/${safeId}` : '/(tabs)';
    case 'cars':
      return safeId ? `/vehicle/${safeId}` : '/(tabs)';
    case 'club':
      return '/(tabs)/club';
    case 'settings':
      return '/(tabs)/me';
    default:
      return '/(tabs)';
  }
}
