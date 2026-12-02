import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { CoverOption } from '@/api/books';
import { useApp } from '@/state/app';
import { notify } from '@/ui/dialog';
import { F } from '@/ui/fonts';
import { Icon, type IconName } from '@/ui/Icon';
import { Small } from '@/ui/kit';

import { pickCustomCover } from './customCover';
import { Sheet } from './shelf';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Copertina attuale. */
  current: string | null;
  /** Prefisso del file salvato, es. "book-12" o "manga-3". */
  fileKey: string;
  /** Alternative trovate online. */
  loadOptions: () => Promise<CoverOption[]>;
  onSet: (url: string | null) => Promise<unknown>;
};

/** Cambio copertina di un libro o di un manga: foto, galleria, alternative trovate online o nessuna. */
export function CoverSheet({ visible, onClose, current, fileKey, loadOptions, onSet }: Props) {
  const { t, theme } = useApp();
  const { colors } = theme;
  const [mode, setMode] = useState<'menu' | 'online'>('menu');
  const [options, setOptions] = useState<CoverOption[] | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setMode('menu');
    onClose();
  };

  const apply = async (url: string | null) => {
    await onSet(url);
    close();
  };

  const fromDevice = async (source: 'camera' | 'library') => {
    setBusy(true);
    try {
      const url = await pickCustomCover(source, fileKey);
      if (url) await apply(url);
    } catch (e) {
      notify(e instanceof Error && e.message === 'camera-denied' ? t('cover.cameraDenied') : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const online = async () => {
    setMode('online');
    setOptions(null);
    const list = await loadOptions().catch(() => []);
    setOptions(list);
  };

  const items: { key: string; icon: IconName; label: string; onPress: () => void; danger?: boolean }[] = [
    { key: 'camera', icon: 'camera', label: t('cover.camera'), onPress: () => fromDevice('camera') },
    { key: 'library', icon: 'image', label: t('cover.library'), onPress: () => fromDevice('library') },
    { key: 'online', icon: 'search', label: t('cover.online'), onPress: online },
  ];
  if (current) items.push({ key: 'remove', icon: 'trash', label: t('cover.remove'), onPress: () => apply(null), danger: true });

  return (
    <Sheet visible={visible} onClose={close} title={mode === 'menu' ? t('cover.change') : t('cover.online')}>
      {mode === 'menu' ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
          {items.map((it, i) => (
            <Pressable
              key={it.key}
              accessibilityRole="button"
              disabled={busy}
              onPress={it.onPress}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                minHeight: 56,
                paddingHorizontal: 16,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.border,
                opacity: pressed || busy ? 0.6 : 1,
              })}>
              <Icon name={it.icon} size={20} color={it.danger ? colors.danger : colors.text} />
              <Text style={{ fontFamily: F.medium, fontSize: 15, color: it.danger ? colors.danger : colors.text }}>{it.label}</Text>
            </Pressable>
          ))}
          {busy ? <ActivityIndicator style={{ padding: 12 }} color={colors.primary} /> : null}
        </View>
      ) : options === null ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
          <ActivityIndicator color={colors.primary} />
          <Small>{t('cover.searching')}</Small>
        </View>
      ) : options.length === 0 ? (
        <Small>{t('cover.noneFound')}</Small>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {options.map((o) => {
            const on = o.url === current;
            return (
              <Pressable
                key={o.url}
                accessibilityRole="button"
                accessibilityLabel={o.label}
                accessibilityState={{ selected: on }}
                onPress={() => apply(o.url)}
                style={{ width: '30%', gap: 4 }}>
                <Image
                  source={{ uri: o.url }}
                  contentFit="cover"
                  transition={150}
                  style={{ width: '100%', aspectRatio: 2 / 3, borderRadius: 6, backgroundColor: colors.tint, borderWidth: on ? 3 : 0, borderColor: colors.primary }}
                />
                <Small numberOfLines={2} style={{ fontSize: 10 }}>
                  {o.label}
                </Small>
              </Pressable>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}
