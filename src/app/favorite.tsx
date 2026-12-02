import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { FavoritePicker, PalettePreview } from '@/features/favorite';
import type { Palette } from '@/palette/extract';
import { useApp, type Favorite } from '@/state/app';
import { Button, H1, IconButton, Row, Screen } from '@/ui/kit';

/** Cambia il titolo preferito e quindi i colori dell'app. */
export default function ChangeFavorite() {
  const { t, update } = useApp();
  const [favorite, setFavorite] = useState<Favorite | null>(null);
  const [palette, setPalette] = useState<Palette | null>(null);
  const onPalette = useCallback((p: Palette) => setPalette(p), []);
  return (
    <Screen>
      <Row>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
      </Row>
      <H1>{t('onb.favorite')}</H1>
      <FavoritePicker
        selected={favorite}
        onSelect={(f) => {
          setFavorite(f);
          setPalette(null);
        }}
      />
      {favorite ? <PalettePreview favorite={favorite} palette={palette} onPalette={onPalette} /> : null}
      <Button
        title={t('common.save')}
        disabled={!favorite || !palette}
        onPress={async () => {
          if (!favorite || !palette) return;
          await update({ favorite, palette: { primary: palette.primary, accent: palette.accent, swatches: palette.swatches } });
          router.back();
        }}
      />
    </Screen>
  );
}
