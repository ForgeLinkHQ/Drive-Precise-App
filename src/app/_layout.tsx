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
import { addTapListener, clearReminders, registerPushToken, syncReminders } from '@/lib/notifications';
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
  const { user, loading, mode } = useAuth();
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

  // Keep phone reminders in step with the cars and preferences
  useEffect(() => {
    if (!user) {
      clearReminders().catch(() => {});
      return;
    }
    if (!data.ready) return;
    syncReminders(data.vehicles, settings.reminders, data.bookings).catch(() => {});
  }, [user, data.ready, data.vehicles, data.bookings, settings.reminders]);
  useEffect(() => {
    if (user && mode === 'live') registerPushToken();
  }, [user, mode]);

  // Tapping a reminder opens the right screen
  useEffect(() => addTapListener((url) => router.push(url as never)), [router]);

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
          <Stack.Screen name="repairs/[id]" />
          <Stack.Screen name="refer" />
          <Stack.Screen name="family" />
        </Stack.Protected>
        <Stack.Protected guard={!user} redirectTo="/">
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}
