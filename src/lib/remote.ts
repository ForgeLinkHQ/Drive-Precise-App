/**
 * Supabase sync. Table and RPC names match supabase/migrations/0001_init.sql.
 * The app keeps a local copy (works offline, instant UI) and writes through to here.
 * Anything that moves money or points runs as a server-side RPC, never a raw update.
 */
import type { AppData } from './demo';
import { supabase } from './supabase';
import type { Booking, Quote, Vehicle } from './types';

type Row = Record<string, unknown>;

const n = <T,>(v: unknown): T | undefined => (v === null || v === undefined ? undefined : (v as T));

export function vehicleFromRow(r: Row): Vehicle {
  return {
    id: r.id as string,
    registration: r.registration as string,
    make: (r.make as string) ?? '',
    model: n(r.model),
    colour: n(r.colour),
    fuelType: n(r.fuel_type),
    year: n(r.year),
    firstRegistered: n(r.first_registered),
    driver: (r.driver as string) ?? 'Me',
    isFamily: Boolean(r.is_family),
    motExpiry: n(r.mot_expiry),
    motStatus: n(r.mot_status),
    taxDue: n(r.tax_due),
    taxStatus: n(r.tax_status),
    insuranceRenewal: n(r.insurance_renewal),
    insurer: n(r.insurer),
    mileage: n(r.mileage),
    mileageRecordedAt: n(r.mileage_recorded_at),
    annualMileage: n(r.annual_mileage),
    service: {
      intervalMonths: (r.service_interval_months as number) ?? 12,
      intervalMiles: (r.service_interval_miles as number) ?? 10000,
      lastDate: n(r.last_service_date),
      lastMileage: n(r.last_service_mileage),
    },
    motHistory: (r.mot_history as Vehicle['motHistory']) ?? [],
    custom: (r.custom_reminders as Vehicle['custom']) ?? [],
    source: ((r.source as string) ?? 'manual') as Vehicle['source'],
    addedAt: String(r.created_at ?? '').slice(0, 10),
  };
}

export function vehicleToRow(v: Vehicle): Row {
  return {
    id: v.id,
    registration: v.registration,
    make: v.make,
    model: v.model ?? null,
    colour: v.colour ?? null,
    fuel_type: v.fuelType ?? null,
    year: v.year ?? null,
    first_registered: v.firstRegistered ?? null,
    driver: v.driver,
    is_family: v.isFamily,
    mot_expiry: v.motExpiry ?? null,
    mot_status: v.motStatus ?? null,
    tax_due: v.taxDue ?? null,
    tax_status: v.taxStatus ?? null,
    insurance_renewal: v.insuranceRenewal ?? null,
    insurer: v.insurer ?? null,
    mileage: v.mileage ?? null,
    mileage_recorded_at: v.mileageRecordedAt ?? null,
    annual_mileage: v.annualMileage ?? null,
    service_interval_months: v.service.intervalMonths,
    service_interval_miles: v.service.intervalMiles,
    last_service_date: v.service.lastDate ?? null,
    last_service_mileage: v.service.lastMileage ?? null,
    mot_history: v.motHistory,
    custom_reminders: v.custom,
    source: v.source,
  };
}

function bookingFromRow(r: Row): Booking {
  return {
    id: r.id as string,
    vehicleId: r.vehicle_id as string,
    service: r.service as Booking['service'],
    date: r.date as string,
    slot: r.slot as Booking['slot'],
    location: r.location as Booking['location'],
    address: n(r.address),
    notes: n(r.notes),
    status: r.status as Booking['status'],
    priceGBP: r.price_gbp === null || r.price_gbp === undefined ? undefined : Number(r.price_gbp),
    summary: n(r.summary),
    createdAt: String(r.created_at ?? '').slice(0, 10),
  };
}

function quoteFromRow(r: Row): Quote {
  const items = ((r.quote_items as Row[]) ?? [])
    .sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0))
    .map((i) => ({
      id: i.id as string,
      title: i.title as string,
      reason: (i.reason as string) ?? '',
      urgency: i.urgency as Quote['items'][number]['urgency'],
      priceGBP: Number(i.price_gbp),
      decision: n<'approved' | 'declined'>(i.decision),
    }));
  return {
    id: r.id as string,
    vehicleId: r.vehicle_id as string,
    bookingId: n(r.booking_id),
    createdAt: String(r.created_at ?? '').slice(0, 10),
    note: n(r.note),
    status: r.status as Quote['status'],
    items,
  };
}

function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

/** Everything the signed-in customer can see (RLS limits it to their household). */
export async function pullAll(userId: string): Promise<Omit<AppData, 'profile'> & { profile: AppData['profile'] }> {
  if (!supabase) throw new Error('No backend');
  const [profile, vehicles, bookings, quotes, club, referrals] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('vehicles').select('*').order('created_at'),
    supabase.from('bookings').select('*').order('date', { ascending: false }),
    supabase.from('quotes').select('*, quote_items(*)').order('created_at', { ascending: false }),
    supabase.from('club_members').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('referrals').select('*').eq('referrer_id', userId).order('created_at', { ascending: false }),
  ]);
  const p = must(profile) as Row | null;
  const c = must(club) as Row | null;
  return {
    profile: {
      name: (p?.full_name as string) ?? '',
      email: n(p?.email),
      phone: n(p?.phone),
      homeAddress: n(p?.home_address),
      workAddress: n(p?.work_address),
    },
    vehicles: (must(vehicles) as Row[]).map(vehicleFromRow),
    bookings: (must(bookings) as Row[]).map(bookingFromRow),
    quotes: (must(quotes) as Row[]).map(quoteFromRow),
    club: c
      ? {
          joined: true,
          joinedAt: String(c.joined_at ?? '').slice(0, 10),
          points: Number(c.points ?? 0),
          referralCode: c.referral_code as string,
          redeemed: (c.redeemed as string[]) ?? [],
        }
      : { joined: false, points: 0, referralCode: '', redeemed: [] },
    referrals: (must(referrals) as Row[]).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      status: r.status as 'invited' | 'booked' | 'rewarded',
      createdAt: String(r.created_at ?? '').slice(0, 10),
    })),
  };
}

export const remote = {
  async upsertVehicle(v: Vehicle) {
    if (!supabase) return;
    must(await supabase.from('vehicles').upsert(vehicleToRow(v)));
  },
  async deleteVehicle(id: string) {
    if (!supabase) return;
    must(await supabase.from('vehicles').delete().eq('id', id));
  },
  async requestBooking(b: Booking) {
    if (!supabase) return;
    must(
      await supabase.from('bookings').insert({
        id: b.id,
        vehicle_id: b.vehicleId,
        service: b.service,
        date: b.date,
        slot: b.slot,
        location: b.location,
        address: b.address ?? null,
        notes: b.notes ?? null,
      }),
    );
  },
  async cancelBooking(id: string) {
    if (!supabase) return;
    must(await supabase.rpc('cancel_booking', { p_booking_id: id }));
  },
  async answerQuote(q: Quote) {
    if (!supabase) return;
    const decisions = Object.fromEntries(q.items.map((i) => [i.id, i.decision ?? 'declined']));
    must(await supabase.rpc('answer_quote', { p_quote_id: q.id, p_decisions: decisions }));
  },
  async joinClub(referredBy?: string) {
    if (!supabase) return null;
    return must(await supabase.rpc('join_club', { p_referred_by: referredBy ?? null })) as Row;
  },
  async redeemOffer(offerId: string) {
    if (!supabase) return;
    must(await supabase.rpc('redeem_offer', { p_offer_id: offerId }));
  },
  async addReferral(name: string) {
    if (!supabase) return;
    must(await supabase.rpc('create_referral', { p_name: name }));
  },
  async updateProfile(p: AppData['profile']) {
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    must(
      await supabase
        .from('profiles')
        .update({
          full_name: p.name,
          phone: p.phone ?? null,
          home_address: p.homeAddress ?? null,
          work_address: p.workAddress ?? null,
        })
        .eq('id', data.user.id),
    );
  },
  async savePushToken(token: string, platform: string) {
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from('push_tokens').upsert({ user_id: data.user.id, token, platform });
  },
  async saveReminderPrefs(prefs: unknown) {
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from('reminder_prefs').upsert({ user_id: data.user.id, prefs });
  },
  async createFamilyInvite(): Promise<string | null> {
    if (!supabase) return null;
    return must(await supabase.rpc('create_household_invite')) as string;
  },
  async joinFamily(code: string) {
    if (!supabase) return;
    must(await supabase.rpc('join_household', { p_code: code }));
  },
  async deleteAccount() {
    if (!supabase) return;
    const { error } = await supabase.functions.invoke('delete-account', { body: {} });
    if (error) throw error;
  },
};
