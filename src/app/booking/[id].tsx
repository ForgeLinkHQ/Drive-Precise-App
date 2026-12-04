import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarX, Circle, CircleCheck, ClipboardCheck, FileText, MessageCircle, Phone, Repeat, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, ListRow, Plate, Screen, Section, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { messageOf } from '@/lib/core';
import { fmtDay } from '@/lib/dates';
import { openUrl } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { BookingStatus } from '@/lib/types';

const STAGES: { keys: BookingStatus[]; label: string }[] = [
  { keys: ['requested', 'awaiting_date'], label: 'Requested' },
  { keys: ['confirmed'], label: 'Confirmed' },
  { keys: ['on_the_way'], label: 'On the way' },
  { keys: ['in_progress'], label: 'Being worked on' },
  { keys: ['completed'], label: 'Done' },
];

/** One visit: where it stands, when and where, and what came of it. */
export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { snapshot, run, refresh } = useData();
  const { colors } = useSettings();
  const { confirm, toast } = useFeedback();
  const b = snapshot?.bookings.find((x) => x.id === id);
  const [checked, setChecked] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Opened from a notification for a visit this phone hasn't heard about yet: ask before saying "not found".
  useEffect(() => {
    if (!b) void refresh().finally(() => setChecked(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!snapshot || !b) {
    return (
      <Screen back>
        {!checked ? <T color="muted">Looking for this visit…</T> : <Empty icon={TriangleAlert} title="Booking not found" body="It may have been cancelled. Give us a call if that’s unexpected." />}
      </Screen>
    );
  }
  const car = snapshot.vehicles.find((v) => v.id === b.vehicleId);
  const stageIdx = STAGES.findIndex((s) => s.keys.includes(b.status));
  const when = b.date ? `${fmtDay(b.date, true)}${b.slot ? `, from ${b.slot}` : ''}` : b.requestedDate ? `You asked for ${fmtDay(b.requestedDate, true)}${b.requestedSlot ? ` at ${b.requestedSlot}` : ''}` : 'Date to agree';
  const { business } = snapshot;

  const cancel = async () => {
    const ok = await confirm({ title: 'Cancel this visit?', body: 'We’ll let Drive Precise know straight away.', confirm: 'Cancel visit', cancel: 'Keep it', danger: true });
    if (!ok || cancelling) return;
    setCancelling(true);
    try {
      await run({ action: 'booking.cancel', id: b.id });
      toast('Visit cancelled');
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Screen
      back
      title={b.statusLabel}
      subtitle={b.reference ?? undefined}
      footer={
        b.status === 'completed' || b.status === 'cancelled' ? (
          <Button title="Book the same again" icon={Repeat} onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: b.vehicleId ?? '', service: b.services.join(',') } })} />
        ) : b.canCancel ? (
          <Button title="Cancel this visit" icon={CalendarX} variant="secondary" onPress={cancel} />
        ) : null
      }
    >
      {b.status === 'on_the_way' ? <Banner tone="ok" title={`${business.mechanicName.split(' ')[0]} is on the way${b.etaMinutes ? ` — about ${b.etaMinutes} minutes` : ''}`} /> : null}
      {b.status === 'cancelled' && b.cancellationReason ? <Banner tone="warn" title="Cancelled" body={b.cancellationReason} /> : null}

      {b.status !== 'cancelled' ? (
        <View accessibilityLabel={`Progress: ${STAGES[Math.max(0, stageIdx)].label}`} style={{ flexDirection: 'row', gap: space.xs, marginBottom: space.l }}>
          {STAGES.map((s, i) => (
            <View key={s.label} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              {i <= stageIdx ? <CircleCheck size={20} color={colors.ok} /> : <Circle size={20} color={colors.muted} />}
              <T v="tiny" align="center" color={i <= stageIdx ? 'text' : 'muted'}>
                {s.label}
              </T>
            </View>
          ))}
        </View>
      ) : null}

      <Card>
        {car ? <Plate reg={car.registration} /> : null}
        <T weight="700" style={{ marginTop: space.s }}>
          {car ? vehicleName(car) : 'Your car'}
        </T>
        <T style={{ marginTop: space.s }}>{b.work}</T>
        <T v="small" color="muted" style={{ marginTop: space.s }}>
          {when}
        </T>
        {b.address ? (
          <T v="small" color="muted">
            {b.address} {b.postcode}
          </T>
        ) : null}
        {b.notes ? (
          <T v="small" style={{ marginTop: space.s }}>
            “{b.notes}”
          </T>
        ) : null}
      </Card>

      {b.reportIds.length || b.quoteIds.length ? (
        <Section title="From this visit">
          {b.reportIds.map((rid) => (
            <ListRow key={rid} icon={ClipboardCheck} title="Read the report" sub="Everything we checked and found" onPress={() => router.push(`/report/${rid}`)} />
          ))}
          {b.quoteIds.map((qid) => (
            <ListRow key={qid} icon={FileText} title="See the quote" sub="Approve all of it, or just what you want" onPress={() => router.push(`/quote/${qid}`)} />
          ))}
        </Section>
      ) : null}

      <Section title="Questions?">
        <ListRow icon={Phone} title={`Call ${business.phoneDisplay}`} onPress={() => openUrl(`tel:${business.phoneE164}`)} />
        <ListRow icon={MessageCircle} title="WhatsApp us" onPress={() => openUrl(`https://wa.me/${business.phoneE164.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi, about booking ${b.reference ?? ''}`)}`)} />
      </Section>
    </Screen>
  );
}
