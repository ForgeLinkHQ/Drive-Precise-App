import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { loadJSON, saveJSON } from './storage';
import { dark, highContrast, light, type Palette } from './theme';
import type { ReminderPrefs } from './types';

export type Settings = {
  appearance: 'system' | 'light' | 'dark';
  highContrast: boolean;
  textSize: 1 | 1.15 | 1.3; // on top of the phone's own text size
  reduceMotion: 'system' | 'on' | 'off';
  haptics: boolean;
  appLock: boolean;
  reminders: ReminderPrefs;
};

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  highContrast: false,
  textSize: 1,
  reduceMotion: 'system',
  haptics: true,
  appLock: false,
  reminders: {
    enabled: true,
    leadDays: [30, 7, 1],
    hour: 9,
    kinds: { mot: true, tax: true, insurance: true, service: true, custom: true },
  },
};

type Ctx = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  colors: Palette;
  isDark: boolean;
  scale: number;
  reduceMotion: boolean;
  ready: boolean;
};

const SettingsContext = createContext<Ctx | null>(null);
const KEY = 'dp.settings.v1';

export function SettingsProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);

  useEffect(() => {
    loadJSON(KEY, DEFAULT_SETTINGS).then((s) => {
      setSettings({ ...DEFAULT_SETTINGS, ...s, reminders: { ...DEFAULT_SETTINGS.reminders, ...s.reminders } });
      setReady(true);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduceMotion);
    return () => sub.remove();
  }, []);

  const value = useMemo<Ctx>(() => {
    const isDark = settings.appearance === 'system' ? scheme !== 'light' : settings.appearance === 'dark';
    const colors = settings.highContrast ? highContrast : isDark ? dark : light;
    const reduceMotion =
      settings.reduceMotion === 'system' ? systemReduceMotion : settings.reduceMotion === 'on';
    return {
      settings,
      update: (patch) =>
        setSettings((prev) => {
          const next = { ...prev, ...patch };
          saveJSON(KEY, next);
          return next;
        }),
      colors,
      isDark: isDark || settings.highContrast,
      scale: settings.textSize,
      reduceMotion,
      ready,
    };
  }, [settings, scheme, systemReduceMotion, ready]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings outside SettingsProvider');
  return ctx;
}
