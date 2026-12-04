import { Bell, ChevronRight, ClipboardCheck, Landmark, Shield, Wrench, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { fmtDate, fmtDay, relDays, shortDays } from '@/lib/dates';
import { useSettings } from '@/lib/settings';
import { space, statusWord } from '@/lib/theme';
import type { CustomerBooking, CustomerVehicle, DueItem, DueKind, DueStatus } from '@/lib/types';

import { Button, Card, Plate, StatusPill, T } from './ui';

export const KIND_ICON: Record<DueKind, LucideIcon> = {
  mot: ClipboardCheck,
  tax: Landmark,
  insurance: Shield,
  service: Wrench,
  custom: Bell,
};

export const KIND_LABEL: Record<DueKind, string> = { mot: 'MOT', tax: 'Tax', insurance: 'Insurance', service: 'Service', custom: 'Reminder' };

/** Which catalogue services take care of a due item — the same map the Control Centre uses. */
const COVERED_BY: Partial<Record<DueKind, string[]>> = { service: ['minor-service', 'major-service'], mot: ['pre-mot-check'] };
const OPEN: CustomerBooking['status'][] = ['requested', 'awaiting_date', 'confirmed', 'on_the_way', 'in_progress'];

/** An open booking that already takes care of this item. */
export function bookingFor(item: DueItem, bookings: CustomerBooking[]): CustomerBooking | undefined {
  const covers = COVERED_BY[item.kind];
  if (!covers) return undefined;
  return bookings.find((b) => b.vehicleId === item.vehicleId && OPEN.includes(b.status) && b.services.some((s) => covers.includes(s)));
}

export function worstStatus(items: DueItem[]): DueStatus {
  if (items.some((i) => i.status === 'overdue')) return 'overdue';
  if (items.some((i) => i.status === 'soon')) return 'soon';
  if (items.some((i) => i.status === 'unknown' && i.action === 'set')) return 'unknown';
  return 'ok';
}

export function vehicleName(v: Pick<CustomerVehicle, 'make' | 'model'> & { nickname?: string | null }): string {
  if (v.nickname) return v.nickname;
  const make = v.make ? v.make.charAt(0) + v.make.slice(1).toLowerCase() : 'Car';
  return [make === 'Bmw' ? 'BMW' : make === 'Mini' ? 'MINI' : make, v.model].filter(Boolean).join(' ');
}

function bookedDate(b: CustomerBooking): string | null {
  return b.date ?? b.requestedDate;
}

/** Home card: plate, name, who drives it and four at-a-glance statuses. */
export function VehicleCard({ v, onPress, bookings = [] }: { v: CustomerVehicle; onPress: () => void; bookings?: CustomerBooking[] }) {
  const { colors } = useSettings();
  const core = (['mot', 'tax', 'insurance', 'service'] as DueKind[]).map((k) => v.due.find((i) => i.kind === k)).filter((i): i is DueItem => Boolean(i));
  const booked = (i: DueItem) => bookingFor(i, bookings);
  const worst = worstStatus(core.filter((i) => !booked(i)));
  const pillText = (i: DueItem) => {
    const b = booked(i);
    if (b) return bookedDate(b) ? `${KIND_LABEL[i.kind]} booked ${fmtDay(bookedDate(b)!).split(' ').slice(1).join(' ')}` : `${KIND_LABEL[i.kind]} booked`;
    if (i.kind === 'tax' && i.action === 'none') return 'Tax SORN';
    if (i.status === 'unknown') return `${KIND_LABEL[i.kind]} date?`;
    return `${KIND_LABEL[i.kind]} ${shortDays(i.daysLeft)}`;
  };
  const summary = core.map((i) => `${KIND_LABEL[i.kind]} ${booked(i) ? 'booked in' : i.status === 'unknown' ? 'needs a date' : relDays(i.daysLeft)}`).join(', ');
  return (
    <Card onPress={onPress} label={`${vehicleName(v)}, ${v.registration}. ${statusWord(worst)}. ${summary}`} hint="Opens this car">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Plate reg={v.registration} />
          <T weight="700">{vehicleName(v)}</T>
          <T v="small" color="muted">
            {[v.colour, v.year, v.driverName ? `Driven by ${v.driverName}` : null].filter(Boolean).join(' · ')}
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
      {v.recallStatus ? (
        <T v="small" color="overdue" weight="700" style={{ marginTop: space.s }}>
          Outstanding manufacturer recall — contact a franchised dealer.
        </T>
      ) : null}
    </Card>
  );
}

/** One due item with its next action. */
export function DueRow({ item, onAction, booked }: { item: DueItem; onAction?: () => void; booked?: CustomerBooking }) {
  const { colors } = useSettings();
  const Icon = KIND_ICON[item.kind];
  const actionLabel = booked
    ? undefined
    : item.action === 'book' && item.bookServices.length
      ? 'Book'
      : item.kind === 'custom'
        ? 'Done it'
        : item.action === 'set'
          ? 'Add date'
          : item.action === 'renew'
            ? 'Update'
            : undefined;
  const when = booked ? bookedDate(booked) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: 1, borderBottomColor: colors.border }}>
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
            <StatusPill status="ok" text={when ? `Booked ${fmtDay(when)}` : 'Booked in'} label={when ? `Booked with Drive Precise for ${fmtDay(when, true)}` : 'Booked in with Drive Precise'} />
          ) : (
            <StatusPill status={item.status} text={item.action === 'none' ? 'Off road' : item.status === 'unknown' ? 'Needs a date' : relDays(item.daysLeft)} />
          )}
        </View>
      </View>
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} variant={actionLabel === 'Book' ? 'primary' : 'secondary'} compact /> : null}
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

/** The most urgent thing across every car, ignoring what is already booked. */
export function nextUp(vehicles: CustomerVehicle[], bookings: CustomerBooking[]): DueItem | null {
  const score = (i: DueItem) =>
    i.status === 'overdue' ? -100_000 + (i.daysLeft ?? 0) : i.status === 'soon' ? (i.daysLeft ?? 0) : i.status === 'unknown' ? (i.action === 'set' ? 10_000 : 50_000) : 20_000 + (i.daysLeft ?? 0);
  const items = vehicles.flatMap((v) => v.due).filter((i) => i.action !== 'none' && !bookingFor(i, bookings));
  return items.sort((a, b) => score(a) - score(b))[0] ?? null;
}
