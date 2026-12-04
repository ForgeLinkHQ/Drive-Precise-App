import { useLocalSearchParams, useRouter } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { useFeedback } from '@/components/feedback';
import { QuoteDayPicker, QuoteLines, useQuoteDecider } from '@/components/quote-decider';
import { Banner, Button, Empty, Screen, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { CoreError, messageOf } from '@/lib/core';
import { confirmIdentity } from '@/lib/device';
import { gbpExact as gbp } from '@/lib/format';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';

/**
 * Approve the whole quote, or just the lines you want, and pick a day.
 * Every line on a sent quote has a real price — the console won't send one that doesn't.
 */
export default function QuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useFeedback();
  const { snapshot, publicData, loadPublic, refresh, run } = useData();
  const quote = snapshot?.quotes.find((q) => q.id === id);
  const decider = useQuoteDecider(quote);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [diary, setDiary] = useState<'loading' | 'done'>('loading');
  const looking = !quote && !checked;

  // Opened from a notification for a quote this phone hasn't heard about yet: ask before saying "not found".
  useEffect(() => {
    if (!quote) void refresh().finally(() => setChecked(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchDiary = () => void loadPublic().finally(() => setDiary('done'));
  const loadDiary = () => {
    setDiary('loading');
    fetchDiary();
  };
  useEffect(() => {
    if (!quote) return;
    if (quote.canDecide) {
      void run({ action: 'quote.view', id: quote.id }).catch(() => undefined);
      fetchDiary();
    }
    // Seed once per quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id]);

  if (!snapshot || !quote) {
    return (
      <Screen back>
        {looking ? <T color="muted">Looking for this quote…</T> : <Empty icon={TriangleAlert} title="Quote not found" body="It may have been withdrawn. Pull down on Bookings to refresh, or call us." />}
      </Screen>
    );
  }
  const car = snapshot.vehicles.find((v) => v.id === quote.vehicleId);

  const send = async () => {
    if (busy) return;
    // Busy first: a second tap while the Face ID sheet is up must not send twice.
    setBusy(true);
    try {
      // Approving work commits the customer to paying for it, so it is confirmed with the phone's own lock.
      if (decider.approving > 0 && !(await confirmIdentity(`Approve ${gbp(decider.approving)} of work`))) {
        toast('Not sent — confirm it’s you to approve the work.', 'info');
        return;
      }
      const result = await run<{ status: string }>({ action: 'quote.decide', id: quote.id, ...decider.request });
      toast(result.status === 'declined' ? 'Thanks — noted for now' : decider.request.date ? 'Thanks — we’ll confirm the day' : 'Thanks — we’ll be in touch about a day', 'ok');
      router.back();
    } catch (e) {
      if (e instanceof CoreError && e.code === 'slot_unavailable') {
        decider.clearSlot();
        loadDiary();
      }
      if (e instanceof CoreError && e.code === 'not_decidable') void refresh();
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
      footer={quote.canDecide ? <Button title={`Send — approving ${gbp(decider.approving)}`} onPress={send} loading={busy} disabled={busy || !decider.ready} /> : null}
    >
      {quote.message ? <T color="muted">{quote.message}</T> : null}
      {quote.reportId ? <Button title="Read the report this came from" variant="ghost" compact onPress={() => router.push(`/report/${quote.reportId}`)} style={{ marginTop: space.s }} /> : null}
      {!quote.canDecide ? <Banner tone="info" title={quote.status === 'expired' ? 'This quote has expired — ask us for a fresh one.' : 'You’ve decided this quote.'} /> : null}
      <QuoteLines quote={quote} decider={decider} />
      <QuoteDayPicker quote={quote} publicData={publicData} loading={diary === 'loading'} decider={decider} onRetry={loadDiary} />
    </Screen>
  );
}
