/**
 * Sign-in: Apple, Google, passkey (Face ID / fingerprint) and a 6-digit email code.
 * All go through Supabase Auth. Without a backend configured the app offers a demo account.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as Passkeys from 'react-native-passkeys';

import { setUnlocked } from './applock';
import { loadJSON, removeKey, saveJSON } from './storage';
import { backendConfigured, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type AuthUser = { id: string; name?: string; email?: string };

type Ctx = {
  mode: 'demo' | 'live';
  user: AuthUser | null;
  loading: boolean;
  canApple: boolean;
  canPasskey: boolean;
  signInDemo: (name?: string) => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithPasskey: () => Promise<void>;
  registerPasskey: () => Promise<void>;
  sendEmailCode: (email: string) => Promise<void>;
  /** Only for the App Store / Play reviewer account (EXPO_PUBLIC_REVIEW_EMAIL). */
  isReviewEmail: (email: string) => boolean;
  signInReviewer: (email: string, password: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export class AuthCancelled extends Error {}

const AuthContext = createContext<Ctx | null>(null);
const DEMO_KEY = 'dp.demoUser';

function needBackend(): never {
  throw new Error('Sign-in needs the Drive Precise server. Use “Explore the demo” for now.');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: Ctx['mode'] = backendConfigured ? 'live' : 'demo';
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [canApple, setCanApple] = useState(false);

  useEffect(() => {
    AppleAuthentication.isAvailableAsync()
      .then((ok) => setCanApple(ok && Platform.OS === 'ios'))
      .catch(() => setCanApple(false));

    if (!supabase) {
      loadJSON<{ user: AuthUser | null }>(DEMO_KEY, { user: null }).then((s) => {
        setUser(s.user);
        setLoading(false);
      });
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? undefined, name: (u.user_metadata?.full_name as string) ?? undefined } : null);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? undefined, name: (u.user_metadata?.full_name as string) ?? undefined } : null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<Ctx>(() => {
    const canPasskey = (() => {
      try {
        return Passkeys.isSupported();
      } catch {
        return false;
      }
    })();

    return {
      mode,
      user,
      loading,
      canApple,
      canPasskey,

      async signInDemo(name = 'Sam') {
        const u = { id: 'demo', name, email: 'sam@example.com' };
        await saveJSON(DEMO_KEY, { user: u });
        setUser(u);
      },

      async signInWithApple() {
        if (!supabase) needBackend();
        const rawNonce = Crypto.randomUUID();
        const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
        let cred: AppleAuthentication.AppleAuthenticationCredential;
        try {
          cred = await AppleAuthentication.signInAsync({
            requestedScopes: [
              AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
              AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
            nonce: hashedNonce,
          });
        } catch (e) {
          if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new AuthCancelled();
          throw e;
        }
        if (!cred.identityToken) throw new Error('Apple didn’t return a sign-in token. Try again.');
        const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
        if (error) throw error;
        // Apple only shares the name on the very first sign-in — keep it.
        const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ');
        if (name) await supabase.auth.updateUser({ data: { full_name: name } });
      },

      async signInWithGoogle() {
        if (!supabase) needBackend();
        const redirectTo = Linking.createURL('auth/callback');
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error || !data.url) throw error ?? new Error('Couldn’t start Google sign-in.');
        const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (res.type !== 'success') throw new AuthCancelled();
        const code = Linking.parse(res.url).queryParams?.code;
        if (typeof code !== 'string') throw new Error('Google sign-in didn’t finish. Try again.');
        const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exErr) throw exErr;
      },

      async signInWithPasskey() {
        if (!supabase) needBackend();
        const { data: start, error } = await supabase.auth.passkey.startAuthentication();
        if (error || !start) throw error ?? new Error('Couldn’t start passkey sign-in.');
        const credential = await Passkeys.get(start.options as unknown as Parameters<typeof Passkeys.get>[0]);
        if (!credential) throw new AuthCancelled();
        const { error: vErr } = await supabase.auth.passkey.verifyAuthentication({
          challengeId: start.challenge_id,
          credential: credential as never,
        });
        if (vErr) throw new Error('That passkey isn’t linked to an account yet. Sign in another way, then add a passkey in Me.');
      },

      async registerPasskey() {
        if (!supabase) needBackend();
        const { data: start, error } = await supabase.auth.passkey.startRegistration();
        if (error || !start) throw error ?? new Error('Couldn’t start passkey set-up.');
        const credential = await Passkeys.create(start.options as unknown as Parameters<typeof Passkeys.create>[0]);
        if (!credential) throw new AuthCancelled();
        const { error: vErr } = await supabase.auth.passkey.verifyRegistration({
          challengeId: start.challenge_id,
          credential: credential as never,
        });
        if (vErr) throw vErr;
      },

      async sendEmailCode(email) {
        if (!supabase) needBackend();
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
        if (error) throw error;
      },

      isReviewEmail(email) {
        const review = process.env.EXPO_PUBLIC_REVIEW_EMAIL;
        return !!review && email.trim().toLowerCase() === review.toLowerCase();
      },

      async signInReviewer(email, password) {
        if (!supabase) needBackend();
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw new Error('That password didn’t work.');
      },

      async verifyEmailCode(email, code) {
        if (!supabase) needBackend();
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
        if (error) throw new Error('That code didn’t work. Check the latest email and try again.');
      },

      async signOut() {
        if (supabase) await supabase.auth.signOut();
        await removeKey(DEMO_KEY);
        setUnlocked(false);
        setUser(null);
      },
    };
  }, [mode, user, loading, canApple]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
