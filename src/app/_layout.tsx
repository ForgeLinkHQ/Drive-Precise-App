import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FeedbackProvider } from '@/components/feedback';
import { Button, T } from '@/components/ui';
import { setUnlocked, useUnlocked } from '@/lib/applock';
import { AuthProvider, useAuth } from '@/lib/auth';
import { biometricName, confirmIdentity } from '@/lib/device';
import { addTapListener, registerPush } from '@/lib/notifications';
import { routeForPath } from '@/lib/outbox';
import { SettingsProvider, useSettings } from '@/lib/settings';
import { DataProvider, useData } from '@/lib/store';
import { space } from '@/lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <AuthProvider>
          <DataProvider>
            <FeedbackProvider>
              <Shell />
            </FeedbackProvider>
          </DataProvider>
        </AuthProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

/** Re-lock after the app has been in the background this long. */
const LOCK_AFTER_MS = 60_000;

function Shell() {
  const { colors, isDark, settings, ready: settingsReady } = useSettings();
  const { user, loading } = useAuth();
  const data = useData();
  const router = useRouter();
  const unlocked = useUnlocked();
  const [bioName, setBioName] = useState<string | null>(null);
  const hiddenAt = useRef<number | null>(null);
  const locked = settings.appLock && !!user && Platform.OS !== 'web' && !unlocked;

  // App lock with Face ID / fingerprint: ask on open, and again after a while in the background
  useEffect(() => {
    biometricName().then(setBioName);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') hiddenAt.current = Date.now();
      if (s === 'active' && hiddenAt.current && Date.now() - hiddenAt.current > LOCK_AFTER_MS) setUnlocked(false);
    });
    return () => sub.remove();
  }, []);
  const unlock = useCallback(async () => {
    if (await confirmIdentity('Unlock Drive Precise')) setUnlocked(true);
  }, []);
  useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);

  // Register this phone for reminders and updates once signed in and loaded.
  const { run, snapshot } = data;
  const hasAccount = Boolean(snapshot);
  useEffect(() => {
    if (user && hasAccount) registerPush(run).catch(() => {});
    // Once per sign-in; `run` changes with every snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, hasAccount]);

  // Tapping a notification opens the right screen
  useEffect(() => addTapListener((path) => router.push(routeForPath(path) as never)), [router]);

  if (loading || !settingsReady) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.gold} size="large" accessibilityLabel="Loading" />
      </View>
    );
  }

  if (locked) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.l }}>
        <Lock size={48} color={colors.goldText} />
        <T v="title" align="center">
          Drive Precise is locked
        </T>
        <Button title={`Unlock with ${bioName ?? 'passcode'}`} onPress={unlock} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!!user} redirectTo="/sign-in">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="vehicle/[id]" />
          <Stack.Screen name="vehicle/add" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="reminder" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="booking/new" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="booking/[id]" />
          <Stack.Screen name="quote/[id]" />
          <Stack.Screen name="report/[id]" />
          <Stack.Screen name="refer" />
        </Stack.Protected>
        <Stack.Protected guard={!user} redirectTo="/">
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}
