import { useRouter } from 'expo-router';
import { CalendarCheck, Car, ClipboardCheck, Crown, Plus, Wrench } from 'lucide-react-native';
import { View } from 'react-native';

import { Banner, Button, Card, Empty, FadeIn, IconButton, Screen, Section, StatusPill, T } from '@/components/ui';
import { dueHeadline, KIND_ICON, nextUp, vehicleName, VehicleCard } from '@/components/vehicle';
import { fmtDate, fmtDay, todayISO } from '@/lib/dates';
import { gbp } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { DueItem } from '@/lib/types';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** At a glance: the one thing to do next, quotes waiting, the next visit, and every car. */
export default function Home() {
  const router = useRouter();
  const { colors } = useSettings();
  const { snapshot, syncError, refresh, ready } = useData();
  const today = todayISO();

  if (!snapshot) {
    return (
      <Screen title="Drive Precise">
        {syncError ? <Banner tone="warn" title={syncError} action={<Button title="Try again" onPress={refresh} compact />} /> : null}
        {!ready ? <T color="muted">Loading your account…</T> : null}
      </Screen>
    );
  }

  const { account, vehicles, bookings, quotes, reports, club } = snapshot;
  const first = account.name.split(' ')[0];
  const top = nextUp(vehicles, bookings);
  const topCar = top ? vehicles.find((v) => v.id === top.vehicleId) : undefined;
  const waiting = quotes.filter((q) => q.canDecide);
  const upcoming = bookings.filter((b) => ['requested', 'awaiting_date', 'confirmed', 'on_the_way', 'in_progress'].includes(b.status));
  const latestReport = reports[0];

  const act = (d: DueItem) => {
    if (d.bookServices.length) router.push({ pathname: '/booking/new', params: { vehicleId: d.vehicleId, service: d.bookServices[0] } });
    else router.push({ pathname: '/vehicle/[id]', params: { id: d.vehicleId } });
  };

  return (
    <Screen title={`${greeting()}${first ? `, ${first}` : ''}`} subtitle={fmtDay(today, true)} right={<IconButton icon={Plus} label="Add a car" onPress={() => router.push('/vehicle/add')} />}>
      {syncError ? <Banner tone="warn" title={syncError} /> : null}

      {upcoming.find((b) => b.status === 'on_the_way') ? (
        <Card tone="gold" onPress={() => router.push(`/booking/${upcoming.find((b) => b.status === 'on_the_way')!.id}`)} label="Drive Precise is on the way" style={{ marginBottom: space.m }}>
          <T weight="800" color="onGold">
            {snapshot.business.mechanicName.split(' ')[0]} is on the way
            {upcoming.find((b) => b.status === 'on_the_way')!.etaMinutes ? ` — about ${upcoming.find((b) => b.status === 'on_the_way')!.etaMinutes} minutes` : ''}
          </T>
        </Card>
      ) : null}

      {waiting.map((q) => {
        const car = vehicles.find((v) => v.id === q.vehicleId);
        return (
          <FadeIn key={q.id}>
            <Card tone="gold" onPress={() => router.push(`/quote/${q.id}`)} label={`Quote ${q.reference}: ${q.lines.length} items, ${gbp(q.total)}. Tap to approve or decline.`} style={{ marginBottom: space.m }}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <Wrench size={26} color={colors.onGold} />
                <View style={{ flex: 1 }}>
                  <T weight="800" color="onGold">
                    Quote ready — {gbp(q.total)}
                  </T>
                  <T v="small" color="onGold">
                    {car ? `${vehicleName(car)} · ` : ''}
                    {q.lines.length} item{q.lines.length === 1 ? '' : 's'} · approve all or just what you want
                  </T>
                </View>
              </View>
            </Card>
          </FadeIn>
        );
      })}

      {vehicles.length === 0 ? (
        <Empty
          icon={Car}
          title="Add your first car"
          body="Type the registration and we’ll fetch the MOT and tax dates from the DVLA for you."
          action={<Button title="Add a car" icon={Plus} onPress={() => router.push('/vehicle/add')} />}
        />
      ) : top ? (
        <Section title="Next up">
          <Card onPress={() => act(top)} label={`${dueHeadline(top)}${topCar ? ` for ${vehicleName(topCar)}` : ''}`}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              {(() => {
                const Icon = KIND_ICON[top.kind];
                return <Icon size={28} color={colors.goldText} />;
              })()}
              <View style={{ flex: 1, gap: 4 }}>
                <T v="heading">{dueHeadline(top)}</T>
                <T v="small" color="muted">
                  {topCar ? `${topCar.registration} · ${vehicleName(topCar)}` : ''}
                </T>
                <StatusPill status={top.status} text={top.dueDate ? fmtDate(top.dueDate) : 'Needs a date'} label={top.basis} />
                <T v="tiny" color="muted">
                  {top.basis}
                </T>
              </View>
            </View>
            {top.bookServices.length ? <Button title="Book it" onPress={() => act(top)} style={{ marginTop: space.m }} /> : null}
          </Card>
        </Section>
      ) : (
        <Banner tone="ok" title="All up to date" body="Nothing is due in the next month. We’ll remind you." />
      )}

      {upcoming.length ? (
        <Section title="Bookings">
          {upcoming.map((b) => (
            <Card key={b.id} onPress={() => router.push(`/booking/${b.id}`)} label={`${b.statusLabel}. ${b.work}`}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <CalendarCheck size={24} color={colors.goldText} />
                <View style={{ flex: 1 }}>
                  <T weight="700">{b.date ? `${fmtDay(b.date)}${b.slot ? ` · ${b.slot}` : ''}` : b.requestedDate ? `Asked for ${fmtDay(b.requestedDate)}` : 'Date to agree'}</T>
                  <T v="small" color="muted" numberOfLines={2}>
                    {b.statusLabel} · {b.work}
                  </T>
                </View>
              </View>
            </Card>
          ))}
        </Section>
      ) : null}

      {vehicles.length ? (
        <Section title="Your cars" action={<Button title="Add" icon={Plus} onPress={() => router.push('/vehicle/add')} variant="ghost" compact />}>
          {vehicles.map((v) => (
            <VehicleCard key={v.id} v={v} bookings={bookings} onPress={() => router.push({ pathname: '/vehicle/[id]', params: { id: v.id } })} />
          ))}
        </Section>
      ) : null}

      {latestReport ? (
        <Section title="Latest report">
          <Card onPress={() => router.push(`/report/${latestReport.id}`)} label={`${latestReport.title}. ${latestReport.urgent} urgent, ${latestReport.advise} to watch.`}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              <ClipboardCheck size={24} color={colors.goldText} />
              <View style={{ flex: 1 }}>
                <T weight="700">{latestReport.title}</T>
                <T v="small" color="muted">
                  {[latestReport.score !== null ? `${latestReport.score}/100` : null, latestReport.urgent ? `${latestReport.urgent} urgent` : null, latestReport.advise ? `${latestReport.advise} to watch` : null, latestReport.completedAt ? fmtDay(latestReport.completedAt.slice(0, 10)) : null].filter(Boolean).join(' · ')}
                </T>
              </View>
            </View>
          </Card>
        </Section>
      ) : null}

      {club.enabled ? (
        <Section title="Car Club">
          <Card onPress={() => router.push('/(tabs)/club')} label={club.member ? `${club.balance} points, ${club.tierLabel}` : 'Join the Car Club'}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              <Crown size={24} color={colors.goldText} />
              <T weight="700" style={{ flex: 1 }}>
                {club.member ? `${club.balance} points · ${club.tierLabel}` : `Join free — ${snapshot.business.club.pointsPerVisit} points every visit`}
              </T>
            </View>
          </Card>
        </Section>
      ) : null}

    </Screen>
  );
}
