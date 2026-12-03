/**
 * Toasts and confirm sheets built into the app (system alerts don't work everywhere
 * and aren't as readable). Both announce themselves to screen readers.
 */
import { CircleCheck, Info } from 'lucide-react-native';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/settings';
import { radius, space } from '@/lib/theme';

import { Button, T } from './ui';

type ConfirmOpts = { title: string; body?: string; confirm: string; cancel?: string; danger?: boolean };
type Ctx = {
  toast: (msg: string, tone?: 'ok' | 'info') => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
};

const FeedbackContext = createContext<Ctx | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { colors } = useSettings();
  const insets = useSafeAreaInsets();
  const [toastMsg, setToast] = useState<{ msg: string; tone: 'ok' | 'info' } | null>(null);
  const [dialog, setDialog] = useState<ConfirmOpts | null>(null);
  const resolver = useRef<(v: boolean) => void>(() => {});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((msg: string, tone: 'ok' | 'info' = 'ok') => {
    setToast({ msg, tone });
    AccessibilityInfo.announceForAccessibility(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const confirm = useCallback((o: ConfirmOpts) => {
    setDialog(o);
    return new Promise<boolean>((res) => {
      resolver.current = res;
    });
  }, []);

  const close = (v: boolean) => {
    setDialog(null);
    resolver.current(v);
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}
      {toastMsg ? (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={{ position: 'absolute', left: space.l, right: space.l, bottom: insets.bottom + 88, alignItems: 'center' }}
        >
          <View
            style={{
              maxWidth: 520,
              flexDirection: 'row',
              gap: space.s,
              alignItems: 'center',
              backgroundColor: colors.text,
              borderRadius: radius.m,
              paddingHorizontal: space.l,
              paddingVertical: space.m,
            }}
          >
            {toastMsg.tone === 'ok' ? <CircleCheck size={20} color={colors.bg} /> : <Info size={20} color={colors.bg} />}
            <T color={colors.bg} weight="600" style={{ flexShrink: 1 }}>
              {toastMsg.msg}
            </T>
          </View>
        </View>
      ) : null}
      <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => close(false)}>
        <Pressable
          accessibilityLabel="Close"
          onPress={() => close(false)}
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
        >
          <Pressable
            accessibilityViewIsModal
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.l,
              borderTopRightRadius: radius.l,
              padding: space.xl,
              paddingBottom: insets.bottom + space.xl,
              gap: space.m,
              width: '100%',
              maxWidth: 640,
              alignSelf: 'center',
            }}
          >
            <T v="title">{dialog?.title ?? ''}</T>
            {dialog?.body ? <T color="muted">{dialog.body}</T> : null}
            <Button title={dialog?.confirm ?? 'OK'} variant={dialog?.danger ? 'danger' : 'primary'} onPress={() => close(true)} />
            <Button title={dialog?.cancel ?? 'Cancel'} variant="secondary" onPress={() => close(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): Ctx {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback outside FeedbackProvider');
  return ctx;
}
