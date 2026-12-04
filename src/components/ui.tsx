/**
 * Design system. Every control:
 *  - is at least 48 × 48 (TOUCH) so it is easy to hit,
 *  - has an accessibility role, label and state,
 *  - scales with the phone's text size *and* the in-app text size setting,
 *  - never relies on colour alone (status = icon + words + colour).
 */
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  CircleCheck,
  CircleHelp,
  ChevronRight,
  Clock,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tap } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { radius, space, statusColor, statusWord, TOUCH, type } from '@/lib/theme';
import type { DueStatus } from '@/lib/types';

/* ---------------- text ---------------- */

type TVariant = keyof typeof type;

export function T({
  children,
  v = 'body',
  color,
  weight,
  align,
  style,
  numberOfLines,
  a11yRole,
  label,
}: {
  children: ReactNode;
  v?: TVariant;
  color?: 'text' | 'muted' | 'gold' | 'onGold' | 'ok' | 'soon' | 'overdue' | 'unknown' | string;
  weight?: '400' | '500' | '600' | '700' | '800';
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  a11yRole?: 'header' | 'text' | 'link';
  label?: string;
}) {
  const { colors, scale } = useSettings();
  const named: Record<string, string> = {
    text: colors.text,
    muted: colors.muted,
    gold: colors.goldText,
    onGold: colors.onGold,
    ok: colors.ok,
    soon: colors.soon,
    overdue: colors.overdue,
    unknown: colors.unknown,
  };
  const size = type[v] * scale;
  const defaultWeight = v === 'hero' || v === 'title' ? '800' : v === 'heading' ? '700' : '400';
  return (
    <Text
      accessibilityRole={a11yRole ?? (v === 'hero' || v === 'title' || v === 'heading' ? 'header' : undefined)}
      accessibilityLabel={label}
      numberOfLines={numberOfLines}
      style={[
        {
          color: color ? named[color] ?? color : colors.text,
          fontSize: size,
          lineHeight: Math.round(size * (v === 'hero' || v === 'title' ? 1.15 : 1.4)),
          fontWeight: weight ?? defaultWeight,
          textAlign: align,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/* ---------------- layout ---------------- */

export function Screen({
  children,
  title,
  subtitle,
  right,
  scroll = true,
  padded = true,
  footer,
  back,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  footer?: ReactNode;
  back?: boolean;
}) {
  const { colors } = useSettings();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const backBar = back ? (
    <View style={{ marginLeft: -space.m, marginBottom: space.xs }}>
      <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} size={26} />
    </View>
  ) : null;
  const header = title ? (
    <View style={styles.screenHeader}>
      <View style={{ flex: 1 }}>
        <T v="title">{title}</T>
        {subtitle ? (
          <T v="small" color="muted" style={{ marginTop: 2 }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  ) : null;
  const inner = (
    <View style={[styles.column, padded && { paddingHorizontal: space.l }]}>
      {backBar}
      {header}
      {children}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: title || back ? insets.top + space.m : space.m, paddingBottom: space.xxl * 2 }}
        >
          {inner}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingTop: title ? insets.top + space.m : 0 }}>{inner}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.bg, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, space.m) },
          ]}
        >
          <View style={[styles.column, { paddingHorizontal: space.l }]}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

export function Section({ title, action, children, style }: { title?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      {title ? (
        <View style={styles.sectionHead}>
          <T v="heading">{title}</T>
          {action}
        </View>
      ) : null}
      <View style={{ gap: space.s }}>{children}</View>
    </View>
  );
}

export function Card({
  children,
  onPress,
  label,
  hint,
  style,
  tone = 'surface',
}: {
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'gold' | 'raised';
}) {
  const { colors, settings } = useSettings();
  const bg = tone === 'gold' ? colors.gold : tone === 'raised' ? colors.surface2 : colors.surface;
  const base: ViewStyle = {
    backgroundColor: bg,
    borderColor: tone === 'gold' ? colors.gold : colors.border,
    borderWidth: settings.highContrast ? 2 : StyleSheet.hairlineWidth * 2,
    borderRadius: radius.l,
    padding: space.l,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => {
        tap(settings.haptics);
        onPress();
      }}
      style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}

export function Gap({ h = space.m }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Divider() {
  const { colors } = useSettings();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border, marginVertical: space.s }} />;
}

/* ---------------- buttons & inputs ---------------- */

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading,
  disabled,
  hint,
  style,
  compact,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const { colors, settings, scale } = useSettings();
  const bg =
    variant === 'primary' ? colors.gold : variant === 'secondary' ? colors.surface2 : variant === 'danger' ? 'transparent' : 'transparent';
  const fg = variant === 'primary' ? colors.onGold : variant === 'danger' ? colors.overdue : variant === 'ghost' ? colors.goldText : colors.text;
  const border = variant === 'secondary' ? colors.border : variant === 'danger' ? colors.overdue : 'transparent';
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => {
        tap(settings.haptics);
        onPress();
      }}
      style={({ pressed }) => [
        {
          minHeight: compact ? TOUCH : 56,
          borderRadius: radius.m,
          backgroundColor: bg,
          borderWidth: variant === 'secondary' || variant === 'danger' || settings.highContrast ? 2 : 0,
          borderColor: settings.highContrast && variant === 'primary' ? colors.text : border,
          paddingHorizontal: compact ? space.m : space.l,
          paddingVertical: space.s,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s,
          opacity: off ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : Icon ? <Icon size={20 * scale} color={fg} strokeWidth={2.2} /> : null}
      <Text style={{ color: fg, fontSize: (compact ? 15 : 17) * scale, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, size = 22 }: { icon: LucideIcon; label: string; onPress: () => void; size?: number }) {
  const { colors, settings } = useSettings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tap(settings.haptics);
        onPress();
      }}
      style={({ pressed }) => ({
        width: TOUCH,
        height: TOUCH,
        borderRadius: TOUCH / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surface2 : 'transparent',
      })}
    >
      <Icon size={size} color={colors.text} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon: Icon,
  sub,
  grow,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  sub?: string;
  grow?: boolean;
}) {
  const { colors, settings, scale } = useSettings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        tap(settings.haptics);
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: TOUCH + 4,
        paddingHorizontal: space.l,
        paddingVertical: space.s,
        borderRadius: radius.m,
        borderWidth: 2,
        borderColor: selected ? colors.gold : colors.border,
        backgroundColor: selected ? colors.gold : colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        flexGrow: grow ? 1 : 0,
        flexBasis: grow ? '45%' : undefined,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {Icon ? <Icon size={20 * scale} color={selected ? colors.onGold : colors.goldText} /> : null}
      <View style={{ flexShrink: 1 }}>
        <Text style={{ color: selected ? colors.onGold : colors.text, fontSize: 16 * scale, fontWeight: '700' }}>{label}</Text>
        {sub ? <Text style={{ color: selected ? colors.onGold : colors.muted, fontSize: 13 * scale }}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>;
}

export function Field({ label, help, error, ...props }: TextInputProps & { label: string; help?: string; error?: string }) {
  const { colors, scale } = useSettings();
  return (
    <View style={{ gap: 6 }}>
      <T v="small" weight="700">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          {
            minHeight: 56,
            borderRadius: radius.m,
            borderWidth: 2,
            borderColor: error ? colors.overdue : colors.border,
            backgroundColor: colors.surface,
            color: colors.text,
            paddingHorizontal: space.l,
            fontSize: 17 * scale,
          },
          props.style,
        ]}
      />
      {error ? (
        <T v="small" color="overdue" a11yRole="text">
          {error}
        </T>
      ) : help ? (
        <T v="small" color="muted">
          {help}
        </T>
      ) : null}
    </View>
  );
}

export function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors, settings } = useSettings();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={sub}
      accessibilityState={{ checked: value }}
      onPress={() => {
        tap(settings.haptics);
        onChange(!value);
      }}
      style={{ minHeight: TOUCH + 8, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s }}
    >
      <View style={{ flex: 1 }}>
        <T weight="600">{label}</T>
        {sub ? (
          <T v="small" color="muted">
            {sub}
          </T>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.gold, false: colors.border }}
        thumbColor="#FFFFFF"
        {...(Platform.OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : {})}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  const { colors, settings, scale } = useSettings();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: space.xs, backgroundColor: colors.surface2, borderRadius: radius.m, padding: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            onPress={() => {
              tap(settings.haptics);
              onChange(o.value);
            }}
            style={{
              flex: 1,
              minHeight: TOUCH - 4,
              borderRadius: radius.s + 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? colors.gold : 'transparent',
              paddingHorizontal: 4,
            }}
          >
            <Text style={{ color: on ? colors.onGold : colors.text, fontWeight: '700', fontSize: 15 * scale, textAlign: 'center' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Big +/- number entry, e.g. mileage. Also typeable. */
export function Stepper({ value, onChange, step, label, suffix }: { value: number; onChange: (n: number) => void; step: number; label: string; suffix?: string }) {
  const { colors, scale, settings } = useSettings();
  const btn = (delta: number, text: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? 'Add' : 'Take away'} ${Math.abs(delta).toLocaleString('en-GB')}`}
      onPress={() => {
        tap(settings.haptics);
        onChange(Math.max(0, value + delta));
      }}
      style={({ pressed }) => ({
        width: 64,
        height: 64,
        borderRadius: radius.m,
        borderWidth: 2,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.surface2 : colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Text style={{ color: colors.text, fontSize: 26 * scale, fontWeight: '800' }}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      {btn(-step, '−')}
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        value={value ? String(value) : ''}
        placeholder="0"
        placeholderTextColor={colors.muted}
        onChangeText={(t) => onChange(Number(t.replace(/\D/g, '')) || 0)}
        style={{
          flex: 1,
          minWidth: 0,
          width: 0, // lets flex shrink it on web too
          height: 64,
          borderRadius: radius.m,
          borderWidth: 2,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          color: colors.text,
          fontSize: 26 * scale,
          fontWeight: '800',
          textAlign: 'center',
        }}
      />
      {btn(step, '+')}
      {suffix ? <T color="muted">{suffix}</T> : null}
    </View>
  );
}

/* ---------------- status & vehicles ---------------- */

const STATUS_ICON: Record<DueStatus, LucideIcon> = {
  overdue: TriangleAlert,
  soon: Clock,
  ok: CircleCheck,
  unknown: CircleHelp,
};

export function StatusPill({ status, text, label, big }: { status: DueStatus; text: string; label?: string; big?: boolean }) {
  const { colors, scale } = useSettings();
  const c = statusColor(colors, status);
  const Icon = STATUS_ICON[status];
  return (
    <View
      accessible
      accessibilityLabel={label ?? `${statusWord(status)}: ${text}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: c,
        paddingHorizontal: big ? 12 : 8,
        paddingVertical: big ? 6 : 4,
        alignSelf: 'flex-start',
      }}
    >
      <Icon size={(big ? 18 : 14) * scale} color={c} strokeWidth={2.4} />
      <Text style={{ color: c, fontWeight: '700', fontSize: (big ? 15 : 13) * scale }}>{text}</Text>
    </View>
  );
}

/** UK number plate. Read out letter by letter for screen readers. */
export function Plate({ reg, size = 'm' }: { reg: string; size?: 's' | 'm' | 'l' }) {
  const { colors, scale } = useSettings();
  const r = reg.toUpperCase().replace(/\s+/g, '');
  const text = /^[A-Z]{2}\d{2}[A-Z]{3}$/.test(r) ? `${r.slice(0, 4)} ${r.slice(4)}` : r;
  const fs = (size === 'l' ? 30 : size === 's' ? 14 : 19) * Math.min(scale, 1.2);
  return (
    <View
      accessible
      accessibilityLabel={`Registration ${r.split('').join(' ')}`}
      style={{ flexDirection: 'row', alignSelf: 'flex-start', borderRadius: 6, overflow: 'hidden', borderWidth: 1.5, borderColor: '#111' }}
    >
      <View style={{ backgroundColor: '#1D4EBF', width: size === 'l' ? 22 : 14, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 2 }}>
        <Text style={{ color: '#fff', fontSize: size === 'l' ? 9 : 6, fontWeight: '800' }}>UK</Text>
      </View>
      <View style={{ backgroundColor: colors.plate, paddingHorizontal: size === 'l' ? 16 : 8, paddingVertical: size === 'l' ? 6 : 2 }}>
        <Text style={{ color: colors.plateText, fontSize: fs, fontWeight: '900', letterSpacing: 1.5, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) }}>
          {text}
        </Text>
      </View>
    </View>
  );
}

export function ListRow({
  icon: Icon,
  title,
  sub,
  right,
  onPress,
  label,
  danger,
}: {
  icon?: LucideIcon;
  title: string;
  sub?: string;
  right?: ReactNode;
  onPress?: () => void;
  label?: string;
  danger?: boolean;
}) {
  const { colors, scale, settings } = useSettings();
  const content = (
    <>
      {Icon ? (
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={20 * scale} color={danger ? colors.overdue : colors.goldText} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <T weight="600" color={danger ? 'overdue' : 'text'}>
          {title}
        </T>
        {sub ? (
          <T v="small" color="muted">
            {sub}
          </T>
        ) : null}
      </View>
      {right}
      {onPress && !right ? <ChevronRight size={20} color={colors.muted} /> : null}
    </>
  );
  const style: ViewStyle = { minHeight: TOUCH + 12, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? (sub ? `${title}, ${sub}` : title)}
      onPress={() => {
        tap(settings.haptics);
        onPress();
      }}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {content}
    </Pressable>
  );
}

export function Banner({ tone = 'info', icon: Icon, title, body, action }: { tone?: 'info' | 'warn' | 'ok'; icon?: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  const { colors, scale } = useSettings();
  const c = tone === 'warn' ? colors.soon : tone === 'ok' ? colors.ok : colors.unknown;
  return (
    <View accessibilityRole="summary" style={{ borderRadius: radius.m, borderWidth: 1.5, borderColor: c, padding: space.m, flexDirection: 'row', gap: space.m, backgroundColor: colors.surface }}>
      {Icon ? <Icon size={22 * scale} color={c} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="700">{title}</T>
        {body ? (
          <T v="small" color="muted">
            {body}
          </T>
        ) : null}
        {action}
      </View>
    </View>
  );
}

export function Empty({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  const { colors } = useSettings();
  return (
    <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.xxl }}>
      <Icon size={40} color={colors.goldText} />
      <T v="heading" align="center">
        {title}
      </T>
      {body ? (
        <T color="muted" align="center">
          {body}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: space.m, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

/** Fades content in unless the user prefers reduced motion. */
export function FadeIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const { reduceMotion } = useSettings();
  const [v] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration: 260, delay, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [reduceMotion, delay, v]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

export function announce(msg: string): void {
  AccessibilityInfo.announceForAccessibility(msg);
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  screenHeader: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.m },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.s },
  footer: { borderTopWidth: StyleSheet.hairlineWidth * 2, paddingTop: space.m },
});
