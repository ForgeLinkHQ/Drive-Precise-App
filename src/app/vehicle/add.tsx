import { useRouter } from 'expo-router';
import { Search, User, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { DatePick, PlateInput } from '@/components/inputs';
import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Banner, Button, Card, Chip, ChipRow, Field, Plate, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import type { RegistryVehicle } from '@/lib/contract';
import { CoreError, messageOf } from '@/lib/core';
import { addMonths, fmtDate, todayISO } from '@/lib/dates';
import { isPlausibleReg } from '@/lib/registration';
import { permissionStatus, registerPush, requestPermission } from '@/lib/notifications';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { ISODate } from '@/lib/types';

type Last = '6m' | '12m' | 'over' | 'unsure' | 'date';

/**
 * Add a car in under a minute: the registration, a glance at what the DVLA
 * says, who drives it, roughly when it was last serviced, and the insurance
 * renewal if they know it. The Control Centre fills in the rest.
 */
export default function AddVehicle() {
  const router = useRouter();
  const { snapshot, run } = useData();
  const { toast, confirm } = useFeedback();
  const vehicles = snapshot?.vehicles ?? [];
  const [i, setI] = useState(0);
  const [reg, setReg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<RegistryVehicle | null>(null);
  const [manual, setManual] = useState(false);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [mine, setMine] = useState<boolean | null>(vehicles.length === 0 ? true : null);
  const [driver, setDriver] = useState('');
  const [last, setLast] = useState<Last | null>(null);
  const [lastDate, setLastDate] = useState<ISODate | undefined>();
  const [insurance, setInsurance] = useState<ISODate | undefined>();
  const [insurer, setInsurer] = useState('');
  const today = todayISO();

  const find = async () => {
    setErr(null);
    if (!isPlausibleReg(reg)) return setErr('That doesn’t look like a UK registration. Check the letters and numbers.');
    if (vehicles.some((v) => v.registration.replace(/\s/g, '') === reg)) return setErr('That car is already on your account.');
    setBusy(true);
    try {
      const { vehicle } = await run<{ vehicle: RegistryVehicle }>({ action: 'vehicle.lookup', registration: reg });
      setFound(vehicle);
      setManual(false);
      setI(1);
    } catch (e) {
      if (e instanceof CoreError && (e.code === 'lookup_unavailable' || e.code === 'lookup_failed' || e.code === 'not_found')) {
        // Never a guess: the customer types what the registers couldn't tell us.
        setManual(true);
        setFound(null);
        setI(1);
        toast(e.code === 'not_found' ? 'The DVLA has no record of that plate — check it, or add the details yourself' : 'The DVLA couldn’t be reached — add the details yourself', 'info');
      } else setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const serviceDate = (): ISODate | null =>
    last === '6m' ? addMonths(today, -4) : last === '12m' ? addMonths(today, -9) : last === 'over' ? addMonths(today, -14) : last === 'date' ? lastDate ?? null : null;

  const [added, setAdded] = useState<string | null>(null);

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // If the car went on and only the details failed, a retry sends just the details.
      const vehicleId = added ?? (await run<{ vehicleId: string }>({ action: 'vehicle.add', registration: reg, manual: manual ? { make, model: model || undefined } : undefined })).vehicleId;
      setAdded(vehicleId);
      const patch = {
        ...(mine === false && driver.trim() ? { driverName: driver.trim() } : {}),
        ...(serviceDate() ? { lastServiceDate: serviceDate() } : {}),
        ...(insurance ? { insuranceDue: insurance } : {}),
        ...(insurer.trim() ? { insurer: insurer.trim() } : {}),
      };
      if (Object.keys(patch).length) await run({ action: 'vehicle.update', id: vehicleId, patch });
      const firstCar = (snapshot?.vehicles.length ?? 0) === 0;
      toast(`${found ? vehicleName(found) : make} added`, 'ok');
      router.replace({ pathname: '/vehicle/[id]', params: { id: vehicleId } });
      // The moment reminders mean something: ask for notifications now, with the reason, not on first launch.
      if (firstCar && (await permissionStatus()) === 'denied') {
        const yes = await confirm({ title: 'Remind you before things are due?', body: 'We’ll send a notification before the MOT, tax, insurance and service are due — and when we’re on the way. You can change this in Me.', confirm: 'Turn on reminders', cancel: 'Not now' });
        if (yes && (await requestPermission()) === 'granted') await registerPush(run);
        else if (yes) toast('Notifications are off for Drive Precise in your phone’s Settings — we’ll email you instead.', 'info');
      }
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  const steps: Step[] = [
    {
      key: 'plate',
      title: 'What’s the registration?',
      help: 'We’ll fetch the make, MOT and tax dates from the DVLA.',
      hideNext: true,
      render: () => (
        <View style={{ gap: space.l }}>
          <PlateInput value={reg} onChange={setReg} onSubmit={find} />
          {err ? <Banner tone="warn" title={err} /> : null}
          <Button title="Find my car" icon={Search} onPress={find} loading={busy} disabled={reg.length < 2} />
          <Button title="Add it by hand instead" variant="ghost" disabled={reg.length < 2} onPress={() => { setManual(true); setFound(null); setI(1); }} />
        </View>
      ),
    },
    manual
      ? {
          key: 'manual',
          title: 'Tell us about the car',
          help: 'You can add MOT and tax dates afterwards.',
          valid: make.trim().length > 1,
          render: () => (
            <View style={{ gap: space.l }}>
              <Plate reg={reg} size="l" />
              <Field label="Make" value={make} onChangeText={setMake} placeholder="e.g. BMW" autoCapitalize="characters" />
              <Field label="Model (optional)" value={model} onChangeText={setModel} placeholder="e.g. 320d M Sport" />
            </View>
          ),
        }
      : {
          key: 'found',
          title: 'Is this your car?',
          render: () => (
            <Card>
              <Plate reg={reg} size="l" />
              <T v="heading" style={{ marginTop: space.m }}>
                {found ? vehicleName(found) : reg}
              </T>
              <T color="muted">{[found?.colour, found?.fuel, found?.year].filter(Boolean).join(' · ')}</T>
              {found?.motDue ? <T v="small" style={{ marginTop: space.s }}>MOT until {fmtDate(found.motDue)}</T> : null}
              {found?.taxDue ? <T v="small">Taxed until {fmtDate(found.taxDue)}</T> : null}
              {found?.recallStatus ? <T v="small" color="overdue" weight="700">Outstanding manufacturer recall</T> : null}
              {!found?.model ? <T v="small" color="muted" style={{ marginTop: space.s }}>The DVLA doesn’t give the model — you can add it on the car’s page.</T> : null}
            </Card>
          ),
        },
    {
      key: 'who',
      title: 'Who drives it?',
      help: 'Add the household’s cars too — you keep their reminders in one place.',
      valid: mine === true || (mine === false && driver.trim().length > 0),
      render: (next) => (
        <View style={{ gap: space.l }}>
          <ChipRow>
            <Chip label="Me" icon={User} selected={mine === true} grow onPress={() => { setMine(true); next(); }} />
            <Chip label="Someone else" icon={Users} selected={mine === false} grow onPress={() => setMine(false)} />
          </ChipRow>
          {mine === false ? <Field label="Their name" value={driver} onChangeText={setDriver} placeholder="e.g. Sarah" autoComplete="name" /> : null}
        </View>
      ),
    },
    {
      key: 'service',
      title: 'When was it last serviced?',
      help: 'A rough answer is fine — we estimate the date from it for your service reminder, and you can set the exact date on the car’s page any time.',
      optional: true,
      valid: last !== null && (last !== 'date' || !!lastDate),
      render: (next) => (
        <View style={{ gap: space.l }}>
          <ChipRow>
            <Chip label="In the last 6 months" grow selected={last === '6m'} onPress={() => { setLast('6m'); next(); }} />
            <Chip label="6–12 months ago" grow selected={last === '12m'} onPress={() => { setLast('12m'); next(); }} />
            <Chip label="Over a year ago" grow selected={last === 'over'} onPress={() => { setLast('over'); next(); }} />
            <Chip label="I know the date" grow selected={last === 'date'} onPress={() => setLast('date')} />
            <Chip label="Not sure" grow selected={last === 'unsure'} onPress={() => { setLast('unsure'); next(); }} />
          </ChipRow>
          {last === 'date' ? <DatePick label="Last service" value={lastDate} onChange={setLastDate} from={addMonths(today, -23)} months={24} max={today} /> : null}
        </View>
      ),
    },
    {
      key: 'insurance',
      title: 'When does the insurance renew?',
      help: 'Optional — we’ll remind you before it does.',
      optional: true,
      render: () => (
        <View style={{ gap: space.l }}>
          <DatePick label="Renewal date" value={insurance} onChange={setInsurance} min={today} />
          <Field label="Insurer (optional)" value={insurer} onChangeText={setInsurer} placeholder="e.g. Admiral" />
        </View>
      ),
    },
  ];

  return <SlideFlow steps={steps} index={i} onIndexChange={setI} onClose={() => router.back()} onFinish={finish} finishLabel="Add car" busy={busy} />;
}
