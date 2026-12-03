/** Small wrappers around device features, each safe on web and in the preview. */
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { Linking, Platform, Share } from 'react-native';

export function tap(enabled: boolean, kind: 'light' | 'success' | 'warning' = 'light'): void {
  if (!enabled || Platform.OS === 'web') return;
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else
    Haptics.notificationAsync(
      kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});
}

export type BiometricKind = 'Face ID' | 'Touch ID' | 'fingerprint' | 'face unlock' | 'passcode' | null;

/** Which biometric this phone has, in words the customer recognises. */
export async function biometricName(): Promise<BiometricKind> {
  if (Platform.OS === 'web') return null;
  try {
    const [hw, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    if (!hw || !enrolled) return 'passcode';
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    if (Platform.OS === 'ios') return face ? 'Face ID' : 'Touch ID';
    return face ? 'face unlock' : 'fingerprint';
  } catch {
    return null;
  }
}

/**
 * Ask for Face ID / fingerprint (falls back to the phone passcode). Resolves true when it's them.
 * A phone with no screen lock at all has nothing to ask, so it resolves true rather than
 * locking the customer out of approving work or deleting their account.
 */
export async function confirmIdentity(reason: string): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return true;
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel' });
    return res.success;
  } catch {
    return false;
  }
}

/** Native share sheet. Returns false where sharing isn't available so the screen can show the text instead. */
export async function shareText(message: string, title?: string): Promise<boolean> {
  try {
    const res = await Share.share({ message, title });
    return res.action !== Share.dismissedAction || Platform.OS === 'ios';
  } catch {
    return false;
  }
}

export async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
