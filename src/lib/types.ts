/** Shared domain types. Dates are ISO `YYYY-MM-DD` strings (local calendar days). */

export type ISODate = string;

export type MotTest = {
  date: ISODate;
  result: 'PASSED' | 'FAILED';
  odometer?: number; // miles
  expiry?: ISODate;
  advisories: string[];
  failures: string[];
};

export type ServicePlan = {
  intervalMonths: number;
  intervalMiles: number;
  lastDate?: ISODate;
  lastMileage?: number;
};

export type CustomReminder = {
  id: string;
  title: string;
  dueDate: ISODate;
  repeatMonths?: number;
};

export type Vehicle = {
  id: string;
  registration: string; // normalised, no spaces: AB12CDE
  make: string;
  model?: string;
  colour?: string;
  fuelType?: string;
  year?: number;
  firstRegistered?: ISODate;
  driver: string; // "Me", "Charlotte", "Business"…
  isFamily: boolean;
  motExpiry?: ISODate;
  motStatus?: string;
  taxDue?: ISODate;
  taxStatus?: string; // Taxed | SORN | Untaxed
  insuranceRenewal?: ISODate;
  insurer?: string;
  mileage?: number;
  mileageRecordedAt?: ISODate;
  annualMileage?: number; // user-set override
  service: ServicePlan;
  motHistory: MotTest[];
  custom: CustomReminder[];
  source: 'dvla' | 'manual' | 'demo';
  addedAt: ISODate;
};

export type ServiceType =
  | 'full-service'
  | 'interim-service'
  | 'mot'
  | 'diagnostics'
  | 'brakes'
  | 'repair';

export type BookingStatus = 'requested' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled';

export type Booking = {
  id: string;
  vehicleId: string;
  service: ServiceType;
  date: ISODate;
  slot: 'AM' | 'PM';
  location: 'Home' | 'Work' | 'Other';
  address?: string;
  notes?: string;
  status: BookingStatus;
  priceGBP?: number;
  summary?: string;
  createdAt: ISODate;
};

export type Urgency = 'safety' | 'soon' | 'advisory';

export type QuoteItem = {
  id: string;
  title: string;
  reason: string;
  urgency: Urgency;
  priceGBP: number;
  decision?: 'approved' | 'declined';
};

export type Quote = {
  id: string;
  vehicleId: string;
  bookingId?: string;
  createdAt: ISODate;
  note?: string;
  items: QuoteItem[];
  status: 'awaiting' | 'answered';
};

export type Tier = 'Steel' | 'Silver' | 'Gold';

export type Club = {
  joined: boolean;
  joinedAt?: ISODate;
  points: number;
  referralCode: string;
  redeemed: string[]; // offer ids
};

export type Offer = {
  id: string;
  title: string;
  detail: string;
  pointsCost: number;
  minTier: Tier;
};

export type Referral = {
  id: string;
  name: string;
  status: 'invited' | 'booked' | 'rewarded';
  createdAt: ISODate;
};

export type ReminderPrefs = {
  enabled: boolean;
  leadDays: number[]; // e.g. [30, 7, 1]
  kinds: Record<DueKind, boolean>;
  hour: number; // local hour to notify
};

export type DueKind = 'mot' | 'tax' | 'insurance' | 'service' | 'custom';
export type DueStatus = 'overdue' | 'soon' | 'ok' | 'unknown';

export type DueItem = {
  key: string; // stable id: `${vehicleId}:${kind}[:customId]`
  vehicleId: string;
  kind: DueKind;
  title: string;
  dueDate: ISODate | null;
  daysLeft: number | null;
  status: DueStatus;
  basis: string; // where the date came from, in plain words
  action: 'book' | 'renew' | 'set' | 'none';
};

export type Profile = {
  name: string;
  email?: string;
  phone?: string;
  homeAddress?: string;
  workAddress?: string;
};
