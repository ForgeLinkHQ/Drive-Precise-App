/** Tiny shared store for "has the customer unlocked the app this session?" */
import { useSyncExternalStore } from 'react';

let unlocked = false;
const listeners = new Set<() => void>();

export function setUnlocked(v: boolean): void {
  if (unlocked === v) return;
  unlocked = v;
  listeners.forEach((l) => l());
}

export function useUnlocked(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => unlocked,
    () => unlocked,
  );
}
