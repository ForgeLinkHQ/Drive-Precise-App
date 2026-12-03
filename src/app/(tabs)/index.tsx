import { useRouter } from 'expo-router';
import { CalendarCheck, Car, Crown, Gift, Plus, Repeat, Wrench } from 'lucide-react-native';
import { View } from 'react-native';

import { dueHeadline, KIND_ICON, vehicleName, VehicleCard } from '@/components/vehicle';
import { Banner, Button, Card, Empty, FadeIn, IconButton, Plate, Screen, Section, StatusPill, T } from '@/components/ui';
import { serviceInfo, tierFor } from '@/lib/catalogue';
import { fmtDate, fmtDay, relDays, todayISO } from '@/lib/dates';
import { coveringBooking, nextUp, serviceForKind } from '@/lib/schedule';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space, statusColor } from '@/lib/theme';
import type { DueItem } from '@/lib/types';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const router = useRouter();
  const { colors } = useSettings();
  const data = useData();
  const { profile, vehicles, bookings, quotes, club, due, syncError } = data;
  const first = (profile.name || '').split(' ')[0];

  const today = todayISO();
  // Anything already booked in drops out of "next up" — no nagging about a job we're already doing.
  const top = nextUp(due.filter((d) => !coveringBooking(d, bookings, today)));
  const topCar = top ? data.vehicle(top.vehicleId) : undefined;
  const awaiting = quotes.filter((q) => q.status === 'awaiting');
  const upcoming = bookings
    .filter((b) => ['requested', 'confirmed', 'in-progress'].includes(b.status) && b.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const lastDone = bookings.filter((b) => b.status === 'completed').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const lastDoneCar = lastDone ? data.vehicle(lastDone.vehicleId) : undefined;
  const { tier } = tierFor(club.points);

  const act = (d: DueItem) => {
    if (d.action === 'book') router.push({ pathname: '/booking/new', params: { vehicleId: d.vehicleId, service: serviceForKind(d.kind) } });
    else router.push({ pathname: '/reminder', params: { vehicleId: d.vehicleId, kind: d.kind } });
  };

  return (
    <Screen
      title={`${greeting()}${first ? `, ${first}` : ''}`}
      subtitle={fmtDay(today, true)}
      right={<IconButton icon={Plus} label="Add a car" onPress={() => router.push('/vehicle/add')} />}
    >
      {syncError ? <Banner tone="warn" title={syncError} /> : null}

      {vehicles.length === 0 ? (
        <Empty
          icon={Car}
          title="Add your first car"
          body="Type the registration and we’ll fetch the MOT and tax dates from the DVLA for you."
          action={<Button title="Add a car" icon={Plus} onPress={() => router.push('/vehicle/add')} />}
        />
      ) : null}

      {awaiting.map((q) => {
        const car = data.vehicle(q.vehicleId);
        const total = q.items.reduce((s, i) => s + i.priceGBP, 0);
        return (
          <FadeIn key={q.id}>
            <Card
              tone="gold"
              onPress={() => router.push(`/repairs/${q.id}`)}
              label={`${q.items.length} repairs need your OK on ${car ? vehicleName(car) : 'your car'}. Up to £${total}.`}
              hint="Opens the repair list to approve or decline"
              style={{ marginBottom: space.m }}
            >
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <Wrench size={26} color={colors.onGold} />
                <View style={{ flex: 1 }}>
                  <T weight="800" color="onGold">
                    {q.items.length} repairs need your OK
                  </T>
                  <T v="small" color="onGold">
                    {car ? `${vehicleName(car)} · ` : ''}Tap to approve or decline
                  </T>
                </View>
              </View>
            </Card>
          </FadeIn>
        );
      })}

      {top && topCar ? (
        <FadeIn>
          <Card style={{ borderColor: statusColor(colors, top.status), borderWidth: 2, gap: space.m }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              {(() => {
                const Icon = KIND_ICON[top.kind];
                return <Icon size={22} color={statusColor(colors, top.status)} />;
              })()}
              <T v="small" weight="700" color="muted">
                NEXT UP
              </T>
            </View>
            <T v="title" a11yRole="header">
              {dueHeadline(top)}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
              <Plate reg={topCar.registration} size="s" />
              <T v="small" color="muted">
                {vehicleName(topCar)}
                {top.dueDate ? ` · ${fmtDate(top.dueDate)}` : ''}
              </T>
            </View>
            <StatusPill status={top.status} text={top.status === 'unknown' ? 'Needs a date' : relDays(top.daysLeft)} big />
            <Button
              title={top.action === 'book' ? 'Book with Drive Precise' : top.action === 'renew' ? 'Update the date' : 'Add the date'}
              icon={top.action === 'book' ? CalendarCheck : undefined}
              onPress={() => act(top)}
            />
          </Card>
        </FadeIn>
      ) : null}

      {upcoming ? (
        <Section title="Your next visit">
          <Card onPress={() => router.push(`/booking/${upcoming.id}`)} label={`${serviceInfo(upcoming.service).label} on ${fmtDay(upcoming.date, true)}, ${upcoming.slot === 'AM' ? 'morning' : 'afternoon'}. ${upcoming.status}.`}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              <View style={{ width: 56, borderRadius: radius.m, backgroundColor: colors.surface2, alignItems: 'center', paddingVertical: space.s }}>
                <T v="small" color="gold" weight="800">
                  {fmtDay(upcoming.date).split(' ')[0].toUpperCase()}
                </T>
                <T v="title">{fmtDay(upcoming.date).split(' ')[1]}</T>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T weight="700">{serviceInfo(upcoming.service).label}</T>
                <T v="small" color="muted">
                  {upcoming.slot === 'AM' ? 'Morning' : 'Afternoon'} · {upcoming.location}
                  {data.vehicle(upcoming.vehicleId) ? ` · ${vehicleName(data.vehicle(upcoming.vehicleId)!)}` : ''}
                </T>
                <StatusPill status={upcoming.status === 'requested' ? 'soon' : 'ok'} text={upcoming.status === 'requested' ? 'Waiting for confirmation' : 'Confirmed'} />
              </View>
            </View>
          </Card>
        </Section>
      ) : null}

      <Section title="Quick actions">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <QuickAction icon={CalendarCheck} label="Book a visit" onPress={() => router.push('/booking/new')} />
          {lastDone && lastDoneCar ? (
            <QuickAction
              icon={Repeat}
              label="Rebook last visit"
              sub={`${serviceInfo(lastDone.service).short} · ${vehicleName(lastDoneCar)}`}
              onPress={() => router.push({ pathname: '/booking/new', params: { vehicleId: lastDone.vehicleId, service: lastDone.service } })}
            />
          ) : null}
          <QuickAction icon={Plus} label="Add a car" sub="Yours or family" onPress={() => router.push('/vehicle/add')} />
          <QuickAction icon={Gift} label="Refer a friend" sub="Earn club points" onPress={() => router.push('/refer')} />
        </View>
      </Section>

      {vehicles.length ? (
        <Section title="Your cars">
          {vehicles.map((v) => (
            <VehicleCard key={v.id} v={v} items={due.filter((d) => d.vehicleId === v.id)} onPress={() => router.push(`/vehicle/${v.id}`)} bookings={bookings} />
          ))}
        </Section>
      ) : null}

      <Section>
        <Card onPress={() => router.push('/club')} label={club.joined ? `Car Club ${tier} member, ${club.points} points` : 'Join the Drive Precise Car Club'}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Crown size={26} color={colors.goldText} />
            <View style={{ flex: 1 }}>
              <T weight="800">{club.joined ? `${tier} member` : 'Join the Car Club'}</T>
              <T v="small" color="muted">
                {club.joined ? `${club.points} points · see your offers` : 'Free. Offers, rewards and priority slots.'}
              </T>
            </View>
          </View>
        </Card>
      </Section>
    </Screen>
  );
}

function QuickAction({ icon: Icon, label, sub, onPress }: { icon: typeof Car; label: string; sub?: string; onPress: () => void }) {
  const { colors } = useSettings();
  return (
    <Card onPress={onPress} label={sub ? `${label}, ${sub}` : label} style={{ flexGrow: 1, flexBasis: '45%', padding: space.m, gap: space.s }} tone="raised">
      <Icon size={24} color={colors.goldText} />
      <T weight="700">{label}</T>
      {sub ? (
        <T v="small" color="muted" numberOfLines={2}>
          {sub}
        </T>
      ) : null}
    </Card>
  );
}
