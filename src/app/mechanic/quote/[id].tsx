import { useLocalSearchParams } from 'expo-router';
import { Plus, Send, Trash2, TriangleAlert } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, Field, IconButton, Screen, Section, T } from '@/components/ui';
import { messageOf } from '@/lib/core';
import { gbpExact as gbp } from '@/lib/format';
import { fetchStaffQuote, type QuoteData } from '@/lib/staff';
import { useSettings } from '@/lib/settings';
import { useStaff } from '@/lib/staff-store';
import { space } from '@/lib/theme';

/**
 * The quote drafted from the sheet: check the prices, add or remove a line,
 * send it. The customer approves it line by line from a text, an email or
 * the app.
 */
export default function MechanicQuote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useSettings();
  const { toast, confirm } = useFeedback();
  const { act } = useStaff();
  const [data, setData] = useState<QuoteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState({ description: '', price: '' });

  const load = useCallback(
    () =>
      fetchStaffQuote(String(id)).then(
        (next) => {
          setData(next);
          setError(null);
        },
        (e) => setError(messageOf(e)),
      ),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (error && !data) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Quote not available" body={error} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen back title="Quote">
        <T color="muted">Loading the quote…</T>
      </Screen>
    );
  }

  const { quote, lines, totals, blockers } = data;
  const draft = quote.status === 'draft';

  const step = async (name: string, action: Record<string, unknown>, done?: string) => {
    if (busy) return false;
    setBusy(name);
    try {
      await act(action);
      await load();
      if (done) toast(done, 'ok');
      return true;
    } catch (e) {
      toast(messageOf(e), 'info');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const price = (line: QuoteData['lines'][number], text: string) => {
    const unitPrice = text.trim() === '' ? null : Number(text);
    if (unitPrice !== null && !Number.isFinite(unitPrice)) return;
    if (unitPrice === line.unitPrice) return;
    void step('line', { action: 'quote.line', quoteId: quote.id, lineId: line.id, line: { description: line.description, detail: line.detail, priority: line.priority, quantity: line.quantity, unitPrice } });
  };

  return (
    <Screen
      back
      title={`Quote ${quote.reference}`}
      subtitle={[quote.vehiclePlate, quote.customers?.name].filter(Boolean).join(' · ') || undefined}
      footer={
        draft ? (
          <Button
            title={`Send — ${gbp(totals.total)}`}
            icon={Send}
            loading={busy === 'send'}
            disabled={blockers.length > 0}
            onPress={async () => {
              if (await confirm({ title: 'Send this quote?', body: 'The customer can approve it line by line straight away.', confirm: 'Send it', cancel: 'Not yet' })) {
                await step('send', { action: 'quote.send', quoteId: quote.id, message: message.trim() || null }, 'Quote sent');
              }
            }}
          />
        ) : null
      }
    >
      {!draft ? <Banner tone="info" title={`This quote is ${quote.status.replace(/_/g, ' ')}.`} /> : null}
      {blockers.length && draft ? <Banner tone="warn" title={blockers.join(' ')} /> : null}

      <Section>
        {lines.map((line) => (
          <Card key={line.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.s }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T weight="700">{line.description}</T>
                <T v="small" color={line.priority === 'urgent' ? 'overdue' : 'muted'} weight="600">
                  {line.priority === 'urgent' ? 'Needs doing now' : line.priority === 'advised' ? 'Advised soon' : 'Optional'}
                </T>
                {line.detail ? <T v="small" color="muted">{line.detail}</T> : null}
              </View>
              {draft ? <IconButton icon={Trash2} label={`Remove ${line.description}`} onPress={() => void step('delete', { action: 'quote.deleteLine', quoteId: quote.id, lineId: line.id })} /> : null}
            </View>
            {draft ? (
              <TextInput
                accessibilityLabel={`${line.description} price in pounds`}
                defaultValue={line.unitPrice === null ? '' : String(line.unitPrice)}
                placeholder="Price (£)"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                onEndEditing={(e) => price(line, e.nativeEvent.text)}
                style={{ borderWidth: 1, borderColor: line.unitPrice === null ? colors.gold : colors.border, borderRadius: 10, padding: space.s, color: colors.text, minHeight: 44 }}
              />
            ) : (
              <T weight="700">{line.unitPrice === null ? 'Not priced' : gbp(line.unitPrice * line.quantity)}</T>
            )}
          </Card>
        ))}
      </Section>

      {draft ? (
        <Section title="Add a line">
          <Field label="What" value={adding.description} onChangeText={(description) => setAdding((a) => ({ ...a, description }))} placeholder="e.g. Rear wiper blade" />
          <Field label="Price (£)" value={adding.price} onChangeText={(price) => setAdding((a) => ({ ...a, price }))} keyboardType="decimal-pad" />
          <Button
            title="Add line"
            icon={Plus}
            variant="secondary"
            loading={busy === 'add'}
            disabled={!adding.description.trim()}
            onPress={async () => {
              const ok = await step('add', { action: 'quote.line', quoteId: quote.id, lineId: null, line: { description: adding.description, detail: null, priority: 'advised', quantity: 1, unitPrice: adding.price.trim() ? Number(adding.price) : null } });
              if (ok) setAdding({ description: '', price: '' });
            }}
          />
          <Field label="Message to the customer (optional)" value={message} onChangeText={setMessage} multiline placeholder="e.g. From today’s service — the front pads are close to the limit." />
        </Section>
      ) : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.l }}>
        <T color="muted">{totals.unpriced ? `${totals.unpriced} not priced` : `${totals.lines} line${totals.lines === 1 ? '' : 's'}`}</T>
        <T weight="800">Total {gbp(totals.total)}</T>
      </View>
    </Screen>
  );
}
