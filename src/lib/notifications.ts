/**
 * Reminders on the phone. The care engine (schedule.ts) decides *what* and *when*;
 * this file hands that plan to the OS as local notifications, so reminders fire even
 * offline. The server (supabase/functions/send-reminders) sends a daily push as a backup
 * and for changes made by the garage.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { todayISO } from './dates';
import { remote } from './remote';
import { planNotifications } from './schedule';
import type { Booking, ReminderPrefs, Vehicle } from './types';

const native = Platform.OS === 'ios' || Platform.OS === 'android';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Car care reminders',
    description: 'MOT, tax, insurance and service reminders',
    // eslint-disable-next-line import/namespace -- exported via `export *` from NotificationChannelManager.types
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export type PermissionResult = 'granted' | 'denied' | 'unsupported';

export async function requestPermission(): Promise<PermissionResult> {
  if (!native) return 'unsupported';
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

/** Replace every scheduled reminder with a fresh plan. Safe to call often. */
export async function syncReminders(vehicles: Vehicle[], prefs: ReminderPrefs, bookings: Booking[] = []): Promise<number> {
  if (!native) return 0;
  const perm = await Notifications.getPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!perm.granted || !prefs.enabled) return 0;
  const plan = planNotifications(vehicles, prefs, new Date(), todayISO(), bookings);
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: { url: p.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt, channelId: 'reminders' },
    });
  }
  return plan.length;
}

/** Clear every scheduled reminder (sign-out, account deletion). */
export async function clearReminders(): Promise<void> {
  if (!native) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Register for server push (needs a development or store build, not Expo Go). */
export async function registerPushToken(): Promise<void> {
  if (!native || !Device.isDevice) return;
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    await remote.savePushToken(token.data, Platform.OS);
  } catch {
    // push is a backup channel — local reminders still work
  }
}

/** Open the right screen when a reminder is tapped. */
export function addTapListener(onUrl: (url: string) => void): () => void {
  if (!native) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = r.notification.request.content.data?.url;
    if (typeof url === 'string') onUrl(url);
  });
  return () => sub.remove();
}
