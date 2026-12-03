import type { ExpoConfig } from 'expo/config';

/**
 * Drive Precise customer app — store config.
 *
 * Values that differ per environment come from env vars so nothing secret
 * or business-specific is hard-coded. See docs/LAUNCH.md for the full list.
 */
const DOMAIN = process.env.DP_DOMAIN ?? 'driveprecise.co.uk'; // the website you own — used for passkeys
const BUNDLE_ID = process.env.DP_BUNDLE_ID ?? 'uk.co.driveprecise.app';
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;

const config: ExpoConfig = {
  name: 'Drive Precise',
  slug: 'drive-precise',
  scheme: 'driveprecise',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#0E1116',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    associatedDomains: [`webcredentials:${DOMAIN}`, `applinks:${DOMAIN}`],
    infoPlist: {
      NSFaceIDUsageDescription:
        'Drive Precise uses Face ID to unlock the app and to confirm repair approvals.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#0E1116',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['USE_BIOMETRIC', 'POST_NOTIFICATIONS'],
    predictiveBackGestureEnabled: false,
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: DOMAIN, pathPrefix: '/app' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    favicon: './assets/favicon.png',
    output: 'single',
    bundler: 'metro',
  },
  plugins: [
    // DP_PREVIEW=1 bundles every screen into one file for the single-page web preview
    ['expo-router', process.env.DP_PREVIEW ? { asyncRoutes: { web: false } } : {}],
    'expo-secure-store',
    'expo-apple-authentication',
    'expo-web-browser',
    [
      'expo-local-authentication',
      { faceIDPermission: 'Drive Precise uses Face ID to unlock the app and confirm repair approvals.' },
    ],
    [
      'expo-notifications',
      { color: '#D4AF37', defaultChannel: 'reminders', enableBackgroundRemoteNotifications: false },
    ],
  ],
  extra: {
    domain: DOMAIN,
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined,
  },
};

export default config;
