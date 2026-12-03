import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, CalendarCheck, ClipboardCheck, Gauge, Trash2, TriangleAlert, Wrench } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, ListRow, Plate, Screen, Section, Segmented, StatusPill, Stepper, T } from '@/components/ui';
import { DueRow, vehicleName } from '@/components/vehicle';
import { BOOKING_STATUS, serviceInfo } from '@/lib/catalogue';
import { fmtDate, todayISO } from '@/lib/dates';
import { estimateAnnualMileage, estimateCurrentMileage, fmtMiles } from '@/lib/mileage';
import { coveringBooking, KIND_LABEL, rank, serviceForKind } from '@/lib/schedule';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { DueItem } from '@/lib/types';

export default function VehicleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const data = useData();
  const { toast, confirm } = useFeedback();
  const v = data.vehicle(id);
  const [editMiles, setEditMiles] = useState(false);
  const [miles, setMiles] = useState(0);

  if (!v) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Car not found" body="It may have been removed." />
      </Screen>
    );
  }

  const today = todayISO();
  const items = rank(data.due.filter((d) => d.vehicleId === v.id));
  const est = estimateAnnualMileage(v);
  const now = estimateCurrentMileage(v, today);
  const latestMot = [...v.motHistory].sort((a, b) => (a.date < b.date ? 1 : -1));
  const advisories = latestMot[0]?.advisories ?? [];
  const visits = data.bookings.filter((b) => b.vehicleId === v.id).sort((a, b) => (a.date < b.date ? 1 : -1));

  const onAction = async (d: DueItem) => {
    if (d.action === 'book') {
      router.push({ pathname: '/booking/new', params: { vehicleId: v.id, service: serviceForKind(d.kind) } });
    } else if (d.action === 'renew') {
      const customId = d.key.split(':')[2];
      const custom = v.custom.find((c) => c.id === customId);
      const name = d.kind === 'custom' ? d.title : KIND_LABEL[d.kind];
      const ok = await confirm({
        title: d.kind === 'custom' ? `${name} done?` : `${name} renewed?`,
        body:
          d.kind === 'custom'
            ? custom?.repeatMonths
              ? `We’ll remind you again in ${custom.repeatMonths} months.`
              : 'This reminder will be cleared.'
            : `We’ll move the next ${name.toLowerCase()} reminder on by a year. You can change the date any time.`,
        confirm: d.kind === 'custom' ? 'Yes, done' : 'Yes, it’s renewed',
        cancel: 'Change the date instead',
      });
      if (ok) {
        data.markDone(v.id, d.kind, { customId });
        toast(`${name} updated`);
      } else router.push({ pathname: '/reminder', params: { vehicleId: v.id, kind: d.kind, customId: customId ?? '' } });
    } else {
      router.push({ pathname: '/reminder', params: { vehicleId: v.id, kind: d.kind, customId: d.key.split(':')[2] ?? '' } });
    }
  };

  return (
    <Screen
      back
      footer={
        <Button
          title="Book with Drive Precise"
          icon={CalendarCheck}
          onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: v.id } })}
        />
      }
    >
      <View style={{ gap: space.s }}>
        <Plate reg={v.registration} size="l" />
        <T v="title">{vehicleName(v)}</T>
        <T color="muted">
          {[v.colour, v.year, v.fuelType, v.isFamily ? `Driven by ${v.driver}` : v.driver === 'Me' ? 'Your car' : v.driver].filter(Boolean).join(' · ')}
        </T>
        {v.source === 'demo' ? <StatusPill status="unknown" text="Demo vehicle data" /> : null}
      </View>

      <Section title="What’s due">
        <Card style={{ paddingVertical: 0 }}>
          {items.map((d) => (
            <DueRow key={d.key} item={d} booked={coveringBooking(d, data.bookings, today)} onAction={() => onAction(d)} />
          ))}
          <ListRow icon={Bell} title="Add your own reminder" sub="Tyres, cambelt, warranty, parking permit…" onPress={() => router.push({ pathname: '/reminder', params: { vehicleId: v.id, kind: 'custom' } })} />
        </Card>
      </Section>

      <Section title="Service plan">
        <Card style={{ gap: space.m }}>
          <T>
            Every {v.service.intervalMonths} months or {v.service.intervalMiles.toLocaleString('en-GB')} miles — whichever comes first.
          </T>
          <Segmented
            label="Service every"
            value={v.service.intervalMonths}
            onChange={(intervalMonths) => data.updateVehicle(v.id, { service: { ...v.service, intervalMonths } })}
            options={[
              { value: 6, label: '6 months' },
              { value: 12, label: '12 months' },
              { value: 24, label: '24 months' },
            ]}
          />
          <Segmented
            label="Or every"
            value={v.service.intervalMiles}
            onChange={(intervalMiles) => data.updateVehicle(v.id, { service: { ...v.service, intervalMiles } })}
            options={[
              { value: 6000, label: '6k mi' },
              { value: 10000, label: '10k mi' },
              { value: 12500, label: '12.5k' },
              { value: 18000, label: '18k mi' },
            ]}
          />
          <T v="small" color="muted">
            Not sure? Check the service book or ask us — it depends on the engine and oil.
          </T>
        </Card>
        <Card style={{ gap: space.s }}>
          <ListRow
            icon={Gauge}
            title={now ? `About ${fmtMiles(now)} today` : 'Mileage not known yet'}
            sub={
              est.basis === 'mot'
                ? `~${est.milesPerYear.toLocaleString('en-GB')} miles a year, from ${est.readings} MOT readings`
                : est.basis === 'user'
                  ? `${est.milesPerYear.toLocaleString('en-GB')} miles a year (your figure)`
                  : `Assuming ${est.milesPerYear.toLocaleString('en-GB')} miles a year until we know more`
            }
          />
          {editMiles ? (
            <View style={{ gap: space.m }}>
              <Stepper value={miles} onChange={setMiles} step={1000} label="Current mileage" />
              <Button
                title="Save mileage"
                disabled={!miles}
                onPress={() => {
                  data.updateVehicle(v.id, { mileage: miles, mileageRecordedAt: today });
                  setEditMiles(false);
                  toast('Mileage updated — service date recalculated');
                }}
              />
            </View>
          ) : (
            <Button
              title="Update mileage"
              variant="secondary"
              compact
              onPress={() => {
                setMiles(now ? Math.round(now / 100) * 100 : 0);
                setEditMiles(true);
              }}
            />
          )}
        </Card>
      </Section>

      {latestMot.length ? (
        <Section title="MOT history">
          {advisories.length ? (
            <Banner
              tone="warn"
              icon={TriangleAlert}
              title={`${advisories.length} advisor${advisories.length > 1 ? 'ies' : 'y'} from the last MOT`}
              body={advisories.join(' · ')}
              action={
                <Button
                  title="Get these checked"
                  compact
                  variant="secondary"
                  style={{ marginTop: space.s, alignSelf: 'flex-start' }}
                  onPress={() =>
                    router.push({ pathname: '/booking/new', params: { vehicleId: v.id, service: 'repair', notes: `MOT advisories: ${advisories.join('; ')}` } })
                  }
                />
              }
            />
          ) : null}
          <Card style={{ paddingVertical: 0 }}>
            {latestMot.slice(0, 4).map((m) => (
              <ListRow
                key={m.date}
                icon={ClipboardCheck}
                title={`${m.result === 'PASSED' ? 'Pass' : 'Fail'} · ${fmtDate(m.date)}`}
                sub={[m.odometer ? fmtMiles(m.odometer) : null, m.advisories.length ? `${m.advisories.length} advisory` : 'No advisories'].filter(Boolean).join(' · ')}
              />
            ))}
          </Card>
          <T v="tiny" color="muted">
            Source: DVSA MOT history. Contains public sector information licensed under the Open Government Licence v3.0.
          </T>
        </Section>
      ) : null}

      <Section title="Visits with us">
        {visits.length === 0 ? (
          <T color="muted">No visits yet.</T>
        ) : (
          <Card style={{ paddingVertical: 0 }}>
            {visits.map((b) => (
              <ListRow
                key={b.id}
                icon={Wrench}
                title={`${serviceInfo(b.service).label}${b.priceGBP ? ` · £${b.priceGBP}` : ''}`}
                sub={`${fmtDate(b.date)} · ${BOOKING_STATUS[b.status].text}`}
                onPress={() => router.push(`/booking/${b.id}`)}
              />
            ))}
          </Card>
        )}
      </Section>

      <Section>
        <Button
          title="Remove this car"
          icon={Trash2}
          variant="danger"
          onPress={async () => {
            if (
              await confirm({
                title: `Remove ${vehicleName(v)}?`,
                body: 'Its reminders stop. Past visits stay in your booking history.',
                confirm: 'Remove car',
                danger: true,
              })
            ) {
              data.removeVehicle(v.id);
              router.back();
              toast('Car removed');
            }
          }}
        />
      </Section>
    </Screen>
  );
}
