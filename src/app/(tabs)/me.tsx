import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import {
  Bell,
  FileText,
  Fingerprint,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  Shield,
  Trash2,
  User,
  Users,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Button, Card, Chip, ChipRow, Field, ListRow, Screen, Section, Segmented, T, ToggleRow } from '@/components/ui';
import { setUnlocked } from '@/lib/applock';
import { AuthCancelled, useAuth } from '@/lib/auth';
import { BUSINESS } from '@/lib/catalogue';
import { biometricName, confirmIdentity, openUrl } from '@/lib/device';
import { requestPermission } from '@/lib/notifications';
import { remote } from '@/lib/remote';
import { useSettings, type Settings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { space } from '@/lib/theme';
import type { DueKind } from '@/lib/types';

const LEADS = [60, 30, 14, 7, 1, 0];

export default function Me() {
  const router = useRouter();
  const auth = useAuth();
  const { settings, update } = useSettings();
  const data = useData();
  const { toast, confirm } = useFeedback();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.profile);
  const [bio, setBio] = useState<string | null>(null);
  const r = settings.reminders;

  useEffect(() => {
    biometricName().then(setBio);
  }, []);

  const setReminders = (patch: Partial<Settings['reminders']>) => {
    const next = { ...r, ...patch };
    update({ reminders: next });
    remote.saveReminderPrefs(next).catch(() => {});
  };

  const toggleReminders = async (on: boolean) => {
    if (on) {
      const p = await requestPermission();
      if (p === 'denied') {
        toast('Notifications are off for Drive Precise in your phone’s Settings', 'info');
        return;
      }
    }
    setReminders({ enabled: on });
  };

  const toggleLead = (d: number) => {
    const has = r.leadDays.includes(d);
    const next = has ? r.leadDays.filter((x) => x !== d) : [...r.leadDays, d].sort((a, b) => b - a);
    if (next.length === 0) return toast('Keep at least one reminder', 'info');
    setReminders({ leadDays: next });
  };

  const toggleKind = (k: DueKind) => setReminders({ kinds: { ...r.kinds, [k]: !r.kinds[k] } });

  const deleteAccount = async () => {
    const ok = await confirm({
      title: 'Delete your account?',
      body: 'This removes your cars, reminders, bookings history and Car Club points from Drive Precise. Invoices we must keep by law are kept separately. This can’t be undone.',
      confirm: 'Delete my account',
      danger: true,
    });
    if (!ok) return;
    if (!(await confirmIdentity('Confirm account deletion'))) return;
    try {
      await remote.deleteAccount();
      await data.wipeLocal();
      await auth.signOut();
    } catch {
      toast('Couldn’t delete right now — check your connection and try again', 'info');
    }
  };

  const contact = [
    BUSINESS.phone && { icon: Phone, title: 'Call us', sub: BUSINESS.phone, url: `tel:${BUSINESS.phone.replace(/\s/g, '')}` },
    BUSINESS.whatsapp && { icon: MessageCircle, title: 'WhatsApp', sub: 'Usually reply the same day', url: `https://wa.me/${BUSINESS.whatsapp}` },
    BUSINESS.email && { icon: Mail, title: 'Email', sub: BUSINESS.email, url: `mailto:${BUSINESS.email}` },
  ].filter(Boolean) as { icon: typeof Phone; title: string; sub: string; url: string }[];

  return (
    <Screen title="Me" subtitle={data.profile.email ?? auth.user?.email}>
      <Card>
        {!editing ? (
          <ListRow
            icon={User}
            title={data.profile.name || 'Add your name'}
            sub={[data.profile.phone, data.profile.homeAddress].filter(Boolean).join(' · ') || 'Phone and address for visits'}
            onPress={() => {
              setDraft(data.profile);
              setEditing(true);
            }}
            label="Edit your details"
          />
        ) : (
          <View style={{ gap: space.m }}>
            <Field label="Name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} autoComplete="name" />
            <Field label="Mobile" value={draft.phone ?? ''} onChangeText={(phone) => setDraft({ ...draft, phone })} keyboardType="phone-pad" autoComplete="tel" />
            <Field
              label="Home address"
              value={draft.homeAddress ?? ''}
              onChangeText={(homeAddress) => setDraft({ ...draft, homeAddress })}
              autoComplete="street-address"
              help="Where we come to when you pick “Home”"
            />
            <Field label="Work address" value={draft.workAddress ?? ''} onChangeText={(workAddress) => setDraft({ ...draft, workAddress })} />
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
              <Button
                title="Save"
                onPress={() => {
                  data.updateProfile(draft);
                  setEditing(false);
                  toast('Details saved');
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        )}
      </Card>

      <Section title="Reminders">
        <Card>
          <ToggleRow label="Car care reminders" sub="MOT, tax, insurance and service" value={r.enabled} onChange={toggleReminders} />
        </Card>
        {r.enabled ? (
          <>
            <T v="small" weight="700" style={{ marginTop: space.s }}>
              Remind me
            </T>
            <ChipRow>
              {LEADS.map((d) => (
                <Chip
                  key={d}
                  label={d === 0 ? 'On the day' : d === 1 ? '1 day before' : d >= 30 ? `${d / 30 === 2 ? '2 months' : '1 month'} before` : `${d} days before`}
                  selected={r.leadDays.includes(d)}
                  onPress={() => toggleLead(d)}
                />
              ))}
            </ChipRow>
            <T v="small" weight="700" style={{ marginTop: space.s }}>
              At
            </T>
            <Segmented
              label="Reminder time"
              value={r.hour}
              onChange={(hour) => setReminders({ hour })}
              options={[
                { value: 8, label: '8am' },
                { value: 9, label: '9am' },
                { value: 12, label: 'Noon' },
                { value: 18, label: '6pm' },
              ]}
            />
            <Card>
              {(
                [
                  ['mot', 'MOT'],
                  ['tax', 'Tax'],
                  ['insurance', 'Insurance'],
                  ['service', 'Service'],
                  ['custom', 'My own reminders'],
                ] as [DueKind, string][]
              ).map(([k, label]) => (
                <ToggleRow key={k} label={label} value={r.kinds[k]} onChange={() => toggleKind(k)} />
              ))}
            </Card>
          </>
        ) : null}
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
          {auth.mode === 'live' && auth.canPasskey ? (
            <ListRow
              icon={KeyRound}
              title="Add a passkey"
              sub="Sign in next time with Face ID or fingerprint — no password"
              onPress={async () => {
                try {
                  await auth.registerPasskey();
                  toast('Passkey added');
                } catch (e) {
                  if (!(e instanceof AuthCancelled)) toast((e as Error).message, 'info');
                }
              }}
            />
          ) : null}
          <ListRow icon={Fingerprint} title="Repair approvals" sub={`Confirmed with ${bio ?? 'your phone lock'} so only you can approve work`} />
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

      <Section title="Family">
        <Card>
          <ListRow icon={Users} title="Share your garage" sub="Same cars and reminders for your household" onPress={() => router.push('/family')} />
        </Card>
      </Section>

      {contact.length ? (
        <Section title="Talk to Drive Precise">
          <Card>
            {contact.map((c) => (
              <ListRow key={c.title} icon={c.icon} title={c.title} sub={c.sub} onPress={() => openUrl(c.url)} />
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title="About">
        <Card>
          {BUSINESS.privacyUrl ? <ListRow icon={Shield} title="Privacy policy" onPress={() => openUrl(BUSINESS.privacyUrl)} /> : null}
          {BUSINESS.termsUrl ? <ListRow icon={FileText} title="Terms" onPress={() => openUrl(BUSINESS.termsUrl)} /> : null}
          <ListRow
            icon={Bell}
            title={`${BUSINESS.name} ${Constants.expoConfig?.version ?? ''}`}
            sub={`${BUSINESS.legalName} · Company no. ${BUSINESS.companyNumber}${auth.mode === 'demo' ? ' · Demo mode' : ''}`}
          />
        </Card>
      </Section>

      <Section>
        <Button
          title="Sign out"
          icon={LogOut}
          variant="secondary"
          onPress={async () => {
            if (await confirm({ title: 'Sign out?', body: 'Your reminders on this phone will stop until you sign back in.', confirm: 'Sign out' })) {
              await auth.signOut();
            }
          }}
        />
        <Button title="Delete my account" icon={Trash2} variant="danger" onPress={deleteAccount} />
      </Section>
    </Screen>
  );
}
