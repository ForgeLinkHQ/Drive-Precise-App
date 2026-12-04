/**
 * Notifications. The Control Centre decides what is owed and when — MOT, tax,
 * insurance and service reminders, booking confirmations, "on my way", quotes
 * and reports — and sends them as push notifications to the tokens registered
 * here (and by email). One sender for the app and the website means a customer
 * is never reminded twice or by two different rules.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { CustomerAction } from './contract';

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
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Drive Precise',
    description: 'Reminders, bookings, quotes and reports',
    // eslint-disable-next-line import/namespace -- exported via `export *` from NotificationChannelManager.types
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export type PermissionResult = 'granted' | 'denied' | 'unsupported';

export async function permissionStatus(): Promise<PermissionResult> {
  if (!native) return 'unsupported';
  return (await Notifications.getPermissionsAsync()).granted ? 'granted' : 'denied';
}

export async function requestPermission(): Promise<PermissionResult> {
  if (!native) return 'unsupported';
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

/**
 * Hand this device's push token to the Control Centre. Needs a development or
 * store build (not Expo Go) and notification permission; quietly does nothing
 * without them, because email still reaches the customer.
 */
export async function registerPush(run: (action: CustomerAction) => Promise<unknown>): Promise<string | null> {
  if (!native || !Device.isDevice) return null;
  if (!(await Notifications.getPermissionsAsync()).granted) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  await ensureChannel();
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await run({ action: 'push.register', token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
  return token;
}

/** Stop pushes to this device (sign-out). */
export async function unregisterPush(run: (action: CustomerAction) => Promise<unknown>): Promise<void> {
  if (!native || !Device.isDevice) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await run({ action: 'push.unregister', token });
  } catch {
    // Signing out still signs out; the server also drops tokens Expo reports dead.
  }
}

/** Open the right screen when a notification is tapped. `path` is the website-style path the server sends. */
export function addTapListener(onPath: (path: string) => void): () => void {
  if (!native) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const path = response.notification.request.content.data?.path;
    if (typeof path === 'string') onPath(path);
  });
  return () => sub.remove();
}
