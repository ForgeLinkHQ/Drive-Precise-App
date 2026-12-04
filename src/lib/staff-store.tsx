/**
 * Which side of the app this sign-in sees, and the mechanic's day.
 *
 * After sign-in the app asks the Control Centre's /api/staff once. If it
 * answers, this is the owner or a mechanic and the app opens mechanic mode —
 * like signing in as the mechanic in a marketplace app, but one sign-in, one
 * app. Anyone else is a customer, and never sees any of it.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import { CoreError, messageOf } from './core';
import { fetchDay, staffAction, type StaffDay } from './staff';

type Ctx = {
  /** null while the first answer is awaited. */
  staff: boolean | null;
  day: StaffDay | null;
  error: string | null;
  refresh: () => Promise<StaffDay | null>;
  act: <T extends Record<string, unknown>>(action: Record<string, unknown>) => Promise<T>;
};

const StaffContext = createContext<Ctx | null>(null);

export function StaffProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<{ user: string | null; staff: boolean | null; day: StaffDay | null; error: string | null }>({ user: null, staff: null, day: null, error: null });

  const refresh = useCallback(async () => {
    try {
      const day = await fetchDay();
      setState((s) => ({ ...s, staff: true, day, error: null }));
      return day;
    } catch (e) {
      if (e instanceof CoreError && (e.status === 403 || e.status === 401)) setState((s) => ({ ...s, staff: s.staff ?? false }));
      else setState((s) => ({ ...s, error: messageOf(e), staff: s.staff ?? (e instanceof CoreError && e.offline ? null : false) }));
      return null;
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchDay().then(
      (day) => active && setState({ user: user.id, staff: true, day, error: null }),
      (e) => active && setState({ user: user.id, staff: e instanceof CoreError && e.offline ? null : false, day: null, error: e instanceof CoreError && e.offline ? messageOf(e) : null }),
    );
    return () => {
      active = false;
    };
  }, [user]);

  // Back in the foreground: a job confirmed or moved in the console shows up.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && state.staff) void refresh();
    });
    return () => sub.remove();
  }, [state.staff, refresh]);

  const act = useCallback(async <T extends Record<string, unknown>>(action: Record<string, unknown>) => {
    const { result, day } = await staffAction<T>(action);
    setState((s) => ({ ...s, day, error: null }));
    return result;
  }, []);

  const current = user && state.user === user.id ? state : { staff: user ? null : false, day: null, error: null };

  return <StaffContext.Provider value={{ staff: current.staff, day: current.day, error: current.error, refresh, act }}>{children}</StaffContext.Provider>;
}

export function useStaff(): Ctx {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error('useStaff outside StaffProvider');
  return ctx;
}
