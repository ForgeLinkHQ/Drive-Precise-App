/**
 * App data: cars, bookings, repair quotes, Car Club. Kept locally for instant,
 * offline-friendly screens and written through to Supabase when it is configured.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { CLUB, OFFERS, tierAtLeast, tierFor } from './catalogue';
import { addMonths, todayISO } from './dates';
import { demoData, EMPTY_DATA, type AppData } from './demo';
import { pullAll, remote } from './remote';
import { computeDue } from './schedule';
import { loadJSON, removeKey, saveJSON } from './storage';
import type { Booking, DueItem, DueKind, Quote, Vehicle } from './types';

type Actions = {
  addVehicle: (v: Vehicle) => void;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  removeVehicle: (id: string) => void;
  markDone: (vehicleId: string, kind: DueKind, opts?: { customId?: string; mileage?: number; date?: string }) => void;
  requestBooking: (b: Omit<Booking, 'id' | 'status' | 'createdAt'>) => Booking;
  cancelBooking: (id: string) => void;
  answerQuote: (quoteId: string, decisions: Record<string, 'approved' | 'declined'>) => void;
  joinClub: () => void;
  redeemOffer: (offerId: string) => { ok: boolean; reason?: string };
  addReferral: (name: string) => void;
  updateProfile: (patch: Partial<AppData['profile']>) => void;
  refresh: () => Promise<void>;
  wipeLocal: () => Promise<void>;
};

type Ctx = AppData &
  Actions & {
    ready: boolean;
    syncError: string | null;
    due: DueItem[];
    vehicle: (id: string) => Vehicle | undefined;
  };

const DataContext = createContext<Ctx | null>(null);

export function uid(prefix = ''): string {
  const r = () => Math.random().toString(36).slice(2, 10);
  // RFC4122-ish v4 so it is valid as a Postgres uuid when synced
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return prefix ? `${prefix}-${r()}` : id;
}

function makeCode(name: string): string {
  const base = (name || 'DRIVE').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'DP';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const tail = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${base}-${tail}`;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, mode } = useAuth();
  const key = user ? `dp.data.v1.${user.id}` : null;
  // Data is tagged with the account it was loaded for, so a sign-out/sign-in never shows the wrong garage.
  const [state, setState] = useState<{ key: string | null; data: AppData }>({ key: null, data: EMPTY_DATA });
  const [syncError, setSyncError] = useState<string | null>(null);
  const data = key && state.key === key ? state.data : EMPTY_DATA;
  const ready = !user || state.key === key;
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const commit = useCallback(
    (fn: (d: AppData) => AppData) => {
      setState((prev) => {
        if (!key || prev.key !== key) return prev;
        const next = fn(prev.data);
        saveJSON(key, next);
        return { key, data: next };
      });
    },
    [key],
  );

  const sync = useCallback((label: string, p: Promise<unknown>) => {
    p.then(() => setSyncError(null)).catch(() => setSyncError(`Couldn’t save “${label}” online yet — it’s kept on this phone.`));
  }, []);

  const refresh = useCallback(async () => {
    if (!user || mode !== 'live') return;
    try {
      const fresh = await pullAll(user.id);
      commit((d) => ({ ...d, ...fresh, profile: { ...d.profile, ...fresh.profile, name: fresh.profile.name || d.profile.name } }));
      setSyncError(null);
    } catch {
      setSyncError('Showing saved details — couldn’t reach Drive Precise.');
    }
  }, [user, mode, commit]);

  useEffect(() => {
    if (!user || !key) return;
    let cancelled = false;
    (async () => {
      const local = await loadJSON<AppData | null>(key, null as never);
      if (cancelled) return;
      let loaded: AppData;
      if (local && (local as AppData).vehicles) loaded = local as AppData;
      else if (mode === 'demo') {
        loaded = demoData(user.name || 'Sam');
        saveJSON(key, loaded);
      } else loaded = { ...EMPTY_DATA, profile: { name: user.name ?? '', email: user.email } };
      setState({ key, data: loaded });
      if (mode === 'live') refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [user, key, mode, refresh]);

  const due = useMemo(() => {
    const t = todayISO();
    return data.vehicles.flatMap((v) => computeDue(v, t));
  }, [data.vehicles]);

  const actions: Actions = useMemo(
    () => ({
      addVehicle: (v) => {
        commit((d) => ({ ...d, vehicles: [...d.vehicles.filter((x) => x.registration !== v.registration), v] }));
        sync('your car', remote.upsertVehicle(v));
      },
      updateVehicle: (id, patch) => {
        let updated: Vehicle | undefined;
        commit((d) => ({
          ...d,
          vehicles: d.vehicles.map((v) => (v.id === id ? (updated = { ...v, ...patch, service: { ...v.service, ...patch.service } }) : v)),
        }));
        setTimeout(() => updated && sync('your car', remote.upsertVehicle(updated)), 0);
      },
      removeVehicle: (id) => {
        commit((d) => ({ ...d, vehicles: d.vehicles.filter((v) => v.id !== id) }));
        sync('removing the car', remote.deleteVehicle(id));
      },
      markDone: (vehicleId, kind, opts = {}) => {
        const date = opts.date ?? todayISO();
        const v = dataRef.current.vehicles.find((x) => x.id === vehicleId);
        if (!v) return;
        const patch: Partial<Vehicle> = {};
        if (kind === 'service') {
          patch.service = { ...v.service, lastDate: date, lastMileage: opts.mileage ?? v.service.lastMileage };
          if (opts.mileage) Object.assign(patch, { mileage: opts.mileage, mileageRecordedAt: date });
        } else if (kind === 'mot') patch.motExpiry = addMonths(v.motExpiry && v.motExpiry > date ? v.motExpiry : date, 12);
        else if (kind === 'tax') patch.taxDue = addMonths(v.taxDue && v.taxDue > date ? v.taxDue : date, 12);
        else if (kind === 'insurance') patch.insuranceRenewal = addMonths(v.insuranceRenewal ?? date, 12);
        else if (kind === 'custom' && opts.customId) {
          patch.custom = v.custom
            .map((c) => (c.id === opts.customId ? (c.repeatMonths ? { ...c, dueDate: addMonths(date, c.repeatMonths) } : null) : c))
            .filter(Boolean) as Vehicle['custom'];
        }
        actions.updateVehicle(vehicleId, patch);
      },
      requestBooking: (b) => {
        const booking: Booking = { ...b, id: uid(), status: 'requested', createdAt: todayISO() };
        commit((d) => ({ ...d, bookings: [booking, ...d.bookings] }));
        sync('your booking', remote.requestBooking(booking));
        return booking;
      },
      cancelBooking: (id) => {
        commit((d) => ({ ...d, bookings: d.bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b)) }));
        sync('the cancellation', remote.cancelBooking(id));
      },
      answerQuote: (quoteId, decisions) => {
        let answered: Quote | undefined;
        commit((d) => ({
          ...d,
          quotes: d.quotes.map((q) =>
            q.id === quoteId
              ? (answered = { ...q, status: 'answered', items: q.items.map((i) => ({ ...i, decision: decisions[i.id] ?? 'declined' })) })
              : q,
          ),
        }));
        setTimeout(() => answered && sync('your repair decision', remote.answerQuote(answered)), 0);
      },
      joinClub: () => {
        commit((d) => ({
          ...d,
          club: {
            ...d.club,
            joined: true,
            joinedAt: todayISO(),
            points: d.club.points + CLUB.joinBonus,
            referralCode: d.club.referralCode || makeCode(d.profile.name),
          },
        }));
        if (mode === 'live') {
          remote
            .joinClub()
            .then((row) => {
              if (row) commit((d) => ({ ...d, club: { ...d.club, referralCode: String(row.referral_code), points: Number(row.points) } }));
            })
            .catch(() => setSyncError('Couldn’t join the club online yet — try again shortly.'));
        }
      },
      redeemOffer: (offerId) => {
        const d = dataRef.current;
        const offer = OFFERS.find((o) => o.id === offerId);
        if (!offer) return { ok: false, reason: 'Offer not found' };
        const { tier } = tierFor(d.club.points);
        if (!tierAtLeast(tier, offer.minTier)) return { ok: false, reason: `This one is for ${offer.minTier} members` };
        if (d.club.points < offer.pointsCost) return { ok: false, reason: `You need ${offer.pointsCost - d.club.points} more points` };
        if (d.club.redeemed.includes(offerId)) return { ok: false, reason: 'Already claimed' };
        commit((x) => ({ ...x, club: { ...x.club, points: x.club.points - offer.pointsCost, redeemed: [...x.club.redeemed, offerId] } }));
        sync('your offer', remote.redeemOffer(offerId));
        return { ok: true };
      },
      addReferral: (name) => {
        commit((d) => ({ ...d, referrals: [{ id: uid(), name, status: 'invited', createdAt: todayISO() }, ...d.referrals] }));
        sync('your referral', remote.addReferral(name));
      },
      updateProfile: (patch) => {
        let next: AppData['profile'] | undefined;
        commit((d) => ({ ...d, profile: (next = { ...d.profile, ...patch }) }));
        setTimeout(() => next && sync('your details', remote.updateProfile(next)), 0);
      },
      refresh,
      wipeLocal: async () => {
        if (key) await removeKey(key);
        setState({ key, data: EMPTY_DATA });
      },
    }),
    [commit, sync, refresh, key, mode],
  );

  const value = useMemo<Ctx>(
    () => ({ ...data, ...actions, ready, syncError, due, vehicle: (id) => data.vehicles.find((v) => v.id === id) }),
    [data, actions, ready, syncError, due],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}
