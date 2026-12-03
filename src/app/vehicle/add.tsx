import { useRouter } from 'expo-router';
import { Briefcase, Heart, Search, User, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { DatePick, PlateInput } from '@/components/inputs';
import { SlideFlow, type Step } from '@/components/SlideFlow';
import { Banner, Button, Card, Chip, ChipRow, Field, Plate, Stepper, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { isPlausibleReg, lookupVehicle, LookupError } from '@/lib/api';
import { addMonths, fmtDate, todayISO } from '@/lib/dates';
import { estimateCurrentMileage, fmtMiles } from '@/lib/mileage';
import { uid, useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { ISODate, Vehicle } from '@/lib/types';

type Who = 'Me' | 'Partner' | 'Family' | 'Business';
type Last = '6m' | '12m' | 'over' | 'unsure' | 'date';

export default function AddVehicle() {
  const router = useRouter();
  const { addVehicle, vehicles } = useData();
  const { toast } = useFeedback();
  const [i, setI] = useState(0);
  const [reg, setReg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<Partial<Vehicle> | null>(null);
  const [demo, setDemo] = useState(false);
  const [manual, setManual] = useState(false);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [who, setWho] = useState<Who | null>(vehicles.length === 0 ? 'Me' : null);
  const [name, setName] = useState('');
  const [miles, setMiles] = useState(0);
  const [last, setLast] = useState<Last | null>(null);
  const [lastDate, setLastDate] = useState<ISODate | undefined>();
  const [insurance, setInsurance] = useState<ISODate | undefined>();
  const [insurer, setInsurer] = useState('');
  const today = todayISO();

  const find = async () => {
    setErr(null);
    if (!isPlausibleReg(reg)) return setErr('That doesn’t look like a UK registration. Check the letters and numbers.');
    if (vehicles.some((v) => v.registration === reg)) return setErr('That car is already in your garage.');
    setBusy(true);
    try {
      const res = await lookupVehicle(reg);
      setFound(res.vehicle);
      setDemo(res.demo);
      setManual(false);
      const est = estimateCurrentMileage({ motHistory: res.vehicle.motHistory ?? [] }, today);
      if (est) setMiles(Math.round(est / 100) * 100);
      setI(1);
    } catch (e) {
      setErr(e instanceof LookupError ? e.message : 'Couldn’t look that up. Try again or add the car by hand.');
    } finally {
      setBusy(false);
    }
  };

  const serviceDate = (): ISODate | undefined =>
    last === '6m' ? addMonths(today, -4) : last === '12m' ? addMonths(today, -9) : last === 'over' ? addMonths(today, -14) : last === 'date' ? lastDate : undefined;

  const finish = () => {
    const driver = who === 'Me' ? 'Me' : who === 'Partner' ? name || 'Partner' : who === 'Business' ? 'Business' : name || 'Family';
    const v: Vehicle = {
      id: uid(),
      registration: reg,
      make: manual ? make.toUpperCase() : found?.make ?? make.toUpperCase(),
      model: manual ? model || undefined : found?.model,
      colour: found?.colour,
      fuelType: found?.fuelType,
      year: found?.year,
      firstRegistered: found?.firstRegistered,
      motExpiry: found?.motExpiry,
      motStatus: found?.motStatus,
      taxDue: found?.taxDue,
      taxStatus: found?.taxStatus,
      driver,
      isFamily: who === 'Partner' || who === 'Family',
      mileage: miles || undefined,
      mileageRecordedAt: miles ? today : undefined,
      insuranceRenewal: insurance,
      insurer: insurer || undefined,
      service: { intervalMonths: 12, intervalMiles: 10000, lastDate: serviceDate(), lastMileage: undefined },
      motHistory: found?.motHistory ?? [],
      custom: [],
      source: manual ? 'manual' : demo ? 'demo' : 'dvla',
      addedAt: today,
    };
    addVehicle(v);
    toast(`${vehicleName(v)} added — reminders are set`);
    router.replace(`/vehicle/${v.id}`);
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
          <Button
            title="Add it by hand instead"
            variant="ghost"
            disabled={reg.length < 2}
            onPress={() => {
              setManual(true);
              setFound(null);
              setI(1);
            }}
          />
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
              <Field label="Make" value={make} onChangeText={setMake} placeholder="e.g. Ford" autoCapitalize="words" />
              <Field label="Model (optional)" value={model} onChangeText={setModel} placeholder="e.g. Focus" autoCapitalize="words" />
            </View>
          ),
        }
      : {
          key: 'confirm',
          title: 'Is this your car?',
          hideNext: true,
          render: (next) => (
            <View style={{ gap: space.l }}>
              {demo ? <Banner title="Demo details" body="Connect the DVLA lookup to show the real record for this registration." /> : null}
              <Card style={{ gap: space.s }}>
                <Plate reg={reg} size="l" />
                <T v="title">{found ? vehicleName({ ...(found as Vehicle), make: found.make ?? '' }) : ''}</T>
                <T color="muted">{[found?.colour, found?.year, found?.fuelType].filter(Boolean).join(' · ')}</T>
                <T>MOT: {found?.motExpiry ? `valid until ${fmtDate(found.motExpiry)}` : found?.motStatus ?? 'Not found'}</T>
                <T>Tax: {found?.taxStatus === 'SORN' ? 'SORN' : found?.taxDue ? `due ${fmtDate(found.taxDue)}` : found?.taxStatus ?? 'Not found'}</T>
              </Card>
              <Button title="Yes, that’s it" onPress={next} />
              <Button title="No — try again" variant="secondary" onPress={() => setI(0)} />
            </View>
          ),
        },
    {
      key: 'who',
      title: 'Who drives it?',
      help: 'Family cars get the same reminders, so nothing gets missed.',
      valid: !!who && (who === 'Me' || who === 'Business' || name.trim().length > 0 || who === 'Partner'),
      render: (next) => (
        <View style={{ gap: space.l }}>
          <ChipRow>
            <Chip label="Me" icon={User} selected={who === 'Me'} grow onPress={() => { setWho('Me'); next(); }} />
            <Chip label="My partner" icon={Heart} selected={who === 'Partner'} grow onPress={() => setWho('Partner')} />
            <Chip label="Family member" icon={Users} selected={who === 'Family'} grow onPress={() => setWho('Family')} />
            <Chip label="Business" icon={Briefcase} selected={who === 'Business'} grow onPress={() => { setWho('Business'); next(); }} />
          </ChipRow>
          {who === 'Partner' || who === 'Family' ? (
            <Field label="Their first name" value={name} onChangeText={setName} placeholder="e.g. Jess" autoCapitalize="words" autoFocus />
          ) : null}
        </View>
      ),
    },
    {
      key: 'miles',
      title: 'Roughly how many miles?',
      help: 'Look at the dashboard. Close enough is fine — it helps us time the next service.',
      optional: true,
      render: () => (
        <View style={{ gap: space.m }}>
          <Stepper value={miles} onChange={setMiles} step={1000} label="Mileage" />
          {found?.motHistory?.length ? (
            <T v="small" color="muted">
              Based on its MOT history we’ve guessed about {fmtMiles(estimateCurrentMileage({ motHistory: found.motHistory }, today))}.
            </T>
          ) : null}
        </View>
      ),
    },
    {
      key: 'service',
      title: 'When was it last serviced?',
      help: 'We’ll work out when the next one is due.',
      optional: true,
      valid: last !== 'date' || !!lastDate,
      render: (next) => (
        <View style={{ gap: space.l }}>
          <ChipRow>
            <Chip label="In the last 6 months" grow selected={last === '6m'} onPress={() => { setLast('6m'); next(); }} />
            <Chip label="6–12 months ago" grow selected={last === '12m'} onPress={() => { setLast('12m'); next(); }} />
            <Chip label="Over a year ago" grow selected={last === 'over'} onPress={() => { setLast('over'); next(); }} />
            <Chip label="I know the date" grow selected={last === 'date'} onPress={() => setLast('date')} />
          </ChipRow>
          {last === 'date' ? <DatePick label="Last service" value={lastDate} onChange={setLastDate} from={addMonths(today, -23)} months={24} max={today} /> : null}
        </View>
      ),
    },
    {
      key: 'insurance',
      title: 'When does the insurance renew?',
      help: 'It’s on your policy or renewal email. We’ll remind you before it’s due.',
      optional: true,
      render: () => (
        <View style={{ gap: space.l }}>
          <DatePick label="Renewal date" value={insurance} onChange={setInsurance} min={today} />
          <Field label="Insurer (optional)" value={insurer} onChangeText={setInsurer} placeholder="e.g. Admiral" autoCapitalize="words" />
        </View>
      ),
    },
  ];

  return (
    <SlideFlow
      steps={steps}
      index={i}
      onIndexChange={setI}
      onClose={() => router.back()}
      onFinish={finish}
      finishLabel="Add car"
    />
  );
}
