/**
 * One-question-per-card flow that slides from step to step.
 * Big targets, one decision at a time, chips that move you on automatically —
 * this is what keeps every task under two minutes.
 */
import { ChevronLeft, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/settings';
import { radius, space } from '@/lib/theme';

import { Button, IconButton, T } from './ui';

export type Step = {
  key: string;
  title: string;
  help?: string;
  valid?: boolean; // default true
  optional?: boolean; // shows "Skip"
  hideNext?: boolean; // the step moves on by itself (chip tap)
  render: (next: () => void) => ReactNode;
};

export function SlideFlow({
  steps,
  onClose,
  onFinish,
  finishLabel = 'Done',
  busy,
  index: controlled,
  onIndexChange,
}: {
  steps: Step[];
  onClose: () => void;
  onFinish: () => void;
  finishLabel?: string;
  busy?: boolean;
  index?: number;
  onIndexChange?: (i: number) => void;
}) {
  const { colors, reduceMotion } = useSettings();
  const insets = useSafeAreaInsets();
  const [own, setOwn] = useState(0);
  const i = Math.min(controlled ?? own, steps.length - 1);
  const setI = (n: number) => (onIndexChange ? onIndexChange(n) : setOwn(n));
  const step = steps[i];
  const last = i === steps.length - 1;
  const [anim] = useState(() => new Animated.Value(1));
  const [dir, setDir] = useState(1);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`Step ${i + 1} of ${steps.length}. ${step.title}`);
    if (reduceMotion) return;
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 240, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [i, step.title, steps.length, reduceMotion, anim]);

  const next = () => {
    if (last) return onFinish();
    setDir(1);
    setI(i + 1);
  };
  const back = () => {
    if (i === 0) return onClose();
    setDir(-1);
    setI(i - 1);
  };

  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [dir * 48, 0] });
  const valid = step.valid !== false;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.s, flexDirection: 'row', alignItems: 'center' }}>
        <IconButton icon={i === 0 ? X : ChevronLeft} label={i === 0 ? 'Close' : 'Back'} onPress={back} />
        <View style={{ flex: 1, paddingHorizontal: space.s }} accessible accessibilityLabel={`Step ${i + 1} of ${steps.length}`}>
          <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${((i + 1) / steps.length) * 100}%`, height: '100%', backgroundColor: colors.gold }} />
          </View>
        </View>
        <T v="small" color="muted" style={{ minWidth: 44, textAlign: 'right', paddingRight: space.s }}>
          {i + 1}/{steps.length}
        </T>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl }}>
        <Animated.View style={{ opacity: anim, transform: [{ translateX }], width: '100%', maxWidth: 640, alignSelf: 'center', gap: space.l }}>
          <View style={{ gap: space.xs }}>
            <T v="title">{step.title}</T>
            {step.help ? <T color="muted">{step.help}</T> : null}
          </View>
          {step.render(next)}
        </Animated.View>
      </ScrollView>

      {!step.hideNext || step.optional ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            padding: space.l,
            paddingBottom: Math.max(insets.bottom, space.l),
            flexDirection: 'row',
            gap: space.m,
            width: '100%',
            maxWidth: 672,
            alignSelf: 'center',
          }}
        >
          {step.optional ? <Button title="Skip" variant="secondary" onPress={next} disabled={busy} style={{ flex: 1 }} /> : null}
          {!step.hideNext ? (
            <Button title={last ? finishLabel : 'Next'} onPress={next} disabled={!valid} loading={busy && last} style={{ flex: 2 }} />
          ) : null}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
