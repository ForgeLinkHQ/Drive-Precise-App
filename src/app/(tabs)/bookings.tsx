import { useRouter } from 'expo-router';
import { CalendarCheck, CalendarX, Repeat } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Empty, Screen, Section, Segmented, StatusPill, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { BOOKING_STATUS as STATUS_TEXT, serviceInfo } from '@/lib/catalogue';
import { fmtDate, fmtDay, todayISO } from '@/lib/dates';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';

export default function Bookings() {
  const router = useRouter();
  const data = useData();
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const today = todayISO();
  const upcoming = data.bookings
    .filter((b) => ['requested', 'confirmed', 'in-progress'].includes(b.status) && b.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const history = data.bookings
    .filter((b) => !upcoming.includes(b))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const list = tab === 'upcoming' ? upcoming : history;
  const spent = history.filter((b) => b.status === 'completed').reduce((s, b) => s + (b.priceGBP ?? 0), 0);
  const last = history.find((b) => b.status === 'completed');

  return (
    <Screen title="Bookings" subtitle="Book, rebook and see every visit">
      <Button title="Book a visit" icon={CalendarCheck} onPress={() => router.push('/booking/new')} />
      {last ? (
        <Button
          title={`Rebook: ${serviceInfo(last.service).short}`}
          icon={Repeat}
          variant="secondary"
          style={{ marginTop: space.s }}
          hint={`Same job for ${data.vehicle(last.vehicleId) ? vehicleName(data.vehicle(last.vehicleId)!) : 'the same car'}`}
          onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: last.vehicleId, service: last.service } })}
        />
      ) : null}

      <Section>
        <Segmented
          label="Which bookings"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: `Upcoming (${upcoming.length})` },
            { value: 'history', label: `History (${history.length})` },
          ]}
        />
      </Section>

      <Section>
        {list.length === 0 ? (
          <Empty
            icon={tab === 'upcoming' ? CalendarCheck : CalendarX}
            title={tab === 'upcoming' ? 'Nothing booked' : 'No past visits yet'}
            body={tab === 'upcoming' ? 'Book a service, MOT prep or repair in under a minute.' : 'Every visit with Drive Precise will be listed here.'}
          />
        ) : (
          list.map((b) => {
            const car = data.vehicle(b.vehicleId);
            const st = STATUS_TEXT[b.status];
            return (
              <Card
                key={b.id}
                onPress={() => router.push(`/booking/${b.id}`)}
                label={`${serviceInfo(b.service).label}, ${fmtDay(b.date, true)}, ${car ? vehicleName(car) : ''}. ${st.text}${b.priceGBP ? `. £${b.priceGBP}` : ''}`}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T weight="700">{serviceInfo(b.service).label}</T>
                    <T v="small" color="muted">
                      {tab === 'upcoming' ? `${fmtDay(b.date)} · ${b.slot === 'AM' ? 'Morning' : 'Afternoon'}` : fmtDate(b.date)}
                      {car ? ` · ${vehicleName(car)}` : ''}
                    </T>
                  </View>
                  {b.priceGBP ? <T weight="800">£{b.priceGBP}</T> : null}
                </View>
                <View style={{ marginTop: space.s }}>
                  <StatusPill status={st.tone} text={st.text} />
                </View>
              </Card>
            );
          })
        )}
      </Section>
      {tab === 'history' && spent ? (
        <T v="small" color="muted" align="center" style={{ marginTop: space.l }}>
          £{spent.toLocaleString('en-GB')} spent with Drive Precise across {history.filter((b) => b.status === 'completed').length} visits
        </T>
      ) : null}
    </Screen>
  );
}
