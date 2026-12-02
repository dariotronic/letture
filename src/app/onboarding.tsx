import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AvatarPicker } from '@/features/avatar';
import { FavoritePicker, PalettePreview } from '@/features/favorite';
import type { Palette } from '@/palette/extract';
import { useApp, type Favorite } from '@/state/app';
import { F } from '@/ui/fonts';
import { Body, Button, Field, H1, IconButton, Row, Screen, Small } from '@/ui/kit';

export default function Onboarding() {
  const { t, update } = useApp();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [favorite, setFavorite] = useState<Favorite | null>(null);
  const [palette, setPalette] = useState<Palette | null>(null);
  const onPalette = useCallback((p: Palette) => setPalette(p), []);

  const finish = async (withPalette: boolean) => {
    await update({
      name: name.trim(),
      avatar,
      favorite: withPalette ? favorite : null,
      palette: withPalette && palette ? { primary: palette.primary, accent: palette.accent, swatches: palette.swatches } : null,
      onboarded: true,
    });
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        {step === 2 ? (
          <IconButton name="back" label="Indietro" onPress={() => setStep(1)} />
        ) : (
          <Body style={{ fontFamily: F.italic, fontSize: 22 }}>{t('app.name')}</Body>
        )}
        <Small>{t('onb.step', { n: step })}</Small>
      </Row>

      {step === 1 ? (
        <>
          <View style={{ gap: 8 }}>
            <H1>{t('onb.welcome')}</H1>
            <Body muted>{t('onb.intro')}</Body>
          </View>
          <Row gap={16} style={{ alignItems: 'flex-end' }}>
            <AvatarPicker value={avatar} name={name} onChange={setAvatar} size={64} />
            <View style={{ flex: 1 }}>
              <Field label={t('onb.name')} value={name} onChangeText={setName} autoCapitalize="words" returnKeyType="next" />
            </View>
          </Row>
          <Small style={{ marginTop: -12 }}>{t('onb.avatarHint')}</Small>
          <FavoritePicker
            selected={favorite}
            onSelect={(f) => {
              setFavorite(f);
              setPalette(null);
            }}
          />
          <Button title={t('onb.continue')} disabled={!name.trim() || !favorite} onPress={() => setStep(2)} />
          <Button kind="ghost" small title={t('onb.skip')} disabled={!name.trim()} onPress={() => finish(false)} />
        </>
      ) : favorite ? (
        <>
          <View style={{ gap: 8 }}>
            <H1>{t('onb.colorsTitle', { name: name.trim() })}</H1>
            <Body muted>
              {t('onb.colorsFrom')} <Body style={{ fontFamily: F.italic, fontSize: 15 }}>{favorite.title}</Body>.
            </Body>
          </View>
          <PalettePreview favorite={favorite} palette={palette} onPalette={onPalette} />
          <Button title={t('onb.start')} disabled={!palette} onPress={() => finish(true)} />
        </>
      ) : null}
    </Screen>
  );
}
