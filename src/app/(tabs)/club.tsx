import { useRouter } from 'expo-router';
import { CalendarCheck, Crown, Gift, Share2, Sparkles, Users } from 'lucide-react-native';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Button, Card, ListRow, Screen, Section, StatusPill, T } from '@/components/ui';
import { CLUB, OFFERS, tierAtLeast, tierFor } from '@/lib/catalogue';
import { shareText } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

export default function Club() {
  const router = useRouter();
  const { colors } = useSettings();
  const { toast } = useFeedback();
  const { club, referrals, joinClub, redeemOffer, profile } = useData();
  const { tier, next } = tierFor(club.points);
  const progress = next ? Math.min(1, club.points / next.at) : 1;

  if (!club.joined) {
    return (
      <Screen title="Car Club" subtitle="Free to join · leave any time">
        <Card tone="gold" style={{ gap: space.m }}>
          <Crown size={36} color={colors.onGold} />
          <T v="title" color="onGold">
            Drive Precise Car Club
          </T>
          <T color="onGold">Members get offers, rewards and first pick of booking slots. You earn points every visit and every friend you refer.</T>
        </Card>
        <Section title="What you get">
          {[
            { icon: Gift, t: 'Members-only offers', s: 'Seasonal checks and money off' },
            { icon: Sparkles, t: `${CLUB.pointsPerVisit} points every visit`, s: 'Swap points for rewards' },
            { icon: Users, t: `${CLUB.pointsPerReferral} points per friend`, s: 'When they book their first visit' },
            { icon: CalendarCheck, t: 'Priority booking slots', s: 'From Silver tier' },
          ].map((b) => (
            <ListRow key={b.t} icon={b.icon} title={b.t} sub={b.s} />
          ))}
        </Section>
        <Section>
          <Button
            title="Join the Car Club — it’s free"
            icon={Crown}
            onPress={() => {
              joinClub();
              toast(`Welcome to the club — ${CLUB.joinBonus} bonus points added`);
            }}
          />
        </Section>
      </Screen>
    );
  }

  const share = async () => {
    const msg = `I use Drive Precise to look after my car. Book with my code ${club.referralCode} and we both earn Car Club points.`;
    const ok = await shareText(msg, 'Drive Precise');
    if (!ok) toast(`Your code is ${club.referralCode}`, 'info');
  };

  return (
    <Screen title="Car Club" subtitle={profile.name ? `${profile.name}’s membership` : undefined}>
      <Card tone="gold" style={{ gap: space.s }} label={`${tier} member. ${club.points} points.${next ? ` ${next.at - club.points} points to ${next.name}.` : ' Top tier.'}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="heading" color="onGold">
            {tier} member
          </T>
          <Crown size={28} color={colors.onGold} />
        </View>
        <T v="hero" color="onGold">
          {club.points.toLocaleString('en-GB')} pts
        </T>
        <View style={{ height: 10, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.18)', overflow: 'hidden' }}>
          <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: colors.onGold }} />
        </View>
        <T v="small" color="onGold" weight="600">
          {next ? `${next.at - club.points} points to ${next.name}` : 'You’re at the top tier'}
        </T>
      </Card>

      <Section title="Your offers">
        {OFFERS.map((o) => {
          const claimed = club.redeemed.includes(o.id);
          const tierOk = tierAtLeast(tier, o.minTier);
          const enough = club.points >= o.pointsCost;
          return (
            <Card key={o.id} style={{ gap: space.s, opacity: tierOk ? 1 : 0.7 }}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
                <Gift size={22} color={colors.goldText} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="700">{o.title}</T>
                  <T v="small" color="muted">
                    {o.detail}
                  </T>
                  <T v="small" color="gold" weight="700">
                    {o.pointsCost ? `${o.pointsCost} points` : 'Free'}
                    {o.minTier !== 'Steel' ? ` · ${o.minTier} and above` : ''}
                  </T>
                </View>
              </View>
              {claimed ? (
                <StatusPill status="ok" text="Claimed — we’ll apply it at your next visit" />
              ) : (
                <Button
                  title={!tierOk ? `Unlocks at ${o.minTier}` : !enough ? `${o.pointsCost - club.points} more points needed` : 'Claim'}
                  variant={tierOk && enough ? 'primary' : 'secondary'}
                  disabled={!tierOk || !enough}
                  compact
                  onPress={() => {
                    const r = redeemOffer(o.id);
                    toast(r.ok ? `${o.title} claimed` : r.reason ?? 'Couldn’t claim that', r.ok ? 'ok' : 'info');
                  }}
                />
              )}
            </Card>
          );
        })}
      </Section>

      <Section title="Refer a friend">
        <Card style={{ gap: space.m }}>
          <T>
            Share your code. When a friend books their first visit you get {CLUB.pointsPerReferral} points.
          </T>
          <View
            accessible
            accessibilityLabel={`Your code: ${club.referralCode.split('').join(' ')}`}
            style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: colors.gold, borderRadius: radius.m, padding: space.m, alignItems: 'center' }}
          >
            <T v="title" color="gold" style={{ letterSpacing: 3 }}>
              {club.referralCode}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button title="Share code" icon={Share2} onPress={share} style={{ flex: 1 }} />
            <Button title="Invite by name" variant="secondary" onPress={() => router.push('/refer')} style={{ flex: 1 }} />
          </View>
        </Card>
        {referrals.map((r) => (
          <ListRow
            key={r.id}
            icon={Users}
            title={r.name}
            sub={r.status === 'rewarded' ? `Booked · +${CLUB.pointsPerReferral} points` : r.status === 'booked' ? 'Booked — points on the way' : 'Invited'}
            right={<StatusPill status={r.status === 'invited' ? 'soon' : 'ok'} text={r.status === 'invited' ? 'Invited' : r.status === 'booked' ? 'Booked' : 'Rewarded'} />}
          />
        ))}
      </Section>

      <Section title="How points work">
        <ListRow icon={CalendarCheck} title={`${CLUB.pointsPerVisit} points`} sub="Every completed visit" />
        <ListRow icon={Users} title={`${CLUB.pointsPerReferral} points`} sub="Each friend who books" />
        {CLUB.tiers.map((t) => (
          <ListRow key={t.name} icon={Crown} title={`${t.name} · from ${t.from} points`} sub={t.perks.join(' · ')} />
        ))}
      </Section>
    </Screen>
  );
}
