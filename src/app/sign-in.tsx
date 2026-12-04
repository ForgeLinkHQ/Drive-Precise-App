import * as AppleAuthentication from 'expo-apple-authentication';
import { Bell, CalendarCheck, Car, Fingerprint, Mail, Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { Banner, Button, Field, Gap, Screen, T } from '@/components/ui';
import { AuthCancelled, useAuth } from '@/lib/auth';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space } from '@/lib/theme';

export default function SignIn() {
  const auth = useAuth();
  const { colors, isDark } = useSettings();
  const { publicData, loadPublic } = useData();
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
  const business = publicData?.business ?? null;

  // The business details and coverage come from the Control Centre, so they are never out of date in the app.
  useEffect(() => {
    if (auth.configured) void loadPublic();
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.configured]);

  return (
    <Screen>
      <View style={{ paddingTop: space.xxl * 1.5, gap: space.s }}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`Drive Precise. ${business?.descriptor ?? 'Mobile car servicing and repairs'}.`}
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

        {!auth.configured ? (
          <Banner
            tone="warn"
            title="This build can’t sign in"
            body="It was made without the Drive Precise server’s address. Install the app from the App Store or Google Play, or use your account on the website."
          />
        ) : null}

        <View style={{ gap: space.m, display: auth.configured ? 'flex' : 'none' }}>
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
              {/* A code expires, or never arrives: send another without retyping the address. */}
              <Button
                title="Send a new code"
                variant="ghost"
                loading={busy === 'email'}
                onPress={run('email', async () => {
                  await auth.sendEmailCode(email);
                  setCode('');
                })}
              />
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
        <T v="small" color="muted" align="center">
          The same account works on the Drive Precise website. Already booked with us? Sign in with the email we have for you and your cars will be here.
        </T>
        {business ? (
          <T v="tiny" color="muted" align="center" style={{ marginTop: space.s }}>
            {[business.legalName, business.companyNumber ? `Company no. ${business.companyNumber}` : null, business.descriptor].filter(Boolean).join(' · ')}
          </T>
        ) : null}
      </View>
    </Screen>
  );
}
