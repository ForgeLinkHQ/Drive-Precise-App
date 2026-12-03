import { Bell, ChevronRight, ClipboardCheck, Landmark, Shield, Wrench, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { fmtDate, fmtDay, relDays, shortDays, todayISO } from '@/lib/dates';
import { coveringBooking, KIND_LABEL, worstStatus } from '@/lib/schedule';
import { useSettings } from '@/lib/settings';
import { space, statusWord } from '@/lib/theme';
import type { Booking, DueItem, DueKind, Vehicle } from '@/lib/types';

import { Button, Card, Plate, StatusPill, T } from './ui';

export const KIND_ICON: Record<DueKind, LucideIcon> = {
  mot: ClipboardCheck,
  tax: Landmark,
  insurance: Shield,
  service: Wrench,
  custom: Bell,
};

export function vehicleName(v: Vehicle): string {
  const make = v.make ? v.make.charAt(0) + v.make.slice(1).toLowerCase() : 'Car';
  return [make === 'Bmw' ? 'BMW' : make === 'Mini' ? 'MINI' : make, v.model].filter(Boolean).join(' ');
}

/** Garage/Home card: plate, name, who drives it and four at-a-glance statuses. */
export function VehicleCard({ v, items, onPress, bookings = [] }: { v: Vehicle; items: DueItem[]; onPress: () => void; bookings?: Booking[] }) {
  const { colors } = useSettings();
  const today = todayISO();
  const core = (['mot', 'tax', 'insurance', 'service'] as DueKind[]).map((k) => items.find((i) => i.kind === k)!).filter(Boolean);
  const booked = (i: DueItem) => coveringBooking(i, bookings, today);
  const worst = worstStatus(core.filter((i) => !booked(i)));
  const pillText = (i: DueItem) => {
    const b = booked(i);
    if (b) return `${KIND_LABEL[i.kind]} booked ${fmtDay(b.date).split(' ').slice(1).join(' ')}`;
    if (i.kind === 'tax' && i.action === 'none') return 'Tax SORN';
    if (i.status === 'unknown') return `${KIND_LABEL[i.kind]} date?`;
    return `${KIND_LABEL[i.kind]} ${shortDays(i.daysLeft)}`;
  };
  const summary = core
    .map((i) => `${KIND_LABEL[i.kind]} ${booked(i) ? 'booked in' : i.status === 'unknown' ? 'needs a date' : relDays(i.daysLeft)}`)
    .join(', ');
  return (
    <Card onPress={onPress} label={`${vehicleName(v)}, ${v.registration}. ${statusWord(worst)}. ${summary}`} hint="Opens this car">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Plate reg={v.registration} />
          <T weight="700">{vehicleName(v)}</T>
          <T v="small" color="muted">
            {[v.colour, v.year, v.isFamily ? `Driven by ${v.driver}` : v.driver === 'Me' ? 'Your car' : v.driver].filter(Boolean).join(' · ')}
          </T>
        </View>
        <ChevronRight color={colors.muted} size={22} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.m }}>
        {core.map((i) => (
          <StatusPill
            key={i.key}
            status={booked(i) ? 'ok' : i.status}
            text={pillText(i)}
            label={`${KIND_LABEL[i.kind]}: ${booked(i) ? 'booked in with Drive Precise' : i.status === 'unknown' ? 'needs a date' : relDays(i.daysLeft)}`}
          />
        ))}
      </View>
    </Card>
  );
}

/** One due item with its next action. */
export function DueRow({ item, onAction, booked }: { item: DueItem; onAction?: () => void; booked?: Booking }) {
  const { colors } = useSettings();
  const Icon = KIND_ICON[item.kind];
  const actionLabel = booked
    ? undefined
    : item.action === 'book' ? 'Book' : item.action === 'renew' ? 'Done it' : item.action === 'set' ? 'Add date' : undefined;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.m,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <View
        accessible
        accessibilityLabel={`${item.title}. ${item.status === 'unknown' ? 'No date yet' : `${relDays(item.daysLeft)}, ${fmtDate(item.dueDate)}`}. ${item.basis}`}
        style={{ flex: 1, flexDirection: 'row', gap: space.m, alignItems: 'center' }}
      >
        <Icon size={22} color={colors.goldText} />
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="700">{item.title}</T>
          <T v="small" color="muted">
            {item.dueDate ? `${fmtDate(item.dueDate)} · ${item.basis}` : item.basis}
          </T>
          {booked ? (
            <StatusPill status="ok" text={`Booked ${fmtDay(booked.date)}`} label={`Booked with Drive Precise for ${fmtDay(booked.date, true)}`} />
          ) : (
            <StatusPill status={item.status} text={item.action === 'none' ? 'Off road' : item.status === 'unknown' ? 'Needs a date' : relDays(item.daysLeft)} />
          )}
        </View>
      </View>
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} variant={item.action === 'book' ? 'primary' : 'secondary'} compact /> : null}
    </View>
  );
}

/** "MOT due in 12 days", "Insurance renews tomorrow", "Add your tax date" */
export function dueHeadline(d: DueItem): string {
  if (d.status === 'unknown') return d.kind === 'service' ? 'When was it last serviced?' : `Add your ${d.title.toLowerCase()} date`;
  const verb = d.kind === 'insurance' ? 'renews' : d.status === 'overdue' ? 'was due' : 'due';
  if (d.status === 'overdue') return `${d.title} ${verb} ${Math.abs(d.daysLeft!)} days ago`;
  return `${d.title} ${verb} ${relDays(d.daysLeft).toLowerCase()}`;
}
