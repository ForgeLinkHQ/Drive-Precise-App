import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Banner, Button, Card, Field, Plate, Screen, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { useFeedback } from '@/components/feedback';
import { CoreError, messageOf } from '@/lib/core';
import { fmtDay } from '@/lib/dates';
import { tap } from '@/lib/device';
import { servicePrice as priceText } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

const SKIP_CATEGORIES = new Set(['diagnostics']);

/**
 * Book a visit into Drive Precise's own diary: the car, the work, where it is
 * and a day and start time that is actually free. One confirmed fixed-price
 * service books itself; anything else is a request Brandon confirms.
 */
export default function NewBooking() {
  const params = useLocalSearchParams<{ vehicleId?: string; service?: string; notes?: string }>();
  const router = useRouter();
  const { toast } = useFeedback();
  const { snapshot, publicData, loadPublic, run } = useData();
  const { colors, scale, settings } = useSettings();
  const vehicles = snapshot?.vehicles ?? [];
  const [vehicleId, setVehicleId] = useState<string | undefined>(params.vehicleId || (vehicles.length === 1 ? vehicles[0].id : undefined));
  const [services, setServices] = useState<string[]>(params.service ? params.service.split(',').filter(Boolean) : []);
  const [date, setDate] = useState<string | undefined>();
  const [slot, setSlot] = useState<string | undefined>();
  const [address, setAddress] = useState(snapshot?.account.address ?? '');
  const [postcode, setPostcode] = useState(snapshot?.account.postcode ?? '');
  const [notes, setNotes] = useState(params.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ confirmed: boolean } | null>(null);
  // One key per request: a retry of the same request after a dropped connection
  // can't book twice, and a different day or time is a different request (the
  // server answers a repeated key with the first answer, refusal included).
  const [diary, setDiary] = useState<'loading' | 'failed' | 'done'>('loading');
  const fetchDiary = () => void loadPublic().then((data) => setDiary(data ? 'done' : 'failed'));
  const reloadDiary = () => {
    setDiary('loading');
    fetchDiary();
  };

  useEffect(() => {
    // Fresh availability each time the flow opens.
    fetchDiary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const diaryProblem =
    diary === 'failed' ? (
      <View style={{ gap: space.s }}>
        <Banner tone="warn" title="We couldn’t load the diary" body="Check your signal and try again." />
        <Button title="Try again" variant="secondary" onPress={reloadDiary} />
      </View>
    ) : (
      <T color="muted">Loading…</T>
    );

  // Same request, same key; change anything and it is a new request.
  const serviceList = services.join(',');
  const key = useMemo(
    () => Crypto.randomUUID(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vehicleId, date, slot, serviceList, notes, address, postcode],
  );
  const offered = useMemo(() => (publicData?.services ?? []).filter((s) => !SKIP_CATEGORIES.has(s.category)), [publicData]);
  const picked = offered.filter((s) => services.includes(s.slug));
  const selfBooks = picked.length === 1 && picked[0].selfBookable && picked[0].pricingType === 'fixed' && picked[0].priceConfirmed;
  const days = (publicData?.availability ?? []).filter((d) => d.slots.some((s) => s.available));
  const day = days.find((d) => d.date === date);
  const car = vehicles.find((v) => v.id === vehicleId);

  if (vehicles.length === 0) {
    return (
      <Screen back title="Add a car first">
        <T color="muted">We need to know which car we’re looking after.</T>
        <Button title="Add a car" onPress={() => router.replace('/vehicle/add')} style={{ marginTop: space.l }} />
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen footer={<Button title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
        <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xxl * 2 }}>
          <CircleCheck size={64} color={colors.ok} />
          <T v="title" align="center">
            {done.confirmed ? 'You’re booked in' : 'Request sent'}
          </T>
          <T color="muted" align="center">
            {car ? vehicleName(car) : 'Your car'} on {date ? fmtDay(date, true) : ''} from {slot}.{' '}
            {done.confirmed ? 'We’ll let you know when we’re on the way.' : 'We’ll confirm shortly — you’ll get a notification.'}
          </T>
        </View>
      </Screen>
    );
  }

  const steps: Step[] = [];
  if (!params.vehicleId && vehicles.length > 1)
    steps.push({
      key: 'car',
      title: 'Which car?',
      hideNext: true,
      render: (next) => (
        <View style={{ gap: space.s }}>
          {vehicles.map((v) => (
            <Card key={v.id} onPress={() => { setVehicleId(v.id); next(); }} label={`${vehicleName(v)}, ${v.registration}`} style={{ borderColor: vehicleId === v.id ? colors.gold : colors.border, borderWidth: 2, gap: 6 }}>
              <Plate reg={v.registration} />
              <T weight="700">{vehicleName(v)}</T>
              {v.driverName ? <T v="small" color="muted">Driven by {v.driverName}</T> : null}
            </Card>
          ))}
        </View>
      ),
    });
  steps.push({
    key: 'service',
    title: 'What needs doing?',
    help: 'Choose one or more, or skip and tell us in your own words.',
    render: () =>
      !publicData ? (
        diaryProblem
      ) : (
        <View style={{ gap: space.s }}>
          {offered.map((s) => {
            const on = services.includes(s.slug);
            return (
              <Card
                key={s.slug}
                onPress={() => { tap(settings.haptics); setServices(on ? services.filter((x) => x !== s.slug) : [...services, s.slug]); }}
                label={`${s.name}. ${priceText(s)}. ${on ? 'Selected' : 'Not selected'}`}
                style={{ borderColor: on ? colors.gold : colors.border, borderWidth: 2, gap: 2 }}
              >
                <T weight="700">{s.name}</T>
                {s.shortDescription ? <T v="small" color="muted" numberOfLines={2}>{s.shortDescription}</T> : null}
                <T v="small" color="gold" weight="600">{priceText(s)}{s.selfBookable ? ' · books straight in' : ''}</T>
              </Card>
            );
          })}
        </View>
      ),
  });
  steps.push({
    key: 'notes',
    title: 'Anything we should know?',
    help: 'Noises, warning lights, parts you’ve bought, parking — anything helps.',
    valid: services.length > 0 || notes.trim().length > 2,
    render: () => <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="e.g. Knocking from the front left over bumps" style={{ minHeight: 110, textAlignVertical: 'top' }} />,
  });
  steps.push({
    key: 'where',
    title: 'Where will the car be?',
    help: 'We’re mobile — we come to you.',
    valid: address.trim().length > 4 && postcode.trim().length >= 5,
    render: () => (
      <View style={{ gap: space.l }}>
        <Field label="Address" value={address} onChangeText={setAddress} autoComplete="street-address" placeholder="House number and street" />
        <Field label="Postcode" value={postcode} onChangeText={(t) => setPostcode(t.toUpperCase())} autoComplete="postal-code" autoCapitalize="characters" placeholder="GU15 3AA" />
      </View>
    ),
  });
  steps.push({
    key: 'when',
    title: 'When suits you?',
    help: selfBooks ? 'This one has a fixed price, so it books straight in.' : 'Pick a day and a start time. We’ll confirm it.',
    valid: !!date && !!slot,
    render: () =>
      !publicData ? (
        diaryProblem
      ) : days.length === 0 ? (
        <Banner tone="warn" title="No free days showing" body={`Call ${publicData.business.phoneDisplay} and we’ll find a time.`} />
      ) : (
        <View style={{ gap: space.l }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }} accessibilityLabel="Days">
            {days.map((d) => {
              const on = d.date === date;
              const [wd, dn, mon] = fmtDay(d.date).split(' ');
              return (
                <Pressable
                  key={d.date}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={fmtDay(d.date, true)}
                  onPress={() => { tap(settings.haptics); setDate(d.date); setSlot(undefined); }}
                  style={{ width: 76, paddingVertical: space.m, borderRadius: radius.m, borderWidth: 2, borderColor: on ? colors.gold : colors.border, backgroundColor: on ? colors.gold : colors.surface, alignItems: 'center', gap: 2 }}
                >
                  <Text style={{ color: on ? colors.onGold : colors.muted, fontWeight: '700', fontSize: 13 * scale }}>{wd}</Text>
                  <Text style={{ color: on ? colors.onGold : colors.text, fontWeight: '900', fontSize: 26 * scale }}>{dn}</Text>
                  <Text style={{ color: on ? colors.onGold : colors.muted, fontSize: 13 * scale }}>{mon}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {day ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }} accessibilityRole="radiogroup" accessibilityLabel="Start time">
              {day.slots.map((s) => (
                <Button key={s.time} title={s.available ? s.time : `${s.time} taken`} disabled={!s.available} variant={slot === s.time ? 'primary' : 'secondary'} compact onPress={() => setSlot(s.time)} />
              ))}
            </View>
          ) : null}
          {error ? <Banner tone="warn" title={error} /> : null}
        </View>
      ),
  });

  const submit = async () => {
    if (!vehicleId || !date || !slot) return;
    setBusy(true);
    setError(null);
    try {
      const result = await run<{ bookingId: string; confirmed?: boolean }>({ action: 'booking.request', vehicleId, services, work: notes || undefined, date, slot, address, postcode, idempotencyKey: key });
      setDone({ confirmed: Boolean(result.confirmed) });
    } catch (e) {
      setError(messageOf(e));
      toast(messageOf(e), 'info');
      if (e instanceof CoreError && (e.code === 'slot_unavailable' || e.status >= 500 || e.offline)) {
        // The time has gone, or the answer never came back: show the diary as it is now and let them pick again.
        if (e.code === 'slot_unavailable') setSlot(undefined);
        reloadDiary();
      }
    } finally {
      setBusy(false);
    }
  };

  return <SlideFlow steps={steps} onClose={() => router.back()} onFinish={submit} finishLabel={selfBooks ? 'Book it' : 'Send request'} busy={busy} />;
}
