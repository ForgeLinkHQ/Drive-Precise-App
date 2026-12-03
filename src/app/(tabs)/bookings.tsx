import { useRouter } from 'expo-router';
import { CalendarCheck, CalendarX, FileText, Repeat } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Empty, Screen, Section, Segmented, StatusPill, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { fmtDay } from '@/lib/dates';
import { gbp } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { CustomerBooking } from '@/lib/types';

const OPEN: CustomerBooking['status'][] = ['requested', 'awaiting_date', 'confirmed', 'on_the_way', 'in_progress'];

/** Every visit and every quote, and the quickest way to book the same again. */
export default function Bookings() {
  const router = useRouter();
  const { colors } = useSettings();
  const { snapshot } = useData();
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  if (!snapshot) return <Screen title="Bookings">{null}</Screen>;

  const upcoming = snapshot.bookings.filter((b) => OPEN.includes(b.status));
  const history = snapshot.bookings.filter((b) => !OPEN.includes(b.status));
  const list = tab === 'upcoming' ? upcoming : history;
  const last = history.find((b) => b.status === 'completed' && b.services.length);
  const car = (id: string | null) => snapshot.vehicles.find((v) => v.id === id);

  return (
    <Screen title="Bookings" subtitle="Book, rebook and see every visit">
      <Button title="Book a visit" icon={CalendarCheck} onPress={() => router.push('/booking/new')} />
      {last ? (
        <Button
          title="Book the same again"
          icon={Repeat}
          variant="secondary"
          style={{ marginTop: space.s }}
          hint={`${last.work} for ${car(last.vehicleId) ? vehicleName(car(last.vehicleId)!) : 'the same car'}`}
          onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: last.vehicleId ?? '', service: last.services.join(',') } })}
        />
      ) : null}

      {snapshot.quotes.length ? (
        <Section title="Quotes">
          {snapshot.quotes.map((q) => (
            <Card key={q.id} onPress={() => router.push(`/quote/${q.id}`)} label={`Quote ${q.reference}, ${gbp(q.total)}, ${q.canDecide ? 'waiting for you' : q.status.replace('_', ' ')}`}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <FileText size={22} color={colors.goldText} />
                <View style={{ flex: 1 }}>
                  <T weight="700">
                    Quote {q.reference} · {gbp(q.total)}
                  </T>
                  <T v="small" color="muted">
                    {car(q.vehicleId) ? `${car(q.vehicleId)!.registration} · ` : ''}
                    {q.canDecide ? 'Waiting for your decision' : q.status === 'part_approved' ? 'Partly approved' : q.status.charAt(0).toUpperCase() + q.status.slice(1)}
                  </T>
                </View>
                {q.canDecide ? <StatusPill status="soon" text="Decide" /> : null}
              </View>
            </Card>
          ))}
        </Section>
      ) : null}

      <View style={{ marginTop: space.xl }}>
        <Segmented
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: `Upcoming (${upcoming.length})` },
            { value: 'history', label: 'History' },
          ]}
        />
      </View>

      {list.length === 0 ? (
        <Empty icon={tab === 'upcoming' ? CalendarCheck : CalendarX} title={tab === 'upcoming' ? 'Nothing booked' : 'No past visits yet'} body={tab === 'upcoming' ? 'We come to you — book a visit and pick a day.' : undefined} />
      ) : (
        <Section>
          {list.map((b) => {
            const c = car(b.vehicleId);
            return (
              <Card key={b.id} onPress={() => router.push(`/booking/${b.id}`)} label={`${b.statusLabel}. ${b.work}`}>
                <T weight="700">{b.date ? `${fmtDay(b.date)}${b.slot ? ` · ${b.slot}` : ''}` : b.requestedDate ? `Asked for ${fmtDay(b.requestedDate)}${b.requestedSlot ? ` · ${b.requestedSlot}` : ''}` : 'Date to agree'}</T>
                <T v="small" color="muted" numberOfLines={2}>
                  {c ? `${c.registration} · ` : ''}
                  {b.work}
                </T>
                <View style={{ marginTop: space.s }}>
                  <StatusPill status={b.status === 'cancelled' ? 'unknown' : b.status === 'requested' || b.status === 'awaiting_date' ? 'soon' : 'ok'} text={b.statusLabel} />
                </View>
              </Card>
            );
          })}
        </Section>
      )}
    </Screen>
  );
}
