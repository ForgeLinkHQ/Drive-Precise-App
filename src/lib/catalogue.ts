/**
 * Everything business-specific lives here so it can be changed without touching screens.
 * In production these can be loaded from Supabase (tables `services`, `offers`).
 */
import type { Booking, DueStatus, Offer, ServiceType, Tier } from './types';

export const BUSINESS = {
  name: 'Drive Precise',
  legalName: 'Drive Precise Ltd',
  companyNumber: '15264715',
  area: 'Camberley, Surrey and nearby',
  tagline: 'Stay ahead of car care',
  // Fill these in before launch — the Help section only shows the ones that are set.
  phone: '',
  whatsapp: '', // international format, digits only, e.g. 447700900000
  email: '',
  privacyUrl: '', // required by both stores
  termsUrl: '',
};

export type ServiceInfo = {
  id: ServiceType;
  label: string;
  short: string;
  description: string;
  hours: string;
};

export const SERVICES: ServiceInfo[] = [
  {
    id: 'full-service',
    label: 'Full service',
    short: 'Full service',
    description: 'Oil and filters, fluids, brakes, tyres and a full safety check.',
    hours: 'About 2–3 hours',
  },
  {
    id: 'interim-service',
    label: 'Interim service',
    short: 'Interim',
    description: 'Oil and filter change with safety checks between full services.',
    hours: 'About 1–1.5 hours',
  },
  {
    id: 'mot',
    label: 'MOT prep',
    short: 'MOT prep',
    description: 'Pre-MOT check and fixes so it passes first time.',
    hours: 'About 1 hour',
  },
  {
    id: 'diagnostics',
    label: 'Warning light or fault',
    short: 'Diagnostics',
    description: 'Fault codes read and the cause found before any work is done.',
    hours: 'About 1 hour',
  },
  {
    id: 'brakes',
    label: 'Brakes',
    short: 'Brakes',
    description: 'Pads, discs, fluid or a noise you want checked.',
    hours: 'About 1–2 hours',
  },
  {
    id: 'repair',
    label: 'Something else',
    short: 'Repair',
    description: 'Tell us what is going on and we will quote first.',
    hours: 'Varies',
  },
];

export function serviceInfo(id: string): ServiceInfo {
  return SERVICES.find((s) => s.id === id) ?? SERVICES[SERVICES.length - 1];
}

/** Car Club — points per action and tier thresholds. EXAMPLE values: set your own before launch. */
export const CLUB = {
  pointsPerVisit: 100,
  pointsPerReferral: 250,
  joinBonus: 50,
  tiers: [
    { name: 'Steel' as Tier, from: 0, perks: ['Members-only offers', 'Priority reminders'] },
    { name: 'Silver' as Tier, from: 500, perks: ['Free winter safety check', 'Priority booking slots'] },
    { name: 'Gold' as Tier, from: 1500, perks: ['10% off labour', 'Free collection within 5 miles'] },
  ],
};

export function tierFor(points: number): { tier: Tier; next?: { name: Tier; at: number } } {
  const tiers = CLUB.tiers;
  let idx = 0;
  tiers.forEach((t, i) => {
    if (points >= t.from) idx = i;
  });
  const next = tiers[idx + 1];
  return { tier: tiers[idx].name, next: next ? { name: next.name, at: next.from } : undefined };
}

/** EXAMPLE offers — replace with your real ones (or load from the `offers` table). */
export const OFFERS: Offer[] = [
  {
    id: 'screenwash',
    title: 'Free screenwash top-up',
    detail: 'Added at your next visit.',
    pointsCost: 0,
    minTier: 'Steel',
  },
  {
    id: 'tenoff',
    title: '£10 off your next service',
    detail: 'Applied to the invoice automatically.',
    pointsCost: 400,
    minTier: 'Steel',
  },
  {
    id: 'winter',
    title: 'Winter safety check',
    detail: 'Battery, tyres, lights, wipers and antifreeze.',
    pointsCost: 0,
    minTier: 'Silver',
  },
  {
    id: 'valet',
    title: 'Interior quick valet',
    detail: 'With any full service.',
    pointsCost: 600,
    minTier: 'Gold',
  },
];

const TIER_ORDER: Tier[] = ['Steel', 'Silver', 'Gold'];
export function tierAtLeast(have: Tier, need: Tier): boolean {
  return TIER_ORDER.indexOf(have) >= TIER_ORDER.indexOf(need);
}

/** How each booking status reads to the customer. */
export const BOOKING_STATUS: Record<Booking['status'], { text: string; tone: DueStatus }> = {
  requested: { text: 'Waiting for confirmation', tone: 'soon' },
  confirmed: { text: 'Confirmed', tone: 'ok' },
  'in-progress': { text: 'Being worked on', tone: 'unknown' },
  completed: { text: 'Done', tone: 'ok' },
  cancelled: { text: 'Cancelled', tone: 'overdue' },
};
