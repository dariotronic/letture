import { useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/state/app';

const THUMB = 22;

/**
 * Barra di avanzamento trascinabile: si tocca o si trascina il pallino.
 * onChange arriva durante il trascinamento (per mostrare la stima), onRelease quando si stacca il dito.
 */
export function Slider({
  value,
  onChange,
  onRelease,
  accessibilityLabel,
  step = 0.01,
}: {
  value: number;
  onChange?: (v: number) => void;
  onRelease: (v: number) => void;
  accessibilityLabel: string;
  /** Passo per i comandi di accessibilità (scorri su/giù). */
  step?: number;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  // Ultimo valore del gesto: letto solo nei gestori del tocco.
  const last = useRef(value);
  const at = (x: number) => {
    const v = width > 0 ? Math.min(1, Math.max(0, x / width)) : 0;
    last.current = v;
    onChange?.(v);
  };
  const v = Math.min(1, Math.max(0, value));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100), text: `${Math.round(v * 100)}%` }}
      onAccessibilityAction={(e) => {
        const next = Math.min(1, Math.max(0, v + (e.nativeEvent.actionName === 'increment' ? step : -step)));
        onRelease(next);
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onLayout={onLayout}
      // I figli non ricevono tocchi (pointerEvents none): locationX è sempre relativo alla barra.
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // Mentre si trascina lo slider la pagina non deve scorrere.
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => at(e.nativeEvent.locationX)}
      onResponderMove={(e) => at(e.nativeEvent.locationX)}
      onResponderRelease={() => onRelease(last.current)}
      onResponderTerminate={() => onRelease(last.current)}
      style={{ height: 36, justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: colors.tint, overflow: 'hidden' }}>
        <View style={{ width: `${v * 100}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 3 }} />
      </View>
      {width > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: v * width - THUMB / 2,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: colors.primary,
            borderWidth: 3,
            borderColor: colors.bg,
            elevation: 2,
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 3,
            shadowOffset: { width: 0, height: 1 },
          }}
        />
      ) : null}
    </View>
  );
}
