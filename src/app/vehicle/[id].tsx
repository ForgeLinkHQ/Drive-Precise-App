import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, CalendarCheck, ClipboardCheck, FileText, Gauge, Landmark, PencilLine, RefreshCw, Shield, Trash2, TriangleAlert, Wrench, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, Field, IconButton, ListRow, Plate, Screen, Section, Segmented, Stepper, T } from '@/components/ui';
import { bookingFor, DueRow, vehicleName } from '@/components/vehicle';
import { messageOf } from '@/lib/core';
import { fmtDate } from '@/lib/dates';
import { fmtMiles } from '@/lib/format';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { CustomerVehicle, DueItem } from '@/lib/types';

const RANK: Record<DueItem['status'], number> = { overdue: 0, soon: 1, unknown: 2, ok: 3 };

/** Everything about one car: what's due, its service plan, its MOT record, and every visit and report. */
export default function VehicleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { snapshot, run } = useData();
  const { toast, confirm } = useFeedback();
  const [editMiles, setEditMiles] = useState(false);
  const [miles, setMiles] = useState(0);
  const [editName, setEditName] = useState(false);
  const [nickname, setNickname] = useState('');
  const [driver, setDriver] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const v = snapshot?.vehicles.find((x) => x.id === id);
  if (!snapshot || !v) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Car not found" body="It may have been removed from your account." />
      </Screen>
    );
  }

  const bookings = snapshot.bookings;
  const items = [...v.due].sort((a, b) => RANK[a.status] - RANK[b.status] || (a.daysLeft ?? 99_999) - (b.daysLeft ?? 99_999));
  const tests = [...v.motHistory].sort((a, b) => (a.date < b.date ? 1 : -1));
  const lastMot = tests[0];
  const motAdvisories = lastMot?.advisories ?? [];
  // The Control Centre sends only work still open (observed, recommended or quoted) that the owner made visible.
  const openAdvisories = v.advisories;
  const visits = bookings.filter((b) => b.vehicleId === v.id).sort((a, b) => ((a.date ?? a.requestedDate ?? a.createdAt) < (b.date ?? b.requestedDate ?? b.createdAt) ? 1 : -1));
  const reports = snapshot.reports.filter((r) => r.vehicleId === v.id);
  const quotes = snapshot.quotes.filter((q) => q.vehicleId === v.id && q.status === 'sent');

  const act = async (key: string, action: Parameters<typeof run>[0], done: string) => {
    setBusy(key);
    try {
      const res = await run(action);
      toast(res.queued ? `${done} — we’ll sync it when you’re back online` : done);
      return true;
    } catch (e) {
      toast(messageOf(e), 'info');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const patch = (p: Extract<Parameters<typeof run>[0], { action: 'vehicle.update' }>['patch'], done: string) => act('patch', { action: 'vehicle.update', id: v.id, patch: p }, done);

  const editDate = (kind: DueItem['kind']) => router.push({ pathname: '/reminder', params: { vehicleId: v.id, kind } });

  const onAction = async (d: DueItem) => {
    if (d.kind === 'custom') {
      const reminderId = d.key.split(':')[2];
      const repeat = v.reminders.find((r) => r.id === reminderId)?.repeatMonths;
      const ok = await confirm({
        title: `${d.title} done?`,
        body: repeat ? `We’ll remind you again in ${repeat} months.` : 'This reminder will be cleared.',
        confirm: 'Yes, done',
        cancel: 'Not yet',
      });
      if (ok) await act(d.key, { action: 'reminder.done', id: reminderId }, repeat ? 'Done — next one is set' : 'Reminder cleared');
      return;
    }
    if (d.action === 'book' && d.bookServices.length) {
      router.push({ pathname: '/booking/new', params: { vehicleId: v.id, service: d.bookServices.join(',') } });
      return;
    }
    editDate(d.kind);
  };

  const askForAdvisories = (list: string[]) =>
    router.push({ pathname: '/booking/new', params: { vehicleId: v.id, notes: `Please look at: ${list.join('; ')}` } });

  return (
    <Screen
      back
      footer={<Button title="Book with Drive Precise" icon={CalendarCheck} onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: v.id } })} />}
    >
      <View style={{ gap: space.s }}>
        <Plate reg={v.registration} size="l" />
        <T v="title">{vehicleName(v)}</T>
        <T color="muted">{[v.colour, v.year, v.fuel, v.driverName ? `Driven by ${v.driverName}` : null].filter(Boolean).join(' · ')}</T>
        {editName ? (
          <Card style={{ gap: space.m }}>
            <Field label="Nickname" help="Optional — “Sarah’s Mini”, “the van”" value={nickname} onChangeText={setNickname} maxLength={40} />
            <Field label="Who drives it" help="So reminders make sense for a family car" value={driver} onChangeText={setDriver} maxLength={60} />
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button title="Cancel" variant="secondary" compact onPress={() => setEditName(false)} />
              <Button
                title="Save"
                compact
                loading={busy === 'patch'}
                onPress={async () => {
                  if (await patch({ nickname: nickname.trim() || null, driverName: driver.trim() || null }, 'Saved')) setEditName(false);
                }}
              />
            </View>
          </Card>
        ) : (
          <Button
            title="Name it or set who drives it"
            icon={PencilLine}
            variant="secondary"
            compact
            style={{ alignSelf: 'flex-start' }}
            onPress={() => {
              setNickname(v.nickname ?? '');
              setDriver(v.driverName ?? '');
              setEditName(true);
            }}
          />
        )}
      </View>

      {v.recallStatus ? (
        <Banner
          tone="warn"
          icon={TriangleAlert}
          title="Outstanding manufacturer recall"
          body="The DVLA shows a recall on this car. Recall work is free at a franchised dealer — contact one to book it."
        />
      ) : null}

      {quotes.map((q) => (
        <Banner
          key={q.id}
          tone="info"
          icon={FileText}
          title={`Quote ${q.reference} is waiting for you`}
          body="Approve all of it, or just the lines you want."
          action={<Button title="See the quote" compact variant="secondary" style={{ marginTop: space.s, alignSelf: 'flex-start' }} onPress={() => router.push(`/quote/${q.id}`)} />}
        />
      ))}

      <Section title="What’s due">
        <Card style={{ paddingVertical: 0 }}>
          {items.map((d) => (
            <DueRow key={d.key} item={d} booked={bookingFor(d, bookings)} onAction={d.action === 'none' ? undefined : () => onAction(d)} />
          ))}
          <ListRow icon={Bell} title="Add your own reminder" sub="Tyres, cambelt, warranty, parking permit…" onPress={() => router.push({ pathname: '/reminder', params: { vehicleId: v.id, kind: 'custom' } })} />
        </Card>
      </Section>

      <Section title="Dates">
        <Card style={{ paddingVertical: 0 }}>
          <ListRow icon={ClipboardCheck} title="MOT expiry" sub={v.motDue ? fmtDate(v.motDue) : 'Not set'} onPress={() => editDate('mot')} />
          <ListRow icon={Landmark} title="Road tax" sub={v.taxStatus?.toUpperCase() === 'SORN' ? 'SORN — off the road' : v.taxDue ? fmtDate(v.taxDue) : 'Not set'} onPress={() => editDate('tax')} />
          <ListRow icon={Shield} title="Insurance renewal" sub={v.insuranceDue ? `${fmtDate(v.insuranceDue)}${v.insurer ? ` · ${v.insurer}` : ''}` : 'Not set'} onPress={() => editDate('insurance')} />
          <ListRow
            icon={Wrench}
            title="Last service"
            sub={v.lastServiceDate ? `${fmtDate(v.lastServiceDate)}${v.lastServiceMileage ? ` · ${fmtMiles(v.lastServiceMileage)}` : ''}` : 'Not set'}
            onPress={() => editDate('service')}
          />
        </Card>
        {v.reminders.length ? (
          <Card style={{ paddingVertical: 0 }}>
            {v.reminders.map((r) => (
              <ListRow
                key={r.id}
                icon={Bell}
                title={r.title}
                sub={`${fmtDate(r.dueDate)}${r.repeatMonths ? ` · every ${r.repeatMonths} months` : ''}`}
                right={
                  <IconButton
                    icon={X}
                    label={`Remove the ${r.title} reminder`}
                    onPress={async () => {
                      if (await confirm({ title: `Remove “${r.title}”?`, confirm: 'Remove', danger: true })) await act(r.id, { action: 'reminder.delete', id: r.id }, 'Reminder removed');
                    }}
                  />
                }
              />
            ))}
          </Card>
        ) : null}
      </Section>

      <ServicePlan v={v} busy={busy === 'patch'} onPatch={patch} />

      <Section title="Mileage">
        <Card style={{ gap: space.s }}>
          <ListRow
            icon={Gauge}
            title={v.estimatedMileage ? `About ${fmtMiles(v.estimatedMileage)} today` : 'Mileage not known yet'}
            sub={
              v.milesPerYearBasis === 'mot'
                ? `About ${v.milesPerYear.toLocaleString('en-GB')} miles a year, from its MOT readings`
                : v.milesPerYearBasis === 'customer'
                  ? `${v.milesPerYear.toLocaleString('en-GB')} miles a year (your figure)`
                  : `Assuming ${v.milesPerYear.toLocaleString('en-GB')} miles a year until we know more`
            }
          />
          {editMiles ? (
            <View style={{ gap: space.m }}>
              <Stepper value={miles} onChange={setMiles} step={500} label="Mileage on the clock today" />
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button title="Cancel" variant="secondary" compact onPress={() => setEditMiles(false)} />
                <Button
                  title="Save mileage"
                  compact
                  disabled={!miles}
                  loading={busy === 'patch'}
                  onPress={async () => {
                    if (await patch({ mileage: miles }, 'Mileage saved — service date recalculated')) setEditMiles(false);
                  }}
                />
              </View>
            </View>
          ) : (
            <Button
              title="Update mileage"
              variant="secondary"
              compact
              style={{ alignSelf: 'flex-start' }}
              onPress={() => {
                setMiles(v.estimatedMileage ? Math.round(v.estimatedMileage / 100) * 100 : (v.mileage ?? 0));
                setEditMiles(true);
              }}
            />
          )}
        </Card>
      </Section>

      {openAdvisories.length ? (
        <Section title="Found on our visits">
          <Card style={{ paddingVertical: 0 }}>
            {openAdvisories.map((a) => (
              <ListRow key={a.id} icon={TriangleAlert} title={a.description} sub={`${a.priority === 'urgent' || a.priority === 'high' ? 'Needs doing soon' : 'Advised'} · found ${fmtDate(a.foundOn)}`} />
            ))}
          </Card>
          <Button title="Get these done" variant="secondary" compact style={{ alignSelf: 'flex-start' }} onPress={() => askForAdvisories(openAdvisories.map((a) => a.description))} />
        </Section>
      ) : null}

      {tests.length ? (
        <Section title="MOT history">
          {motAdvisories.length ? (
            <Banner
              tone="warn"
              icon={TriangleAlert}
              title={`${motAdvisories.length} advisor${motAdvisories.length > 1 ? 'ies' : 'y'} from the last MOT`}
              body={motAdvisories.join(' · ')}
              action={<Button title="Get these checked" compact variant="secondary" style={{ marginTop: space.s, alignSelf: 'flex-start' }} onPress={() => askForAdvisories(motAdvisories)} />}
            />
          ) : null}
          <Card style={{ paddingVertical: 0 }}>
            {tests.slice(0, 6).map((m) => (
              <ListRow
                key={`${m.date}-${m.result}`}
                icon={ClipboardCheck}
                title={`${m.result.toUpperCase().startsWith('PASS') ? 'Pass' : 'Fail'} · ${fmtDate(m.date)}`}
                sub={[
                  m.odometer ? fmtMiles(m.odometer) : null,
                  m.failures.length ? `${m.failures.length} failure${m.failures.length > 1 ? 's' : ''}` : null,
                  m.advisories.length ? `${m.advisories.length} advisor${m.advisories.length > 1 ? 'ies' : 'y'}` : 'No advisories',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          </Card>
          <T v="tiny" color="muted">
            Source: DVSA MOT history. Contains public sector information licensed under the Open Government Licence v3.0.
          </T>
        </Section>
      ) : null}

      {reports.length ? (
        <Section title="Reports">
          <Card style={{ paddingVertical: 0 }}>
            {reports.map((r) => (
              <ListRow
                key={r.id}
                icon={ClipboardCheck}
                title={r.title}
                sub={[r.completedAt ? fmtDate(r.completedAt.slice(0, 10)) : null, r.urgent ? `${r.urgent} urgent` : null, r.advise ? `${r.advise} advised` : null, r.score !== null ? `${r.score}/100` : null]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push(`/report/${r.id}`)}
              />
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title="Visits with us">
        {visits.length === 0 ? (
          <T color="muted">No visits yet.</T>
        ) : (
          <Card style={{ paddingVertical: 0 }}>
            {visits.map((b) => {
              const when = b.date ?? b.requestedDate;
              return <ListRow key={b.id} icon={Wrench} title={b.work} sub={`${when ? fmtDate(when) : 'Date to agree'} · ${b.statusLabel}`} onPress={() => router.push(`/booking/${b.id}`)} />;
            })}
          </Card>
        )}
      </Section>

      <Section>
        <Button
          title="Refresh from DVLA and DVSA"
          icon={RefreshCw}
          variant="secondary"
          loading={busy === 'refresh'}
          onPress={() => act('refresh', { action: 'vehicle.refresh', id: v.id }, 'Updated from DVLA and DVSA')}
        />
        <T v="tiny" color="muted">
          {v.lookupAt ? `Last checked ${fmtDate(v.lookupAt.slice(0, 10))}.` : 'Not checked against DVLA yet.'}
        </T>
        <Button
          title="Remove this car"
          icon={Trash2}
          variant="danger"
          loading={busy === 'remove'}
          onPress={async () => {
            const ok = await confirm({
              title: `Remove ${vehicleName(v)}?`,
              body: 'Its reminders stop. Past visits and reports stay in your history.',
              confirm: 'Remove car',
              danger: true,
            });
            if (ok && (await act('remove', { action: 'vehicle.remove', id: v.id }, 'Car removed'))) router.back();
          }}
        />
      </Section>
    </Screen>
  );
}

const MONTHS = [6, 12, 24] as const;
const MILES = [6000, 10000, 12500, 18000] as const;

/** How often this car is serviced. The engine and oil decide it; most BMWs run 12 months or the car's own service indicator. */
function ServicePlan({
  v,
  busy,
  onPatch,
}: {
  v: CustomerVehicle;
  busy: boolean;
  onPatch: (p: { serviceIntervalMonths?: number; serviceIntervalMiles?: number }, done: string) => Promise<boolean>;
}) {
  const months = v.serviceIntervalMonths ?? 12;
  const miles = v.serviceIntervalMiles ?? 10000;
  return (
    <Section title="Service plan">
      <Card style={{ gap: space.m }}>
        <T>
          Every {months} months or {miles.toLocaleString('en-GB')} miles — whichever comes first.
        </T>
        <Segmented
          label="Service every"
          value={(MONTHS as readonly number[]).includes(months) ? months : 12}
          onChange={(serviceIntervalMonths) => {
            if (!busy && serviceIntervalMonths !== months) void onPatch({ serviceIntervalMonths }, 'Service plan updated');
          }}
          options={MONTHS.map((m) => ({ value: m, label: `${m} months` }))}
        />
        <Segmented
          label="Or every"
          value={(MILES as readonly number[]).includes(miles) ? miles : 10000}
          onChange={(serviceIntervalMiles) => {
            if (!busy && serviceIntervalMiles !== miles) void onPatch({ serviceIntervalMiles }, 'Service plan updated');
          }}
          options={MILES.map((m) => ({ value: m, label: m === 12500 ? '12.5k' : `${m / 1000}k mi` }))}
        />
        <T v="small" color="muted">
          Not sure? Check the service book or ask us — it depends on the engine and the oil.
        </T>
      </Card>
    </Section>
  );
}
