import { useRouter } from 'expo-router';
import { CalendarClock, ClipboardCheck, LogOut, RefreshCw, Truck, Wrench } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Card, Empty, IconButton, Plate, Screen, Section, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fmtDay } from '@/lib/dates';
import type { StaffJob } from '@/lib/staff';
import { useStaff } from '@/lib/staff-store';
import { space } from '@/lib/theme';

const STATUS_LABEL: Record<string, string> = {
  enquiry: 'Request',
  quote_required: 'Needs a price',
  quoted: 'Quoted',
  awaiting_approval: 'Awaiting approval',
  booked: 'Booked',
  awaiting_rebook: 'Needs a day',
  parts_required: 'Parts needed',
  parts_ordered: 'Parts ordered',
  awaiting_part: 'Waiting for a part',
  ready: 'Ready',
  travelling: 'On the way',
  in_progress: 'In progress',
  completed: 'Done — not paid yet',
};

/** The mechanic's day: what's on, in order, and what's waiting for a decision. */
export default function MechanicDay() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { confirm } = useFeedback();
  const { day, error, refresh } = useStaff();
  const [busy, setBusy] = useState(false);

  if (!day) {
    return (
      <Screen title="Your day">
        <Empty icon={Wrench} title="Loading your day" body={error ?? undefined} />
      </Screen>
    );
  }

  const toBill = day.jobs.filter((j) => j.status === 'completed');
  const open = day.jobs.filter((j) => j.status !== 'completed');
  const underway = open.filter((j) => j.status === 'travelling' || j.status === 'in_progress');
  const today = open.filter((j) => j.date === day.today && !underway.includes(j));
  const tomorrow = open.filter((j) => j.date && j.date > day.today && !underway.includes(j));
  const requests = open.filter((j) => !j.date && !underway.includes(j));

  const reload = async () => {
    setBusy(true);
    await refresh();
    setBusy(false);
  };
  const leave = async () => {
    if (await confirm({ title: 'Sign out?', confirm: 'Sign out', cancel: 'Stay' })) await signOut();
  };

  const list = (jobs: StaffJob[]) =>
    jobs.map((job) => (
      <Card key={job.id} onPress={() => router.push({ pathname: '/mechanic/job/[id]', params: { id: job.id } })} label={`${job.slot ?? ''} ${job.customer?.name ?? ''} ${job.work}`} style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}>
          <T weight="800">{job.slot ?? (job.requestedDate ? `Asked for ${fmtDay(job.requestedDate)}${job.requestedSlot ? ` ${job.requestedSlot}` : ''}` : 'No day yet')}</T>
          <T v="small" color={job.status === 'travelling' || job.status === 'in_progress' ? 'gold' : 'muted'} weight="700">
            {STATUS_LABEL[job.status] ?? job.status}
            {job.platformWork ? ' · ClickMechanic' : ''}
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {job.vehicle ? <Plate reg={job.vehicle.registration} size="s" /> : null}
          <T weight="700" numberOfLines={1} style={{ flex: 1 }}>
            {job.customer?.name ?? 'Customer'}
          </T>
        </View>
        <T v="small" color="muted" numberOfLines={2}>
          {job.work}
        </T>
        {job.sheets.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <ClipboardCheck size={16} color="#888" />
            <T v="small" color="muted">
              {job.sheets.map((s) => `${s.title}: ${s.status === 'in_progress' ? 'to fill in' : s.status === 'completed' ? 'done — send it' : 'sent'}`).join(' · ')}
            </T>
          </View>
        ) : null}
      </Card>
    ));

  return (
    <Screen
      title={`Hi ${day.me.name.split(/[\s@]/)[0]}`}
      subtitle={fmtDay(day.today, true)}
      right={
        <View style={{ flexDirection: 'row' }}>
          <IconButton icon={RefreshCw} label={busy ? 'Refreshing' : 'Refresh'} onPress={reload} />
          <IconButton icon={LogOut} label="Sign out" onPress={leave} />
        </View>
      }
    >
      {error ? <Banner tone="warn" title={error} /> : null}
      {underway.length ? (
        <Section title="Under way">{list(underway)}</Section>
      ) : null}
      <Section title="Today">{today.length ? list(today) : <Empty icon={Truck} title="Nothing booked today" />}</Section>
      {tomorrow.length ? <Section title="Tomorrow">{list(tomorrow)}</Section> : null}
      {toBill.length ? <Section title="To invoice or mark paid">{list(toBill)}</Section> : null}
      {requests.length ? (
        <Section title="Waiting for you">
          <Banner tone="info" icon={CalendarClock} title={`${requests.length} request${requests.length === 1 ? '' : 's'} to confirm or price`} />
          {list(requests)}
        </Section>
      ) : null}
    </Screen>
  );
}
