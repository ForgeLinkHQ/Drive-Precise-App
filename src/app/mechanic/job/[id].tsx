import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarCheck, ClipboardCheck, FileText, MapPin, Navigation, Phone, PoundSterling, Receipt, TriangleAlert, Wrench } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, ChipRow, Chip, Empty, Field, ListRow, Plate, Screen, Section, T, ToggleRow } from '@/components/ui';
import { messageOf } from '@/lib/core';
import { fmtDay } from '@/lib/dates';
import { openUrl } from '@/lib/device';
import { gbpExact as gbp } from '@/lib/format';
import { mapsUrl } from '@/lib/staff';
import { useStaff } from '@/lib/staff-store';
import { space } from '@/lib/theme';

const ETAS = [10, 20, 30, 45, 60];

/**
 * One job, start to finish, in the order it happens at the roadside:
 * confirm → on my way → start → the sheet → quote what you found →
 * complete → invoice → paid. Each button is the console's own action.
 */
export default function MechanicJob() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const { day, act } = useStaff();
  const job = day?.jobs.find((j) => j.id === id);
  const [busy, setBusy] = useState<string | null>(null);
  const [hours, setHours] = useState('1');
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState<'card' | 'cash' | 'bank'>('card');
  const [invoiceTotal, setInvoiceTotal] = useState('');
  const paymentKey = useMemo(() => Crypto.randomUUID(), []);

  if (!day || !job) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Job not found" body="It may have been cancelled or moved. Go back and refresh." />
      </Screen>
    );
  }

  const go = async (name: string, action: Record<string, unknown>, done?: string) => {
    if (busy) return null;
    setBusy(name);
    try {
      const result = await act(action);
      if (done) toast(done, 'ok');
      return result;
    } catch (e) {
      toast(messageOf(e), 'info');
      return null;
    } finally {
      setBusy(null);
    }
  };

  const maps = mapsUrl(job);
  const finished = job.status === 'completed';
  const canTravel = ['booked', 'ready', 'parts_ordered', 'travelling'].includes(job.status);
  const sheet = job.sheets[0];

  const complete = async () => {
    const h = Number(hours);
    if (!(h > 0)) return toast('Enter the hours the job took.', 'info');
    const money = amount.trim() ? Number(amount) : undefined;
    if (paid && !(money && money > 0)) return toast('Enter the amount you were paid.', 'info');
    if (sheet && sheet.status === 'in_progress' && !(await confirm({ title: 'The sheet isn’t finished', body: 'Complete the job anyway? The customer gets their report only once the sheet is completed and sent.', confirm: 'Complete anyway', cancel: 'Back to the sheet' }))) return;
    await go('complete', { action: 'job.complete', id: job.id, actualHours: h, finalRevenue: money, paymentReceived: paid }, 'Job completed');
  };

  return (
    <Screen back title={job.customer?.name ?? 'Job'} subtitle={[job.reference, job.platformWork ? 'ClickMechanic' : null].filter(Boolean).join(' · ') || undefined}>
      <Card style={{ gap: space.s }}>
        {job.vehicle ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Plate reg={job.vehicle.registration} />
            <View style={{ flex: 1 }}>
              <T weight="700">{[job.vehicle.make, job.vehicle.model].filter(Boolean).join(' ') || 'Car'}</T>
              {job.vehicle.mileage ? <T v="small" color="muted">{job.vehicle.mileage.toLocaleString('en-GB')} miles last recorded</T> : null}
            </View>
          </View>
        ) : null}
        <T>{job.work}</T>
        {job.notes ? <T v="small" color="muted">“{job.notes}”</T> : null}
        <ListRow icon={CalendarCheck} title={job.date ? `${fmtDay(job.date, true)}${job.slot ? ` at ${job.slot}` : ''}` : job.requestedDate ? `Asked for ${fmtDay(job.requestedDate, true)}${job.requestedSlot ? ` at ${job.requestedSlot}` : ''}` : 'No day yet'} />
        {job.address || job.postcode ? <ListRow icon={MapPin} title={[job.address, job.postcode].filter(Boolean).join(', ')} onPress={maps ? () => openUrl(maps) : undefined} /> : null}
        {job.customer?.phone ? <ListRow icon={Phone} title={`Call ${job.customer.phone}`} onPress={() => openUrl(`tel:${job.customer!.phone}`)} /> : null}
      </Card>

      {!job.date && job.requestedDate && job.requestedSlot ? (
        <Section title="Confirm">
          <Button title={`Confirm ${fmtDay(job.requestedDate)} at ${job.requestedSlot}`} icon={CalendarCheck} loading={busy === 'confirm'} onPress={() => go('confirm', { action: 'job.confirm', id: job.id, date: job.requestedDate, slot: job.requestedSlot }, 'Booked — the customer has been told')} />
          <T v="small" color="muted">To move it or decline, use the Control Centre’s Bookings page.</T>
        </Section>
      ) : null}

      {canTravel ? (
        <Section title={job.status === 'travelling' ? `On the way${job.etaMinutes ? ` — about ${job.etaMinutes} min` : ''}` : 'Set off'}>
          <T v="small" color="muted">The customer gets the arrival time{job.platformWork ? ' (not for ClickMechanic customers)' : ''}.</T>
          <ChipRow>
            {ETAS.map((m) => (
              <Chip key={m} label={`${m} min`} selected={job.etaMinutes === m && job.status === 'travelling'} onPress={() => go('eta', { action: 'job.onMyWay', id: job.id, etaMinutes: m }, `On my way — ${m} min sent`)} />
            ))}
          </ChipRow>
          {maps ? <Button title="Directions" icon={Navigation} variant="secondary" onPress={() => openUrl(maps)} /> : null}
        </Section>
      ) : null}

      {!finished ? (
        <Section title="At the car">
          {job.status !== 'in_progress' && job.date ? <Button title="Start the job" icon={Wrench} loading={busy === 'start'} onPress={() => go('start', { action: 'job.start', id: job.id }, 'Started')} /> : null}
          {job.sheets.map((s) => (
            <ListRow key={s.id} icon={ClipboardCheck} title={s.title} sub={s.status === 'in_progress' ? 'Tap to fill in' : s.status === 'completed' ? 'Completed — send it to the customer' : 'Sent to the customer'} onPress={() => router.push({ pathname: '/mechanic/sheet/[id]', params: { id: s.id } })} />
          ))}
          {!job.sheets.length ? (
            <>
              <T v="small" color="muted">{job.date ? 'No sheet yet. Pick one:' : 'A sheet is waiting once the job is booked. Or start one now:'}</T>
              <ChipRow>
                {day.templates.map((t) => (
                  <Chip key={t.id} label={t.name} onPress={async () => {
                    const result = await go('sheet', { action: 'sheet.start', jobId: job.id, templateId: t.id });
                    if (result?.sheetId) router.push({ pathname: '/mechanic/sheet/[id]', params: { id: String(result.sheetId) } });
                  }} />
                ))}
              </ChipRow>
            </>
          ) : null}
          {job.quotes.map((q) => (
            <ListRow key={q.id} icon={FileText} title={`Quote ${q.reference}`} sub={q.status.replace(/_/g, ' ')} onPress={() => router.push({ pathname: '/mechanic/quote/[id]', params: { id: q.id } })} />
          ))}
        </Section>
      ) : null}

      {!finished ? (
        <Section title="Finish">
          <Field label="Hours on the job" value={hours} onChangeText={setHours} keyboardType="decimal-pad" />
          <Field label={job.platformWork ? 'Net payout (if you know it)' : 'Amount for the job (£)'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="e.g. 245.00" help="Leave blank to invoice it next" />
          {!job.platformWork ? <ToggleRow label="Paid on the day" sub="Card, cash or transfer at the car" value={paid} onChange={setPaid} /> : null}
          <Button title="Complete the job" loading={busy === 'complete'} onPress={complete} />
          <T v="small" color="muted">Completing sends the customer “all done” and adds their Car Club points.</T>
        </Section>
      ) : (
        <Banner tone="ok" title="Job completed" />
      )}

      {finished && !job.platformWork ? (
        <Section title="Invoice and payment">
          {job.invoice ? (
            <ListRow icon={Receipt} title={`Invoice ${job.invoice.number}`} sub={`${gbp(job.invoice.total)} · ${job.invoice.status}`} />
          ) : (
            <>
              <Field label="Invoice total (£)" value={invoiceTotal} onChangeText={setInvoiceTotal} keyboardType="decimal-pad" placeholder="e.g. 245.00" />
              <Button title="Issue the invoice" icon={Receipt} loading={busy === 'invoice'} onPress={() => (Number(invoiceTotal) > 0 ? go('invoice', { action: 'invoice.issue', jobId: job.id, total: Number(invoiceTotal) }, 'Invoice issued') : toast('Enter the invoice total.', 'info'))} />
            </>
          )}
          {job.paymentStatus !== 'paid' ? (
            <>
              <ChipRow>
                {(['card', 'cash', 'bank'] as const).map((m) => (
                  <Chip key={m} label={m === 'bank' ? 'Bank transfer' : m === 'card' ? 'Card' : 'Cash'} selected={method === m} onPress={() => setMethod(m)} />
                ))}
              </ChipRow>
              <Button
                title={`Record payment${job.invoice ? ` of ${gbp(job.invoice.total)}` : ''}`}
                icon={PoundSterling}
                variant="secondary"
                loading={busy === 'pay'}
                onPress={() => go('pay', { action: 'payment.record', jobId: job.id, amount: job.invoice?.total ?? (Number(invoiceTotal) || Number(amount) || undefined), method, idempotencyKey: paymentKey }, 'Payment recorded')}
              />
            </>
          ) : (
            <Banner tone="ok" title="Paid" />
          )}
        </Section>
      ) : null}
    </Screen>
  );
}
