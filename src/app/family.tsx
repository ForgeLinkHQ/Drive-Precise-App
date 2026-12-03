/** Share one garage across a household: everyone sees the same cars and gets the same reminders. */
import { Share2, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Field, Screen, Section, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { shareText } from '@/lib/device';
import { remote } from '@/lib/remote';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

export default function Family() {
  const { mode } = useAuth();
  const { colors } = useSettings();
  const { toast } = useFeedback();
  const { refresh } = useData();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [join, setJoin] = useState('');

  const create = async () => {
    setBusy(true);
    try {
      const c = mode === 'live' ? await remote.createFamilyInvite() : 'FAM-DEMO42';
      setCode(c);
      if (c) {
        const ok = await shareText(`Join my garage on the Drive Precise app so we both get the car reminders. Code: ${c}`, 'Drive Precise');
        if (!ok) toast(`Your family code is ${c}`, 'info');
      }
    } catch {
      toast('Couldn’t make a code — check your connection', 'info');
    } finally {
      setBusy(false);
    }
  };

  const doJoin = async () => {
    setBusy(true);
    try {
      if (mode === 'live') {
        await remote.joinFamily(join.trim().toUpperCase());
        await refresh();
      }
      toast('You’ve joined the family garage');
      setJoin('');
    } catch {
      toast('That code didn’t work — it may have expired', 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title="Family garage" subtitle="Everyone sees the same cars and reminders">
      <Card style={{ gap: space.m }}>
        <Users size={32} color={colors.goldText} />
        <T>Invite your partner or family. They sign in on their own phone, and the cars, MOT dates, bookings and repair approvals are shared.</T>
        <Button title="Invite someone" icon={Share2} onPress={create} loading={busy && !join} />
        {code ? (
          <View
            accessible
            accessibilityLabel={`Family code ${code.split('').join(' ')}. Valid for 7 days.`}
            style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: colors.gold, borderRadius: radius.m, padding: space.m, alignItems: 'center' }}
          >
            <T v="title" color="gold" style={{ letterSpacing: 3 }}>
              {code}
            </T>
            <T v="small" color="muted">
              Valid for 7 days
            </T>
          </View>
        ) : null}
      </Card>

      <Section title="Got a code?">
        <Field label="Family code" value={join} onChangeText={setJoin} autoCapitalize="characters" placeholder="FAM-XXXXXX" />
        <Button title="Join family garage" variant="secondary" disabled={join.trim().length < 6} loading={busy && !!join} onPress={doJoin} />
      </Section>
      {mode === 'demo' ? (
        <Section>
          <Banner title="Demo mode" body="Family sharing works once the Drive Precise server is connected." />
        </Section>
      ) : null}
    </Screen>
  );
}
