import { daysBetween } from './dates';
import type { ISODate, MotTest, Vehicle } from './types';

/** Used only when we have no MOT readings and the customer hasn't told us. Tap-to-edit in the app. */
export const DEFAULT_ANNUAL_MILES = 8000;
const MIN_RATE = 500;
const MAX_RATE = 50_000;

export type MileageEstimate = {
  milesPerYear: number;
  basis: 'user' | 'mot' | 'default';
  readings: number;
};

type Reading = { date: ISODate; miles: number };

/** Odometer readings from MOT tests, oldest first, one per day, clock-backs removed. */
export function motReadings(tests: MotTest[]): Reading[] {
  const byDate = new Map<string, number>();
  for (const t of tests) {
    if (typeof t.odometer !== 'number' || !(t.odometer > 0)) continue;
    byDate.set(t.date, Math.max(byDate.get(t.date) ?? 0, t.odometer));
  }
  const sorted = [...byDate.entries()]
    .map(([date, miles]) => ({ date, miles }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  // Drop a reading lower than the one before it (replaced cluster, typo) so one bad entry can't wreck the rate.
  const clean: Reading[] = [];
  for (const r of sorted) {
    if (clean.length && r.miles < clean[clean.length - 1].miles) continue;
    clean.push(r);
  }
  return clean;
}

/**
 * Average miles per year. Uses the customer's own figure if set, else the slope of the
 * last ~6 years of MOT readings, else a default.
 */
export function estimateAnnualMileage(v: Pick<Vehicle, 'annualMileage' | 'motHistory'>): MileageEstimate {
  if (v.annualMileage && v.annualMileage > 0) {
    return { milesPerYear: Math.round(v.annualMileage), basis: 'user', readings: 0 };
  }
  const readings = motReadings(v.motHistory ?? []);
  if (readings.length >= 2) {
    const last = readings[readings.length - 1];
    const windowStart = readings.find((r) => daysBetween(r.date, last.date) <= 6 * 365) ?? readings[0];
    const days = daysBetween(windowStart.date, last.date);
    const miles = last.miles - windowStart.miles;
    if (days >= 300 && miles > 0) {
      const rate = Math.min(MAX_RATE, Math.max(MIN_RATE, (miles / days) * 365));
      return { milesPerYear: Math.round(rate / 100) * 100, basis: 'mot', readings: readings.length };
    }
  }
  return { milesPerYear: DEFAULT_ANNUAL_MILES, basis: 'default', readings: readings.length };
}

/** Latest known odometer reading: the customer's own entry or the newest MOT reading, whichever is newer. */
export function latestReading(v: Pick<Vehicle, 'mileage' | 'mileageRecordedAt' | 'motHistory'>): Reading | null {
  const mot = motReadings(v.motHistory ?? []);
  const fromMot = mot.length ? mot[mot.length - 1] : null;
  const fromUser = v.mileage && v.mileageRecordedAt ? { date: v.mileageRecordedAt, miles: v.mileage } : null;
  if (fromUser && fromMot) return fromUser.date >= fromMot.date ? fromUser : fromMot;
  return fromUser ?? fromMot;
}

/** Projected odometer today, from the latest reading plus the yearly rate. */
export function estimateCurrentMileage(
  v: Pick<Vehicle, 'mileage' | 'mileageRecordedAt' | 'motHistory' | 'annualMileage'>,
  today: ISODate,
): number | null {
  const r = latestReading(v);
  if (!r) return null;
  const { milesPerYear } = estimateAnnualMileage(v);
  const days = Math.max(0, daysBetween(r.date, today));
  return Math.round(r.miles + (milesPerYear * days) / 365);
}

export function fmtMiles(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return `${Math.round(n).toLocaleString('en-GB')} mi`;
}
