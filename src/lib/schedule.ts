/**
 * The care engine: turns a vehicle's records into dated, ranked "what's due" items
 * and a reminder plan. Pure functions — no React, no I/O — so it is unit tested
 * and can be reused server-side (e.g. a future email digest).
 */
import { addDays, addMonths, daysBetween, isValidISO, minISO } from './dates';
import { estimateAnnualMileage, estimateCurrentMileage } from './mileage';
import type { Booking, DueItem, DueKind, DueStatus, ISODate, ReminderPrefs, Vehicle } from './types';

export const SOON_DAYS = 30;
export const FIRST_MOT_YEARS = 3; // Great Britain. Northern Ireland is 4 — see docs/LAUNCH.md

export const KIND_LABEL: Record<DueKind, string> = {
  mot: 'MOT',
  tax: 'Tax',
  insurance: 'Insurance',
  service: 'Service',
  custom: 'Reminder',
};

export function statusFor(days: number | null): DueStatus {
  if (days === null) return 'unknown';
  if (days < 0) return 'overdue';
  if (days <= SOON_DAYS) return 'soon';
  return 'ok';
}

function item(
  v: Vehicle,
  kind: DueKind,
  title: string,
  dueDate: ISODate | null,
  today: ISODate,
  basis: string,
  action: DueItem['action'],
  suffix = '',
): DueItem {
  const daysLeft = dueDate ? daysBetween(today, dueDate) : null;
  return {
    key: `${v.id}:${kind}${suffix}`,
    vehicleId: v.id,
    kind,
    title,
    dueDate,
    daysLeft,
    status: statusFor(daysLeft),
    basis,
    action: dueDate === null && action !== 'none' ? 'set' : action,
  };
}

export function motDue(v: Vehicle, today: ISODate): DueItem {
  if (isValidISO(v.motExpiry)) {
    return item(v, 'mot', 'MOT', v.motExpiry, today, v.source === 'manual' ? 'Date you entered' : 'DVSA MOT record', 'book');
  }
  if (isValidISO(v.firstRegistered) && v.motHistory.length === 0) {
    const first = addMonths(v.firstRegistered, FIRST_MOT_YEARS * 12);
    return item(v, 'mot', 'First MOT', first, today, `${FIRST_MOT_YEARS} years from first registration`, 'book');
  }
  return item(v, 'mot', 'MOT', null, today, 'No MOT date yet', 'set');
}

export function taxDue(v: Vehicle, today: ISODate): DueItem {
  if ((v.taxStatus ?? '').toUpperCase() === 'SORN') {
    return { ...item(v, 'tax', 'Tax — SORN', null, today, 'Declared off the road', 'none'), status: 'ok' };
  }
  if (isValidISO(v.taxDue)) {
    return item(v, 'tax', 'Tax', v.taxDue, today, v.source === 'manual' ? 'Date you entered' : 'DVLA record', 'renew');
  }
  return item(v, 'tax', 'Tax', null, today, 'No tax date yet', 'set');
}

export function insuranceDue(v: Vehicle, today: ISODate): DueItem {
  if (isValidISO(v.insuranceRenewal)) {
    const who = v.insurer ? `Renewal with ${v.insurer}` : 'Renewal date you entered';
    return item(v, 'insurance', 'Insurance', v.insuranceRenewal, today, who, 'renew');
  }
  return item(v, 'insurance', 'Insurance', null, today, 'Add your renewal date', 'set');
}

export function serviceDue(v: Vehicle, today: ISODate): DueItem {
  const s = v.service;
  if (!isValidISO(s.lastDate)) {
    return item(v, 'service', 'Service', null, today, 'Tell us when it was last serviced', 'set');
  }
  const byDate = addMonths(s.lastDate, s.intervalMonths);
  let due = byDate;
  let basis = `${s.intervalMonths} months since last service`;

  if (typeof s.lastMileage === 'number' && s.lastMileage > 0) {
    const now = estimateCurrentMileage(v, today);
    const { milesPerYear } = estimateAnnualMileage(v);
    if (now !== null && milesPerYear > 0) {
      const remaining = s.lastMileage + s.intervalMiles - now;
      const byMiles = addDays(today, Math.round((remaining / milesPerYear) * 365));
      if (minISO(byMiles, byDate) === byMiles && byMiles !== byDate) {
        due = byMiles;
        basis = `${s.intervalMiles.toLocaleString('en-GB')} miles at about ${milesPerYear.toLocaleString('en-GB')} a year`;
      }
    }
  }
  return item(v, 'service', 'Service', due, today, basis, 'book');
}

export function computeDue(v: Vehicle, today: ISODate): DueItem[] {
  const out = [motDue(v, today), taxDue(v, today), insuranceDue(v, today), serviceDue(v, today)];
  for (const c of v.custom) {
    out.push(item(v, 'custom', c.title, isValidISO(c.dueDate) ? c.dueDate : null, today, c.repeatMonths ? `Your reminder · every ${c.repeatMonths} months` : 'Your reminder', 'renew', `:${c.id}`));
  }
  return out;
}

/** Lower is more urgent: overdue (most late first) → due soon → missing dates → fine. */
export function urgencyScore(i: DueItem): number {
  switch (i.status) {
    case 'overdue':
      return -100_000 + (i.daysLeft ?? 0);
    case 'soon':
      return i.daysLeft ?? 0;
    case 'unknown':
      return i.action === 'set' ? 10_000 : 50_000;
    default:
      return 20_000 + (i.daysLeft ?? 0);
  }
}

export function rank(items: DueItem[]): DueItem[] {
  return [...items].sort((a, b) => urgencyScore(a) - urgencyScore(b));
}

/** The one thing to show at the top of Home. */
export function nextUp(items: DueItem[]): DueItem | null {
  const r = rank(items.filter((i) => i.action !== 'none'));
  return r[0] ?? null;
}

export function worstStatus(items: DueItem[]): DueStatus {
  if (items.some((i) => i.status === 'overdue')) return 'overdue';
  if (items.some((i) => i.status === 'soon')) return 'soon';
  if (items.some((i) => i.status === 'unknown' && i.action === 'set')) return 'unknown';
  return 'ok';
}

const COVERS: Partial<Record<DueKind, Booking['service'][]>> = {
  service: ['full-service', 'interim-service'],
  mot: ['mot'],
};

/** An upcoming booking that already takes care of this item (so we don't nag or offer to book it again). */
export function coveringBooking(item: DueItem, bookings: Booking[], today: ISODate): Booking | undefined {
  const services = COVERS[item.kind];
  if (!services) return undefined;
  return bookings
    .filter(
      (b) =>
        b.vehicleId === item.vehicleId &&
        services.includes(b.service) &&
        (b.status === 'requested' || b.status === 'confirmed' || b.status === 'in-progress') &&
        b.date >= today,
    )
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
}

export type PlannedNotification = {
  id: string;
  fireAt: Date;
  title: string;
  body: string;
  url: string;
};

/** iOS keeps at most 64 pending local notifications per app; stay under it. */
export const MAX_SCHEDULED = 60;

export function planNotifications(
  vehicles: Vehicle[],
  prefs: ReminderPrefs,
  now: Date,
  today: ISODate,
  bookings: Booking[] = [],
): PlannedNotification[] {
  if (!prefs.enabled) return [];
  const out: PlannedNotification[] = [];
  for (const v of vehicles) {
    const plate = formatPlateForText(v.registration);
    for (const d of computeDue(v, today)) {
      if (!d.dueDate || !prefs.kinds[d.kind] || coveringBooking(d, bookings, today)) continue;
      for (const lead of prefs.leadDays) {
        const day = addDays(d.dueDate, -lead);
        const [y, m, dd] = day.split('-').map(Number);
        const fireAt = new Date(y, m - 1, dd, prefs.hour, 0, 0, 0);
        if (fireAt.getTime() <= now.getTime()) continue;
        const when = lead === 0 ? 'today' : lead === 1 ? 'tomorrow' : `in ${lead} days`;
        const verb = d.kind === 'insurance' ? 'renews' : 'is due';
        out.push({
          id: `${d.key}:${lead}`,
          fireAt,
          title: `${d.title} ${verb} ${when}`,
          body: `${plate} · ${v.make}${v.model ? ' ' + v.model : ''}. ${
            d.action === 'book' ? 'Tap to book with Drive Precise.' : 'Tap to see what to do.'
          }`,
          url: d.action === 'book' ? `/booking/new?vehicleId=${v.id}&service=${serviceForKind(d.kind)}` : `/vehicle/${v.id}`,
        });
      }
    }
  }
  return out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime()).slice(0, MAX_SCHEDULED);
}

export function serviceForKind(k: DueKind): string {
  return k === 'mot' ? 'mot' : k === 'service' ? 'full-service' : 'repair';
}

/** AB12CDE → "AB12 CDE" for current-style plates; others returned as typed. */
export function formatPlateForText(reg: string): string {
  const r = reg.replace(/\s+/g, '').toUpperCase();
  if (/^[A-Z]{2}\d{2}[A-Z]{3}$/.test(r)) return `${r.slice(0, 4)} ${r.slice(4)}`;
  return r;
}
