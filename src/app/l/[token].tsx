import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarCheck, Car, Link2Off, Phone, Smartphone, Truck } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { QuoteDayPicker, QuoteLines, useQuoteDecider } from '@/components/quote-decider';
import { ReportView } from '@/components/report-view';
import { Banner, Button, Card, Empty, ListRow, Plate, Screen, Section, StatusPill, T } from '@/components/ui';
import { dueHeadline, vehicleName } from '@/components/vehicle';
import { useAuth } from '@/lib/auth';
import type { CustomerAction, PublicSnapshot } from '@/lib/contract';
import { CoreError, fetchLink, fetchPublic, messageOf, postLinkAction, type LinkView } from '@/lib/core';
import { fmtDay } from '@/lib/dates';
import { confirmIdentity, openUrl } from '@/lib/device';
import { gbpExact as gbp } from '@/lib/format';
import { space } from '@/lib/theme';

/**
 * A one-tap link from a text or email: the message is the key, for one thing.
 *
 * No account and no password — most customers are seen twice a year and will
 * never make one. The link opens the booking, quote, report or car it was sent
 * about, and does only what belongs to it: confirm or cancel that visit,
 * decide that quote. The same screen runs in the app (when the link opens it)
 * and on the website, which serves this build at /l/.
 */
export default function LinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [view, setView] = useState<LinkView | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const load = useCallback(
    () =>
      fetchLink(String(token)).then(
        (next) => {
          setView(next);
          setError(null);
        },
        (e) => setError({ code: e instanceof CoreError ? e.code : 'error', message: messageOf(e) }),
      ),
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // An open "on the way" page keeps up with the mechanic.
  useEffect(() => {
    const booking = view?.scope.purpose === 'booking' ? view.snapshot.bookings[0] : null;
    if (booking?.status !== 'on_the_way') return;
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [view, load]);

  const act = async <T extends Record<string, unknown>>(action: CustomerAction) => {
    const { result, view: next } = await postLinkAction<T>(String(token), action);
    setView(next);
    return result;
  };

  if (error) {
    return (
      <Screen>
        <Empty icon={Link2Off} title={error.code === 'link_expired' ? 'This link has expired' : 'This link didn’t open'} body={error.message} action={<Button title="Try again" variant="ghost" onPress={() => void load()} />} />
        <AccountPrompt />
      </Screen>
    );
  }
  if (!view) {
    return (
      <Screen>
        <T color="muted">Opening…</T>
      </Screen>
    );
  }

  switch (view.scope.purpose) {
    case 'quote':
      return <QuoteLink view={view} act={act} />;
    case 'booking':
      return <BookingLink view={view} act={act} />;
    case 'report':
      return view.report ? <ReportView report={view.report} back={false} banner={<AccountPrompt compact />} /> : <Gone />;
    case 'car':
      return <CarLink view={view} />;
    default:
      return (
        <Screen title={view.snapshot.business.tradingName}>
          <AccountPrompt />
        </Screen>
      );
  }
}

type Act = <T extends Record<string, unknown>>(action: CustomerAction) => Promise<T>;

function Gone() {
  return (
    <Screen>
      <Empty icon={Link2Off} title="Nothing to show" body="This may have been withdrawn. Give us a call if you weren’t expecting that." />
    </Screen>
  );
}

function CallUs({ view }: { view: LinkView }) {
  const { business } = view.snapshot;
  return <ListRow icon={Phone} title={`Call ${business.phoneDisplay}`} onPress={() => openUrl(`tel:${business.phoneE164}`)} />;
}

/** Everything else lives in the account — offered, never required. */
function AccountPrompt({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  if (user) return <Button title="Open your account" variant="ghost" compact={compact} onPress={() => router.replace('/(tabs)')} />;
  return (
    <Banner
      tone="info"
      icon={Smartphone}
      title="See all your cars, visits and reminders"
      body="Sign in with the email we have for you — no password, we send a code. Or get the Drive Precise app."
      action={<Button title="Sign in" compact variant="secondary" onPress={() => router.push('/sign-in')} />}
    />
  );
}

function QuoteLink({ view, act }: { view: LinkView; act: Act }) {
  const { toast } = useFeedback();
  const quote = view.snapshot.quotes[0];
  const car = view.snapshot.vehicles.find((v) => v.id === quote?.vehicleId);
  const decider = useQuoteDecider(quote);
  const [busy, setBusy] = useState(false);
  const [publicData, setPublicData] = useState<PublicSnapshot | null>(null);
  const [diary, setDiary] = useState<'loading' | 'done'>('loading');
  const [sent, setSent] = useState<string | null>(null);

  const fetchDiary = useCallback(() => {
    fetchPublic()
      .then(setPublicData)
      .catch(() => setPublicData(null))
      .finally(() => setDiary('done'));
  }, []);
  const loadDiary = () => {
    setDiary('loading');
    fetchDiary();
  };
  useEffect(() => {
    if (!quote?.canDecide) return;
    void act({ action: 'quote.view', id: quote.id }).catch(() => undefined);
    fetchDiary();
    // Once per quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id]);

  if (!quote) return <Gone />;

  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (decider.approving > 0 && !(await confirmIdentity(`Approve ${gbp(decider.approving)} of work`))) {
        toast('Not sent — confirm it’s you to approve the work.', 'info');
        return;
      }
      const result = await act<{ status: string }>({ action: 'quote.decide', id: quote.id, ...decider.request });
      setSent(result.status === 'declined' ? 'Thanks — noted. Get in touch whenever you’re ready.' : decider.request.date ? 'Thanks — we’ll confirm the day with you.' : 'Thanks — we’ll be in touch about a day.');
    } catch (e) {
      if (e instanceof CoreError && e.code === 'slot_unavailable') {
        decider.clearSlot();
        loadDiary();
      }
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={`Quote ${quote.reference}`}
      subtitle={car ? `${car.registration} · ${vehicleName(car)}` : undefined}
      footer={quote.canDecide && !sent ? <Button title={`Send — approving ${gbp(decider.approving)}`} onPress={send} loading={busy} disabled={busy || !decider.ready} /> : null}
    >
      {sent ? <Banner tone="ok" title={sent} /> : null}
      {quote.message ? <T color="muted">{quote.message}</T> : null}
      {!quote.canDecide && !sent ? <Banner tone="info" title={quote.status === 'expired' ? 'This quote has expired — ask us for a fresh one.' : 'This quote has been decided.'} /> : null}
      <QuoteLines quote={quote} decider={decider} />
      <QuoteDayPicker quote={quote} publicData={publicData} loading={diary === 'loading'} decider={decider} onRetry={loadDiary} />
      <Section>
        <CallUs view={view} />
        <AccountPrompt compact />
      </Section>
    </Screen>
  );
}

function BookingLink({ view, act }: { view: LinkView; act: Act }) {
  const { toast, confirm } = useFeedback();
  const booking = view.snapshot.bookings[0];
  const car = view.snapshot.vehicles.find((v) => v.id === booking?.vehicleId);
  const [busy, setBusy] = useState(false);
  if (!booking) return <Gone />;
  const day = booking.date ?? booking.requestedDate;
  const time = booking.date ? booking.slot : booking.requestedSlot;

  const cancel = async () => {
    if (busy) return;
    if (!(await confirm({ title: 'Cancel this visit?', body: 'We’ll let Drive Precise know straight away.', confirm: 'Cancel visit', cancel: 'Keep it', danger: true }))) return;
    setBusy(true);
    try {
      await act({ action: 'booking.cancel', id: booking.id });
      toast('Visit cancelled', 'ok');
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={booking.statusLabel} subtitle={booking.reference ?? undefined}>
      {booking.status === 'on_the_way' ? (
        <Banner tone="ok" icon={Truck} title={booking.etaMinutes ? `On the way — about ${booking.etaMinutes} minutes` : 'On the way to you now'} body="This page updates by itself." />
      ) : null}
      <Card style={{ gap: space.s }}>
        {car ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Plate reg={car.registration} size="s" />
            <T weight="700">{vehicleName(car)}</T>
          </View>
        ) : null}
        <ListRow icon={CalendarCheck} title={day ? `${fmtDay(day, true)}${time ? ` at ${time}` : ''}` : 'Day to be agreed'} sub={booking.date ? 'Confirmed' : 'Requested — we’ll confirm'} />
        <T>{booking.work}</T>
        {booking.address ? <T v="small" color="muted">{booking.address}</T> : null}
        {booking.cancellationReason ? <T v="small" color="muted">{booking.cancellationReason}</T> : null}
      </Card>
      <Section>
        <CallUs view={view} />
        {booking.canCancel ? <Button title="Cancel this visit" variant="ghost" onPress={cancel} loading={busy} disabled={busy} /> : null}
        <AccountPrompt compact />
      </Section>
    </Screen>
  );
}

function CarLink({ view }: { view: LinkView }) {
  const car = view.snapshot.vehicles[0];
  if (!car) return <Gone />;
  return (
    <Screen title={vehicleName(car)} subtitle={car.registration}>
      <Section title="What’s due">
        {car.due.length ? (
          car.due.map((d) => <StatusPill key={d.key} status={d.status} text={dueHeadline(d)} big />)
        ) : (
          <T color="muted">Nothing due soon.</T>
        )}
      </Section>
      <Section>
        <CallUs view={view} />
        <Banner tone="info" icon={Car} title="Book it in" body="Sign in with the email we have for you to pick a day and time — no password, we send a code." />
        <AccountPrompt compact />
      </Section>
    </Screen>
  );
}
