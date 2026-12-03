/**
 * Steel & gold — matches the Drive Precise invoices.
 * Every text/background pair below is at least WCAG AA (4.5:1); status colours
 * are always paired with an icon and words, never colour alone.
 */
import type { DueStatus } from './types';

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
  bg: '#0E1116',
  surface: '#171B22',
  surface2: '#212733',
  border: '#343C4A',
  text: '#F2F4F7',
  muted: '#AEB7C4',
  gold: '#D4AF37',
  onGold: '#14110A',
  goldText: '#E2C25A',
  ok: '#5BD39A',
  soon: '#F5C451',
  overdue: '#FF8A80',
  unknown: '#9DB4FF',
  focus: '#E2C25A',
  plate: '#F7D117',
  plateText: '#111111',
  scrim: 'rgba(0,0,0,0.6)',
};

export const light: Palette = {
  bg: '#F3F4F6',
  surface: '#FFFFFF',
  surface2: '#EBEEF2',
  border: '#CDD3DB',
  text: '#12161C',
  muted: '#4A5361',
  gold: '#C9A227',
  onGold: '#14110A',
  goldText: '#7A5C00',
  ok: '#17703F',
  soon: '#8A5A00',
  overdue: '#B42318',
  unknown: '#2F4FB0',
  focus: '#7A5C00',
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
