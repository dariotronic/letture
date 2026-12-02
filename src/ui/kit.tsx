import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/state/app';
import { hexToHsl, hslToHex } from '@/theme/color';

import { F } from './fonts';
import { Icon, type IconName } from './Icon';

/* ---------------------------------- testo ---------------------------------- */

type TxtProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number; muted?: boolean };

export function H1({ children, style }: TxtProps) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" style={[{ fontFamily: F.title, fontSize: 32, lineHeight: 36, color: colors.text }, style]}>{children}</Text>;
}

export function H2({ children, style, numberOfLines }: TxtProps) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" numberOfLines={numberOfLines} style={[{ fontFamily: F.title, fontSize: 20, lineHeight: 26, color: colors.text }, style]}>
      {children}
    </Text>
  );
}

export function Serif({ children, style, numberOfLines, italic }: TxtProps & { italic?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: italic ? F.italic : F.title, fontSize: 17, color: colors.text }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, numberOfLines, muted }: TxtProps) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F.body, fontSize: 14, lineHeight: 21, color: muted ? colors.muted : colors.text }, style]}>
      {children}
    </Text>
  );
}

export function Small({ children, style, numberOfLines, muted = true }: TxtProps) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: muted ? colors.muted : colors.text }, style]}>
      {children}
    </Text>
  );
}

export function Label({ children, style }: TxtProps) {
  const { colors } = useTheme();
  return (
    <Text style={[{ fontFamily: F.semi, fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase', color: colors.muted }, style]}>
      {children}
    </Text>
  );
}

/* --------------------------------- layout --------------------------------- */

export function Screen({ children, scroll = true, padded = true, edges }: { children: ReactNode; scroll?: boolean; padded?: boolean; edges?: ('top' | 'bottom')[] }) {
  const { colors } = useTheme();
  const pad = padded ? { paddingHorizontal: 20 } : null;
  return (
    <SafeAreaView edges={edges ?? ['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={[pad, { paddingTop: 12, paddingBottom: 40, gap: 22 }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, pad]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Row({ children, style, gap = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  const base = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 18, padding: 16 };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

/* --------------------------------- comandi --------------------------------- */

type ButtonProps = {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ title, onPress, kind = 'primary', icon, disabled, loading, style, small }: ButtonProps) {
  const { colors } = useTheme();
  const bg = kind === 'primary' ? colors.primary : 'transparent';
  const fg = kind === 'primary' ? colors.onPrimary : kind === 'danger' ? colors.danger : colors.text;
  const border = kind === 'secondary' ? colors.border : kind === 'danger' ? colors.danger : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: small ? 40 : 52,
          paddingHorizontal: small ? 14 : 18,
          borderRadius: small ? 12 : 14,
          backgroundColor: bg,
          borderWidth: kind === 'secondary' || kind === 'danger' ? 1 : 0,
          borderColor: border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} strokeWidth={2} /> : null}
      <Text style={{ fontFamily: F.semi, fontSize: small ? 13 : 15, color: fg }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, filled, size = 44 }: { name: IconName; onPress: () => void; label: string; filled?: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filled ? colors.primary : 'transparent',
        opacity: pressed ? 0.7 : 1,
      })}>
      <Icon name={name} color={filled ? colors.onPrimary : colors.text} size={filled ? 20 : 22} strokeWidth={filled ? 2 : 1.8} />
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={{
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 99,
        borderWidth: 1,
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.primary : 'transparent',
        justifyContent: 'center',
      }}>
      <Text style={{ fontFamily: active ? F.semi : F.medium, fontSize: 13, color: active ? colors.onPrimary : colors.text }}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
      <View style={{ width: 12 }} />
      {children}
      <View style={{ width: 12 }} />
    </ScrollView>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: colors.tint, borderRadius: 12, padding: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.surface : 'transparent' }}>
            <Text style={{ fontFamily: on ? F.semi : F.medium, fontSize: 13, color: on ? colors.text : colors.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const { colors } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {props.label ? <Label>{props.label}</Label> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...props}
        accessibilityLabel={props.label ?? props.placeholder}
        onFocus={(e) => {
          setFocus(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            minHeight: 50,
            borderRadius: 12,
            borderWidth: focus ? 1.5 : 1,
            borderColor: focus ? colors.primary : colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: 16,
            fontFamily: F.body,
            fontSize: 16,
            color: colors.text,
          },
          props.style,
        ]}
      />
    </View>
  );
}

export function Progress({ value, height = 6, color }: { value: number; height?: number; color?: string }) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.tint, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height / 2, backgroundColor: color ?? colors.primary }} />
    </View>
  );
}

export function Empty({ title, body }: { title?: string; body: string }) {
  return (
    <View style={{ paddingVertical: 32, alignItems: 'center', gap: 8 }}>
      {title ? <H2 style={{ textAlign: 'center' }}>{title}</H2> : null}
      <Body muted style={{ textAlign: 'center' }}>
        {body}
      </Body>
    </View>
  );
}

/* -------------------------------- copertine -------------------------------- */

function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return hslToHex({ h, s: 0.32, l: 0.34 });
}

/** Copertina da URL, con un segnaposto colorato col titolo se manca o non si carica. */
export function Cover({ uri, title, width, height, radius = 4 }: { uri: string | null | undefined; title: string; width: number; height?: number; radius?: number }) {
  const [failed, setFailed] = useState(false);
  const h = height ?? Math.round(width * 1.5);
  const bg = hashColor(title);
  const light = hexToHsl(bg).l > 0.6;
  return (
    <View
      accessibilityLabel={title}
      style={{
        width,
        height: h,
        borderRadius: radius,
        backgroundColor: bg,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
      }}>
      {(!uri || failed) && (
        <View style={{ flex: 1, padding: Math.max(5, width * 0.08), justifyContent: 'flex-end' }}>
          <Text numberOfLines={4} style={{ fontFamily: F.title, fontSize: Math.max(8, width * 0.13), lineHeight: Math.max(10, width * 0.15), color: light ? '#1E1B18' : '#F6EFE2' }}>
            {title}
          </Text>
        </View>
      )}
      {uri && !failed ? (
        <Image source={{ uri }} cachePolicy="disk" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />
      ) : null}
    </View>
  );
}
