import type { ExpoConfig } from 'expo/config';

/**
 * Drive Precise customer app — store config.
 *
 * Values that differ per environment come from env vars so nothing secret
 * or business-specific is hard-coded. See docs/LAUNCH.md for the full list.
 */
// The website. Its /.well-known files (served by drive-precise-website) tie this app to it for
// passkeys and for opening emailed /account links in the app. Both the bare domain and www are listed
// because a link can arrive on either.
const DOMAIN = process.env.DP_DOMAIN ?? 'driveprecise.co.uk';
const HOSTS = [DOMAIN, `www.${DOMAIN}`];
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
    associatedDomains: HOSTS.flatMap((host) => [`webcredentials:${host}`, `applinks:${host}`]),
    infoPlist: {
      NSFaceIDUsageDescription:
        'Drive Precise uses Face ID to unlock the app and to confirm when you approve a quote.',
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
        data: HOSTS.map((host) => ({ scheme: 'https', host, pathPrefix: '/account' })),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    favicon: './assets/favicon.png',
    output: 'single',
    bundler: 'metro',
  },
  // The website serves the web build under /app (DP_WEB_BASE_URL=/app when it is exported for it).
  // Phone builds ignore this.
  experiments: process.env.DP_WEB_BASE_URL ? { baseUrl: process.env.DP_WEB_BASE_URL } : undefined,
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-apple-authentication',
    'expo-web-browser',
    [
      'expo-local-authentication',
      { faceIDPermission: 'Drive Precise uses Face ID to unlock the app and to confirm when you approve a quote.' },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: 'Mechanic mode takes photos of what the service sheet records, for the customer’s report.',
        photosPermission: 'Mechanic mode adds photos you already took to the service sheet.',
        microphonePermission: false,
      },
    ],
    [
      'expo-notifications',
      { color: '#D4AF37', defaultChannel: 'default', enableBackgroundRemoteNotifications: false },
    ],
  ],
  extra: {
    domain: DOMAIN,
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined,
  },
};

export default config;
