/** Set or change a date: MOT, tax, insurance, last service, or the customer's own reminder. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { DatePick } from '@/components/inputs';
import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Chip, ChipRow, Field, Plate, Stepper, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { addMonths, todayISO } from '@/lib/dates';
import { useData, uid } from '@/lib/store';
import { space } from '@/lib/theme';
import type { DueKind, ISODate } from '@/lib/types';

const PRESETS = ['Tyres', 'Cambelt', 'Brake fluid', 'Air con re-gas', 'Breakdown cover', 'Warranty ends', 'Parking permit', 'Winter check'];

export default function ReminderEditor() {
  const p = useLocalSearchParams<{ vehicleId: string; kind: DueKind; customId?: string }>();
  const router = useRouter();
  const data = useData();
  const { toast } = useFeedback();
  const v = data.vehicle(p.vehicleId);
  const kind = (p.kind ?? 'custom') as DueKind;
  const existing = v?.custom.find((c) => c.id === p.customId);
  const today = todayISO();

  const initialDate =
    kind === 'mot' ? v?.motExpiry : kind === 'tax' ? v?.taxDue : kind === 'insurance' ? v?.insuranceRenewal : kind === 'service' ? v?.service.lastDate : existing?.dueDate;
  const [date, setDate] = useState<ISODate | undefined>(initialDate);
  const [insurer, setInsurer] = useState(v?.insurer ?? '');
  const [miles, setMiles] = useState(v?.service.lastMileage ?? 0);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [repeat, setRepeat] = useState<number | undefined>(existing?.repeatMonths);

  if (!v) return null;

  const save = () => {
    if (!date) return;
    if (kind === 'mot') data.updateVehicle(v.id, { motExpiry: date, source: v.source === 'dvla' ? 'dvla' : v.source });
    else if (kind === 'tax') data.updateVehicle(v.id, { taxDue: date, taxStatus: 'Taxed' });
    else if (kind === 'insurance') data.updateVehicle(v.id, { insuranceRenewal: date, insurer: insurer || undefined });
    else if (kind === 'service') data.updateVehicle(v.id, { service: { ...v.service, lastDate: date, lastMileage: miles || undefined } });
    else {
      const item = { id: existing?.id ?? uid('r'), title: title.trim(), dueDate: date, repeatMonths: repeat };
      data.updateVehicle(v.id, { custom: existing ? v.custom.map((c) => (c.id === existing.id ? item : c)) : [...v.custom, item] });
    }
    toast('Saved — reminders updated');
    router.back();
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
        {kind === 'insurance' ? <Field label="Insurer (optional)" value={insurer} onChangeText={setInsurer} autoCapitalize="words" /> : null}
      </View>
    ),
  });

  let steps: Step[];
  if (kind === 'mot') steps = [dateStep('When does the MOT run out?', 'It’s on your MOT certificate.')];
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
      ...(existing
        ? []
        : [
            {
              key: 'what',
              title: 'What should we remind you about?',
              valid: title.trim().length > 1,
              render: (next: () => void) => (
                <View style={{ gap: space.l }}>
                  {header}
                  <ChipRow>
                    {PRESETS.map((x) => (
                      <Chip key={x} label={x} selected={title === x} onPress={() => { setTitle(x); next(); }} />
                    ))}
                  </ChipRow>
                  <Field label="Or type your own" value={PRESETS.includes(title) ? '' : title} onChangeText={setTitle} placeholder="e.g. Renew parking permit" />
                </View>
              ),
            } as Step,
          ]),
      dateStep(existing ? `When is “${existing.title}” due?` : 'When is it due?', 'We’ll remind you ahead of time.'),
      {
        key: 'repeat',
        title: 'Does it repeat?',
        hideNext: false,
        render: () => (
          <ChipRow>
            {[
              { l: 'Just once', v: undefined },
              { l: 'Every year', v: 12 },
              { l: 'Every 2 years', v: 24 },
            ].map((o) => (
              <Chip key={o.l} label={o.l} grow selected={repeat === o.v} onPress={() => setRepeat(o.v)} />
            ))}
          </ChipRow>
        ),
      },
    ];

  return <SlideFlow steps={steps} onClose={() => router.back()} onFinish={save} finishLabel="Save" />;
}
