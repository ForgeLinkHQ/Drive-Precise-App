/**
 * The customer's account, from the Drive Precise Control Centre.
 *
 * The last snapshot is kept on the phone so every screen opens instantly and
 * still shows something in a car park with no signal. Changes go straight to
 * the Control Centre; the few that are safe to send late are queued while
 * offline (see outbox.ts) and sent as soon as the phone is back online.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import type { CustomerAction, CustomerSnapshot, PublicSnapshot } from './contract';
import { CoreError, fetchAccount, fetchPublic, messageOf, postAction } from './core';
import { applyLocally, enqueue, isQueueable } from './outbox';
import { loadJSON, removeKey, saveJSON } from './storage';

type Ctx = {
  snapshot: CustomerSnapshot | null;
  publicData: PublicSnapshot | null;
  ready: boolean;
  /** A sentence for the banner when the screen is showing saved data. */
  syncError: string | null;
  pending: number;
  /** Send anything queued, then fetch the latest. Resolves to the snapshot the screen will now show. */
  refresh: () => Promise<CustomerSnapshot | null>;
  loadPublic: () => Promise<PublicSnapshot | null>;
  /**
   * Send one change. Resolves to the action's result. Offline, a queueable
   * change resolves with `{ queued: true }`; anything else rejects with a
   * CoreError whose `offline` is true.
   */
  run: <T extends Record<string, unknown> = Record<string, unknown>>(action: CustomerAction) => Promise<T & { queued?: boolean }>;
  wipeLocal: () => Promise<void>;
};

/** One signed-in customer's data on this phone. `key` is whose it is. */
type State = { key: string | null; snapshot: CustomerSnapshot | null; queue: CustomerAction[]; loaded: boolean };
const EMPTY: State = { key: null, snapshot: null, queue: [], loaded: false };

/** The server looked at the change and said no: retrying will not help. */
function isRefusal(error: CoreError): boolean {
  return error.status === 400 || error.status === 403 || error.status === 404 || error.status === 422;
}

const waiting = (n: number) => (n ? `${n} change${n === 1 ? '' : 's'} waiting to send.` : null);

const DataContext = createContext<Ctx | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const snapshotKey = user ? `dp.snapshot.v2.${user.id}` : null;
  const queueKey = user ? `dp.outbox.v1.${user.id}` : null;
  const [state, setState] = useState<State>(EMPTY);
  const [publicData, setPublicData] = useState<PublicSnapshot | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const latest = useRef<State>(EMPTY);
  const syncing = useRef(false);

  // Callbacks read the newest state from here rather than closing over a render's copy.
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // Keep the phone's copy in step with what is shown.
  useEffect(() => {
    if (!state.loaded || !state.key || state.key !== snapshotKey || !queueKey) return;
    if (state.snapshot) void saveJSON(snapshotKey, state.snapshot);
    void saveJSON(queueKey, state.queue);
  }, [state, snapshotKey, queueKey]);

  /** Send queued changes in order, stopping at the first one that can't reach the server. */
  const flush = useCallback(async (queue: CustomerAction[]): Promise<CustomerAction[]> => {
    let remaining = queue;
    for (const action of queue) {
      try {
        await postAction(action);
        remaining = remaining.slice(1);
      } catch (error) {
        // Kept for later: no signal, a signed-out session, a server having a bad
        // minute, or an app older than the server. An MOT date set in a car park
        // must not vanish because the token expired before the signal came back.
        if (!(error instanceof CoreError) || !isRefusal(error)) break;
        // A change the server refuses outright (a car since removed, say) is dropped, not retried forever.
        remaining = remaining.slice(1);
      }
    }
    return remaining;
  }, []);

  const sync = useCallback(
    async (key: string): Promise<CustomerSnapshot | null> => {
      const saved = latest.current.key === key ? latest.current.snapshot : null;
      if (syncing.current) return saved;
      syncing.current = true;
      try {
        const queue = latest.current.key === key ? latest.current.queue : [];
        const remaining = queue.length ? await flush(queue) : queue;
        const fetched = await fetchAccount();
        // Anything queued while we were sending stays queued, behind what didn't go.
        const nextQueue = remaining.concat(latest.current.key === key ? latest.current.queue.slice(queue.length) : []);
        const shown = nextQueue.reduce(applyLocally, fetched);
        setState((prev) => (prev.key === key ? { ...prev, snapshot: shown, queue: nextQueue } : prev));
        setSyncError(waiting(nextQueue.length));
        return shown;
      } catch (error) {
        setSyncError(error instanceof CoreError && error.offline ? 'Showing what was saved on this phone — no connection right now.' : messageOf(error));
        return saved;
      } finally {
        syncing.current = false;
      }
    },
    [flush],
  );

  // Load what was saved for this customer, then ask for the latest.
  useEffect(() => {
    if (!snapshotKey || !queueKey) return;
    let cancelled = false;
    (async () => {
      const [snapshot, queue] = await Promise.all([loadJSON<CustomerSnapshot | null>(snapshotKey, null), loadJSON<CustomerAction[]>(queueKey, [])]);
      if (cancelled) return;
      const loaded: State = { key: snapshotKey, snapshot, queue, loaded: true };
      latest.current = loaded;
      setState(loaded);
      setSyncError(null);
      await sync(snapshotKey);
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshotKey, queueKey, sync]);

  const refresh = useCallback(async () => (snapshotKey ? sync(snapshotKey) : null), [snapshotKey, sync]);

  // Back in the foreground: send anything queued and pick up changes made on the website or by Drive Precise.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const run = useCallback(
    async <T extends Record<string, unknown>>(action: CustomerAction): Promise<T & { queued?: boolean }> => {
      const key = snapshotKey;
      try {
        const { result, snapshot } = await postAction<T>(action);
        if (snapshot) setState((prev) => (prev.key === key ? { ...prev, snapshot: prev.queue.reduce(applyLocally, snapshot) } : prev));
        else if (action.action === 'account.delete') setState((prev) => (prev.key === key ? { ...prev, snapshot: null, queue: [] } : prev));
        return result;
      } catch (error) {
        const now = latest.current;
        if (error instanceof CoreError && error.offline && isQueueable(action) && key && now.key === key && now.snapshot) {
          const queue = enqueue(now.queue, action);
          const next: State = { ...now, snapshot: applyLocally(now.snapshot, action), queue };
          latest.current = next;
          setState(next);
          setSyncError(waiting(queue.length));
          return { queued: true } as T & { queued?: boolean };
        }
        if (error instanceof CoreError && error.offline) {
          // Bookings, quote decisions and redemptions need the live diary and balance: say plainly nothing went.
          throw new CoreError(0, 'offline', 'No signal — this needs a connection. Nothing was sent; try again when you have signal.');
        }
        throw error;
      }
    },
    [snapshotKey],
  );

  const loadPublic = useCallback(async () => {
    try {
      const data = await fetchPublic();
      setPublicData(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const wipeLocal = useCallback(async () => {
    if (snapshotKey) await removeKey(snapshotKey);
    if (queueKey) await removeKey(queueKey);
    latest.current = EMPTY;
    setState(EMPTY);
    setSyncError(null);
  }, [snapshotKey, queueKey]);

  const current = state.key === snapshotKey ? state : EMPTY;

  return (
    <DataContext.Provider
      value={{
        snapshot: current.snapshot,
        publicData,
        ready: !user || (current.loaded && (current.snapshot !== null || syncError !== null)),
        syncError,
        pending: current.queue.length,
        refresh,
        loadPublic,
        run,
        wipeLocal,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}
