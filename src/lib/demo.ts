/**
 * Demo data so the app can be explored before the backend is connected
 * (and so App Review has something to look at). Dates are relative to today
 * so the demo always looks live. Nothing here is a real vehicle.
 */
import { addDays, addMonths, todayISO } from './dates';
import type { Booking, Club, MotTest, Profile, Quote, Referral, Vehicle } from './types';

export type AppData = {
  profile: Profile;
  vehicles: Vehicle[];
  bookings: Booking[];
  quotes: Quote[];
  club: Club;
  referrals: Referral[];
};

export const EMPTY_DATA: AppData = {
  profile: { name: '' },
  vehicles: [],
  bookings: [],
  quotes: [],
  club: { joined: false, points: 0, referralCode: '', redeemed: [] },
  referrals: [],
};

function motSeries(lastDate: string, years: number, lastMiles: number, perYear: number, advisories: string[][] = []): MotTest[] {
  const out: MotTest[] = [];
  for (let i = years - 1; i >= 0; i--) {
    const date = addMonths(lastDate, -12 * i);
    out.push({
      date,
      result: 'PASSED',
      odometer: Math.round(lastMiles - perYear * i),
      expiry: addMonths(date, 12),
      advisories: advisories[i] ?? [],
      failures: [],
    });
  }
  return out;
}

export function demoData(name = 'Sam'): AppData {
  const t = todayISO();
  const focusMotExpiry = addDays(t, 12);
  const focusLastMot = addMonths(focusMotExpiry, -12);
  const miniMotExpiry = addDays(t, 160);

  const focus: Vehicle = {
    id: 'demo-focus',
    registration: 'DP19FCS',
    make: 'FORD',
    model: 'Focus 1.0 EcoBoost',
    colour: 'Blue',
    fuelType: 'Petrol',
    year: 2019,
    firstRegistered: '2019-04-12',
    driver: 'Me',
    isFamily: false,
    motExpiry: focusMotExpiry,
    motStatus: 'Valid',
    taxDue: addDays(t, 41),
    taxStatus: 'Taxed',
    mileage: undefined,
    service: { intervalMonths: 12, intervalMiles: 12500, lastDate: addMonths(t, -10), lastMileage: 52400 },
    motHistory: motSeries(focusLastMot, 4, 51800, 9600, [
      ['Nearside front tyre worn close to legal limit', 'Front brake discs worn, pitted or scored'],
      [],
      ['Oil leak, but not excessive'],
    ]),
    custom: [{ id: 'wipers', title: 'Wiper blades', dueDate: addDays(t, 75), repeatMonths: 12 }],
    source: 'demo',
    addedAt: addMonths(t, -14),
  };

  const mini: Vehicle = {
    id: 'demo-mini',
    registration: 'DP66MNI',
    make: 'MINI',
    model: 'Cooper',
    colour: 'Red',
    fuelType: 'Petrol',
    year: 2016,
    firstRegistered: '2016-09-01',
    driver: 'Jess',
    isFamily: true,
    motExpiry: miniMotExpiry,
    motStatus: 'Valid',
    taxDue: addDays(t, 210),
    taxStatus: 'Taxed',
    insuranceRenewal: addDays(t, 24),
    insurer: 'Admiral',
    service: { intervalMonths: 12, intervalMiles: 10000, lastDate: addDays(addMonths(t, -12), -9), lastMileage: 61200 },
    motHistory: motSeries(addMonths(miniMotExpiry, -12), 5, 66100, 5200),
    custom: [],
    source: 'demo',
    addedAt: addMonths(t, -8),
  };

  const bookings: Booking[] = [
    {
      id: 'b-upcoming',
      vehicleId: mini.id,
      service: 'interim-service',
      date: addDays(t, 6),
      slot: 'AM',
      location: 'Home',
      status: 'confirmed',
      createdAt: addDays(t, -2),
    },
    {
      id: 'b-hist-1',
      vehicleId: focus.id,
      service: 'full-service',
      date: addMonths(t, -10),
      slot: 'AM',
      location: 'Work',
      status: 'completed',
      priceGBP: 189,
      summary: 'Full service, oil and all filters, rear wiper blade.',
      createdAt: addMonths(t, -10),
    },
    {
      id: 'b-hist-2',
      vehicleId: mini.id,
      service: 'brakes',
      date: addMonths(t, -5),
      slot: 'PM',
      location: 'Home',
      status: 'completed',
      priceGBP: 146,
      summary: 'Front pads and discs replaced.',
      createdAt: addMonths(t, -5),
    },
  ];

  const quotes: Quote[] = [
    {
      id: 'q-focus',
      vehicleId: focus.id,
      createdAt: t,
      note: 'Found during the pre-MOT check. Photos are on your job sheet.',
      status: 'awaiting',
      items: [
        {
          id: 'q1',
          title: 'Front brake discs and pads',
          reason: 'Discs scored and pads at 2 mm. Likely MOT fail.',
          urgency: 'safety',
          priceGBP: 168,
        },
        {
          id: 'q2',
          title: 'Nearside front tyre',
          reason: 'Tread at 1.8 mm — legal limit is 1.6 mm.',
          urgency: 'soon',
          priceGBP: 82,
        },
        {
          id: 'q3',
          title: 'Rocker cover gasket',
          reason: 'Light oil seep. Fine for now, worth doing at next service.',
          urgency: 'advisory',
          priceGBP: 95,
        },
      ],
    },
  ];

  return {
    profile: { name, email: 'sam@example.com', homeAddress: '12 Example Road, Camberley' },
    vehicles: [focus, mini],
    bookings,
    quotes,
    club: { joined: true, joinedAt: addMonths(t, -9), points: 450, referralCode: 'SAM-7K2Q', redeemed: [] },
    referrals: [
      { id: 'r1', name: 'Priya', status: 'rewarded', createdAt: addMonths(t, -4) },
      { id: 'r2', name: 'Tom', status: 'invited', createdAt: addDays(t, -3) },
    ],
  };
}

/* ---------- demo plate lookup ---------- */

const MAKES: [string, string][] = [
  ['VOLKSWAGEN', 'Golf'],
  ['FORD', 'Fiesta'],
  ['VAUXHALL', 'Corsa'],
  ['BMW', '3 Series'],
  ['TOYOTA', 'Yaris'],
  ['NISSAN', 'Qashqai'],
  ['AUDI', 'A3'],
  ['KIA', 'Sportage'],
];
const COLOURS = ['Black', 'Grey', 'White', 'Silver', 'Blue', 'Red'];

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.abs(h);
}

/** Current-format plates carry the age: "19" = March 2019, "69" = September 2019. */
export function yearFromPlate(reg: string): { year: number; month: number } | null {
  const m = /^[A-Z]{2}(\d{2})[A-Z]{3}$/.exec(reg);
  if (!m) return null;
  const n = Number(m[1]);
  if (n >= 2 && n < 50) return { year: 2000 + n, month: 3 };
  if (n >= 51) return { year: 2000 + n - 50, month: 9 };
  return null;
}

export function demoLookup(reg: string): Partial<Vehicle> {
  const h = hash(reg);
  const [make, model] = MAKES[h % MAKES.length];
  const age = yearFromPlate(reg) ?? { year: 2015 + (h % 8), month: 3 };
  const t = todayISO();
  const first = `${age.year}-${String(age.month).padStart(2, '0')}-01`;
  const ageYears = Math.max(0, Number(t.slice(0, 4)) - age.year);
  const motExpiry = ageYears >= 3 ? addDays(t, (h % 300) + 20) : undefined;
  const perYear = 6000 + (h % 7) * 1000;
  return {
    registration: reg,
    make,
    model,
    colour: COLOURS[h % COLOURS.length],
    fuelType: h % 4 === 0 ? 'Diesel' : 'Petrol',
    year: age.year,
    firstRegistered: first,
    motExpiry,
    motStatus: motExpiry ? 'Valid' : 'No details held by DVLA',
    taxDue: addDays(t, (h % 330) + 15),
    taxStatus: 'Taxed',
    motHistory: motExpiry ? motSeries(addMonths(motExpiry, -12), Math.min(ageYears - 2, 6), perYear * (ageYears - 0.5), perYear) : [],
    source: 'demo',
  };
}
