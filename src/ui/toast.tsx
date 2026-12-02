import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app';

import { F } from './fonts';

/** Avviso breve in basso (3 secondi), con "Annulla" quando l'azione si può disfare. Ne resta visibile uno solo. */
const DURATION = 3000;
type Toast = { id: number; message: string; undo?: () => Promise<void> | void };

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

export function showToast(message: string, opts?: { undo?: () => Promise<void> | void }) {
  if (timer) clearTimeout(timer);
  current = { id: nextId++, message, undo: opts?.undo };
  timer = setTimeout(hideToast, DURATION);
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
  // Discreto: il colore delle superfici con un bordo, non un blocco scuro in contrasto.
  const bg = colors.tint;
  const fg = colors.text;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottom + insets.bottom, alignItems: 'center', paddingHorizontal: 16 }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
          maxWidth: 380,
          borderWidth: 1,
          borderColor: colors.border,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: bg,
          borderRadius: 16,
          paddingLeft: 16,
          paddingRight: toast.undo ? 6 : 16,
          minHeight: 42,
          elevation: 2,
          shadowColor: '#000',
          shadowOpacity: 0.1,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
        }}>
        <Text style={{ flexShrink: 1, fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: fg, paddingVertical: 10 }}>{toast.message}</Text>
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
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.primary }}>{t('toast.undo')}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
