import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, TriangleAlert, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, Screen, Section, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { messageOf } from '@/lib/core';
import { fmtDay } from '@/lib/dates';
import { confirmIdentity } from '@/lib/device';
import { gbpExact as gbp } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';

/**
 * Approve the whole quote, or just the lines you want, and pick a day.
 * Every line on a sent quote has a real price — the console won't send one that doesn't.
 */
export default function QuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useSettings();
  const { toast } = useFeedback();
  const { snapshot, publicData, loadPublic, run } = useData();
  const quote = snapshot?.quotes.find((q) => q.id === id);
  // Every line starts approved; the customer only touches the ones they want to leave.
  const [overrides, setOverrides] = useState<Record<string, 'approved' | 'declined'>>({});
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!quote) return;
    if (quote.canDecide) {
      void run({ action: 'quote.view', id: quote.id }).catch(() => undefined);
      void loadPublic();
    }
    // Seed once per quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id]);

  const decisions = useMemo<Record<string, 'approved' | 'declined'>>(
    () => Object.fromEntries((quote?.lines ?? []).map((l) => [l.id, overrides[l.id] ?? 'approved'])),
    [quote, overrides],
  );
  const approved = useMemo(() => (quote ? quote.lines.reduce((sum, l) => sum + ((quote.canDecide ? decisions[l.id] : l.decision) === 'approved' ? l.lineTotal : 0), 0) : 0), [quote, decisions]);

  if (!snapshot || !quote) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Quote not found" />
      </Screen>
    );
  }
  const car = snapshot.vehicles.find((v) => v.id === quote.vehicleId);
  const days = (publicData?.availability ?? []).filter((d) => d.slots.some((s) => s.available));
  const day = days.find((d) => d.date === date);

  const send = async () => {
    // Approving work commits the customer to paying for it, so it is confirmed with the phone's own lock.
    if (approved > 0 && !(await confirmIdentity(`Approve ${gbp(approved)} of work`))) return;
    setBusy(true);
    try {
      const result = await run<{ status: string }>({ action: 'quote.decide', id: quote.id, decisions, date, slot });
      toast(result.status === 'declined' ? 'Thanks — noted for now' : date ? 'Thanks — we’ll confirm the day' : 'Thanks — we’ll be in touch about a day', 'ok');
      router.back();
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back
      title={`Quote ${quote.reference}`}
      subtitle={car ? `${car.registration} · ${vehicleName(car)}` : undefined}
      footer={quote.canDecide ? <Button title={`Send — approving ${gbp(approved)}`} onPress={send} loading={busy} disabled={busy || Boolean(date) !== Boolean(slot)} /> : null}
    >
      {quote.message ? <T color="muted">{quote.message}</T> : null}
      {quote.reportId ? <Button title="Read the report this came from" variant="ghost" compact onPress={() => router.push(`/report/${quote.reportId}`)} style={{ marginTop: space.s }} /> : null}
      {!quote.canDecide ? <Banner tone="info" title={quote.status === 'expired' ? 'This quote has expired — ask us for a fresh one.' : 'You’ve decided this quote.'} /> : null}

      <Section>
        {quote.lines.map((line) => {
          const decision = quote.canDecide ? decisions[line.id] : line.decision;
          return (
            <Card key={line.id} style={{ borderWidth: 2, borderColor: decision === 'approved' ? colors.gold : colors.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="700">{line.description}</T>
                  <T v="small" color={line.priority === 'urgent' ? 'overdue' : 'muted'} weight="600">
                    {line.priorityLabel}
                  </T>
                  {line.detail ? (
                    <T v="small" color="muted">
                      {line.detail}
                    </T>
                  ) : null}
                </View>
                <T weight="700">{gbp(line.lineTotal)}</T>
              </View>
              {quote.canDecide ? (
                <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
                  <Button title="Yes, do it" icon={Check} compact variant={decision === 'approved' ? 'primary' : 'secondary'} onPress={() => setOverrides({ ...overrides, [line.id]: 'approved' })} style={{ flex: 1 }} />
                  <Button title="Not now" icon={X} compact variant={decision === 'declined' ? 'primary' : 'secondary'} onPress={() => setOverrides({ ...overrides, [line.id]: 'declined' })} style={{ flex: 1 }} />
                </View>
              ) : (
                <T v="small" style={{ marginTop: space.s }}>
                  {decision === 'approved' ? 'Approved' : decision === 'declined' ? 'Declined' : 'Not decided'}
                </T>
              )}
            </Card>
          );
        })}
      </Section>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.l }}>
        <T color="muted">Quote total {gbp(quote.total)}</T>
        <T weight="800">Approving {gbp(approved)}</T>
      </View>
      {quote.validUntil ? (
        <T v="small" color="muted">
          Prices held until {fmtDay(quote.validUntil, true)}.
        </T>
      ) : null}

      {quote.canDecide && days.length ? (
        <Section title="When suits you? (optional)">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
            {days.map((d) => (
              <Button key={d.date} title={fmtDay(d.date)} compact variant={date === d.date ? 'primary' : 'secondary'} onPress={() => { setDate(date === d.date ? null : d.date); setSlot(null); }} />
            ))}
          </ScrollView>
          {day ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {day.slots.filter((s) => s.available).map((s) => (
                <Button key={s.time} title={s.time} compact variant={slot === s.time ? 'primary' : 'secondary'} onPress={() => setSlot(s.time)} />
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}
