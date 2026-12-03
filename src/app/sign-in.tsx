import * as AppleAuthentication from 'expo-apple-authentication';
import { Bell, CalendarCheck, Car, Fingerprint, Mail, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { Banner, Button, Field, Gap, Screen, T } from '@/components/ui';
import { AuthCancelled, useAuth } from '@/lib/auth';
import { BUSINESS } from '@/lib/catalogue';
import { useSettings } from '@/lib/settings';
import { radius, space } from '@/lib/theme';

export default function SignIn() {
  const auth = useAuth();
  const { colors, isDark } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const reviewer = auth.isReviewEmail(email);

  const run = (key: string, fn: () => Promise<void>) => async () => {
    setError(null);
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof AuthCancelled)) setError((e as Error).message || 'Something went wrong. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <Screen>
      <View style={{ paddingTop: space.xxl * 1.5, gap: space.s }}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${BUSINESS.name}. ${BUSINESS.tagline}.`}
          style={{ gap: space.s }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' }}>
              <Car size={26} color={colors.onGold} />
            </View>
            <T v="title" style={{ letterSpacing: 1 }}>
              DRIVE PRECISE
            </T>
          </View>
          <T v="hero">Stay ahead of car care.</T>
          <T color="muted">Your cars, MOT, tax, insurance and services in one place — and booked with us in a couple of taps.</T>
        </View>

        <View style={{ gap: space.s, marginTop: space.l }}>
          {[
            { icon: Bell, text: 'Reminders before anything is due' },
            { icon: CalendarCheck, text: 'Book or rebook in under a minute' },
            { icon: Sparkles, text: 'Car Club rewards and offers' },
          ].map(({ icon: Icon, text }) => (
            <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Icon size={20} color={colors.goldText} />
              <T>{text}</T>
            </View>
          ))}
        </View>

        <Gap h={space.xl} />

        {auth.mode === 'demo' ? (
          <>
            <Banner
              title="Preview mode"
              body="Sign-in switches on once the Drive Precise server is connected. Explore everything with a demo account now."
            />
            <Gap />
            <Button title="Explore the demo" onPress={run('demo', () => auth.signInDemo('Sam'))} loading={busy === 'demo'} />
            <Gap h={space.xl} />
            <T v="small" color="muted" align="center">
              Sign-in options in the live app
            </T>
            <Gap h={space.s} />
          </>
        ) : null}

        <View style={{ gap: space.m, opacity: auth.mode === 'demo' ? 0.55 : 1 }}>
          {Platform.OS === 'ios' && auth.canApple ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radius.m}
              style={{ height: 56 }}
              onPress={run('apple', auth.signInWithApple)}
            />
          ) : null}
          <Button title="Continue with Google" variant="secondary" onPress={run('google', auth.signInWithGoogle)} loading={busy === 'google'} />
          {auth.canPasskey ? (
            <Button
              title="Sign in with a passkey"
              icon={Fingerprint}
              variant="secondary"
              hint="Uses Face ID, fingerprint or your phone's screen lock"
              onPress={run('passkey', auth.signInWithPasskey)}
              loading={busy === 'passkey'}
            />
          ) : null}
          {!emailOpen ? (
            <Button title="Continue with email" icon={Mail} variant="ghost" onPress={() => setEmailOpen(true)} />
          ) : !codeSent ? (
            <View style={{ gap: space.m }}>
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                placeholder="you@example.com"
                help="We’ll email you a 6-digit code. No password needed."
              />
              {reviewer ? (
                <>
                  <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
                  <Button title="Sign in" disabled={!password} loading={busy === 'review'} onPress={run('review', () => auth.signInReviewer(email, password))} />
                </>
              ) : (
                <Button
                  title="Email me a code"
                  disabled={!validEmail}
                  loading={busy === 'email'}
                  onPress={run('email', async () => {
                    await auth.sendEmailCode(email);
                    setCodeSent(true);
                  })}
                />
              )}
            </View>
          ) : (
            <View style={{ gap: space.m }}>
              <Field
                label={`Code sent to ${email.trim()}`}
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                placeholder="123456"
                style={{ letterSpacing: 8, textAlign: 'center', fontSize: 26 }}
              />
              <Button title="Sign in" disabled={code.length !== 6} loading={busy === 'verify'} onPress={run('verify', () => auth.verifyEmailCode(email, code))} />
              <Button title="Use a different email" variant="ghost" onPress={() => { setCodeSent(false); setCode(''); }} />
            </View>
          )}
        </View>

        {error ? (
          <View accessibilityLiveRegion="assertive" style={{ marginTop: space.m }}>
            <Banner tone="warn" title="Couldn’t sign in" body={error} />
          </View>
        ) : null}

        <Gap h={space.xl} />
        <T v="tiny" color="muted" align="center">
          {BUSINESS.legalName} · Company no. {BUSINESS.companyNumber} · {BUSINESS.area}
        </T>
      </View>
    </Screen>
  );
}
