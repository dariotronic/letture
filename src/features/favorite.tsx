import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { searchBooks } from '@/api/books';
import { searchComics } from '@/api/comics';
import { searchManga } from '@/api/manga';
import { extractPalette, rotatePalette, type Palette } from '@/palette/extract';
import { paletteFromImageUrl } from '@/palette/fromImage';
import { useApp, type Favorite } from '@/state/app';
import { buildTheme } from '@/theme/buildTheme';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Body, Button, Cover, Field, Label, Progress, Row, Serif, Small } from '@/ui/kit';

import { useSearch } from './useSearch';

const PER_TYPE = 4;

async function searchFavorites(q: string): Promise<Favorite[]> {
  const [books, comics, manga] = await Promise.all([searchBooks(q).catch(() => []), searchComics(q).catch(() => []), searchManga(q).catch(() => [])]);
  const pick = (type: Favorite['type'], list: { title: string; authors?: string[] | null; cover_url?: string | null }[]): Favorite[] =>
    list
      .filter((x) => x.cover_url)
      .slice(0, PER_TYPE)
      .map((x) => ({ type, title: x.title, author: x.authors?.[0] ?? null, cover: x.cover_url ?? null }));
  const b = pick('book', books);
  const c = pick('comic', comics);
  const m = pick('manga', manga);
  // Alterna i risultati, così tutti e tre i tipi compaiono in cima.
  const mixed: Favorite[] = [];
  for (let i = 0; i < PER_TYPE; i++) for (const list of [b, c, m]) if (list[i]) mixed.push(list[i]);
  return mixed;
}

/** Ricerca unica su libri, fumetti e manga, per scegliere il titolo preferito. */
export function FavoritePicker({ selected, onSelect }: { selected: Favorite | null; onSelect: (f: Favorite) => void }) {
  const { theme, t } = useApp();
  const { colors } = theme;
  const [q, setQ] = useState('');
  const search = useSearch(q, searchFavorites);
  const results = search.results ?? [];
  const loading = search.loading;

  return (
    <View style={{ gap: 10 }}>
      <Field label={t('onb.favorite')} value={q} onChangeText={setQ} placeholder="Il Gattopardo, Dylan Dog, Vagabond…" autoCorrect={false} returnKeyType="search" />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {results.length > 0 && (
        <View style={{ backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
          {results.map((r, i) => {
            const on = selected?.title === r.title && selected?.cover === r.cover;
            return (
              <Pressable
                key={`${r.type}-${i}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => onSelect(r)}
                style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12, backgroundColor: on ? colors.tint : 'transparent', borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <Cover uri={r.cover} title={r.title} width={44} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Serif numberOfLines={2}>{r.title}</Serif>
                  {r.author ? <Small numberOfLines={1}>{r.author}</Small> : null}
                  <Text style={{ alignSelf: 'flex-start', fontFamily: F.semi, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, backgroundColor: colors.tint, color: colors.text, overflow: 'hidden' }}>
                    {r.type === 'book' ? t('common.book') : r.type === 'comic' ? t('common.comic') : t('common.manga')}
                  </Text>
                </View>
                {on ? (
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" color={colors.onPrimary} size={16} strokeWidth={2.4} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {results.length === 0 && !loading ? <Small>{t('onb.favoriteHint')}</Small> : null}
    </View>
  );
}

/** Estrae la palette dalla copertina e mostra l'anteprima chiaro/scuro. */
export function PalettePreview({ favorite, palette, onPalette }: { favorite: Favorite; palette: Palette | null; onPalette: (p: Palette) => void }) {
  const { t } = useApp();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (palette || !favorite.cover) return;
    let alive = true;
    paletteFromImageUrl(favorite.cover)
      .then((p) => alive && onPalette(p))
      .catch(() => {
        if (!alive) return;
        setError(true);
        onPalette(extractPalette(new Uint8Array(0)));
      });
    return () => {
      alive = false;
    };
  }, [favorite.cover, palette, onPalette]);

  if (!palette) {
    return (
      <View style={{ gap: 12, alignItems: 'center', paddingVertical: 40 }}>
        <ActivityIndicator />
        <Small>{t('onb.extracting')}</Small>
      </View>
    );
  }
  const light = buildTheme(palette, false).colors;
  const dark = buildTheme(palette, true).colors;
  return (
    <View style={{ gap: 20 }}>
      <Row gap={20} style={{ alignItems: 'center' }}>
        <Cover uri={favorite.cover} title={favorite.title} width={120} />
        <View style={{ flex: 1, gap: 12 }}>
          {[
            [palette.primary, t('onb.primary')],
            [palette.accent, t('onb.accent')],
          ].map(([c, label]) => (
            <Row key={label} gap={10}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c }} />
              <View>
                <Text style={{ fontFamily: F.semi, fontSize: 13, color: light.text }}>{label}</Text>
                <Small>{c}</Small>
              </View>
            </Row>
          ))}
          <Row gap={6}>
            {palette.swatches.map((s) => (
              <View key={s} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: s, borderWidth: s === palette.primary ? 2 : 0, borderColor: light.text }} />
            ))}
          </Row>
        </View>
      </Row>
      {error ? <Small>{t('common.error')}</Small> : null}
      <View style={{ gap: 10 }}>
        <Label>{t('onb.preview')}</Label>
        <Row gap={12}>
          {[
            [light, t('onb.light')],
            [dark, t('onb.dark')],
          ].map(([c, name]) => {
            const col = c as typeof light;
            return (
              <View key={name as string} style={{ flex: 1, borderRadius: 14, padding: 14, gap: 10, backgroundColor: col.surface, borderWidth: 1, borderColor: col.border }}>
                <Text style={{ fontFamily: F.semi, fontSize: 11, color: col.muted }}>{name as string}</Text>
                <Text style={{ fontFamily: F.title, fontSize: 16, color: col.text }}>{t('home.readingNow')}</Text>
                <Progress value={0.62} color={col.primary} />
                <Text style={{ alignSelf: 'flex-start', fontFamily: F.semi, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, overflow: 'hidden', backgroundColor: col.primary, color: col.onPrimary }}>
                  {t('book.statusOne.read')}
                </Text>
              </View>
            );
          })}
        </Row>
      </View>
      <Button kind="secondary" icon="shuffle" title={t('onb.shuffle')} onPress={() => onPalette(rotatePalette(palette))} />
    </View>
  );
}

export function FavoriteTitle({ favorite }: { favorite: Favorite }) {
  return (
    <Body muted>
      <Serif italic style={{ fontSize: 15 }}>
        {favorite.title}
      </Serif>
    </Body>
  );
}
