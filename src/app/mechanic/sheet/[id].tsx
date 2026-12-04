import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, CheckCheck, FileText, Send, TriangleAlert } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, TextInput, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Chip, ChipRow, Empty, Field, Screen, Section, T } from '@/components/ui';
import { CoreError, messageOf } from '@/lib/core';
import { supabase } from '@/lib/supabase';
import { RESULT_LABEL, SCALE_RESULTS, fetchSheet, type ItemResult, type SheetData, type SheetItem } from '@/lib/staff';
import { useSettings } from '@/lib/settings';
import { useStaff } from '@/lib/staff-store';
import { space } from '@/lib/theme';

/**
 * The service sheet, inspection or health check, filled in at the car.
 *
 * One tap per item; readings where the item measures something; a note or a
 * photo where it matters. "Mark the rest" fills every tick nobody touched with
 * the good result. Completing it works out what was found; sending it gives
 * the customer the report; the findings become an itemised quote in one tap.
 */
export default function MechanicSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useSettings();
  const { toast, confirm } = useFeedback();
  const { act } = useStaff();
  const [data, setData] = useState<SheetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(
    () =>
      fetchSheet(String(id)).then(
        (next) => {
          setData(next);
          setError(null);
        },
        (e) => setError(messageOf(e)),
      ),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => {
    const by = new Map<string, SheetItem[]>();
    for (const item of data?.items ?? []) by.set(item.section, [...(by.get(item.section) ?? []), item]);
    return [...by.entries()];
  }, [data]);

  if (error && !data) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Sheet not available" body={error} action={<Button title="Try again" variant="ghost" onPress={() => void load()} />} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen back title="Sheet">
        <T color="muted">Loading the sheet…</T>
      </Screen>
    );
  }

  const { sheet } = data;
  const editable = sheet.status !== 'sent';
  const good: ItemResult = sheet.scale === 'condition' ? 'good' : 'ok';

  /** Change one item on screen at once, then save it; a failed save puts it back. */
  const save = async (item: SheetItem, patch: Partial<Pick<SheetItem, 'result' | 'reading' | 'note'>>) => {
    const next = { ...item, ...patch };
    setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === item.id ? next : i)) } : d));
    try {
      await act({ action: 'sheet.item', itemId: item.id, result: next.result, reading: next.reading, note: next.note });
    } catch (e) {
      setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === item.id ? item : i)) } : d));
      toast(messageOf(e), 'info');
    }
  };

  const step = async (name: string, action: Record<string, unknown>, done?: string) => {
    if (busy) return null;
    setBusy(name);
    try {
      const result = await act(action);
      await load();
      if (done) toast(done, 'ok');
      return result;
    } catch (e) {
      toast(messageOf(e), 'info');
      if (e instanceof CoreError && e.code === 'incomplete') await load();
      return null;
    } finally {
      setBusy(null);
    }
  };

  const photo = async (item: SheetItem | null) => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    const picked = permission.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.6, mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ['images'] });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const contentType = asset.mimeType ?? 'image/jpeg';
    setBusy('photo');
    try {
      const { target } = await act<{ target: { path: string; token: string } }>({ action: 'sheet.photoTarget', id: sheet.id, itemId: item?.id ?? null, contentType });
      const bytes = await (await fetch(asset.uri)).arrayBuffer();
      const upload = await supabase!.storage.from('checklist-photos').uploadToSignedUrl(target.path, target.token, bytes, { contentType });
      if (upload.error) throw upload.error;
      await act({ action: 'sheet.photo', id: sheet.id, itemId: item?.id ?? null, path: target.path, caption: item?.label ?? null, contentType });
      await load();
      toast('Photo added', 'ok');
    } catch (e) {
      toast(messageOf(e), 'info');
    } finally {
      setBusy(null);
    }
  };

  const findingKeys = data.proposals.flatMap((p) => p.findingKeys);

  return (
    <Screen
      back
      title={sheet.title}
      subtitle={[sheet.vehicle?.registration, sheet.customer?.name].filter(Boolean).join(' · ') || undefined}
      footer={
        sheet.status === 'in_progress' ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button title={`Mark the rest ${RESULT_LABEL[good]}`} variant="secondary" icon={CheckCheck} loading={busy === 'rest'} disabled={!data.gaps.length} onPress={() => step('rest', { action: 'sheet.markRest', id: sheet.id })} style={{ flex: 1 }} />
            <Button title="Complete" loading={busy === 'complete'} disabled={data.gaps.length > 0} onPress={() => step('complete', { action: 'sheet.complete', id: sheet.id }, 'Sheet completed')} style={{ flex: 1 }} />
          </View>
        ) : sheet.status === 'completed' ? (
          <Button
            title="Send the report to the customer"
            icon={Send}
            loading={busy === 'send'}
            onPress={async () => {
              if (await confirm({ title: 'Send the report?', body: 'The customer gets it by notification, text or email, with a link to read it. It can’t be changed afterwards.', confirm: 'Send it', cancel: 'Not yet' })) {
                await step('send', { action: 'sheet.send', id: sheet.id }, 'Report sent');
              }
            }}
          />
        ) : null
      }
    >
      {sheet.status === 'in_progress' ? (
        <T v="small" color="muted">
          {data.gaps.length ? `${data.gaps.length} to go` : 'Every item recorded — complete the sheet.'}
        </T>
      ) : (
        <Banner tone="ok" title={sheet.status === 'sent' ? 'Sent to the customer' : 'Completed'} body={sheet.score !== null ? `Condition score ${sheet.score}/100` : undefined} />
      )}

      {editable ? (
        <Section title="The car">
          <Field
            label="Mileage"
            defaultValue={sheet.mileage?.toString() ?? ''}
            keyboardType="number-pad"
            onEndEditing={(e) => void act({ action: 'sheet.details', id: sheet.id, mileage: e.nativeEvent.text.replace(/\D/g, ''), summary: sheet.summary }).catch((err) => toast(messageOf(err), 'info'))}
          />
        </Section>
      ) : null}

      {sections.map(([section, items]) => (
        <Section key={section} title={section}>
          {items.map((item) => (
            <View key={item.id} style={{ paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 6 }}>
              <T weight="700">{item.label}</T>
              {item.itemType === 'measure' ? (
                <TextInput
                  accessibilityLabel={`${item.label} reading`}
                  defaultValue={item.reading?.toString() ?? ''}
                  editable={editable}
                  keyboardType="decimal-pad"
                  placeholder={item.unit ? `Reading (${item.unit})` : 'Reading'}
                  placeholderTextColor={colors.muted}
                  onEndEditing={(e) => {
                    const text = e.nativeEvent.text.trim();
                    const reading = text === '' ? null : Number(text);
                    if (reading !== item.reading && (reading === null || Number.isFinite(reading))) void save(item, { reading, result: item.result ?? (reading === null ? null : good) });
                  }}
                  style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: space.s, color: colors.text, minHeight: 44 }}
                />
              ) : null}
              <ChipRow>
                {SCALE_RESULTS[sheet.scale].map((result) => (
                  <Chip key={result} label={RESULT_LABEL[result]} selected={item.result === result} onPress={() => editable && save(item, { result: item.result === result ? null : result })} />
                ))}
              </ChipRow>
              {editable ? (
                <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
                  <TextInput
                    accessibilityLabel={`${item.label} note`}
                    defaultValue={item.note ?? ''}
                    placeholder="Note (optional)"
                    placeholderTextColor={colors.muted}
                    onChangeText={(t) => setNotes((n) => ({ ...n, [item.id]: t }))}
                    onEndEditing={() => notes[item.id] !== undefined && notes[item.id] !== (item.note ?? '') && void save(item, { note: notes[item.id] || null })}
                    style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: space.s, color: colors.text, minHeight: 44 }}
                  />
                  <Button title="Photo" icon={Camera} compact variant="secondary" loading={busy === 'photo'} onPress={() => photo(item)} />
                </View>
              ) : (
                item.note ? <T v="small" color="muted">{item.note}</T> : null
              )}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {data.photos.filter((p) => p.entityId === item.id).map((p) => (
                  <Image key={p.id} source={{ uri: p.url }} accessibilityLabel={p.caption ?? item.label} style={{ width: 64, height: 64, borderRadius: 8 }} />
                ))}
              </View>
            </View>
          ))}
        </Section>
      ))}

      {sheet.status !== 'in_progress' && data.findings.length ? (
        <Section title="What you found">
          {data.findings.map((f) => (
            <Banner key={f.key} tone={f.severity === 'urgent' ? 'warn' : 'info'} title={f.label} body={f.text} />
          ))}
          {data.quotes.length ? (
            data.quotes.map((q) => <Button key={q.id} title={`Open quote ${q.reference}`} icon={FileText} variant="secondary" onPress={() => router.push({ pathname: '/mechanic/quote/[id]', params: { id: q.id } })} />)
          ) : data.proposals.length ? (
            <Button
              title={`Quote ${data.proposals.length} line${data.proposals.length === 1 ? '' : 's'} from these findings`}
              icon={FileText}
              loading={busy === 'quote'}
              onPress={async () => {
                const result = await step('quote', { action: 'quote.fromSheet', sheetId: sheet.id, chosen: findingKeys });
                if (result?.quoteId) router.push({ pathname: '/mechanic/quote/[id]', params: { id: String(result.quoteId) } });
              }}
            />
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}
