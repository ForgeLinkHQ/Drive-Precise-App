import Constants from 'expo-constants';
import { Bell, FileText, Fingerprint, Globe, KeyRound, LogOut, Mail, MessageCircle, Phone, Shield, Trash2, User } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Chip, ChipRow, Field, ListRow, Screen, Section, Segmented, T, ToggleRow } from '@/components/ui';
import { setUnlocked } from '@/lib/applock';
import { AuthCancelled, useAuth } from '@/lib/auth';
import { messageOf } from '@/lib/core';
import { biometricName, confirmIdentity, openUrl } from '@/lib/device';
import { permissionStatus, registerPush, requestPermission, unregisterPush, type PermissionResult } from '@/lib/notifications';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { CustomerPreferences } from '@/lib/types';

/** Reminder lead times the Control Centre accepts (one to four of them, 0–90 days). */
const LEADS = [60, 30, 14, 7, 1, 0];
const leadLabel = (d: number) => (d === 0 ? 'On the day' : d === 1 ? '1 day before' : d === 60 ? '2 months before' : d === 30 ? '1 month before' : `${d} days before`);

export default function Me() {
  const auth = useAuth();
  const { settings, update } = useSettings();
  const { snapshot, run, wipeLocal, syncError } = useData();
  const { toast, confirm } = useFeedback();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: '', phone: '', address: '', postcode: '' });
  const [bio, setBio] = useState<string | null>(null);
  const [permission, setPermission] = useState<PermissionResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void biometricName().then(setBio);
    void permissionStatus().then(setPermission);
  }, []);

  if (!snapshot) {
    return (
      <Screen title="Me" subtitle={auth.user?.email ?? undefined}>
        {syncError ? <Banner tone="warn" title="Couldn’t load your account" body={syncError} /> : null}
        <Button title="Sign out" icon={LogOut} variant="secondary" onPress={() => void auth.signOut()} />
      </Screen>
    );
  }

  const { account, business, preferences } = snapshot;

  const attempt = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(messageOf(e), 'info');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const setPrefs = (patch: Partial<CustomerPreferences>, done?: string) => attempt('prefs', () => run({ action: 'preferences.update', patch }), done);

  const togglePush = async (on: boolean) => {
    if (on) {
      const p = await requestPermission();
      setPermission(p);
      if (p === 'denied') {
        toast('Notifications are off for Drive Precise in your phone’s Settings', 'info');
        return;
      }
      await registerPush(run).catch(() => null);
    }
    await setPrefs({ pushEnabled: on }, on ? 'Notifications on' : 'Notifications off');
  };

  const toggleLead = (d: number) => {
    const has = preferences.reminderLeadDays.includes(d);
    const next = has ? preferences.reminderLeadDays.filter((x) => x !== d) : [...preferences.reminderLeadDays, d];
    if (next.length === 0) return toast('Keep at least one reminder', 'info');
    if (next.length > 4) return toast('Pick up to four reminder times', 'info');
    void setPrefs({ reminderLeadDays: next });
  };

  const saveProfile = async () => {
    const ok = await attempt(
      'profile',
      () => run({ action: 'profile.update', name: draft.name.trim(), phone: draft.phone.trim() || null, address: draft.address.trim() || null, postcode: draft.postcode.trim() || null }),
      'Details saved',
    );
    if (ok) setEditing(false);
  };

  const signOut = async () => {
    if (!(await confirm({ title: 'Sign out?', body: 'Notifications to this phone stop until you sign back in.', confirm: 'Sign out' }))) return;
    await unregisterPush(run);
    await wipeLocal();
    await auth.signOut();
  };

  const deleteAccount = async () => {
    const ok = await confirm({
      title: 'Delete your account?',
      body: 'Your sign-in, cars, reminders, preferences and Car Club points are removed. Records of work we did and invoices are kept for our accounts, as the privacy policy explains. This can’t be undone.',
      confirm: 'Delete my account',
      danger: true,
    });
    if (!ok) return;
    if (!(await confirmIdentity('Confirm account deletion'))) return;
    const done = await attempt('delete', () => run({ action: 'account.delete' }));
    if (!done) return;
    await wipeLocal();
    await auth.signOut();
  };

  const site = business.websiteUrl.replace(/\/$/, '');
  const firstName = business.mechanicName.split(' ')[0];

  return (
    <Screen title="Me" subtitle={account.email ?? auth.user?.email ?? undefined}>
      <Card>
        {!editing ? (
          <ListRow
            icon={User}
            title={account.name || 'Add your name'}
            sub={[account.phone, [account.address, account.postcode].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || 'Phone and address for visits'}
            onPress={() => {
              setDraft({ name: account.name, phone: account.phone ?? '', address: account.address ?? '', postcode: account.postcode ?? '' });
              setEditing(true);
            }}
            label="Edit your details"
          />
        ) : (
          <View style={{ gap: space.m }}>
            <Field label="Name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} autoComplete="name" maxLength={80} />
            <Field label="Mobile" value={draft.phone} onChangeText={(phone) => setDraft({ ...draft, phone })} keyboardType="phone-pad" autoComplete="tel" maxLength={20} />
            <Field
              label="Home address"
              value={draft.address}
              onChangeText={(address) => setDraft({ ...draft, address })}
              autoComplete="street-address"
              help="Where we come to unless you say otherwise"
              maxLength={200}
            />
            <Field label="Postcode" value={draft.postcode} onChangeText={(postcode) => setDraft({ ...draft, postcode: postcode.toUpperCase() })} autoCapitalize="characters" autoComplete="postal-code" maxLength={10} />
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
              <Button title="Save" loading={busy === 'profile'} disabled={!draft.name.trim()} onPress={saveProfile} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </Card>

      <Section title="Reminders and updates">
        <Card>
          {Platform.OS !== 'web' ? (
            <ToggleRow
              label="Notifications on this phone"
              sub={permission === 'denied' && preferences.pushEnabled ? 'Allowed here, but off in your phone’s Settings' : 'Reminders, bookings, quotes and reports'}
              value={preferences.pushEnabled && permission === 'granted'}
              onChange={togglePush}
            />
          ) : null}
          <ToggleRow label="Email" sub={account.email ? `To ${account.email}` : 'Reminders and updates by email'} value={preferences.emailEnabled} onChange={(emailEnabled) => void setPrefs({ emailEnabled })} />
          <ToggleRow
            label="Offers and news"
            sub="Car Club offers and seasonal checks — nothing else, and never shared"
            value={preferences.marketingOptIn}
            onChange={(marketingOptIn) => void setPrefs({ marketingOptIn })}
          />
        </Card>
        <T v="small" weight="700" style={{ marginTop: space.s }}>
          Remind me about MOT, tax, insurance and servicing
        </T>
        <ChipRow>
          {LEADS.map((d) => (
            <Chip key={d} label={leadLabel(d)} selected={preferences.reminderLeadDays.includes(d)} onPress={() => toggleLead(d)} />
          ))}
        </ChipRow>
        <T v="small" color="muted">
          The same reminders reach you here and on the website — you’ll never get two.
        </T>
      </Section>

      <Section title="Sign-in and security">
        <Card>
          {Platform.OS !== 'web' ? (
            <ToggleRow
              label={`Lock with ${bio ?? 'Face ID or fingerprint'}`}
              sub="Asks when you open the app"
              value={settings.appLock}
              onChange={async (on) => {
                if (on && !(await confirmIdentity('Turn on app lock'))) return;
                setUnlocked(true); // they've just proved it's them
                update({ appLock: on });
              }}
            />
          ) : null}
          {auth.canPasskey ? (
            <ListRow
              icon={KeyRound}
              title="Add a passkey"
              sub="Sign in next time with Face ID or fingerprint — no code to type"
              onPress={async () => {
                try {
                  await auth.registerPasskey();
                  toast('Passkey added');
                } catch (e) {
                  if (!(e instanceof AuthCancelled)) toast(messageOf(e), 'info');
                }
              }}
            />
          ) : null}
          <ListRow icon={Fingerprint} title="Approving quotes" sub={`Confirmed with ${bio ?? 'your phone lock'}, so only you can approve work`} />
        </Card>
      </Section>

      <Section title="Accessibility and display">
        <T v="small" weight="700">
          Text size
        </T>
        <Segmented
          label="Text size"
          value={settings.textSize}
          onChange={(textSize) => update({ textSize })}
          options={[
            { value: 1, label: 'Standard' },
            { value: 1.15, label: 'Large' },
            { value: 1.3, label: 'Largest' },
          ]}
        />
        <T v="small" color="muted">
          Works on top of your phone’s own text size.
        </T>
        <T v="small" weight="700" style={{ marginTop: space.s }}>
          Appearance
        </T>
        <Segmented
          label="Appearance"
          value={settings.appearance}
          onChange={(appearance) => update({ appearance })}
          options={[
            { value: 'system', label: 'Auto' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <Card>
          <ToggleRow label="High contrast" sub="Black, white and yellow with stronger outlines" value={settings.highContrast} onChange={(highContrast) => update({ highContrast })} />
          <ToggleRow
            label="Reduce motion"
            sub={settings.reduceMotion === 'system' ? 'Following your phone setting' : undefined}
            value={settings.reduceMotion === 'on'}
            onChange={(on) => update({ reduceMotion: on ? 'on' : 'off' })}
          />
          <ToggleRow label="Vibration on tap" value={settings.haptics} onChange={(haptics) => update({ haptics })} />
        </Card>
      </Section>

      <Section title={`Talk to ${firstName}`}>
        <Card>
          <ListRow icon={Phone} title="Call" sub={business.phoneDisplay} onPress={() => openUrl(`tel:${business.phoneE164}`)} />
          <ListRow icon={MessageCircle} title="WhatsApp" sub="Usually a reply the same day" onPress={() => openUrl(`https://wa.me/${business.phoneE164.replace(/\D/g, '')}`)} />
          <ListRow icon={Mail} title="Email" sub={business.contactEmail} onPress={() => openUrl(`mailto:${business.contactEmail}`)} />
          <ListRow icon={Globe} title="Website" sub={site.replace(/^https?:\/\//, '')} onPress={() => openUrl(`${site}/account`)} />
        </Card>
      </Section>

      <Section title="About">
        <Card>
          <ListRow icon={Shield} title="Privacy policy" onPress={() => openUrl(`${site}/legal/privacy`)} />
          <ListRow icon={FileText} title="Terms" onPress={() => openUrl(`${site}/legal/terms`)} />
          <ListRow
            icon={Bell}
            title={`${business.tradingName} ${Constants.expoConfig?.version ?? ''}`.trim()}
            sub={[business.legalName, business.companyNumber ? `Company no. ${business.companyNumber}` : null, business.descriptor].filter(Boolean).join(' · ')}
          />
        </Card>
      </Section>

      <Section>
        <Button title="Sign out" icon={LogOut} variant="secondary" onPress={signOut} />
        <Button title="Delete my account" icon={Trash2} variant="danger" loading={busy === 'delete'} onPress={deleteAccount} />
      </Section>
    </Screen>
  );
}
