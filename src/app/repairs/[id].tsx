/**
 * Approve or decline extra work. Clear urgency in words + icon, one tap per item,
 * total updates live, and Face ID / fingerprint confirms the decision.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck, Clock, Info, ShieldAlert, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFeedback } from '@/components/feedback';
import { Banner, Button, Card, Empty, Plate, Screen, Section, StatusPill, T } from '@/components/ui';
import { vehicleName } from '@/components/vehicle';
import { confirmIdentity, tap } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { useData } from '@/lib/store';
import { radius, space, TOUCH } from '@/lib/theme';
import type { Urgency } from '@/lib/types';

const URGENCY: Record<Urgency, { label: string; sub: string; icon: typeof Clock; tone: 'overdue' | 'soon' | 'unknown' }> = {
  safety: { label: 'Safety — fix now', sub: 'Unsafe or a likely MOT fail', icon: ShieldAlert, tone: 'overdue' },
  soon: { label: 'Needs doing soon', sub: 'Within the next few weeks', icon: Clock, tone: 'soon' },
  advisory: { label: 'Can wait', sub: 'Worth doing at the next service', icon: Info, tone: 'unknown' },
};

export default function Repairs() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const data = useData();
  const { colors, scale, settings } = useSettings();
  const { toast } = useFeedback();
  const q = data.quotes.find((x) => x.id === id);
  const [decisions, setDecisions] = useState<Record<string, 'approved' | 'declined'>>(() =>
    Object.fromEntries((q?.items ?? []).filter((i) => i.decision).map((i) => [i.id, i.decision!])),
  );
  const [busy, setBusy] = useState(false);

  if (!q) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Quote not found" />
      </Screen>
    );
  }
  const car = data.vehicle(q.vehicleId);
  const answered = q.status === 'answered';
  const approvedTotal = q.items.filter((i) => decisions[i.id] === 'approved').reduce((s, i) => s + i.priceGBP, 0);
  const allDecided = q.items.every((i) => decisions[i.id]);

  const set = (itemId: string, d: 'approved' | 'declined') => {
    tap(settings.haptics);
    setDecisions((prev) => ({ ...prev, [itemId]: d }));
  };

  const send = async () => {
    setBusy(true);
    const ok = await confirmIdentity(`Approve £${approvedTotal} of work`);
    setBusy(false);
    if (!ok) return;
    data.answerQuote(q.id, decisions);
    tap(settings.haptics, 'success');
    toast(approvedTotal ? `Approved £${approvedTotal}. We’ll crack on.` : 'Thanks — nothing extra will be done');
    router.back();
  };

  return (
    <Screen
      back
      title={answered ? 'Your repair decision' : 'Extra work found'}
      subtitle={car ? vehicleName(car) : undefined}
      footer={
        answered ? undefined : (
          <View style={{ gap: space.s }}>
            <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="700">Approved</T>
              <T v="heading">£{approvedTotal.toLocaleString('en-GB')}</T>
            </View>
            <Button
              title={allDecided ? 'Send my decision' : `Choose for ${q.items.filter((i) => !decisions[i.id]).length} more`}
              disabled={!allDecided}
              loading={busy}
              onPress={send}
              hint="You’ll confirm with Face ID, fingerprint or your passcode"
            />
          </View>
        )
      }
    >
      {car ? <Plate reg={car.registration} /> : null}
      {q.note ? (
        <View style={{ marginTop: space.m }}>
          <Banner title="From your mechanic" body={q.note} />
        </View>
      ) : null}

      {!answered && q.items.some((i) => i.urgency === 'safety') ? (
        <Section>
          <Button
            title="Approve safety items only"
            variant="secondary"
            compact
            onPress={() =>
              setDecisions(Object.fromEntries(q.items.map((i) => [i.id, i.urgency === 'safety' ? 'approved' : 'declined'])) as Record<string, 'approved' | 'declined'>)
            }
          />
        </Section>
      ) : null}

      <Section>
        {q.items.map((item) => {
          const u = URGENCY[item.urgency];
          const d = decisions[item.id];
          return (
            <Card key={item.id} style={{ gap: space.s }}>
              <StatusPill status={u.tone} text={u.label} label={`${u.label}. ${u.sub}`} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
                <T weight="800" style={{ flex: 1 }}>
                  {item.title}
                </T>
                <T v="heading">£{item.priceGBP}</T>
              </View>
              <T color="muted">{item.reason}</T>
              {answered ? (
                <StatusPill status={item.decision === 'approved' ? 'ok' : 'unknown'} text={item.decision === 'approved' ? 'Approved' : 'Declined'} />
              ) : (
                <View style={{ flexDirection: 'row', gap: space.s }} accessibilityRole="radiogroup" accessibilityLabel={`Decision for ${item.title}`}>
                  {(['approved', 'declined'] as const).map((opt) => {
                    const on = d === opt;
                    return (
                      <Pressable
                        key={opt}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${opt === 'approved' ? 'Approve' : 'Decline'} ${item.title}, £${item.priceGBP}`}
                        onPress={() => set(item.id, opt)}
                        style={{
                          flex: 1,
                          minHeight: TOUCH + 4,
                          borderRadius: radius.m,
                          borderWidth: 2,
                          borderColor: on ? (opt === 'approved' ? colors.ok : colors.muted) : colors.border,
                          backgroundColor: on ? (opt === 'approved' ? colors.ok : colors.surface2) : colors.surface,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}
                      >
                        {on && opt === 'approved' ? <CircleCheck size={20} color={colors.bg} /> : null}
                        <Text style={{ fontWeight: '800', fontSize: 16 * scale, color: on && opt === 'approved' ? colors.bg : colors.text }}>
                          {opt === 'approved' ? 'Approve' : 'Not now'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </Card>
          );
        })}
      </Section>
      <T v="small" color="muted" style={{ marginTop: space.m }}>
        Prices include parts and labour. Nothing is done without your OK.
      </T>
    </Screen>
  );
}
