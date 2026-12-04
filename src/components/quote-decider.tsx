import { Check, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Card, Section, T } from '@/components/ui';
import type { CustomerQuote, PublicSnapshot } from '@/lib/contract';
import { fmtDay } from '@/lib/dates';
import { gbpExact as gbp } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { space } from '@/lib/theme';

type Decision = 'approved' | 'declined';

/**
 * Deciding a quote, shared by the signed-in quote screen and the one-tap link
 * from a text or email, so both say and do exactly the same thing.
 *
 * A line already decided (in the app, on the website, or earlier on this
 * screen) shows its decision and is not sent again; every pending line starts
 * approved and the customer touches only the ones they want to leave.
 */
export function useQuoteDecider(quote: CustomerQuote | undefined) {
  const [overrides, setOverrides] = useState<Record<string, Decision>>({});
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const pending = useMemo(() => (quote?.lines ?? []).filter((l) => l.decision === 'pending'), [quote]);
  const decisions = useMemo<Record<string, Decision>>(() => Object.fromEntries(pending.map((l) => [l.id, overrides[l.id] ?? 'approved'])), [pending, overrides]);
  const shown = (line: CustomerQuote['lines'][number]) => (line.decision === 'pending' && quote?.canDecide ? decisions[line.id] : line.decision);
  const approving = pending.reduce((sum, l) => sum + (decisions[l.id] === 'approved' ? l.lineTotal : 0), 0);
  const anyApproved = pending.some((l) => decisions[l.id] === 'approved');
  return {
    decisions,
    shown,
    approving,
    date,
    slot,
    // A day only matters for work that will be done.
    request: { decisions, date: anyApproved ? date : null, slot: anyApproved ? slot : null },
    set: (id: string, d: Decision) => setOverrides((o) => ({ ...o, [id]: d })),
    pickDate: (d: string | null) => {
      setDate(d);
      setSlot(null);
    },
    pickSlot: setSlot,
    /** After "that time has just been taken": the customer picks again from fresh availability. */
    clearSlot: () => setSlot(null),
    ready: Boolean(date) === Boolean(slot),
  };
}

export type QuoteDecider = ReturnType<typeof useQuoteDecider>;

export function QuoteLines({ quote, decider }: { quote: CustomerQuote; decider: QuoteDecider }) {
  const { colors } = useSettings();
  return (
    <>
      <Section>
        {quote.lines.map((line) => {
          const decision = decider.shown(line);
          const open = quote.canDecide && line.decision === 'pending';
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
              {open ? (
                <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
                  <Button title="Yes, do it" icon={Check} compact variant={decision === 'approved' ? 'primary' : 'secondary'} onPress={() => decider.set(line.id, 'approved')} style={{ flex: 1 }} />
                  <Button title="Not now" icon={X} compact variant={decision === 'declined' ? 'primary' : 'secondary'} onPress={() => decider.set(line.id, 'declined')} style={{ flex: 1 }} />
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
        {quote.canDecide ? <T weight="800">Approving {gbp(decider.approving)}</T> : <T weight="800">Approved {gbp(quote.approvedTotal)}</T>}
      </View>
      {quote.validUntil ? (
        <T v="small" color="muted">
          Prices held until {fmtDay(quote.validUntil, true)}.
        </T>
      ) : null}
      {!quote.canDecide && quote.requestedDate ? (
        <T v="small" color="muted">
          You asked for {fmtDay(quote.requestedDate, true)}
          {quote.requestedSlot ? ` at ${quote.requestedSlot}` : ''}. We’ll confirm it.
        </T>
      ) : null}
    </>
  );
}

/** "When suits you?" — or why it isn't shown, never just nothing. */
export function QuoteDayPicker({ quote, publicData, loading, decider, onRetry }: { quote: CustomerQuote; publicData: PublicSnapshot | null; loading: boolean; decider: QuoteDecider; onRetry: () => void }) {
  if (!quote.canDecide) return null;
  if (!publicData) {
    return (
      <Section title="When suits you? (optional)">
        {loading ? (
          <T color="muted">Loading the diary…</T>
        ) : (
          <>
            <T color="muted">We couldn’t load the diary just now. You can still send your decision and we’ll arrange a day with you.</T>
            <Button title="Try again" variant="ghost" compact onPress={onRetry} />
          </>
        )}
      </Section>
    );
  }
  const days = publicData.availability.filter((d) => d.slots.some((s) => s.available));
  const day = days.find((d) => d.date === decider.date);
  if (!days.length) return null;
  return (
    <Section title="When suits you? (optional)">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
        {days.map((d) => (
          <Button key={d.date} title={fmtDay(d.date)} compact variant={decider.date === d.date ? 'primary' : 'secondary'} onPress={() => decider.pickDate(decider.date === d.date ? null : d.date)} />
        ))}
      </ScrollView>
      {day ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {day.slots
            .filter((s) => s.available)
            .map((s) => (
              <Button key={s.time} title={s.time} compact variant={decider.slot === s.time ? 'primary' : 'secondary'} onPress={() => decider.pickSlot(s.time)} />
            ))}
        </View>
      ) : null}
    </Section>
  );
}
