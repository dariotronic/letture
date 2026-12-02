import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useApp } from '@/state/app';

import { F } from './fonts';

const BOOK = 'M6.2 2.5h11.6a1.2 1.2 0 0 1 1.2 1.2v15.6a1.2 1.2 0 0 1-1.2 1.2H7.6A2.6 2.6 0 0 1 5 17.9V3.7a1.2 1.2 0 0 1 1.2-1.2z';
const PAGES = 'M5 17.9a2.6 2.6 0 0 1 2.6-2.6H19';

function BookShape({ size, color, filled, pageColor }: { size: number; color: string; filled: boolean; pageColor: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={BOOK} fill={filled ? color : 'none'} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d={PAGES} fill="none" stroke={filled ? pageColor : color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

/** Un libro: vuoto, mezzo o pieno. A ogni cambio di riempimento fa uno scatto. */
function BookIcon({ fill, size, color, empty, page }: { fill: 0 | 0.5 | 1; size: number; color: string; empty: string; page: string }) {
  const scale = useSharedValue(1);
  const rot = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.value = withSequence(withTiming(fill > 0 ? 1.28 : 0.82, { duration: 70 }), withSpring(1, { damping: 7, stiffness: 320 }));
    rot.value = withSequence(withTiming(fill > 0 ? -8 : 6, { duration: 70 }), withSpring(0, { damping: 6, stiffness: 300 }));
  }, [fill, scale, rot]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <BookShape size={size} color={empty} filled={false} pageColor={page} />
      {fill > 0 && (
        <View style={{ position: 'absolute', left: 0, top: 0, height: size, width: fill === 1 ? size : size / 2, overflow: 'hidden' }}>
          <BookShape size={size} color={color} filled pageColor={page} />
        </View>
      )}
    </Animated.View>
  );
}

type Props = {
  value: number | null;
  onChange?: (v: number | null) => void;
  size?: number;
  showValue?: boolean;
};

/** Voto da 0,5 a 10 a mezzi punti, con dieci libri. Tocca o trascina; ritocca lo stesso voto per toglierlo. */
export function BookRating({ value, onChange, size = 26, showValue = true }: Props) {
  const { theme, lang, t } = useApp();
  const { colors } = theme;
  const [live, setLive] = useState<number | null>(value);
  const gap = Math.round(size * 0.18);
  const span = size + gap;
  const moved = useRef(false);
  const startValue = useRef<number | null>(null);

  // Riallinea il valore mostrato quando cambia dall'esterno.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setLive(value);
  }

  const valueAt = (localX: number) => {
    const x = Math.max(0, localX);
    const idx = Math.min(9, Math.floor(x / span));
    const within = (x - idx * span) / size;
    return Math.min(10, Math.max(0.5, idx + (within < 0.5 ? 0.5 : 1)));
  };

  const set = (v: number | null) => {
    setLive((prev) => {
      if (prev !== v) Haptics.selectionAsync().catch(() => undefined);
      return v;
    });
  };

  const onGrant = (e: GestureResponderEvent) => {
    moved.current = false;
    startValue.current = live;
    set(valueAt(e.nativeEvent.locationX));
  };

  const onMove = (e: GestureResponderEvent) => {
    moved.current = true;
    set(valueAt(e.nativeEvent.locationX));
  };

  const onRelease = (e: GestureResponderEvent) => {
    const at = valueAt(e.nativeEvent.locationX);
    const v = !moved.current && startValue.current === at ? null : at;
    set(v);
    onChange?.(v);
  };

  const fills = Array.from({ length: 10 }, (_, i) => {
    const v = live ?? 0;
    return (v >= i + 1 ? 1 : v >= i + 0.5 ? 0.5 : 0) as 0 | 0.5 | 1;
  });

  const label = live == null ? t('common.noRating') : `${String(live).replace('.', lang === 'it' ? ',' : '.')} / 10`;

  return (
    <View style={{ gap: 8 }}>
      <View
        pointerEvents="box-only"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('common.yourRating')}
        accessibilityValue={{ min: 0, max: 10, now: live ?? 0, text: label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (!onChange) return;
          const cur = live ?? 0;
          const next = e.nativeEvent.actionName === 'increment' ? Math.min(10, cur + 0.5) : Math.max(0, cur - 0.5);
          const v = next === 0 ? null : next;
          set(v);
          onChange(v);
        }}
        onStartShouldSetResponder={() => !!onChange}
        onMoveShouldSetResponder={() => !!onChange}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        style={{ flexDirection: 'row', gap, paddingVertical: 4 }}>
        {fills.map((f, i) => (
          <BookIcon key={i} fill={f} size={size} color={colors.primary} empty={colors.border} page={colors.surface} />
        ))}
      </View>
      {showValue ? <Text style={{ fontFamily: F.semi, fontSize: 13, color: live == null ? colors.muted : colors.text }}>{label}</Text> : null}
    </View>
  );
}

/** Versione compatta in sola lettura: "7,5" con un libro. */
export function RatingBadge({ value }: { value: number | null }) {
  const { theme, lang } = useApp();
  if (value == null) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <BookShape size={13} color={theme.colors.primary} filled pageColor={theme.colors.surface} />
      <Text style={{ fontFamily: F.semi, fontSize: 12, color: theme.colors.text }}>{String(value).replace('.', lang === 'it' ? ',' : '.')}</Text>
    </View>
  );
}
