import { useLocalSearchParams, useRouter } from 'expo-router';
import { Briefcase, CircleCheck, House, MapPin } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Button, Card, Chip, ChipRow, Field, Plate, Screen, Segmented, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { serviceInfo, SERVICES } from '@/lib/catalogue';
import { addDays, fmtDay, todayISO, weekday } from '@/lib/dates';
import { tap } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';
import type { Booking, ISODate, ServiceType } from '@/lib/types';

/** Next 18 working days (Mon–Sat), starting tomorrow. Swap for live availability from Supabase when ready. */
function nextDays(): ISODate[] {
  const out: ISODate[] = [];
  let d = addDays(todayISO(), 1);
  while (out.length < 18) {
    if (weekday(d) !== 'Sun') out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export default function NewBooking() {
  const params = useLocalSearchParams<{ vehicleId?: string; service?: string; notes?: string }>();
  const router = useRouter();
  const data = useData();
  const { colors, scale, settings } = useSettings();
  const [vehicleId, setVehicleId] = useState<string | undefined>(params.vehicleId ?? (data.vehicles.length === 1 ? data.vehicles[0].id : undefined));
  const [service, setService] = useState<ServiceType | undefined>(params.service as ServiceType | undefined);
  const [date, setDate] = useState<ISODate | undefined>();
  const [slot, setSlot] = useState<'AM' | 'PM'>('AM');
  const [location, setLocation] = useState<Booking['location'] | undefined>(data.profile.homeAddress ? 'Home' : undefined);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState(params.notes ?? '');
  const [done, setDone] = useState<Booking | null>(null);
  const days = useMemo(() => nextDays(), []);
  const car = vehicleId ? data.vehicle(vehicleId) : undefined;
  const skipCar = !!params.vehicleId || data.vehicles.length === 1;
  const skipService = !!params.service;

  if (data.vehicles.length === 0) {
    return (
      <Screen back title="Add a car first">
        <T color="muted">We need to know which car we’re looking after.</T>
        <Button title="Add a car" onPress={() => router.replace('/vehicle/add')} style={{ marginTop: space.l }} />
      </Screen>
    );
  }

  if (done) {
    const c = data.vehicle(done.vehicleId);
    return (
      <Screen
        footer={<Button title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
      >
        <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xxl * 2 }}>
          <CircleCheck size={64} color={colors.ok} />
          <T v="title" align="center">
            Request sent
          </T>
          <T color="muted" align="center">
            {serviceInfo(done.service).label} for {c ? vehicleName(c) : 'your car'} on {fmtDay(done.date, true)} ({done.slot === 'AM' ? 'morning' : 'afternoon'}).
            We’ll confirm shortly — you’ll get a notification.
          </T>
        </View>
      </Screen>
    );
  }

  const steps: Step[] = [];
  if (!skipCar)
    steps.push({
      key: 'car',
      title: 'Which car?',
      hideNext: true,
      render: (next) => (
        <View style={{ gap: space.s }}>
          {data.vehicles.map((v) => (
            <Card
              key={v.id}
              onPress={() => {
                setVehicleId(v.id);
                next();
              }}
              label={`${vehicleName(v)}, ${v.registration}`}
              style={{ borderColor: vehicleId === v.id ? colors.gold : colors.border, borderWidth: 2, gap: 6 }}
            >
              <Plate reg={v.registration} />
              <T weight="700">{vehicleName(v)}</T>
              <T v="small" color="muted">
                {v.isFamily ? `Driven by ${v.driver}` : 'Your car'}
              </T>
            </Card>
          ))}
        </View>
      ),
    });
  if (!skipService)
    steps.push({
      key: 'service',
      title: 'What do you need?',
      hideNext: true,
      render: (next) => (
        <View style={{ gap: space.s }}>
          {SERVICES.map((s) => (
            <Card
              key={s.id}
              onPress={() => {
                setService(s.id);
                next();
              }}
              label={`${s.label}. ${s.description} ${s.hours}`}
              style={{ borderColor: service === s.id ? colors.gold : colors.border, borderWidth: 2, gap: 2 }}
            >
              <T weight="700">{s.label}</T>
              <T v="small" color="muted">
                {s.description}
              </T>
              <T v="small" color="gold" weight="600">
                {s.hours}
              </T>
            </Card>
          ))}
        </View>
      ),
    });
  steps.push({
    key: 'when',
    title: 'When suits you?',
    help: 'Pick a day and morning or afternoon. We’ll confirm the exact time.',
    valid: !!date,
    render: () => (
      <View style={{ gap: space.l }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }} accessibilityLabel="Days">
          {days.map((d, k) => {
            const on = d === date;
            const [wd, dn, mon] = fmtDay(d).split(' ');
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${fmtDay(d, true)}${k === 0 ? ', earliest' : ''}`}
                onPress={() => {
                  tap(settings.haptics);
                  setDate(d);
                }}
                style={{
                  width: 76,
                  paddingVertical: space.m,
                  borderRadius: radius.m,
                  borderWidth: 2,
                  borderColor: on ? colors.gold : colors.border,
                  backgroundColor: on ? colors.gold : colors.surface,
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <Text style={{ color: on ? colors.onGold : colors.muted, fontWeight: '700', fontSize: 13 * scale }}>{wd}</Text>
                <Text style={{ color: on ? colors.onGold : colors.text, fontWeight: '900', fontSize: 26 * scale }}>{dn}</Text>
                <Text style={{ color: on ? colors.onGold : colors.muted, fontSize: 13 * scale }}>{mon}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Segmented
          label="Time of day"
          value={slot}
          onChange={setSlot}
          options={[
            { value: 'AM', label: 'Morning 8–12' },
            { value: 'PM', label: 'Afternoon 12–5' },
          ]}
        />
      </View>
    ),
  });
  steps.push({
    key: 'where',
    title: 'Where’s the car?',
    help: 'We’re mobile — we come to you.',
    valid: !!location && (location !== 'Other' || address.trim().length > 4) && (location !== 'Home' || !!data.profile.homeAddress || address.trim().length > 4),
    render: () => (
      <View style={{ gap: space.l }}>
        <ChipRow>
          <Chip label="Home" sub={data.profile.homeAddress} icon={House} grow selected={location === 'Home'} onPress={() => setLocation('Home')} />
          <Chip label="Work" sub={data.profile.workAddress} icon={Briefcase} grow selected={location === 'Work'} onPress={() => setLocation('Work')} />
          <Chip label="Somewhere else" icon={MapPin} grow selected={location === 'Other'} onPress={() => setLocation('Other')} />
        </ChipRow>
        {location === 'Other' || (location === 'Home' && !data.profile.homeAddress) || (location === 'Work' && !data.profile.workAddress) ? (
          <Field label="Address or postcode" value={address} onChangeText={setAddress} autoComplete="street-address" placeholder="e.g. GU15 3AA" />
        ) : null}
      </View>
    ),
  });
  steps.push({
    key: 'notes',
    title: 'Anything we should know?',
    help: 'Noises, warning lights, parking — anything helps.',
    optional: true,
    render: () => (
      <Field
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        multiline
        style={{ minHeight: 120, textAlignVertical: 'top', paddingTop: space.m }}
        placeholder="e.g. Squeak from the front when braking"
      />
    ),
  });
  steps.push({
    key: 'review',
    title: 'Check and send',
    render: () => (
      <Card style={{ gap: space.m }}>
        {car ? (
          <View style={{ gap: 4 }}>
            <Plate reg={car.registration} />
            <T weight="700">{vehicleName(car)}</T>
          </View>
        ) : null}
        <Row k="Job" v={service ? serviceInfo(service).label : '—'} />
        <Row k="When" v={date ? `${fmtDay(date, true)}, ${slot === 'AM' ? 'morning' : 'afternoon'}` : '—'} />
        <Row
          k="Where"
          v={
            location === 'Other' ? address : location === 'Home' ? data.profile.homeAddress || address : location === 'Work' ? data.profile.workAddress || address : '—'
          }
        />
        {notes ? <Row k="Notes" v={notes} /> : null}
        <T v="small" color="muted">
          Nothing is charged now. If we find extra work, you’ll approve it in the app first.
        </T>
      </Card>
    ),
  });

  return (
    <SlideFlow
      steps={steps}
      onClose={() => router.back()}
      finishLabel="Request booking"
      onFinish={() => {
        if (!vehicleId || !service || !date || !location) return;
        const resolvedAddress =
          location === 'Other' ? address : location === 'Home' ? data.profile.homeAddress || address : data.profile.workAddress || address;
        if (location === 'Home' && !data.profile.homeAddress && address) data.updateProfile({ homeAddress: address });
        if (location === 'Work' && !data.profile.workAddress && address) data.updateProfile({ workAddress: address });
        setDone(data.requestBooking({ vehicleId, service, date, slot, location, address: resolvedAddress, notes: notes || undefined }));
      }}
    />
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View accessible accessibilityLabel={`${k}: ${v}`} style={{ flexDirection: 'row', gap: space.m }}>
      <T color="muted" style={{ width: 64 }}>
        {k}
      </T>
      <T weight="600" style={{ flex: 1 }}>
        {v}
      </T>
    </View>
  );
}
