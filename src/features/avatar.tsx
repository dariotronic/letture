import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useApp } from '@/state/app';
import { notify } from '@/ui/dialog';
import { F } from '@/ui/fonts';
import { Icon, type IconName } from '@/ui/Icon';

import { deleteCustomCover, pickAvatar } from './customCover';
import { Sheet } from './shelf';

/** Foto profilo rotonda, o l'iniziale del nome se non c'è. */
export function Avatar({ uri, name, size = 56 }: { uri: string | null; name: string; size?: number }) {
  const { colors } = useApp().theme;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? (
        <Image source={{ uri }} contentFit="cover" style={{ width: size, height: size }} />
      ) : (
        <Text style={{ fontFamily: F.title, fontSize: size * 0.43, color: colors.onPrimary }}>{(name.trim() || '?').slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

/** Avatar toccabile: foto, galleria o rimozione. Cancella il file della foto sostituita. */
export function AvatarPicker({ value, name, onChange, size = 56 }: { value: string | null; name: string; onChange: (uri: string | null) => void; size?: number }) {
  const { t, theme } = useApp();
  const { colors } = theme;
  const [open, setOpen] = useState(false);

  const set = (uri: string | null) => {
    if (uri !== value) deleteCustomCover(value);
    onChange(uri);
    setOpen(false);
  };

  const pick = async (source: 'camera' | 'library') => {
    try {
      const uri = await pickAvatar(source);
      if (uri) set(uri);
    } catch (e) {
      notify(e instanceof Error && e.message === 'camera-denied' ? t('avatar.cameraDenied') : t('common.error'));
    }
  };

  const items: { key: string; icon: IconName; label: string; onPress: () => void; danger?: boolean }[] = [
    { key: 'camera', icon: 'camera', label: t('cover.camera'), onPress: () => pick('camera') },
    { key: 'library', icon: 'image', label: t('cover.library'), onPress: () => pick('library') },
  ];
  if (value) items.push({ key: 'remove', icon: 'trash', label: t('avatar.remove'), onPress: () => set(null), danger: true });

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={() => setOpen(true)}>
        <Avatar uri={value} name={name} size={size} />
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: Math.max(22, size * 0.36),
            height: Math.max(22, size * 0.36),
            borderRadius: 99,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon name="camera" size={Math.max(12, size * 0.2)} color={colors.text} />
        </View>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('avatar.change')}>
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
          {items.map((it, i) => (
            <Pressable
              key={it.key}
              accessibilityRole="button"
              onPress={it.onPress}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                minHeight: 56,
                paddingHorizontal: 16,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.border,
                opacity: pressed ? 0.6 : 1,
              })}>
              <Icon name={it.icon} size={20} color={it.danger ? colors.danger : colors.text} />
              <Text style={{ fontFamily: F.medium, fontSize: 15, color: it.danger ? colors.danger : colors.text }}>{it.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}
