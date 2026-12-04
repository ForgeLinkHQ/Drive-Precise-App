import { useRouter } from 'expo-router';
import { CalendarCheck, Crown, Gift, Share2, Sparkles, Ticket, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, Field, ListRow, Screen, Section, StatusPill, T } from '@/components/ui';
import { messageOf } from '@/lib/core';
import { fmtDate } from '@/lib/dates';
import { shareText } from '@/lib/device';
import { forgetReferral, pendingReferral } from '@/lib/pending-referral';
import { cleanReferralCode, inviteMessage } from '@/lib/referral';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';
import type { Tier } from '@/lib/types';

const TIER_NAME: Record<Tier, string> = { member: 'Member', silver: 'Silver', gold: 'Gold' };

/** Drive Precise Car Club: points every visit, a code to share, and offers to spend them on. */
export default function Club() {
  const router = useRouter();
  const { colors } = useSettings();
  const { toast, confirm } = useFeedback();
  const { snapshot, run, syncError } = useData();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  // A friend's code from the invite link that opened the app, kept through sign-in.
  useEffect(() => {
    void pendingReferral().then((pending) => {
      if (pending) setCode((typed) => typed || pending);
    });
  }, []);

  if (!snapshot) {
    return (
      <Screen title="Car Club">
        <Empty icon={Crown} title="Loading your membership" body={syncError ?? undefined} />
      </Screen>
    );
  }

  const { club, business, account } = snapshot;
  const rules = business.club;

  const join = async () => {
    setBusy('join');
    try {
      await run({ action: 'club.join', referralCode: code.trim() ? cleanReferralCode(code) : null });
      await forgetReferral();
      toast('Welcome to the Car Club');
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(null);
    }
  };

  if (!club.member) {
    return (
      <Screen title="Car Club" subtitle="Free to join · leave any time">
        <Card tone="gold" style={{ gap: space.m }}>
          <Crown size={36} color={colors.onGold} />
          <T v="title" color="onGold">
            {business.tradingName} Car Club
          </T>
          <T color="onGold">Points every time we finish a visit, rewards to spend them on, and points for every friend you bring.</T>
        </Card>
        <Section title="What you get">
          <ListRow icon={Sparkles} title={`${rules.pointsPerVisit} points every visit`} sub="Added when the work is done" />
          <ListRow icon={Users} title={`${rules.referrerPoints} points per friend`} sub={`When their first visit is done — and they get ${rules.refereePoints}`} />
          <ListRow icon={Crown} title={`Silver at ${rules.silverAt}, Gold at ${rules.goldAt}`} sub="Lifetime points — spending them never drops your tier" />
          <ListRow icon={Gift} title="Members-only offers" sub="Swap points for money off and free checks" />
        </Section>
        {club.enabled ? (
          <Section>
            <Field
              label="Code from a friend (optional)"
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={16}
              help="Only works before your first visit with us."
            />
            <Button title="Join the Car Club — it’s free" icon={Crown} loading={busy === 'join'} onPress={join} />
          </Section>
        ) : (
          <Banner tone="info" title="The Car Club isn’t taking new members right now" body={`Ask ${business.mechanicName.split(' ')[0]} at your next visit.`} />
        )}
      </Screen>
    );
  }

  const target = club.nextTier ? (club.nextTier.tier === 'gold' ? rules.goldAt : rules.silverAt) : null;
  const progress = target ? Math.min(1, club.lifetime / target) : 1;

  const share = async () => {
    if (!club.referralCode) return;
    const msg = inviteMessage({ code: club.referralCode, from: account.name, websiteUrl: business.websiteUrl, refereePoints: rules.refereePoints });
    if (!(await shareText(msg, business.tradingName))) toast(`Your code is ${club.referralCode}`, 'info');
  };

  const redeem = async (offer: (typeof club.offers)[number]) => {
    const ok = await confirm({
      title: `Use ${offer.title}?`,
      body: offer.pointsCost ? `${offer.pointsCost} points come off your balance. You’ll get a code to quote when you book.` : 'You’ll get a code to quote when you book.',
      confirm: 'Yes, use it',
      cancel: 'Not now',
    });
    if (!ok) return;
    setBusy(offer.id);
    try {
      const res = await run<{ code?: string }>({ action: 'club.redeem', offerId: offer.id });
      toast(res.code ? `${offer.title} — your code is ${res.code}` : `${offer.title} claimed`);
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(null);
    }
  };

  const issued = club.redemptions.filter((r) => r.status === 'issued');

  return (
    <Screen title="Car Club" subtitle={account.name ? `${account.name}’s membership` : undefined}>
      <Card
        tone="gold"
        style={{ gap: space.s }}
        label={`${club.tierLabel}. ${club.balance} points to spend.${club.nextTier ? ` ${club.nextTier.pointsToGo} lifetime points to ${TIER_NAME[club.nextTier.tier]}.` : ' Top tier.'}`}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="heading" color="onGold">
            {club.tierLabel}
          </T>
          <Crown size={28} color={colors.onGold} />
        </View>
        <T v="hero" color="onGold">
          {club.balance.toLocaleString('en-GB')} pts
        </T>
        <View style={{ height: 10, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.18)', overflow: 'hidden' }}>
          <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: colors.onGold }} />
        </View>
        <T v="small" color="onGold" weight="600">
          {club.nextTier ? `${club.nextTier.pointsToGo} lifetime points to ${TIER_NAME[club.nextTier.tier]}` : 'You’re at the top tier'}
        </T>
      </Card>

      {issued.length ? (
        <Section title="Ready to use">
          {issued.map((r) => (
            <Card key={r.id} style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <Ticket size={22} color={colors.goldText} />
                <View style={{ flex: 1 }}>
                  <T weight="700">{r.offerTitle}</T>
                  <T v="small" color="muted">
                    Quote this code when you book · claimed {fmtDate(r.createdAt.slice(0, 10))}
                  </T>
                </View>
              </View>
              <T v="title" color="gold" style={{ letterSpacing: 3 }} label={`Code ${r.code.split('').join(' ')}`}>
                {r.code}
              </T>
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title="Offers">
        {club.offers.length === 0 ? (
          <T color="muted">No offers running right now — we’ll tell you when there are.</T>
        ) : (
          club.offers.map((o) => (
            <Card key={o.id} style={{ gap: space.s }}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
                <Gift size={22} color={colors.goldText} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="700">{o.title}</T>
                  <T v="small" color="muted">
                    {o.body}
                  </T>
                  <T v="small" color="gold" weight="700">
                    {[o.pointsCost ? `${o.pointsCost} points` : 'Free', o.minTier !== 'member' ? `${TIER_NAME[o.minTier]} and above` : null, o.endsOn ? `until ${fmtDate(o.endsOn)}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </T>
                  {o.terms ? (
                    <T v="tiny" color="muted">
                      {o.terms}
                    </T>
                  ) : null}
                </View>
              </View>
              {o.canRedeem ? (
                <Button title="Use this offer" compact loading={busy === o.id} onPress={() => redeem(o)} />
              ) : (
                <StatusPill status="unknown" text={o.reason ?? 'Not available yet'} />
              )}
            </Card>
          ))
        )}
      </Section>

      <Section title="Refer a friend">
        <Card style={{ gap: space.m }}>
          <T>
            When a friend’s first visit is done you get {rules.referrerPoints} points and they get {rules.refereePoints}.
          </T>
          {club.referralCode ? (
            <View
              accessible
              accessibilityLabel={`Your code: ${club.referralCode.split('').join(' ')}`}
              style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: colors.gold, borderRadius: radius.m, padding: space.m, alignItems: 'center' }}
            >
              <T v="title" color="gold" style={{ letterSpacing: 3 }}>
                {club.referralCode}
              </T>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button title="Share code" icon={Share2} onPress={share} style={{ flex: 1 }} />
            <Button title="Invite by name" variant="secondary" onPress={() => router.push('/refer')} style={{ flex: 1 }} />
          </View>
          <T v="small" color="muted">
            {club.referrals.joined === 0
              ? 'Nobody has joined with your code yet.'
              : `${club.referrals.joined} joined with your code · ${club.referrals.rewarded} rewarded`}
          </T>
        </Card>
      </Section>

      <Section title="Points history">
        {club.ledger.length === 0 ? (
          <T color="muted">Your points will show here after your first visit.</T>
        ) : (
          <Card style={{ paddingVertical: 0 }}>
            {club.ledger.slice(0, 20).map((l, i) => (
              <ListRow
                key={`${l.createdAt}-${i}`}
                icon={l.points >= 0 ? CalendarCheck : Gift}
                title={`${l.points > 0 ? '+' : ''}${l.points} · ${l.label}`}
                sub={[fmtDate(l.createdAt.slice(0, 10)), l.note].filter(Boolean).join(' · ')}
              />
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}
