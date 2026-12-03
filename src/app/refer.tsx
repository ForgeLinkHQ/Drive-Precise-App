import { useRouter } from 'expo-router';
import { Gift, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Button, Card, Field, Screen, T } from '@/components/ui';
import { CLUB } from '@/lib/catalogue';
import { shareText } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

export default function Refer() {
  const router = useRouter();
  const { colors } = useSettings();
  const { toast } = useFeedback();
  const { club, joinClub, addReferral, profile } = useData();
  const [name, setName] = useState('');

  const send = async () => {
    if (!club.joined) joinClub();
    const code = club.referralCode || '(your code appears once you join)';
    const msg = `${name ? `Hi ${name.trim()} — ` : ''}I use Drive Precise to look after my car — they come to you and the app reminds you about MOT, tax and services. Use my code ${code} when you book${
      profile.name ? ` (from ${profile.name.split(' ')[0]})` : ''
    }.`;
    if (name.trim()) addReferral(name.trim());
    const shared = await shareText(msg, 'Drive Precise');
    if (!shared) toast(`Your code is ${club.referralCode}`, 'info');
    else toast(name ? `Invite sent to ${name}` : 'Invite shared');
    router.back();
  };

  return (
    <Screen back title="Refer a friend" subtitle={`Earn ${CLUB.pointsPerReferral} points when they book`} footer={<Button title="Share invite" icon={Share2} onPress={send} />}>
      <Card style={{ gap: space.m, alignItems: 'center' }}>
        <Gift size={40} color={colors.goldText} />
        <T align="center">Send your code by text, WhatsApp or email. When your friend books their first visit, you both get Car Club points.</T>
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
            Sharing will also join you to the free Car Club so your code works.
          </T>
        )}
      </Card>
      <View style={{ marginTop: space.l }}>
        <Field label="Friend’s first name (optional)" value={name} onChangeText={setName} autoCapitalize="words" help="So you can see when they’ve booked." />
      </View>
    </Screen>
  );
}
