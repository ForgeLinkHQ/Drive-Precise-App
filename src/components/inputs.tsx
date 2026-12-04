import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { normaliseReg } from '@/lib/registration';
import { addMonths, fmtDay, monthName, parts, todayISO, toISO } from '@/lib/dates';
import { tap } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { radius, space, TOUCH } from '@/lib/theme';
import type { ISODate } from '@/lib/types';

import { T } from './ui';

/** Big yellow plate you type straight into. */
export function PlateInput({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit?: () => void }) {
  const { colors, scale } = useSettings();
  return (
    <View style={{ flexDirection: 'row', borderRadius: 10, overflow: 'hidden', borderWidth: 3, borderColor: '#111', minHeight: 84 }}>
      <View style={{ backgroundColor: '#1D4EBF', width: 34, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>UK</Text>
      </View>
      <TextInput
        accessibilityLabel="Registration number"
        accessibilityHint="For example A B 1 2 C D E"
        value={value}
        onChangeText={(t) => onChange(normaliseReg(t))}
        onSubmitEditing={onSubmit}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        maxLength={8}
        placeholder="AB12 CDE"
        placeholderTextColor="#6B5E1A"
        style={{
          flex: 1,
          minWidth: 0,
          width: 0,
          backgroundColor: colors.plate,
          color: colors.plateText,
          fontSize: 38 * Math.min(scale, 1.15),
          fontWeight: '900',
          letterSpacing: 3,
          textAlign: 'center',
          paddingHorizontal: space.m,
        }}
      />
    </View>
  );
}

/**
 * Date picker made of big targets: month chips, then a day grid.
 * No tiny wheels, works with a screen reader, one hand.
 */
export function DatePick({
  value,
  onChange,
  from,
  months = 14,
  label = 'Date',
  min,
  max,
}: {
  value?: ISODate;
  onChange: (d: ISODate) => void;
  from?: ISODate; // first month shown; defaults to this month
  months?: number;
  label?: string;
  min?: ISODate; // earliest day that can be picked
  max?: ISODate; // latest day that can be picked
}) {
  const { colors, scale, settings } = useSettings();
  const start = from ?? todayISO();
  const monthList = useMemo(() => {
    const [y, m] = parts(start);
    return Array.from({ length: months }, (_, k) => {
      const iso = addMonths(toISO(y, m, 1), k);
      const [yy, mm] = parts(iso);
      return { y: yy, m: mm };
    });
  }, [start, months]);
  const initial = value ? parts(value) : null;
  const [sel, setSel] = useState(() => {
    if (initial) {
      const idx = monthList.findIndex((x) => x.y === initial[0] && x.m === initial[1]);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const cur = monthList[sel] ?? monthList[0];
  const daysIn = new Date(Date.UTC(cur.y, cur.m, 0)).getUTCDate();
  const firstDow = (new Date(Date.UTC(cur.y, cur.m - 1, 1)).getUTCDay() + 6) % 7; // Monday first

  return (
    <View style={{ gap: space.m }}>
      <View
        accessible
        accessibilityLiveRegion="polite"
        style={{ backgroundColor: colors.surface2, borderRadius: radius.m, padding: space.m, alignItems: 'center' }}
      >
        <T v="small" color="muted">
          {label}
        </T>
        <T v="heading">{value ? `${fmtDay(value, true)} ${parts(value)[0]}` : 'Pick a month, then a day'}</T>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }} accessibilityLabel="Months">
        {monthList.map((mo, k) => {
          const on = k === sel;
          return (
            <Pressable
              key={`${mo.y}-${mo.m}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${monthName(mo.m, true)} ${mo.y}`}
              onPress={() => {
                tap(settings.haptics);
                setSel(k);
              }}
              style={{
                minWidth: 72,
                minHeight: TOUCH + 8,
                borderRadius: radius.m,
                borderWidth: 2,
                borderColor: on ? colors.gold : colors.border,
                backgroundColor: on ? colors.gold : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space.s,
              }}
            >
              <Text style={{ color: on ? colors.onGold : colors.text, fontWeight: '800', fontSize: 16 * scale }}>{monthName(mo.m)}</Text>
              <Text style={{ color: on ? colors.onGold : colors.muted, fontSize: 12 * scale }}>{mo.y}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, k) => (
          <Text key={k} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontWeight: '700', fontSize: 13 * scale }}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: firstDow }, (_, k) => (
          <View key={`pad${k}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />
        ))}
        {Array.from({ length: daysIn }, (_, k) => {
          const iso = toISO(cur.y, cur.m, k + 1);
          const on = iso === value;
          const off = (min && iso < min) || (max && iso > max);
          return (
            <View key={iso} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2, opacity: off ? 0.3 : 1 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: !!off }}
                accessibilityLabel={`${fmtDay(iso, true)} ${cur.y}`}
                disabled={!!off}
                onPress={() => {
                  tap(settings.haptics);
                  onChange(iso);
                }}
                style={{
                  flex: 1,
                  minHeight: 40,
                  borderRadius: radius.s,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? colors.gold : colors.surface,
                  borderWidth: on ? 0 : 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: on ? colors.onGold : colors.text, fontWeight: on ? '800' : '600', fontSize: 16 * scale }}>{k + 1}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
