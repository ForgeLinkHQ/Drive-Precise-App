import type { ISODate } from './types';

const DAY = 86_400_000;

/** Today's local calendar date as YYYY-MM-DD (never toISOString, which is UTC). */
export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function toISO(y: number, m: number, d: number): ISODate {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parts(iso: ISODate): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return [y, m, d];
}

function utc(iso: ISODate): number {
  const [y, m, d] = parts(iso);
  return Date.UTC(y, m - 1, d);
}

export function isValidISO(iso: string | undefined | null): iso is ISODate {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return false;
  const [y, m, d] = parts(iso);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((utc(b) - utc(a)) / DAY);
}

export function addDays(iso: ISODate, n: number): ISODate {
  const dt = new Date(utc(iso) + n * DAY);
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Add calendar months, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso: ISODate, n: number): ISODate {
  const [y, m, d] = parts(iso);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return toISO(ny, nm, Math.min(d, last));
}

export function minISO(a: ISODate, b: ISODate): ISODate {
  return utc(a) <= utc(b) ? a : b;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function weekday(iso: ISODate, long = false): string {
  const i = new Date(utc(iso)).getUTCDay();
  return long ? WEEKDAYS_LONG[i] : WEEKDAYS[i];
}

/** "12 Mar 2027" */
export function fmtDate(iso: ISODate | null | undefined): string {
  if (!iso || !isValidISO(iso)) return 'Not set';
  const [y, m, d] = parts(iso);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Tue 12 March" — for screen readers too */
export function fmtDay(iso: ISODate, long = false): string {
  const [, m, d] = parts(iso);
  return long ? `${weekday(iso, true)} ${d} ${MONTHS_LONG[m - 1]}` : `${weekday(iso)} ${d} ${MONTHS[m - 1]}`;
}

export function monthName(m: number, long = false): string {
  return long ? MONTHS_LONG[m - 1] : MONTHS[m - 1];
}

/** "in 12 days", "tomorrow", "today", "3 days ago" */
export function relDays(days: number | null): string {
  if (days === null) return 'No date';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days < 0) return `${Math.abs(days)} days overdue`;
  if (days < 60) return `In ${days} days`;
  const months = Math.round(days / 30.4);
  return `In ${months} months`;
}

/** Short form for pills: "12d", "3mo", "-4d" */
export function shortDays(days: number | null): string {
  if (days === null) return 'Set';
  if (days < 0) return `${Math.abs(days)}d late`;
  if (days === 0) return 'Today';
  if (days < 60) return `${days}d`;
  return `${Math.round(days / 30.4)}mo`;
}
