import { useRouter } from 'expo-router';
import { Gift, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Button, Card, Field, Screen, T } from '@/components/ui';
import { messageOf } from '@/lib/core';
import { shareText } from '@/lib/device';
import { forgetReferral, pendingReferral } from '@/lib/pending-referral';
import { inviteMessage } from '@/lib/referral';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

/** Send a friend a personal invite with your code and a link that fills it in for them. */
export default function Refer() {
  const router = useRouter();
  const { colors } = useSettings();
  const { toast } = useFeedback();
  const { snapshot, run, refresh } = useData();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  if (!snapshot) return null;
  const { club, business, account } = snapshot;

  const send = async () => {
    setBusy(true);
    try {
      let code = club.referralCode;
      if (!club.member) {
        // A code only exists for members, so sharing joins the (free) club first.
        await run({ action: 'club.join', referralCode: await pendingReferral() });
        await forgetReferral();
        const fresh = await refresh();
        code = fresh?.club.referralCode ?? null;
      }
      if (!code) {
        toast('Your code isn’t ready yet — try again in a moment.', 'info');
        return;
      }
      const msg = inviteMessage({ friend: name, from: account.name, code, websiteUrl: business.websiteUrl, refereePoints: business.club.refereePoints });
      const shared = await shareText(msg, business.tradingName);
      toast(shared ? (name.trim() ? `Invite sent to ${name.trim()}` : 'Invite shared') : `Your code is ${code}`, shared ? 'ok' : 'info');
      if (shared) router.back();
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back
      title="Refer a friend"
      subtitle={`${business.club.referrerPoints} points for you when their first visit is done`}
      footer={<Button title="Share invite" icon={Share2} loading={busy} onPress={send} />}
    >
      <Card style={{ gap: space.m, alignItems: 'center' }}>
        <Gift size={40} color={colors.goldText} />
        <T align="center">
          Send your code by text, WhatsApp or email. The link opens the Drive Precise website with your code filled in, and they get {business.club.refereePoints} points after their first visit.
        </T>
        {club.referralCode ? (
          <View
            accessible
            accessibilityLabel={`Your code: ${club.referralCode.split('').join(' ')}`}
            style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: colors.gold, borderRadius: radius.m, paddingVertical: space.m, paddingHorizontal: space.xl }}
          >
            <T v="title" color="gold" style={{ letterSpacing: 3 }}>
              {club.referralCode}
            </T>
          </View>
        ) : (
          <T v="small" color="muted" align="center">
            Sharing also joins you to the free Car Club, so your code works.
          </T>
        )}
      </Card>
      <View style={{ marginTop: space.l }}>
        <Field label="Friend’s first name (optional)" value={name} onChangeText={setName} autoCapitalize="words" maxLength={40} help="It goes at the top of the message." />
      </View>
    </Screen>
  );
}
