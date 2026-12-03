import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarX, Circle, CircleCheck, Repeat, TriangleAlert, Wrench } from 'lucide-react-native';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Button, Card, Empty, ListRow, Plate, Screen, Section, StatusPill, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { BOOKING_STATUS, serviceInfo } from '@/lib/catalogue';
import { fmtDate, fmtDay, todayISO } from '@/lib/dates';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { BookingStatus } from '@/lib/types';

const STAGES: { key: BookingStatus; label: string }[] = [
  { key: 'requested', label: 'Requested' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'in-progress', label: 'Being worked on' },
  { key: 'completed', label: 'Done' },
];

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const data = useData();
  const { colors } = useSettings();
  const { confirm, toast } = useFeedback();
  const b = data.bookings.find((x) => x.id === id);

  if (!b) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Booking not found" />
      </Screen>
    );
  }
  const car = data.vehicle(b.vehicleId);
  const st = BOOKING_STATUS[b.status];
  const stageIdx = STAGES.findIndex((s) => s.key === b.status);
  const canCancel = (b.status === 'requested' || b.status === 'confirmed') && b.date > todayISO();
  const quote = data.quotes.find((q) => q.bookingId === b.id);

  return (
    <Screen
      back
      title={serviceInfo(b.service).label}
      subtitle={b.status === 'completed' ? fmtDate(b.date) : `${fmtDay(b.date, true)} · ${b.slot === 'AM' ? 'Morning' : 'Afternoon'}`}
      footer={
        b.status === 'completed' || b.status === 'cancelled' ? (
          <Button
            title="Book this again"
            icon={Repeat}
            onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: b.vehicleId, service: b.service } })}
          />
        ) : undefined
      }
    >
      <StatusPill status={st.tone} text={st.text} big />

      {b.status !== 'cancelled' ? (
        <Section title="Progress">
          <Card>
            {STAGES.map((s, k) => {
              const doneStage = k <= stageIdx;
              const Icon = doneStage ? CircleCheck : Circle;
              return (
                <View key={s.key} accessible accessibilityLabel={`${s.label}${doneStage ? ', done' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 40 }}>
                  <Icon size={22} color={doneStage ? colors.ok : colors.muted} />
                  <T weight={k === stageIdx ? '800' : '500'} color={doneStage ? 'text' : 'muted'}>
                    {s.label}
                  </T>
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}

      <Section title="Details">
        <Card style={{ gap: space.m }}>
          {car ? (
            <View style={{ gap: 4 }}>
              <Plate reg={car.registration} />
              <T weight="700">{vehicleName(car)}</T>
            </View>
          ) : null}
          <T>
            <T weight="700">Where: </T>
            {b.address || b.location}
          </T>
          {b.notes ? (
            <T>
              <T weight="700">Your notes: </T>
              {b.notes}
            </T>
          ) : null}
          {b.summary ? (
            <T>
              <T weight="700">Work done: </T>
              {b.summary}
            </T>
          ) : null}
          {b.priceGBP ? <T v="heading">Total £{b.priceGBP.toLocaleString('en-GB')}</T> : null}
        </Card>
      </Section>

      {quote ? (
        <Section>
          <Card>
            <ListRow icon={Wrench} title="Extra work found" sub={quote.status === 'awaiting' ? 'Waiting for your OK' : 'You’ve answered'} onPress={() => router.push(`/repairs/${quote.id}`)} />
          </Card>
        </Section>
      ) : null}

      {canCancel ? (
        <Section>
          <Button
            title="Cancel this booking"
            icon={CalendarX}
            variant="danger"
            onPress={async () => {
              if (await confirm({ title: 'Cancel this booking?', body: `${serviceInfo(b.service).label} on ${fmtDay(b.date, true)}.`, confirm: 'Cancel booking', cancel: 'Keep it', danger: true })) {
                data.cancelBooking(b.id);
                toast('Booking cancelled');
              }
            }}
          />
        </Section>
      ) : null}
    </Screen>
  );
}
