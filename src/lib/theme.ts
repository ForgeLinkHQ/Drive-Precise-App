/**
 * Navy and blue — the same family as the website, so the app, the site and the
 * emails read as one business. (The palette keys keep their original names:
 * `gold` is the accent fill, `goldText` the accent as text.)
 * Every text/background pair below is at least WCAG AA (4.5:1); status colours
 * are always paired with an icon and words, never colour alone.
 */
import type { DueStatus } from './contract';

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  gold: string; // fills: buttons, highlights
  onGold: string; // text on gold fills
  goldText: string; // gold used as text on bg/surface
  ok: string;
  soon: string;
  overdue: string;
  unknown: string;
  focus: string;
  plate: string;
  plateText: string;
  scrim: string;
};

export const dark: Palette = {
  bg: '#0E1424',
  surface: '#161E33',
  surface2: '#1F2A44',
  border: '#33415F',
  text: '#F2F5FA',
  muted: '#AEB9CC',
  gold: '#5B95F2',
  onGold: '#0A1020',
  goldText: '#8DB6FF',
  ok: '#5BD39A',
  soon: '#F5C451',
  overdue: '#FF8A80',
  unknown: '#B4C6FF',
  focus: '#8DB6FF',
  plate: '#F7D117',
  plateText: '#111111',
  scrim: 'rgba(0,0,0,0.6)',
};

export const light: Palette = {
  bg: '#F4F6FA',
  surface: '#FFFFFF',
  surface2: '#E9EDF4',
  border: '#CBD3E0',
  text: '#121A2E',
  muted: '#4A5468',
  gold: '#1F3B7A',
  onGold: '#FFFFFF',
  goldText: '#1F4F9E',
  ok: '#17703F',
  soon: '#8A5A00',
  overdue: '#B42318',
  unknown: '#2F4FB0',
  focus: '#1F4F9E',
  plate: '#F7D117',
  plateText: '#111111',
  scrim: 'rgba(0,0,0,0.45)',
};

/** For low-vision users: pure black, white and yellow, heavy borders. */
export const highContrast: Palette = {
  bg: '#000000',
  surface: '#000000',
  surface2: '#111111',
  border: '#FFFFFF',
  text: '#FFFFFF',
  muted: '#FFFFFF',
  gold: '#FFD60A',
  onGold: '#000000',
  goldText: '#FFD60A',
  ok: '#7CFFB2',
  soon: '#FFD60A',
  overdue: '#FF9E9E',
  unknown: '#B8C8FF',
  focus: '#FFD60A',
  plate: '#FFD60A',
  plateText: '#000000',
  scrim: 'rgba(0,0,0,0.8)',
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };
export const radius = { s: 8, m: 14, l: 20, pill: 999 };
/** Minimum touch target (Android 48dp; iOS 44pt). We use the larger everywhere. */
export const TOUCH = 48;

export const type = {
  hero: 30,
  title: 24,
  heading: 19,
  body: 16,
  small: 14,
  tiny: 13,
};

export function statusColor(p: Palette, s: DueStatus): string {
  return s === 'overdue' ? p.overdue : s === 'soon' ? p.soon : s === 'unknown' ? p.unknown : p.ok;
}

export function statusWord(s: DueStatus): string {
  return s === 'overdue' ? 'Overdue' : s === 'soon' ? 'Due soon' : s === 'unknown' ? 'Needs a date' : 'All good';
}
