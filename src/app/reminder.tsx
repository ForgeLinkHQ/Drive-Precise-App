/** Set or change a date — MOT, tax, insurance, last service — or add the customer's own reminder. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { DatePick } from '@/components/inputs';
import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Chip, ChipRow, Field, Plate, Stepper, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { messageOf } from '@/lib/core';
import { addMonths, todayISO } from '@/lib/dates';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { CustomerAction, DueKind, ISODate } from '@/lib/types';

const PRESETS = ['Tyres', 'Cambelt', 'Brake fluid', 'Wiper blades', 'Breakdown cover', 'Warranty ends', 'Parking permit', 'Winter check'];
const REPEATS: { label: string; months: number | null }[] = [
  { label: 'Just once', months: null },
  { label: 'Every year', months: 12 },
  { label: 'Every 2 years', months: 24 },
];

export default function ReminderEditor() {
  const p = useLocalSearchParams<{ vehicleId: string; kind?: DueKind }>();
  const router = useRouter();
  const { snapshot, run } = useData();
  const { toast } = useFeedback();
  const v = snapshot?.vehicles.find((x) => x.id === p.vehicleId);
  const kind: DueKind = p.kind ?? 'custom';
  const today = (snapshot?.today ?? todayISO()) as ISODate;

  const initialDate = kind === 'mot' ? v?.motDue : kind === 'tax' ? v?.taxDue : kind === 'insurance' ? v?.insuranceDue : kind === 'service' ? v?.lastServiceDate : null;
  const [date, setDate] = useState<ISODate | undefined>(initialDate ?? undefined);
  const [insurer, setInsurer] = useState(v?.insurer ?? '');
  const [miles, setMiles] = useState(v?.lastServiceMileage ?? 0);
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  if (!v) return null;

  const save = async () => {
    if (!date) return;
    let action: CustomerAction;
    if (kind === 'mot') action = { action: 'vehicle.update', id: v.id, patch: { motDue: date } };
    else if (kind === 'tax') action = { action: 'vehicle.update', id: v.id, patch: { taxDue: date } };
    else if (kind === 'insurance') action = { action: 'vehicle.update', id: v.id, patch: { insuranceDue: date, insurer: insurer.trim() || null } };
    else if (kind === 'service') action = { action: 'vehicle.update', id: v.id, patch: { lastServiceDate: date, lastServiceMileage: miles || null } };
    else action = { action: 'reminder.add', vehicleId: v.id, title: title.trim(), dueDate: date, repeatMonths: repeat };
    setBusy(true);
    try {
      const res = await run(action);
      toast(res.queued ? 'Saved — we’ll sync it when you’re back online' : 'Saved — reminders updated');
      router.back();
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Plate reg={v.registration} size="s" />
      <T v="small" color="muted">
        {vehicleName(v)}
      </T>
    </View>
  );

  const dateStep = (t: string, help: string, past = false): Step => ({
    key: 'date',
    title: t,
    help,
    valid: !!date,
    render: () => (
      <View style={{ gap: space.l }}>
        {header}
        <DatePick value={date} onChange={setDate} from={past ? addMonths(today, -23) : undefined} months={past ? 24 : 14} max={past ? today : undefined} />
        {kind === 'insurance' ? <Field label="Insurer (optional)" value={insurer} onChangeText={setInsurer} autoCapitalize="words" maxLength={60} /> : null}
      </View>
    ),
  });

  let steps: Step[];
  if (kind === 'mot') steps = [dateStep('When does the MOT run out?', 'It’s on your MOT certificate, or check gov.uk.')];
  else if (kind === 'tax') steps = [dateStep('When is the tax due?', 'Check the DVLA reminder letter or your bank statement.')];
  else if (kind === 'insurance') steps = [dateStep('When does the insurance renew?', 'It’s on your policy documents or renewal email.')];
  else if (kind === 'service')
    steps = [
      dateStep('When was it last serviced?', 'Check the service book or your last invoice.', true),
      {
        key: 'miles',
        title: 'What was the mileage?',
        help: 'On the invoice or service stamp. Skip if you don’t know.',
        optional: true,
        render: () => <Stepper value={miles} onChange={setMiles} step={1000} label="Mileage at last service" />,
      },
    ];
  else
    steps = [
      {
        key: 'what',
        title: 'What should we remind you about?',
        valid: title.trim().length > 1,
        render: (next) => (
          <View style={{ gap: space.l }}>
            {header}
            <ChipRow>
              {PRESETS.map((x) => (
                <Chip
                  key={x}
                  label={x}
                  selected={title === x}
                  onPress={() => {
                    setTitle(x);
                    next();
                  }}
                />
              ))}
            </ChipRow>
            <Field label="Or type your own" value={PRESETS.includes(title) ? '' : title} onChangeText={setTitle} placeholder="e.g. Renew parking permit" maxLength={80} />
          </View>
        ),
      },
      dateStep('When is it due?', 'We’ll remind you ahead of time.'),
      {
        key: 'repeat',
        title: 'Does it repeat?',
        render: () => (
          <ChipRow>
            {REPEATS.map((o) => (
              <Chip key={o.label} label={o.label} grow selected={repeat === o.months} onPress={() => setRepeat(o.months)} />
            ))}
          </ChipRow>
        ),
      },
    ];

  return <SlideFlow steps={steps} onClose={() => router.back()} onFinish={save} finishLabel="Save" busy={busy} />;
}
