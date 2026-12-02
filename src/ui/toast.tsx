import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app';
import { ensureContrast } from '@/theme/color';

import { F } from './fonts';

/** Avviso breve in basso, con "Annulla" quando l'azione si può disfare. Ne resta visibile uno solo. */
type Toast = { id: number; message: string; undo?: () => Promise<void> | void; ms: number };

let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function hideToast() {
  if (timer) clearTimeout(timer);
  timer = null;
  current = null;
  emit();
}

export function showToast(message: string, opts?: { undo?: () => Promise<void> | void; ms?: number }) {
  if (timer) clearTimeout(timer);
  const ms = opts?.ms ?? (opts?.undo ? 6000 : 2800);
  current = { id: nextId++, message, undo: opts?.undo, ms };
  timer = setTimeout(hideToast, ms);
  emit();
}

/**
 * Va montato sopra la navigazione e dentro ogni foglio modale: Android disegna i Modal
 * sopra tutto il resto, quindi un toast solo alla radice resterebbe nascosto.
 */
export function ToastHost({ bottom = 92 }: { bottom?: number }) {
  const toast = useSyncExternalStore(subscribe, () => current);
  const { theme, t } = useApp();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  const id = toast?.id;

  useEffect(() => {
    if (!id) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8, tension: 90 }).start();
  }, [id, anim]);

  if (!toast) return null;
  const { colors } = theme;
  // Colori invertiti rispetto alla pagina, come gli snackbar: si stacca da qualsiasi sfondo.
  const bg = colors.text;
  const fg = colors.bg;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottom + insets.bottom, alignItems: 'center', paddingHorizontal: 16 }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
          alignSelf: 'stretch',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: bg,
          borderRadius: 14,
          paddingLeft: 16,
          paddingRight: toast.undo ? 6 : 16,
          minHeight: 50,
          elevation: 6,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
        }}>
        <Text style={{ flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: fg, paddingVertical: 12 }}>{toast.message}</Text>
        {toast.undo ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={async () => {
              const undo = toast.undo;
              hideToast();
              await undo?.();
            }}
            style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: ensureContrast(colors.accent, bg, 4.5) }}>{t('toast.undo')}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
